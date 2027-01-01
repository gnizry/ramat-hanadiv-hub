// "מבט על" בפופאפ: סיכום של כל הרמות שמתחת לישות (מועדי ניטור, תצפיות וכו') בלי לקדוח לתוכן.
// עובד לפי הקשרים והשדות של השירות. קוראים רק תאריך, שדות קטגוריה ומדדים, לא שמות אנשים והערות.
import { t, lang } from './i18n.js';
import { drawOverview } from './overview-view.js';

const num = (v) => v.toLocaleString('he-IL', { maximumFractionDigits: 1 });
const DEPTH = 3, LIMIT = 40000;
export const NEVER = /surveyor|inspector|reporter|contact|בודק|איש קשר|botanist|technician|observer|user\b|user$|receiver|gnss|position ?source|creator|editor|comment|note|descri|remark|phone|mail|owner|created|edit_?date|creationdate|editdate|הערות|סוקר|מנטר|בוטנאי|טכנאי|מדווח|תיאור/i;
const SPECIES = /species|taxon|spicies|sp$|גיאופיט|מין|מיני|צמח/i; // שדה המין
const NOT_SPECIES = /checked|age$|stage|phase|maturity|wealth|^(rare|neutrophil)species|lifeform|category|richness|latin|genus|only|group|family|year|month|sort|code|treatment|site|נקודה|חתך|חלקה/i;
const MEASURE = /percent|quantity|height|perimeter|count|numberof|אחוז|כמות|גובה|היקף|צפיפות|מספר (דבורים|גזעים|פרטים)/i;
const SUM = /quantity|כמות|מספר (דבורים|פרטים)/i; // מדד שמסכמים; שאר המדדים בממוצע
const label = (f) => `${f.name} ${f.alias || ''}`;

// השדות שמעניינים בטבלה
export function pick(meta) {
  const fs = (meta.fields || []).filter((f) => !NEVER.test(label(f)) && !/Geometry|GUID|GlobalID|OID/.test(f.type));
  const date = fs.find((f) => f.type === 'esriFieldTypeDate');
  const species = fs.find((f) => f.type === 'esriFieldTypeString' && SPECIES.test(label(f)) && !NOT_SPECIES.test(f.name));
  const groups = fs.filter((f) => f !== species && f.domain?.codedValues?.length > 1 && !/id$|transect|treatment|area|site|מזהה|חלקה/i.test(f.name)).slice(0, 2);
  const measures = fs.filter((f) => /Integer|Double|Single/.test(f.type) && MEASURE.test(label(f)) && !/code|orig|מקורי/i.test(label(f))).slice(0, 2);
  return { date, species, groups, measures, all: [date, species, ...groups, ...measures].filter(Boolean) };
}
export const decode = (f, v) => f.domain?.codedValues?.find((c) => c.code === v)?.name ?? v;

// רשומות הבן של קבוצת רשומות אב. אם השירות חותך את התשובה, מפצלים את הקבוצה
export async function children(ctx, L, rel, oids, fields) {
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
      rows.push({ oid: id, up: p.oid, path, a, date, visit, root: p.root ?? `${rel.id}:${id}` });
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
export const day = (v) => new Date(v).toLocaleDateString('he-IL');
const yearOf = (r) => new Date(r.date).getFullYear(), monthOf = (r) => new Date(r.date).getMonth();
// שורה שמסכמת כמה רשומות (טבלאות ענק מגיעות מהשרת מסוכמות) נושאת את מספרן ב-n
const size = (rows) => rows.reduce((s, r) => s + (r.n || 1), 0);
const rootsOf = (rows) => new Set(rows.map((r) => r.root).filter((x) => x != null));
// באנגלית: כותרת אחת מכמה חלקים, אות גדולה רק בהתחלה
const phrase = (...parts) => { const s = parts.join(' '); return lang === 'en' ? s[0].toUpperCase() + s.slice(1).toLowerCase() : s; };
const low = (s) => (lang === 'en' ? s.toLowerCase() : s);
const best = (items) => items.reduce((a, b) => (b.v > a.v ? b : a));

// תרשימי הסיכום. כל תרשים: סוג, כותרת, "שורה תחתונה" לכרטיסון (hint + head) והפריטים שלו.
// לכל פריט: ערך, הסבר (tip) והרשומות שמאחוריו (roots)
// extra: תוספות לסיכום של שכבה שלמה (js/layer-overview.js): compare = הישויות להשוואה, more = תרשימים נוספים, kpis = מספרים נוספים
export function build(tables, tableName, extra = {}) {
  const relName = (x) => t(tableName(x)), alias = (f) => t(f.alias || f.name);
  const full = tables.filter((x) => x.rows.length);
  const kpis = full.filter((x) => !x.self || x.rows.length > 1).map((x) => ({ v: num(size(x.rows)), k: relName(x), data: true }));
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
    const visits = (list) => { const n = new Set(list.map((r) => r.visit).filter((x) => x != null)).size; return n ? ` · ${num(n)} ${t('ביקורים')}` : ''; };
    const item = (k, list, label) => ({ k, v: value(list), label, roots: rootsOf(list), recs: list, tip: `${num(value(list))} ${low(unit)}${visits(list)}` });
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
    const items = groups.map(([k, v, rows]) => ({ k, v, label: k, roots: rootsOf(rows), recs: rows, tip: `${num(v)} ${low(unit)}` })).sort((a, b) => b.v - a.v);
    if (items.length > 1) charts.push({ kind: 'bars', title, hint, head: items[0].k, items: items.slice(0, TOP), more: items.length - TOP, headData: true, ...opts });
  };
  const groupBy = (rows, key) => rows.reduce((m, r) => { const k = key(r); if (k != null && k !== '') (m.get(k) || m.set(k, []).get(k)).push(r); return m; }, new Map());

  // השוואה בין הישויות של השכבה: מגוון המינים בכל תחנה, והיכן נמצא כל אחד מהמינים הנפוצים
  const placeChart = (title, hint, values, unit) => {
    const items = values.map((c) => ({ k: c.short, label: c.title, v: c.v, roots: new Set([c.key]), tip: `${num(c.v)} ${low(unit)}` }));
    if (items.filter((i) => i.v).length < 2) return;
    // שמות קצרים (מספרי תחנות) כעמודות לפי הסדר, ושמות ארוכים כשורות מהגבוה לנמוך
    if (items.length <= 24 && items.every((i) => i.k.length <= 4)) charts.push({ kind: 'cols', title, hint, head: best(items).label, items: items.sort((a, b) => a.k.localeCompare(b.k, 'he', { numeric: true })), headData: true });
    else { items.forEach((i) => { i.k = i.label; }); items.sort((a, b) => b.v - a.v); charts.push({ kind: 'bars', title, hint, head: items[0].k, items: items.slice(0, TOP), more: items.length - TOP, headData: true }); }
  };
  const compareSpecies = (x, name, groups, seenIn, unit) => {
    const at = groupBy(x.rows, (r) => r.root), places = extra.compare.filter((c) => at.has(c.key));
    if (places.length < 2) return;
    placeChart(t('מינים שונים בכל מקום'), t('הכי מגוון'), places.map((c) => ({ ...c, v: new Set(at.get(c.key).map(name).filter(Boolean)).size })), t('מינים'));
    if (places.length > 20) return;
    const cols = places.sort((a, b) => a.short.localeCompare(b.short, 'he', { numeric: true }));
    const top = [...groups].map(([k, l]) => ({ k, l, v: seenIn(l) })).sort((a, b) => b.v - a.v).slice(0, 10);
    charts.push({ kind: 'heat', wide: true, title: t('היכן נמצא כל מין'), hint: t('מינים ומקומות'), head: `${num(top.length)} × ${num(cols.length)}`, cols: cols.map((c) => c.short), colsData: true,
      items: top.map((s) => { const here = groupBy(s.l, (r) => r.root); return { k: s.k, items: cols.map((c) => { const l = here.get(c.key) || [], v = l.length ? seenIn(l) : 0; return { v, label: `${s.k}, ${c.title}`, roots: new Set([c.key]), tip: `${num(v)} ${low(unit)}` }; }) }; }) });
  };

  // טבלאות עם שדה מין (מכל ענף). אם אין, מציגים את מספר הביקורים לפי זמן
  // שדה "מינים" ברמת ביניים (רשימה כטקסט) מדולג כשיש מתחתיו טבלה של מינים
  const withSpecies = full.filter((x) => x.f.species && !full.some((y) => y.f.species && y.depth > x.depth && y.path.startsWith(`${x.path}/`)));
  if (!withSpecies.length && dated) timeCharts(dated.rows, size, relName(dated), relName(dated));
  for (const x of withSpecies) {
    const name = (r) => { const v = r.a[x.f.species.name]; const s = v == null || v === '' ? null : decode(x.f.species, v); return /^survey (start|end)/i.test(s) ? null : s; }; // תחילת סקר וסופו אינם מין
    const groups = groupBy(x.rows, name);
    if (!groups.size) continue;
    if (groups.size > 1 || !extra.compare) kpis.push({ v: num(groups.size), k: phrase(t('מינים שונים')) });
    x.rows.forEach((r) => { const n = name(r); if (n) (byRoot.get(r.root) || byRoot.set(r.root, new Set()).get(r.root)).add(n); });
    timeCharts(x.rows, (l) => new Set(l.map(name).filter(Boolean)).size, t('מינים'), withSpecies.length > 1 ? `${relName(x)}: ${t('מינים שונים')}` : t('מינים שונים'));
    // לכל מין: בכמה ביקורים נצפה
    const summed = x.rows.some((r) => r.n), byVisit = !summed && x.rows.some((r) => r.visit != null);
    const seenIn = (l) => (byVisit ? new Set(l.map((r) => r.visit ?? r.oid)).size : size(l));
    barChart(byVisit ? t('המינים הנפוצים (מספר ביקורים)') : t('המינים הנפוצים (מספר תצפיות)'), t('הנפוץ'), [...groups].map(([k, l]) => [k, seenIn(l), l]), byVisit ? t('ביקורים') : t('תצפיות'));
    if (extra.compare) compareSpecies(x, name, groups, seenIn, byVisit ? t('ביקורים') : t('תצפיות'));
    // ביקור אחרון מעניין רק כשיש יותר ממועד אחד
    const last = x.rows.reduce((m, r) => Math.max(m, r.date ?? -Infinity), -Infinity);
    if (!summed && Number.isFinite(last) && x.rows.some((r) => r.date != null && day(r.date) !== day(last))) {
      const rows = x.rows.filter((r) => r.date != null && day(r.date) === day(last)), here = [...groupBy(rows, name).keys()];
      charts.push({ kind: 'chips', title: t('ביקור אחרון עם תצפיות'), hint: t('ביקור אחרון'), head: new Date(last).toLocaleDateString('he-IL', { day: 'numeric', month: 'numeric', year: '2-digit' }), items: here.map((k) => ({ k })), all: { label: day(last), tip: `${num(here.length)} ${low(t('מינים'))}`, roots: rootsOf(rows), recs: rows } });
    }
  }
  // כמה פעמים ניטרו בכל מקום
  const rounds = extra.compare && full.find((x) => x.depth === 1 && x.rows.some((r) => r.date != null));
  if (rounds) { const at = groupBy(rounds.rows, (r) => r.root); placeChart(`${relName(rounds)}: ${t('השוואה בין מקומות')}`, relName(rounds), extra.compare.map((c) => ({ ...c, v: size(at.get(c.key) || []) })), t('רשומות')); }
  const shownGroups = new Set(); // אותו שדה בכמה רמות מוצג פעם אחת
  for (const x of full) {
    for (const f of x.f.groups) {
      const title = alias(f);
      if (shownGroups.has(title)) continue;
      shownGroups.add(title);
      barChart(title, title, [...groupBy(x.rows, (r) => { const v = r.a[f.name]; return v == null || !String(v).trim() ? null : decode(f, v); })].map(([k, l]) => [k, size(l), l]), t('רשומות'), { data: true });
    }
    for (const f of x.f.measures) {
      const rows = x.rows.filter((r) => r.a[f.name] != null);
      if (!rows.length) continue;
      const title = alias(f), sum = SUM.test(label(f)), how = t(sum ? 'סך הכול' : 'ממוצע');
      const agg = (list) => list.reduce((s, r) => s + Number(r.a[f.name]), 0) / (sum ? 1 : list.length || 1);
      const ys = years(rows);
      if (!ys.length) { stats.push({ k: title, v: num(agg(rows)), how }); continue; }
      const items = ys.map((y) => { const l = rows.filter((r) => r.date != null && yearOf(r) === y), v = Math.round(agg(l) * 10) / 10; return { k: ys.length > 8 ? `'${String(y).slice(2)}` : String(y), v, label: String(y), roots: rootsOf(l), recs: l, tip: `${how} ${num(v)} · ${num(l.length)} ${t('מדידות')}` }; });
      charts.push({ kind: 'cols', title: `${title} (${how})`, hint: title, head: num(agg(rows)), items, data: true });
    }
  }
  charts.push(...(extra.more || []));
  if (stats.length) charts.push({ kind: 'stats', title: t('מדדים'), hint: stats[0].k, head: stats[0].v, items: stats, data: true });
  kpis.push(...(extra.kpis || []));
  return { kpis, span, spanUnit: extra.spanUnit, charts, byRoot, total: extra.total ?? rootsOf(full.filter((x) => x.depth === 1).flatMap((x) => x.rows)).size };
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
    drawOverview(panel, sum, onPick, { deep: true });
    if (seen.n >= LIMIT) panel.insertAdjacentHTML('beforeend', `<p class="ov-wait">${t('הסיכום חלקי בגלל כמות הנתונים.')}</p>`);
    sum.byRoot.tables = out; // כל הטבלאות שמתחת לישות, ללשוניות של הרמות העמוקות
    return sum.byRoot;
  } catch (e) { console.warn('overview', e); return null; }
}
