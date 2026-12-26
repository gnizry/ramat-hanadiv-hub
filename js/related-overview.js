// "מבט על" בפופאפ: סיכום של כל הרמות שמתחת לישות (מועדי ניטור, תצפיות וכו') בלי לקדוח לתוכן.
// עובד לפי הקשרים והשדות של השירות. קוראים רק תאריך, שדות קטגוריה ומדדים, לא שמות אנשים והערות.
import { t } from './i18n.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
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
      const date = p.date ?? (f.date ? a[f.date.name] : null);
      rows.push({ oid: a[oid] ?? a.OBJECTID, a, date, visit: p.visit ?? (p.date == null && date != null ? `${rel.tableId}:${a[oid] ?? a.OBJECTID}` : null) });
    });
  }
  out.push({ rel, parentL, f, rows, depth, path });
  if (!rows.length) return;
  for (const c of rels) await walk(ctx, T, getRelations, c, rows, depth + 1, out, seen, `${path}/${c.tableId}`);
}

const count = (list, key) => list.reduce((m, x) => { const k = key(x); if (k != null && k !== '') m.set(k, (m.get(k) || 0) + 1); return m; }, new Map());
const kpi = (v, k) => `<div><b>${v}</b><small>${k}</small></div>`;
const columns = (title, items) => {
  const max = Math.max(...items.map((i) => i.v), 1);
  return `<h6>${title}</h6><div class="ov-cols" dir="ltr">${items.map((i) => `<div title="${esc(i.tip)}"><em>${i.v ? num(i.v) : ''}</em><i style="height:${Math.round((i.v / max) * 46)}px"></i><small>${esc(i.k)}</small></div>`).join('')}</div>`;
};
const bars = (title, items) => {
  const max = Math.max(...items.map((i) => i[1]), 1);
  return `<h6>${title}</h6><ul class="ov-bars">${items.map(([k, v]) => `<li><span data-i18n-skip>${esc(k)}</span><i><u style="width:${Math.max(2, (v / max) * 100)}%"></u></i><b>${num(v)}</b></li>`).join('')}</ul>`;
};
const MONTHS = [...'123456789', '10', '11', '12'];

// מחזיר את גוף הסיכום, ואת עיקרי הדברים לכותרת כשהוא מקופל
function render(tables, relName) {
  const day = (v) => new Date(v).toLocaleDateString('he-IL');
  const dated = tables.find((x) => x.rows.some((r) => r.date != null));
  const kpis = tables.filter((x) => x.rows.length).map((x) => kpi(num(x.rows.length), `<span data-i18n-skip>${esc(relName(x))}</span>`));
  let html = '', span = '', top = null;
  const hi = tables.filter((x) => x.rows.length).slice(0, 1).map((x) => `${num(x.rows.length)} <span data-i18n-skip>${esc(relName(x))}</span>`);
  if (dated) {
    const dates = dated.rows.map((r) => r.date).filter((d) => d != null);
    const years = count(dates, (d) => new Date(d).getFullYear());
    const [from, to] = [day(Math.min(...dates)), day(Math.max(...dates))];
    const [y1, y2] = [Math.min(...years.keys()), Math.max(...years.keys())];
    hi.push(`<bdi>${y1 === y2 ? y1 : `${y1}–${y2}`}</bdi>`);
    span = `<p class="ov-span"><bdi>${from}</bdi>${from === to ? '' : ` – <bdi>${to}</bdi>`} · ${t('שנות ניטור')}: ${num(years.size)}</p>`;
  }
  // טבלאות עם שדה מין (מכל ענף). אם אין, מציגים את מספר הביקורים לפי שנה
  // שדה "מינים" ברמת ביניים (רשימה כטקסט) מדולג כשיש מתחתיו טבלה של מינים
  const withSpecies = tables.filter((x) => x.f.species && x.rows.length && !tables.some((y) => y.f.species && y.rows.length && y.depth > x.depth && y.path.startsWith(`${x.path}/`)));
  const yearsOf = (rows) => [...new Set(rows.filter((r) => r.date != null).map((r) => new Date(r.date).getFullYear()))].sort();
  if (!withSpecies.length && dated) {
    const ys = yearsOf(dated.rows);
    if (ys.length > 1) html += columns(`<span data-i18n-skip>${esc(relName(dated))}</span> ${t('לפי שנה')}`, ys.map((y) => { const v = dated.rows.filter((r) => r.date != null && new Date(r.date).getFullYear() === y).length; return { k: String(y).slice(2), v, tip: `${y}: ${v}` }; }));
  }
  for (const x of withSpecies) {
    const name = (r) => { const v = r.a[x.f.species.name]; return v == null ? null : decode(x.f.species, v); };
    const all = count(x.rows, name);
    if (!all.size) continue;
    kpis.push(kpi(num(all.size), t('מינים שונים')));
    const first = !top;
    if (first) hi.splice(1, 0, `${num(all.size)} ${t('מינים שונים')}`);
    const distinct = (rows) => new Set(rows.map(name).filter(Boolean)).size;
    const ys = yearsOf(x.rows);
    if (ys.length > 1) html += columns(t('מינים שונים בכל שנה'), ys.map((y) => { const rows = x.rows.filter((r) => r.date != null && new Date(r.date).getFullYear() === y); const v = distinct(rows); return { k: String(y).slice(2), v, tip: `${y}: ${v} ${t('מינים')}, ${new Set(rows.map((r) => r.visit)).size} ${t('ביקורים')}` }; }));
    const months = MONTHS.map((m) => { const v = distinct(x.rows.filter((r) => r.date != null && new Date(r.date).getMonth() === m - 1)); return { k: m, v, tip: `${t('חודש')} ${m}: ${v} ${t('מינים')}` }; });
    if (months.filter((m) => m.v).length > 1) html += columns(t('עונתיות: מינים לפי חודש (כל השנים)'), months);
    // לכל מין: בכמה ביקורים נצפה
    const visits = new Map();
    x.rows.forEach((r) => { const k = name(r); if (k) (visits.get(k) || visits.set(k, new Set()).get(k)).add(r.visit ?? r.oid); });
    const common = [...visits].map(([k, s]) => [k, s.size]).sort((a, b) => b[1] - a[1]).slice(0, 5);
    if (first) top = common[0]?.[0];
    html += bars(t('המינים הנפוצים (מספר ביקורים)'), common);
    const last = Math.max(...x.rows.map((r) => r.date ?? -Infinity));
    // ביקור אחרון מעניין רק כשיש יותר ממועד אחד
    if (Number.isFinite(last) && x.rows.some((r) => r.date != null && day(r.date) !== day(last))) {
      const seen = [...new Set(x.rows.filter((r) => r.date != null && day(r.date) === day(last)).map(name).filter(Boolean))];
      html += `<p class="ov-last"><b>${t('ביקור אחרון עם תצפיות')}</b> <bdi>${day(last)}</bdi> · ${t('מינים')}: ${num(seen.length)}<small data-i18n-skip>${esc(seen.slice(0, 8).join(', '))}${seen.length > 8 ? '…' : ''}</small></p>`;
    }
  }
  const shownGroups = new Set(); // אותו שדה בכמה רמות מוצג פעם אחת
  for (const x of tables.filter((y) => y.rows.length)) {
    for (const f of x.f.groups) {
      const items = [...count(x.rows, (r) => (r.a[f.name] == null ? null : decode(f, r.a[f.name])))].sort((a, b) => b[1] - a[1]).slice(0, 5);
      if (shownGroups.has(f.alias || f.name)) continue;
      shownGroups.add(f.alias || f.name);
      if (items.length > 1) html += bars(`<span data-i18n-skip>${esc(f.alias || f.name)}</span>`, items);
    }
    for (const f of x.f.measures) {
      const rows = x.rows.filter((r) => r.a[f.name] != null);
      if (!rows.length) continue;
      const sum = SUM.test(label(f));
      const agg = (list) => list.reduce((s, r) => s + Number(r.a[f.name]), 0) / (sum ? 1 : list.length);
      const ys = yearsOf(rows);
      const title = `<span data-i18n-skip>${esc(f.alias || f.name)}</span> · ${t(sum ? 'סך הכול' : 'ממוצע')} ${num(agg(rows))}`;
      html += ys.length > 1
        ? columns(title, ys.map((y) => { const v = Math.round(agg(rows.filter((r) => r.date != null && new Date(r.date).getFullYear() === y))); return { k: String(y).slice(2), v, tip: `${y}: ${v}` }; }))
        : `<h6>${title}</h6>`;
    }
  }
  if (top) hi.push(`${t('הנפוץ')}: <span data-i18n-skip>${esc(top)}</span>`);
  return { body: `<div class="ov-kpis">${kpis.join('')}</div>${span}${html}`, highlights: hi.join(' · ') };
}

// host: המקום בפופאפ. rels: הקשרים של הישות
export async function addOverview(ctx, host, L, rels, oid, { getRelations, relName }, after) {
  const el = document.createElement('details');
  el.className = 'rh-ov'; el.open = true;
  el.innerHTML = `<summary><span class="ov-head"><b>${t('מבט על')}</b><small class="ov-hi"></small></span></summary><div class="ov-body"><p class="ov-wait">${t('מסכם את כל הרמות…')}</p></div>`;
  host.prepend(el);
  try {
    const out = [], seen = { n: 0 };
    for (const r of rels) await walk(ctx, L, getRelations, r, [{ oid, date: null, visit: null }], 1, out, seen);
    // מעט רשומות ברמה אחת: הרשימה עצמה מספיקה
    if (seen.n < 3) { el.remove(); return; }
    const { body, highlights } = render(out, (x) => relName(x.parentL || L, x.rel));
    el.querySelector('.ov-hi').innerHTML = highlights;
    el.querySelector('.ov-body').innerHTML = body + (seen.n >= LIMIT ? `<p class="ov-wait">${t('הסיכום חלקי בגלל כמות הנתונים.')}</p>` : '');
    after?.();
  } catch (e) { console.warn('overview', e); el.remove(); }
}
