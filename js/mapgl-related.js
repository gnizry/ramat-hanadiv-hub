// רשומות קשורות (related records / טבלאות מקושרות) של שכבות ArcGIS: כמו ב-Map Viewer
// - בחלונית הישות: לכל קשר שם הטבלה ומספר הרשומות (קישור שפותח אותן)
// - בטבלת השכבה: עמודה לכל קשר עם מספר הרשומות הקשורות (קישור)
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const HIDDEN = /^(objectid|fid|globalid|shape|shape__|created_|last_edited|creationdate|editdate|creator|editor)/i;
let recDock;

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
  const r = await ctx.j(`${L.url}/${L.lid}/queryRelatedRecords?objectIds=${oid}&relationshipId=${rel.id}&outFields=*&returnGeometry=false&f=json`);
  return (r.relatedRecordGroups?.[0]?.relatedRecords || []).map((x) => x.attributes);
}

const fmt = (f, v) => {
  if (v == null || v === '') return '';
  const dom = f.domain?.codedValues?.find((c) => c.code === v); if (dom) return dom.name;
  if (f.type === 'esriFieldTypeDate') return new Date(v).toLocaleString('he-IL');
  return typeof v === 'number' && !Number.isInteger(v) ? v.toLocaleString('he-IL', { maximumFractionDigits: 2 }) : String(v);
};

// טבלת הרשומות הקשורות של ישות אחת (מוצגת מעל טבלת השכבה)
export async function showRelatedTable(ctx, L, rel, oid, label) {
  recDock?.remove();
  const fields = (rel.meta.fields || []).filter((f) => !HIDDEN.test(f.name) && f.type !== 'esriFieldTypeGeometry');
  recDock = document.createElement('div'); recDock.className = 'tbl-dock rel-dock';
  recDock.innerHTML = `<div class="tbl-head"><b>${esc(rel.name)}</b><span class="tbl-count">${esc(label || '')} · טוען…</span><button type="button" class="tbl-x" aria-label="סגירה" style="margin-inline-start:auto">×</button></div><div class="tbl-scroll"><table><thead></thead><tbody></tbody></table></div>`;
  document.querySelector('.map-area').appendChild(recDock);
  const dock = recDock;
  dock.querySelector('.tbl-x').addEventListener('click', () => { dock.remove(); if (recDock === dock) recDock = null; });
  try {
    const recs = await fetchRecords(ctx, L, rel, oid);
    dock.querySelector('.tbl-count').textContent = `${label || ''} · ${recs.length} רשומות`;
    dock.querySelector('thead').innerHTML = '<tr>' + fields.map((f) => `<th>${esc(f.alias || f.name)}</th>`).join('') + '</tr>';
    dock.querySelector('tbody').innerHTML = recs.map((a) => '<tr>' + fields.map((f) => `<td>${esc(fmt(f, a[f.name]))}</td>`).join('') + '</tr>').join('');
  } catch (e) { dock.querySelector('.tbl-count').textContent = 'שגיאה בטעינת רשומות קשורות'; }
}

// בחלונית הישות: שורה לכל קשר עם מספר הרשומות
export async function addRelated(ctx, popup, L, props, title) {
  const oid = oidOf(L, props);
  if (oid == null || !(L.meta.relationships || []).length) return;
  try {
    const rels = await getRelations(ctx, L);
    if (!rels.length || !popup.isOpen()) return;
    const box = document.createElement('div'); box.className = 'rh-rel';
    box.innerHTML = '<h4>רשומות קשורות</h4>' + rels.map((r) => `<a href="#" data-r="${r.id}">${esc(r.name)}: <span>…</span></a>`).join('');
    popup.getElement()?.querySelector('.rh-pop')?.appendChild(box);
    rels.forEach(async (r) => {
      const a = box.querySelector(`[data-r="${r.id}"]`);
      const n = (await countRelated(ctx, L, r, [oid]).catch(() => new Map())).get(oid) ?? 0;
      a.querySelector('span').textContent = `${n} רשומות`;
      a.addEventListener('click', (e) => { e.preventDefault(); if (n) showRelatedTable(ctx, L, r, oid, title); });
    });
  } catch { /* אין הרשאה או אין קשרים */ }
}
