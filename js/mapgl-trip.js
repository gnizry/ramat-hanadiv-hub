// מתכנן טיול: לוחצים על נקודות לאורך הדרך והמסלול נמשך לאורך השבילים. מוצגים אורך, עליות, זמן הליכה משוער וחתך גובה, ואפשר להוריד GPX.
import { sampleProfile, showProfile, closeProfile } from './mapgl-profile.js';
import { t, lang } from './i18n.js';

const num = (v, d = 0) => v.toLocaleString(lang === 'en' ? 'en-US' : 'he-IL', { maximumFractionDigits: d });
const meters = (a, b) => Math.hypot((a[0] - b[0]) * 93800, (a[1] - b[1]) * 110940);
const LAYERS = /שביל/; // שכבות קווים שמרכיבות את רשת השבילים

// בניית רשת: כל קודקוד הוא צומת; קצוות קטעים מתחברים לקודקוד קרוב (עד 20 מ')
function buildGraph(lines) {
  const nodes = [], index = new Map(), edges = [];
  const id = (p) => {
    const k = `${p[0].toFixed(5)},${p[1].toFixed(5)}`;
    if (!index.has(k)) { index.set(k, nodes.length); nodes.push(p); edges.push(new Map()); }
    return index.get(k);
  };
  const link = (a, b) => { if (a === b) return; const d = meters(nodes[a], nodes[b]); edges[a].set(b, d); edges[b].set(a, d); };
  const ends = [];
  for (const line of lines) {
    // מקטעים ארוכים נחתכים כל כ-20 מ', כדי שחיבורים באמצע קטע יימצאו
    let prev = id(line[0]); ends.push(prev);
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1], b = line[i], n = Math.max(1, Math.ceil(meters(a, b) / 20));
      for (let k = 1; k <= n; k++) { const next = id([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]); link(prev, next); prev = next; }
    }
    ends.push(prev);
  }
  const cell = (p) => `${Math.round(p[0] * 4000)},${Math.round(p[1] * 4000)}`, buckets = new Map();
  nodes.forEach((p, i) => { const k = cell(p); (buckets.get(k) || buckets.set(k, []).get(k)).push(i); });
  for (const e of ends) {
    const [x, y] = cell(nodes[e]).split(',').map(Number);
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (const j of buckets.get(`${x + dx},${y + dy}`) || []) if (j !== e && meters(nodes[e], nodes[j]) < 20) link(e, j);
  }
  return { nodes, edges };
}
const nearest = (g, p) => g.nodes.reduce((best, n, i) => { const d = meters(n, p); return d < best[1] ? [i, d] : best; }, [-1, Infinity]);
function route(g, from, to) { // Dijkstra עם ערימה
  const dist = new Map([[from, 0]]), prev = new Map(), heap = [[0, from]];
  const push = (x) => { heap.push(x); let i = heap.length - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { let m = i; const l = 2 * i + 1, r = l + 1; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
  while (heap.length) {
    const [d, u] = pop();
    if (u === to) { const path = [to]; while (path[0] !== from) path.unshift(prev.get(path[0])); return path.map((i) => g.nodes[i]); }
    if (d > dist.get(u)) continue;
    for (const [v, w] of g.edges[u]) if (d + w < (dist.get(v) ?? Infinity)) { dist.set(v, d + w); prev.set(v, u); push([d + w, v]); }
  }
  return null;
}

export function initTrip(ctx) {
  const { map } = ctx;
  const area = document.querySelector('.map-area'), menu = document.querySelector('#tools-menu');
  menu.insertAdjacentHTML('beforeend', '<button data-trip="open">מתכנן טיול</button>');
  const panel = document.createElement('div'); panel.className = 'acct-panel tools-panel an-panel'; panel.hidden = true; area.appendChild(panel);
  const q = (s) => panel.querySelector(s);
  let graph = null, stops = [], legs = [], active = false, markers = [], profile = null;

  const full = () => legs.reduce((all, l, i) => all.concat(i ? l.line.slice(1) : l.line), []);
  function paint() {
    const data = { type: 'FeatureCollection', features: legs.map((l) => ({ type: 'Feature', properties: { free: l.free }, geometry: { type: 'LineString', coordinates: l.line } })) };
    if (!map.getSource('trip')) {
      map.addSource('trip', { type: 'geojson', data });
      map.addLayer({ id: 'trip-case', type: 'line', source: 'trip', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#fff', 'line-width': 8 } });
      const dash = { id: 'trip-line', type: 'line', source: 'trip', layout: { 'line-cap': 'round', 'line-join': 'round' } };
      map.addLayer({ ...dash, filter: ['!', ['get', 'free']], paint: { 'line-color': '#c2255c', 'line-width': 4.5 } });
      map.addLayer({ ...dash, id: 'trip-free', filter: ['get', 'free'], paint: { 'line-color': '#c2255c', 'line-width': 4, 'line-dasharray': [1, 2] } });
    } else map.getSource('trip').setData(data);
    ['trip-case', 'trip-line', 'trip-free'].forEach((l) => map.moveLayer(l));
    ctx.restack?.();
    markers.forEach((m) => m.remove());
    markers = stops.map((p, i) => {
      const el = document.createElement('div'); el.className = 'trip-pin'; el.textContent = i + 1;
      return new maplibregl.Marker({ element: el }).setLngLat(p.at).addTo(map);
    });
  }
  async function update() {
    paint();
    const line = full(), box = q('[data-sum]');
    q('[data-actions]').hidden = line.length < 2;
    if (!box) return;
    if (line.length < 2) { box.textContent = ''; profile = null; return; }
    let km = 0; for (let i = 1; i < line.length; i++) km += meters(line[i - 1], line[i]) / 1000;
    box.textContent = t('מחשב…');
    let up = 0, down = 0;
    try {
      profile = await sampleProfile(line, Math.min(300, Math.max(40, Math.round(km * 40))));
      for (let i = 1, ref = profile[0].h; i < profile.length; i++) { const d = profile[i].h - ref; if (Math.abs(d) >= 3) { if (d > 0) up += d; else down -= d; ref = profile[i].h; } } // סף של 3 מ' מסנן רעש במודל הגובה
    } catch (e) { console.warn(e); profile = null; }
    // כלל נייסמית: 4 קמ"ש, ועוד שעה לכל 600 מ' טיפוס
    const minutes = Math.round(((km / 4) + up / 600) * 60);
    box.innerHTML = `<div class="trip-facts"><div><b>${num(km, 2)}</b><small>ק"מ</small></div><div><b>${num(up)}</b><small>עלייה (מ׳)</small></div><div><b>${num(down)}</b><small>ירידה (מ׳)</small></div><div><b>${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}</b><small>שעות הליכה</small></div></div>`
      + (legs.some((l) => l.free) ? '<div class="acct-msg">קטעים מקווקווים אינם על שביל מסומן.</div>' : '');
  }
  function addStop(p) {
    let at = p, node = null;
    if (graph && q('[data-snap]').checked) { const [i, d] = nearest(graph, p); if (d < 120) { at = graph.nodes[i]; node = i; } }
    const last = stops.at(-1);
    if (last) {
      const path = last.node != null && node != null ? route(graph, last.node, node) : null;
      legs.push({ line: path && path.length > 1 ? path : [last.at, at], free: !path });
    }
    stops.push({ at, node });
    update();
  }
  const clear = () => { stops = []; legs = []; closeProfile(); update(); };
  map.on('click', (e) => { if (active) addStop([e.lngLat.lng, e.lngLat.lat]); });

  async function loadGraph() {
    if (graph) return;
    q('[data-msg]').textContent = t('טוען את רשת השבילים…');
    const lines = [];
    for (const cfg of ctx.allLayers.filter((l) => ['visit', 'gardens', 'taninim'].includes(l.category.id) && LAYERS.test(l.title) && !/אופניים/.test(l.title))) {
      try {
        const L = await ctx.load(cfg);
        if (L.kind !== 'feature' || L.meta.geometryType !== 'esriGeometryPolyline') continue;
        L.geojson.features.forEach((f) => { const g = f.geometry; (g?.type === 'LineString' ? [g.coordinates] : g?.type === 'MultiLineString' ? g.coordinates : []).forEach((c) => c.length > 1 && lines.push(c)); });
      } catch (e) { console.warn(e); }
    }
    graph = buildGraph(lines);
    q('[data-msg]').textContent = lines.length ? t('לוחצים על המפה: נקודת התחלה, ואחריה נקודות לאורך הדרך.') : t('לא ניתן לטעון את השבילים.');
  }

  function download() {
    const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
    const name = q('[data-name]').value.trim() || t('טיול ברמת הנדיב');
    const pts = (profile || full().map((p) => ({ p }))).map(({ p, h }) => `<trkpt lat="${p[1].toFixed(6)}" lon="${p[0].toFixed(6)}">${h != null ? `<ele>${h.toFixed(1)}</ele>` : ''}</trkpt>`).join('');
    const gpx = `<?xml version="1.0" encoding="UTF-8"?><gpx version="1.1" creator="Ramat Hanadiv Atlas" xmlns="http://www.topografix.com/GPX/1/1"><trk><name>${esc(name)}</name><trkseg>${pts}</trkseg></trk></gpx>`;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([gpx], { type: 'application/gpx+xml' })); a.download = 'ramat-hanadiv-trip.gpx'; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  function open() {
    menu.hidden = true;
    document.querySelector('.tools-panel:not([hidden]) .tbl-x')?.click();
    panel.innerHTML = `<div class="acct-head"><b>מתכנן טיול</b><button type="button" class="tbl-x" aria-label="סגירה">×</button></div>
      <div class="acct-msg" data-msg></div>
      <label class="an-check"><input type="checkbox" data-snap checked> הצמדה לשבילים</label>
      <div data-sum></div>
      <div class="cad-tools"><button type="button" data-undo>ביטול נקודה</button><button type="button" data-loop>חזרה להתחלה</button><button type="button" data-clear>ניקוי</button></div>
      <div data-actions hidden><label class="an-l">שם המסלול<input data-name></label>
        <button type="button" class="acct-more an-run" data-gpx>הורדת GPX</button>
        <button type="button" class="acct-more" data-profile>חתך גובה</button></div>`;
    panel.hidden = false; active = true; window.__drawing = true; map.getCanvas().style.cursor = 'crosshair';
    q('.tbl-x').addEventListener('click', () => { panel.hidden = true; active = false; window.__drawing = false; map.getCanvas().style.cursor = ''; stops = []; legs = []; closeProfile(); paint(); });
    q('[data-undo]').addEventListener('click', () => { stops.pop(); legs.pop(); update(); });
    q('[data-loop]').addEventListener('click', () => { if (stops.length > 1) addStop(stops[0].at); });
    q('[data-clear]').addEventListener('click', clear);
    q('[data-gpx]').addEventListener('click', download);
    q('[data-profile]').addEventListener('click', () => showProfile(ctx, full()));
    loadGraph(); update();
  }
  menu.querySelector('[data-trip="open"]').addEventListener('click', open);
}
