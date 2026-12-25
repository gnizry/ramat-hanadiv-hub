// ניתוח ושאילתות: סינון שכבה לפי ערך ו/או לפי מיקום (מרחק מנקודה או משכבה אחרת, בתוך שטח משורטט), סיכום, טבלה וייצוא.
// הכל מחושב בדפדפן (Turf.js, נטען רק כשפותחים את הכלי).
import { showTable } from './mapgl-table.js';
import { searchableSelect } from './layer-picker.js';
import { t, lang } from './i18n.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const HIDDEN = /^(objectid|fid|globalid|shape|shape__area|shape__length|creationdate|creator|editdate|editor)$/i;
const num = (v, d = 0) => v.toLocaleString(lang === 'en' ? 'en-US' : 'he-IL', { maximumFractionDigits: d });

let turfPromise;
export const loadTurf = () => (turfPromise ||= new Promise((ok, fail) => {
  const s = document.createElement('script'); s.src = 'vendor/turf.min.js';
  s.onload = () => ok(window.turf); s.onerror = () => { turfPromise = null; fail(new Error('turf')); };
  document.head.appendChild(s);
}));

// ישויות עם שמות שדות קריאים (כינוי) וערכי קוד מפוענחים, לשימוש כלי הניתוח
export function readable(ctx, cfg, L) {
  const seen = new Set();
  const fields = (L.meta.fields || []).filter((f) => !HIDDEN.test(f.name) && f.type !== 'esriFieldTypeGeometry').map((f) => {
    let name = ctx.fieldLabel({ name: f.name, alias: f.alias }, cfg) || f.alias || f.name;
    if (seen.has(name)) name = `${name} (${f.name})`;
    seen.add(name);
    return { f, name, numeric: /Integer|Double|Single/.test(f.type) && !f.domain };
  });
  const value = ({ f, numeric }, v) => {
    if (v == null || v === '') return numeric ? null : '';
    const dom = f.domain?.codedValues?.find((c) => c.code === v); if (dom) return String(dom.name);
    if (f.type === 'esriFieldTypeDate') return new Date(v).toISOString().slice(0, 10);
    return numeric ? Number(v) : String(v);
  };
  const features = L.geojson.features.filter((ft) => ft.geometry).map((ft) => ({ type: 'Feature', geometry: ft.geometry, properties: Object.fromEntries(fields.map((x) => [x.name, value(x, ft.properties?.[x.f.name])])) }));
  return { fields, features };
}

// השוואת ערך (כטקסט) לתנאי. משמש גם את סינון שכבות הקלט בארגז הכלים
const compare = (v, val) => (!isNaN(v) && !isNaN(val) ? +v - +val : v.toLowerCase().localeCompare(val.toLowerCase(), 'he', { numeric: true }));
export const testValue = (v, op, val, val2) => {
  const a = v.toLowerCase(), b = val.toLowerCase();
  const same = (x) => a === x || (a !== '' && !isNaN(a) && +a === +x);
  if (op === 'empty' || op === 'nempty') return (v === '') === (op === 'empty');
  if (op === 'has') return a.includes(b);
  if (op === 'starts') return a.startsWith(b);
  if (op === 'in') return b.split(',').map((x) => x.trim()).filter(Boolean).some(same);
  if (op === 'eq' || op === 'ne') return same(b) === (op === 'eq');
  if (v === '') return false;
  const c = compare(v, val);
  if (op === 'between') { const d = compare(v, val2 || val); return (c >= 0 && d <= 0) || (c <= 0 && d >= 0); }
  return op === 'gt' ? c > 0 : op === 'gte' ? c >= 0 : op === 'lt' ? c < 0 : c <= 0;
};

export function initAnalysis(ctx) {
  const { map } = ctx;
  const area = document.querySelector('.map-area'), menu = document.querySelector('#tools-menu');
  const panel = document.createElement('div'); panel.className = 'acct-panel tools-panel an-panel'; panel.hidden = true; area.appendChild(panel);
  // נפתח מארגז הכלים
  ctx.openQuery = () => {
    document.querySelector('.tools-panel:not([hidden]) .tbl-x')?.click(); // סגירת כלי אחר שפתוח
    open();
  };

  const layers = () => ctx.allLayers.filter((l) => l.style !== 'contours' && l.style !== 'places' && l.category.id !== 'imagery');
  const byKey = (k) => ctx.allLayers.find((l) => ctx.layerKey(l) === k);
  const load = async (key) => {
    const L = await ctx.load(byKey(key));
    if (L.kind !== 'feature') throw new Error(t('לשכבה הזו אין נתונים לשאילתה (שכבת תמונה)'));
    return L;
  };
  const fieldsOf = (L) => (L.meta.fields || []).filter((f) => !HIDDEN.test(f.name) && f.type !== 'esriFieldTypeGeometry');
  const labelOf = (f, cfg) => ctx.fieldLabel({ name: f.name, alias: f.alias }, cfg) || f.alias || f.name;
  const valueOf = (f, v) => {
    if (v == null || v === '') return '';
    const dom = f.domain?.codedValues?.find((c) => c.code === v); if (dom) return String(dom.name);
    if (f.type === 'esriFieldTypeDate') return new Date(v).toISOString().slice(0, 10);
    return String(v);
  };

  // --- ציור נקודה / שטח על המפה ------------------------------------------------------------
  let shape = null, pts = [], drawing = null;
  const geo = (features) => ({ type: 'FeatureCollection', features });
  function ensureSources() {
    if (map.getSource('an-area')) return;
    map.addSource('an-area', { type: 'geojson', data: geo([]) });
    map.addSource('an-res', { type: 'geojson', data: geo([]) });
    const poly = ['==', ['geometry-type'], 'Polygon'], pt = ['==', ['geometry-type'], 'Point'];
    map.addLayer({ id: 'an-area-f', type: 'fill', source: 'an-area', filter: poly, paint: { 'fill-color': '#7c3aed', 'fill-opacity': 0.08 } });
    map.addLayer({ id: 'an-area-l', type: 'line', source: 'an-area', paint: { 'line-color': '#7c3aed', 'line-width': 1.6, 'line-dasharray': [3, 2] } });
    map.addLayer({ id: 'an-area-p', type: 'circle', source: 'an-area', filter: pt, paint: { 'circle-radius': 5, 'circle-color': '#7c3aed', 'circle-stroke-color': '#fff', 'circle-stroke-width': 2 } });
    map.addSource('an-zones', { type: 'geojson', data: geo([]) });
    map.addLayer({ id: 'an-zones-f', type: 'fill', source: 'an-zones', paint: { 'fill-color': ['get', 'c'], 'fill-opacity': 0.65 } });
    map.addLayer({ id: 'an-zones-l', type: 'line', source: 'an-zones', paint: { 'line-color': '#4a1d6b', 'line-width': 1 } });
    map.addLayer({ id: 'an-zones-t', type: 'symbol', source: 'an-zones', layout: { 'text-field': ['get', 't'], 'text-font': ['Noto Sans Bold'], 'text-size': 13 }, paint: { 'text-color': '#2b0f45', 'text-halo-color': '#fff', 'text-halo-width': 1.6 } });
    map.addLayer({ id: 'an-res-f', type: 'fill', source: 'an-res', filter: poly, paint: { 'fill-color': '#ffd400', 'fill-opacity': 0.4 } });
    map.addLayer({ id: 'an-res-c', type: 'line', source: 'an-res', filter: ['!=', ['geometry-type'], 'Point'], paint: { 'line-color': '#e0a800', 'line-width': 3.5 } });
    map.addLayer({ id: 'an-res-p', type: 'circle', source: 'an-res', filter: pt, paint: { 'circle-radius': 15, 'circle-color': '#ffd400', 'circle-opacity': 0.25, 'circle-stroke-color': '#e0a800', 'circle-stroke-width': 3 } });
  }
  function setData(id, features) { ensureSources(); map.getSource(id).setData(geo(features)); ['an-zones-f', 'an-zones-l', 'an-area-f', 'an-area-l', 'an-area-p', 'an-res-f', 'an-res-c', 'an-res-p', 'an-zones-t'].forEach((l) => map.moveLayer(l)); }
  const f = (geometry) => ({ type: 'Feature', properties: {}, geometry });
  function drawPreview() {
    const list = [];
    if (drawing === 'poly' || shape?.type === 'Polygon') {
      const ring = shape?.coordinates[0] || pts;
      if (ring.length > 2) list.push(f({ type: 'Polygon', coordinates: [shape ? ring : [...ring, ring[0]]] }));
      else if (ring.length === 2) list.push(f({ type: 'LineString', coordinates: ring }));
      if (!shape) pts.forEach((p) => list.push(f({ type: 'Point', coordinates: p })));
    } else if (shape) list.push(f(shape));
    setData('an-area', list);
  }
  function stopDraw() {
    if (!drawing) return;
    drawing = null; window.__drawing = false; map.getCanvas().style.cursor = '';
    setTimeout(() => map.doubleClickZoom.enable(), 300);
  }
  function startDraw(kind, done) {
    stopDraw(); shape = null; pts = []; drawing = kind; window.__drawing = true; map.doubleClickZoom.disable(); map.getCanvas().style.cursor = 'crosshair';
    drawPreview(); drawing = kind; onDone = done;
  }
  let onDone = null;
  function finishPoly() {
    if (drawing !== 'poly' || pts.length < 3) return;
    shape = { type: 'Polygon', coordinates: [[...pts, pts[0]]] };
    stopDraw(); drawPreview(); onDone?.();
  }
  map.on('click', (e) => {
    if (!drawing) return;
    const p = [e.lngLat.lng, e.lngLat.lat];
    if (drawing === 'point') { shape = { type: 'Point', coordinates: p }; stopDraw(); drawPreview(); onDone?.(); return; }
    const last = pts[pts.length - 1];
    if (last) { const a = map.project(last), b = map.project(p); if (Math.hypot(a.x - b.x, a.y - b.y) < 6) return; } // לחיצה כפולה
    pts.push(p); drawPreview();
  });
  map.on('dblclick', (e) => { if (drawing === 'poly') { e.preventDefault(); finishPoly(); } });

  // --- החלונית ----------------------------------------------------------------------------
  let results = null; // { cfg, L, features }
  const clear = () => { stopDraw(); shape = null; pts = []; results = null; if (map.getSource('an-area')) { setData('an-area', []); setData('an-res', []); setData('an-zones', []); } };
  function close() { clear(); panel.hidden = true; }

  function options(selected) {
    const on = layers().filter((l) => ctx.mounted.has(ctx.layerKey(l)));
    const opt = (l) => `<option value="${esc(ctx.layerKey(l))}"${ctx.layerKey(l) === selected ? ' selected' : ''}>${esc(l.title)}</option>`;
    const cats = new Map();
    layers().forEach((l) => { if (!cats.has(l.category)) cats.set(l.category, []); cats.get(l.category).push(l); });
    return `<option value="">בחרו שכבה…</option>${on.length ? `<optgroup label="${t('שכבות דולקות')}">${on.map(opt).join('')}</optgroup>` : ''}`
      + [...cats].map(([c, ls]) => `<optgroup label="${esc(c.title || c.name || '')}">${ls.map(opt).join('')}</optgroup>`).join('');
  }

  function open() {
    clear();
    panel.innerHTML = `<div class="acct-head"><b>שאילתה וסינון</b><button type="button" class="tbl-x" aria-label="סגירה">×</button></div>
      <label class="an-l">מה לחפש?<select data-target>${options()}</select></label>
      <label class="an-l">איפה?<select data-where>
        <option value="all">בכל מקום</option><option value="view">בתוך התצוגה הנוכחית</option><option value="point">במרחק מנקודה שאבחר במפה</option>
        <option value="layer">במרחק מישויות של שכבה אחרת</option><option value="poly">בתוך שטח שאשרטט</option></select></label>
      <label class="an-l" data-src-row hidden>ליד מה?<select data-src>${options()}</select></label>
      <label class="an-l" data-dist-row hidden>מרחק (מטרים)<input data-dist type="number" min="0" step="10" value="200"></label>
      <div data-draw-row hidden class="acct-row"><button type="button" class="acct-more" data-draw></button><button type="button" class="acct-more" data-finish hidden>סיום השטח</button></div>
      <div class="acct-msg" data-hint></div>
      <label class="an-check" data-not-row hidden><input type="checkbox" data-not> להפך: רק מה שלא עונה על תנאי המיקום</label>
      <details class="an-d" open><summary>סינון לפי ערכים</summary>
        <div data-conds></div>
        <div class="an-condbar"><button type="button" class="an-add" data-add>+ תנאי נוסף</button><select data-logic hidden><option value="and">כל התנאים</option><option value="or">אחד התנאים לפחות</option></select></div>
        <datalist id="an-values"></datalist></details>
      <details class="an-d"><summary>סיכום, סטטיסטיקה ומיון</summary>
        <label class="an-l">סיכום לפי שדה<select data-group><option value="">ללא</option></select></label>
        <label class="an-l">סטטיסטיקה לשדה מספרי<select data-stat><option value="">ללא</option></select></label>
        <label class="an-l">מיון לפי<select data-sort><option value="">ללא</option></select></label>
        <div class="an-cond2"><select data-dir><option value="desc">מהגדול לקטן</option><option value="asc">מהקטן לגדול</option></select><input type="number" min="1" data-limit placeholder="רק הראשונים (מספר)"></div></details>
      <details class="an-d"><summary>ספירה לפי אזורים</summary>
        <label class="an-l">שכבת האזורים (פוליגונים)<select data-zones>${options()}</select></label>
        <div class="acct-msg">סופר כמה תוצאות יש בכל אזור וצובע את המפה.</div></details>
      <div class="acct-row"><button type="button" class="acct-more an-run" data-run>הצגת תוצאות</button><button type="button" class="acct-more" data-clear>ניקוי</button></div>
      <div data-out></div>`;
    panel.hidden = false;
    const q = (s) => panel.querySelector(s);
    const target = q('[data-target]'), where = q('[data-where]'), group = q('[data-group]'), hint = q('[data-hint]');
    const statSel = q('[data-stat]'), sortSel = q('[data-sort]'), conds = q('[data-conds]');
    let fieldOptions = '';
    const OPS = { eq: 'שווה ל־', ne: 'שונה מ־', has: 'מכיל', starts: 'מתחיל ב־', in: 'אחד מתוך (פסיקים)', gt: 'גדול מ־', gte: 'גדול או שווה', lt: 'קטן מ־', lte: 'קטן או שווה', between: 'בין (שני ערכים)', empty: 'ריק', nempty: 'לא ריק' };
    function addCond() {
      const row = document.createElement('div'); row.className = 'an-cond';
      row.innerHTML = `<select data-field><option value="">${t('שדה…')}</option>${fieldOptions}</select>
        <select data-op>${Object.entries(OPS).map(([v, text]) => `<option value="${v}">${t(text)}</option>`).join('')}</select>
        <input data-val list="an-values" placeholder="${t('ערך')}"><input data-val2 list="an-values" placeholder="${t('עד ערך')}" hidden><button type="button" class="an-del" aria-label="${t('הסרת תנאי')}">×</button>`;
      const fieldEl = row.querySelector('[data-field]'), opEl = row.querySelector('[data-op]');
      const suggest = () => { // הצעת הערכים הקיימים בשדה
        const fd = L && fieldsOf(L).find((x) => x.name === fieldEl.value);
        const values = fd ? [...new Set(L.geojson.features.map((ft) => valueOf(fd, ft.properties?.[fd.name])).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'he', { numeric: true })).slice(0, 200) : [];
        q('#an-values').innerHTML = values.map((v) => `<option value="${esc(v)}">`).join('');
      };
      fieldEl.addEventListener('change', () => { suggest(); row.querySelectorAll('input').forEach((i) => { i.value = ''; }); });
      row.querySelector('[data-val]').addEventListener('focus', suggest);
      opEl.addEventListener('change', () => { row.querySelector('[data-val]').hidden = /empty/.test(opEl.value); row.querySelector('[data-val2]').hidden = opEl.value !== 'between'; });
      row.querySelector('.an-del').addEventListener('click', () => { row.remove(); if (!conds.children.length) addCond(); q('[data-logic]').hidden = conds.children.length < 2; });
      conds.append(row);
      q('[data-logic]').hidden = conds.children.length < 2;
    }
    q('[data-add]').addEventListener('click', addCond);
    q('.tbl-x').addEventListener('click', close);
    q('[data-clear]').addEventListener('click', () => { clear(); q('[data-out]').innerHTML = ''; syncRows(); });

    function syncRows() {
      const w = where.value;
      q('[data-src-row]').hidden = w !== 'layer';
      q('[data-not-row]').hidden = w === 'all';
      q('[data-dist-row]').hidden = !(w === 'point' || w === 'layer');
      q('[data-draw-row]').hidden = !(w === 'point' || w === 'poly');
      q('[data-draw]').textContent = t(w === 'point' ? 'בחירת נקודה במפה' : 'שרטוט שטח במפה');
      q('[data-finish]').hidden = true; hint.textContent = '';
    }
    panel.querySelectorAll('[data-target], [data-src], [data-zones]').forEach(searchableSelect);
    where.addEventListener('change', () => { stopDraw(); shape = null; pts = []; if (map.getSource('an-area')) setData('an-area', []); syncRows(); });
    q('[data-draw]').addEventListener('click', () => {
      const poly = where.value === 'poly';
      hint.textContent = t(poly ? 'לחצו במפה על פינות השטח, ולחיצה כפולה לסיום.' : 'לחצו על נקודה במפה.');
      q('[data-finish]').hidden = !poly;
      startDraw(poly ? 'poly' : 'point', () => { q('[data-finish]').hidden = true; hint.textContent = t(poly ? 'השטח נקלט.' : 'הנקודה נקלטה.'); });
    });
    q('[data-finish]').addEventListener('click', finishPoly);

    // טעינת השדות של השכבה שנבחרה
    let L = null;
    target.addEventListener('change', async () => {
      L = null; fieldOptions = ''; conds.innerHTML = ''; addCond(); q('[data-out]').innerHTML = '';
      [group, statSel, sortSel].forEach((el) => { el.innerHTML = `<option value="">${t('ללא')}</option>`; });
      const key = target.value; if (!key) return;
      hint.textContent = t('טוען…');
      try {
        const loaded = await load(key); if (target.value !== key) return;
        L = loaded;
        const opt = (x) => `<option value="${esc(x.name)}">${esc(labelOf(x, byKey(key)))}</option>`;
        const all = fieldsOf(L), numeric = all.filter((x) => /Integer|Double|Single/.test(x.type) && !x.domain);
        const size = SIZE[L.meta.geometryType];
        const sizeOpt = size ? `<option value="__size">${t(size)}</option>` : '';
        fieldOptions = sizeOpt + all.map(opt).join('');
        conds.innerHTML = ''; addCond();
        group.insertAdjacentHTML('beforeend', all.map(opt).join(''));
        statSel.insertAdjacentHTML('beforeend', sizeOpt + numeric.map(opt).join(''));
        sortSel.insertAdjacentHTML('beforeend', fieldOptions);
        hint.textContent = '';
      } catch (e) { hint.textContent = e.message; }
    });
    addCond();

    q('[data-run]').addEventListener('click', async () => {
      const key = target.value, w = where.value, out = q('[data-out]'), btn = q('[data-run]');
      if (!key) { hint.textContent = t('בחרו שכבה לחיפוש.'); return; }
      if ((w === 'point' && shape?.type !== 'Point') || (w === 'poly' && shape?.type !== 'Polygon')) { hint.textContent = t(w === 'point' ? 'בחרו קודם נקודה במפה.' : 'שרטטו קודם שטח במפה.'); return; }
      if (w === 'layer' && !q('[data-src]').value) { hint.textContent = t('בחרו את השכבה שלידה מחפשים.'); return; }
      btn.disabled = true; hint.textContent = t('מחשב…'); out.innerHTML = '';
      try {
        const [turf, data] = await Promise.all([loadTurf(), load(key)]);
        L = data;
        const dist = Math.max(0, +q('[data-dist]').value || 0);
        const areas = await searchAreas(turf, w, dist, q('[data-src]').value);
        const fields = fieldsOf(L);
        const rules = [...conds.children].map((row) => ({ name: row.querySelector('[data-field]').value, op: row.querySelector('[data-op]').value, val: row.querySelector('[data-val]').value.trim(), val2: row.querySelector('[data-val2]').value.trim() }))
          .filter((r) => r.name && (/empty/.test(r.op) || r.val !== ''));
        const read = (ft, name) => (name === '__size' ? String(sizeOf(turf, L, ft)) : valueOf(fields.find((x) => x.name === name), ft.properties?.[name]));
        const any = q('[data-logic]').value === 'or';
        const not = w !== 'all' && q('[data-not]').checked;
        const inArea = (ft) => {
          if (!ft.geometry) return false;
          const bb = turf.bbox(ft);
          return areas.some((a) => bb[0] <= a.bb[2] && bb[2] >= a.bb[0] && bb[1] <= a.bb[3] && bb[3] >= a.bb[1] && turf.booleanIntersects(ft, a.ft));
        };
        let match = L.geojson.features.filter((ft) => {
          if (rules.length && !rules[any ? 'some' : 'every']((r) => testValue(read(ft, r.name), r.op, r.val, r.val2))) return false;
          return !areas || inArea(ft) !== not;
        });
        const sortBy = sortSel.value, limit = +q('[data-limit]').value;
        if (sortBy) {
          const dir = q('[data-dir]').value === 'asc' ? 1 : -1;
          match = match.map((ft) => [read(ft, sortBy), ft]).sort(([x], [y]) => (x === '' ? 1 : y === '' ? -1 : dir * x.localeCompare(y, 'he', { numeric: true }))).map((p) => p[1]);
        }
        if (limit > 0) match = match.slice(0, limit);
        results = { cfg: byKey(key), L, features: match };
        setData('an-area', areas && w !== 'view' ? [...areas.map((a) => a.ft), ...(w === 'point' ? [f(shape)] : [])] : []);
        setData('an-res', match.filter((ft) => ft.geometry));
        hint.textContent = '';
        report(turf, out, fieldsOf(L).find((x) => x.name === group.value));
        statistics(turf, out, statSel.value, statSel.selectedOptions[0]?.textContent);
        const zk = q('[data-zones]').value;
        if (zk) await zonal(turf, out, await load(zk), byKey(zk), statSel.value, statSel.selectedOptions[0]?.textContent);
        else setData('an-zones', []);
      } catch (e) { console.warn(e); hint.textContent = `${t('החישוב נכשל')}: ${e.message}`; }
      btn.disabled = false;
    });
    syncRows();
  }

  // גודל של ישות: שטח בדונמים או אורך בק"מ
  const SIZE = { esriGeometryPolygon: 'שטח (דונם)', esriGeometryPolyline: 'אורך (ק"מ)' };
  const sizeOf = (turf, L, ft) => (!ft.geometry ? 0 : L.meta.geometryType === 'esriGeometryPolygon' ? +(turf.area(ft) / 1000).toFixed(3) : +turf.length(ft, { units: 'kilometers' }).toFixed(3));
  const numbers = (turf, list, name) => list.map((ft) => (name === '__size' ? sizeOf(turf, results.L, ft) : ft.properties?.[name])).filter((v) => v !== null && v !== '' && !isNaN(v)).map(Number);
  const sum = (a) => a.reduce((x, y) => x + y, 0);

  // סכום, ממוצע, חציון, קיצון והתפלגות של שדה מספרי
  function statistics(turf, out, name, label) {
    if (!name) return;
    const v = numbers(turf, results.features, name).sort((a, b) => a - b);
    if (!v.length) return;
    const n = v.length, median = n % 2 ? v[(n - 1) / 2] : (v[n / 2 - 1] + v[n / 2]) / 2;
    const rows = [['סכום', sum(v)], ['ממוצע', sum(v) / n], ['חציון', median], ['מינימום', v[0]], ['מקסימום', v[n - 1]]];
    const bins = Math.min(10, new Set(v).size), step = (v[n - 1] - v[0]) / bins || 1;
    const hist = Array.from({ length: bins }, () => 0);
    v.forEach((x) => { hist[Math.min(bins - 1, Math.floor((x - v[0]) / step))]++; });
    const top = Math.max(...hist);
    out.insertAdjacentHTML('beforeend', `<div class="rs-title" data-i18n-skip>${esc(label)}</div>${rows.map(([k, x]) => `<div class="rs-stat"><span>${t(k)}</span><b dir="ltr">${num(x, 2)}</b></div>`).join('')}
      <div class="an-hist" dir="ltr">${hist.map((c, i) => `<i style="height:${(c / top) * 100}%" title="${num(v[0] + i * step, 2)} – ${num(v[0] + (i + 1) * step, 2)}: ${c}"></i>`).join('')}</div><div class="an-hist-x" dir="ltr"><span>${num(v[0], 2)}</span><span>${num(v[n - 1], 2)}</span></div>`);
  }

  // ספירה (וסכום) של התוצאות בכל פוליגון של שכבת אזורים, עם צביעה לפי הכמות
  async function zonal(turf, out, Z, cfg, statName, statLabel) {
    if (Z.meta.geometryType !== 'esriGeometryPolygon') { out.insertAdjacentHTML('beforeend', `<div class="acct-msg">${t('שכבת האזורים צריכה להיות שכבת פוליגונים.')}</div>`); return; }
    const zones = Z.geojson.features.filter((z) => z.geometry), found = results.features.filter((ft) => ft.geometry);
    if (zones.length * found.length > 5e7) throw new Error(t('יותר מדי ישויות לספירה לפי אזורים'));
    const items = found.map((ft) => ({ ft, at: ft.geometry.type === 'Point' ? ft : turf.pointOnFeature(ft) })); // קו או שטח משויכים לאזור של נקודה עליהם
    const nameField = ctx.nameField?.(Z.meta)?.name || fieldsOf(Z).find((x) => x.type === 'esriFieldTypeString')?.name;
    const rows = zones.map((z, i) => { // כל פוליגון הוא אזור
      const [w, s, e, n] = turf.bbox(z); // סינון מהיר לפי המלבן החוסם לפני הבדיקה המדויקת
      const inside = items.filter(({ at: { geometry: { coordinates: [x, y] } } }) => x >= w && x <= e && y >= s && y <= n).filter((x) => turf.booleanPointInPolygon(x.at, z)).map((x) => x.ft);
      return { z, name: String(z.properties?.[nameField] ?? `${i + 1}`), n: inside.length, total: statName ? sum(numbers(turf, inside, statName)) : null };
    }).sort((a, b) => b.n - a.n);
    const max = rows[0]?.n || 1;
    const colour = (n) => `hsl(270, ${n ? 55 : 0}%, ${n ? 85 - (n / max) * 50 : 92}%)`;
    setData('an-zones', rows.map((r) => ({ type: 'Feature', geometry: r.z.geometry, properties: { c: colour(r.n), t: r.n ? String(r.n) : '' } })));
    setData('an-res', []);
    out.insertAdjacentHTML('beforeend', `<div class="rs-title"><span>${t('לפי אזור')}</span></div><div class="an-groups">${rows.filter((r) => r.n).slice(0, 60).map((r) => `<div class="an-g"><span data-i18n-skip>${esc(r.name)}</span><b>${num(r.n)}${statName ? ` · ${num(r.total, 2)}` : ''}</b><i style="width:${(r.n / max) * 100}%"></i></div>`).join('')}</div>
      <div class="acct-row"><button type="button" class="acct-more" data-zcsv>${t('טבלת אזורים (CSV)')}</button></div>`);
    out.querySelector('[data-zcsv]').addEventListener('click', () => {
      const cell = (v) => `"${String(v).replace(/^([=+@])/, "'$1").replace(/"/g, '""')}"`;
      const lines = [[cfg.title, t('כמות'), ...(statName ? [statLabel] : [])], ...rows.map((r) => [r.name, r.n, ...(statName ? [r.total] : [])])];
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + lines.map((l) => l.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
      a.download = 'zones.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    });
  }

  // אזורי החיפוש (פוליגונים); null = ללא הגבלה מרחבית
  async function searchAreas(turf, w, dist, srcKey) {
    const wrap = (ft) => ({ ft, bb: turf.bbox(ft) });
    if (w === 'all') return null;
    if (w === 'view') { const b = map.getBounds(); return [wrap(turf.bboxPolygon([b.getWest(), b.getSouth(), b.getEast(), b.getNorth()]))]; }
    if (w === 'poly') return [wrap(f(shape))];
    const sources = w === 'point' ? [f(shape)] : (await load(srcKey)).geojson.features.filter((ft) => ft.geometry);
    if (sources.length > 3000) throw new Error(t('בשכבה זו יש יותר מדי ישויות למדידת מרחק'));
    return sources.map((ft) => turf.buffer(ft, Math.max(dist, 1), { units: 'meters' })).filter(Boolean).map(wrap);
  }

  function report(turf, out, groupField) {
    const { cfg, L, features } = results;
    const type = L.meta.geometryType;
    const measure = (ft) => (!ft.geometry ? 0 : type === 'esriGeometryPolygon' ? turf.area(ft) / 1000 : type === 'esriGeometryPolyline' ? turf.length(ft, { units: 'kilometers' }) : 0);
    const unit = type === 'esriGeometryPolygon' ? t('דונם') : type === 'esriGeometryPolyline' ? t('ק"מ') : '';
    const total = (list) => (unit ? ` · ${num(list.reduce((s, ft) => s + measure(ft), 0), 2)} ${unit}` : '');
    let table = '';
    if (groupField && features.length) {
      const groups = new Map();
      features.forEach((ft) => { const k = valueOf(groupField, ft.properties?.[groupField.name]) || '—'; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(ft); });
      const rows = [...groups].sort((a, b) => b[1].length - a[1].length);
      const max = rows[0][1].length;
      table = `<div class="an-groups">${rows.slice(0, 40).map(([k, list]) => `<div class="an-g"><span data-i18n-skip>${esc(k)}</span><b>${num(list.length)}${total(list)}</b><i style="width:${(list.length / max) * 100}%"></i></div>`).join('')}</div>`;
    }
    out.innerHTML = `<div class="an-total"><b>${num(features.length)}</b> ${t('ישויות נמצאו')}${total(features)}</div>${table}
      ${features.length ? '<div class="acct-row"><button type="button" class="acct-more" data-zoom>התמקדות</button><button type="button" class="acct-more" data-table>טבלה</button><button type="button" class="acct-more" data-csv>Excel (CSV)</button><button type="button" class="acct-more" data-gj>GeoJSON</button><button type="button" class="acct-more" data-addl>הוספה כשכבה למפה</button></div>' : ''}`;
    out.querySelector('[data-zoom]')?.addEventListener('click', () => {
      const [w, s, e, n] = turf.bbox(geo(features.filter((ft) => ft.geometry)));
      if (isFinite(w)) map.fitBounds([[w, s], [e, n]], { padding: 80, maxZoom: 17, duration: 700 });
    });
    const title = `${cfg.title} – ${t('תוצאות')}`;
    out.querySelector('[data-table]')?.addEventListener('click', () => showTable(ctx, { ...cfg, itemId: undefined, title }, { ...L, geojson: geo(features) }));
    const save = (name, text, mime) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: mime })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); };
    out.querySelector('[data-addl]')?.addEventListener('click', () => {
      const url = URL.createObjectURL(new Blob([JSON.stringify(geo(readable(ctx, cfg, { ...L, geojson: geo(features) }).features))], { type: 'application/geo+json' }));
      ctx.addUserLayer('added', { id: `an-q-${Date.now()}`, title, ext: { type: 'geojson', url } }, true);
    });
    const file = cfg.title.replace(/[\\/:*?"<>|]+/g, ' ').trim();
    out.querySelector('[data-gj]')?.addEventListener('click', () => save(`${file}.geojson`, JSON.stringify(geo(features)), 'application/geo+json'));
    out.querySelector('[data-csv]')?.addEventListener('click', () => {
      const fields = fieldsOf(L);
      // תא שמתחיל ב- = + @ עלול להתפרש ב-Excel כנוסחה
      const cell = (v) => `"${String(v).replace(/^([=+@])/, "'$1").replace(/"/g, '""')}"`;
      const lines = [fields.map((x) => cell(labelOf(x, cfg))), ...features.map((ft) => fields.map((x) => cell(valueOf(x, ft.properties?.[x.name]))))];
      save(`${file}.csv`, '\ufeff' + lines.map((l) => l.join(',')).join('\r\n'), 'text/csv;charset=utf-8');
    });
  }
}
