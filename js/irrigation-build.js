// ארגז הכלים של העדכון: שטח חדש, פיצול, איחוד, ראש מערכת או מתקן, וקו מים.
// מציירים על המפה, רואים תצוגה מקדימה, ורק אישור שומר ב-ArcGIS Online. אחרי השמירה קוראים שוב את הצורה ומשווים.
// הגיאומטריה עצמה: js/irrigation-geo.js. הטופס של שטח והיומן: js/irrigation-edit.js
import { t } from './i18n.js';
import { esc } from './own-common.js';
import { meters } from './irrigation-net.js';
import { edge, boxNear, snap, ringsOf, split, merge, trim, twisted, toEsri } from './irrigation-geo.js';

const PORTAL = 'https://www.arcgis.com/sharing/rest';
const norm = (g) => String(g || '').replace(/[{}]/g, '').toLowerCase();
const PRIVATE = /creat|edit|remark|comment|note|user|shape|pic/i; // שדות שלא קוראים ולא מעתיקים
const POINTS = { 'Irrigation water box Well': 'ראש מערכת, מי השקיה', 'Irrigation water box Drinking': 'ראש מערכת, מי שתייה', 'Main valve': 'מגוף ראשי', 'Garden tap': 'ברז גינה', 'Drinking water box': 'ארון מי שתייה', Hydrant: 'הידרנט', 'Main meter': 'מונה ראשי', 'Drinking fountain': 'ברזייה' };
const PIPES = { 'Irrigation water west line': 'קו השקיה מערב', 'Irrigation water east line': 'קו השקיה מזרח', 'Irrigation water new parking': 'קו השקיה חניה צפונית', 'Irrigation water main Inlet Graff': 'קו ההזנה מבאר גרף', 'Drinking water west line': 'קו מי שתייה מערב', 'Drinking water east line': 'קו מי שתייה מזרח', 'Drinking water main inlet Zichron': 'קו הזנת מי שתייה מזכרון', 'Distribution line': 'קו חלוקה', 'Sprinklers line': 'קו ממטרות', 'Fire picnic line': 'קו כיבוי אש לפיקניק', 'Treated sewage water': 'קו מי קולחין', Duct: 'שרוול' };
const TOOLS = [
  ['area', 'שטח חדש', 'מציירים שטח שעוד לא ממופה', 'M4 7l9-3 7 6-3 9-11 1z'], ['split', 'פיצול שטח', 'מותחים קו שחוצה שטח קיים', 'M4 5h16v14H4zM14 2L9 22'], ['merge', 'איחוד שטחים', 'בוחרים שטחים צמודים', 'M4 5h7v14H4zM13 5h7v14h-7zM9 12h6'],
  ['point', 'ראש מערכת או מתקן', 'גם מגוף ראשי, ברז ומונה', 'M12 21s7-6 7-12a7 7 0 0 0-14 0c0 6 7 12 7 12zM12 7v5M9.5 9.5h5'], ['line', 'קו מים', 'מציירים תוואי של צינור', 'M3 18h6V8h8M17 5v6h4V5z'],
];
const HINT = {
  area: 'לוחצים על הפינות של השטח לפי הסדר. לסיום לוחצים שוב על הנקודה הראשונה.', split: 'לוחצים בצד אחד של השטח ואז בצד השני, כך שהקו חוצה אותו.',
  point: 'לוחצים על המקום המדויק במפה. לחיצה נוספת מזיזה את הנקודה.', line: 'לוחצים לאורך התוואי של הצינור. לחיצה כפולה מסיימת.',
};
let turfFile;
const loadTurf = () => (turfFile ||= window.turf ? Promise.resolve(window.turf) : new Promise((ok, fail) => { const s = document.createElement('script'); s.src = 'vendor/turf.min.js'; s.onload = () => ok(window.turf); s.onerror = () => { turfFile = null; fail(new Error('לא הצלחנו לטעון את כלי הציור. בודקים את החיבור לאינטרנט ומנסים שוב.')); }; document.head.append(s); }));
const feat = (geometry, properties = {}) => ({ type: 'Feature', properties, geometry });
const middle = (g) => { if (g.type === 'Point') return g.coordinates; const l = ringsOf(g).flat(); return [0, 1].map((i) => { const v = l.map((p) => p[i]); return (Math.min(...v) + Math.max(...v)) / 2; }); };

// k: העורך. E: המצב שלו. c: הכלי הראשי
export function createBuilder({ E, c, k }) {
  let T = null, turf = null, bar = null, scale = 1, run = 0; // T: הכלי הפעיל. scale: היחס בין השטח המחושב כאן לשטח שבשכבה
  const W = { water: null, lines: null }; // שכבות המתקנים והקווים: null = עוד לא נבדק
  const layer = (name) => (name === 'areas' ? E.src : W[name]);
  const m2 = (g) => turf.area(feat(g)) * scale;
  const len = (l) => l.slice(1).reduce((s, p, i) => s + meters(l[i], p), 0);
  const metres = (d) => `<bdi>${d < 10 ? d.toFixed(1) : Math.round(d)}</bdi> ${t('מ׳')}`;
  const ready = async () => { if (turf) return; turf = await loadTurf(); const big = c.areas.reduce((a, b) => (b.m2 > a.m2 ? b : a)); scale = big.m2 / turf.area(feat(big.geometry)) || 1; };

  // --- הרשאות ---
  // בעל השכבה ומנהל המערכת יכולים לעדכן גם כשהעריכה סגורה לאחרים. כאן רק בודקים, ולא משנים דבר בהגדרות
  const owns = async (d) => { try { return ['admin', 'update'].includes((await k.post(`${PORTAL}/content/items/${d.serviceItemId}`, {})).itemControl); } catch { return false; } };
  async function find(view, field) {
    try {
      const service = view.replace(/\/\d+$/, ''), from = (await (await fetch(`${service}/sources?f=json`)).json()).services?.[0]?.url, urls = from ? ((await k.post(from, {})).layers || []).map((l) => `${from}/${l.id}`) : [view];
      for (const url of urls) {
        const d = await k.post(url, {}), names = new Set((d.fields || []).map((f) => f.name)); if (!names.has(field)) continue;
        const add = /Create/.test(d.capabilities || ''), own = add ? false : await owns(d);
        return { ok: add || own, url, oid: d.objectIdField, gid: d.globalIdField, names, global: d.supportsApplyEditsWithGlobalIds, del: /Delete/.test(d.capabilities || ''), codes: (n) => d.fields.find((f) => f.name === n)?.domain?.codedValues || [] };
      }
    } catch (e) { console.warn(view, e.message); }
    return { ok: false };
  }
  async function check() {
    const mine = ++run; W.water = W.lines = null; if (E.src.state !== 'ok') return;
    const [water, lines, own] = await Promise.all([find(c.urls.water, 'WaterElementType'), find(c.urls.lines, 'LineName'), owns(E.src)]);
    if (mine !== run) return; Object.assign(W, { water, lines }); E.src.own = own; c.redraw();
  }
  function why(id) {
    if (id === 'point' || id === 'line') { const w = layer(id === 'point' ? 'water' : 'lines'); return !w ? 'בודקים הרשאות…' : w.ok && w.global ? '' : 'למשתמש הזה אין הרשאה להוסיף לשכבה הזו.'; }
    if (!E.src.global) return 'השכבה לא תומכת בשינוי צורה מכאן.';
    if (id === 'merge') return E.src.del || E.src.own ? '' : 'איחוד מוחק שטחים, ולכן הוא פתוח רק לבעל השכבה או למנהל המערכת.';
    return /Create/.test(E.src.caps) || E.src.own ? '' : 'אין הרשאה להוסיף שטחים לשכבה.';
  }

  // --- ציור על המפה ---
  const map = () => c.map();
  const reach = () => { const m = map(), p = m.getCenter(), q = m.unproject([m.project(p).x + 11, m.project(p).y]); return meters([p.lng, p.lat], [q.lng, q.lat]); }; // 11 פיקסלים במטרים
  function stick(e) { // הצמדה לפינות ולקווים קרובים. Alt מבטל
    const p = [e.lngLat.lng, e.lngLat.lat]; if (e.originalEvent?.altKey) return p;
    const r = reach(), here = { box: [p[0] * 93900, p[0] * 93900, p[1] * 110900, p[1] * 110900] }, wet = T.kind === 'point' || T.kind === 'line';
    const near = wet ? c.pipes().map((x) => x.path) : c.areas.filter((a) => boxNear(here, edge(a), r)).flatMap((a) => ringsOf(a.geometry));
    return snap(p, [...near, ...(T.kind === 'area' && T.pts.length > 2 ? [[T.pts[0]]] : [])], r)?.at || p;
  }
  function sketch(hover) {
    const m = map(); if (!m) return;
    if (!m.getSource('sketch')) {
      m.addSource('sketch', { type: 'geojson', data: turf.featureCollection([]) });
      m.addLayer({ id: 'sketch', type: 'fill', source: 'sketch', filter: ['==', ['geometry-type'], 'Polygon'], paint: { 'fill-color': ['coalesce', ['get', 'c'], '#ff7a00'], 'fill-opacity': 0.5 } });
      m.addLayer({ id: 'sketch-case', type: 'line', source: 'sketch', paint: { 'line-color': '#fff', 'line-width': 6 } });
      m.addLayer({ id: 'sketch-line', type: 'line', source: 'sketch', paint: { 'line-color': '#d04a00', 'line-width': 3 } });
      m.addLayer({ id: 'sketch-dot', type: 'circle', source: 'sketch', filter: ['==', ['geometry-type'], 'Point'], paint: { 'circle-radius': ['case', ['has', 'big'], 10, 5], 'circle-color': ['case', ['has', 'big'], '#ff7a00', '#fff'], 'circle-stroke-color': ['case', ['has', 'big'], '#fff', '#d04a00'], 'circle-stroke-width': 3 } });
    }
    const out = [];
    if (T?.shapes) T.shapes.forEach((g, i) => out.push(feat(g, { c: T.shapes.length > 1 ? c.palette[i % c.palette.length] : '#ff7a00' })));
    else if (T) {
      const l = [...T.pts, ...(hover && T.step === 'draw' ? [hover] : [])];
      if (T.kind === 'area' && l.length > 2) out.push(feat({ type: 'Polygon', coordinates: [[...l, l[0]]] })); else if (l.length > 1) out.push(feat({ type: 'LineString', coordinates: l }));
      l.forEach((p) => out.push(feat({ type: 'Point', coordinates: p }, T.kind === 'point' ? { big: 1 } : {})));
    }
    m.getSource('sketch').setData({ type: 'FeatureCollection', features: out });
  }
  function tell() {
    if (!T || T.step !== 'draw') { bar?.remove(); bar = null; return; }
    if (!bar) { bar = document.createElement('div'); bar.className = 'ie-bar'; bar.setAttribute('role', 'status'); c.stage.append(bar); bar.addEventListener('click', (e) => { const b = e.target.closest('[data-ib]'); if (b) press(b.dataset.ib, b); }); }
    const n = T.pts.length, enough = n >= (T.kind === 'area' ? 3 : 2), size = T.kind === 'area' ? (n > 2 ? c.size(m2({ type: 'Polygon', coordinates: [[...T.pts, T.pts[0]]] })) : '') : n > 1 ? metres(len(T.pts)) : '';
    bar.innerHTML = `<p>${T.bad ? `<b class="ie-bad">${t(T.bad)}</b> ` : ''}${t(HINT[T.kind])}${size ? ` <b>${size}</b>` : ''}</p><div>${T.kind === 'point' ? '' : `<button type="button" class="gd-btn is-main" data-ib="finish"${enough ? '' : ' disabled'}>${t('סיום')}</button><button type="button" class="gd-btn" data-ib="back"${n ? '' : ' disabled'}>${t('מחיקת הנקודה האחרונה')}</button>`}<button type="button" class="gd-btn" data-ib="stop">${t('ביטול הפעולה')}</button></div>`;
  }
  const on = { move: (e) => { if (T?.step === 'draw') sketch(stick(e)); }, click: (e) => tap(e), twice: (e) => { if (T?.step === 'draw' && T.kind !== 'point') { e.preventDefault(); finish(); } }, key: (e) => {
    if (T?.step !== 'draw' || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
    if (e.key === 'Escape') stop(); else if (e.key === 'Enter' && e.target.tagName !== 'BUTTON') finish(); else if (e.key === 'Backspace') { e.preventDefault(); press('back'); }
  } };
  function listen(yes) {
    const m = map(), f = yes ? 'on' : 'off'; if (!m || T?.live === yes) return;
    m[f]('mousemove', on.move); m[f]('click', on.click); m[f]('dblclick', on.twice); m.doubleClickZoom[yes ? 'disable' : 'enable'](); m.getCanvas().classList.toggle('is-drawing', yes);
    window[yes ? 'addEventListener' : 'removeEventListener']('keydown', on.key); if (T) T.live = yes;
  }
  function tap(e) {
    if (!T || E.busy || (T.step !== 'draw' && T.kind !== 'point')) return;
    const p = stick(e), m = map(), px = (q) => { const a = m.project(q), b = m.project(p); return Math.hypot(a.x - b.x, a.y - b.y); }; T.bad = '';
    if (T.kind === 'point') { T.pts = [p]; T.far = c.pipes().length ? Math.min(...c.pipes().flatMap((x) => { const s = snap(p, [x.path], 60); return s ? [s.d] : []; }), 99) : 0; T.step = 'form'; sketch(); tell(); c.open(); c.redraw(); return; }
    if (T.kind === 'area' && T.pts.length > 2 && px(T.pts[0]) < 11) { finish(); return; }
    if (T.pts.length && px(T.pts.at(-1)) < 4) return; // הלחיצה השנייה של לחיצה כפולה
    T.pts.push(p); sketch(); tell();
    if (T.kind === 'split' && T.pts.length === 2 && cut()) finish(); // קו ישר שכבר חוצה: לא מחכים לסיום
  }
  async function start(kind) {
    stop(true); E.note = '';
    try { await ready(); } catch (e) { E.note = `<p class="ie-bad" role="alert">${t(e.message)}</p>`; c.redraw(); return; }
    if (!map()) { E.note = `<p class="ie-bad" role="alert">${t('הכלי הזה צריך מפה, והיא לא זמינה בדפדפן הזה.')}</p>`; c.redraw(); return; }
    const only = kind === 'split' && E.ids.size === 1 ? [...E.ids][0] : 0;
    if (kind !== 'merge') { k.clear(); if (only) E.ids.add(only); }
    T = { kind, step: kind === 'merge' ? 'pick' : 'draw', pts: [], set: kind === 'point' ? { type: 'Irrigation water box Well', code: '', name: '' } : { name: '', size: '', type: '' }, only, bad: '' };
    if (kind === 'merge') { if (E.ids.size > 1) join(); } else { listen(true); c.fold(); }
    c.redraw(); sketch(); tell();
  }
  function stop(quiet) { if (T) listen(false); const had = T; T = null; E.draft = null; if (turf && had) sketch(); tell(); if (!quiet) { k.clear(); c.open(); c.redraw(); } }

  // --- סיום הציור: תצוגה מקדימה ---
  // השטח שחוצים הוא זה שנמצא מתחת לאמצע הקו, או השטח שנבחר מראש
  function cut() {
    const total = len(T.pts); let left = total / 2, mid = T.pts[0];
    for (let i = 1; i < T.pts.length; i++) { const d = meters(T.pts[i - 1], T.pts[i]); if (left <= d) { mid = [0, 1].map((j) => T.pts[i - 1][j] + (T.pts[i][j] - T.pts[i - 1][j]) * (left / (d || 1))); break; } left -= d; }
    const a = T.only ? c.areaById.get(T.only) : c.areas.find((x) => turf.booleanPointInPolygon(mid, feat(x.geometry))); if (!a) return null;
    const parts = split(turf, a.geometry, T.pts); return parts && { a, parts };
  }
  function finish() {
    const bad = (s) => { T.bad = s; tell(); }, n = T.pts.length;
    if (T.kind === 'area') {
      if (n < 3) return;
      const g = { type: 'Polygon', coordinates: [[...T.pts, T.pts[0]]] }; if (twisted(turf, g)) { bad('הקווים של השטח חוצים זה את זה. מוחקים נקודה ומתקנים.'); return; }
      const box = edge({ geometry: g }), { geometry, cut: lost } = trim(turf, g, c.areas.filter((a) => boxNear(box, edge(a), 0)).map((a) => a.geometry));
      if (!geometry || m2(geometry) < 0.5) { bad('המקום הזה כבר ממופה כולו כשטח קיים.'); return; }
      T.step = 'form'; T.shapes = [geometry]; T.lost = lost * scale;
      E.draft = { id: 'new', gid: 'new', raw: {}, type: '', names: '', feeds: [], geometry, m2: m2(geometry), at: middle(geometry) };
    } else if (T.kind === 'split') {
      if (n < 2) return; const x = cut(); if (!x) { bad('הקו צריך לחצות שטח אחד מצד לצד. אפשר להוסיף נקודה או למחוק.'); return; }
      T.step = 'form'; T.area = x.a; T.shapes = x.parts; E.ids.clear();
    } else if (T.kind === 'line') { if (n < 2 || len(T.pts) < 0.5) return; T.step = 'form'; T.loose = ends(); }
    listen(false); sketch(); tell(); c.open(); c.redraw();
  }
  // קצה של קו שלא נוגע בשום צינור לא יחובר לרשת בחישוב של התקלות
  const ends = () => [T.pts[0], T.pts.at(-1)].every((p) => !snap(p, c.pipes().map((x) => x.path), 1));
  function join() {
    const l = k.picked(), g = l.length > 1 && merge(turf, l.map((a) => a.geometry)); T.bad = '';
    if (!g) { T.bad = l.length > 1 ? 'השטחים שנבחרו לא צמודים זה לזה, ולכן אי אפשר לאחד אותם.' : ''; T.shapes = null; T.step = 'pick'; } else { T.shapes = [g]; T.step = 'form'; }
    sketch();
  }

  // --- שמירה ---
  const newId = () => `{${crypto.randomUUID().toUpperCase()}}`;
  const round = (v) => Math.round(v * 100) / 100;
  async function apply(src, { adds = [], updates = [], deletes = [] }) {
    const data = { rollbackOnFailure: true, useGlobalIds: true };
    Object.entries({ adds, updates, deletes }).forEach(([n, l]) => { if (l.length) data[n] = JSON.stringify(l); });
    const r = await k.post(`${src.url}/applyEdits`, data), all = [...(r.addResults || []), ...(r.updateResults || []), ...(r.deleteResults || [])], no = all.find((x) => !x.success);
    if (no || all.length !== adds.length + updates.length + deletes.length) throw Object.assign(new Error(no?.error?.description || 'השמירה לא הושלמה'), { code: no?.error?.code });
  }
  const fields = (src) => [...src.names].filter((n) => n === 'Shape__Area' || !PRIVATE.test(n));
  // הצורה המלאה והערכים כפי שהם עכשיו במקור
  const fetchNow = async (src, gids) => (await k.post(`${src.url}/query`, { f: 'geojson', where: `${src.gid} IN (${gids.map((g) => `'${norm(g)}'`).join(',')})`, outFields: fields(src).join(','), outSR: 4326, returnGeometry: true })).features || [];
  const gidOf = (src, f) => norm(f.properties[src.gid]);
  const copy = (src, f) => Object.fromEntries(Object.entries(f.properties).filter(([n]) => n !== src.oid && n !== src.gid && n !== 'Shape__Area' && src.names.has(n)));
  const row = (src, g, geometry, attributes = {}) => ({ attributes: { [src.gid]: g, ...attributes }, geometry: toEsri(geometry) });
  const close = (a, b) => { // אותה צורה: שטח או אורך דומים, ומרכז באותו מקום
    const p = middle(a), q = middle(b), size = (g) => (/Polygon/.test(g.type) ? turf.area(feat(g)) : g.type === 'Point' ? 0 : len(ringsOf(g).flat()));
    return meters(p, q) < 0.5 && Math.abs(size(a) - size(b)) < 0.5 + 0.02 * size(a);
  };
  // wanted: [[gid, geometry]] שצריכים להיות בשכבה אחרי השמירה. back: הפעולה ההפוכה
  async function commit(name, label, edits, back, wanted) {
    const src = layer(name); await apply(src, edits);
    const now = new Map((await fetchNow(src, wanted.map(([g]) => g))).map((f) => [gidOf(src, f), f]));
    if (wanted.some(([g, x]) => !now.has(norm(g)) || !close(x, now.get(norm(g)).geometry))) {
      try { await apply(src, back); } catch { throw new Error('הצורה שנשמרה שונה ממה שצויר, והביטול נכשל. בודקים את השטח ב-ArcGIS Online.'); }
      throw new Error('הצורה שנשמרה שונה ממה שצויר, ולכן השמירה בוטלה.');
    }
    k.keep([{ when: Date.now(), build: name, label, back, gids: wanted.map(([g]) => norm(g)), had: (edits.deletes || []).map(norm) }, ...k.log()]);
    c.sync(name, [...now.values()], edits.deletes?.map(norm) || [], src);
  }
  // קוראים את השטחים מהמקור ומוודאים שאיש לא שינה אותם מאז שהדף נטען
  async function fresh(list) {
    const src = E.src, got = new Map((await fetchNow(src, list.map((a) => a.gid))).map((f) => [gidOf(src, f), f]));
    list.forEach((a) => { const f = got.get(a.gid); if (!f || !close(a.geometry, f.geometry) || Object.keys(a.raw).some((n) => k.text(f.properties[n]) !== k.text(a.raw[n]))) throw new Error('מישהו עדכן את השטח בינתיים. מרעננים את הדף ומנסים שוב.'); });
    return list.map((a) => got.get(a.gid));
  }
  async function nextNumber() {
    if (!E.src.names.has('MemorialGardensAreaID')) return () => ({});
    const r = await k.post(`${E.src.url}/query`, { where: '1=1', outStatistics: JSON.stringify([{ statisticType: 'max', onStatisticField: 'MemorialGardensAreaID', outStatisticFieldName: 'top' }]) });
    let n = Number(Object.values(r.features?.[0]?.attributes || {})[0]) || Math.max(0, ...c.areas.map((a) => Number(a.no) || 0)); return () => ({ MemorialGardensAreaID: ++n });
  }
  const sqm = (g) => (E.src.names.has('AreaSqm') ? { AreaSqm: round(m2(g)) } : {});
  const only = (src, o) => Object.fromEntries(Object.entries(o).filter(([n]) => src.names.has(n)));
  const SAVE = {
    async area(after) {
      const g = newId(), geometry = E.draft.geometry, number = (await nextNumber())();
      await commit('areas', 'שטח חדש', { adds: [row(E.src, g, geometry, only(E.src, { ...after, ...k.derived(after), ...sqm(geometry), ...number }))] }, { deletes: [g] }, [[g, geometry]]); return 'השטח החדש נשמר.';
    },
    async split() {
      const src = E.src, [f] = await fresh([T.area]), parts = split(turf, f.geometry, T.pts); // הפיצול עצמו נעשה על הצורה המדויקת שבמקור
      if (!parts || parts.length !== T.shapes.length || parts.some((g, i) => Math.abs(m2(g) - m2(T.shapes[i])) > 0.5 + 0.01 * m2(g))) throw new Error('הפיצול יצא שונה מהתצוגה המקדימה. מציירים את הקו שוב.');
      const id = f.properties[src.gid], number = await nextNumber(), rest = parts.slice(1).map((g) => [newId(), g]);
      await commit('areas', 'פיצול שטח', { updates: [row(src, id, parts[0], sqm(parts[0]))], adds: rest.map(([g, x]) => row(src, g, x, { ...copy(src, f), ...sqm(x), ...number() })) },
        { updates: [row(src, id, f.geometry, 'AreaSqm' in f.properties ? { AreaSqm: f.properties.AreaSqm } : {})], deletes: rest.map(([g]) => g) }, [[id, parts[0]], ...rest]);
      T.then = rest.map(([g]) => norm(g)); return 'השטח פוצל. החלק החדש נבחר, ואפשר לעדכן את הפרטים שלו.';
    },
    async merge() {
      const src = E.src, l = [...k.picked()].sort((a, b) => b.m2 - a.m2), [big, ...rest] = await fresh(l), g = merge(turf, [big, ...rest].map((f) => f.geometry)); if (!g) throw new Error('השטחים שנבחרו לא צמודים זה לזה, ולכן אי אפשר לאחד אותם.');
      const id = big.properties[src.gid], gone = rest.map((f) => f.properties[src.gid]);
      await commit('areas', 'איחוד שטחים', { updates: [row(src, id, g, sqm(g))], deletes: gone },
        { updates: [row(src, id, big.geometry, 'AreaSqm' in big.properties ? { AreaSqm: big.properties.AreaSqm } : {})], adds: rest.map((f) => row(src, f.properties[src.gid], f.geometry, copy(src, f))) }, [[id, g]]);
      T.then = [l[0].gid]; return 'השטחים אוחדו לשטח אחד.';
    },
    async point() {
      const src = W.water, g = newId(), s = T.set, geometry = { type: 'Point', coordinates: T.pts[0] }, box = /^Irrigation/.test(s.type);
      const set = only(src, { WaterElementType: s.type, WaterElementCode: box ? c.codeOf(s.code) : null, WaterElementName: k.text(s.name) || null, WaterElementWaterSource: /Well$/.test(s.type) ? 'Irrigation water' : /^Irrigation|^Drinking/.test(s.type) ? 'Drinking water' : null, ...(src.gid !== 'GlobalID' ? { GlobalID: g } : {}) });
      await commit('water', POINTS[s.type], { adds: [row(src, g, geometry, set)] }, { deletes: [g] }, [[g, geometry]]); return 'נוסף למפה.';
    },
    async line() {
      const src = W.lines, g = newId(), s = T.set, geometry = { type: 'LineString', coordinates: T.pts };
      const set = only(src, { LineName: s.name, Diameter: s.size || null, Type: s.type || null, WaterSource: /^(Drinking|Fire)/.test(s.name) ? 'Drinking Water' : /^(Irrigation|Sprinklers)/.test(s.name) ? 'Irrigation Water' : null });
      await commit('lines', PIPES[s.name] || s.name, { adds: [row(src, g, geometry, set)] }, { deletes: [g] }, [[g, geometry]]); return 'הקו נוסף למפה.';
    },
  };
  // השרת מסרב מכמה סיבות. כאן הן נאמרות במילים
  const say = (e) => (/not supported|unsupported|capabilit/i.test(e.message) || e.code === 400 ? 'ArcGIS לא אישר את הפעולה, כי השכבה סגורה לסוג העריכה הזה. מנהל המערכת יכול לפתוח אותו בהגדרות השכבה.' : k.FAIL(e));
  async function save(after) {
    if (E.busy || !T) return; E.busy = true; E.note = ''; c.redraw();
    try { const done = await SAVE[T.kind](after), then = T.then; E.busy = false; stop(true); k.clear(); E.note = `<p class="ie-ok" role="status">${t(done)}</p>`; if (then) c.areas.filter((a) => then.includes(a.gid)).forEach((a) => E.ids.add(a.id)); }
    catch (e) { console.warn(e); E.note = `<p class="ie-bad" role="alert">${esc(t(say(e)))}</p>`; }
    E.busy = false; c.redraw(); c.open();
  }
  // ביטול מהיומן. אם אותו שטח עודכן שוב אחר כך, מבטלים קודם את העדכון המאוחר
  async function undo(x) {
    const all = k.log(), later = all.slice(0, all.findIndex((y) => y.when === x.when)).some((y) => [...(y.gids || []), ...(y.had || []), ...(y.changes || []).map((z) => z.gid)].some((g) => x.gids.includes(g) || x.had.includes(g)));
    E.note = ''; if (later) { E.note = `<p class="ie-bad" role="alert">${t('השטח הזה עודכן שוב אחר כך. מבטלים קודם את העדכון המאוחר יותר.')}</p>`; c.redraw(); return; }
    E.busy = true; c.redraw();
    try {
      await ready(); const src = layer(x.build); if (!src?.url) throw new Error('בודקים הרשאות…');
      await apply(src, x.back); k.keep(k.log().filter((y) => y.when !== x.when)); k.clear();
      const back = [...(x.back.updates || []), ...(x.back.adds || [])].map((r) => r.attributes[src.gid]);
      c.sync(x.build, back.length ? await fetchNow(src, back) : [], (x.back.deletes || []).map(norm), src); E.note = `<p class="ie-ok" role="status">${t('העדכון בוטל:')} ${t(x.label)}.</p>`;
    } catch (e) { console.warn(e); E.note = `<p class="ie-bad" role="alert">${esc(t(say(e)))}</p>`; }
    E.busy = false; c.redraw();
  }

  // --- תצוגה בלוח ---
  const tools = () => `<section class="ie-tools"><h3>${t('ארגז הכלים')}</h3><div>${TOOLS.map(([id, name, note, d]) => { const no = why(id); return `<button type="button" data-ib="tool" data-id="${id}"${no ? ' disabled' : ''}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg><b>${t(name)}</b><small>${t(no || note)}</small></button>`; }).join('')}</div></section>`;
  const both = () => { const n = E.ids.size; return E.draft ? '' : n === 1 && !why('split') ? `<button type="button" class="gd-btn" data-ib="tool" data-id="split">${t('פיצול השטח')}</button>` : n > 1 && !why('merge') ? `<button type="button" class="gd-btn" data-ib="tool" data-id="merge">${t('איחוד לשטח אחד')}</button>` : ''; };
  const buttons = (label, can) => `<div class="gd-actions"><button type="button" class="gd-btn is-main" data-ib="save"${can && !E.busy ? '' : ' disabled'}>${t(E.busy ? 'שומרים…' : label)}</button>${T.kind === 'split' || T.kind === 'line' ? `<button type="button" class="gd-btn" data-ib="again">${t('ציור מחדש')}</button>` : ''}<button type="button" class="gd-btn" data-ib="stop">${t('ביטול הפעולה')}</button></div>`;
  const box = (title, inner) => `${E.note}<section class="ir-area ie-box"><h3>${t(title)}</h3>${inner}</section>`;
  const choose = (key, label, rows, empty) => `<label><span>${t(label)}</span><select data-ibf="${key}">${empty ? `<option value="">${t(empty)}</option>` : ''}${rows.map(([v, n]) => `<option value="${esc(v)}"${T.set[key] === v ? ' selected' : ''}>${esc(t(n))}</option>`).join('')}</select></label>`;
  const write = (key, label, hint = '') => `<label><span>${t(label)}</span><input data-ibf="${key}" maxlength="50" autocomplete="off" dir="auto" data-i18n-skip value="${esc(T.set[key])}" placeholder="${hint}"></label>`;
  const details = (a) => `${t(a.type || 'לא צוין')}${a.feeds.map((f) => ` · <bdi>${esc(f.head)}</bdi> · <span data-i18n-skip>${esc(f.valve || t('מגוף לא רשום'))}</span>`).join('')}`;
  function problem() {
    if (T.kind === 'line') return T.set.name ? '' : 'בוחרים לאיזה קו שייך הצינור.';
    if (T.kind === 'point' && /^Irrigation/.test(T.set.type) && !/^[A-Z]{2}\d{2}$/.test(c.codeOf(T.set.code))) return T.set.code ? 'קוד של ראש הוא שתי אותיות באנגלית ומספר, למשל IE14.' : 'כותבים את הקוד של ראש המערכת.';
    return '';
  }
  // ההערות והכפתורים שמתחת לטופס, מתעדכנים בזמן הקלדה
  function foot() {
    const no = problem(), h = T.kind === 'point' && c.heads.get(c.codeOf(T.set.code)), notes = [];
    if (no) notes.push(t(no));
    if (T.kind === 'point') { if (h?.spots.length && /^Irrigation/.test(T.set.type)) notes.push(`<bdi>${esc(h.code)}</bdi>: ${t('הראש הזה כבר מופיע במפה. שמירה תוסיף לו נקודה נוספת.')}`); if (T.far > 3 && T.set.type !== 'Garden tap') notes.push(t('הנקודה רחוקה יותר מ-3 מטר מכל צינור ממופה, ולכן היא לא תיכלל בחישוב התקלות.')); }
    if (T.kind === 'line' && T.loose) notes.push(t('הקו לא נוגע באף צינור קיים, ולכן הוא לא יחובר לרשת בחישוב התקלות.'));
    return `${notes.map((x) => `<p class="ir-tag">${x}</p>`).join('')}${buttons('שמירה ב-ArcGIS Online', !no)}`;
  }
  function html() {
    if (T.step === 'draw') return `${E.note}<div class="ir-start"><b>${t(TOOLS.find((x) => x[0] === T.kind)[1])}</b><p>${t(HINT[T.kind])}</p><p class="gd-note">${t('הנקודות נצמדות לגבולות ולצינורות קרובים. מקש Alt מבטל את ההצמדה.')}</p></div>`;
    if (T.kind === 'merge') {
      const l = [...k.picked()].sort((a, b) => b.m2 - a.m2), same = new Set(l.map((a) => JSON.stringify([a.type, a.feeds]))).size < 2;
      return box('איחוד שטחים', `<p>${t('לוחצים במפה על השטחים שרוצים לאחד. לחיצה נוספת מסירה שטח.')}</p>${T.bad ? `<p class="ie-bad">${t(T.bad)}</p>` : ''}<ul class="ie-parts">${l.map((a) => `<li><span>${details(a)}</span><b>${c.size(a.m2)}</b></li>`).join('')}</ul>
        ${T.shapes ? `<p>${t('השטח המאוחד')}: <b>${c.size(m2(T.shapes[0]))}</b></p>${same ? '' : `<p class="ir-tag">${t('הפרטים של השטחים שונים זה מזה. יישמרו הפרטים של השטח הגדול')}: ${details(l[0])}</p>`}` : ''}${buttons('שמירת האיחוד', T.shapes)}`);
    }
    if (T.kind === 'split') return box('פיצול שטח', `<p>${details(T.area)}</p><ul class="ie-parts">${T.shapes.map((g, i) => `<li><i style="background:${c.palette[i % c.palette.length]}"></i><span>${t('חלק')} <bdi>${i + 1}</bdi></span><b>${c.size(m2(g))}</b></li>`).join('')}</ul><p class="gd-note">${t('כל החלקים מקבלים את אותם פרטים. אחרי השמירה אפשר לשנות לכל חלק את הסוג, הראש והמגוף.')}</p>${buttons('שמירת הפיצול', true)}`);
    if (T.kind === 'point') {
      const head = /^Irrigation/.test(T.set.type), lost = [...c.heads.values()].filter((h) => !h.spots.length).map((h) => h.code), known = W.water.codes('WaterElementType').map((v) => v.code);
      return box('ראש מערכת או מתקן', `<div class="ie-form">${choose('type', 'מה מוסיפים', Object.entries(POINTS).filter(([v]) => !known.length || known.includes(v)))}${head ? write('code', 'קוד הראש', 'IE14') : ''}${write('name', 'שם או תיאור')}</div>${head && lost.length ? `<div class="ie-hints"><b>${t('ראשים שרשומים בשטחים, ועדיין אין להם מקום במפה')}</b><p>${lost.map((h) => `<button type="button" data-ib="code" data-id="${esc(h)}"><bdi>${esc(h)}</bdi></button>`).join('')}</p></div>` : ''}<div class="ie-foot">${foot()}</div>`);
    }
    const vals = (n) => W.lines.codes(n).map((v) => [v.code, v.name]);
    return box('קו מים', `<p>${t('אורך')}: <b>${metres(len(T.pts))}</b></p><div class="ie-form">${choose('name', 'לאיזה קו הוא שייך', Object.entries(PIPES), 'בחירה…')}${choose('size', 'קוטר', vals('Diameter'), 'לא ידוע')}${choose('type', 'חומר', vals('Type'), 'לא ידוע')}</div><div class="ie-foot">${foot()}</div>`);
  }
  function press(what, b) {
    if (E.busy) return;
    if (what === 'tool') start(b.dataset.id); else if (what === 'stop') stop(); else if (what === 'finish') finish(); else if (what === 'save') save();
    else if (what === 'back') { T.pts.pop(); T.bad = ''; sketch(); tell(); } else if (what === 'again') { const kind = T.kind; E.ids.clear(); start(kind); } else if (what === 'code') { T.set.code = b.dataset.id; c.redraw(); }
  }
  c.body.addEventListener('click', (e) => { const b = e.target.closest('[data-ib]'); if (b) press(b.dataset.ib, b); });
  c.body.addEventListener('input', (e) => { const n = e.target.dataset.ibf; if (!n || !T) return; T.set[n] = e.target.value; if (n === 'type' && T.kind === 'point') c.redraw(); else c.body.querySelector('.ie-foot').innerHTML = foot(); });
  return {
    check, tools, both, html, undo, save,
    shown: () => T && !E.draft, // הלוח מציג את הכלי ולא את הטופס הרגיל
    drawing: () => !!T && T.kind !== 'merge', // לחיצה במפה שייכת לציור
    picked() { if (T?.kind === 'merge') join(); }, stop: () => { if (T) stop(true); },
    lost: () => (T?.lost > 0.3 ? `<p class="gd-note">${t('החלק שחפף לשטחים קיימים הורד')}: ${c.size(T.lost)}.</p>` : ''),
  };
}
