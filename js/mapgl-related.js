// רשומות קשורות (related records / טבלאות מקושרות) של שכבות ArcGIS: כמו ב-Map Viewer
// - בחלונית הישות: לכל קשר שם הטבלה ומספר הרשומות (קישור שפותח אותן)
// - בטבלת השכבה: עמודה לכל קשר עם מספר הרשומות הקשורות (קישור)
import { exportButtons } from './table-export.js';
import { openTab } from './mapgl-table.js';
import { HEB_NAMES } from './table-names.js';
import { addOverview, children } from './related-overview.js';
import { t, lang } from './i18n.js';
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const HIDDEN = /^(objectid|fid|globalid|shape|shape__|created_|last_edited|creationdate|editdate|creator|editor)/i;
// שמות שהמשתמש נתן לטבלאות מקושרות (נשמרים בדפדפן)
const NAMES = 'rh.tblnames';
const nameKey = (L, rel) => `${L.url}/${rel.tableId}`;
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
    const meta = await ctx.j(`${L.url}/${r.relatedTableId}?f=json`).catch(() => { L.relations = null; return null; }); // כישלון לא נשמר: בפתיחה הבאה מנסים שוב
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
// given: רשומות שכבר נטענו (טבלה של רמה עמוקה), ו-above: לאיזו רשומת אב כל אחת שייכת
export async function showRelatedTable(ctx, L, rel, oid, label, given = null, above = null) {
  const T = tableSource(L, rel);
  const gv = getView(L, rel).grid;
  const fields = visFields(rel).filter((f) => gv.includes(f.name));
  const dock = document.createElement('div'); dock.className = 'tbl-panel';
  dock.innerHTML = `<div class="tbl-head"><span class="tbl-count">${esc(label || '')} · טוען…</span><span class="tbl-exp"></span></div><div class="tbl-scroll"><table><thead></thead><tbody></tbody></table></div>`;
  openTab(`rel:${nameKey(L, rel)}:${oid ?? 'all'}`, `${relName(L, rel)}${oid != null && label ? ` · ${label}` : ''}`, dock);
  const cnt = dock.querySelector('.tbl-count');
  try {
    const fetched = given || await fetchRecords(ctx, L, rel, oid);
    const recs = sortedIndexes(fetched, newestFirst(visFields(rel))).map((i) => fetched[i]);
    const rels = await getRelations(ctx, T).catch(() => []); // קשרים של הטבלה עצמה
    const oids = recs.map((x) => x[T.meta.objectIdField || 'OBJECTID']).filter((x) => x != null);
    const counts = rels.map(() => new Map());
    const paint = () => {
      dock.querySelector('thead').innerHTML = '<tr>' + (above ? `<th>${esc(above.title)}</th>` : '') + fields.map((f) => `<th>${esc(f.alias || f.name)}</th>`).join('') + rels.map((r) => `<th><span data-nk="${esc(nameKey(T, r))}">${esc(relName(T, r))}</span> (רשומות)</th>`).join('') + '</tr>';
      const tb = dock.querySelector('tbody'); tb.innerHTML = '';
      recs.forEach((x) => {
        const tr = document.createElement('tr');
        tr.innerHTML = (above ? `<td>${esc(above.of(x)?.text || '')}</td>` : '') + fields.map((f) => `<td>${esc(fmt(f, x[f.name]))}</td>`).join('') + rels.map((r, k) => { const n = counts[k].get(x[T.meta.objectIdField || 'OBJECTID']); return `<td><a href="#" class="rel-n" data-k="${k}">${n ?? '…'}</a></td>`; }).join('');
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
      header: [...(above ? [above.title] : []), ...fields.map((f) => f.alias || f.name)],
      rows: recs.map((x) => [...(above ? [above.of(x)?.text || ''] : []), ...fields.map((f) => (typeof x[f.name] === 'number' && f.type !== 'esriFieldTypeDate' && !f.domain ? x[f.name] : String(fmt(f, x[f.name]) ?? '')))]),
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
  const first = (vf.find((f) => f.name === 'QuadrantID') // ריבוע דגימה: המספר שלו, ולא רשימת המינים
    || vf.find((f) => f.type === 'esriFieldTypeString' && /species|taxon|מין|שם צמח/i.test(`${f.name} ${f.alias}`))
    || vf.find((f) => f.type === 'esriFieldTypeDate') || vf.find((f) => f.type === 'esriFieldTypeString'))?.name || fs[0];
  // סדר השדות שנבחר; שדות חדשים בשירות נוספים בסוף
  const order = [...(o.order || []).filter((n) => fs.includes(n)), ...fs.filter((n) => !(o.order || []).includes(n))];
  const inOrder = (list) => order.filter((n) => list.includes(n));
  return { mode: o.mode || 'acc', own: !!o.details, order, title: inOrder(o.title || [first]), details: inOrder(o.details || fs.filter((n) => n !== first)), grid: inOrder(o.grid || fs), sort: fs.includes(o.sort?.f) ? o.sort : newestFirst(vf) };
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

// השם של רשומה כפי שהוא מופיע בכותרת שלה (תאריך, מספר ריבוע, שם מין)
const titleOf = (L, r, x) => { const fs = visFields(r); return getView(L, r).title.map((n) => { const f = fs.find((k) => k.name === n); return f?.type === 'esriFieldTypeDate' && x[n] != null ? new Date(x[n]).toLocaleDateString('he-IL') : f ? fmt(f, x[n]) : ''; }).filter(Boolean).join(' · '); };

// רמות עמוקות (נכד ומטה): כל הרשומות של הטבלה מכל רשומות האב יחד, עם כל השדות. tables מגיע מהסיכום (js/related-overview.js)
// לכל רשומה נשמרת השרשרת שמעליה, למשל "מועדי ניטור 12.3.2024"
function deepLevel(ctx, tables, x, roots) {
  if (x.deep) return x.deep;
  const parentPath = x.path.slice(0, x.path.lastIndexOf('/')), parent = tables.find((p) => p.path === parentPath), key = x.rel.meta.objectIdField || 'OBJECTID';
  x.deep = (async () => {
    // הרשומות המלאות של הרמה שמעל: הרמה הראשונה כבר נטענה, ורמה עמוקה יותר נטענת באותה דרך
    const up = parent.depth === 1 ? { recs: roots.find((n) => n.r.id === parent.rel.id).recs, of: () => null } : await deepLevel(ctx, tables, parent, roots);
    const pKey = parent.rel.meta.objectIdField || 'OBJECTID', byOid = new Map(up.recs.map((r) => [r[pKey] ?? r.OBJECTID, r]));
    const ids = [...new Set(x.rows.map((r) => r.up))], parts = [], got = [];
    for (let i = 0; i < ids.length; i += 60) parts.push(ids.slice(i, i + 60));
    for (let i = 0; i < parts.length; i += 4) got.push(...(await Promise.all(parts.slice(i, i + 4).map((b) => children(ctx, x.parentL, x.rel, b, '*')))).flat());
    const dates = new Map(x.rows.map((r) => [r.oid, r.date])), chain = new Map();
    got.forEach(({ parent: p, a }) => {
      const rec = byOid.get(p), text = rec ? titleOf(parent.parentL, parent.rel, rec) : '', over = rec && up.of(rec);
      const own = `${relName(parent.parentL, parent.rel)}: ${text}`;
      chain.set(a[key] ?? a.OBJECTID, { oid: p, text: over ? `${over.text} › ${text}` : text, path: over ? `${over.path} › ${own}` : own, date: dates.get(a[key] ?? a.OBJECTID) });
    });
    const recs = got.map((g) => g.a), of = (r) => chain.get(r[key] ?? r.OBJECTID);
    recs.sort((a, b) => (of(b)?.date ?? 0) - (of(a)?.date ?? 0)); // בלי מיון אחר: מהחדש לישן
    return { recs, of, title: relName(parent.parentL, parent.rel), parentPath };
  })();
  x.deep.catch(() => { x.deep = null; });
  return x.deep;
}

// מצב התצוגה (רשומות/גריד) אחד לכל העץ, נבחר רק ברמה העליונה ונשמר בדפדפן
const MODE = 'rh.relmode';
const getMode = () => { try { return localStorage.getItem(MODE) === 'grid' ? 'grid' : 'acc'; } catch { return 'acc'; } };
const setMode = (m) => { try { localStorage.setItem(MODE, m); } catch { /* אחסון חסום */ } };

// סמלים לסרגל הרשומות
const SVG = {
  acc: '<path d="M4 6h3M4 12h3M4 18h3M10 6h10M10 12h10M10 18h10"/>',
  grid: '<rect x="4" y="5" width="16" height="14" rx="1.5"/><path d="M4 10h16M4 14.5h16M10 10v9"/>',
  fold: '<path d="M7 4l5 5 5-5M7 20l5-5 5 5"/>',
  cfg: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2.2"/><circle cx="9" cy="17" r="2.2"/>',
  full: '<path d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7"/>',
};
const ico = (n) => `<svg viewBox="0 0 24 24" aria-hidden="true">${SVG[n]}</svg>`;
const btn = (attr, name, label, on) => `<button type="button" ${attr} class="rl-ib${on ? ' on' : ''}" title="${label}" aria-label="${label}"${on == null ? '' : ` aria-pressed="${on}"`}>${ico(name)}</button>`;
// תאריך כלוח קטן: יום, חודש ושנה
const dateBlock = (v) => { const d = new Date(v); return `<time class="rr-date"><b>${d.getDate()}</b><span>${d.toLocaleDateString({ he: 'he-IL', en: 'en-GB', ar: 'ar' }[lang], { month: 'short' })}</span><small>${d.getFullYear()}</small></time>`; };
const PAGE = { acc: 20, grid: 100 }; // כמה רשומות מציגים בכל פעם

// מצייר צומת (סרגל, הגדרות, רשומות/טבלה) לתוך box. ענפים שכבר נפתחו נשמרים
function renderNode(ctx, box, node, popup, depth = 0) {
  const { L, r, recs } = node;
  const redraw = () => renderNode(ctx, box, node, popup, depth);
  const v = { ...getView(L, r), mode: getMode() }, fs = visFields(r), field = (n) => fs.find((x) => x.name === n);
  const hasKids = (r.meta.relationships || []).some((x) => !x.role || x.role === 'esriRelRoleOrigin');
  const lab = (n) => field(n)?.alias || n;
  const val = (x, n) => { const f = field(n); return f ? String(fmt(f, x[n])) : ''; };
  const wrap = box.querySelector(':scope > .rh-recs') || box.appendChild(Object.assign(document.createElement('div'), { className: 'rh-recs' }));
  // המינים שבתוך כל רשומה (מהסיכום), לתצוגה מקדימה ולחיפוש
  const inside = (i) => (depth || node.above ? null : popup.rhSum?.get(`${r.id}:${recs[i][r.meta.objectIdField || 'OBJECTID'] ?? recs[i].OBJECTID}`));
  const dateField = fs.find((f) => f.type === 'esriFieldTypeDate')?.name;
  const above = (x) => node.above?.of(x); // ברמה עמוקה: הרשומה שמעל (למשל המועד שבו נרשמה התצפית)
  const yearAt = (x) => { const d = (dateField && x[dateField]) ?? above(x)?.date; return d != null ? new Date(d).getFullYear() : null; };
  const years = depth ? [] : [...new Set(recs.map(yearAt).filter(Boolean))].sort((a, b) => b - a);
  // רמה עליונה: חיפוש, שנה, מצב תצוגה, הגדרות וטבלה מלאה. ברמות שמתחת: רק הגדרות של אותה טבלה
  const find = recs.length > 8 ? `<input type="search" class="rh-find" placeholder="חיפוש…" aria-label="חיפוש ברשומות" value="${esc(node.q || '')}">` : '';
  const bar = depth === 0
    ? `<div class="rh-vbar">${find || '<span class="rl-gap"></span>'}${years.length > 1 ? `<select data-year aria-label="שנה"><option value="">כל השנים</option>${years.map((y) => `<option ${node.year === y ? 'selected' : ''}>${y}</option>`).join('')}</select>` : ''}<span class="rh-seg">${btn('data-m="acc"', 'acc', 'רשומות', v.mode === 'acc')}${btn('data-m="grid"', 'grid', 'טבלה', v.mode === 'grid')}</span>${hasKids ? btn('data-fold', 'fold', 'סגירת כל הרמות הפתוחות') : ''}${btn('data-cfg', 'cfg', 'הגדרות הטבלה')}${node.openFull ? btn('data-full', 'full', 'פתיחה בטבלה') : ''}</div>`
    : `<div class="rh-vbar rh-vbar--sub">${btn('data-cfg', 'cfg', 'הגדרות הטבלה')}${node.openFull ? btn('data-full', 'full', 'פתיחה בטבלה') : ''}</div>${find}`;
  // הגדרות: שם הטבלה, מיון, ולכל שדה מיקום (כותרת/פרטים/מוסתר) או הצגה בטבלה, וסדר
  const names = v.order, grid = v.mode === 'grid';
  const where = (n) => (v.title.includes(n) ? 't' : v.details.includes(n) ? 'd' : 'h');
  const choice = (n) => (grid
    ? `<input type="checkbox" data-g="${esc(n)}" ${v.grid.includes(n) ? 'checked' : ''} aria-label="${esc(lab(n))}">`
    : `<span class="rh-seg" data-a="${esc(n)}">${[['t', 'כותרת'], ['d', 'פרטים'], ['h', 'מוסתר']].map(([k, name]) => `<button type="button" data-v="${k}" class="${where(n) === k ? 'on' : ''}">${name}</button>`).join('')}</span>`);
  const picker = `<div class="rh-pick" hidden>
    <label class="rh-prow"><span>שם הטבלה</span><input type="text" data-name value="${esc(relName(L, r))}" placeholder="${esc(r.name)}"></label>
    <div class="rh-prow"><span>מיון לפי</span><select data-sortf><option value="">ללא</option>${names.map((n) => `<option value="${esc(n)}" ${v.sort?.f === n ? 'selected' : ''}>${esc(lab(n))}</option>`).join('')}</select><button type="button" data-dir title="כיוון המיון" ${v.sort ? '' : 'disabled'}>${v.sort?.dir === -1 ? 'יורד ▼' : 'עולה ▲'}</button></div>
    <div class="rh-flds">${names.map((n, k) => `<div class="rh-fld" data-f="${esc(n)}"><span class="rh-ord"><button type="button" data-mv="-1" aria-label="למעלה" ${k ? '' : 'disabled'}>▲</button><button type="button" data-mv="1" aria-label="למטה" ${k < names.length - 1 ? '' : 'disabled'}>▼</button></span><span class="rh-fname">${esc(lab(n))}</span>${choice(n)}</div>`).join('')}</div>
    <div class="rh-pfoot"><button type="button" data-reset>איפוס</button><button type="button" data-done class="on">סיום</button></div>
  </div>`;
  const keepOpen = wrap.querySelector(':scope > .rh-pick:not([hidden])');
  const content = wrap.closest('.maplibregl-popup-content'), top = content?.scrollTop;
  wrap.innerHTML = `${bar}${picker}<div class="rl-list"></div>`;
  const $ = (q) => wrap.querySelector(`:scope > ${q}`);
  const list = $('.rl-list');
  if (keepOpen) $('.rh-pick').hidden = false;

  // ערך שכבר מופיע ברשומת האב או בישות עצמה (תאריך, שם חלקה, מספר נקודה) הוא חזרה, אלא אם המשתמש בחר את השדות בעצמו
  const repeats = (x, n) => {
    const f = field(n), raw = x[n];
    if (!v.own && /^(x|y|קואורדינט.*)$/i.test(lab(n).trim())) return true; // קואורדינטות: המיקום ממילא על המפה
    if (v.own || raw == null || !node.up?.has(raw)) return false;
    return /Date|String/.test(f.type) || /id$|מזהה|מספר נקוד/i.test(`${f.alias} ${f.name}`);
  };
  // רשומה אחת. קצרה ובלי רמות מתחתיה: שורה אחת. אחרת: שורה שנפתחת לפרטים ולרשומות שבתוכה
  const card = (i) => {
    const x = recs[i], titles = v.title.filter((n) => val(x, n) !== '');
    const dated = field(titles[0])?.type === 'esriFieldTypeDate';
    const [head, ...sub] = titles.slice(dated ? 1 : 0).map((n) => (typeof x[n] === 'number' && !field(n).domain && !/Date/.test(field(n).type) ? `${lab(n)} ${val(x, n)}` : val(x, n)));
    const det = v.details.filter((n) => !repeats(x, n)).map((n) => [lab(n), val(x, n)]).filter((d) => d[1] !== '');
    const block = dated ? dateBlock(x[titles[0]]) : '', species = [...(inside(i) || [])];
    // רמז לתוכן של רשומה סגורה בלי רמות מתחתיה: שם לטיני וקטגוריות
    const hint = hasKids ? [] : v.details.filter((n) => !repeats(x, n) && val(x, n) && (/latin|לטיני/i.test(`${n} ${lab(n)}`) || field(n).domain) && !/שם (?!לטיני)/.test(lab(n))).slice(0, 3).map((n) => val(x, n));
    const name = head || (dated ? '' : `רשומה ${i + 1}`);
    // השורה שמעל הפרטים: לאיזו רשומת אב התצפית שייכת. לחיצה עוברת אליה
    const up = above(x), crumb = up ? `<button type="button" class="rr-up" data-up="${i}" data-i18n-skip>${FORWARD}<bdi>${esc(up.path)}</bdi></button>` : '';
    if (!hasKids && !node.above && det.length <= 6 && det.every((d) => d[1].length <= 40)) return `<div class="rh-card rr-flat" data-i="${i}">${block}<div class="rr-main">${name ? `<b data-i18n-skip>${esc(name)}</b>` : ''}${[...sub.map((s) => ['', s]), ...det].map(([k, s]) => `<span>${k ? `<em>${esc(k)}</em> ` : ''}<bdi data-i18n-skip>${esc(s)}</bdi></span>`).join('')}</div></div>`;
    return `<div class="rh-card" data-i="${i}"><details class="rh-acc" ${node.det.has(i) ? 'open' : ''}><summary>${block}<span class="rh-ttl">${name ? `<b data-i18n-skip>${esc(name)}</b>` : ''}<span class="rr-cnt${name ? '' : ' is-main'}"></span>${sub.map((s) => `<small data-i18n-skip>${esc(s)}</small>`).join('')}${species.length ? `<small class="rr-sp" data-i18n-skip>${esc(species.join(', '))}</small>` : ''}${hint.length ? `<small class="rr-sp" data-i18n-skip>${esc(hint.join(' · '))}</small>` : ''}${up ? `<small class="rr-of" data-i18n-skip>${esc(up.text)}</small>` : ''}</span></summary><div class="rr-in">${crumb}${det.length ? `<dl class="rh-rec">${det.map(([k, s]) => `<div${s.length > 40 ? ' class="is-wide"' : ''}><dt>${esc(k)}</dt><dd data-i18n-skip><bdi>${esc(s)}</bdi></dd></div>`).join('')}</dl>` : hasKids ? '' : '<p class="rh-none">אין פרטים נוספים</p>'}</div></details></div>`;
  };
  const gridHtml = (ix) => {
    const cols = v.grid, isNum = (n) => /Integer|Double|Single/.test(field(n)?.type) && !field(n).domain;
    const arrow = (n) => (v.sort?.f === n ? (v.sort.dir > 0 ? ' ▲' : ' ▼') : '');
    return `<div class="rh-gridw"><table class="rh-grid"><thead><tr>${hasKids ? '<th></th>' : ''}${node.above ? `<th data-i18n-skip>${esc(node.above.title)}</th>` : ''}${cols.map((n) => `<th><button type="button" data-sort="${esc(n)}" title="מיון לפי העמודה">${esc(lab(n))}${arrow(n)}</button></th>`).join('')}</tr></thead><tbody>${ix.map((i) => `<tr data-i="${i}">${hasKids ? `<td><div class="rh-kids" data-i="${i}"></div></td>` : ''}${node.above ? `<td data-i18n-skip>${esc(above(recs[i])?.text || '')}</td>` : ''}${cols.map((n) => `<td${isNum(n) ? ' class="is-num"' : ''}>${esc(val(recs[i], n))}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  };
  // הרשימה עצמה: סינון (חיפוש, שנה, בחירה בתרשים), ואז מנה ראשונה וכפתור להמשך
  const shown = v.mode === 'grid' ? v.grid : [...v.title, ...v.details];
  const paint = () => {
    const q = (node.q || '').trim().toLowerCase();
    const ix = sortedIndexes(recs, v.sort).filter((i) => (!node.year || yearAt(recs[i]) === node.year)
      && (!node.only || node.only.oids.has(recs[i][r.meta.objectIdField || 'OBJECTID'] ?? recs[i].OBJECTID))
      && (!q || above(recs[i])?.path.toLowerCase().includes(q) || shown.some((n) => val(recs[i], n).toLowerCase().includes(q)) || [...(inside(i) || [])].some((s) => s.toLowerCase().includes(q))));
    const limit = node.limit || PAGE[v.mode], part = ix.slice(0, limit), filtered = ix.length < recs.length;
    list.innerHTML = (filtered || node.only ? `<p class="rl-info">${node.only ? `<button type="button" data-clear title="ביטול הסינון"><bdi data-i18n-skip>${esc(node.only.label)}</bdi> ✕</button>` : ''}<span dir="ltr" data-i18n-skip>${ix.length} / ${recs.length}</span></p>` : '')
      + (!ix.length ? '<p class="rh-none">לא נמצאו רשומות</p>' : v.mode === 'grid' ? gridHtml(part) : part.map(card).join(''))
      + (ix.length > limit ? `<button type="button" class="rl-more" data-more><span>הצגת עוד רשומות</span> <i data-i18n-skip>${ix.length - limit}</i></button>` : '');
    list.querySelector(':scope > .rl-info [data-clear]')?.addEventListener('click', () => { node.only = null; paint(); });
    list.querySelector(':scope > [data-more]')?.addEventListener('click', () => { node.limit = limit + PAGE[v.mode] * 2; const y = content?.scrollTop; paint(); if (content) content.scrollTop = y; });
    list.querySelectorAll(':scope > .rh-card .rr-up').forEach((b) => b.addEventListener('click', () => above(recs[+b.dataset.up]).go()));
    list.querySelectorAll(':scope > .rh-gridw > .rh-grid > thead [data-sort]').forEach((b) => b.addEventListener('click', () => save({ sort: { f: b.dataset.sort, dir: v.sort?.f === b.dataset.sort ? -v.sort.dir : 1 } })));
    // רק הרשומות של הצומת הזה (לא של ענפים מקוננים)
    const rows = [...list.querySelectorAll(v.mode === 'grid' ? ':scope > .rh-gridw > .rh-grid > tbody > tr' : ':scope > .rh-card')];
    rows.forEach((row) => {
      const d = row.querySelector(':scope > details');
      d?.addEventListener('toggle', () => {
        node.det[d.open ? 'add' : 'delete'](+row.dataset.i);
        if (d.open && hasKids) row.openKids?.();
      });
    });
    if (hasKids) addKids(ctx, rows, node, popup, depth);
    if (content) requestAnimationFrame(() => fitGrids(content));
  };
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
  node.setOnly = (only) => { Object.assign(node, { only, q: '', year: null, limit: 0 }); redraw(); };
  paint();
  if (content) content.scrollTop = top;
  const vbar = $('.rh-vbar');
  vbar.querySelectorAll('[data-m]').forEach((b) => b.addEventListener('click', () => {
    setMode(b.dataset.m);
    // כל הטבלאות בפופאפ עוברות יחד לאותו מצב
    (popup.rhRoots || [{ box, node }]).forEach((x) => { x.node.limit = 0; renderNode(ctx, x.box, x.node, popup, 0); });
    if (b.dataset.m === 'grid') requestAnimationFrame(() => { widenPopup(ctx, box); fitPopup(ctx, popup); });
  }));
  vbar.querySelector('[data-fold]')?.addEventListener('click', () => { node.kids.clear(); node.det.clear(); paint(); });
  vbar.querySelector('[data-full]')?.addEventListener('click', () => node.openFull());
  vbar.querySelector('[data-year]')?.addEventListener('change', (e) => { node.year = +e.target.value || null; node.limit = 0; paint(); });
  wrap.querySelector(':scope > .rh-find, :scope > .rh-vbar > .rh-find')?.addEventListener('input', (e) => { node.q = e.target.value; node.limit = 0; paint(); });
}

// טבלאות הבן של כל רשומה: כמה רשומות יש בהן, והפתיחה שלהן במקום
async function addKids(ctx, rows, node, popup, depth) {
  const { T, rels, oids, maps } = await loadCounts(ctx, node);
  rows.filter((row) => row.isConnected).forEach((row) => {
    const i = +row.dataset.i, grid = row.tagName === 'TR';
    const count = (k) => (maps[k] ? (maps[k].get(oids[i]) ?? 0) : null);
    const name = (c) => `<bdi data-nk="${esc(nameKey(T, c))}">${esc(relName(T, c))}</bdi>`;
    if (!grid) row.querySelector('.rr-cnt').innerHTML = rels.map((c, k) => `<span dir="${lang === 'en' ? 'ltr' : 'rtl'}">${count(k) ?? '?'} ${name(c)}</span>`).join('');
    const holder = grid ? row.querySelector(':scope > td > .rh-kids') : row.querySelector('.rr-in').appendChild(Object.assign(document.createElement('div'), { className: 'rh-kids' }));
    const full = rels.filter((c, k) => count(k) !== 0);
    const open = async (c) => {
      const key = `${i}:${c.id}`;
      if (!node.kids.has(key)) {
        const child = newNode(T, c, await fetchRecords(ctx, T, c, oids[i]));
        child.up = new Set([...(node.up || []), ...Object.values(node.recs[i])]);
        child.openFull = () => showRelatedTable(ctx, T, c, oids[i], titleOf(node.L, node.r, node.recs[i]));
        node.kids.set(key, child);
      }
      drawBranch(ctx, row, node, key, popup, depth);
    };
    // ברשומה שיש בה טבלת בן אחת אין מה לבחור: היא נפתחת יחד עם הרשומה
    row.openKids = async () => {
      if (full.length !== 1 || row.querySelector('.rh-branch')) return;
      holder.innerHTML = '<p class="rh-none">טוען…</p>';
      try { await open(full[0]); holder.innerHTML = ''; } catch { holder.innerHTML = '<p class="rh-none">שגיאה בטעינת רשומות קשורות</p>'; }
      fitPopup(ctx, popup);
    };
    if (grid || full.length > 1) rels.forEach((c, k) => {
      const n = count(k), key = `${i}:${c.id}`;
      const b = document.createElement('button'); b.type = 'button'; b.className = 'rh-kid'; b.dataset.key = key;
      b.innerHTML = `${name(c)}<i>${n == null ? '?' : n}</i>${FORWARD}`;
      b.disabled = n === 0;
      b.setAttribute('aria-expanded', String(node.kids.has(key)));
      b.addEventListener('click', async () => {
        if (node.kids.has(key)) { node.kids.delete(key); drawBranch(ctx, row, node, key, popup, depth); } else {
          b.disabled = true;
          try { await open(c); } catch { b.querySelector('i').textContent = 'שגיאה'; return; } finally { b.disabled = false; }
          widenPopup(ctx, row);
        }
        b.setAttribute('aria-expanded', String(node.kids.has(key)));
        fitPopup(ctx, popup);
      });
      holder.appendChild(b);
    });
    // ענפים שהיו פתוחים לפני ציור מחדש
    rels.forEach((c) => { if (node.kids.has(`${i}:${c.id}`)) drawBranch(ctx, row, node, `${i}:${c.id}`, popup, depth); });
    if (row.querySelector(':scope > details')?.open) row.openKids();
  });
}

// ענף פתוח: בתוך הרשומה (תצוגת רשומות) או בשורה נוספת מתחת לשורה (טבלה). סגור = מוסר
function drawBranch(ctx, row, node, key, popup, depth) {
  const grid = row.tagName === 'TR', host = grid ? row.parentElement : row.querySelector('.rr-in');
  const old = host.querySelector(grid ? `:scope > tr > td > .rh-branch[data-key="${key}"]` : `:scope > .rh-branch[data-key="${key}"]`);
  (old?.closest('tr.rh-kidrow') || old)?.remove();
  const child = node.kids.get(key);
  if (!child) return;
  const el = document.createElement('div'); el.className = 'rh-branch'; el.dataset.key = key; el.dataset.depth = String((depth % 4) + 1);
  el.innerHTML = `<div class="rh-bhead"><bdi data-nk="${esc(nameKey(child.L, child.r))}">${esc(relName(child.L, child.r))}</bdi> <i>${child.recs.length}</i></div>`;
  if (grid) {
    const tr = document.createElement('tr'); tr.className = 'rh-kidrow';
    const td = document.createElement('td'); td.colSpan = row.children.length; td.appendChild(el); tr.appendChild(td);
    let after = row; while (after.nextElementSibling?.classList.contains('rh-kidrow')) after = after.nextElementSibling;
    after.after(tr);
    // הענף ברוחב הנראה של הטבלה (לא ברוחב כל העמודות) ונשאר במקומו בגלילה אופקית
    el.style.width = (row.closest('.rh-gridw').clientWidth - 2) + 'px';
  } else host.appendChild(el);
  renderNode(ctx, el, child, popup, depth + 1);
}

// עץ צריך מקום: בפתיחת ענף ראשון מרחיבים פופאפ צר (אם המשתמש לא קבע גודל בעצמו)
// הרוחב לפי התוכן: לפחות 520, ובטבלה עד 700, בלי לחרוג מהמפה
function widenPopup(ctx, el) {
  const c = el.closest('.maplibregl-popup-content');
  if (!c || innerWidth <= 640 || (c.style.width && !c.dataset.auto)) return; // בנייד החלון ברוחב מלא
  const grid = c.querySelector('.rh-grid');
  const want = Math.min(Math.max(520, grid ? grid.scrollWidth + 40 : 0), 700, ctx.map.getContainer().clientWidth - 24);
  if (c.offsetWidth >= want) return;
  c.dataset.auto = '1';
  c.style.boxSizing = 'border-box'; c.style.maxWidth = 'none'; c.style.width = `${want}px`;
  requestAnimationFrame(() => fitGrids(c));
}

// אחרי שהתוכן גדל: MapLibre בוחר מחדש את כיוון הפופאפ, ואם הוא עדיין חורג מהמפה מזיזים אותה
export function fitPopup(ctx, popup) {
  if (!popup.isOpen() || !popup.getLngLat || innerWidth <= 640) return;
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
  const view = content.style.height ? content.clientHeight : parseFloat(getComputedStyle(content).maxHeight) || Math.round(innerHeight * 0.7);
  content.querySelectorAll('.rh-relitem > .rh-recs > .rl-list > .rh-gridw').forEach((g) => {
    const top = g.getBoundingClientRect().top - content.getBoundingClientRect().top + content.scrollTop;
    const room = view - top - 16;
    g.style.maxHeight = Math.max(120, room >= 120 ? room : view - 70) + 'px';
    g.querySelectorAll('.rh-kidrow > td > .rh-branch').forEach((b) => { b.style.width = `${b.parentElement.closest('.rh-gridw').clientWidth - 2}px`; });
  });
}

// בחלונית הישות: לשונית סיכום ("מבט על") ולשונית לכל טבלה מקושרת עם הרשומות שלה
export async function addRelated(ctx, popup, L, props, title) {
  const oid = oidOf(L, props);
  if (oid == null || !(L.meta.relationships || []).length) return;
  const host = popup.getElement()?.querySelector('.rh-pop'); // הדף שהיה פתוח כשהתחילה הטעינה
  try {
    const rels = await getRelations(ctx, L);
    if (!rels.length || !popup.isOpen() || !host?.isConnected) return;
    const box = document.createElement('div'); box.className = 'rh-rel';
    const tab = (id, html) => `<button type="button" role="tab" data-t="${id}" aria-selected="false" tabindex="-1">${html}</button>`;
    box.innerHTML = `<div class="rl-tabs" role="tablist" aria-label="רשומות קשורות">${tab('sum', 'מבט על')}${rels.map((r) => tab(r.id, `<bdi data-nk="${esc(nameKey(L, r))}">${esc(relName(L, r))}</bdi><i>…</i>`)).join('')}</div>
      <section class="rl-panel" role="tabpanel" data-p="sum"></section>${rels.map((r) => `<section class="rl-panel rh-relitem" role="tabpanel" data-p="${r.id}" hidden></section>`).join('')}`;
    host.appendChild(box);
    popup.rhRoots = []; popup.rhSum = null;
    const tabs = box.querySelector('.rl-tabs'), panel = (id) => box.querySelector(`[data-p="${id}"]`), tabOf = (id) => tabs.querySelector(`[data-t="${id}"]`);
    const content = box.closest('.maplibregl-popup-content');
    let chosen = false; // המשתמש כבר בחר לשונית
    const show = (id) => {
      panel(id).open?.();
      const tall = box.querySelector('.rl-panel:not([hidden])')?.offsetHeight || 0;
      tabs.querySelectorAll('button').forEach((b) => { const on = b.dataset.t === String(id); b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; });
      box.querySelectorAll('.rl-panel').forEach((p) => { p.hidden = p.dataset.p !== String(id); });
      // הגובה לא קופץ במעבר מהסיכום לרשומות
      if (id !== 'sum' && tall) panel(id).style.minHeight = `${Math.min(tall, 420)}px`;
      const y = tabs.offsetTop; if (content && content.scrollTop > y) content.scrollTop = y;
      requestAnimationFrame(() => { fitGrids(content); fitPopup(ctx, popup); });
    };
    tabs.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b && !b.disabled) { chosen = true; show(b.dataset.t); } });
    tabs.addEventListener('keydown', (e) => {
      const step = { ArrowLeft: 1, ArrowRight: -1 }[e.key]; if (!step) return;
      const all = [...tabs.querySelectorAll('button:not(:disabled)')], rtl = getComputedStyle(tabs).direction === 'rtl' ? 1 : -1;
      const next = all[(all.indexOf(document.activeElement) + step * rtl + all.length) % all.length];
      e.preventDefault(); next.focus(); next.click();
    });
    show('sum');
    // בחירה בתרשים: עוברים ללשונית הרשומות, מסוננת לרשומות שמאחורי הנתון
    const pick = async ({ label, roots, recs }) => {
      const inner = recs?.[0]?.path, deep = inner && panel(inner);
      if (deep) { chosen = true; show(inner); (await deep.open())?.setOnly({ label, oids: new Set(recs.map((r) => r.oid)) }); return; }
      const [id] = [...roots][0].split(':');
      const root = popup.rhRoots.find((x) => !x.node.above && String(x.node.r.id) === id); if (!root) return;
      chosen = true; show(id);
      root.node.setOnly({ label, oids: new Set([...roots].filter((x) => x.startsWith(`${id}:`)).map((x) => +x.slice(id.length + 1))) });
    };
    const summary = addOverview(ctx, panel('sum'), L, rels, oid, { getRelations, relName }, pick);
    const loads = rels.map(async (r) => {
      const n = tabOf(r.id).querySelector('i');
      try {
        const recs = await fetchRecords(ctx, L, r, oid);
        n.textContent = recs.length; tabOf(r.id).disabled = !recs.length;
        if (!recs.length || !popup.isOpen()) return 0;
        const node = newNode(L, r, recs); node.up = new Set(Object.values(props)); node.openFull = () => showRelatedTable(ctx, L, r, oid, title);
        popup.rhRoots.push({ box: panel(r.id), node });
        renderNode(ctx, panel(r.id), node, popup); widenPopup(ctx, box); fitPopup(ctx, popup);
        return recs.length;
      } catch { n.textContent = '!'; panel(r.id).innerHTML = '<p class="rh-none">שגיאה בטעינת רשומות קשורות</p>'; return 1; }
    });
    const [sum, ...counts] = await Promise.all([summary, ...loads]);
    if (!box.isConnected) return;
    if (!counts.some(Boolean)) { box.innerHTML = '<p class="rl-empty">אין רשומות קשורות לישות הזו.</p>'; return; }
    if (sum) {
      // פרטי הישות עצמה עוברים ללשונית משלהם, כדי שהסיכום ייראה מיד
      const own = [...host.children].filter((el) => el.matches('.rc-body, .rh-geo') && el.textContent.trim());
      if (own.length) {
        tabs.insertAdjacentHTML('beforeend', tab('own', 'פרטים'));
        box.insertAdjacentHTML('beforeend', '<section class="rl-panel rl-own" role="tabpanel" data-p="own" hidden></section>');
        panel('own').append(...own);
      }
      popup.rhSum = sum; // תצוגה מקדימה של המינים בתוך כל רשומה
      if (sum.size) popup.rhRoots.forEach((x) => renderNode(ctx, x.box, x.node, popup));
      // לשונית לכל רמה עמוקה: כל הרשומות שלה, עם אותם כלים כמו ברמה הראשונה. נטענת כשפותחים אותה
      const roots = popup.rhRoots.map((x) => x.node);
      sum.tables.filter((x) => x.depth > 1 && x.rows.length).forEach((x) => {
        const before = tabs.querySelector('[data-t="own"]'), sec = document.createElement('section');
        const html = tab(x.path, `<bdi data-nk="${esc(nameKey(x.parentL, x.rel))}">${esc(relName(x.parentL, x.rel))}</bdi><i>${x.rows.length}</i>`);
        if (before) before.insertAdjacentHTML('beforebegin', html); else tabs.insertAdjacentHTML('beforeend', html);
        sec.className = 'rl-panel rh-relitem'; sec.setAttribute('role', 'tabpanel'); sec.dataset.p = x.path; sec.hidden = true;
        box.append(sec);
        let ready = null;
        sec.open = () => (ready ||= (async () => {
          sec.innerHTML = '<p class="rh-none" role="status">טוען…</p>';
          try {
            const { recs, of, title: upTitle, parentPath } = await deepLevel(ctx, sum.tables, x, roots);
            const go = (r) => async () => {
              const first = !parentPath.includes('/'), to = first ? popup.rhRoots.find((k) => k.node.r.tableId === +parentPath && !k.node.above)?.node : await panel(parentPath).open();
              if (!to) return;
              show(first ? to.r.id : parentPath); to.det.add(to.recs.findIndex((k) => (k[oidField(tableSource(to.L, to.r))] ?? k.OBJECTID) === of(r).oid));
              to.setOnly({ label: of(r).text, oids: new Set([of(r).oid]) });
            };
            const node = newNode(x.parentL, x.rel, recs);
            node.above = { title: upTitle, of: (r) => { const c = of(r); return c && { ...c, go: go(r) }; } };
            node.openFull = () => showRelatedTable(ctx, x.parentL, x.rel, null, title, recs, node.above);
            sec.innerHTML = `<p class="rl-hint">${t('כל הרשומות, מכל התאריכים. לחיצה על רשומה פותחת את כל הפרטים שלה, ואפשר לחפש, לבחור שנה או לעבור לטבלה.')}</p>`;
            popup.rhRoots.push({ box: sec, node });
            renderNode(ctx, sec, node, popup); widenPopup(ctx, box); fitPopup(ctx, popup);
            return node;
          } catch { sec.innerHTML = '<p class="rh-none">שגיאה בטעינת רשומות קשורות</p>'; ready = null; return null; }
        })());
      });
    } else {
      tabOf('sum').remove(); panel('sum').remove();
      if (!chosen || !box.querySelector('.rl-panel:not([hidden])')) show(rels[counts.findIndex(Boolean)].id);
    }
    widenPopup(ctx, box); fitPopup(ctx, popup);
  } catch (e) { console.warn('related', e); /* אין הרשאה או אין קשרים */ }
}
