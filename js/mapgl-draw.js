// ציור והערות על המפה: נקודה, טקסט, קו, חץ, יד חופשית, שטח, מלבן ועיגול. בחירה, גרירה, עריכת קודקודים, עיצוב,
// ביטול וחזרה, מידות, שמירה בדפדפן וייצוא/ייבוא GeoJSON.
import { t, lang } from './i18n.js';

const ICON = {
  select: '<path d="M5 3l14 8-6 1.5L10 19z"/>',
  point: '<path d="M12 21s-6-5.7-6-10.5a6 6 0 1112 0C18 15.3 12 21 12 21z"/><circle cx="12" cy="10.5" r="2"/>',
  text: '<path d="M5 6V4h14v2M12 4v16M9 20h6"/>',
  line: '<path d="M4 18L10 9l5 5 5-9"/><circle cx="4" cy="18" r="1.6"/><circle cx="20" cy="5" r="1.6"/>',
  arrow: '<path d="M5 19L19 5M10 5h9v9"/>',
  free: '<path d="M3 17c3-8 6 3 9-3s3-9 9-6"/>',
  polygon: '<path d="M12 3l8 6-3 11H7L4 9z"/>',
  rect: '<rect x="4" y="6" width="16" height="12" rx="1"/>',
  circle: '<circle cx="12" cy="12" r="8"/>',
  undo: '<path d="M9 7L4 12l5 5M4 12h10a6 6 0 016 6"/>',
  redo: '<path d="M15 7l5 5-5 5M20 12H10a6 6 0 00-6 6"/>',
  trash: '<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>',
  ruler: '<path d="M3 16L16 3l5 5L8 21zM7 12l2 2M10 9l2 2M13 6l2 2"/>',
  more: '<circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
};
const TOOLS = [['select', 'בחירה והזזה'], ['point', 'נקודה'], ['text', 'טקסט'], ['line', 'קו'], ['arrow', 'חץ'], ['free', 'יד חופשית'], ['polygon', 'שטח'], ['rect', 'מלבן'], ['circle', 'עיגול']];
const HINTS = {
  select: 'לחצו על פריט כדי לבחור. גרירה מזיזה אותו או את הקודקודים שלו.', point: 'לחצו על המפה להצבת נקודה.', text: 'לחצו על המפה וכתבו את הטקסט.',
  line: 'לחיצה מוסיפה נקודה, לחיצה כפולה מסיימת.', arrow: 'לחיצה בתחילת החץ ולחיצה בסופו.', free: 'גררו על המפה כדי לצייר.',
  polygon: 'לחיצה מוסיפה קודקוד, לחיצה כפולה מסיימת.', rect: 'לחיצה בפינה ולחיצה בפינה הנגדית.', circle: 'לחיצה במרכז ולחיצה על ההיקף.',
};
const COLORS = ['#e8590c', '#d63a2f', '#f2b705', '#2e9e47', '#1f6fd1', '#7b3fa0', '#1c2b33', '#ffffff'];
const svg = (name) => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICON[name]}</svg>`;
const metres = (a, b) => Math.hypot((b[0] - a[0]) * 111320 * Math.cos((a[1] * Math.PI) / 180), (b[1] - a[1]) * 110940);
const fmtLen = (m) => (m >= 1000 ? `${(m / 1000).toFixed(2)} ${t('ק"מ')}` : `${Math.round(m)} ${t('מ׳')}`);
const lengthOf = (c) => c.slice(1).reduce((s, p, i) => s + metres(c[i], p), 0);
const areaOf = (r) => Math.abs(r.slice(1).reduce((s, p, i) => s + (r[i][0] * p[1] - p[0] * r[i][1]), 0)) / 2 * 111320 * Math.cos((r[0][1] * Math.PI) / 180) * 110940;

export function initDraw(ctx) {
  const { map } = ctx;
  const area = document.querySelector('.map-area');
  let items = [];
  try { items = JSON.parse(localStorage.getItem('rh.draw') || '[]'); } catch { /* ריק */ }
  items.forEach((f, i) => { f.properties = { color: COLORS[0], width: 3, fill: 0.2, size: 16, text: '', ...f.properties, kind: f.properties?.kind || (f.geometry.type === 'Point' ? 'point' : f.geometry.type === 'Polygon' ? 'polygon' : 'line'), uid: i + 1 }; });
  let nextId = items.length + 1;
  const style = { color: COLORS[0], width: 3, fill: 0.2, dash: false, size: 16 };
  let tool = null, pts = [], hover = null, selected = null, measures = false, drag = null;
  const past = [], future = [];
  let last = JSON.stringify(items);

  const save = () => { try { localStorage.setItem('rh.draw', JSON.stringify(items)); } catch { /* מלא */ } };
  // כל שינוי נשמר כצעד שאפשר לבטל
  function commit() {
    const now = JSON.stringify(items);
    if (now === last) return;
    past.push(last); if (past.length > 100) past.shift();
    future.length = 0; last = now; save(); buttons();
  }
  function travel(from, to) {
    if (!from.length) return;
    to.push(last); last = from.pop(); items = JSON.parse(last); selected = null; save(); refresh(); buttons();
  }

  // --- גאומטריות -----------------------------------------------------------------------------
  const ringOf = (kind, a, b) => {
    if (kind === 'rect') return [a, [b[0], a[1]], b, [a[0], b[1]], a];
    const r = metres(a, b), kx = 111320 * Math.cos((a[1] * Math.PI) / 180);
    return Array.from({ length: 65 }, (_, i) => [a[0] + (Math.cos((i % 64) / 32 * Math.PI) * r) / kx, a[1] + (Math.sin((i % 64) / 32 * Math.PI) * r) / 110940]);
  };
  function geometryOf(kind, p) {
    if (kind === 'point' || kind === 'text') return { type: 'Point', coordinates: p[0] };
    if (kind === 'rect' || kind === 'circle') return p.length > 1 ? { type: 'Polygon', coordinates: [ringOf(kind, p[0], p[1])] } : { type: 'Point', coordinates: p[0] };
    if (kind === 'polygon' && p.length > 2) return { type: 'Polygon', coordinates: [[...p, p[0]]] };
    return p.length > 1 ? { type: 'LineString', coordinates: p } : { type: 'Point', coordinates: p[0] };
  }
  const coordsOf = (g) => (g.type === 'Point' ? [g.coordinates] : g.type === 'LineString' ? g.coordinates : g.coordinates[0].slice(0, -1));
  const middle = (g) => {
    if (g.type === 'Point') return g.coordinates;
    if (g.type === 'LineString') { const c = g.coordinates, i = Math.floor((c.length - 1) / 2); return [(c[i][0] + c[i + 1][0]) / 2, (c[i][1] + c[i + 1][1]) / 2]; }
    const r = g.coordinates[0].slice(0, -1);
    return [r.reduce((s, p) => s + p[0], 0) / r.length, r.reduce((s, p) => s + p[1], 0) / r.length];
  };

  // --- שכבות המפה -----------------------------------------------------------------------------
  function data() {
    const out = [];
    const all = [...items];
    if (pts.length && tool) {
      const p = hover && !['point', 'text', 'free'].includes(tool) ? [...pts, hover] : pts;
      all.push({ type: 'Feature', properties: { ...style, kind: tool, uid: 0 }, geometry: geometryOf(tool, p) });
    }
    for (const f of all) {
      const P = f.properties, g = f.geometry, sel = P.uid === selected ? 1 : 0;
      const props = { ...P, sel, dash: P.dash ? 1 : 0, shape: g.type };
      out.push({ type: 'Feature', properties: { ...props, role: P.kind === 'text' ? 'text' : 'shape' }, geometry: g });
      if (P.kind === 'arrow' && g.type === 'LineString') {
        const [a, b] = g.coordinates.slice(-2);
        const bearing = (Math.atan2((b[0] - a[0]) * Math.cos((a[1] * Math.PI) / 180), b[1] - a[1]) * 180) / Math.PI;
        out.push({ type: 'Feature', properties: { ...props, role: 'head', bearing }, geometry: { type: 'Point', coordinates: b } });
      }
      if (P.kind !== 'text' && P.text) out.push({ type: 'Feature', properties: { ...props, role: 'label' }, geometry: { type: 'Point', coordinates: middle(g) } });
      if ((measures || !P.uid) && g.type !== 'Point') {
        const m = g.type === 'LineString' ? fmtLen(lengthOf(g.coordinates)) : `${(areaOf(g.coordinates[0]) / 1000).toFixed(1)} ${t('דונם')}`;
        out.push({ type: 'Feature', properties: { role: 'measure', m }, geometry: { type: 'Point', coordinates: middle(g) } });
      }
      if (sel && g.type !== 'Point' && P.kind !== 'free' && P.kind !== 'circle') coordsOf(g).forEach((c, i) => out.push({ type: 'Feature', properties: { role: 'handle', i, uid: P.uid }, geometry: { type: 'Point', coordinates: c } }));
    }
    return { type: 'FeatureCollection', features: out };
  }
  function arrowImage() {
    if (map.hasImage('draw-head')) return;
    const c = document.createElement('canvas'); c.width = c.height = 48;
    const g = c.getContext('2d'); g.beginPath(); g.moveTo(24, 4); g.lineTo(44, 40); g.lineTo(24, 30); g.lineTo(4, 40); g.closePath(); g.fill();
    map.addImage('draw-head', g.getImageData(0, 0, 48, 48), { sdf: true, pixelRatio: 2 });
  }
  function ensure() {
    if (map.getSource('draw')) return;
    arrowImage();
    map.addSource('draw', { type: 'geojson', data: data() });
    const add = (id, type, filter, paint, layout = {}) => map.addLayer({ id, type, source: 'draw', filter, paint, layout });
    const shape = (type) => ['all', ['==', ['get', 'role'], 'shape'], ['==', ['geometry-type'], type]];
    const lines = ['all', ['==', ['get', 'role'], 'shape'], ['!=', ['geometry-type'], 'Point']];
    const width = ['get', 'width'], color = ['get', 'color'], round = { 'line-join': 'round', 'line-cap': 'round' };
    add('draw-fill', 'fill', shape('Polygon'), { 'fill-color': color, 'fill-opacity': ['get', 'fill'] });
    add('draw-sel', 'line', ['all', lines, ['==', ['get', 'sel'], 1]], { 'line-color': '#00b7ff', 'line-width': ['+', width, 7], 'line-opacity': 0.45 }, round);
    add('draw-case', 'line', lines, { 'line-color': '#fff', 'line-width': ['+', width, 2.5], 'line-opacity': 0.85 }, round);
    add('draw-line', 'line', ['all', lines, ['==', ['get', 'dash'], 0]], { 'line-color': color, 'line-width': width }, round);
    add('draw-dash', 'line', ['all', lines, ['==', ['get', 'dash'], 1]], { 'line-color': color, 'line-width': width, 'line-dasharray': [2, 1.6] }, { 'line-join': 'round' });
    add('draw-pt', 'circle', ['all', ['==', ['get', 'role'], 'shape'], ['==', ['geometry-type'], 'Point']], { 'circle-radius': ['+', 4, width], 'circle-color': color, 'circle-stroke-color': ['case', ['==', ['get', 'sel'], 1], '#00b7ff', '#fff'], 'circle-stroke-width': 3 });
    add('draw-head', 'symbol', ['==', ['get', 'role'], 'head'], { 'icon-color': color, 'icon-halo-color': '#fff', 'icon-halo-width': 1 }, { 'icon-image': 'draw-head', 'icon-size': ['+', 0.6, ['*', width, 0.14]], 'icon-rotate': ['get', 'bearing'], 'icon-rotation-alignment': 'map', 'icon-allow-overlap': true });
    const halo = ['case', ['==', ['get', 'sel'], 1], '#bdeaff', ['==', ['get', 'color'], '#ffffff'], '#1c2b33', '#ffffff'];
    const words = { 'text-field': ['get', 'text'], 'text-font': ['Noto Sans Bold'], 'text-size': ['get', 'size'], 'text-max-width': 14, 'text-allow-overlap': true };
    add('draw-txt', 'symbol', ['==', ['get', 'role'], 'text'], { 'text-color': color, 'text-halo-color': halo, 'text-halo-width': 2.2 }, words);
    add('draw-lbl', 'symbol', ['==', ['get', 'role'], 'label'], { 'text-color': '#1c2b33', 'text-halo-color': '#fff', 'text-halo-width': 2.2 }, { ...words, 'text-offset': [0, -1.1], 'text-anchor': 'bottom' });
    add('draw-meas', 'symbol', ['==', ['get', 'role'], 'measure'], { 'text-color': '#0b566f', 'text-halo-color': '#fff', 'text-halo-width': 2.4 }, { 'text-field': ['get', 'm'], 'text-font': ['Noto Sans Bold'], 'text-size': 12, 'text-offset': [0, 0.9], 'text-allow-overlap': true });
    add('draw-handle', 'circle', ['==', ['get', 'role'], 'handle'], { 'circle-radius': 6, 'circle-color': '#fff', 'circle-stroke-color': '#0090cc', 'circle-stroke-width': 2.5 });
  }
  const refresh = () => { ensure(); map.getSource('draw').setData(data()); };
  const whenReady = (fn) => (map.style?._loaded ? fn() : map.once('style.load', fn));
  map.on('style.load', () => { if (items.length || pts.length) refresh(); });
  if (items.length) whenReady(refresh);

  // --- סרגל הכלים ------------------------------------------------------------------------------
  const bar = document.createElement('div'); bar.className = 'dr-bar'; bar.hidden = true;
  bar.innerHTML = `<div class="dr-row">${TOOLS.map(([id, name]) => `<button type="button" data-tool="${id}" title="${name}">${svg(id)}<small>${name}</small></button>`).join('')}<button type="button" data-close title="סגירה">${svg('close')}</button></div>
    <div class="dr-row dr-style">
      <span class="dr-swatches">${COLORS.map((c) => `<button type="button" data-color="${c}" style="--c:${c}" title="צבע"></button>`).join('')}<label class="dr-custom" title="צבע אחר"><input type="color" data-custom value="#e8590c"></label></span>
      <label>עובי<input type="range" data-width min="1" max="12" value="3"></label>
      <label>מילוי<input type="range" data-fill min="0" max="0.8" step="0.05" value="0.2"></label>
      <label>טקסט<select data-size><option value="12">קטן</option><option value="16" selected>רגיל</option><option value="22">גדול</option><option value="30">ענק</option></select></label>
      <label class="dr-check"><input type="checkbox" data-dash> <span>מקווקו</span></label>
      <span class="dr-actions">
        <button type="button" data-undo title="ביטול">${svg('undo')}</button><button type="button" data-redo title="חזרה">${svg('redo')}</button>
        <button type="button" data-measure title="הצגת מידות">${svg('ruler')}</button><button type="button" data-del title="מחיקת הפריט הנבחר">${svg('trash')}</button>
        <button type="button" data-more title="עוד">${svg('more')}</button>
      </span>
      <div class="dr-more" hidden><button type="button" data-exp>ייצוא GeoJSON</button><label>ייבוא קובץ<input type="file" accept=".geojson,.json" data-imp hidden></label><button type="button" data-clear>מחיקת הכול</button></div>
    </div>
    <div class="dr-hint"><span data-hint></span></div>`;
  area.append(bar);
  const q = (s) => bar.querySelector(s);
  const current = () => items.find((f) => f.properties.uid === selected);

  function buttons() {
    bar.querySelectorAll('[data-tool]').forEach((b) => b.classList.toggle('is-on', b.dataset.tool === tool));
    const P = current()?.properties || style;
    bar.querySelectorAll('[data-color]').forEach((b) => b.classList.toggle('is-on', b.dataset.color === P.color));
    q('[data-width]').value = P.width; q('[data-fill]').value = P.fill; q('[data-size]').value = P.size; q('[data-dash]').checked = !!P.dash;
    q('[data-undo]').disabled = !past.length; q('[data-redo]').disabled = !future.length; q('[data-del]').disabled = !current();
    q('[data-measure]').classList.toggle('is-on', measures);
    q('[data-hint]').textContent = tool ? t(HINTS[tool]) : '';
  }
  // שינוי עיצוב חל על הפריט הנבחר ונשמר כברירת מחדל לפריטים הבאים
  function setStyle(key, value, done = true) {
    style[key] = value;
    const f = current(); if (f) f.properties[key] = value;
    refresh(); if (done) { commit(); buttons(); }
  }
  function pick(name) {
    finish();
    tool = name; pts = []; hover = null; if (name !== 'select') selected = null;
    map.getCanvas().style.cursor = name === 'select' ? '' : name === 'text' ? 'text' : 'crosshair';
    if (name === 'free') map.dragPan.disable(); else map.dragPan.enable();
    refresh(); buttons();
  }
  bar.querySelectorAll('[data-tool]').forEach((b) => b.addEventListener('click', () => pick(b.dataset.tool)));
  bar.querySelectorAll('[data-color]').forEach((b) => b.addEventListener('click', () => setStyle('color', b.dataset.color)));
  [['custom', 'color'], ['width', 'width'], ['fill', 'fill'], ['size', 'size']].forEach(([sel, key]) => {
    const el = q(`[data-${sel}]`), value = () => (key === 'color' ? el.value : +el.value);
    el.addEventListener('input', () => setStyle(key, value(), false));
    el.addEventListener('change', () => setStyle(key, value()));
  });
  q('[data-dash]').addEventListener('change', (e) => setStyle('dash', e.target.checked));
  q('[data-undo]').addEventListener('click', () => travel(past, future));
  q('[data-redo]').addEventListener('click', () => travel(future, past));
  q('[data-measure]').addEventListener('click', () => { measures = !measures; refresh(); buttons(); });
  q('[data-del]').addEventListener('click', remove);
  q('[data-more]').addEventListener('click', () => { q('.dr-more').hidden = !q('.dr-more').hidden; });
  q('[data-clear]').addEventListener('click', () => { q('.dr-more').hidden = true; if (items.length && !confirm(t('למחוק את כל הציורים?'))) return; items = []; selected = null; pts = []; commit(); refresh(); buttons(); });
  q('[data-exp]').addEventListener('click', () => {
    q('.dr-more').hidden = true;
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ type: 'FeatureCollection', features: items.map(({ type, geometry, properties: { uid, ...p } }) => ({ type, geometry, properties: p })) })], { type: 'application/geo+json' }));
    a.download = 'atlas-drawing.geojson'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  });
  q('[data-imp]').addEventListener('change', async (e) => {
    q('.dr-more').hidden = true;
    try {
      const g = JSON.parse(await e.target.files[0].text());
      for (const f of g.features || []) {
        const type = f.geometry?.type;
        if (!['Point', 'LineString', 'Polygon'].includes(type)) continue;
        const kind = f.properties?.kind || (type === 'Point' ? 'point' : type === 'Polygon' ? 'polygon' : 'line');
        items.push({ type: 'Feature', geometry: f.geometry, properties: { ...style, color: COLORS[4], ...f.properties, kind, text: f.properties?.text || f.properties?.name || '', uid: nextId++ } });
      }
      commit(); refresh(); buttons();
    } catch { q('[data-hint]').textContent = t('קובץ לא תקין'); }
    e.target.value = '';
  });
  q('[data-close]').addEventListener('click', close);

  // --- כתיבת טקסט במקום ------------------------------------------------------------------------
  let editor = null;
  function write(at, value, done) {
    editor?.close();
    const input = document.createElement('input');
    input.type = 'text'; input.className = 'dr-input'; input.value = value; input.placeholder = t('כתבו כאן ולחצו Enter'); input.dir = 'auto';
    const place = () => { const p = map.project(at); input.style.left = `${Math.min(area.clientWidth - 120, Math.max(120, p.x))}px`; input.style.top = `${p.y}px`; };
    let open = true;
    const end = (keep) => { if (!open) return; open = false; map.off('move', place); input.remove(); editor = null; if (keep) done(input.value.trim()); };
    editor = { close: () => end(true) };
    input.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') end(true); else if (e.key === 'Escape') end(false); });
    input.addEventListener('blur', () => end(true));
    area.append(input); place(); map.on('move', place);
    setTimeout(() => input.focus(), 30);
  }
  const rename = (f) => write(middle(f.geometry), f.properties.text || '', (v) => {
    if (!v && f.properties.kind === 'text') items = items.filter((x) => x !== f); else f.properties.text = v;
    commit(); refresh(); buttons();
  });

  // --- יצירה ----------------------------------------------------------------------------------
  function create(kind, p, text = '') {
    const f = { type: 'Feature', geometry: geometryOf(kind, p), properties: { ...style, kind, text, uid: nextId++ } };
    items.push(f); commit(); refresh();
    return f;
  }
  function finish() {
    if (!tool || !pts.length) return;
    const clean = pts.filter((p, i) => !i || map.project(p).dist(map.project(pts[i - 1])) > 4); // לחיצה כפולה מוסיפה נקודה כפולה
    pts = []; hover = null;
    const need = { line: 2, arrow: 2, free: 2, rect: 2, circle: 2, polygon: 3 }[tool];
    if (need && clean.length >= need) create(tool, clean); else refresh();
  }
  function remove() { if (!current()) return; items = items.filter((f) => f.properties.uid !== selected); selected = null; commit(); refresh(); buttons(); }

  const hit = (point, layers) => {
    const box = [[point.x - 7, point.y - 7], [point.x + 7, point.y + 7]];
    return map.queryRenderedFeatures(box, { layers: layers.filter((l) => map.getLayer(l)) })[0];
  };
  const SHAPES = ['draw-txt', 'draw-pt', 'draw-head', 'draw-lbl', 'draw-dash', 'draw-line', 'draw-fill'];

  map.on('click', (e) => {
    if (!tool || tool === 'free') return;
    const p = [e.lngLat.lng, e.lngLat.lat];
    if (tool === 'select') {
      if (hit(e.point, ['draw-handle'])) return;
      selected = hit(e.point, SHAPES)?.properties.uid || null; refresh(); buttons(); return;
    }
    if (tool === 'point') return create('point', [p]);
    if (tool === 'text') { if (editor) return editor.close(); return write(p, '', (v) => { if (v) create('text', [p], v); }); }
    pts.push(p);
    if (['rect', 'circle', 'arrow'].includes(tool) && pts.length === 2) finish(); else refresh();
  });
  map.on('dblclick', (e) => {
    if (!tool) return;
    e.preventDefault();
    if (tool === 'select') { const f = items.find((x) => x.properties.uid === hit(e.point, SHAPES)?.properties.uid); if (f) rename(f); return; }
    if (tool === 'line' || tool === 'polygon') finish();
  });
  map.on('mousemove', (e) => {
    if (drag) return move(e);
    if (!tool || !pts.length || tool === 'free') return;
    hover = [e.lngLat.lng, e.lngLat.lat]; refresh();
  });
  function down(e) {
    if (!tool || (e.points && e.points.length > 1)) return;
    const p = [e.lngLat.lng, e.lngLat.lat];
    if (tool === 'free') {
      e.preventDefault(); pts = [p]; drag = { free: true, start: e.point };
      // לחיצה ארוכה בלי תזוזה: הגרירה מזיזה את המפה במקום לשרטט
      drag.timer = setTimeout(() => { if (!drag?.free || pts.length > 1) return; drag = { pan: true, last: drag.start }; pts = []; refresh(); map.getContainer().classList.add('is-panning'); }, 450);
      return;
    }
    if (tool !== 'select') return;
    const handle = hit(e.point, ['draw-handle']), uid = (handle || hit(e.point, SHAPES))?.properties.uid;
    const f = items.find((x) => x.properties.uid === uid);
    if (!f) return;
    e.preventDefault();
    if (selected !== uid) { selected = uid; refresh(); buttons(); }
    drag = { f, vertex: handle ? handle.properties.i : null, from: p, coords: coordsOf(f.geometry).map((c) => [...c]), moved: false };
    map.dragPan.disable();
  }
  function move(e) {
    const p = [e.lngLat.lng, e.lngLat.lat];
    if (drag.pan) { map.panBy([drag.last.x - e.point.x, drag.last.y - e.point.y], { duration: 0 }); drag.last = e.point; return; }
    if (drag.free) { if (map.project(pts.at(-1)).dist(e.point) > 3) { pts.push(p); refresh(); } return; }
    const dx = p[0] - drag.from[0], dy = p[1] - drag.from[1], { f, vertex } = drag;
    let c = drag.coords.map((q2, i) => (vertex == null || i === vertex ? [q2[0] + dx, q2[1] + dy] : q2));
    if (vertex != null && f.properties.kind === 'rect') { const fixed = drag.coords[(vertex + 2) % 4]; c = ringOf('rect', fixed, c[vertex]).slice(0, 4); }
    const g = f.geometry;
    f.geometry = { type: g.type, coordinates: g.type === 'Point' ? c[0] : g.type === 'LineString' ? c : [[...c, c[0]]] };
    drag.moved = true; refresh();
  }
  function up() {
    if (!drag) return;
    const d = drag; drag = null;
    clearTimeout(d.timer);
    if (d.pan) return map.getContainer().classList.remove('is-panning');
    if (d.free) return finish();
    map.dragPan.enable();
    if (d.moved) commit();
  }
  map.on('mousedown', down); map.on('touchstart', down);
  map.on('touchmove', (e) => { if (drag) { e.preventDefault(); move(e); } });
  map.on('mouseup', up); map.on('touchend', up);
  document.addEventListener('keydown', (e) => {
    if (bar.hidden || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    if (e.key === 'Escape') { pts = []; hover = null; selected = null; refresh(); buttons(); }
    else if (e.key === 'Enter') finish();
    else if (e.key === 'Delete' || e.key === 'Backspace') remove();
    else if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') { e.preventDefault(); if (e.shiftKey) travel(future, past); else travel(past, future); }
  });

  function open() {
    document.querySelector('.tools-panel:not([hidden]) .tbl-x')?.click();
    bar.hidden = false; window.__drawing = true; map.doubleClickZoom.disable(); area.classList.add('is-drawing');
    pick('select'); if (!items.length) pick('line');
  }
  function close() {
    if (bar.hidden) return;
    editor?.close(); finish();
    tool = null; selected = null; pts = []; drag = null; bar.hidden = true; q('.dr-more').hidden = true;
    window.__drawing = false; map.getCanvas().style.cursor = ''; map.dragPan.enable(); area.classList.remove('is-drawing');
    setTimeout(() => map.doubleClickZoom.enable(), 300);
    if (map.getSource('draw')) refresh();
  }
  // פתיחת כלי אחר סוגרת את הציור
  document.querySelector('.toolbar').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b && b.id !== 'tools-btn' && b.dataset.t !== 'draw') close(); }, true);
  return { open, close };
}
