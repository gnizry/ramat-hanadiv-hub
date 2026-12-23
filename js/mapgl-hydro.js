// אגנים ומי נגר: רשת זרימה, תתי-אגנים, אזורי הצטברות, ואגן ניקוז לכל נקודה עם אומדן נפח וספיקת שיא.
// מקור הגבהים: מודל הגבהים של רמת הנדיב (2012, כ-1 מ'), ישירות משירות התמונה ב-ArcGIS Online.
import { setOverlay, removeOverlay } from './mapgl-overlay.js';
import { t, lang } from './i18n.js';
import { rainSimulator } from './mapgl-rain.js';

const DTM = 'https://tiles.arcgis.com/tiles/8lB32dT1LAPsoSlg/arcgis/rest/services/RHDTM2012_1m/ImageServer';
const BOUNDARY = 'abbaafda33bc457998158d8bf818107f';
const num = (v, d = 0) => v.toLocaleString(lang === 'en' ? 'en-US' : 'he-IL', { maximumFractionDigits: d });
const PALETTE = [[141, 211, 199], [255, 237, 111], [190, 186, 218], [251, 128, 114], [128, 177, 211], [253, 180, 98], [179, 222, 105], [252, 205, 229], [188, 128, 189], [204, 235, 197]];
const SOILS = [[0.15, 'חורש צפוף'], [0.25, 'שיחייה ובתה'], [0.4, 'שטח פתוח או סלעי'], [0.6, 'קרקע חשופה או שרופה'], [0.85, 'אזור בנוי וסלול']];
const mx = (lon, z) => ((lon + 180) / 360) * 256 * 2 ** z;
const my = (lat, z) => ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * 256 * 2 ** z;
const lonOf = (x, z) => (x / (256 * 2 ** z)) * 360 - 180;
const latOf = (y, z) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / (256 * 2 ** z)))) * 180) / Math.PI;

let lerc;
const loadLerc = () => lerc || (lerc = new Promise((ok, fail) => { const s = document.createElement('script'); s.src = 'vendor/lerc.js'; s.onload = () => ok(window.Lerc); s.onerror = fail; document.head.append(s); }));

export function initHydro(ctx) {
  const { map } = ctx;
  const area = document.querySelector('.map-area'), menu = document.querySelector('#tools-menu');
  menu.insertAdjacentHTML('beforeend', '<button data-hy="open">אגנים ומי נגר</button>');
  const panel = document.createElement('div'); panel.className = 'acct-panel tools-panel an-panel'; panel.hidden = true; area.appendChild(panel);
  const q = (s) => panel.querySelector(s);
  let grid = null, net = null, basin = null, pts = null, worker = null, seq = 0, anim = 0, busy = false;
  const waiting = new Map();
  let sim = null;
  const say = (s) => { const m = q('[data-msg]'); if (m) m.textContent = s; };
  const ask = (msg, transfer) => new Promise((ok, fail) => {
    if (!worker) {
      worker = new Worker(new URL('./hydro-worker.js', import.meta.url), { type: 'module' });
      worker.onmessage = (e) => { waiting.get(e.data.id)?.ok(e.data); waiting.delete(e.data.id); };
      worker.onerror = (e) => { console.warn(e.message); waiting.forEach((w) => w.fail(e)); waiting.clear(); };
    }
    const id = ++seq; waiting.set(id, { ok, fail }); worker.postMessage({ ...msg, id }, transfer || []);
  });

  // --- קריאת מודל הגבהים ---------------------------------------------------------------------
  async function readDem(bbox) {
    const Lerc = await loadLerc();
    const wm = (bbox[2] - bbox[0]) * 93800, hm = (bbox[3] - bbox[1]) * 110940;
    const limit = innerWidth < 800 ? 1.5e6 : 5e6;
    let z = 17; while (z > 13 && (wm * hm) / (1.01 * 2 ** (17 - z)) ** 2 > limit) z--;
    const x0 = Math.floor(mx(bbox[0], z)), x1 = Math.ceil(mx(bbox[2], z)), y0 = Math.floor(my(bbox[3], z)), y1 = Math.ceil(my(bbox[1], z));
    const W = x1 - x0, H = y1 - y0, data = new Float32Array(W * H).fill(NaN);
    const jobs = [];
    for (let ty = Math.floor(y0 / 256); ty <= Math.floor((y1 - 1) / 256); ty++) for (let tx = Math.floor(x0 / 256); tx <= Math.floor((x1 - 1) / 256); tx++) jobs.push([tx, ty]);
    let done = 0, got = 0;
    await Promise.all(Array.from({ length: 8 }, async () => {
      for (let job = jobs.pop(); job; job = jobs.pop()) {
        const [tx, ty] = job, r = await fetch(`${DTM}/tile/${z}/${ty}/${tx}`).catch(() => null);
        say(`${t('קורא את מודל הגבהים…')} ${++done}`);
        if (!r?.ok) continue;
        const buf = await r.arrayBuffer(); if (buf.byteLength < 100) continue;
        const d = Lerc.decode(buf), v = d.pixels[0];
        for (let j = 0; j < 256; j++) {
          const gy = ty * 256 + j - y0; if (gy < 0 || gy >= H) continue;
          for (let i = 0; i < 256; i++) {
            const gx = tx * 256 + i - x0, k = j * d.width + i;
            if (gx < 0 || gx >= W || (d.maskData && !d.maskData[k]) || !(v[k] > -100 && v[k] < 2000)) continue;
            data[gy * W + gx] = v[k]; got++;
          }
        }
      }
    }));
    const lat = (bbox[1] + bbox[3]) / 2;
    const cell = (40075016.7 / (256 * 2 ** z)) * Math.cos((lat * Math.PI) / 180);
    const corners = [[lonOf(x0, z), latOf(y0, z)], [lonOf(x1, z), latOf(y0, z)], [lonOf(x1, z), latOf(y1, z)], [lonOf(x0, z), latOf(y1, z)]];
    return { W, H, x0, y0, z, cell, data, got, corners };
  }
  const lonlat = ([x, y]) => [lonOf(grid.x0 + x + 0.5, grid.z), latOf(grid.y0 + y + 0.5, grid.z)];

  async function run(bbox) {
    if (busy) return;
    busy = true; clear();
    try {
      say(t('קורא את מודל הגבהים…'));
      const d = await readDem(bbox);
      if (d.got < 100) return say(t('אין נתוני גבהים בשטח הזה. המודל מכסה את רמת הנדיב וסביבתה.'));
      say(t('מחשב זרימה…'));
      const z = d.data;
      grid = d;
      const r = await ask({ type: 'dem', W: d.W, H: d.H, cell: d.cell, z }, [z.buffer]);
      grid.depth = r.depth; grid.count = r.cells;
      await network();
      say(t('לחצו על כל נקודה במפה לקבלת אגן הניקוז שלה.'));
      q('[data-after]').hidden = false;
      sim = rainSimulator(map, q('[data-sim]'), {
        loadLayer: (id) => ctx.load(ctx.allLayers.find((l) => l.id === id)),
        grid: d, terrain: (factor) => ask({ type: 'terrain', factor }),
        // בזמן הסימולציה מסתירים את תתי-האגנים והשקעים, כדי שהמים יהיו ברורים
        onStart: () => { q('[data-basins]').checked = false; q('[data-pond]').checked = false; basin = null; paint(); report(); },
      });
      map.fitBounds([d.corners[3], d.corners[1]], { padding: 60, duration: 600 });
    } catch (e) { console.warn(e); say(t('החישוב נכשל.')); } finally { busy = false; }
  }
  const dunamCells = (dunam) => Math.max(20, (dunam * 1000) / grid.cell ** 2);
  async function network() {
    const min = +q('[data-min]').value;
    const r = await ask({ type: 'network', streamMin: dunamCells(min), basinMin: dunamCells(min * 10) });
    net = r; paint();
  }

  // --- ציור -----------------------------------------------------------------------------------
  function raster(id, on, colour, opacity) {
    if (map.getSource(id)) removeOverlay(map, id);
    if (!on) return;
    const cv = document.createElement('canvas'); cv.width = grid.W; cv.height = grid.H;
    const g = cv.getContext('2d'), img = g.createImageData(grid.W, grid.H);
    for (let i = 0; i < grid.W * grid.H; i++) { const c = colour(i); if (c) img.data.set(c, i * 4); }
    g.putImageData(img, 0, 0);
    setOverlay(map, id, cv, grid.corners, opacity);
  }
  function layers() {
    if (map.getSource('hydro')) return;
    map.addSource('hydro', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
    const line = (id, filter, paint) => map.addLayer({ id, type: 'line', source: 'hydro', filter, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint });
    const w = (k) => ['interpolate', ['linear'], ['zoom'], 12, ['*', ['get', 'w'], 0.5 * k], 17, ['*', ['get', 'w'], 1.4 * k]];
    line('hydro-case', ['==', ['get', 'k'], 'stream'], { 'line-color': '#fff', 'line-width': w(1.7), 'line-opacity': 0.7 });
    line('hydro-stream', ['==', ['get', 'k'], 'stream'], { 'line-color': '#1565c0', 'line-width': w(1) });
    line('hydro-flow', ['==', ['get', 'k'], 'stream'], { 'line-color': '#a5e4ff', 'line-width': w(0.5), 'line-dasharray': [0, 4, 3] });
    line('hydro-after', ['==', ['get', 'k'], 'after'], { 'line-color': '#d6336c', 'line-width': 4, 'line-dasharray': [1.5, 1] });
    line('hydro-long', ['==', ['get', 'k'], 'long'], { 'line-color': '#f76707', 'line-width': 3 });
    map.addLayer({ id: 'hydro-out', type: 'circle', source: 'hydro', filter: ['==', ['get', 'k'], 'out'], paint: { 'circle-radius': 7, 'circle-color': '#d6336c', 'circle-stroke-color': '#fff', 'circle-stroke-width': 2.5 } });
  }
  const line = (cells, props) => ({ type: 'Feature', properties: props, geometry: { type: 'LineString', coordinates: cells.map(lonlat) } });
  function features() {
    const f = [];
    if (net && q('[data-streams]').checked) net.lines.forEach((l) => f.push(line(l.cells, { k: 'stream', w: Math.min(6, 0.6 + l.order * 0.8), order: l.order, dunam: Math.round((l.area * grid.cell ** 2) / 1000) })));
    if (basin) {
      if (basin.after.length > 1) f.push(line(basin.after, { k: 'after' }));
      if (basin.path.length > 1) f.push(line(basin.path, { k: 'long' }));
      f.push({ type: 'Feature', properties: { k: 'out' }, geometry: { type: 'Point', coordinates: lonlat(basin.outlet) } });
    }
    return f;
  }
  function paint() {
    if (!grid || !net) return;
    const { id, size } = net.basins;
    raster('hydro-basins', q('[data-basins]').checked && !basin, (i) => { const b = id[i]; return b && size[b] > 200 ? [...PALETTE[b % PALETTE.length], 150] : null; }, 0.75);
    raster('hydro-pond', q('[data-pond]').checked, (i) => (grid.depth[i] > 0.15 ? [13, 71, 161, Math.min(230, 90 + grid.depth[i] * 140)] : null), 0.9);
    raster('hydro-catch', !!basin, (i) => (basin.mask[i] ? [214, 51, 108, 90] : null), 1);
    layers();
    map.getSource('hydro').setData({ type: 'FeatureCollection', features: features() });
    ['hydro-case', 'hydro-stream', 'hydro-flow', 'hydro-long', 'hydro-after', 'hydro-out'].forEach((l) => map.moveLayer(l));
    animate();
  }
  // אנימציה של כיוון הזרימה לאורך הנחלים
  function animate() {
    cancelAnimationFrame(anim);
    let last = -1;
    const frame = (now) => {
      if (!map.getLayer('hydro-flow')) return;
      const step = Math.floor(now / 90) % 14;
      if (step !== last) {
        last = step;
        const k = step / 2; // מקטע באורך 3 ורווח 4, מוזז בכל צעד
        map.setPaintProperty('hydro-flow', 'line-dasharray', k <= 4 ? [0, k, 3, 4 - k] : [k - 4, 4, 7 - k, 0]);
      }
      anim = requestAnimationFrame(frame);
    };
    anim = requestAnimationFrame(frame);
  }

  // --- אגן ניקוז לנקודה ------------------------------------------------------------------------
  async function pick(at) {
    if (busy) return;
    busy = true;
    try {
      const x = Math.floor(mx(at.lng, grid.z) - grid.x0), y = Math.floor(my(at.lat, grid.z) - grid.y0);
      if (x < 0 || y < 0 || x >= grid.W || y >= grid.H) return say(t('הנקודה מחוץ לשטח המחושב.'));
      const r = await ask({ type: 'catchment', x, y, snap: Math.ceil(20 / grid.cell) });
      if (!r.result) return say(t('אין נתוני גבהים בנקודה הזו.'));
      basin = r.result; say(basin.edge ? t('שימו לב: האגן מגיע לקצה השטח המחושב, וייתכן שהוא גדול יותר.') : '');
      paint(); report();
      q("[data-out]").scrollIntoView({ block: "nearest", behavior: "smooth" });
    } finally { busy = false; }
  }
  function report() {
    const box = q('[data-out]'); if (!box) return;
    if (!basin) return box.replaceChildren();
    const m2 = basin.cells * grid.cell ** 2, C = +q('[data-c]').value, rain = +q('[data-rain]').value || 0, hour = +q('[data-int]').value || 0;
    box.innerHTML = `<div class="trip-facts"><div><b>${num(m2 / 1000, 1)}</b><small>שטח האגן (דונם)</small></div><div><b>${num(basin.length)}</b><small>מסלול הזרימה הארוך (מ׳)</small></div><div><b>${num(basin.slope, 1)}%</b><small>שיפוע ממוצע</small></div><div><b>${num(basin.hi - basin.lo)}</b><small>הפרש גבהים (מ׳)</small></div></div>
      <div class="trip-facts"><div><b>${num((m2 * rain * C) / 1000)}</b><small>נפח נגר מאירוע (מ"ק)</small></div><div><b>${num((C * hour * m2) / 3.6e6, (C * hour * m2) / 3.6e6 < 0.1 ? 3 : 2)}</b><small>ספיקת שיא (מ"ק לשנייה)</small></div></div>
      <div class="cad-tools"><button type="button" data-geo>הורדת האגן (GeoJSON)</button><button type="button" data-drop>ניקוי האגן</button></div>`;
    q('[data-geo]').addEventListener('click', () => {
      const info = { area_dunam: +(m2 / 1000).toFixed(1), flow_length_m: Math.round(basin.length), slope_pct: +basin.slope.toFixed(1), runoff_coef: C, rain_mm: rain, volume_m3: Math.round((m2 * rain * C) / 1000), peak_m3s: +((C * hour * m2) / 3.6e6).toFixed(3) };
      save('catchment.geojson', { type: 'FeatureCollection', features: [{ type: 'Feature', properties: info, geometry: { type: 'MultiPolygon', coordinates: outline(basin.mask) } }, line(basin.path, { name: 'longest flow path' })] });
    });
    q('[data-drop]').addEventListener('click', () => { basin = null; say(''); paint(); report(); });
  }
  // גבול המסכה כפוליגון: אוספים את צלעות התאים שבקצה ומחברים לטבעות
  function outline(mask) {
    const { W, H } = grid, next = new Map(), key = (x, y) => y * (W + 1) + x;
    const inside = (x, y) => x >= 0 && y >= 0 && x < W && y < H && mask[y * W + x];
    const edge = (a, b) => { if (!next.has(a)) next.set(a, []); next.get(a).push(b); };
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (!inside(x, y)) continue;
      if (!inside(x, y - 1)) edge(key(x, y), key(x + 1, y));
      if (!inside(x + 1, y)) edge(key(x + 1, y), key(x + 1, y + 1));
      if (!inside(x, y + 1)) edge(key(x + 1, y + 1), key(x, y + 1));
      if (!inside(x - 1, y)) edge(key(x, y + 1), key(x, y));
    }
    const rings = [];
    for (const [start, list] of next) {
      while (list.length) {
        const ring = [start];
        for (let at = list.pop(); at !== start && at != null; at = next.get(at)?.pop()) ring.push(at);
        ring.push(start);
        const pts2 = ring.map((k) => [k % (W + 1), Math.floor(k / (W + 1))]);
        const corners = pts2.filter((p, i) => !i || i === pts2.length - 1 || (pts2[i - 1][0] - p[0]) * (pts2[i + 1][1] - p[1]) !== (pts2[i - 1][1] - p[1]) * (pts2[i + 1][0] - p[0]));
        if (corners.length > 4) rings.push(corners.map(([x, y]) => [lonOf(grid.x0 + x, grid.z), latOf(grid.y0 + y, grid.z)]));
      }
    }
    return rings.sort((a, b) => b.length - a.length).slice(0, 1).map((r) => [r]);
  }
  function save(name, data) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/geo+json' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  function clear() {
    sim?.destroy(); sim = null;
    cancelAnimationFrame(anim); grid = null; net = null; basin = null;
    ['hydro-basins', 'hydro-pond', 'hydro-catch'].forEach((id) => map.getSource(id) && removeOverlay(map, id));
    ['hydro-case', 'hydro-stream', 'hydro-flow', 'hydro-long', 'hydro-after', 'hydro-out'].forEach((l) => map.getLayer(l) && map.removeLayer(l));
    if (map.getSource('hydro')) map.removeSource('hydro');
    const o = q('[data-out]'); if (o) { o.replaceChildren(); q('[data-after]').hidden = true; }
  }
  function close() { panel.hidden = true; pts = null; window.__drawing = false; map.getCanvas().style.cursor = ''; clear(); }

  async function park() {
    const cfg = ctx.allLayers.find((l) => l.itemId === BOUNDARY), L = await ctx.load(cfg);
    const all = L.geojson.features.flatMap((f) => (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates).flatMap((p) => p[0]));
    const xs = all.map((p) => p[0]), ys = all.map((p) => p[1]);
    run([Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]);
  }
  function open() {
    menu.hidden = true;
    document.querySelector('.tools-panel:not([hidden]) .tbl-x')?.click();
    panel.innerHTML = `<div class="acct-head"><b>אגנים ומי נגר</b><button type="button" class="tbl-x" aria-label="סגירה">×</button></div>
      <div class="acct-msg">לאן זורמים המים? החישוב לפי מודל הגבהים של רמת הנדיב (2012, כ-1 מטר).</div>
      <div class="cad-tools"><button type="button" data-park>כל הפארק</button><button type="button" data-view>השטח שעל המסך</button><button type="button" data-box>סימון מלבן</button></div>
      <div class="acct-msg" data-msg></div>
      <div data-after hidden>
        <label class="sg-check"><input type="checkbox" data-streams checked> <span>ערוצי זרימה</span></label>
        <label class="sg-check"><input type="checkbox" data-basins checked> <span>תתי-אגנים</span></label>
        <label class="sg-check"><input type="checkbox" data-pond> <span>שקעים שבהם מים עשויים להצטבר</span></label>
        <label class="an-l">ערוץ מתחיל משטח ניקוז של<select data-min><option value="2">2 דונם</option><option value="5">5 דונם</option><option value="10" selected>10 דונם</option><option value="30">30 דונם</option><option value="100">100 דונם</option></select></label>
        <div class="rs-title">אומדן נגר לאגן</div>
        <label class="an-l">גשם באירוע (מ"מ)<input type="number" data-rain min="0" value="50"></label>
        <label class="an-l">עוצמת שיא (מ"מ לשעה)<input type="number" data-int min="0" value="30"></label>
        <label class="an-l">כיסוי הקרקע<select data-c>${SOILS.map(([v, n], i) => `<option value="${v}"${i === 1 ? ' selected' : ''}>${n}</option>`).join('')}</select></label>
      </div>
      <div data-out></div>
      <div data-sim></div>
      <div class="rs-src">אומדן ראשוני: אינו כולל מעבירי מים, תעלות, שינויים מאז 2012. מפת האגנים והזרימה אינה מביאה בחשבון חידור משתנה. לתכנון יש להיעזר בהידרולוג.</div>`;
    panel.hidden = false; window.__drawing = true;
    q('.tbl-x').addEventListener('click', close);
    q('[data-park]').addEventListener('click', () => { pts = null; park().catch((e) => { console.warn(e); say(t('החישוב נכשל.')); }); });
    q('[data-view]').addEventListener('click', () => {
      pts = null;
      const b = map.getBounds(), c = map.getCenter();
      // עד 4 ק"מ סביב מרכז המסך
      run([Math.max(b.getWest(), c.lng - 0.021), Math.max(b.getSouth(), c.lat - 0.018), Math.min(b.getEast(), c.lng + 0.021), Math.min(b.getNorth(), c.lat + 0.018)]);
    });
    q('[data-box]').addEventListener('click', () => { pts = []; map.getCanvas().style.cursor = 'crosshair'; say(t('לחצו בפינה אחת ואחר כך בפינה הנגדית.')); });
    ['[data-streams]', '[data-basins]', '[data-pond]'].forEach((s) => q(s).addEventListener('change', paint));
    q('[data-min]').addEventListener('change', () => network());
    ['[data-rain]', '[data-int]', '[data-c]'].forEach((s) => q(s).addEventListener('input', report));
  }
  menu.querySelector('[data-hy="open"]').addEventListener('click', open);
  map.on('click', (e) => {
    if (panel.hidden) return;
    if (pts) {
      pts.push([e.lngLat.lng, e.lngLat.lat]);
      if (pts.length < 2) return;
      const [a, b] = pts; pts = null; map.getCanvas().style.cursor = '';
      return run([Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])]);
    }
    if (grid) pick(e.lngLat);
  });
}
