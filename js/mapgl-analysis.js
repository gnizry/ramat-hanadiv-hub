// ניתוח ושאילתות: סינון שכבה לפי ערך ו/או לפי מיקום (מרחק מנקודה או משכבה אחרת, בתוך שטח משורטט), סיכום, טבלה וייצוא.
// הכל מחושב בדפדפן (Turf.js, נטען רק כשפותחים את הכלי).
import { showTable } from './mapgl-table.js';
import { t, lang } from './i18n.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const HIDDEN = /^(objectid|fid|globalid|shape|shape__area|shape__length|creationdate|creator|editdate|editor)$/i;
const num = (v, d = 0) => v.toLocaleString(lang === 'en' ? 'en-US' : 'he-IL', { maximumFractionDigits: d });

let turfPromise;
const loadTurf = () => (turfPromise ||= new Promise((ok, fail) => {
  const s = document.createElement('script'); s.src = 'vendor/turf.min.js';
  s.onload = () => ok(window.turf); s.onerror = () => { turfPromise = null; fail(new Error('turf')); };
  document.head.appendChild(s);
}));

export function initAnalysis(ctx) {
  const { map } = ctx;
  const area = document.querySelector('.map-area'), menu = document.querySelector('#tools-menu');
  menu.insertAdjacentHTML('afterbegin', '<button data-an="query">ניתוח ושאילתות</button>');

  const panel = document.createElement('div'); panel.className = 'acct-panel tools-panel an-panel'; panel.hidden = true; area.appendChild(panel);
  menu.querySelector('[data-an="query"]').addEventListener('click', () => {
    menu.hidden = true;
    document.querySelector('.tools-panel:not([hidden]) .tbl-x')?.click(); // סגירת כלי אחר שפתוח
    open();
  });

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
    map.addLayer({ id: 'an-res-f', type: 'fill', source: 'an-res', filter: poly, paint: { 'fill-color': '#ffd400', 'fill-opacity': 0.4 } });
    map.addLayer({ id: 'an-res-c', type: 'line', source: 'an-res', filter: ['!=', ['geometry-type'], 'Point'], paint: { 'line-color': '#e0a800', 'line-width': 3.5 } });
    map.addLayer({ id: 'an-res-p', type: 'circle', source: 'an-res', filter: pt, paint: { 'circle-radius': 15, 'circle-color': '#ffd400', 'circle-opacity': 0.25, 'circle-stroke-color': '#e0a800', 'circle-stroke-width': 3 } });
  }
  function setData(id, features) { ensureSources(); map.getSource(id).setData(geo(features)); ['an-area-f', 'an-area-l', 'an-area-p', 'an-res-f', 'an-res-c', 'an-res-p'].forEach((l) => map.moveLayer(l)); }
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
  const clear = () => { stopDraw(); shape = null; pts = []; results = null; if (map.getSource('an-area')) { setData('an-area', []); setData('an-res', []); } };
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
    panel.innerHTML = `<div class="acct-head"><b>ניתוח ושאילתות</b><button type="button" class="tbl-x" aria-label="סגירה">×</button></div>
      <label class="an-l">מה לחפש?<select data-target>${options()}</select></label>
      <label class="an-l">איפה?<select data-where>
        <option value="all">בכל מקום</option><option value="view">בתוך התצוגה הנוכחית</option><option value="point">במרחק מנקודה שאבחר במפה</option>
        <option value="layer">במרחק מישויות של שכבה אחרת</option><option value="poly">בתוך שטח שאשרטט</option></select></label>
      <label class="an-l" data-src-row hidden>ליד מה?<select data-src>${options()}</select></label>
      <label class="an-l" data-dist-row hidden>מרחק (מטרים)<input data-dist type="number" min="0" step="10" value="200"></label>
      <div data-draw-row hidden class="acct-row"><button type="button" class="acct-more" data-draw></button><button type="button" class="acct-more" data-finish hidden>סיום השטח</button></div>
      <div class="acct-msg" data-hint></div>
      <details class="an-d"><summary>סינון לפי ערך בשדה</summary>
        <div class="an-cond"><select data-field><option value="">שדה…</option></select>
          <select data-op><option value="eq">שווה ל־</option><option value="ne">שונה מ־</option><option value="has">מכיל</option><option value="gt">גדול מ־</option><option value="lt">קטן מ־</option></select>
          <input data-val list="an-values" placeholder="ערך"><datalist id="an-values"></datalist></div></details>
      <label class="an-l">סיכום לפי שדה (לא חובה)<select data-group><option value="">ללא</option></select></label>
      <div class="acct-row"><button type="button" class="acct-more an-run" data-run>הצגת תוצאות</button><button type="button" class="acct-more" data-clear>ניקוי</button></div>
      <div data-out></div>`;
    panel.hidden = false;
    const q = (s) => panel.querySelector(s);
    const target = q('[data-target]'), where = q('[data-where]'), field = q('[data-field]'), group = q('[data-group]'), hint = q('[data-hint]');
    q('.tbl-x').addEventListener('click', close);
    q('[data-clear]').addEventListener('click', () => { clear(); q('[data-out]').innerHTML = ''; syncRows(); });

    function syncRows() {
      const w = where.value;
      q('[data-src-row]').hidden = w !== 'layer';
      q('[data-dist-row]').hidden = !(w === 'point' || w === 'layer');
      q('[data-draw-row]').hidden = !(w === 'point' || w === 'poly');
      q('[data-draw]').textContent = t(w === 'point' ? 'בחירת נקודה במפה' : 'שרטוט שטח במפה');
      q('[data-finish]').hidden = true; hint.textContent = '';
    }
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
      L = null; field.innerHTML = `<option value="">${t('שדה…')}</option>`; group.innerHTML = `<option value="">${t('ללא')}</option>`; q('[data-out]').innerHTML = '';
      const key = target.value; if (!key) return;
      hint.textContent = t('טוען…');
      try {
        const loaded = await load(key); if (target.value !== key) return;
        L = loaded;
        const opts = fieldsOf(L).map((x) => `<option value="${esc(x.name)}">${esc(labelOf(x, byKey(key)))}</option>`).join('');
        field.insertAdjacentHTML('beforeend', opts); group.insertAdjacentHTML('beforeend', opts);
        hint.textContent = '';
      } catch (e) { hint.textContent = e.message; }
    });
    field.addEventListener('change', () => { // הצעת הערכים הקיימים בשדה
      const fd = L && fieldsOf(L).find((x) => x.name === field.value);
      const values = fd ? [...new Set(L.geojson.features.map((ft) => valueOf(fd, ft.properties?.[fd.name])).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'he', { numeric: true })).slice(0, 200) : [];
      q('#an-values').innerHTML = values.map((v) => `<option value="${esc(v)}">`).join('');
      q('[data-val]').value = '';
    });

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
        const fd = fieldsOf(L).find((x) => x.name === field.value), op = q('[data-op]').value, val = q('[data-val]').value.trim();
        const match = L.geojson.features.filter((ft) => {
          if (fd && val !== '' && !test(valueOf(fd, ft.properties?.[fd.name]), op, val)) return false;
          if (!areas) return true;
          if (!ft.geometry) return false;
          const bb = turf.bbox(ft);
          return areas.some((a) => bb[0] <= a.bb[2] && bb[2] >= a.bb[0] && bb[1] <= a.bb[3] && bb[3] >= a.bb[1] && turf.booleanIntersects(ft, a.ft));
        });
        results = { cfg: byKey(key), L, features: match };
        setData('an-area', areas && w !== 'view' ? [...areas.map((a) => a.ft), ...(w === 'point' ? [f(shape)] : [])] : []);
        setData('an-res', match.filter((ft) => ft.geometry));
        hint.textContent = '';
        report(turf, out, fieldsOf(L).find((x) => x.name === group.value));
      } catch (e) { console.warn(e); hint.textContent = `${t('החישוב נכשל')}: ${e.message}`; }
      btn.disabled = false;
    });
    syncRows();
  }

  const test = (v, op, val) => {
    const a = v.toLowerCase(), b = val.toLowerCase();
    if (op === 'has') return a.includes(b);
    if (op === 'eq' || op === 'ne') return (a === b || (a !== '' && !isNaN(a) && +a === +b)) === (op === 'eq');
    if (v === '') return false;
    const c = !isNaN(v) && !isNaN(val) ? +v - +val : a.localeCompare(b, 'he', { numeric: true });
    return op === 'gt' ? c > 0 : c < 0;
  };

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
      ${features.length ? '<div class="acct-row"><button type="button" class="acct-more" data-zoom>התמקדות</button><button type="button" class="acct-more" data-table>טבלה</button><button type="button" class="acct-more" data-csv>Excel (CSV)</button><button type="button" class="acct-more" data-gj>GeoJSON</button></div>' : ''}`;
    out.querySelector('[data-zoom]')?.addEventListener('click', () => {
      const [w, s, e, n] = turf.bbox(geo(features.filter((ft) => ft.geometry)));
      if (isFinite(w)) map.fitBounds([[w, s], [e, n]], { padding: 80, maxZoom: 17, duration: 700 });
    });
    const title = `${cfg.title} – ${t('תוצאות')}`;
    out.querySelector('[data-table]')?.addEventListener('click', () => showTable(ctx, { ...cfg, itemId: undefined, title }, { ...L, geojson: geo(features) }));
    const save = (name, text, mime) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: mime })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); };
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
