// סינון שכבה כבדה (אלפי ישויות, כמו שכבה ארצית): בדפדפן נמצא רק מה שבתצוגה,
// ולכן רשימת הערכים והספירות נשאלות מהשרת, והסינון נשלח אליו כתנאי.
import { EMPTY, rangeOf } from './layer-filter.js';

const str = (v) => `'${String(v).replace(/'/g, "''")}'`;
const isText = (f) => f.meta.type === 'esriFieldTypeString';
const lit = (f, v) => (isText(f) ? str(v) : String(Number(v)));

// התנאי של שדה אחד לפי הערכים שנבחרו
function clause(f, sel) {
  const vals = [...sel], real = vals.filter((v) => v !== EMPTY), parts = [];
  if (vals.length > real.length) parts.push(`${f.field} IS NULL`, ...(isText(f) ? [`${f.field} = ''`] : []));
  for (const v of real) {
    const r = rangeOf(v);
    if (f.meta.type === 'esriFieldTypeDate') parts.push(`(${f.field} >= DATE '${+v}-01-01' AND ${f.field} < DATE '${+v + 1}-01-01')`);
    else if (r && !isText(f)) parts.push(`(${[r[0] != null && `${f.field} >= ${r[0]}`, r[1] != null && `${f.field} <= ${r[1]}`].filter(Boolean).join(' AND ')})`);
  }
  const list = f.meta.type === 'esriFieldTypeDate' ? [] : real.filter((v) => isText(f) || !rangeOf(v));
  if (list.length) parts.push(`${f.field} IN (${list.map((v) => lit(f, v)).join(',')})`);
  return `(${parts.join(' OR ')})`;
}
// התנאי המלא. skip: שדה שלא נכלל, כדי שהספירות שלו יתחשבו רק בסינונים האחרים
export function whereOf(cfg, L, facets, skip) {
  const own = facets.filter((f) => f.id !== skip && L.filter?.[f.id]?.size).map((f) => clause(f, L.filter[f.id]));
  return [cfg.where && `(${cfg.where})`, ...own].filter(Boolean).join(' AND ') || '1=1';
}
export const countOf = async (ctx, cfg, L, where) => (await ctx.queryLayer(cfg, L, { where, returnCountOnly: true })).count ?? 0;

// הערכים של שדה אחד עם מספר הישויות בכל ערך, או הטווח שלו אם הוא מספרי ויש בו הרבה ערכים
export async function serverValues(ctx, cfg, L, f, facets) {
  const where = whereOf(cfg, L, facets, f.id), oid = L.meta.objectIdField || 'OBJECTID';
  const stats = (more) => ctx.queryLayer(cfg, L, { where, returnGeometry: false, ...more });
  const out = (rows, name) => {
    const counts = new Map();
    rows.forEach(({ attributes: a }) => { const v = a[name], k = v == null || String(v).trim() === '' ? EMPTY : String(v); counts.set(k, (counts.get(k) || 0) + a.n); });
    return counts;
  };
  const count = [{ statisticType: 'count', onStatisticField: oid, outStatisticFieldName: 'n' }];
  const edges = async () => {
    const r = await stats({ outStatistics: JSON.stringify(['min', 'max'].map((s) => ({ statisticType: s, onStatisticField: f.field, outStatisticFieldName: `v_${s}` }))) });
    const a = r.features?.[0]?.attributes || {};
    const pick = (s) => a[`v_${s}`] ?? a[`V_${s.toUpperCase()}`];
    return [pick('min'), pick('max')];
  };
  if (f.meta.type === 'esriFieldTypeDate') {
    const [a, b] = await edges();
    if (a == null) return { counts: new Map() };
    const y0 = new Date(a).getUTCFullYear(), y1 = new Date(b).getUTCFullYear();
    const years = Array.from({ length: Math.min(y1 - y0 + 1, 40) }, (_, i) => String(y1 - i)).reverse(); // תאריך שגוי ישן לא יוצר מאות שנים
    const ns = await Promise.all(years.map((y) => countOf(ctx, cfg, L, `${where} AND ${clause(f, [y])}`)));
    return { counts: new Map(years.map((y, i) => [y, ns[i]]).filter(([, n]) => n)) };
  }
  const rows = [];
  for (let page = 0; page < 10; page++) {
    const r = await stats({ outStatistics: JSON.stringify(count), groupByFieldsForStatistics: f.field, orderByFields: 'n DESC', ...(page ? { resultOffset: rows.length } : {}) });
    rows.push(...(r.features || []));
    if (f.numeric && rows.length > 30) { const [min, max] = await edges(); return { range: [min, max] }; }
    if (!r.exceededTransferLimit || !r.features?.length) break;
  }
  const name = Object.keys(rows[0]?.attributes || {}).find((k) => k.toLowerCase() === f.field.toLowerCase());
  return { counts: out(rows, name) };
}
