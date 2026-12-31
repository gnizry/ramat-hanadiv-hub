// "מבט על" בפופאפ: סיכום של כל הרמות שמתחת לישות (מועדי ניטור, תצפיות וכו') בלי לקדוח לתוכן.
// עובד לפי הקשרים והשדות של השירות. קוראים רק תאריך, שדות קטגוריה ומדדים, לא שמות אנשים והערות.
import { t, lang } from './i18n.js';
import { drawOverview } from './overview-view.js';

const num = (v) => v.toLocaleString('he-IL', { maximumFractionDigits: 1 });
const DEPTH = 3, LIMIT = 40000;
const NEVER = /surveyor|botanist|technician|observer|username|creator|editor|comment|note|descri|remark|phone|mail|owner|created|edit_?date|creationdate|editdate|הערות|סוקר|מנטר|בוטנאי|טכנאי|מדווח|תיאור/i;
const SPECIES = /species|taxon|מין|מיני|צמח/i; // שדה המין
const NOT_SPECIES = /lifeform|category|richness|latin|genus|only|group|family|year|month|sort|code|treatment|site|נקודה|חתך|חלקה/i;
const MEASURE = /percent|quantity|height|perimeter|count|numberof|אחוז|כמות|גובה|היקף|צפיפות|מספר (דבורים|גזעים|פרטים)/i;
const SUM = /quantity|כמות|מספר (דבורים|פרטים)/i; // מדד שמסכמים; שאר המדדים בממוצע
const label = (f) => `${f.name} ${f.alias || ''}`;

// השדות שמעניינים בטבלה
function pick(meta) {
  const fs = (meta.fields || []).filter((f) => !NEVER.test(label(f)) && !/Geometry|GUID|GlobalID|OID/.test(f.type));
  const date = fs.find((f) => f.type === 'esriFieldTypeDate');
  const species = fs.find((f) => f.type === 'esriFieldTypeString' && SPECIES.test(label(f)) && !NOT_SPECIES.test(f.name));
  const groups = fs.filter((f) => f !== species && f.domain?.codedValues?.length > 1 && !/id$|transect|treatment|area|site|מזהה|חלקה/i.test(f.name)).slice(0, 2);
  const measures = fs.filter((f) => /Integer|Double|Single/.test(f.type) && MEASURE.test(label(f)) && !/code|orig|מקורי/i.test(label(f))).slice(0, 2);
  return { date, species, groups, measures, all: [date, species, ...groups, ...measures].filter(Boolean) };
}
const decode = (f, v) => f.domain?.codedValues?.find((c) => c.code === v)?.name ?? v;

// רשומות הבן של קבוצת רשומות אב. אם השירות חותך את התשובה, מפצלים את הקבוצה
async function children(ctx, L, rel, oids, fields) {
  const r = await ctx.j(`${L.url}/${L.lid}/queryRelatedRecords?objectIds=${oids.join(',')}&relationshipId=${rel.id}&outFields=${fields}&returnGeometry=false&f=json`);
  if (r.exceededTransferLimit && oids.length > 1) {
    const h = oids.length >> 1;
    return [...await children(ctx, L, rel, oids.slice(0, h), fields), ...await children(ctx, L, rel, oids.slice(h), fields)];
  }
  return (r.relatedRecordGroups || []).flatMap((g) => (g.relatedRecords || []).map((x) => ({ parent: g.objectId, a: x.attributes })));
}

// עובר על כל הרמות. לכל טבלה: הרשומות, והתאריך והביקור שכל רשומה יורשת מהרמות שמעליה
async function walk(ctx, L, getRelations, rel, parents, depth, out, seen, path = `${rel.tableId}`) {
  const parentL = L; // לשם הטבלה (המשתמש יכול לשנות אותו)
  const f = pick(rel.meta);
  const T = { url: L.url, lid: rel.tableId, meta: rel.meta };
  const rels = depth < DEPTH ? await getRelations(ctx, T).catch(() => []) : [];
  const oid = rel.meta.objectIdField || 'OBJECTID';
  const fields = [oid, ...f.all.map((x) => x.name)].join(',');
  const byOid = new Map(parents.map((p) => [p.oid, p]));
  const ids = [...byOid.keys()], batches = [];
  for (let i = 0; i < ids.length; i += 60) batches.push(ids.slice(i, i + 60));
  const rows = [];
  for (let i = 0; i < batches.length && seen.n < LIMIT; i += 4) {
    const got = (await Promise.all(batches.slice(i, i + 4).map((b) => children(ctx, L, rel, b, fields)))).flat();
    seen.n += got.length;
    got.forEach(({ parent, a }) => {
      const p = byOid.get(parent);
      // לרשומה עם תאריך משלה הוא קובע: ריבוע דגימה אחד מכיל תצפיות משנים רבות
      const own = f.date ? a[f.date.name] : null, date = own ?? p.date, id = a[oid] ?? a.OBJECTID;
      const visit = p.date != null && (own == null || day(own) === day(p.date)) ? p.visit : own == null ? null : depth === 1 ? `${rel.tableId}:${id}` : `${p.oid}@${day(own)}`;
      // root: הרשומה ברמה הראשונה שממנה הגיעו, כדי לעבור מתרשים לרשומות שמאחוריו
      rows.push({ oid: id, a, date, visit, root: p.root ?? `${rel.id}:${id}` });
    });
  }
  out.push({ rel, parentL, f, rows, depth, path });
  if (!rows.length) return;
  for (const c of rels) await walk(ctx, T, getRelations, c, rows, depth + 1, out, seen, `${path}/${c.tableId}`);
}

const locale = { he: 'he-IL', en: 'en-GB', ar: 'ar' }[lang];
const MONTHS = [...Array(12).keys()].map((m) => new Date(2024, m, 15).toLocaleDateString(locale, { month: 'short' }));
const MONTHS_LONG = [...Array(12).keys()].map((m) => new Date(2024, m, 15).toLocaleDateString(locale, { month: 'long' }));
const TOP = 7; // שורות בתרשים מוטות
const day = (v) => new Date(v).toLocaleDateString('he-IL');
const yearOf = (r) => new Date(r.date).getFullYear(), monthOf = (r) => new Date(r.date).getMonth();
const rootsOf = (rows) => new Set(rows.map((r) => r.root));
// באנגלית: כותרת אחת מכמה חלקים, אות גדולה רק בהתחלה
const phrase = (...parts) => { const s = parts.join(' '); return lang === 'en' ? s[0].toUpperCase() + s.slice(1).toLowerCase() : s; };
const low = (s) => (lang === 'en' ? s.toLowerCase() : s);
const best = (items) => items.reduce((a, b) => (b.v > a.v ? b : a));

// תרשימי הסיכום. כל תרשים: סוג, כותרת, "שורה תחתונה" לכרטיסון (hint + head) והפריטים שלו.
// לכל פריט: ערך, הסבר (tip) והרשומות שמאחוריו (roots)
function build(tables, tableName) {
  const relName = (x) => t(tableName(x)), alias = (f) => t(f.alias || f.name);
  const full = tables.filter((x) => x.rows.length);
  const kpis = full.map((x) => ({ v: num(x.rows.length), k: relName(x), data: true }));
  const charts = [], stats = [], byRoot = new Map();
  let span = null;
  const yearsIn = (x) => new Set(x.rows.filter((r) => r.date != null).map(yearOf)).size;
  const dated = full.reduce((a, x) => (yearsIn(x) > (a ? yearsIn(a) : 0) ? x : a), null); // הטבלה שמכסה הכי הרבה שנים
  if (dated) {
    const dates = dated.rows.map((r) => r.date).filter((d) => d != null);
    span = { from: day(Math.min(...dates)), to: day(Math.max(...dates)), years: new Set(dates.map((d) => new Date(d).getFullYear())).size };
  }
  // ניטור כמעט רציף: מציגים גם שנים בלי ניטור, כדי שהפערים ייראו. ניטור פעם בכמה שנים: רק שנות הניטור
  const years = (rows) => {
    const ys = [...new Set(rows.filter((r) => r.date != null).map(yearOf))].sort((a, b) => a - b);
    const n = ys.length ? ys.at(-1) - ys[0] + 1 : 0;
    return ys.length < 2 ? [] : n <= 25 && n <= ys.length * 1.6 ? [...Array(n).keys()].map((i) => ys[0] + i) : ys;
  };
  const timeCharts = (rows, value, unit, title) => {
    const withDate = rows.filter((r) => r.date != null), ys = years(withDate);
    const item = (k, list, label) => ({ k, v: value(list), label, roots: rootsOf(list), tip: `${num(value(list))} ${low(unit)} · ${num(new Set(list.map((r) => r.visit)).size)} ${t('ביקורים')}` });
    // רשומה אחת בכל מועד: אין מה להשוות, והתאריכים ממילא ברשימה
    if (Math.max(0, ...ys.map((y) => value(withDate.filter((r) => yearOf(r) === y)))) === 1) return;
    if (ys.length) {
      const items = ys.map((y) => item(ys.length > 8 ? `'${String(y).slice(2)}` : String(y), withDate.filter((r) => yearOf(r) === y), String(y)));
      charts.push({ kind: 'cols', title: phrase(title, t('לפי שנה')), hint: t('שנת שיא'), head: best(items).label, items });
    }
    const months = MONTHS.map((m, i) => item(m, withDate.filter((r) => monthOf(r) === i), MONTHS_LONG[i]));
    if (months.filter((m) => m.v).length > 1) charts.push({ kind: 'cols', title: phrase(title, t('לפי חודש, כל השנים')), hint: t('חודש שיא'), head: best(months).label, items: months });
    if (ys.length > 2 && months.filter((m) => m.v).length > 1) {
      const cells = [...ys].reverse().map((y) => ({ k: String(y), items: MONTHS.map((m, i) => item(m, withDate.filter((r) => yearOf(r) === y && monthOf(r) === i), `${MONTHS_LONG[i]} ${y}`)) }));
      charts.push({ kind: 'heat', title: phrase(title, t('לפי שנה וחודש')), hint: t('לוח הניטור'), head: `${num(ys.length)} × 12`, items: cells, cols: MONTHS });
    }
  };
  const barChart = (title, hint, groups, unit, opts = {}) => {
    const items = groups.map(([k, v, rows]) => ({ k, v, label: k, roots: rootsOf(rows), tip: `${num(v)} ${low(unit)}` })).sort((a, b) => b.v - a.v);
    if (items.length > 1) charts.push({ kind: 'bars', title, hint, head: items[0].k, items: items.slice(0, TOP), more: items.length - TOP, headData: true, ...opts });
  };
  const groupBy = (rows, key) => rows.reduce((m, r) => { const k = key(r); if (k != null && k !== '') (m.get(k) || m.set(k, []).get(k)).push(r); return m; }, new Map());

  // טבלאות עם שדה מין (מכל ענף). אם אין, מציגים את מספר הביקורים לפי זמן
  // שדה "מינים" ברמת ביניים (רשימה כטקסט) מדולג כשיש מתחתיו טבלה של מינים
  const withSpecies = full.filter((x) => x.f.species && !full.some((y) => y.f.species && y.depth > x.depth && y.path.startsWith(`${x.path}/`)));
  if (!withSpecies.length && dated) timeCharts(dated.rows, (l) => l.length, relName(dated), relName(dated));
  for (const x of withSpecies) {
    const name = (r) => { const v = r.a[x.f.species.name]; return v == null || v === '' ? null : decode(x.f.species, v); };
    const groups = groupBy(x.rows, name);
    if (!groups.size) continue;
    kpis.push({ v: num(groups.size), k: phrase(t('מינים שונים')) });
    x.rows.forEach((r) => { const n = name(r); if (n) (byRoot.get(r.root) || byRoot.set(r.root, new Set()).get(r.root)).add(n); });
    timeCharts(x.rows, (l) => new Set(l.map(name).filter(Boolean)).size, t('מינים'), withSpecies.length > 1 ? `${relName(x)}: ${t('מינים שונים')}` : t('מינים שונים'));
    // לכל מין: בכמה ביקורים נצפה
    barChart(t('המינים הנפוצים (מספר ביקורים)'), t('הנפוץ'), [...groups].map(([k, l]) => [k, new Set(l.map((r) => r.visit ?? r.oid)).size, l]), t('ביקורים'));
    // ביקור אחרון מעניין רק כשיש יותר ממועד אחד
    const last = x.rows.reduce((m, r) => Math.max(m, r.date ?? -Infinity), -Infinity);
    if (Number.isFinite(last) && x.rows.some((r) => r.date != null && day(r.date) !== day(last))) {
      const rows = x.rows.filter((r) => r.date != null && day(r.date) === day(last)), here = [...groupBy(rows, name).keys()];
      charts.push({ kind: 'chips', title: t('ביקור אחרון עם תצפיות'), hint: t('ביקור אחרון'), head: new Date(last).toLocaleDateString('he-IL', { day: 'numeric', month: 'numeric', year: '2-digit' }), items: here.map((k) => ({ k })), all: { label: day(last), tip: `${num(here.length)} ${low(t('מינים'))}`, roots: rootsOf(rows) } });
    }
  }
  const shownGroups = new Set(); // אותו שדה בכמה רמות מוצג פעם אחת
  for (const x of full) {
    for (const f of x.f.groups) {
      const title = alias(f);
      if (shownGroups.has(title)) continue;
      shownGroups.add(title);
      barChart(title, title, [...groupBy(x.rows, (r) => (r.a[f.name] == null ? null : decode(f, r.a[f.name])))].map(([k, l]) => [k, l.length, l]), t('רשומות'), { data: true });
    }
    for (const f of x.f.measures) {
      const rows = x.rows.filter((r) => r.a[f.name] != null);
      if (!rows.length) continue;
      const title = alias(f), sum = SUM.test(label(f)), how = t(sum ? 'סך הכול' : 'ממוצע');
      const agg = (list) => list.reduce((s, r) => s + Number(r.a[f.name]), 0) / (sum ? 1 : list.length || 1);
      const ys = years(rows);
      if (!ys.length) { stats.push({ k: title, v: num(agg(rows)), how }); continue; }
      const items = ys.map((y) => { const l = rows.filter((r) => r.date != null && yearOf(r) === y), v = Math.round(agg(l) * 10) / 10; return { k: ys.length > 8 ? `'${String(y).slice(2)}` : String(y), v, label: String(y), roots: rootsOf(l), tip: `${how} ${num(v)} · ${num(l.length)} ${t('מדידות')}` }; });
      charts.push({ kind: 'cols', title: `${title} (${how})`, hint: title, head: num(agg(rows)), items, data: true });
    }
  }
  if (stats.length) charts.push({ kind: 'stats', title: t('מדדים'), hint: stats[0].k, head: stats[0].v, items: stats, data: true });
  return { kpis, span, charts, byRoot, total: rootsOf(full.filter((x) => x.depth === 1).flatMap((x) => x.rows)).size };
}

// panel: לשונית הסיכום. מחזיר את המינים בכל רשומה ברמה הראשונה, או null כשאין מה לסכם
export async function addOverview(ctx, panel, L, rels, oid, { getRelations, relName }, onPick) {
  panel.innerHTML = `<div class="ov-load" role="status"><i></i><i></i><i></i><span>${t('מסכם את כל הרמות…')}</span></div>`;
  try {
    const out = [], seen = { n: 0 };
    for (const r of rels) await walk(ctx, L, getRelations, r, [{ oid, date: null, visit: null, root: null }], 1, out, seen);
    // מעט רשומות ברמה אחת: הרשימה עצמה מספיקה
    if (seen.n < 3) return null;
    const sum = build(out, (x) => relName(x.parentL || L, x.rel));
    drawOverview(panel, sum, onPick);
    if (seen.n >= LIMIT) panel.insertAdjacentHTML('beforeend', `<p class="ov-wait">${t('הסיכום חלקי בגלל כמות הנתונים.')}</p>`);
    return sum.byRoot;
  } catch (e) { console.warn('overview', e); return null; }
}
