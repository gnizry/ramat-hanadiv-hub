// רשומות קשורות (related records / טבלאות מקושרות) של שכבות ArcGIS: כמו ב-Map Viewer
// - בחלונית הישות: לכל קשר שם הטבלה ומספר הרשומות (קישור שפותח אותן)
// - בטבלת השכבה: עמודה לכל קשר עם מספר הרשומות הקשורות (קישור)
import { exportButtons } from './table-export.js';
import { openTab } from './mapgl-table.js';
import { addOverview } from './related-overview.js';
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const HIDDEN = /^(objectid|fid|globalid|shape|shape__|created_|last_edited|creationdate|editdate|creator|editor)/i;
// שמות שהמשתמש נתן לטבלאות מקושרות (נשמרים בדפדפן)
const NAMES = 'rh.tblnames';
const nameKey = (L, rel) => `${L.url}/${rel.tableId}`;
// שמות בעברית לטבלאות שבשירות נקראות באנגלית (שם שהמשתמש נתן גובר)
const HEB_NAMES = {
  HerbationMonitoringPlots: 'חלקות ניטור', HerbationMonitoringTransects: 'חתכי ניטור', HerbationMonitoringQuadrants: 'ריבועי דגימה',
  HerbationMonitoringQuadrantVegSpecies: 'מיני צומח בריבוע', RHOaksMonitoring: 'אלונים בניטור', Sampling: 'דגימות',
  BeeMonitoringCypersses2019Points: 'נקודות ניטור דבורים', BeesLandingsVegSpecies: 'ביקורי דבורים לפי מין צמח',
  RHPhenologicalMonitoring: 'נקודות ניטור פנולוגי', PhenologyMonitoring: 'מועדי ניטור', MonitoringSpecies: 'מינים שנצפו', Species: 'מינים',
};
const readNames = () => { try { return JSON.parse(localStorage.getItem(NAMES) || '{}'); } catch { return {}; } };
export const relName = (L, rel) => readNames()[nameKey(L, rel)] || HEB_NAMES[rel.name] || rel.name;
const setRelName = (L, rel, v) => {
  try { const o = readNames(); if (v.trim()) o[nameKey(L, rel)] = v.trim(); else delete o[nameKey(L, rel)]; localStorage.setItem(NAMES, JSON.stringify(o)); } catch { /* אחסון חסום */ }
  document.querySelectorAll('[data-nk]').forEach((el) => { if (el.dataset.nk === nameKey(L, rel)) el.textContent = relName(L, rel); });
};

// מוסיף לרשימת השכבות פריט לכל טבלה מקושרת של השכבה
export async function addTableItems(ctx, sidebar, layerKey, L, cfg) {
  if (!(L.meta.relationships || []).length) return;
  const rels = await getRelations(ctx, L).catch(() => []);
  rels.forEach((r) => sidebar.addTableItem(layerKey, {
    key: `${layerKey}::t${r.id}`, title: relName(L, r),
    onOpen: () => showRelatedTable(ctx, L, r, null, cfg.title),
    onRename: (v) => setRelName(L, r, v),
  }));
}

// הקשרים של השכבה (רק בכיוון origin) עם מטא-דאטה של הטבלה המקושרת; נשמר במטמון על אובייקט השכבה
export function getRelations(ctx, L) {
  if (L.relations) return L.relations;
  const rels = (L.meta.relationships || []).filter((r) => !r.role || r.role === 'esriRelRoleOrigin');
  L.relations = Promise.all(rels.map(async (r) => {
    const meta = await ctx.j(`${L.url}/${r.relatedTableId}?f=json`).catch(() => null);
    return meta ? { id: r.id, tableId: r.relatedTableId, name: meta.name || r.name || `טבלה ${r.relatedTableId}`, meta } : null;
  })).then((a) => a.filter(Boolean));
  return L.relations;
}

// טבלה מקושרת כ"מקור" בעצמה: אותו מבנה כמו שכבה, כדי שאפשר יהיה לעקוב אחרי קשרים נוספים שלה (טבלה בתוך טבלה)
const tableSource = (L, rel) => ({ url: L.url, lid: rel.tableId, meta: rel.meta });
const oidOf = (L, props) => props[L.meta.objectIdField || 'OBJECTID'] ?? props.OBJECTID ?? props.FID;

// מספר רשומות קשורות לכל אחת מהישויות (בקבוצות, כדי לא לחרוג מאורך כתובת)
export async function countRelated(ctx, L, rel, oids) {
  const out = new Map();
  for (let i = 0; i < oids.length; i += 150) {
    const ids = oids.slice(i, i + 150).join(',');
    const base = `${L.url}/${L.lid}/queryRelatedRecords?objectIds=${ids}&relationshipId=${rel.id}&f=json`;
    let r;
    try { r = await ctx.j(base + '&returnCountOnly=true'); } catch { r = await ctx.j(base + '&outFields=*&returnGeometry=false'); }
    (r.relatedRecordGroups || []).forEach((g) => out.set(g.objectId, g.count ?? g.relatedRecords?.length ?? 0));
  }
  return out;
}

async function fetchRecords(ctx, L, rel, oid) {
  if (oid == null) { // כל רשומות הטבלה
    const out = [];
    for (let off = 0; off < 100000; off += 1000) {
      const r = await ctx.j(`${L.url}/${rel.tableId}/query?where=1%3D1&outFields=*&returnGeometry=false&resultOffset=${off}&resultRecordCount=1000&f=json`);
      out.push(...(r.features || []).map((f) => f.attributes));
      if (!r.exceededTransferLimit) break;
    }
    return out;
  }
  const r = await ctx.j(`${L.url}/${L.lid}/queryRelatedRecords?objectIds=${oid}&relationshipId=${rel.id}&outFields=*&returnGeometry=false&f=json`);
  return (r.relatedRecordGroups?.[0]?.relatedRecords || []).map((x) => x.attributes);
}

const fmt = (f, v) => {
  if (v == null || v === '') return '';
  const dom = f.domain?.codedValues?.find((c) => c.code === v); if (dom) return dom.name;
  if (f.type === 'esriFieldTypeDate') { // תאריך קצר; שעה רק כשיש, ובלי שניות
    const d = new Date(v), day = d.toLocaleDateString('he-IL');
    return d.getHours() || d.getMinutes() ? `${day} ${d.toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' })}` : day;
  }
  return typeof v === 'number' && !Number.isInteger(v) ? v.toLocaleString('he-IL', { maximumFractionDigits: 2 }) : String(v);
};

// טבלת הרשומות הקשורות של ישות אחת (או כל רשומות הטבלה כש-oid ריק). מוצגת מעל הקודמות: טבלה בתוך טבלה נפתחת מעל הטבלה שממנה הגיעו
export async function showRelatedTable(ctx, L, rel, oid, label) {
  const T = tableSource(L, rel);
  const gv = getView(L, rel).grid;
  const fields = visFields(rel).filter((f) => gv.includes(f.name));
  const dock = document.createElement('div'); dock.className = 'tbl-panel';
  dock.innerHTML = `<div class="tbl-head"><span class="tbl-count">${esc(label || '')} · טוען…</span><span class="tbl-exp"></span></div><div class="tbl-scroll"><table><thead></thead><tbody></tbody></table></div>`;
  openTab(`rel:${nameKey(L, rel)}:${oid ?? 'all'}`, `${relName(L, rel)}${oid != null && label ? ` · ${label}` : ''}`, dock);
  const cnt = dock.querySelector('.tbl-count');
  try {
    const fetched = await fetchRecords(ctx, L, rel, oid);
    const recs = sortedIndexes(fetched, newestFirst(visFields(rel))).map((i) => fetched[i]);
    const rels = await getRelations(ctx, T).catch(() => []); // קשרים של הטבלה עצמה
    const oids = recs.map((x) => x[T.meta.objectIdField || 'OBJECTID']).filter((x) => x != null);
    const counts = rels.map(() => new Map());
    const paint = () => {
      dock.querySelector('thead').innerHTML = '<tr>' + fields.map((f) => `<th>${esc(f.alias || f.name)}</th>`).join('') + rels.map((r) => `<th><span data-nk="${esc(nameKey(T, r))}">${esc(relName(T, r))}</span> (רשומות)</th>`).join('') + '</tr>';
      const tb = dock.querySelector('tbody'); tb.innerHTML = '';
      recs.forEach((x) => {
        const tr = document.createElement('tr');
        tr.innerHTML = fields.map((f) => `<td>${esc(fmt(f, x[f.name]))}</td>`).join('') + rels.map((r, k) => { const n = counts[k].get(x[T.meta.objectIdField || 'OBJECTID']); return `<td><a href="#" class="rel-n" data-k="${k}">${n ?? '…'}</a></td>`; }).join('');
        tr.querySelectorAll('.rel-n').forEach((a) => a.addEventListener('click', (e) => {
          e.preventDefault(); if (Number(a.textContent) > 0) showRelatedTable(ctx, T, rels[+a.dataset.k], x[T.meta.objectIdField || 'OBJECTID'], `${label || ''} › ${relName(L, rel)}`);
        }));
        tb.appendChild(tr);
      });
    };
    cnt.textContent = `${label || ''} · ${recs.length} רשומות`;
    paint();
    exportButtons(dock.querySelector('.tbl-exp'), () => ({
      name: `${relName(L, rel)}${label ? ` ${label}` : ''}`,
      header: fields.map((f) => f.alias || f.name),
      rows: recs.map((x) => fields.map((f) => (typeof x[f.name] === 'number' && f.type !== 'esriFieldTypeDate' && !f.domain ? x[f.name] : String(fmt(f, x[f.name]) ?? '')))),
    }));
    rels.forEach(async (r, k) => { counts[k] = await countRelated(ctx, T, r, oids).catch(() => null); if (!counts[k]) { counts[k] = new Map(oids.map((o) => [o, '?'])); } oids.forEach((o) => { if (!counts[k].has(o)) counts[k].set(o, 0); }); if (dock.isConnected) paint(); });
  } catch (e) { cnt.textContent = 'שגיאה בטעינת רשומות קשורות'; }
}

// בלי מיון שנבחר: טבלה עם שדה תאריך מוצגת מהחדש לישן
const newestFirst = (fields) => { const d = fields.find((f) => f.type === 'esriFieldTypeDate'); return d ? { f: d.name, dir: -1 } : null; };
// הגדרות תצוגה של טבלה מקושרת (נשמרות בדפדפן): מצב (אקורדיון/גריד), שדות כותרת, שדות פרטים ושדות הגריד
const VIEWS = 'rh.relview';
const visFields = (rel) => (rel.meta.fields || []).filter((f) => !HIDDEN.test(f.name) && !/Geometry|GUID|GlobalID/.test(f.type));
function getView(L, rel) {
  let o = {}; try { o = JSON.parse(localStorage.getItem(VIEWS) || '{}')[nameKey(L, rel)] || {}; } catch { /* אחסון חסום */ }
  const fs = visFields(rel).map((f) => f.name);
  // כותרת ברירת מחדל: שדה שם/מין, ואם אין - התאריך, ואם אין - שדה הטקסט הראשון
  const vf = visFields(rel);
  const first = (vf.find((f) => f.type === 'esriFieldTypeString' && /species|taxon|מין|שם צמח/i.test(`${f.name} ${f.alias}`))
    || vf.find((f) => f.type === 'esriFieldTypeDate') || vf.find((f) => f.type === 'esriFieldTypeString'))?.name || fs[0];
  // סדר השדות שנבחר; שדות חדשים בשירות נוספים בסוף
  const order = [...(o.order || []).filter((n) => fs.includes(n)), ...fs.filter((n) => !(o.order || []).includes(n))];
  const inOrder = (list) => order.filter((n) => list.includes(n));
  return { mode: o.mode || 'acc', order, title: inOrder(o.title || [first]), details: inOrder(o.details || fs.filter((n) => n !== first)), grid: inOrder(o.grid || fs), sort: fs.includes(o.sort?.f) ? o.sort : newestFirst(vf) };
}
// מספר הרשומות לפי הסדר שנבחר (המספרים המקוריים נשמרים כדי שענפים פתוחים יישארו במקומם)
function sortedIndexes(recs, sort) {
  const ix = [...recs.keys()];
  if (!sort) return ix;
  const cmp = (a, b) => (typeof a === 'number' && typeof b === 'number' ? a - b : String(a).localeCompare(String(b), 'he', { numeric: true }));
  return ix.sort((i, j) => {
    const a = recs[i][sort.f], b = recs[j][sort.f], na = a == null || a === '', nb = b == null || b === '';
    return na || nb ? na - nb : cmp(a, b) * sort.dir; // ריקים תמיד בסוף
  });
}
function saveView(L, rel, v) { try { const all = JSON.parse(localStorage.getItem(VIEWS) || '{}'); all[nameKey(L, rel)] = v; localStorage.setItem(VIEWS, JSON.stringify(all)); } catch { /* אחסון חסום */ } }

// חץ "קדימה" (שמאלה בעברית) כ-SVG: תווים כמו ‹ מתהפכים אוטומטית בטקסט מימין לשמאל ומצביעים לכיוון ההפוך
const FORWARD = '<svg class="rh-fwd" viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3 5 8l5 5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
// עץ הרמות בפופאפ: כל טבלת בן נפתחת במקומה, מוזחת פנימה מתחת לרשומה שלה, כך שרואים תמיד את כל הרמות שנפתחו.
// "צומת" = טבלה אחת פתוחה: { L, r (הקשר), recs, det (רשומות עם פרטים פתוחים), kids (ענפים פתוחים), counts }
const newNode = (L, r, recs) => ({ L, r, recs, det: new Set(), kids: new Map(), counts: null });
const oidField = (T) => T.meta.objectIdField || 'OBJECTID';

// בוחר מספרי הרשומות בכל טבלת בן, פעם אחת לכל צומת
function loadCounts(ctx, node) {
  node.counts ||= (async () => {
    const T = tableSource(node.L, node.r);
    const rels = await getRelations(ctx, T).catch(() => []);
    const oids = node.recs.map((x) => x[oidField(T)] ?? x.OBJECTID);
    const maps = await Promise.all(rels.map((c) => countRelated(ctx, T, c, oids.filter((o) => o != null)).catch(() => null)));
    return { T, rels, oids, maps };
  })();
  return node.counts;
}

// מצב התצוגה (רשומות/גריד) אחד לכל העץ, נבחר רק ברמה העליונה ונשמר בדפדפן
const MODE = 'rh.relmode';
const getMode = () => { try { return localStorage.getItem(MODE) === 'grid' ? 'grid' : 'acc'; } catch { return 'acc'; } };
const setMode = (m) => { try { localStorage.setItem(MODE, m); } catch { /* אחסון חסום */ } };

// מצייר צומת (סרגל תצוגה, בוחר שדות, רשומות/גריד) לתוך box. ענפים שכבר נפתחו נשמרים
function renderNode(ctx, box, node, popup, depth = 0) {
  const { L, r, recs } = node;
  const redraw = () => renderNode(ctx, box, node, popup, depth);
  const v = { ...getView(L, r), mode: getMode() }, fs = visFields(r);
  const hasKids = (r.meta.relationships || []).some((x) => !x.role || x.role === 'esriRelRoleOrigin');
  const lab = (n) => { const f = fs.find((x) => x.name === n); return f?.alias || n; };
  const val = (x, n) => { const f = fs.find((y) => y.name === n); return f ? fmt(f, x[n]) : ''; };
  const headOf = (x, i) => v.title.map((n) => val(x, n)).filter(Boolean).join(' · ') || `רשומה ${i + 1}`;
  const wrap = box.querySelector(':scope > .rh-recs') || box.appendChild(Object.assign(document.createElement('div'), { className: 'rh-recs' }));
  // רמה עליונה: בחירת מצב לכל העץ. ברמות שמתחת: רק ⚙ קטן להגדרות אותה טבלה
  const bar = depth === 0
    ? `<div class="rh-vbar"><span class="rh-seg"><button type="button" data-m="acc" class="${v.mode === 'acc' ? 'on' : ''}">רשומות</button><button type="button" data-m="grid" class="${v.mode === 'grid' ? 'on' : ''}">טבלה</button></span>${hasKids ? '<button type="button" data-fold title="סגירת כל הרמות הפתוחות">⊟ כווץ הכול</button>' : ''}<button type="button" data-cfg title="הגדרות הטבלה">⚙ הגדרות</button></div>`
    : `<div class="rh-vbar rh-vbar--sub"><button type="button" data-cfg title="הגדרות הטבלה" aria-label="הגדרות הטבלה">⚙</button></div>`;
  const find = recs.length > 8 ? `<input type="search" class="rh-find" placeholder="חיפוש ברשומות…" aria-label="חיפוש ברשומות" value="${esc(node.q || '')}">` : '';
  const ix = sortedIndexes(recs, v.sort);
  let body;
  if (v.mode === 'grid') {
    const cols = v.grid;
    const arrow = (n) => (v.sort?.f === n ? (v.sort.dir > 0 ? ' ▲' : ' ▼') : '');
    body = `<div class="rh-gridw"><table class="rh-grid"><thead><tr>${hasKids ? '<th></th>' : ''}${cols.map((n) => `<th><button type="button" data-sort="${esc(n)}" title="מיון לפי העמודה">${esc(lab(n))}${arrow(n)}</button></th>`).join('')}</tr></thead><tbody>${ix.map((i) => `<tr data-i="${i}">${hasKids ? `<td><div class="rh-kids" data-i="${i}"></div></td>` : ''}${cols.map((n) => `<td>${esc(val(recs[i], n))}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  } else {
    body = ix.map((i) => {
      const x = recs[i];
      const det = v.details.map((n) => (val(x, n) === '' ? '' : `<dt>${esc(lab(n))}</dt><dd>${esc(val(x, n))}</dd>`)).join('');
      // השדה הראשון בכותרת מודגש, והשאר בשורה שנייה
      const [head, ...sub] = v.title.map((n) => val(x, n)).filter(Boolean);
      return `<div class="rh-card" data-i="${i}"><details class="rh-acc" ${node.det.has(i) ? 'open' : ''}><summary><span class="rh-ttl"><b>${esc(head || `רשומה ${i + 1}`)}</b>${sub.length ? `<small>${esc(sub.join(' · '))}</small>` : ''}</span></summary>${det ? `<dl class="rh-rec">${det}</dl>` : '<p class="rh-none">אין פרטים נוספים</p>'}</details>${hasKids ? `<div class="rh-kids" data-i="${i}"></div>` : ''}</div>`;
    }).join('');
  }
  // הגדרות: שם הטבלה, מיון, ולכל שדה מיקום (כותרת/פרטים/מוסתר) או הצגה בטבלה, וסדר
  const names = v.order, grid = v.mode === 'grid';
  const where = (n) => (v.title.includes(n) ? 't' : v.details.includes(n) ? 'd' : 'h');
  const choice = (n) => (grid
    ? `<input type="checkbox" data-g="${esc(n)}" ${v.grid.includes(n) ? 'checked' : ''} aria-label="${esc(lab(n))}">`
    : `<span class="rh-seg" data-a="${esc(n)}">${[['t', 'כותרת'], ['d', 'פרטים'], ['h', 'מוסתר']].map(([k, t]) => `<button type="button" data-v="${k}" class="${where(n) === k ? 'on' : ''}">${t}</button>`).join('')}</span>`);
  const picker = `<div class="rh-pick" hidden>
    <label class="rh-prow"><span>שם הטבלה</span><input type="text" data-name value="${esc(relName(L, r))}" placeholder="${esc(r.name)}"></label>
    <div class="rh-prow"><span>מיון לפי</span><select data-sortf><option value="">ללא</option>${names.map((n) => `<option value="${esc(n)}" ${v.sort?.f === n ? 'selected' : ''}>${esc(lab(n))}</option>`).join('')}</select><button type="button" data-dir title="כיוון המיון" ${v.sort ? '' : 'disabled'}>${v.sort?.dir === -1 ? 'יורד ▼' : 'עולה ▲'}</button></div>
    <div class="rh-flds">${names.map((n, k) => `<div class="rh-fld" data-f="${esc(n)}"><span class="rh-ord"><button type="button" data-mv="-1" aria-label="למעלה" ${k ? '' : 'disabled'}>▲</button><button type="button" data-mv="1" aria-label="למטה" ${k < names.length - 1 ? '' : 'disabled'}>▼</button></span><span class="rh-fname">${esc(lab(n))}</span>${choice(n)}</div>`).join('')}</div>
    <div class="rh-pfoot"><button type="button" data-reset>איפוס</button><button type="button" data-done class="on">סיום</button></div>
  </div>`;
  const keepOpen = wrap.querySelector(':scope > .rh-pick:not([hidden])');
  const content = wrap.closest('.maplibregl-popup-content'), top = content?.scrollTop;
  wrap.innerHTML = `${bar}${picker}${find}${body}`;
  const $ = (q) => wrap.querySelector(`:scope > ${q}`);
  if (keepOpen) $('.rh-pick').hidden = false;
  if (content) { content.scrollTop = top; requestAnimationFrame(() => fitGrids(content)); }
  // רק האלמנטים של הצומת הזה (לא של ענפים מקוננים)
  const own = v.mode === 'grid' ? ':scope > .rh-gridw > .rh-grid > tbody > tr' : ':scope > .rh-card';
  wrap.querySelectorAll(own).forEach((row) => {
    const d = row.querySelector(':scope > details');
    d?.addEventListener('toggle', () => { node.det[d.open ? 'add' : 'delete'](+row.dataset.i); });
  });
  if (hasKids) addKids(ctx, wrap, node, popup, depth, own, headOf);
  $('.rh-vbar').querySelectorAll('[data-m]').forEach((b) => b.addEventListener('click', () => {
    setMode(b.dataset.m);
    // כל הטבלאות הפתוחות בפופאפ עוברות יחד לאותו מצב
    (popup.rhRoots || [{ box, node }]).forEach((t) => renderNode(ctx, t.box, t.node, popup, 0));
    if (b.dataset.m === 'grid') requestAnimationFrame(() => { const el = popup.getElement()?.querySelector('.rh-recs'); if (el) { widenPopup(ctx, el); fitPopup(ctx, popup); } });
    // במעבר לגריד גוללים את הפופאפ כך שכל הגריד (כולל פס הגלילה האופקי) ייראה
    if (b.dataset.m === 'grid' && content && depth === 0) requestAnimationFrame(() => { fitGrids(content); const g = $('.rh-gridw'); const d = g.getBoundingClientRect().bottom - content.getBoundingClientRect().bottom + 8; if (d > 0) content.scrollTop += d; });
  }));
  $('.rh-vbar').querySelector('[data-fold]')?.addEventListener('click', () => { node.kids.clear(); redraw(); });
  const pick = $('.rh-pick');
  const save = (patch) => { saveView(L, r, { ...v, ...patch }); redraw(); };
  const toggle = () => { pick.hidden = !pick.hidden; fitPopup(ctx, popup); };
  $('.rh-vbar').querySelector('[data-cfg]').addEventListener('click', toggle);
  pick.querySelector('[data-done]').addEventListener('click', toggle);
  pick.querySelector('[data-reset]').addEventListener('click', () => { setRelName(L, r, ''); saveView(L, r, {}); redraw(); });
  pick.querySelector('[data-name]').addEventListener('change', (e) => setRelName(L, r, e.target.value));
  pick.querySelector('[data-sortf]').addEventListener('change', (e) => save({ sort: e.target.value ? { f: e.target.value, dir: v.sort?.dir || 1 } : null }));
  pick.querySelector('[data-dir]').addEventListener('click', () => save({ sort: { ...v.sort, dir: -v.sort.dir } }));
  pick.querySelectorAll('[data-mv]').forEach((b) => b.addEventListener('click', () => {
    const order = [...v.order], k = order.indexOf(b.closest('.rh-fld').dataset.f), j = k + +b.dataset.mv;
    [order[k], order[j]] = [order[j], order[k]];
    save({ order });
  }));
  pick.querySelectorAll('[data-g]').forEach((c) => c.addEventListener('change', () => save({ grid: [...pick.querySelectorAll('[data-g]:checked')].map((x) => x.dataset.g) })));
  pick.querySelectorAll('[data-a] button').forEach((b) => b.addEventListener('click', () => {
    const name = b.parentElement.dataset.a, at = (list, k) => (b.dataset.v === k ? [...list.filter((n) => n !== name), name] : list.filter((n) => n !== name));
    save({ title: at(v.title, 't'), details: at(v.details, 'd') });
  }));
  wrap.querySelectorAll(':scope > .rh-gridw > .rh-grid > thead [data-sort]').forEach((b) => b.addEventListener('click', () => save({ sort: { f: b.dataset.sort, dir: v.sort?.f === b.dataset.sort ? -v.sort.dir : 1 } })));
  // חיפוש: מסתיר רשומות שלא מכילות את הטקסט (באחד השדות המוצגים)
  const shown = v.mode === 'grid' ? v.grid : [...v.title, ...v.details];
  const filter = () => {
    const q = (node.q || '').trim().toLowerCase();
    wrap.querySelectorAll(own).forEach((row) => {
      if (row.dataset.i == null) return; // שורת ענף פתוח בטבלה: מוסתרת יחד עם השורה שמעליה
      const x = recs[+row.dataset.i], hide = !!q && !shown.some((n) => val(x, n).toLowerCase().includes(q));
      row.hidden = hide;
      for (let k = row.nextElementSibling; k?.classList.contains('rh-kidrow'); k = k.nextElementSibling) k.hidden = hide;
    });
  };
  $('.rh-find')?.addEventListener('input', (e) => { node.q = e.target.value; filter(); });
  if (node.q) filter();
}

// כפתורי פתיחה/סגירה של טבלאות הבן ליד כל רשומה, והענפים שכבר פתוחים
async function addKids(ctx, wrap, node, popup, depth, own, headOf) {
  const { T, rels, oids, maps } = await loadCounts(ctx, node);
  if (!wrap.isConnected) return;
  wrap.querySelectorAll(own).forEach((row) => {
    const i = +row.dataset.i, holder = row.querySelector(':scope > .rh-kids, :scope > td > .rh-kids');
    if (!holder) return;
    holder.innerHTML = '';
    rels.forEach((c, k) => {
      const n = maps[k] ? (maps[k].get(oids[i]) ?? 0) : null, key = `${i}:${c.id}`;
      const b = document.createElement('button'); b.type = 'button'; b.className = 'rh-kid'; b.dataset.key = key;
      b.innerHTML = `<bdi data-nk="${esc(nameKey(T, c))}">${esc(relName(T, c))}</bdi><i>${n == null ? '?' : n}</i>${FORWARD}`;
      b.disabled = n === 0;
      b.setAttribute('aria-expanded', String(node.kids.has(key)));
      b.addEventListener('click', async () => {
        if (node.kids.has(key)) node.kids.delete(key);
        else {
          b.disabled = true;
          try { node.kids.set(key, newNode(T, c, await fetchRecords(ctx, T, c, oids[i]))); } catch { b.querySelector('i').textContent = 'שגיאה'; return; } finally { b.disabled = false; }
          widenPopup(ctx, wrap);
        }
        b.setAttribute('aria-expanded', String(node.kids.has(key)));
        drawBranch(ctx, row, node, key, popup, depth, headOf(node.recs[i], i));
        fitPopup(ctx, popup);
      });
      holder.appendChild(b);
      if (node.kids.has(key)) drawBranch(ctx, row, node, key, popup, depth, headOf(node.recs[i], i));
    });
  });
}

// ענף פתוח: בתוך הכרטיס (תצוגת רשומות) או בשורה נוספת מתחת לשורה (גריד). סגור = מוסר
function drawBranch(ctx, row, node, key, popup, depth, title) {
  const host = row.tagName === 'TR' ? row.parentElement : row;
  const sel = `.rh-branch[data-key="${key}"]`;
  const old = [...host.querySelectorAll(row.tagName === 'TR' ? `:scope > tr > td > div${sel}` : `:scope > ${sel}`)][0];
  (old?.closest('tr.rh-kidrow') || old)?.remove();
  const child = node.kids.get(key);
  if (!child) return;
  const el = document.createElement('div'); el.className = 'rh-branch'; el.dataset.key = key; el.dataset.depth = String((depth % 4) + 1);
  el.innerHTML = `<div class="rh-bhead"><bdi data-nk="${esc(nameKey(child.L, child.r))}">${esc(relName(child.L, child.r))}</bdi> <i>(${child.recs.length})</i><span> של ${esc(title)}</span></div>`;
  if (row.tagName === 'TR') {
    const tr = document.createElement('tr'); tr.className = 'rh-kidrow';
    const td = document.createElement('td'); td.colSpan = row.children.length; td.appendChild(el); tr.appendChild(td);
    let after = row; while (after.nextElementSibling?.classList.contains('rh-kidrow')) after = after.nextElementSibling;
    after.after(tr);
    // הענף ברוחב הנראה של הגריד (לא ברוחב כל הטבלה) ונשאר במקומו בגלילה אופקית
    el.style.width = (row.closest('.rh-gridw').clientWidth - 2) + 'px';
  } else row.appendChild(el);
  renderNode(ctx, el, child, popup, depth + 1);
}

// עץ צריך מקום: בפתיחת ענף ראשון מרחיבים פופאפ צר (אם המשתמש לא קבע גודל בעצמו)
// הרוחב לפי התוכן: לפחות 460, ובטבלה עד 700, בלי לחרוג מהמפה
function widenPopup(ctx, el) {
  const c = el.closest('.maplibregl-popup-content');
  if (!c || (c.style.width && !c.dataset.auto)) return;
  const grid = c.querySelector('.rh-grid');
  const want = Math.min(Math.max(460, grid ? grid.scrollWidth + 40 : 0), 700, ctx.map.getContainer().clientWidth - 24);
  if (c.offsetWidth >= want) return;
  c.dataset.auto = '1';
  c.style.boxSizing = 'border-box'; c.style.maxWidth = 'none'; c.style.width = `${want}px`;
  requestAnimationFrame(() => fitGrids(c));
}

// אחרי שהתוכן גדל: MapLibre בוחר מחדש את כיוון הפופאפ, ואם הוא עדיין חורג מהמפה מזיזים אותה
function fitPopup(ctx, popup) {
  if (!popup.isOpen() || !popup.getLngLat) return;
  popup.setLngLat(popup.getLngLat());
  requestAnimationFrame(() => {
    const el = popup.getElement(); if (!el) return;
    const r = el.getBoundingClientRect(), m = ctx.map.getContainer().getBoundingClientRect();
    const dy = r.top < m.top + 8 ? r.top - m.top - 8 : r.bottom > m.bottom - 8 ? Math.min(r.bottom - m.bottom + 8, r.top - m.top - 8) : 0;
    const dx = r.left < m.left + 8 ? r.left - m.left - 8 : r.right > m.right - 8 ? Math.min(r.right - m.right + 8, r.left - m.left - 8) : 0;
    if (dx || dy) ctx.map.panBy([dx, dy], { duration: 250 });
  });
}

// גובה הגריד בפופאפ מוגבל לשטח הגלוי, כדי שפס הגלילה האופקי שבתחתיתו ייראה בלי לגלול לסוף
export function fitGrids(content) {
  const view = content.style.height ? content.clientHeight : Math.round(innerHeight * 0.7);
  content.querySelectorAll('.rh-relitem > .rh-recs > .rh-gridw').forEach((g) => {
    const top = g.getBoundingClientRect().top - content.getBoundingClientRect().top + content.scrollTop;
    const room = view - top - 16;
    g.style.maxHeight = Math.max(120, room >= 120 ? room : view - 70) + 'px';
  });
}

// בחלונית הישות: לכל קשר שם הטבלה, מספר הרשומות והרשומות עצמן
export async function addRelated(ctx, popup, L, props, title) {
  const oid = oidOf(L, props);
  if (oid == null || !(L.meta.relationships || []).length) return;
  const host = popup.getElement()?.querySelector('.rh-pop'); // הדף שהיה פתוח כשהתחילה הטעינה
  try {
    const rels = await getRelations(ctx, L);
    if (!rels.length || !popup.isOpen() || !host?.isConnected) return;
    const box = document.createElement('div'); box.className = 'rh-rel';
    box.innerHTML = '<h4>רשומות קשורות</h4>' + rels.map((r) => `<div class="rh-relitem" data-r="${r.id}"><a href="#" class="rh-relhead"><b data-nk="${esc(nameKey(L, r))}">${esc(relName(L, r))}</b>: <span>…</span></a></div>`).join('');
    host.appendChild(box);
    // סיכום כל הרמות, מעל הרשומות
    addOverview(ctx, box, L, rels, oid, { getRelations, relName }, () => { widenPopup(ctx, box); fitPopup(ctx, popup); });
    rels.forEach(async (r) => {
      const item = box.querySelector(`[data-r="${r.id}"]`), a = item.querySelector('a');
      let recs;
      try { recs = await fetchRecords(ctx, L, r, oid); } catch (e) { a.querySelector('span').textContent = `שגיאה (${String(e.message).replace(/https?:\/\/\S+/g, '').slice(0, 50)})`; return; }
      a.querySelector('span').textContent = `${recs.length} רשומות`;
      a.title = 'פתיחה בטבלה'; a.addEventListener('click', (e) => { e.preventDefault(); if (recs.length) showRelatedTable(ctx, L, r, oid, title); });
      if (recs.length && popup.isOpen()) { (popup.rhRoots ||= []).push({ box: item, node: newNode(L, r, recs) }); renderNode(ctx, item, popup.rhRoots.at(-1).node, popup); widenPopup(ctx, item); fitPopup(ctx, popup); }
    });
  } catch { /* אין הרשאה או אין קשרים */ }
}
