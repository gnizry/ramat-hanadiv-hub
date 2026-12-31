// "מבט על" של שכבה שלמה, לכרטיס המידע (layer-info.js): סיכום הישויות עצמן וכל הטבלאות המקושרות אליהן,
// והשוואה בין הישויות (תחנות, חלקות). החישוב והציור משותפים עם הסיכום שבפופאפ.
import { t } from './i18n.js';
import { pick, build, decode, NEVER } from './related-overview.js';
import { getRelations, relName } from './mapgl-related.js';
import { loadTurf } from './mapgl-analysis.js';

const num = (v, d = 1) => v.toLocaleString('he-IL', { maximumFractionDigits: d });
const HUGE = 40000; // מעל זה השרת מסכם במקום הדפדפן
const label = (f) => `${f.name} ${f.alias || ''}`;
// מזהים, מספרים סידוריים, קואורדינטות וקודים: אין טעם לסכם אותם כמספרים
const ID = /(^|[^a-z])(id|x|y)$|(code|sort|type|class|guid)$|latitude|longitude|^(lat|lon|long)$|^[xy] |shape|קוד|מזהה|קואורדינט|קנה מידה|^מספר( (נקוד|עץ|חלקה|סידורי|דגימה).*)?$|אורך הצורה|שטח הצורה/i;
const isId = (f) => [f.name, f.alias || ''].some((s) => ID.test(s.trim())) || /[a-z]ID$/.test(f.name);
export const isPlain = (f) => !NEVER.test(label(f)) && !/Geometry|GUID|GlobalID|OID|Blob|XML/.test(f.type) && !/^(objectid|fid|shape)/i.test(f.name);
const key = (v) => String(v ?? '').replace(/[{}]/g, '').toLowerCase();
const url = (L, id, q) => `${L.url}/${id}/query?${new URLSearchParams({ where: '1=1', returnGeometry: false, resultType: 'standard', f: 'json', ...q })}`;

// שורות של טבלה, מצומצמות לשדות הדרושים. טבלת ענק מגיעה מסוכמת לפי מין, שנה וחודש
async function tableRows(ctx, L, rel, f, extra, group) {
  const id = rel.meta.objectIdField || 'OBJECTID';
  const { count } = await ctx.j(url(L, rel.tableId, { returnCountOnly: true }));
  if (count > HUGE) {
    if (!f.species) return { rows: [], count };
    const when = f.date && ['YEAR', 'MONTH'].map((p) => `EXTRACT(${p} FROM ${f.date.name} + INTERVAL '3' HOUR)`); // שעון ישראל
    const r = await ctx.j(url(L, rel.tableId, { outStatistics: JSON.stringify([{ statisticType: 'count', onStatisticField: id, outStatisticFieldName: 'n' }]), groupByFieldsForStatistics: [f.species.name, group?.name, ...(when || [])].filter(Boolean).join() }));
    const [y, m] = r.fields.filter((x) => /^EXPR/i.test(x.name)).map((x) => x.name);
    return { count, summed: true, rows: r.features.map(({ attributes: a }) => ({ ...a, _date: y && a[y] ? new Date(a[y], a[m] - 1, 15).getTime() : null })) };
  }
  const rows = [];
  for (let off = 0; off < count;) {
    const r = await ctx.j(url(L, rel.tableId, { outFields: [...new Set([id, ...extra, ...f.all.map((x) => x.name)])].join(), resultOffset: off, resultRecordCount: 32000 }));
    rows.push(...(r.features || []).map((x) => x.attributes));
    off += r.features?.length || count;
  }
  return { rows, count };
}

// כל הרמות שמתחת לשכבה, בצורה ש-build מכיר. root = הישות בשכבה שממנה הגיעה הרשומה
async function walk(ctx, L, rel, parents, depth, out, places, path = `self/${rel.tableId}`) {
  const T = { url: L.url, lid: rel.tableId, meta: rel.meta }, f = pick(rel.meta);
  const kids = depth < 3 ? await getRelations(ctx, T).catch(() => []) : [];
  const originKey = L.meta.relationships.find((r) => r.id === rel.id)?.keyField;
  const back = (rel.meta.relationships || []).find((r) => r.id === rel.id && r.role === 'esriRelRoleDestination') || (rel.meta.relationships || []).find((r) => r.relatedTableId === L.lid && r.role === 'esriRelRoleDestination');
  const linkKey = back?.keyField;
  if (!originKey || !linkKey) return;
  const kidKeys = (rel.meta.relationships || []).filter((r) => r.role === 'esriRelRoleOrigin').map((r) => r.keyField);
  // בטבלה מסוכמת אין קשר לרשומת האב: שם המקום נלקח משדה זהה בטבלה, אם יש כזה
  const group = places.field && rel.meta.fields.find((x) => x.alias === places.field.alias && x.type === places.field.type);
  const got = await tableRows(ctx, L, rel, f, [linkKey, ...kidKeys], group);
  const id = rel.meta.objectIdField || 'OBJECTID', byKey = new Map(parents.map((p) => [key(p.a[originKey]), p]));
  const day = (v) => new Date(v).toDateString();
  const rows = [];
  got.rows.forEach((a) => {
    if (got.summed) { const root = group && places.byName.get(a[group.name]); if (!group || root) rows.push({ a, n: a.n, date: a._date, visit: null, root }); return; }
    const p = byKey.get(key(a[linkKey])); if (!p) return; // רשומה שהישות שלה לא מוצגת בשכבה
    const own = f.date ? a[f.date.name] : null, date = own ?? p.date;
    const visit = p.date != null && (own == null || day(own) === day(p.date)) ? p.visit : own == null ? null : depth === 1 ? `${rel.tableId}:${a[id]}` : `${p.oid}@${day(own)}`;
    rows.push({ oid: a[id], a, date, visit, root: p.root });
  });
  out.push({ rel, parentL: L, f, rows, depth, path });
  if (!got.summed) for (const c of kids) await walk(ctx, T, c, rows, depth + 1, out, places, `${path}/${c.tableId}`);
}

// שדות הסיכום של הישויות עצמן: תאריך, מין, קטגוריות (מעט ערכים שחוזרים) ומספרים
function ownFields(meta, rows, titleField, mainField) {
  const fs = (meta.fields || []).filter(isPlain), base = pick(meta);
  const cats = fs.filter((f) => f !== base.species && !isId(f) && (f.type === 'esriFieldTypeString' || f.domain?.codedValues) && f !== titleField).map((f) => {
    const vals = rows.map((r) => r.a[f.name]).filter((v) => v != null && String(v).trim() !== ''), kinds = new Set(vals);
    return { f, ok: kinds.size > 1 && kinds.size <= 40 && kinds.size < vals.length * 0.6 && vals.length > rows.length * 0.2 && !vals.some((v) => String(v).length > 60 || /^https?:/.test(v)) };
  }).filter((x) => x.ok).map((x) => x.f).sort((a, b) => (b.name === mainField) - (a.name === mainField)).slice(0, 5);
  // יום, חודש ושנה כשדות נפרדים מיותרים כשיש תאריך
  const nums = fs.filter((f) => f !== base.date && /Integer|Double|Single/.test(f.type) && !f.domain && !isId(f) && !(base.date && /^(day|month|year)_?$/i.test(f.name)));
  return { f: { ...base, groups: cats, measures: [], all: [] }, nums };
}

// התפלגות של שדה מספרי: ערכים בודדים כשיש מעט, אחרת טווחים שווים
function histogram(f, rows) {
  const yearly = /year|שנה|שנת/i.test(label(f)); // 0 בשדה שנה = לא ידוע
  const list = rows.map((r) => ({ v: Number(r.a[f.name]), r })).filter((x) => x.r.a[f.name] != null && Number.isFinite(x.v) && !(yearly && x.v === 0));
  if (list.length < 5) return null;
  const vals = list.map((x) => x.v).sort((a, b) => a - b), lo = vals[0], hi = vals.at(-1), kinds = [...new Set(vals)];
  if (kinds.length < 2) return null;
  const year = kinds.every((v) => Number.isInteger(v) && v > 1850 && v < 2100), show = (v) => (year ? String(v) : num(v));
  const avg = vals.reduce((a, b) => a + b, 0) / vals.length, title = t(f.alias || f.name);
  let items;
  if (kinds.length <= 12) items = kinds.map((k) => ({ k: show(k), label: show(k), in: (v) => v === k }));
  else {
    // קצה עליון לפי אחוזון 98, כדי שערך חריג אחד לא ידחס את כל השאר לעמודה אחת
    const top = vals[Math.floor((vals.length - 1) * 0.98)] || hi, raw = (top - lo) / 9 || 1, p = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map((m) => m * p).find((s) => s >= raw), from = Math.floor(lo / step) * step;
    const n = Math.max(2, Math.ceil((top - from) / step + 1e-9));
    items = [...Array(n).keys()].map((i) => { const a = +(from + i * step).toFixed(6), b = +(a + step).toFixed(6), last = i === n - 1; return { k: show(a), label: last && hi > b ? `${show(a)}+` : `${show(a)}–${show(b)}`, in: (v) => v >= a && (last || v < b) }; });
  }
  items = items.map((i) => { const here = list.filter((x) => i.in(x.v)); return { k: i.k, label: i.label, v: here.length, roots: new Set(here.map((x) => x.r.root)), tip: `${num(here.length)} ${t('רשומות')}` }; });
  return { kind: 'cols', title: `${title}: ${show(lo)}–${show(hi)}${year ? '' : `, ${t('ממוצע')} ${num(avg)}`}`, hint: title, head: year ? `${lo}–${hi}` : `${t('ממוצע')} ${num(avg)}`, items, data: true };
}

// טבלה "רחבה": שדה לכל מין ובו מספר הפרטים, רובם 0. מציגים בכמה רשומות נספר כל אחד
function countsChart(nums, rows) {
  if (nums.length < 5 || nums.some((f) => /weight|height|width|length|משקל|רוחב|אורך|גובה|היקף/i.test(label(f)))) return null; // מידות, לא ספירה
  const seen = nums.map((f) => ({ f, hit: rows.filter((r) => Number(r.a[f.name]) > 0) })), sparse = seen.filter((x) => x.hit.length < rows.length / 2);
  if (sparse.length < nums.length * 0.7) return null;
  const items = seen.filter((x) => x.hit.length && !/total|sum|סך|מספר/i.test(label(x.f))).sort((a, b) => b.hit.length - a.hit.length).map(({ f, hit }) => { const k = t(f.alias || f.name); return { k, label: k, v: hit.length, roots: new Set(hit.map((r) => r.root)), tip: `${num(hit.length)} ${t('רשומות')}` }; });
  return items.length > 1 ? [{ kind: 'bars', title: t('בכמה רשומות נספר כל אחד'), hint: t('הנפוץ'), head: items[0].k, headData: true, items: items.slice(0, 7), more: items.length - 7 }] : null;
}

// מחזיר את הסיכום לציור (drawOverview), או null כשאין מה לסכם. noun: שם הישויות (נקודות, קווים, פוליגונים)
export async function layerOverview(ctx, cfg, L, noun) {
  const feats = (L.full || L.geojson.features).filter((f) => f.properties), id = L.meta.objectIdField || 'OBJECTID';
  if (!feats.length || L.big) return null;
  const nf = ctx.nameField(L.meta), rows = feats.map((f, i) => { const oid = f.properties[id] ?? f.properties.OBJECTID ?? i; return { oid, a: f.properties, date: null, visit: null, root: oid, f }; });
  const { f, nums } = ownFields(L.meta, rows, nf, L.cs?.field);
  if (f.date) rows.forEach((r) => { const v = r.a[f.date.name]; r.date = v == null || v === '' ? null : +new Date(v); });
  // שמות הישויות להשוואה: רק כשלכל אחת שם משלה. "תחנה 3" מתקצר ל-3
  const titles = rows.map((r) => ctx.titleOf(cfg, L, r.a)), prefix = titles[0]?.replace(/\d+$/, '');
  const short = prefix && titles.every((x) => x.startsWith(prefix) && /\d$/.test(x)) ? (x) => x.slice(prefix.length) : (x) => x;
  const unique = titles.length > 1 && titles.length <= 200 && titles.every(Boolean) && new Set(titles).size === titles.length;
  const places = { field: nf, byName: new Map(nf ? rows.map((r) => [r.a[nf.name], r.root]) : []) };
  const own = { self: true, f, rows, depth: 0, path: 'self' }, tables = [own];
  const rels = L.url ? await getRelations(ctx, L).catch(() => []) : [];
  if (rels.length) for (const r of rels) await walk(ctx, L, r, rows, 1, tables, places).catch((e) => console.warn('layer overview', r.name, e));
  // תאריך של ישות עצמה (למשל יום ניטור) הוא ביקור
  if (f.date) rows.forEach((r) => { if (r.date != null) r.visit = `self:${r.oid}`; });
  // מידות
  const kpis = [], more = countsChart(nums, rows) || nums.slice(0, 5).map((x) => histogram(x, rows)).filter(Boolean);
  if (/Polygon|Polyline/.test(L.meta.geometryType) && feats.length <= 5000) {
    const turf = await loadTurf().catch(() => null), area = /Polygon/.test(L.meta.geometryType);
    if (turf) {
      const sized = feats.map((x, i) => ({ i, v: x.geometry ? (area ? turf.area(x) / 1000 : turf.length(x)) : 0 }));
      const sum = sized.reduce((a, x) => a + x.v, 0);
      kpis.push(area ? { v: sum < 1 ? num(sum * 1000, 0) : num(sum), k: t(sum < 1 ? 'מ"ר בסך הכול' : 'דונם בסך הכול') } : { v: num(sum), k: t('ק"מ בסך הכול') });
      if (unique) {
        const top = sized.sort((a, b) => b.v - a.v).map((x) => ({ k: titles[x.i], label: titles[x.i], v: Math.round(x.v * 100) / 100, roots: new Set([rows[x.i].root]), tip: `${num(x.v, 2)} ${t(area ? 'דונם' : 'ק"מ')}` }));
        if (top[0].v > 0) more.push({ kind: 'bars', title: t(area ? 'הגדולים ביותר (דונם)' : 'הארוכים ביותר (ק"מ)'), hint: t(area ? 'הגדול ביותר' : 'הארוך ביותר'), head: top[0].k, headData: true, items: top.slice(0, 7), more: top.length - 7 });
      }
    }
  }
  const sum = build(tables, (x) => (x.self ? noun : relName(x.parentL, x.rel)), {
    compare: unique ? rows.map((r, i) => ({ key: r.root, title: titles[i], short: short(titles[i]) })) : [], more, spanUnit: rels.length || f.species ? undefined : t('שנים'), kpis, total: rows.length });
  return sum.charts.length || kpis.length ? sum : null;
}

// --- לשונית הנתונים: מה יש בכל שדה, בקיצור ---
// שדה עם שמות אנשים, הערות או פרטי קשר: רק שם וסוג, בלי לקרוא את הערכים
const summary = (f, s) => {
  const n = s.n || 0, base = { f, n, fill: s.total ? n / s.total : 0 };
  if (!n) return base;
  if (/Date/.test(f.type)) return { ...base, range: [s.min, s.max], date: true };
  if (/Integer|Double|Single/.test(f.type) && !f.domain) return isId(f) ? (s.kinds == null ? { f } : { ...base, kinds: s.kinds }) : { ...base, range: [s.min, s.max], avg: s.avg };
  return { ...base, kinds: s.kinds, top: s.top };
};
async function localProfile(L, fields) {
  const rows = (L.full || L.geojson.features).map((x) => x.properties || {});
  return fields.map((f) => {
    if (!isPlain(f)) return { f };
    const vals = rows.map((r) => r[f.name]).filter((v) => v != null && String(v).trim() !== '');
    const s = { total: rows.length, n: vals.length };
    if (/Date|Integer|Double|Single/.test(f.type) && !f.domain) {
      const ns = vals.map((v) => (/Date/.test(f.type) ? +new Date(v) : Number(v))).filter(Number.isFinite);
      s.min = ns.reduce((a, b) => Math.min(a, b), Infinity); s.max = ns.reduce((a, b) => Math.max(a, b), -Infinity); s.avg = ns.reduce((a, b) => a + b, 0) / (ns.length || 1); s.kinds = new Set(ns).size;
    } else {
      const m = new Map(); vals.forEach((v) => { const k = decode(f, v); m.set(k, (m.get(k) || 0) + 1); });
      s.kinds = m.size; s.top = [...m].sort((a, b) => b[1] - a[1]).slice(0, 3);
    }
    return summary(f, s);
  });
}
async function serverProfile(ctx, base, id, meta, fields) {
  const T = { url: base }, ok = fields.filter(isPlain), oid = meta.objectIdField || 'OBJECTID', stats = [];
  ok.forEach((f, i) => {
    const add = (type) => stats.push({ statisticType: type, onStatisticField: f.name, outStatisticFieldName: `${type}_${i}` });
    add('count'); if (/Date|Integer|Double|Single/.test(f.type)) { add('min'); add('max'); } if (/Integer|Double|Single/.test(f.type)) add('avg');
  });
  const parts = []; while (stats.length) parts.push(stats.splice(0, 8)); // כמה שאילתות, כדי שהכתובת לא תהיה ארוכה מדי
  const [{ count: total }, ...rs] = await Promise.all([ctx.j(url(T, id, { returnCountOnly: true })), ...parts.map((p) => ctx.j(url(T, id, { outStatistics: JSON.stringify(p) })))]);
  const low = Object.fromEntries(rs.flatMap((r) => Object.entries(r.features?.[0]?.attributes || {})).map(([k, v]) => [k.toLowerCase(), v]));
  const out = new Map(ok.map((f, i) => [f, { total, n: low[`count_${i}`], min: low[`min_${i}`], max: low[`max_${i}`], avg: low[`avg_${i}`] }]));
  // הערכים הנפוצים בשדות טקסט, ארבע שאילתות בכל פעם
  const cats = ok.filter((f) => (f.type === 'esriFieldTypeString' || f.domain) && out.get(f).n);
  for (let i = 0; i < cats.length; i += 4) await Promise.all(cats.slice(i, i + 4).map(async (f) => {
    const g = await ctx.j(url(T, id, { where: `${f.name} IS NOT NULL`, outStatistics: JSON.stringify([{ statisticType: 'count', onStatisticField: oid, outStatisticFieldName: 'n' }]), groupByFieldsForStatistics: f.name, orderByFields: 'n DESC' })).catch(() => null);
    const list = (g?.features || []).map((x) => [x.attributes[f.name], x.attributes.n]).filter(([v]) => String(v).trim() !== '');
    Object.assign(out.get(f), { kinds: list.length, n: list.reduce((a, x) => a + x[1], 0) || out.get(f).n, top: list.slice(0, 3).map(([v, n]) => [decode(f, v), n]) });
  }));
  return fields.map((f) => (out.has(f) ? summary(f, out.get(f)) : { f }));
}
export const profile = (ctx, base, id, meta, fields, L) => (L && !L.big ? localProfile(L, fields) : serverProfile(ctx, base, id, meta, fields));
