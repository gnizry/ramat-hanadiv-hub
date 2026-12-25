// הניתוחים מההרצאה של ד"ר ליאת הדר (כנס הניטור, מרץ 2024): שאלות המחקר, עושר ומגוון ברמת החתך,
// השפעת האתר מול השפעת הטיפול על הרכב המינים, התמדה ושכיחות. הכול מחושב מ-data/herb.json.
import { t } from './i18n.js';
import { esc } from './own-common.js';
import { bars, scatter, legend } from './charts.js';
import { info } from './explain.js';

export const TALK = 'https://www.ramat-hanadiv.org.il/mehkarim/lter-conference/';
export const HAB_COLOR = { Garrigue: '#257de0', Cabara: '#f47230', FuelBreak: '#00b894', Pines: '#e09a00', Cypress: '#c45aa0' };
const mean = (a) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : null);
const sd = (a) => { if (a.length < 2) return 0; const m = mean(a); return Math.sqrt(a.reduce((s, v) => s + (v - m) ** 2, 0) / (a.length - 1)); };
const tally = (list) => { const c = new Map(); list.forEach((v) => v.list.forEach((s) => c.set(s, (c.get(s) || 0) + 1))); return c; };

// מרחק Bray-Curtis בין שתי חברות, לפי שכיחות כל מין בריבועים
export function bray(a, b) {
  let diff = 0, sum = 0;
  new Set([...a.keys(), ...b.keys()]).forEach((k) => { const x = a.get(k) || 0, y = b.get(k) || 0; diff += Math.abs(x - y); sum += x + y; });
  return sum ? diff / sum : 0;
}

// PCoA: שני הצירים הראשונים של מטריצת המרחקים (איטרציית חזקה)
export function pcoa(dist) {
  const n = dist.length;
  const sq = dist.map((r) => r.map((d) => d * d));
  const rm = sq.map(mean), all = mean(rm);
  const B = sq.map((r, i) => r.map((v, j) => -0.5 * (v - rm[i] - rm[j] + all)));
  const axes = [];
  for (let k = 0; k < 2; k++) {
    let v = Array.from({ length: n }, (_, i) => Math.cos(i * (k + 1.7)) + 0.01), val = 0;
    for (let it = 0; it < 300; it++) {
      const w = B.map((r) => r.reduce((s, b, j) => s + b * v[j], 0));
      val = Math.hypot(...w) || 1;
      v = w.map((x) => x / val);
    }
    axes.push(v.map((x) => x * Math.sqrt(val)));
    B.forEach((r, i) => r.forEach((_, j) => { r[j] -= val * v[i] * v[j]; }));
  }
  return axes;
}

export function research({ D, visits, sp, TREAT, HABITAT, TREAT_COLOR, num }) {
  const { plots, years } = D;
  const cell = plots.map(() => years.map(() => []));
  visits.forEach((v) => cell[v.p][v.y].push(v));
  const habKeys = Object.keys(HAB_COLOR).filter((k) => plots.some((p) => p.habitat === k));
  const inHab = (h) => plots.map((_, i) => i).filter((i) => plots[i].habitat === h);
  const controlOf = (h) => inHab(h).find((i) => plots[i].treatment === 'Control');
  const treatName = (i) => t(TREAT[plots[i].treatment]);

  // --- מדדים לכל חלקה ושנה: ממוצע וסטיית תקן בין ששת החתכים ---
  const perTransect = (f) => cell.map((row) => row.map((list) => {
    if (!list.length) return null;
    const by = new Map(); list.forEach((v) => (by.get(v.t) || by.set(v.t, []).get(v.t)).push(v));
    const vals = [...by.values()].map(f);
    return { v: mean(vals), sd: sd(vals) };
  }));
  const shares = (list) => { const c = [...tally(list).values()]; const n = c.reduce((s, v) => s + v, 0) || 1; return c.map((v) => v / n); };
  const METRICS = {
    transect: { label: 'מינים בחתך', digits: 0, data: () => perTransect((l) => tally(l).size) },
    shannon: { label: 'מדד Shannon', digits: 2, data: () => perTransect((l) => -shares(l).reduce((s, p) => s + p * Math.log(p), 0)) },
    simpson: { label: 'מדד Simpson', digits: 3, data: () => perTransect((l) => 1 - shares(l).reduce((s, p) => s + p * p, 0)) },
    quad: { label: 'מינים לריבוע', digits: 1, data: () => cell.map((row) => row.map((l) => (l.length ? { v: mean(l.map((v) => v.list.length)), sd: sd(l.map((v) => v.list.length)) } : null))) },
    plot: { label: 'מינים בחלקה כולה', digits: 0, data: () => cell.map((row) => row.map((l) => (l.length ? { v: tally(l).size } : null))) },
  };

  // --- טיפול מול ביקורת, לפי מדד נבחר ---
  function treatment(metric) {
    const m = METRICS[metric] || METRICS.transect, data = m.data();
    const cards = habKeys.map((h) => {
      const ids = inHab(h).sort((a, b) => (plots[a].treatment === 'Control' ? -1 : plots[b].treatment === 'Control' ? 1 : 0));
      const base = controlOf(h) ?? ids.find((i) => plots[i].treatment === 'CattleGrazing');
      const ys = years.map((_, y) => y).filter((y) => ids.filter((i) => data[i][y]).length > 1);
      const facts = ids.filter((i) => i !== base).map((i) => {
        const diffs = years.map((_, y) => y).filter((y) => data[i][y] && data[base][y]).map((y) => data[i][y].v - data[base][y].v);
        const d = mean(diffs);
        return `<li><button type="button" data-go="p:${i}"><i style="background:${TREAT_COLOR[plots[i].treatment]}"></i>${treatName(i)}</button> <b><bdi dir="ltr">${d > 0 ? '+' : ''}${num(d, m.digits || 1)}</bdi></b> <span>${t('גבוה יותר בשנים:')} <bdi dir="ltr">${diffs.filter((x) => x > 0).length}/${diffs.length}</bdi></span></li>`;
      }).join('');
      return `<article class="ov-hab"><h3>${t(HABITAT[h])}</h3><p class="db-note">${t(controlOf(h) === undefined ? 'אין חלקת ביקורת. ההשוואה מול רעיית בקר.' : 'ההשוואה מול חלקת הביקורת.')}</p><ul>${facts}</ul>${bars(ys.map((y) => String(years[y])), ids.map((i) => ({ name: treatName(i), color: TREAT_COLOR[plots[i].treatment], values: ys.map((y) => data[i][y]?.v ?? null), errors: ys.map((y) => data[i][y]?.sd ?? 0) })), { digits: m.digits })}</article>`;
    }).join('');
    return `<section class="db-card"><header><h2>${t('טיפול מול ביקורת, בכל בית גידול')}${info('hbErrors')}</h2><div class="db-seg hb-metric">${Object.entries(METRICS).map(([k, x]) => `<button type="button" data-metric="${k}" aria-pressed="${x === m}">${t(x.label)}</button>`).join('')}</div></header>
      <p class="db-note"><b>${t(m.label)}</b>${info(`m${Object.keys(METRICS).find((k) => METRICS[k] === m).replace(/^./, (c) => c.toUpperCase())}`)}</p>
      <p class="db-note"><span>${t('עמודה: ממוצע ששת החתכים בחלקה. קו: סטיית תקן בין החתכים (במדד לחלקה כולה אין). לא נערך כאן מבחן מובהקות.')}</span></p><div class="ov-habs hb-2col">${cards}</div></section>`;
  }

  // --- עושר ברמת החלקה: כל השנים בטבלה אחת ---
  function plotTable() {
    const order = habKeys.flatMap(inHab);
    const data = METRICS.plot.data();
    const rows = years.map((yr, y) => {
      const max = Math.max(...order.map((i) => data[i][y]?.v || 0));
      return `<tr><th>${yr}</th>${order.map((i) => (data[i][y] ? `<td class="${data[i][y].v === max ? 'is-max' : ''}">${num(data[i][y].v)}</td>` : '<td></td>')).join('')}</tr>`;
    }).join('');
    return `<section class="db-card"><header><h2>${t('עושר המינים בחלקה כולה (כ-3.5 דונם)')}</h2></header><p class="db-note">${t('מודגש: הערך הגבוה ביותר באותה שנה.')}</p>
      <div class="ch-scroll"><table class="ov-table hb-rich"><thead><tr><th rowspan="2"></th>${habKeys.map((h) => `<th colspan="${inHab(h).length}">${t(HABITAT[h])}</th>`).join('')}</tr><tr>${order.map((i) => `<th>${treatName(i)}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div></section>`;
  }

  // --- הטרוגניות מרחבית: כמה מינים יש בכל ריבוע ---
  function hetero() {
    const BIN = 3, TOP = 30;
    const bins = Array.from({ length: TOP / BIN + 1 }, (_, k) => (k === TOP / BIN ? `${TOP}+` : `${k * BIN}–${k * BIN + BIN - 1}`));
    const cards = habKeys.map((h) => {
      const series = inHab(h).map((i) => {
        const list = cell[i].flat(), counts = bins.map(() => 0);
        list.forEach((v) => { counts[Math.min(bins.length - 1, Math.floor(v.list.length / BIN))]++; });
        return { name: treatName(i), color: TREAT_COLOR[plots[i].treatment], values: counts.map((c) => (100 * c) / list.length) };
      });
      return `<article class="ov-hab"><h3>${t(HABITAT[h])}</h3>${bars(bins, series, { digits: 0, unit: '%' })}</article>`;
    }).join('');
    return `<section class="db-card"><header><h2>${t('הטרוגניות במרחב: כמה מינים בריבוע')}${info('hbHetero')}</h2></header><p class="db-note">${t('אחוז הריבועים (כל השנים) לפי מספר המינים שבהם. התפלגות רחבה יותר: מרחב מגוון יותר.')}</p><div class="ov-habs hb-2col">${cards}</div></section>`;
  }

  // --- האתר מול הטיפול: כל נקודה היא חלקה בשנה אחת ---
  const points = plots.flatMap((p, i) => years.map((_, y) => (cell[i][y].length ? { i, y, f: new Map([...tally(cell[i][y])].map(([s, c]) => [s, c / cell[i][y].length])) } : null)).filter(Boolean));
  const dist = points.map((a) => points.map((b) => bray(a.f, b.f)));
  const [ax, ay] = pcoa(dist);
  const pairMean = (ok) => mean(points.flatMap((a, k) => points.slice(k + 1).map((b, j) => (ok(a, b) ? dist[k][k + 1 + j] : null)).filter((v) => v !== null)));
  const hab = (a) => plots[a.i].habitat;
  const gap = {
    habitat: pairMean((a, b) => a.y === b.y && hab(a) !== hab(b)),
    treat: pairMean((a, b) => a.y === b.y && hab(a) === hab(b) && a.i !== b.i),
    year: pairMean((a, b) => a.i === b.i),
  };
  function composition(picked) {
    const chosen = picked === null ? null : Number(picked);
    const dots = points.map((q, k) => ({ x: ax[k], y: ay[k], color: HAB_COLOR[hab(q)], hollow: plots[q.i].treatment === 'Control', dim: chosen !== null && q.i !== chosen, tip: `${t(plots[q.i].name)} · ${years[q.y]}`, label: chosen === q.i ? String(years[q.y]).slice(2) : '' }));
    const path = chosen === null ? [] : points.map((q, k) => (q.i === chosen ? [ax[k], ay[k]] : null)).filter(Boolean);
    const tags = habKeys.map((h) => { const ks = points.map((q, k) => (hab(q) === h ? k : -1)).filter((k) => k >= 0); return { text: t(HABITAT[h]), x: mean(ks.map((k) => ax[k])), y: mean(ks.map((k) => ay[k])) }; });
    const gaps = [['בין בתי גידול, באותה שנה', gap.habitat], ['בין טיפולים באותו בית גידול, באותה שנה', gap.treat], ['בין שנים, באותה חלקה', gap.year]];
    return `<section class="db-card"><header><h2>${t('מה קובע את הרכב המינים: האתר או הטיפול?')}${info('hbComp')}</h2></header>
      <p class="db-note">${t('כל נקודה היא חלקה בשנה אחת. ככל שהנקודות קרובות, הרכב המינים דומה יותר. עיגול חלול: ביקורת.')}</p>
      <div class="hb-comp"><div>${scatter(dots, { path, tags: chosen === null ? tags : [] })}${legend(habKeys.map((h) => ({ label: t(HABITAT[h]), color: HAB_COLOR[h] })))}</div>
      <div><h3>${t('כמה שונה ההרכב (0 זהה, 100 שונה לגמרי)')}</h3>
      <ul class="hb-gaps">${gaps.map(([l, v]) => `<li><span>${t(l)}</span><i><em style="width:${100 * v}%"></em></i><b>${num(100 * v)}</b></li>`).join('')}</ul>
      <label class="hb-traj">${t('מסלול של חלקה לאורך השנים')}<select data-traj><option value="">${t('כל החלקות')}</option>${plots.map((p, i) => `<option value="${i}"${i === chosen ? ' selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>
      <p class="db-note">${t('מפה דו-ממדית (PCoA) של מרחקי Bray-Curtis. בהרצאה הוצגה שיטה קרובה (NMDS), והתמונה דומה.')}</p></div></div></section>`;
  }

  // --- התמדה: אילו מינים חוזרים משנה לשנה ---
  const yearSets = years.map((_, y) => new Set(plots.flatMap((_, i) => cell[i][y].flatMap((v) => v.list))));
  const kept = yearSets.slice(1).map((s, k) => { const prev = yearSets[k]; const both = [...prev].filter((x) => s.has(x)).length; return { both, pct: (100 * both) / prev.size }; });
  const always = [...yearSets[0]].filter((x) => yearSets.every((s) => s.has(x))).length;
  const range = [Math.floor(Math.min(...kept.map((k) => k.pct))), Math.round(Math.max(...kept.map((k) => k.pct)))];
  function persistence() {
    const xs = years.map(String);
    return `<section class="db-card"><header><h2>${t('התמדה: אותם מינים משנה לשנה?')}${info('hbPersist')}</h2></header>
      <p class="db-note"><span>${t('מינים שנרשמו בכל סקר, וכמה מהם נרשמו גם בסקר הקודם.')}</span> <span>${t('מינים שנרשמו בכל הסקרים:')}</span> <bdi dir="ltr">${num(always)} / ${num(sp.length)}</bdi>. <span>${t('מין שלא נרשם בסקר לא בהכרח נעלם מהשטח.')}</span></p>
      ${bars(xs, [{ name: t('מינים בסקר'), color: '#257de0', values: yearSets.map((s) => s.size) }, { name: t('גם בסקר הקודם'), color: '#f47230', values: [null, ...kept.map((k) => k.both)] }], { digits: 0, wide: true })}</section>`;
  }

  // --- שכיחות: הרבה מינים נדירים, מעט נפוצים ---
  const total = tally(visits);
  const freq = [...total.values()];
  function distribution() {
    const groups = [['בריבוע אחד בלבד', (n) => n === 1], ['2–10', (n) => n > 1 && n <= 10], ['11–99', (n) => n > 10 && n < 100], ['100 ומעלה', (n) => n >= 100]];
    const top = [...total].sort((a, b) => b[1] - a[1]).slice(0, 10);
    return `<section class="db-card"><header><h2>${t('כמה שכיח כל מין')}${info('hbFreq')}</h2></header><p class="db-note">${t('מספר המינים לפי מספר ההופעות בריבועים, בכל שנות הניטור.')}</p>
      <div class="hb-freq"><ul class="hb-gaps">${groups.map(([l, ok]) => { const n = freq.filter(ok).length; return `<li><span>${t(l)}</span><i><em style="width:${(100 * n) / freq.length}%"></em></i><b>${num(n)}</b></li>`; }).join('')}</ul>
      <ol class="hb-top">${top.map(([s, n]) => `<li><button type="button" data-go="sp:${s}" data-i18n-skip>${esc(sp[s].name)}</button> <b>${num(n)}</b></li>`).join('')}</ol></div></section>`;
  }

  // --- שאלות המחקר, התשובות מההרצאה, והמספר העדכני מהנתונים ---
  function questions() {
    const n = (v) => `<bdi dir="ltr">${num(v)}</bdi>`;
    const cards = [
      ['מה משפיע יותר על הרכב הצומח?', 'האתר משפיע יותר מממשק הרעייה. לכל בית גידול הרכב מינים אופייני.', `${t('שוני בהרכב בין בתי גידול:')} ${n(100 * gap.habitat)}. ${t('בין טיפולים באותו בית גידול:')} ${n(100 * gap.treat)}.`, 'composition'],
      ['האם עושר ומגוון מינים מתאימים ככלי לניהול?', 'לא. המערכת עמידה מאוד לשינוי במדדים האלה. ככלל העושר בחתך גבוה יותר ברעייה, אבל בחורשת הברושים ההשפעה שלילית ובגריגה לא נמצאה השפעה.', t('ההשוואה בכל בית גידול, לפי חמישה מדדים.'), 'treatment'],
      ['אפשר לשמר הרכב קבוע? והאם לדאוג לכל מין שנעלם?', 'יש תחלופה רבה ולא כיוונית, ולכן הרכב קבוע אינו יעד. מין שנעלם מהסקר לא בהכרח נעלם מהשטח.', `${t('מינים שחוזרים בסקר הבא:')} <bdi dir="ltr">${range[0]}%–${range[1]}%</bdi>. ${t('מינים שנרשמו בכל הסקרים:')} ${n(always)}.`, 'trends'],
      ['אז מה לשמר?', 'הרכב חברה בטווח הארוך, והטרוגניות במרחב שמאפשרת אותו, בין השאר באמצעות רעייה.', t('התפלגות מספר המינים בריבוע בכל חלקה.'), 'treatment'],
    ];
    return `<section class="db-card hb-asks"><header><h2>${t('למה מנטרים, ומה נמצא')}${info('hbAsks')}</h2></header>
      <p class="hb-goal">${t('המטרה: למצוא ממשק שישמור לאורך זמן על הרכב חברת הצומח, עם עושר ומגוון גבוהים, קבוצות תפקודיות מגוונות ומינים נדירים.')}</p>
      <div class="hb-qs">${cards.map(([q, a, now, view]) => `<article><h3>${t(q)}</h3><p>${t(a)}</p><small>${now}</small><button type="button" class="db-btn" data-go="view:${view}">${t('לתרשים')}</button></article>`).join('')}</div>
      <p class="db-note"><span>${t('התשובות מסכמות את ההרצאה של ד"ר ליאת הדר ושותפים (מרץ 2024, נתוני 2003–2022). המספרים מתחתיהן מחושבים מהנתונים העדכניים.')}</span> <a href="${TALK}" target="_blank" rel="noopener">${t('להרצאה')}</a></p></section>`;
  }

  return { questions, composition, treatment, plotTable, hetero, persistence, distribution };
}
