// רשומות קשורות (related records / טבלאות מקושרות) של שכבות ArcGIS: כמו ב-Map Viewer
// - בחלונית הישות: לכל קשר שם הטבלה ומספר הרשומות (קישור שפותח אותן)
// - בטבלת השכבה: עמודה לכל קשר עם מספר הרשומות הקשורות (קישור)
import { openTab } from './mapgl-table.js';
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const HIDDEN = /^(objectid|fid|globalid|shape|shape__|created_|last_edited|creationdate|editdate|creator|editor)/i;
// שמות שהמשתמש נתן לטבלאות מקושרות (נשמרים בדפדפן)
const NAMES = 'rh.tblnames';
const nameKey = (L, rel) => `${L.url}/${rel.tableId}`;
export const relName = (L, rel) => { try { return JSON.parse(localStorage.getItem(NAMES) || '{}')[nameKey(L, rel)] || rel.name; } catch { return rel.name; } };
const setRelName = (L, rel, v) => { try { const o = JSON.parse(localStorage.getItem(NAMES) || '{}'); o[nameKey(L, rel)] = v; localStorage.setItem(NAMES, JSON.stringify(o)); } catch { /* אחסון חסום */ }
  document.querySelectorAll('[data-nk]').forEach((el) => { if (el.dataset.nk === nameKey(L, rel)) el.textContent = v; });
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
  if (f.type === 'esriFieldTypeDate') return new Date(v).toLocaleString('he-IL');
  return typeof v === 'number' && !Number.isInteger(v) ? v.toLocaleString('he-IL', { maximumFractionDigits: 2 }) : String(v);
};

// טבלת הרשומות הקשורות של ישות אחת (או כל רשומות הטבלה כש-oid ריק). מוצגת מעל הקודמות: טבלה בתוך טבלה נפתחת מעל הטבלה שממנה הגיעו
export async function showRelatedTable(ctx, L, rel, oid, label) {
  const T = tableSource(L, rel);
  const gv = getView(L, rel).grid;
  const fields = visFields(rel).filter((f) => gv.includes(f.name));
  const dock = document.createElement('div'); dock.className = 'tbl-panel';
  dock.innerHTML = `<div class="tbl-head"><span class="tbl-count">${esc(label || '')} · טוען…</span></div><div class="tbl-scroll"><table><thead></thead><tbody></tbody></table></div>`;
  openTab(`rel:${nameKey(L, rel)}:${oid ?? 'all'}`, `${relName(L, rel)}${oid != null && label ? ` · ${label}` : ''}`, dock);
  const cnt = dock.querySelector('.tbl-count');
  try {
    const recs = await fetchRecords(ctx, L, rel, oid);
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
    rels.forEach(async (r, k) => { counts[k] = await countRelated(ctx, T, r, oids).catch(() => null); if (!counts[k]) { counts[k] = new Map(oids.map((o) => [o, '?'])); } oids.forEach((o) => { if (!counts[k].has(o)) counts[k].set(o, 0); }); if (dock.isConnected) paint(); });
  } catch (e) { cnt.textContent = 'שגיאה בטעינת רשומות קשורות'; }
}

// הגדרות תצוגה של טבלה מקושרת (נשמרות בדפדפן): מצב (אקורדיון/גריד), שדות כותרת, שדות פרטים ושדות הגריד
const VIEWS = 'rh.relview';
const visFields = (rel) => (rel.meta.fields || []).filter((f) => !HIDDEN.test(f.name) && f.type !== 'esriFieldTypeGeometry');
function getView(L, rel) {
  let o = {}; try { o = JSON.parse(localStorage.getItem(VIEWS) || '{}')[nameKey(L, rel)] || {}; } catch { /* אחסון חסום */ }
  const fs = visFields(rel).map((f) => f.name);
  const first = visFields(rel).find((f) => f.type === 'esriFieldTypeString')?.name || fs[0];
  return { mode: o.mode || 'acc', title: o.title || [first], details: o.details || fs.filter((n) => n !== first), grid: o.grid || fs };
}
function saveView(L, rel, v) { try { const all = JSON.parse(localStorage.getItem(VIEWS) || '{}'); all[nameKey(L, rel)] = v; localStorage.setItem(VIEWS, JSON.stringify(all)); } catch { /* אחסון חסום */ } }

// כפתורי "ירידה" לרשומות הקשורות של רשומה (הבן, הנכד וכן הלאה): לחיצה מוסיפה רמה לשביל הניווט
async function fillKids(ctx, el, path, x, crumb, popup, box) {
  if (el.dataset.done) return;
  el.dataset.done = '1';
  const top = path[path.length - 1], T = tableSource(top.L, top.r);
  const oid = x[T.meta.objectIdField || 'OBJECTID'] ?? x.OBJECTID;
  if (oid == null || !(T.meta.relationships || []).length) return;
  const rels = await getRelations(ctx, T).catch(() => []);
  rels.forEach(async (c) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'rh-kid';
    b.innerHTML = `<span data-nk="${esc(nameKey(T, c))}">${esc(relName(T, c))}</span> <i>…</i>`;
    el.appendChild(b);
    let recs;
    try { recs = await fetchRecords(ctx, T, c, oid); } catch { b.querySelector('i').textContent = 'שגיאה'; return; }
    b.querySelector('i').textContent = `(${recs.length})`;
    b.disabled = !recs.length;
    b.addEventListener('click', (e) => {
      e.preventDefault();
      const content = box.closest('.maplibregl-popup-content');
      top.open = top.recs.indexOf(x);
      renderRecs(ctx, box, [...path, { L: T, r: c, recs, oid, crumb }], popup);
      if (content) content.scrollTop = 0;
      fitPopup(ctx, popup);
    });
  });
}

// מצייר את הרשומות בתוך הפופאפ: אקורדיון (כותרת + פרטים בלחיצה) או גריד לרוחב, עם בוחר שדות ושביל ניווט בין הרמות
function renderRecs(ctx, box, path, popup) {
  const { L, r, recs } = path[path.length - 1];
  const redraw = () => renderRecs(ctx, box, path, popup);
  const v = getView(L, r), fs = visFields(r);
  const hasKids = (r.meta.relationships || []).some((x) => !x.role || x.role === 'esriRelRoleOrigin');
  const lab = (n) => { const f = fs.find((x) => x.name === n); return f?.alias || n; };
  const val = (x, n) => { const f = fs.find((y) => y.name === n); return f ? fmt(f, x[n]) : ''; };
  const wrap = box.querySelector('.rh-recs') || box.appendChild(Object.assign(document.createElement('div'), { className: 'rh-recs' }));
  const headOf = (x, i) => v.title.map((n) => val(x, n)).filter(Boolean).join(' · ') || `רשומה ${i + 1}`;
  // ירידה לעומק: מסתירים את פרטי הישות ומציגים כפתור "חזרה", מסלול (ישות › רשומה › רשומה) ושם הרמה הנוכחית
  const pop = box.closest('.rh-pop'), deep = path.length > 1;
  pop?.classList.toggle('rh-drilled', deep);
  box.classList.toggle('rh-active', deep);
  const feature = pop?.querySelector('h3')?.textContent || 'ישות';
  const nav = !deep ? '' : `<div class="rh-nav">
    <button type="button" class="rh-back" data-lv="${path.length - 2}"><span aria-hidden="true">→</span> חזרה</button>
    <ol class="rh-trail"><li><button type="button" data-lv="0">${esc(feature)}</button></li>${path.slice(1).map((p, i) => `<li><button type="button" data-lv="${i + 1}" ${i + 1 === path.length - 1 ? 'disabled' : ''}>${esc(p.crumb)}</button></li>`).join('')}</ol>
    <div class="rh-level"><span data-nk="${esc(nameKey(L, r))}">${esc(relName(L, r))}</span> <i>(${recs.length})</i></div>
  </div>`;
  const bar = `<div class="rh-vbar"><button type="button" data-m="acc" class="${v.mode === 'acc' ? 'on' : ''}">רשומות</button><button type="button" data-m="grid" class="${v.mode === 'grid' ? 'on' : ''}">גריד</button><button type="button" data-cfg title="בחירת שדות">⚙ ${v.mode === 'grid' ? 'עמודות' : 'כותרת ושדות'}</button></div>`;
  let body;
  if (v.mode === 'grid') {
    const cols = v.grid.filter((n) => fs.some((f) => f.name === n));
    body = `<div class="rh-gridw"><table class="rh-grid"><thead><tr>${hasKids ? '<th></th>' : ''}${cols.map((n) => `<th>${esc(lab(n))}</th>`).join('')}</tr></thead><tbody>${recs.map((x, i) => `<tr>${hasKids ? `<td><button type="button" class="rh-drill" data-i="${i}" title="רשומות קשורות" aria-label="רשומות קשורות">⤵</button></td>` : ''}${cols.map((n) => `<td>${esc(val(x, n))}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  } else {
    body = recs.map((x, i) => {
      const head = headOf(x, i);
      const det = v.details.map((n) => (val(x, n) === '' ? '' : `<dt>${esc(lab(n))}</dt><dd>${esc(val(x, n))}</dd>`)).join('');
      return `<details class="rh-acc" data-i="${i}"><summary>${esc(head)}</summary>${det ? `<dl class="rh-rec">${det}</dl>` : hasKids ? '' : '<p class="rh-none">אין פרטים נוספים</p>'}${hasKids ? '<div class="rh-kids"></div>' : ''}</details>`;
    }).join('');
  }
  // בוחר שדות: במצב אקורדיון לכל שדה כותרת/פרטים/הסתר; במצב גריד תיבת סימון לכל שדה
  const picker = `<div class="rh-pick" hidden>${v.mode === 'grid' ? '' : '<small>לכל שדה בוחרים היכן יופיע. אפשר כמה שדות בכותרת.</small>'}${v.mode === 'grid'
    ? fs.map((f) => `<label><input type="checkbox" data-g="${esc(f.name)}" ${v.grid.includes(f.name) ? 'checked' : ''}> ${esc(f.alias || f.name)}</label>`).join('')
    : fs.map((f) => { const cur = v.title.includes(f.name) ? 't' : v.details.includes(f.name) ? 'd' : 'h'; return `<label>${esc(f.alias || f.name)} <select data-a="${esc(f.name)}"><option value="t" ${cur === 't' ? 'selected' : ''}>כותרת</option><option value="d" ${cur === 'd' ? 'selected' : ''}>פרטים</option><option value="h" ${cur === 'h' ? 'selected' : ''}>הסתר</option></select></label>`; }).join('')}</div>`;
  const keepOpen = wrap.querySelector('.rh-pick:not([hidden])');
  wrap.innerHTML = `${nav}${bar}${picker}${body}`;
  if (keepOpen) wrap.querySelector('.rh-pick').hidden = false;
  const content = wrap.closest('.maplibregl-popup-content');
  if (content) requestAnimationFrame(() => fitGrids(content));
  wrap.querySelectorAll('[data-lv]').forEach((b) => b.addEventListener('click', () => {
    renderRecs(ctx, box, path.slice(0, +b.dataset.lv + 1), popup); fitPopup(ctx, popup);
  }));
  if (hasKids) {
    wrap.querySelectorAll('details.rh-acc').forEach((d) => d.addEventListener('toggle', () => { if (d.open) fillKids(ctx, d.querySelector('.rh-kids'), path, recs[+d.dataset.i], headOf(recs[+d.dataset.i], +d.dataset.i), popup, box); }));
    wrap.querySelectorAll('.rh-drill').forEach((b) => b.addEventListener('click', () => {
      const tr = b.closest('tr'), nx = tr.nextElementSibling;
      if (nx?.classList.contains('rh-kidrow')) { nx.remove(); return; }
      const row = document.createElement('tr'); row.className = 'rh-kidrow';
      row.innerHTML = `<td colspan="${tr.children.length}"><div class="rh-kids"></div></td>`;
      tr.after(row);
      fillKids(ctx, row.querySelector('.rh-kids'), path, recs[+b.dataset.i], headOf(recs[+b.dataset.i], +b.dataset.i), popup, box);
    }));
  }
  const last = path[path.length - 1].open; // הרשומה שממנה ירדנו: פותחים אותה שוב וגוללים אליה
  if (hasKids && last != null && last >= 0) {
    const el = v.mode === 'grid' ? wrap.querySelector(`.rh-drill[data-i="${last}"]`) : wrap.querySelector(`details[data-i="${last}"]`);
    if (el && v.mode === 'grid') el.click(); else if (el) el.open = true;
    requestAnimationFrame(() => el?.scrollIntoView({ block: 'nearest' }));
  }
  wrap.querySelectorAll('[data-m]').forEach((b) => b.addEventListener('click', () => {
    saveView(L, r, { ...v, mode: b.dataset.m }); redraw();
    // במעבר לגריד גוללים את הפופאפ כך שכל הגריד (כולל פס הגלילה האופקי) ייראה
    if (b.dataset.m === 'grid' && content) requestAnimationFrame(() => { fitGrids(content); const g = wrap.querySelector('.rh-gridw'); const d = g.getBoundingClientRect().bottom - content.getBoundingClientRect().bottom + 8; if (d > 0) content.scrollTop += d; });
  }));
  wrap.querySelector('[data-cfg]').addEventListener('click', () => { const pk = wrap.querySelector('.rh-pick'); pk.hidden = !pk.hidden; });
  wrap.querySelectorAll('[data-g]').forEach((c) => c.addEventListener('change', () => { saveView(L, r, { ...v, grid: [...wrap.querySelectorAll('[data-g]:checked')].map((x) => x.dataset.g) }); redraw(); }));
  wrap.querySelectorAll('[data-a]').forEach((c) => c.addEventListener('change', () => {
    const sel = [...wrap.querySelectorAll('[data-a]')];
    saveView(L, r, { ...v, title: sel.filter((x) => x.value === 't').map((x) => x.dataset.a), details: sel.filter((x) => x.value === 'd').map((x) => x.dataset.a) });
    redraw();
  }));
}

// אחרי שהתוכן גדל: MapLibre בוחר מחדש את כיוון הפופאפ, ואם הוא עדיין חורג מהמפה מזיזים אותה
function fitPopup(ctx, popup) {
  if (!popup.isOpen() || !popup.getLngLat) return;
  popup.setLngLat(popup.getLngLat());
  requestAnimationFrame(() => {
    const el = popup.getElement(); if (!el) return;
    const r = el.getBoundingClientRect(), m = ctx.map.getContainer().getBoundingClientRect();
    const dy = r.top < m.top + 8 ? r.top - m.top - 8 : r.bottom > m.bottom - 8 ? Math.min(r.bottom - m.bottom + 8, r.top - m.top - 8) : 0;
    if (dy) ctx.map.panBy([0, dy], { duration: 250 });
  });
}

// גובה הגריד בפופאפ מוגבל לשטח הגלוי, כדי שפס הגלילה האופקי שבתחתיתו ייראה בלי לגלול לסוף
export function fitGrids(content) {
  const view = content.style.height ? content.clientHeight : Math.round(innerHeight * 0.7);
  content.querySelectorAll('.rh-gridw').forEach((g) => {
    const top = g.getBoundingClientRect().top - content.getBoundingClientRect().top + content.scrollTop;
    const room = view - top - 16;
    g.style.maxHeight = Math.max(120, room >= 120 ? room : view - 70) + 'px';
  });
}

// בחלונית הישות: לכל קשר שם הטבלה, מספר הרשומות והרשומות עצמן
export async function addRelated(ctx, popup, L, props, title) {
  const oid = oidOf(L, props);
  if (oid == null || !(L.meta.relationships || []).length) return;
  try {
    const rels = await getRelations(ctx, L);
    if (!rels.length || !popup.isOpen()) return;
    const box = document.createElement('div'); box.className = 'rh-rel';
    box.innerHTML = '<h4>רשומות קשורות</h4>' + rels.map((r) => `<div class="rh-relitem" data-r="${r.id}"><a href="#" class="rh-relhead"><b data-nk="${esc(nameKey(L, r))}">${esc(relName(L, r))}</b>: <span>…</span></a></div>`).join('');
    popup.getElement()?.querySelector('.rh-pop')?.appendChild(box);
    rels.forEach(async (r) => {
      const item = box.querySelector(`[data-r="${r.id}"]`), a = item.querySelector('a');
      let recs;
      try { recs = await fetchRecords(ctx, L, r, oid); } catch (e) { a.querySelector('span').textContent = `שגיאה (${String(e.message).replace(/https?:\/\/\S+/g, '').slice(0, 50)})`; return; }
      a.querySelector('span').textContent = `${recs.length} רשומות`;
      a.title = 'פתיחה בטבלה'; a.addEventListener('click', (e) => { e.preventDefault(); if (recs.length) showRelatedTable(ctx, L, r, oid, title); });
      if (recs.length && popup.isOpen()) { renderRecs(ctx, item, [{ L, r, recs, oid }], popup); fitPopup(ctx, popup); }
    });
  } catch { /* אין הרשאה או אין קשרים */ }
}
