// ליידר: ניתוח ענן הנקודות (2012) בדפדפן. מסמנים שטח ומקבלים סיווג מבנה צומח, מפת גובה צומח, אחוז כיסוי,
// חתך נקודות לאורך קו, וטבלת שטחים. הנתונים נקראים ישירות משירות הסצנה של ArcGIS Online (js/lidar.js).
import { readPoints, fillGround } from './lidar.js';
import { openViewer, closeViewer } from './lidar3d.js';
import { setOverlay, removeOverlay } from './mapgl-overlay.js';
import { toGrid } from './geo-grid.js';
import { t, lang } from './i18n.js';

const num = (v, d = 0) => v.toLocaleString(lang === 'en' ? 'en-US' : 'he-IL', { maximumFractionDigits: d });
const BOUNDARY = 'abbaafda33bc457998158d8bf818107f';
const CHANGE = 'https://tiles.arcgis.com/tiles/8lB32dT1LAPsoSlg/arcgis/rest/services/ChangeInVegetationHeight/MapServer/tile/{z}/{y}/{x}';
// מחלקות מבנה: [שם, צבע]
const CLASSES = [['שטח פתוח או חשוף', [224, 205, 160]], ['עשבוני ובתה', [205, 214, 110]], ['שיחייה פתוחה', [160, 188, 80]], ['שיחייה צפופה', [106, 150, 56]],
  ['חורש פתוח', [86, 160, 120]], ['חורש צפוף', [35, 110, 75]], ['עצים גבוהים', [12, 68, 52]]];
function classify(c) {
  const tall = c.tall / c.n, tree = (c.tree + c.tall) / c.n, cover = tree + c.shrub / c.n;
  if (tall >= 0.33) return 6;
  if (tree >= 0.6) return 5;
  if (tree >= 0.25) return 4;
  if (cover >= 0.6) return 3;
  if (cover >= 0.3) return 2;
  return cover >= 0.1 ? 1 : 0;
}
const HEIGHT_STOPS = [[0, [240, 236, 220]], [0.5, [214, 222, 140]], [2, [140, 180, 70]], [5, [50, 130, 70]], [9, [20, 80, 60]], [14, [60, 30, 90]]];
const heightColour = (h) => {
  for (let i = 1; i < HEIGHT_STOPS.length; i++) {
    const [b, cb] = HEIGHT_STOPS[i], [a, ca] = HEIGHT_STOPS[i - 1];
    if (h <= b) { const k = Math.max(0, (h - a) / (b - a)); return ca.map((x, j) => x + (cb[j] - x) * k); }
  }
  return HEIGHT_STOPS.at(-1)[1];
};
const inRing = (x, y, r) => { let odd = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > y) !== (r[j][1] > y) && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) odd = !odd; return odd; };

export function initLidar(ctx) {
  const { map } = ctx;
  const area = document.querySelector('.map-area'), menu = document.querySelector('#tools-menu');
  menu.insertAdjacentHTML('beforeend', '<button data-ld="open">ליידר: מבנה הצומח</button>');
  const panel = document.createElement('div'); panel.className = 'acct-panel tools-panel an-panel'; panel.hidden = true; area.appendChild(panel);
  const q = (s) => panel.querySelector(s);
  let lastRing = null, then3d = false, pts = [], drawing = null, result = null, view = 'class', busy = false, popup = null;

  const say = (s) => { const m = q('[data-msg]'); if (m) m.textContent = s; };
  function shape(coords, closedRing) {
    const data = { type: 'FeatureCollection', features: coords.length > 1 ? [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: closedRing ? [...coords, coords[0]] : coords } }] : [] };
    if (!map.getSource('lidar-area')) {
      map.addSource('lidar-area', { type: 'geojson', data });
      map.addLayer({ id: 'lidar-area-l', type: 'line', source: 'lidar-area', paint: { 'line-color': '#e8590c', 'line-width': 2.5, 'line-dasharray': [2, 1.5] } });
    } else map.getSource('lidar-area').setData(data);
    map.moveLayer('lidar-area-l');
  }
  function start(kind) {
    then3d = false;
    pts = []; drawing = kind; window.__drawing = true; map.doubleClickZoom.disable(); map.getCanvas().style.cursor = 'crosshair'; shape([]);
    q('[data-finish]').hidden = true;
    say(t(kind === 'area' ? 'לוחצים על המפה להוספת נקודות, ולחיצה כפולה לסיום.' : 'לוחצים על נקודת ההתחלה ועל נקודת הסיום של החתך.'));
  }
  const stop = () => { drawing = null; window.__drawing = false; map.getCanvas().style.cursor = ''; setTimeout(() => map.doubleClickZoom.enable(), 300); };
  function finish() {
    if (drawing !== 'area' || pts.length < 3) return;
    stop(); q('[data-finish]').hidden = true; shape(pts, true); lastRing = pts;
    if (then3d) { then3d = false; say(''); show3d(lastRing, t('השטח שסימנתי')); } else analyse(pts);
  }
  map.on('click', (e) => {
    const p = [e.lngLat.lng, e.lngLat.lat];
    if (drawing) {
      pts.push(p); shape(pts);
      if (drawing === 'line' && pts.length === 2) { stop(); section(pts); } else if (drawing === 'area' && pts.length >= 3) q('[data-finish]').hidden = false;
    } else if (result && !panel.hidden && !window.__drawing) inspect(e.lngLat);
  });
  map.on('dblclick', (e) => { if (drawing === 'area') { e.preventDefault(); finish(); } });

  // --- ניתוח שטח -----------------------------------------------------------------------------
  async function analyse(ring) {
    if (busy) return;
    busy = true;
    try {
      const xs = ring.map((p) => p[0]), ys = ring.map((p) => p[1]);
      const bbox = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
      const kx = 111320 * Math.cos((bbox[1] * Math.PI) / 180), ky = 110940;
      const wm = (bbox[2] - bbox[0]) * kx, hm = (bbox[3] - bbox[1]) * ky;
      if (wm * hm > 4e7) return say(t('השטח גדול מדי. סמנו שטח קטן יותר.'));
      const chosen = +q('[data-cell]').value;
      const cell = chosen || (wm * hm > 1.5e6 ? 10 : wm * hm > 2e5 ? 5 : 3);
      const spacing = Math.max(0.6, Math.sqrt((wm * hm) / 1.5e6));
      const G = 4, gw = Math.ceil(wm / G) + 1, gh = Math.ceil(hm / G) + 1; // רשת קרקע של 4 מ'
      const ground = new Float32Array(gw * gh).fill(Infinity);
      const xy = [], zz = [];
      say(t('קורא את ענן הנקודות…'));
      const total = await readPoints(bbox, spacing, (lon, lat, z, cls) => {
        const x = (lon - bbox[0]) * kx, y = (lat - bbox[1]) * ky;
        if (cls === 2 || cls === 8) { const i = Math.floor(y / G) * gw + Math.floor(x / G); if (z < ground[i]) ground[i] = z; }
        if (cls !== 7) { xy.push(x, y); zz.push(z); } // 7 = רעש
      }, (d, n) => say(`${t('קורא את ענן הנקודות…')} ${Math.round((d / n) * 100)}%`));
      if (!total) return say(t('אין נקודות ליידר בשטח הזה.'));
      fillGround(ground, gw, gh);
      const nx = Math.ceil(wm / cell), ny = Math.ceil(hm / cell);
      const cells = new Array(nx * ny).fill(null);
      for (let k = 0; k < zz.length; k++) {
        const x = xy[k * 2], y = xy[k * 2 + 1];
        const h = zz[k] - ground[Math.floor(y / G) * gw + Math.floor(x / G)];
        if (h > 30 || h < -3) continue; // כבלים, עופות ושגיאות
        const i = Math.min(ny - 1, Math.floor(y / cell)) * nx + Math.min(nx - 1, Math.floor(x / cell));
        const c = cells[i] || (cells[i] = { n: 0, shrub: 0, tree: 0, tall: 0, top: [] });
        c.n++;
        if (h >= 5) c.tall++; else if (h >= 2) c.tree++; else if (h >= 0.5) c.shrub++;
        if (h > 0.5) c.top.push(h);
      }
      const stats = CLASSES.map(() => 0);
      let inside = 0, woody = 0, sumH = 0, nH = 0, maxH = 0;
      for (let r = 0; r < ny; r++) for (let c = 0; c < nx; c++) {
        const cl = cells[r * nx + c];
        const lon = bbox[0] + ((c + 0.5) * cell) / kx, lat = bbox[1] + ((r + 0.5) * cell) / ky;
        if (!cl || !inRing(lon, lat, ring)) { cells[r * nx + c] = null; continue; }
        cl.top.sort((a, b) => a - b);
        cl.h = cl.top.length ? cl.top[Math.floor((cl.top.length - 1) * 0.95)] : 0; // אחוזון 95: גובה הצומח בתא
        cl.cover = (cl.shrub + cl.tree + cl.tall) / cl.n; cl.k = classify(cl); cl.lon = lon; cl.lat = lat; cl.top = null;
        stats[cl.k]++; inside++; woody += cl.cover;
        if (cl.h > 0.5) { sumH += cl.h; nH++; maxH = Math.max(maxH, cl.h); }
      }
      if (!inside) return say(t('אין נקודות ליידר בשטח הזה.'));
      const top = bbox[1] + (ny * cell) / ky, right = bbox[0] + (nx * cell) / kx;
      result = { cells, nx, ny, cell, bbox, kx, ky, corners: [[bbox[0], top], [right, top], [right, bbox[1]], [bbox[0], bbox[1]]], stats, inside, total, cover: woody / inside, meanH: nH ? sumH / nH : 0, maxH };
      say(''); paint(); report();
    } catch (e) {
      console.warn(e);
      say(t(e.message === 'big' ? 'השטח גדול מדי. סמנו שטח קטן יותר.' : 'לא ניתן לקרוא את נתוני הליידר.'));
    } finally { busy = false; }
  }
  const colourOf = (c) => (view === 'class' ? CLASSES[c.k][1] : view === 'height' ? heightColour(c.h) : [245 - 215 * c.cover, 240 - 150 * c.cover, 225 - 180 * c.cover]);
  function paint() {
    if (!result) return;
    const { nx, ny, cells } = result, cv = document.createElement('canvas');
    cv.width = nx; cv.height = ny;
    const g = cv.getContext('2d'), img = g.createImageData(nx, ny);
    for (let r = 0; r < ny; r++) for (let c = 0; c < nx; c++) {
      const cl = cells[r * nx + c]; if (!cl) continue;
      const i = ((ny - 1 - r) * nx + c) * 4, rgb = colourOf(cl);
      img.data.set([rgb[0], rgb[1], rgb[2], 255], i);
    }
    g.putImageData(img, 0, 0);
    setOverlay(map, 'lidar-grid', cv, result.corners, +q('[data-op]').value);
    map.moveLayer('lidar-area-l');
  }
  function report() {
    const r = result, dunam = (n) => (n * r.cell * r.cell) / 1000;
    const rows = view === 'class'
      ? CLASSES.map(([name, c], k) => [name, c, r.stats[k]]).filter((x) => x[2]).map(([name, c, n]) => `<tr><td><i style="background:rgb(${c})"></i>${t(name)}</td><td>${num(dunam(n), 1)}</td><td>${num((n / r.inside) * 100)}%</td></tr>`).join('')
      : '';
    const legend = view === 'height' ? `<div class="ld-ramp" style="background:linear-gradient(to left, ${HEIGHT_STOPS.map(([, c]) => `rgb(${c})`).join(',')})"></div><div class="ld-ends"><span>0 ${t('מ׳')}</span><span>14+ ${t('מ׳')}</span></div>`
      : view === 'cover' ? '<div class="ld-ramp" style="background:linear-gradient(to left, rgb(245,240,225), rgb(30,90,45))"></div><div class="ld-ends"><span>0%</span><span>100%</span></div>' : '';
    q('[data-out]').innerHTML = `
      <div class="trip-facts"><div><b>${num(dunam(r.inside), 1)}</b><small>דונם</small></div><div><b>${num(r.cover * 100)}%</b><small>כיסוי צומח מעל חצי מטר</small></div><div><b>${num(r.meanH, 1)}</b><small>גובה צומח ממוצע (מ׳)</small></div><div><b>${num(r.maxH, 1)}</b><small>הגבוה ביותר (מ׳)</small></div></div>
      ${legend}${rows ? `<table class="ld-table"><tr><th>מחלקה</th><th>דונם</th><th>%</th></tr>${rows}</table>` : ''}
      <div class="cad-tools"><button type="button" data-csv>הורדת CSV</button><button type="button" data-geo>הורדת GeoJSON</button><button type="button" data-clear>ניקוי</button></div>
      <div class="acct-msg">${num(r.total)} ${t('נקודות')} · ${t('תא')} ${r.cell} ${t('מ׳')}. ${t('לחיצה על תא במפה מציגה את פרטיו.')}</div>`;
    q('[data-csv]').addEventListener('click', () => save('lidar.csv', 'text/csv', `﻿lon,lat,itm_x,itm_y,class,height_m,cover_pct\n${r.cells.filter(Boolean).map((c) => { const [x, y] = toGrid('itm', c.lon, c.lat); return [c.lon.toFixed(6), c.lat.toFixed(6), Math.round(x), Math.round(y), `"${t(CLASSES[c.k][0])}"`, c.h.toFixed(1), Math.round(c.cover * 100)].join(','); }).join('\n')}`));
    q('[data-geo]').addEventListener('click', () => {
      const dx = r.cell / 2 / r.kx, dy = r.cell / 2 / r.ky;
      save('lidar.geojson', 'application/geo+json', JSON.stringify({ type: 'FeatureCollection', features: r.cells.filter(Boolean).map((c) => ({ type: 'Feature', properties: { class: t(CLASSES[c.k][0]), height: +c.h.toFixed(1), cover: Math.round(c.cover * 100) }, geometry: { type: 'Polygon', coordinates: [[[c.lon - dx, c.lat - dy], [c.lon + dx, c.lat - dy], [c.lon + dx, c.lat + dy], [c.lon - dx, c.lat + dy], [c.lon - dx, c.lat - dy]]] } })) }));
    });
    q('[data-clear]').addEventListener('click', clear);
  }
  function inspect(at) {
    const { bbox, kx, ky, cell, nx, ny, cells } = result;
    const c = Math.floor(((at.lng - bbox[0]) * kx) / cell), r = Math.floor(((at.lat - bbox[1]) * ky) / cell);
    const cl = c >= 0 && r >= 0 && c < nx && r < ny ? cells[r * nx + c] : null;
    popup?.remove();
    if (!cl) return;
    const bar = (name, n) => `<div class="ld-bar"><span>${t(name)}</span><i style="width:${Math.round((n / cl.n) * 80)}px"></i><b>${Math.round((n / cl.n) * 100)}%</b></div>`;
    popup = new maplibregl.Popup({ maxWidth: '260px' }).setLngLat(at).setHTML(`<div class="rh-pop"><b>${t(CLASSES[cl.k][0])}</b> · ${num(cl.h, 1)} ${t('מ׳')}
      ${bar('מעל 5 מ׳', cl.tall)}${bar('2–5 מ׳', cl.tree)}${bar('0.5–2 מ׳', cl.shrub)}${bar('קרקע ועשב', cl.n - cl.tall - cl.tree - cl.shrub)}</div>`).addTo(map);
  }

  // --- חתך נקודות לאורך קו --------------------------------------------------------------------
  async function section([a, b]) {
    if (busy) return;
    busy = true;
    try {
      const kx = 111320 * Math.cos((a[1] * Math.PI) / 180), ky = 110940;
      const vx = (b[0] - a[0]) * kx, vy = (b[1] - a[1]) * ky, len = Math.hypot(vx, vy);
      if (len > 1000) return say(t('החתך מוגבל לאורך של קילומטר.'));
      if (len < 5) return say('');
      const half = 2.5, pad = half / ky;
      const bbox = [Math.min(a[0], b[0]) - half / kx, Math.min(a[1], b[1]) - pad, Math.max(a[0], b[0]) + half / kx, Math.max(a[1], b[1]) + pad];
      const out = [];
      say(t('קורא את ענן הנקודות…'));
      await readPoints(bbox, 0.5, (lon, lat, z, cls) => {
        const x = (lon - a[0]) * kx, y = (lat - a[1]) * ky, d = (x * vx + y * vy) / len, side = Math.abs(x * vy - y * vx) / len;
        if (d >= 0 && d <= len && side <= half && cls !== 7) out.push([d, z, cls]);
      });
      if (!out.length) return say(t('אין נקודות ליידר בשטח הזה.'));
      say('');
      let z0 = Infinity, z1 = -Infinity; out.forEach((p) => { z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); });
      document.querySelector('.ld-dock')?.remove();
      const dock = document.createElement('div'); dock.className = 'ld-dock';
      dock.innerHTML = `<div><b>חתך ענן נקודות</b> <small><span>${num(len)}</span> <span>מ׳</span> · <span class="ld-key" style="--c:#8d6e4a">קרקע</span> <span class="ld-key" style="--c:#2f8f4e">צומח ומבנים</span></small><button type="button" class="tbl-x" aria-label="סגירה">×</button></div><canvas></canvas>`;
      area.append(dock);
      dock.querySelector('.tbl-x').addEventListener('click', () => { dock.remove(); shape([]); });
      const cv = dock.querySelector('canvas'), ratio = window.devicePixelRatio || 1, W = cv.clientWidth, H = 170;
      cv.width = W * ratio; cv.height = H * ratio; cv.style.height = `${H}px`;
      const g = cv.getContext('2d'); g.scale(ratio, ratio);
      const X = (d) => 38 + (d / len) * (W - 46), Y = (z) => H - 16 - ((z - z0) / Math.max(1, z1 - z0)) * (H - 24);
      g.font = '10px sans-serif'; g.fillStyle = '#60757d'; g.strokeStyle = '#e3eaec';
      for (let i = 0; i <= 4; i++) { const z = z0 + ((z1 - z0) * i) / 4; g.beginPath(); g.moveTo(38, Y(z)); g.lineTo(W - 8, Y(z)); g.stroke(); g.fillText(`${Math.round(z)}`, 8, Y(z) + 3); g.fillText(`${Math.round((len * i) / 4)}`, X((len * i) / 4) - 8, H - 3); }
      for (const [d, z, cls] of out) { g.fillStyle = cls === 2 || cls === 8 ? '#8d6e4a' : '#2f8f4e'; g.fillRect(X(d), Y(z), 1.6, 1.6); }
    } catch (e) { console.warn(e); say(t('לא ניתן לקרוא את נתוני הליידר.')); } finally { busy = false; }
  }

  function clear() {
    result = null; popup?.remove(); if (map.getSource('lidar-grid')) removeOverlay(map, 'lidar-grid'); shape([]);
    document.querySelector('.ld-dock')?.remove(); const o = q('[data-out]'); if (o) o.replaceChildren(); say('');
  }
  function toggleChange(on) {
    if (map.getLayer('lidar-change')) { map.removeLayer('lidar-change'); map.removeSource('lidar-change'); }
    if (!on) return;
    map.addSource('lidar-change', { type: 'raster', tiles: [CHANGE], tileSize: 256, maxzoom: 17 });
    map.addLayer({ id: 'lidar-change', type: 'raster', source: 'lidar-change', paint: { 'raster-opacity': 0.8 } });
    map.fitBounds([[34.915, 32.53], [34.975, 32.56]], { padding: 40 });
  }
  function save(name, type, text) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  // ענן הנקודות על המפה; בטלפון סוגרים את הלוח כדי לראות את המפה
  function show3d(ring, title) { if (innerWidth < 800) panel.hidden = true; openViewer(map, ring, title); }
  async function park3d() {
    try {
      const cfg = ctx.allLayers.find((l) => l.itemId === BOUNDARY);
      const L = await ctx.load(cfg);
      // הטבעת הגדולה ביותר של גבול הפארק
      const rings = L.geojson.features.flatMap((f) => (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates).map((p) => p[0]));
      const size = (r) => Math.abs(r.reduce((s, p, i) => { const n = r[(i + 1) % r.length]; return s + p[0] * n[1] - n[0] * p[1]; }, 0));
      show3d(rings.sort((a, b) => size(b) - size(a))[0], t('כל הפארק'));
    } catch (e) { console.warn(e); say(t('לא ניתן לקרוא את נתוני הליידר.')); }
  }
  function open() {
    menu.hidden = true;
    document.querySelector('.tools-panel:not([hidden]) .tbl-x')?.click();
    panel.innerHTML = `<div class="acct-head"><b>ליידר: מבנה הצומח</b><button type="button" class="tbl-x" aria-label="סגירה">×</button></div>
      <div class="acct-msg">ניתוח ענן הנקודות משנת 2012: מסמנים שטח ומקבלים סיווג אוטומטי של מבנה הצומח.</div>
      <label class="an-l">גודל תא<select data-cell><option value="0">אוטומטי</option><option value="3">3 מ׳</option><option value="5">5 מ׳</option><option value="10">10 מ׳</option><option value="20">20 מ׳</option></select></label>
      <button type="button" class="acct-more an-run" data-draw>שרטוט שטח במפה</button>
      <div class="rs-title">תלת-ממד</div>
      <div class="cad-tools"><button type="button" data-3d-area>השטח שסימנתי</button><button type="button" data-3d-park>כל הפארק</button></div>
      <a class="ld-link" href="https://www.arcgis.com/home/webscene/viewer.html?url=https://tiles.arcgis.com/tiles/8lB32dT1LAPsoSlg/arcgis/rest/services/RH_3d_mesh/SceneServer" target="_blank" rel="noopener">מודל מצולם מרחפן (2019, אזור קטן) ←</a>
      <button type="button" class="acct-more" data-finish hidden>סיום השטח</button>
      <button type="button" class="acct-more" data-park>כל הפארק</button>
      <button type="button" class="acct-more" data-line>חתך ענן נקודות לאורך קו</button>
      <label class="an-l">תצוגה<select data-view><option value="class">מבנה הצומח</option><option value="height">גובה הצומח</option><option value="cover">אחוז כיסוי</option></select></label>
      <label class="so-range"><span>אטימות</span><input type="range" data-op min="0.2" max="1" step="0.05" value="0.8"></label>
      <div class="acct-msg" data-msg></div><div data-out></div>
      <label class="an-check"><input type="checkbox" data-change> שינוי בגובה הצומח 2005–2012</label>
      <div class="acct-msg">הסיווג הוא הערכה אוטומטית לפי צפיפות הנקודות בכל שכבת גובה, ואינו מחליף סקר שדה. מבנים נספרים כאובייקטים גבוהים.</div>`;
    panel.hidden = false;
    q('.tbl-x').addEventListener('click', () => { closeViewer(); stop(); clear(); toggleChange(false); panel.hidden = true; });
    q('[data-draw]').addEventListener('click', () => start('area'));
    q('[data-3d-park]').addEventListener('click', park3d);
    q('[data-3d-area]').addEventListener('click', () => { if (lastRing) return show3d(lastRing, t('השטח שסימנתי')); start('area'); then3d = true; });
    q('[data-line]').addEventListener('click', () => start('line'));
    q('[data-finish]').addEventListener('click', finish);
    q('[data-view]').value = view;
    q('[data-view]').addEventListener('change', (e) => { view = e.target.value; if (result) { paint(); report(); } });
    q('[data-op]').addEventListener('input', (e) => { if (map.getLayer('lidar-grid')) map.setPaintProperty('lidar-grid', 'raster-opacity', +e.target.value); });
    q('[data-change]').addEventListener('change', (e) => toggleChange(e.target.checked));
    q('[data-park]').addEventListener('click', async () => {
      stop(); say(t('טוען…'));
      try {
        const L = await ctx.load(ctx.allLayers.find((l) => l.itemId === BOUNDARY));
        const rings = L.geojson.features.flatMap(({ geometry: g }) => (g.type === 'Polygon' ? [g.coordinates[0]] : g.type === 'MultiPolygon' ? g.coordinates.map((p) => p[0]) : g.type === 'LineString' ? [g.coordinates] : g.coordinates));
        const ring = rings.sort((a, b) => b.length - a.length)[0];
        shape(ring, false); analyse(ring);
      } catch (e) { console.warn(e); say(t('לא ניתן לטעון את הנתונים.')); }
    });
  }
  menu.querySelector('[data-ld="open"]').addEventListener('click', open);
}
