// כלי מדידה: מרחק ושטח (כלי אחד: סגירת הצורה בנקודה הראשונה נותנת שטח), עיגול וחתך גבהים (חישוב גאודזי). תוויות לכל מקטע בזמן המדידה, קו שעוקב אחרי העכבר,
// גרירת נקודות לתיקון, הוספת נקודה באמצע מקטע, הצמדה לשכבות, בחירת יחידות, גבהים וייצוא
const R = 6371008.8;
const rad = (d) => (d * Math.PI) / 180;
function dist(a, b) {
  const dLat = rad(b[1] - a[1]), dLon = rad(b[0] - a[0]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
const length = (pts) => pts.reduce((s, p, i) => (i ? s + dist(pts[i - 1], p) : 0), 0);
function area(pts) { // שטח פוליגון על כדור (נוסחת "קו אורך-רוחב" מרובעת)
  if (pts.length < 3) return 0;
  let s = 0;
  pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; s += rad(q[0] - p[0]) * (2 + Math.sin(rad(p[1])) + Math.sin(rad(q[1]))); });
  return Math.abs((s * R * R) / 2);
}
const fmtLen = (m) => (m >= 1000 ? `${(m / 1000).toFixed(2)} ק"מ` : `${Math.round(m)} מ'`);
const fmtArea = (m2) => (m2 >= 1e6 ? `${(m2 / 1e6).toFixed(2)} קמ"ר` : m2 >= 1e3 ? `${(m2 / 1e3).toFixed(1)} דונם` : `${Math.round(m2)} מ"ר`);

import { showProfile, closeProfile, sampleProfile, elev } from './mapgl-profile.js';
import { t } from './i18n.js';

// חיבור מקטעים לקו רציף: בכל שלב מצרפים את המקטע שקצהו הקרוב ביותר לאחד מקצות הקו
function chain(parts) {
  const rest = parts.filter((p) => p.length > 1).sort((a, b) => length(b) - length(a));
  const line = [...(rest.shift() || [])];
  while (rest.length) {
    let best = null;
    rest.forEach((p, i) => {
      [[dist(line.at(-1), p[0]), false, false], [dist(line.at(-1), p.at(-1)), false, true], [dist(line[0], p.at(-1)), true, false], [dist(line[0], p[0]), true, true]]
        .forEach(([d, front, flip]) => { if (!best || d < best.d) best = { d, i, front, flip }; });
    });
    const [p] = rest.splice(best.i, 1), seg = best.flip ? [...p].reverse() : p;
    if (best.front) line.unshift(...seg); else line.push(...seg);
  }
  return line;
}
const linesOf = (g) => (g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : []);

// מידות לישות שנבחרה בפופאפ: אורך וחתך גבהים לקו (גם לכל מקטעי השביל יחד), שטח והיקף לפוליגון
export function featureTools(ctx, popup, host, geometry, name, siblings, original) {
  if (!host || !geometry) return;
  const box = document.createElement('div'); box.className = 'rh-geo';
  const parts = linesOf(geometry);
  if (parts.length) {
    const sum = (list) => list.reduce((s, p) => s + length(p), 0);
    const all = siblings.flatMap(linesOf);
    const profile = (label, list) => {
      const b = Object.assign(document.createElement('button'), { type: 'button', textContent: label });
      b.addEventListener('click', () => { popup.remove(); showProfile(ctx, chain(list), name, original); });
      box.append(b);
    };
    box.innerHTML = `<div>אורך: <b>${fmtLen(sum(parts))}</b></div>`;
    profile('חתך גבהים', parts);
    if (all.length > parts.length) { box.insertAdjacentHTML('beforeend', `<div>כל "${name.replace(/[<>&]/g, '')}": <b>${fmtLen(sum(all))}</b></div>`); profile('חתך לכל השביל', all); }
  } else if (/Polygon/.test(geometry.type)) {
    const rings = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
    const m2 = rings.reduce((s, r) => s + area(r[0].slice(0, -1)) - r.slice(1).reduce((h, x) => h + area(x.slice(0, -1)), 0), 0);
    box.innerHTML = `<div>שטח: <b>${fmtArea(m2)}</b> · היקף: <b>${fmtLen(rings.reduce((s, r) => s + length(r[0]), 0))}</b></div>`;
  } else return;
  host.append(box);
}

// --- יחידות ---
const LEN_UNITS = [['auto', 'אוטומטי'], ['m', 'מטרים'], ['km', 'ק"מ']];
const AREA_UNITS = [['auto', 'אוטומטי'], ['dunam', 'דונם'], ['m2', 'מ"ר'], ['ha', 'הקטר'], ['km2', 'קמ"ר']];
const n2 = (v, d) => v.toLocaleString('en', { maximumFractionDigits: d, minimumFractionDigits: d });
const lenIn = (m, u) => (u === 'm' ? `${n2(m, m < 100 ? 1 : 0)} ${t("מ'")}` : u === 'km' ? `${n2(m / 1000, 3)} ${t('ק"מ')}` : t(fmtLen(m)));
const areaIn = (a, u) => ({ dunam: () => `${n2(a / 1000, 2)} ${t('דונם')}`, m2: () => `${n2(a, 0)} ${t('מ"ר')}`, ha: () => `${n2(a / 10000, 2)} ${t('הקטר')}`, km2: () => `${n2(a / 1e6, 4)} ${t('קמ"ר')}` })[u]?.() ?? t(fmtArea(a));
const bearing = (a, b) => (Math.atan2(rad(b[0] - a[0]) * Math.cos(rad((a[1] + b[1]) / 2)), rad(b[1] - a[1])) * 180 / Math.PI + 360) % 360;
const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
// עיגול סביב מרכז, ברדיוס במטרים
const circleRing = (c, r) => Array.from({ length: 97 }, (_, i) => { const u = (i / 96) * 2 * Math.PI; return [c[0] + (r * Math.sin(u)) / (111320 * Math.cos(rad(c[1]))), c[1] + (r * Math.cos(u)) / 110540]; });
const saveFile = (name, text, type) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); };

// שטח על פני השטח: דוגמים רשת נקודות בתוך הפוליגון, ולפי השיפוע בכל נקודה מגדילים את השטח המישורי
async function surfaceArea(ring) {
  const lat = ring[0][1], mx = 111320 * Math.cos(rad(lat)), my = 110540;
  const xy = ring.map(([x, y]) => [x * mx, y * my]);
  const xs = xy.map((p) => p[0]), ys = xy.map((p) => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const step = Math.max(3, Math.sqrt(((x1 - x0) * (y1 - y0)) / 500));
  const inside = (x, y) => xy.reduce((odd, a, i) => { const b = xy[(i + 1) % xy.length]; return (a[1] > y) !== (b[1] > y) && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0] ? !odd : odd; }, false);
  const points = [];
  for (let x = x0 + step / 2; x < x1; x += step) for (let y = y0 + step / 2; y < y1; y += step) if (inside(x, y)) points.push([x, y]);
  if (!points.length) points.push([xs.reduce((a, b) => a + b, 0) / xs.length, ys.reduce((a, b) => a + b, 0) / ys.length]);
  const H = 10; // כגודל התא של מודל הגבהים
  const at = (x, y) => elev(x / mx, y / my);
  const samples = await Promise.all(points.map(async ([x, y]) => {
    const [c, e, w, n, s] = await Promise.all([at(x, y), at(x + H, y), at(x - H, y), at(x, y + H), at(x, y - H)]);
    return { h: c, factor: Math.hypot(1, (e - w) / (2 * H), (n - s) / (2 * H)) };
  }));
  return { area: area(ring) * (samples.reduce((a, b) => a + b.factor, 0) / samples.length), heights: samples.map((p) => p.h) };
}

export function initMeasure(ctx) {
  const { map } = ctx;
  // כפתורי המדידה יושבים בתפריט "כלים" (arrangeToolsMenu מקבץ אותם)
  const menu = document.querySelector('#tools-menu');
  menu.insertAdjacentHTML('beforeend', '<button data-ms="line">מדידת מרחק ושטח</button><button data-ms="circle">מדידת רדיוס</button><button data-ms="profile">חתך גבהים</button>');
  const box = document.createElement('div'); box.className = 'ms-box'; box.hidden = true;
  document.querySelector('.map-area').appendChild(box);

  let kind = null, pts = [], done = false, closed = false, closing = false, cursor = null, kept = [], drag = null, moved = false, heights = null, heightRun = 0;
  const opt = { len: 'auto', area: 'auto', snap: true, open: false };

  // הנקודות כולל הנקודה שמתחת לעכבר (כל עוד המדידה לא הסתיימה)
  // closing: העכבר על הנקודה הראשונה, ומציגים מראש את הצורה הסגורה
  const live = () => (!done && !closing && cursor && pts.length && drag == null ? [...pts, cursor] : pts);
  const ringNow = () => (done ? closed : closing);
  const onStart = (point) => { if (kind !== 'line' || done || pts.length < 3) return false; const q = map.project(pts[0]); return Math.hypot(q.x - point.x, q.y - point.y) < 12; };
  const reset = () => { pts = []; done = false; closed = false; closing = false; heights = null; };

  // ציור של מדידה אחת: קו או שטח, תוויות למקטעים ולסך הכול
  function shapes(k, list, finished, ring) {
    const out = [], add = (type, coordinates, properties = {}) => out.push({ type: 'Feature', properties, geometry: { type, coordinates } });
    if (k === 'circle') {
      if (list.length > 1) {
        const r = dist(list[0], list[1]), ring = circleRing(list[0], r);
        add('Polygon', [ring]); add('LineString', [list[0], list[1]]);
        add('Point', mid(list[0], list[1]), { label: lenIn(r, opt.len) });
        add('Point', list[0], { total: areaIn(Math.PI * r * r, opt.area) });
      }
    } else if (list.length > 1) {
      if (ring) add('Polygon', [[...list, list[0]]]);
      const path = ring ? [...list, list[0]] : list;
      if (!ring) add('LineString', list);
      path.slice(1).forEach((p, i) => add('Point', mid(path[i], p), { label: lenIn(dist(path[i], p), opt.len) }));
      if (ring) add('Point', [list.reduce((s, p) => s + p[0], 0) / list.length, list.reduce((s, p) => s + p[1], 0) / list.length], { total: areaIn(area(list), opt.area) });
      else if (list.length > 2) add('Point', list.at(-1), { end: lenIn(length(list), opt.len) });
    }
    if (!finished) {
      pts.forEach((p, i) => add('Point', p, { pt: 1, i }));
      // ידיות באמצע המקטעים: גרירה מוסיפה נקודה
      if (done && k !== 'circle') (ring ? [...pts, pts[0]] : pts).slice(1).forEach((p, i) => add('Point', mid(pts[i], p), { half: 1, i: i + 1 }));
      // הנקודה הראשונה מודגשת כשאפשר לסגור עליה
      if (!done && k === 'line' && pts.length > 2) add('Point', pts[0], { first: 1 });
    }
    return out;
  }
  const fc = () => ({ type: 'FeatureCollection', features: [...kept.flatMap((m) => shapes(m.kind, m.pts, true, m.closed)), ...(kind ? shapes(kind, live(), false, ringNow()) : [])] });

  function ensure() {
    if (map.getSource('ms')) return;
    map.addSource('ms', { type: 'geojson', data: fc() });
    const label = (id, key, size, extra = {}) => map.addLayer({ id, type: 'symbol', source: 'ms', filter: ['has', key], layout: { 'text-field': ['get', key], 'text-font': ['Noto Sans Bold'], 'text-size': size, 'text-allow-overlap': true, 'text-ignore-placement': true, ...extra }, paint: { 'text-color': '#7a2c02', 'text-halo-color': '#fff', 'text-halo-width': 2.2 } });
    map.addLayer({ id: 'ms-fill', type: 'fill', source: 'ms', filter: ['==', '$type', 'Polygon'], paint: { 'fill-color': '#e8590c', 'fill-opacity': 0.18 } });
    map.addLayer({ id: 'ms-case', type: 'line', source: 'ms', filter: ['!=', '$type', 'Point'], paint: { 'line-color': '#fff', 'line-width': 5 } });
    map.addLayer({ id: 'ms-line', type: 'line', source: 'ms', filter: ['!=', '$type', 'Point'], paint: { 'line-color': '#e8590c', 'line-width': 2.5, 'line-dasharray': [2, 1.2] } });
    map.addLayer({ id: 'ms-half', type: 'circle', source: 'ms', filter: ['has', 'half'], paint: { 'circle-radius': 4, 'circle-color': '#e8590c', 'circle-opacity': 0.55, 'circle-stroke-color': '#fff', 'circle-stroke-width': 1.5 } });
    map.addLayer({ id: 'ms-pt', type: 'circle', source: 'ms', filter: ['has', 'pt'], paint: { 'circle-radius': 6, 'circle-color': '#fff', 'circle-stroke-color': '#e8590c', 'circle-stroke-width': 2.5 } });
    map.addLayer({ id: 'ms-first', type: 'circle', source: 'ms', filter: ['has', 'first'], paint: { 'circle-radius': 11, 'circle-color': '#e8590c', 'circle-opacity': 0.15, 'circle-stroke-color': '#e8590c', 'circle-stroke-width': 2 } });
    label('ms-lbl', 'label', 12.5);
    label('ms-end', 'end', 14, { 'text-offset': [0, -1.4] });
    label('ms-tot', 'total', 15);
  }
  function paint() {
    ensure(); map.getSource('ms').setData(fc());
    map.getStyle().layers.filter((l) => l.id.startsWith('ms-')).forEach((l) => map.moveLayer(l.id));
  }

  // --- החלונית ---
  function refresh() {
    paint(); panel();
  }
  function panel() {
    box.hidden = !kind;
    if (!kind) return;
    const list = live(), n = list.length, close = '<button type="button" class="tbl-x" data-stop aria-label="סגירה">×</button>';
    const ring = ringNow();
    const title = { line: 'מדידת מרחק ושטח', circle: 'מדידת רדיוס', profile: 'חתך גובה' }[kind];
    const perimeter = () => length([...list, list[0]]);
    const row = (name, value) => `<div class="ms-row"><span>${t(name)}</span><b>${value}</b></div>`;
    let main = '';
    if (kind === 'circle') { const r = n > 1 ? dist(list[0], list[1]) : 0; main = row('רדיוס', n > 1 ? lenIn(r, opt.len) : '—') + row('שטח', n > 1 ? areaIn(Math.PI * r * r, opt.area) : '—') + row('היקף', n > 1 ? lenIn(2 * Math.PI * r, opt.len) : '—'); }
    else if (ring) main = row('שטח', areaIn(area(list), opt.area)) + row('היקף', lenIn(perimeter(), opt.len));
    else main = row('אורך', n > 1 ? lenIn(length(list), opt.len) : '—');

    const path = ring ? [...list, list[0]] : list;
    let total = 0;
    const segments = kind === 'circle' || n < 2 ? '' : `<details class="ms-seg"${opt.open ? ' open' : ''}><summary>${t('מקטעים')} (${path.length - 1})</summary>
      <table><tr><th>#</th><th>${t('אורך')}</th><th>${t('מצטבר')}</th><th>${t('כיוון')}</th></tr>${path.slice(1).map((p, i) => { const d = dist(path[i], p); total += d; return `<tr><td>${i + 1}</td><td>${lenIn(d, opt.len)}</td><td>${lenIn(total, opt.len)}</td><td dir="ltr">${Math.round(bearing(path[i], p))}°</td></tr>`; }).join('')}</table></details>`;

    const hint = done ? (kind === 'circle' ? 'אפשר לגרור את המרכז או את הקצה' : 'גרירת נקודה מתקנת, גרירת נקודה קטנה מוסיפה')
      : kind === 'circle' ? 'לחיצה למרכז, ולחיצה נוספת לרדיוס' : kind === 'line' && pts.length > 2 ? 'לחיצה על הנקודה הראשונה סוגרת שטח. לחיצה כפולה מסיימת קו' : 'לחיצה מוסיפה נקודה, לחיצה כפולה או Enter מסיימים';
    const select = (key, units) => `<select data-unit="${key}" aria-label="${t('יחידות')}">${units.map(([v, name]) => `<option value="${v}"${opt[key] === v ? ' selected' : ''}>${t(name)}</option>`).join('')}</select>`;
    const button = (act, name) => `<button type="button" class="acct-more" data-act="${act}">${t(name)}</button>`;
    box.innerHTML = `${close}<b>${t(title)}</b>${kind === 'profile' ? row('אורך', n > 1 ? lenIn(length(list), opt.len) : '—') : main}
      ${heights ? (closed
        ? row('שטח על פני השטח', areaIn(heights.area, opt.area)) + row('היקף על פני השטח', lenIn(heights.surface, opt.len)) + row('גובה הנמוך והגבוה', `${n2(heights.min, 0)} – ${n2(heights.max, 0)} ${t("מ'")}`)
        : row('אורך על פני השטח', lenIn(heights.surface, opt.len)) + row('הפרש גובה', `${n2(heights.diff, 0)} ${t("מ'")}`) + row('עלייה / ירידה', `${n2(heights.up, 0)} / ${n2(heights.down, 0)} ${t("מ'")}`)) : ''}
      ${segments}
      <div class="ms-units">${kind !== 'profile' ? select('len', LEN_UNITS) : ''}${kind === 'circle' || ring ? select('area', AREA_UNITS) : ''}<label><input type="checkbox" data-snap${opt.snap ? ' checked' : ''}> ${t('הצמדה לשכבות')}</label></div>
      <div class="ms-btns">${!done && pts.length ? button('undo', 'ביטול נקודה') : ''}${!done && pts.length > 1 && kind !== 'circle' ? button('done', 'סיום') : ''}${kind === 'line' && pts.length > 2 && !closed ? button('close', 'סגירה לשטח') : ''}
        ${done && kind !== 'profile' ? button('keep', 'מדידה נוספת') : ''}${done && kind === 'line' ? button('profile', 'חתך גבהים') : ''}${done ? button('copy', 'העתקה') + button('gj', 'GeoJSON') : ''}${pts.length || kept.length ? button('clear', 'ניקוי') : ''}</div>
      <small>${t(hint)}</small>`;
  }
  box.addEventListener('click', (e) => {
    if (e.target.closest('[data-stop]')) return stop();
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'undo') { pts.pop(); refresh(); }
    else if (act === 'done') finish();
    else if (act === 'close') { if (done) { closed = true; refresh(); measureHeights(); } else finish(true); }
    else if (act === 'keep') { kept.push({ kind, pts, closed }); reset(); closeProfile(); map.getCanvas().style.cursor = 'crosshair'; refresh(); }
    else if (act === 'clear') { kept = []; reset(); closeProfile(); map.getCanvas().style.cursor = 'crosshair'; refresh(); }
    else if (act === 'profile') showProfile(ctx, pts);
    else if (act === 'copy') { navigator.clipboard?.writeText(box.innerText.split('\n').filter((l) => /\d/.test(l)).join('\n')).then(() => { e.target.textContent = t('הועתק'); }).catch(() => {}); }
    else if (act === 'gj') {
      const all = [...kept, { kind, pts, closed }].map((m) => {
        const r = m.kind === 'circle' ? dist(m.pts[0], m.pts[1]) : 0;
        const geometry = m.kind === 'circle' ? { type: 'Polygon', coordinates: [circleRing(m.pts[0], r)] } : m.closed ? { type: 'Polygon', coordinates: [[...m.pts, m.pts[0]]] } : { type: 'LineString', coordinates: m.pts };
        const properties = m.kind === 'circle' ? { radius_m: +r.toFixed(2), area_m2: +(Math.PI * r * r).toFixed(1) } : m.closed ? { area_m2: +area(m.pts).toFixed(1), perimeter_m: +length([...m.pts, m.pts[0]]).toFixed(2) } : { length_m: +length(m.pts).toFixed(2) };
        return { type: 'Feature', properties, geometry };
      });
      saveFile('measure.geojson', JSON.stringify({ type: 'FeatureCollection', features: all }), 'application/geo+json');
    }
  });
  box.addEventListener('change', (e) => {
    if (e.target.dataset.unit) { opt[e.target.dataset.unit] = e.target.value; refresh(); }
    if (e.target.matches('[data-snap]')) opt.snap = e.target.checked;
  });
  box.addEventListener('toggle', (e) => { if (e.target.matches('.ms-seg')) opt.open = e.target.open; }, true);

  // הפרשי גובה ואורך על פני השטח, לאחר שהמדידה הסתיימה
  async function measureHeights() {
    const id = ++heightRun; heights = null;
    if (!done || kind === 'profile' || kind === 'circle' || pts.length < 2) return;
    try {
      const line = closed ? [...pts, pts[0]] : pts;
      const S = await sampleProfile(line, Math.min(300, Math.max(20, Math.round(length(line) / 10))));
      const corners = await Promise.all(pts.map((p) => elev(p[0], p[1])));
      let up = 0, down = 0, surface = 0;
      S.slice(1).forEach((s, i) => { const dh = s.h - S[i].h; if (dh > 0) up += dh; else down -= dh; surface += Math.hypot(s.d - S[i].d, dh); });
      const all = [...S.map((s) => s.h), ...corners];
      const inside = closed ? await surfaceArea(pts) : null;
      if (inside) all.push(...inside.heights);
      if (id !== heightRun || !done) return;
      heights = { diff: corners.at(-1) - corners[0], up, down, surface, area: inside?.area, min: Math.min(...all), max: Math.max(...all) };
      panel();
    } catch { /* בלי גבהים */ }
  }
  function finish(ring = false) {
    if (done || pts.length < 2) return;
    done = true; closed = ring === true; closing = false; cursor = null; map.getCanvas().style.cursor = ''; refresh(); measureHeights();
    if (kind === 'profile') showProfile(ctx, pts);
  }
  function stop() { kind = null; kept = []; reset(); window.__measuring = false; map.getCanvas().style.cursor = ''; closeProfile(); refresh(); }

  // הצמדה לקודקוד או לנקודה קרובה בשכבות המוצגות (עד 12 פיקסלים)
  function snap(e) {
    const ll = [e.lngLat.lng, e.lngLat.lat];
    if (!opt.snap) return ll;
    const { x, y } = e.point;
    let best = 12, at = ll;
    const test = (c) => { const q = map.project(c), d = Math.hypot(q.x - x, q.y - y); if (d < best) { best = d; at = c; } };
    const walk = (c) => (typeof c[0] === 'number' ? test(c) : c.forEach(walk));
    map.queryRenderedFeatures([[x - 12, y - 12], [x + 12, y + 12]]).filter((f) => f.source.startsWith('src-') && f.geometry.coordinates).forEach((f) => walk(f.geometry.coordinates));
    pts.forEach((p, i) => { if (drag == null || i !== drag) test(p); });
    return [...at];
  }

  // איזו ידית נמצאת מתחת לעכבר: לפי מרחק בפיקסלים (עובד גם בתלת־ממד, בניגוד לשאילתת התצוגה)
  function handle(point, reach) {
    const near = (c) => { const q = map.project(c); return Math.hypot(q.x - point.x, q.y - point.y) < reach; };
    const at = pts.findIndex(near);
    if (at >= 0) return { i: at };
    if (!done || kind === 'circle') return null;
    const path = closed ? [...pts, pts[0]] : pts;
    const half = path.slice(1).findIndex((p, i) => near(mid(path[i], p)));
    return half >= 0 ? { i: half + 1, half: true } : null;
  }

  map.on('click', (e) => {
    if (!kind || done || moved) return;
    if (onStart(e.point)) return finish(true); // לחיצה על הנקודה הראשונה סוגרת את הצורה
    const p = snap(e), last = pts.at(-1);
    if (last) { const a = map.project(last), b = map.project(p); if (Math.hypot(a.x - b.x, a.y - b.y) < 4) return; } // לחיצה כפולה
    pts.push(p); cursor = null; refresh();
    if (kind === 'circle' && pts.length === 2) finish();
  });
  map.on('dblclick', (e) => { if (!kind) return; e.preventDefault(); finish(); });
  let frame = 0;
  map.on('mousemove', (e) => {
    if (!kind) return;
    if (drag != null) { pts[drag] = snap(e); moved = true; }
    else if (done) { map.getCanvas().style.cursor = handle(e.point, 10) ? 'move' : ''; return; }
    else { closing = onStart(e.point); cursor = closing ? pts[0] : snap(e); }
    if (!frame && (drag != null || pts.length)) frame = requestAnimationFrame(() => { frame = 0; if (kind) refresh(); });
  });
  // גרירת נקודה (בעכבר או באצבע)
  const grab = (e) => {
    if (!kind) return;
    // בזמן המדידה גוררים נקודה קיימת; אחרי הסיום אפשר גם להוסיף נקודה מאמצע מקטע
    const h = handle(e.point, e.type === 'touchstart' ? 20 : 10);
    if (!h) return;
    e.preventDefault();
    if (h.half) pts.splice(h.i, 0, [e.lngLat.lng, e.lngLat.lat]);
    drag = h.i; moved = false; heights = null;
  };
  const drop = () => { closing = false; if (drag == null) return; drag = null; refresh(); measureHeights(); setTimeout(() => { moved = false; }, 50); };
  map.on('mousedown', grab); map.on('mouseup', drop);
  map.on('touchstart', (e) => { if (e.points?.length === 1) grab(e); });
  map.on('touchmove', (e) => { if (drag != null) { pts[drag] = snap(e); moved = true; refresh(); } });
  map.on('touchend', drop);
  document.addEventListener('keydown', (e) => {
    if (!kind || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
    if (e.key === 'Escape') stop();
    else if (e.key === 'Enter') finish();
    else if ((e.key === 'Backspace' || (e.key === 'z' && (e.ctrlKey || e.metaKey))) && !done) { e.preventDefault(); pts.pop(); refresh(); }
  });

  menu.querySelectorAll('[data-ms]').forEach((b) => b.addEventListener('click', () => {
    menu.hidden = true; document.querySelector('.tools-panel:not([hidden]) .tbl-x')?.click();
    kept = []; reset(); cursor = null; closeProfile();
    kind = b.dataset.ms; window.__measuring = true; map.getCanvas().style.cursor = 'crosshair'; refresh();
  }));
  // אחרי החלפת מפת רקע (setStyle) מוסיפים שוב את שכבות המדידה
  map.on('style.load', () => { if (kind) paint(); });
}
