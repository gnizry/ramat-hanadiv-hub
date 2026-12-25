// סינון ישויות בשכבת קלט של כלי ניתוח: תנאים על שדות ו/או תנאי מיקום.
// הבחירה מודגשת על המפה עם ספירה, והכלי מקבל רק את מה שנבחר.
import { loadTurf, readable, testValue } from './mapgl-analysis.js';
import { searchableSelect } from './layer-picker.js';
import { t } from './i18n.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const OPS = { eq: 'שווה ל־', ne: 'שונה מ־', has: 'מכיל', starts: 'מתחיל ב־', in: 'אחד מתוך (פסיקים)', gt: 'גדול מ־', gte: 'גדול או שווה', lt: 'קטן מ־', lte: 'קטן או שווה', between: 'בין (שני ערכים)', empty: 'ריק', nempty: 'לא ריק' };
const SIZE = { esriGeometryPolygon: 'שטח (דונם)', esriGeometryPolyline: 'אורך (מ׳)' };
const sizeOf = (turf, type, ft) => (type === 'esriGeometryPolygon' ? turf.area(ft) / 1000 : turf.length(ft, { units: 'kilometers' }) * 1000).toFixed(2);
const geo = (features) => ({ type: 'FeatureCollection', features });
const feature = (geometry) => ({ type: 'Feature', properties: {}, geometry });
const LAYERS = ['tbf-area-f', 'tbf-area-l', 'tbf-area-p', 'tbf-sel-f', 'tbf-sel-l', 'tbf-sel-p'];
let serial = 0;

// --- תצוגה ושרטוט על המפה (משותף לכל המסננים) ----------------------------------------------
function show(map, id, features) {
  if (!map.getSource(id)) {
    if (!features.length) return;
    if (!map.getSource('tbf-area')) map.addSource('tbf-area', { type: 'geojson', data: geo([]) });
    if (!map.getSource('tbf-sel')) map.addSource('tbf-sel', { type: 'geojson', data: geo([]) });
    const poly = ['==', ['geometry-type'], 'Polygon'], pt = ['==', ['geometry-type'], 'Point'];
    map.addLayer({ id: 'tbf-area-f', type: 'fill', source: 'tbf-area', filter: poly, paint: { 'fill-color': '#7c3aed', 'fill-opacity': 0.08 } });
    map.addLayer({ id: 'tbf-area-l', type: 'line', source: 'tbf-area', paint: { 'line-color': '#7c3aed', 'line-width': 1.6, 'line-dasharray': [3, 2] } });
    map.addLayer({ id: 'tbf-area-p', type: 'circle', source: 'tbf-area', filter: pt, paint: { 'circle-radius': 5, 'circle-color': '#7c3aed', 'circle-stroke-color': '#fff', 'circle-stroke-width': 2 } });
    map.addLayer({ id: 'tbf-sel-f', type: 'fill', source: 'tbf-sel', filter: poly, paint: { 'fill-color': '#00d5ff', 'fill-opacity': 0.3 } });
    map.addLayer({ id: 'tbf-sel-l', type: 'line', source: 'tbf-sel', filter: ['!=', ['geometry-type'], 'Point'], paint: { 'line-color': '#00a9d6', 'line-width': 3 } });
    map.addLayer({ id: 'tbf-sel-p', type: 'circle', source: 'tbf-sel', filter: pt, paint: { 'circle-radius': 8, 'circle-color': '#00d5ff', 'circle-opacity': 0.35, 'circle-stroke-color': '#00799a', 'circle-stroke-width': 2 } });
  }
  map.getSource(id).setData(geo(features));
  LAYERS.forEach((l) => map.moveLayer(l));
}

let drawing = null; // { map, kind, pts, done, preview }
export function stopDraw() {
  if (!drawing) return;
  const { map, click, dbl } = drawing;
  map.off('click', click); map.off('dblclick', dbl);
  window.__drawing = false; map.getCanvas().style.cursor = '';
  setTimeout(() => map.doubleClickZoom.enable(), 300);
  drawing = null;
}
// kind: ‏point (נקודה אחת), ‏points (כמה נקודות), ‏line, ‏poly
const MIN = { point: 1, points: 1, line: 2, poly: 3 };
export function startDraw(map, kind, preview, done) {
  stopDraw();
  const pts = [];
  const shapeOf = () => (kind === 'poly' ? { type: 'Polygon', coordinates: [[...pts, pts[0]]] } : kind === 'line' ? { type: 'LineString', coordinates: pts } : kind === 'points' ? { type: 'MultiPoint', coordinates: pts } : { type: 'Point', coordinates: pts[0] });
  const finish = () => {
    if (pts.length < MIN[kind]) return;
    stopDraw(); done(shapeOf());
  };
  const click = (e) => {
    const p = [e.lngLat.lng, e.lngLat.lat], last = pts[pts.length - 1];
    if (last) { const a = map.project(last), b = map.project(p); if (Math.hypot(a.x - b.x, a.y - b.y) < 6) return; } // לחיצה כפולה
    pts.push(p);
    if (kind === 'point') return finish();
    const outline = kind === 'poly' && pts.length > 2 ? { type: 'Polygon', coordinates: [[...pts, pts[0]]] } : kind !== 'points' && pts.length > 1 ? { type: 'LineString', coordinates: pts } : null;
    preview([...(outline ? [feature(outline)] : []), ...pts.map((x) => feature({ type: 'Point', coordinates: x }))]);
  };
  const dbl = (e) => { e.preventDefault(); finish(); };
  window.__drawing = true; map.doubleClickZoom.disable(); map.getCanvas().style.cursor = 'crosshair';
  map.on('click', click); map.on('dblclick', dbl);
  drawing = { map, click, dbl, finish };
}
// סיום מבחוץ (כפתור "סיום")
export function finishDraw() { drawing?.finish(); }
// תצוגת השרטוט על המפה
export function showSketch(map, features) { show(map, 'tbf-area', features); }

export function clearFilterMarks(map) {
  stopDraw();
  if (map.getSource('tbf-sel')) { show(map, 'tbf-sel', []); show(map, 'tbf-area', []); }
}

// --- מסנן של שכבת קלט אחת ------------------------------------------------------------------
export function inputFilter(ctx, host, { layerOptions, loaded, byKey }) {
  const { map } = ctx, n = ++serial;
  let key = '', data = null, shape = null, token = 0, timer;
  const box = document.createElement('details'); box.className = 'tb-filter'; box.hidden = true;
  host.append(box);
  const q = (s) => box.querySelector(s);

  function render() {
    box.innerHTML = `<summary><span>סינון ישויות</span><em data-count></em></summary>
      <div class="tb-fbody">
        <b class="tb-fh">לפי תנאים</b>
        <div data-conds></div>
        <div class="an-condbar"><button type="button" class="an-add" data-add>+ תנאי נוסף</button><select data-logic hidden><option value="and">כל התנאים</option><option value="or">אחד התנאים לפחות</option></select></div>
        <datalist id="tbf-values-${n}"></datalist>
        <b class="tb-fh">לפי מיקום</b>
        <select data-where><option value="">ללא הגבלה</option><option value="poly">בתוך שטח שאשרטט</option><option value="point">במרחק מנקודה שאבחר במפה</option><option value="touch">חופף או נוגע בשכבה אחרת</option><option value="near">במרחק מישויות של שכבה אחרת</option></select>
        <div data-src-row hidden><select data-src>${layerOptions({})}</select></div>
        <label data-dist-row hidden>מרחק (מטרים)<input data-dist type="number" min="0" step="10" value="100"></label>
        <div data-draw-row hidden class="tb-frow"><button type="button" data-draw></button><button type="button" data-finish hidden>סיום השטח</button></div>
        <div class="acct-msg" data-hint></div>
        <label class="tb-fnot" data-not-row hidden><input type="checkbox" data-not> להפך: רק מה שלא עונה על תנאי המיקום</label>
        <div class="tb-frow"><button type="button" data-reset>ניקוי הסינון</button></div>
      </div>`;
    searchableSelect(q('[data-src]'));
    q('[data-add]').addEventListener('click', addCond);
    q('[data-logic]').addEventListener('change', update);
    q('[data-where]').addEventListener('change', () => { stopDraw(); shape = null; rows(); update(); });
    q('[data-src]').addEventListener('change', update);
    q('[data-dist]').addEventListener('input', update);
    q('[data-not]').addEventListener('change', update);
    q('[data-reset]').addEventListener('click', () => { stopDraw(); shape = null; render(); addCond(); box.open = true; update(); });
    q('[data-draw]').addEventListener('click', () => {
      const poly = q('[data-where]').value === 'poly';
      shape = null; update();
      q('[data-hint]').textContent = t(poly ? 'לחצו במפה על פינות השטח, ולחיצה כפולה לסיום.' : 'לחצו על נקודה במפה.');
      q('[data-finish]').hidden = !poly;
      startDraw(map, poly ? 'poly' : 'point', (f) => show(map, 'tbf-area', f), (s) => {
        shape = s; q('[data-finish]').hidden = true; q('[data-hint]').textContent = t(poly ? 'השטח נקלט.' : 'הנקודה נקלטה.'); update();
      });
    });
    q('[data-finish]').addEventListener('click', () => drawing?.finish());
    rows();
  }
  function rows() {
    const w = q('[data-where]').value;
    q('[data-src-row]').hidden = !(w === 'touch' || w === 'near');
    q('[data-dist-row]').hidden = !(w === 'point' || w === 'near');
    q('[data-draw-row]').hidden = !(w === 'point' || w === 'poly');
    q('[data-not-row]').hidden = !w;
    q('[data-draw]').textContent = t(w === 'point' ? 'בחירת נקודה במפה' : 'שרטוט שטח במפה');
    q('[data-finish]').hidden = true; q('[data-hint]').textContent = '';
  }
  function addCond() {
    if (!data) return;
    const conds = q('[data-conds]'), row = document.createElement('div'); row.className = 'an-cond';
    const size = SIZE[data.type];
    row.innerHTML = `<select data-field><option value="">${t('שדה…')}</option>${size ? `<option value="__size">${t(size)}</option>` : ''}${data.fields.map((f) => `<option value="${esc(f.name)}">${esc(f.name)}</option>`).join('')}</select>
      <select data-op>${Object.entries(OPS).map(([v, s]) => `<option value="${v}">${t(s)}</option>`).join('')}</select>
      <input data-val list="tbf-values-${n}" placeholder="${t('ערך')}"><input data-val2 list="tbf-values-${n}" placeholder="${t('עד ערך')}" hidden><button type="button" class="an-del" aria-label="${t('הסרת תנאי')}">×</button>`;
    const field = row.querySelector('[data-field]'), op = row.querySelector('[data-op]');
    // הצעת הערכים הקיימים בשדה
    const suggest = () => {
      const values = [...new Set(data.features.map((f) => String(f.properties[field.value] ?? '')).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'he', { numeric: true })).slice(0, 200);
      q('datalist').innerHTML = values.map((v) => `<option value="${esc(v)}">`).join('');
    };
    field.addEventListener('change', () => { suggest(); row.querySelectorAll('input').forEach((i) => { i.value = ''; }); update(); });
    row.querySelectorAll('input').forEach((i) => { i.addEventListener('focus', suggest); i.addEventListener('input', update); });
    op.addEventListener('change', () => { row.querySelector('[data-val]').hidden = /empty/.test(op.value); row.querySelector('[data-val2]').hidden = op.value !== 'between'; update(); });
    row.querySelector('.an-del').addEventListener('click', () => { row.remove(); if (!conds.children.length) addCond(); q('[data-logic]').hidden = conds.children.length < 2; update(); });
    conds.append(row);
    q('[data-logic]').hidden = conds.children.length < 2;
  }

  function rules() {
    return [...box.querySelectorAll('.an-cond')].map((row) => ({ name: row.querySelector('[data-field]').value, op: row.querySelector('[data-op]').value, val: row.querySelector('[data-val]').value.trim(), val2: row.querySelector('[data-val2]').value.trim() }))
      .filter((r) => r.name && (/empty/.test(r.op) || r.val !== ''));
  }

  // הסינון עצמו. חוזר null אם לא הוגדר שום תנאי.
  // בתצוגה מקדימה, תנאי מיקום שעוד לא הושלם (אין שטח, נקודה או שכבה) פשוט לא נלקח בחשבון
  async function select(turf, features, type, preview) {
    const list = rules();
    let w = q('[data-where]').value;
    if (preview && ((w === 'poly' || w === 'point') ? !shape : (w === 'touch' || w === 'near') && !q('[data-src]').value)) w = '';
    if (!list.length && !w) return null;
    let areas = null;
    const dist = Math.max(0, +q('[data-dist]').value || 0) / 1000;
    if (w === 'poly' || w === 'point') {
      if (!shape) throw new Error(t(w === 'point' ? 'בחרו קודם נקודה במפה.' : 'שרטטו קודם שטח במפה.'));
      areas = [w === 'poly' ? feature(shape) : turf.circle(shape.coordinates, dist || 0.001, { units: 'kilometers', steps: 64 })];
    } else if (w) {
      const src = q('[data-src]').value;
      if (!src) throw new Error(t('בחרו את השכבה שלידה מחפשים.'));
      areas = (await loaded(src)).geojson.features.filter((f) => f.geometry);
      if (w === 'near' && dist) areas = areas.map((f) => turf.buffer(f, dist, { units: 'kilometers' })).filter(Boolean);
    }
    const boxes = areas?.map((a) => ({ a, b: turf.bbox(a) }));
    const not = q('[data-not]').checked, any = q('[data-logic]').value === 'or';
    const inArea = (f) => {
      const b = turf.bbox(f);
      return boxes.some((x) => b[0] <= x.b[2] && b[2] >= x.b[0] && b[1] <= x.b[3] && b[3] >= x.b[1] && turf.booleanIntersects(f, x.a));
    };
    const value = (f, name) => String((name === '__size' ? sizeOf(turf, type, f) : f.properties[name]) ?? '');
    const out = features.filter((f) => (!list.length || list[any ? 'some' : 'every']((r) => testValue(value(f, r.name), r.op, r.val, r.val2))) && (!boxes || inArea(f) !== not));
    return { out, areas: w && w !== 'touch' ? areas : [] };
  }

  // ספירה והדגשה אחרי כל שינוי
  function update() {
    clearTimeout(timer);
    timer = setTimeout(async () => {
      const my = ++token, count = q('[data-count]');
      try {
        const turf = await loadTurf();
        if (!data) return;
        const result = await select(turf, data.features, data.type, true);
        if (my !== token || !box.isConnected) return;
        count.textContent = result ? `${result.out.length.toLocaleString('en')} / ${data.features.length.toLocaleString('en')}` : '';
        box.classList.toggle('is-on', !!result);
        show(map, 'tbf-sel', result ? result.out : []);
        if (!drawing) show(map, 'tbf-area', result?.areas || []);
      } catch (e) { if (my === token) { count.textContent = ''; box.classList.remove('is-on'); q('[data-hint]').textContent = e.message; } }
    }, 250);
  }

  return {
    // נקרא כשנבחרת שכבה אחרת
    async layer(next) {
      if (next === key) return;
      key = next; data = null; shape = null; token++; stopDraw();
      box.hidden = true; box.open = false; box.classList.remove('is-on');
      clearFilterMarks(map);
      if (!key) return;
      const L = await loaded(key); if (next !== key) return;
      const { fields, features } = readable(ctx, byKey(key), L);
      data = { fields, features, type: L.meta.geometryType };
      render(); addCond(); box.hidden = false;
    },
    async apply(turf, features, type) {
      const result = data ? await select(turf, features, type) : null;
      return result ? result.out : features;
    },
    active: () => box.classList.contains('is-on'),
  };
}
