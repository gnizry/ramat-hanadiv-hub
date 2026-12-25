// קו ראייה וניתוח נצפוּת: מה רואים מנקודה, לפי מודל הגבהים (ללא עצים ומבנים), כולל עקמומיות כדור הארץ.
import { tile, px, Z, placeMarks, placeRows } from './mapgl-profile.js';
import { setOverlay, removeOverlay } from './mapgl-overlay.js';
import { t } from './i18n.js';

const R = 6371008.8, REFRACTION = 0.13;
const drop = (d) => ((d * d) / (2 * R)) * (1 - REFRACTION); // ירידת פני השטח בגלל העקמומיות
const rad = (d) => (d * Math.PI) / 180;

// מודל גבהים לתיבה: טוען את האריחים פעם אחת ומחזיר פונקציית גובה מהירה
async function loadDem(w, s, e, n) {
  const [x0, y0] = px(w, n), [x1, y1] = px(e, s);
  const data = new Map(), jobs = [];
  for (let x = Math.floor((x0 - 2) / 256); x <= Math.floor((x1 + 2) / 256); x++)
    for (let y = Math.floor((y0 - 2) / 256); y <= Math.floor((y1 + 2) / 256); y++) jobs.push(tile(x, y).then((d) => data.set(`${x}/${y}`, d)));
  await Promise.all(jobs);
  const at = (X, Y) => { const d = data.get(`${Math.floor(X / 256)}/${Math.floor(Y / 256)}`); if (!d) return 0; const i = ((Y % 256) * 256 + (X % 256)) * 4; return d[i] * 256 + d[i + 1] + d[i + 2] / 256 - 32768; };
  return (lon, lat) => {
    const [X, Y] = px(lon, lat), ix = Math.floor(X - 0.5), iy = Math.floor(Y - 0.5), fx = X - 0.5 - ix, fy = Y - 0.5 - iy;
    return (at(ix, iy) * (1 - fx) + at(ix + 1, iy) * fx) * (1 - fy) + (at(ix, iy + 1) * (1 - fx) + at(ix + 1, iy + 1) * fx) * fy;
  };
}
const metres = (lat) => [111320 * Math.cos(rad(lat)), 110940]; // מטרים למעלת אורך / רוחב

export function initSight(ctx) {
  const { map } = ctx;
  const area = document.querySelector('.map-area'), menu = document.querySelector('#tools-menu');
  menu.querySelector('[data-an="toolbox"]').insertAdjacentHTML('afterend', '<button data-sg="los">קו ראייה</button><button data-sg="view">ניתוח נצפוּת</button>');
  const panel = document.createElement('div'); panel.className = 'acct-panel tools-panel an-panel'; panel.hidden = true; area.appendChild(panel);
  let mode = null, pts = [], run = 0;
  let lines = [], shown = -1; // כמה קווי ראייה יחד; shown = הקו שהחתך שלו מוצג
  const q = (s) => panel.querySelector(s);
  let marker = null; // נקודה על המפה בזמן ריחוף מעל החתך
  const unmark = () => { marker?.remove(); marker = null; };
  const feature = (geometry, properties = {}) => ({ type: 'Feature', properties, geometry });

  function draw(features) {
    const data = { type: 'FeatureCollection', features };
    if (!map.getSource('sight')) {
      map.addSource('sight', { type: 'geojson', data });
      map.addLayer({ id: 'sight-ring', type: 'line', source: 'sight', filter: ['==', ['get', 'kind'], 'ring'], paint: { 'line-color': '#7c3aed', 'line-width': 1.5, 'line-dasharray': [3, 2] } });
      map.addLayer({ id: 'sight-line', type: 'line', source: 'sight', filter: ['==', ['get', 'kind'], 'seg'], paint: { 'line-color': ['case', ['get', 'seen'], '#16a34a', '#dc2626'], 'line-width': 4 } });
      map.addLayer({ id: 'sight-no', type: 'symbol', source: 'sight', filter: ['has', 'no'], layout: { 'text-field': ['get', 'no'], 'text-font': ['Noto Sans Bold'], 'text-size': 13, 'text-offset': [0, -1.3], 'text-allow-overlap': true }, paint: { 'text-color': '#2b0f45', 'text-halo-color': '#fff', 'text-halo-width': 2 } });
      map.addLayer({ id: 'sight-pt', type: 'circle', source: 'sight', filter: ['==', ['geometry-type'], 'Point'], paint: { 'circle-radius': 7, 'circle-color': ['case', ['==', ['get', 'kind'], 'eye'], '#7c3aed', '#ea580c'], 'circle-stroke-color': '#fff', 'circle-stroke-width': 2 } });
    } else map.getSource('sight').setData(data);
    ['sight-ring', 'sight-line', 'sight-pt', 'sight-no'].forEach((l) => map.moveLayer(l));
  }
  function clear() {
    run++; pts = []; lines = []; shown = -1; unmark();
    ['sight-ring', 'sight-line', 'sight-pt', 'sight-no'].forEach((l) => map.getLayer(l) && map.removeLayer(l));
    if (map.getSource('sight')) map.removeSource('sight');
    removeOverlay(map, 'sight-view');
  }
  function close() { clear(); mode = null; panel.hidden = true; window.__drawing = false; map.getCanvas().style.cursor = ''; }

  function open(kind) {
    menu.hidden = true;
    document.querySelector('.tools-panel:not([hidden]) .tbl-x')?.click();
    mode = kind; window.__drawing = true; map.getCanvas().style.cursor = 'crosshair';
    const los = kind === 'los';
    panel.innerHTML = `<div class="acct-head"><b>${los ? 'קו ראייה' : 'ניתוח נצפוּת'}</b><button type="button" class="tbl-x" aria-label="סגירה">×</button></div>
      <div class="acct-msg">${los ? 'לחצו על נקודת התצפית ואחר כך על היעד. כל זוג לחיצות מוסיף קו ראייה נוסף.' : 'לחצו על נקודת התצפית. השטח הנראה ממנה ייצבע בירוק.'}</div>
      <label class="an-l">גובה הצופה מעל הקרקע (מטרים)<input data-eye type="number" min="0" step="0.5" value="1.7"></label>
      ${los ? '<label class="an-l">גובה היעד מעל הקרקע (מטרים)<input data-target-h type="number" min="0" step="0.5" value="0"></label>'
    : '<label class="an-l">רדיוס<select data-radius><option value="500">500 מטר</option><option value="1000">1 ק"מ</option><option value="2000" selected>2 ק"מ</option><option value="3000">3 ק"מ</option><option value="5000">5 ק"מ</option></select></label>'}
      ${los ? '<label class="sg-check"><input type="checkbox" data-fan> <span>אותה נקודת תצפית לכל הקווים (כל לחיצה מוסיפה יעד)</span></label><div data-lines></div>' : ''}
      <div data-out></div>
      <div class="acct-row"><button type="button" class="acct-more" data-clear>ניקוי</button></div>
      <div class="rs-src">החישוב לפי מודל גבהים של כ-10 מטר, בלי עצים ומבנים.</div>`;
    panel.hidden = false;
    q('.tbl-x').addEventListener('click', close);
    q('[data-clear]').addEventListener('click', () => { clear(); q('[data-out]').innerHTML = ''; if (los) list(); });
    panel.querySelectorAll('input:not([data-fan]), select').forEach((el) => el.addEventListener('change', () => { if (!los) { if (pts.length === 1) compute(); } else computeAll(); }));
    q('[data-fan]')?.addEventListener('change', (e) => { pts = e.target.checked && lines.length ? [lines.at(-1).a] : []; });
  }
  menu.querySelector('[data-sg="los"]').addEventListener('click', () => open('los'));
  menu.querySelector('[data-sg="view"]').addEventListener('click', () => open('view'));

  map.on('click', (e) => {
    if (!mode || panel.hidden) return;
    const p = [e.lngLat.lng, e.lngLat.lat];
    if (mode === 'view') {
      pts = [p]; q('[data-out]').innerHTML = '';
      draw([feature({ type: 'Point', coordinates: p }, { kind: 'eye' })]);
      return compute();
    }
    pts.push(p);
    if (pts.length === 2) {
      lines.push({ a: pts[0], b: pts[1] });
      pts = q('[data-fan]').checked ? [pts[0]] : [];
      shown = lines.length - 1;
      paintLines();
      measure(lines[shown]);
    } else paintLines();
  });

  async function compute() {
    const id = ++run, out = q('[data-out]');
    out.innerHTML = `<div class="acct-msg">${t('מחשב…')}</div>`;
    try { await viewshed(id, out); }
    catch (e) { console.warn(e); if (id === run) out.innerHTML = `<div class="acct-msg">${t('שגיאה בטעינת נתוני גובה')}</div>`; }
  }

  // --- קווי ראייה (אחד או יותר) ---------------------------------------------------------------
  async function computeAll() { for (const l of [...lines]) await measure(l); }
  async function measure(line) {
    line.busy = true; list();
    try { await lineOfSight(line); line.error = null; }
    catch (e) { console.warn(e); line.error = t('שגיאה בטעינת נתוני גובה'); }
    line.busy = false;
    if (lines.includes(line)) { paintLines(); list(); }
  }
  function paintLines() {
    const points = [];
    const f = lines.flatMap((l, i) => [
      ...(l.segs || [{ seen: true, line: [l.a, l.b] }]).map((g) => feature({ type: 'LineString', coordinates: g.line }, { kind: 'seg', seen: g.seen })),
      feature({ type: 'Point', coordinates: l.b }, { kind: 'target', no: String(i + 1) }),
    ]);
    lines.forEach((l) => { if (!points.some((p) => p === l.a)) points.push(l.a); });
    if (pts.length && !points.includes(pts[0])) points.push(pts[0]);
    draw([...f, ...points.map((c) => feature({ type: 'Point', coordinates: c }, { kind: 'eye' }))]);
  }
  function list() {
    const box = q('[data-lines]'); if (!box) return;
    box.replaceChildren(...lines.map((l, i) => {
      const row = document.createElement('div'); row.className = `sg-line${i === shown ? ' is-on' : ''}`;
      const state = l.busy ? t('מחשב…') : l.error || (l.tooFar ? t('המרחק גדול מדי (עד 30 ק"מ)') : t(l.block ? 'היעד מוסתר' : 'היעד נראה'));
      row.innerHTML = `<button type="button" data-show><b>${i + 1}</b><span style="color:${l.busy ? '' : l.block ? '#dc2626' : '#16a34a'}">${state}</span><small>${l.dist ? `${Math.round(l.dist).toLocaleString()} ${t('מטר')}` : ''}</small></button><button type="button" data-del aria-label="מחיקה">×</button>`;
      row.querySelector('[data-show]').addEventListener('click', () => { shown = i; list(); });
      row.querySelector('[data-del]').addEventListener('click', () => { lines.splice(i, 1); shown = Math.min(shown, lines.length - 1); paintLines(); list(); });
      return row;
    }));
    const l = lines[shown];
    unmark();
    q('[data-out]').innerHTML = '';
    if (l?.S) chart(l, q('[data-out]'));
  }

  // חתך קו הראייה: פני הקרקע, קו המבט, שמות מקומות בדרך, וריחוף שמראה את הנקודה במפה
  function chart(line, box) {
    const { S, dist, eye, goal, block } = line;
    const W = Math.max(280, box.clientWidth || 360), H = 140, P = 8;
    const lo = Math.min(...S.map((s) => s.z), goal) - 5, hi = Math.max(...S.map((s) => s.z), eye, goal) + 5;
    const x = (d) => P + (d / dist) * (W - 2 * P), y = (z) => P + ((hi - z) / (hi - lo)) * (H - 2 * P);
    const marks = placeRows(line.marks || [], (m) => x(m.d), W, 3);
    box.innerHTML = `${block ? `<div class="rs-mini"><span>${t('חסימה ראשונה במרחק')} <b>${Math.round(block.d).toLocaleString()}</b> ${t('מטר')}</span></div>` : ''}
      <div class="prof-places" style="height:${marks.length ? (Math.max(...marks.map((m) => m.row)) + 1) * 16 + 2 : 0}px">${marks.map((m) => `<span style="left:${(x(m.d) / W) * 100}%;transform:translateX(-${(x(m.d) / W) * 100}%);top:${m.row * 16}px" title="${Math.round(m.dist)} מ' מהקו">${m.nm}</span>`).join('')}</div>
      <svg viewBox="0 0 ${W} ${H}" dir="ltr" class="sg-svg"><path d="M${x(0)},${H - P}${S.map((s) => `L${x(s.d).toFixed(1)},${y(s.z).toFixed(1)}`).join('')}L${x(dist)},${H - P}Z" fill="#c9bfa4"/>
      ${marks.map((m) => `<line x1="${x(m.d)}" x2="${x(m.d)}" y1="${P}" y2="${H - P}" stroke="#8aa3ad" stroke-dasharray="2 3"/>`).join('')}
      <line x1="${x(0)}" y1="${y(eye)}" x2="${x(dist)}" y2="${y(goal)}" stroke="${block ? '#dc2626' : '#16a34a'}" stroke-width="1.5" stroke-dasharray="${block ? '4 3' : ''}"/>
      <circle cx="${x(0)}" cy="${y(eye)}" r="4" fill="#7c3aed"/><circle cx="${x(dist)}" cy="${y(goal)}" r="4" fill="#ea580c"/>${block ? `<circle cx="${x(block.d)}" cy="${y(block.z)}" r="4" fill="#dc2626"/>` : ''}
      <line class="prof-cur" y1="${P}" y2="${H - P}" stroke="#e8590c" stroke-width="1.5" visibility="hidden"/></svg>
      <div class="sg-tip"></div>`;
    const svg = box.querySelector('svg'), cur = svg.querySelector('.prof-cur'), tip = box.querySelector('.sg-tip');
    svg.addEventListener('pointermove', (e) => {
      const r = svg.getBoundingClientRect(); const vx = ((e.clientX - r.left) / r.width) * W;
      const s = S[Math.round(Math.min(1, Math.max(0, (vx - P) / (W - 2 * P))) * (S.length - 1))];
      cur.setAttribute('x1', x(s.d)); cur.setAttribute('x2', x(s.d)); cur.setAttribute('visibility', 'visible');
      tip.textContent = `${Math.round(s.z + drop(s.d))} ${t('מ׳')} · ${Math.round(s.d).toLocaleString()} ${t('מטר')} · ${t(s.seen ? 'נראה' : 'מוסתר')}`;
      if (!marker) { const el = document.createElement('div'); el.className = 'prof-marker'; marker = new maplibregl.Marker({ element: el }).setLngLat(s.p).addTo(map); }
      marker.setLngLat(s.p);
    });
    svg.addEventListener('pointerleave', () => { cur.setAttribute('visibility', 'hidden'); tip.textContent = ''; unmark(); });
  }

  async function lineOfSight(line) {
    const { a, b } = line, [mx, my] = metres(a[1]);
    const dist = Math.hypot((b[0] - a[0]) * mx, (b[1] - a[1]) * my);
    line.dist = dist; line.tooFar = dist > 30000;
    if (line.tooFar) return;
    const h = await loadDem(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1]));
    const n = Math.max(2, Math.ceil(dist / 10));
    const eye = h(...a) + (+q('[data-eye]').value || 0), goal = h(...b) + (+q('[data-target-h]').value || 0) - drop(dist);
    const S = Array.from({ length: n + 1 }, (_, i) => { const k = i / n, p = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]; return { d: dist * k, p, z: h(...p) - drop(dist * k) }; });
    // נקודה על הקרקע נראית אם הזווית אליה גדולה מכל הזוויות שלפניה
    let max = -Infinity, block = null;
    S.forEach((s, i) => {
      if (!i) { s.seen = true; return; }
      const slope = (s.z - eye) / s.d;
      s.seen = slope >= max - 1e-6; max = Math.max(max, slope);
      if (i < n && !block && s.z > eye + ((goal - eye) * s.d) / dist) block = s;
    });
    const segs = [];
    S.forEach((s, i) => { if (!i) return; const last = segs[segs.length - 1]; if (last && last.seen === s.seen) last.line.push(s.p); else segs.push({ seen: s.seen, line: [S[i - 1].p, s.p] }); });
    Object.assign(line, { S, eye, goal, segs, block, marks: await placeMarks(ctx, S) });
  }

  async function viewshed(id, out) {
    const [a] = pts, radius = +q('[data-radius]').value, [mx, my] = metres(a[1]);
    const dLon = radius / mx, dLat = radius / my;
    const h = await loadDem(a[0] - dLon, a[1] - dLat, a[0] + dLon, a[1] + dLat);
    if (id !== run) return;
    const cell = Math.max(8, radius / 300), size = Math.ceil((2 * radius) / cell);
    const state = new Uint8Array(size * size); // 1 = מוסתר, 2 = נראה
    const eye = h(...a) + (+q('[data-eye]').value || 0);
    const rays = Math.ceil((2 * Math.PI * radius) / cell) * 1.5;
    for (let k = 0; k < rays; k++) {
      const az = (k / rays) * 2 * Math.PI, sin = Math.sin(az), cos = Math.cos(az);
      let max = -Infinity;
      for (let d = cell; d <= radius; d += cell) {
        const slope = (h(a[0] + (sin * d) / mx, a[1] + (cos * d) / my) - drop(d) - eye) / d;
        const i = Math.floor((radius - cos * d) / cell) * size + Math.floor((radius + sin * d) / cell);
        if (slope >= max) { state[i] = 2; max = slope; } else if (!state[i]) state[i] = 1;
      }
    }
    const cv = document.createElement('canvas'); cv.width = cv.height = size;
    const g = cv.getContext('2d'), img = g.createImageData(size, size);
    let seen = 0, total = 0;
    state.forEach((s, i) => {
      if (!s) return;
      total++; if (s === 2) seen++;
      img.data.set(s === 2 ? [22, 190, 80, 150] : [60, 30, 70, 85], i * 4);
    });
    g.putImageData(img, 0, 0);
    const e = (size * cell - radius) / mx, s = (size * cell - radius) / my;
    setOverlay(map, 'sight-view', cv, [[a[0] - dLon, a[1] + dLat], [a[0] + e, a[1] + dLat], [a[0] + e, a[1] - s], [a[0] - dLon, a[1] - s]], 0.9);
    const ring = Array.from({ length: 73 }, (_, i) => [a[0] + (Math.sin((i * Math.PI) / 36) * radius) / mx, a[1] + (Math.cos((i * Math.PI) / 36) * radius) / my]);
    draw([feature({ type: 'LineString', coordinates: ring }, { kind: 'ring' }), feature({ type: 'Point', coordinates: a }, { kind: 'eye' })]);
    const dunam = (n) => Math.round((n * cell * cell) / 1000).toLocaleString();
    out.innerHTML = `<div class="an-total"><b>${Math.round((seen / total) * 100)}%</b> ${t('מהשטח נראה')}</div>
      <div class="rs-mini"><span><em style="background:#16be50"></em>${t('נראה')}: ${dunam(seen)} ${t('דונם')}</span><span><em style="background:#7b6785"></em>${t('מוסתר')}: ${dunam(total - seen)} ${t('דונם')}</span><span>${t('גובה נקודת התצפית')}: ${Math.round(eye)} ${t('מ׳')}</span></div>`;
  }
}
