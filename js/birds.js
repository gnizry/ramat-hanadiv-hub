// דשבורד סקר הקינון של ציפורי השיר. מבנה לפי המחקר ארוך הטווח (אדר ופינרוב, 2004–2023).
// הנתונים: data/birds.json (נבנה ב-tools/build-birds.py מהשכבה הציבורית, בלי הערות ושמות עורכים).
import { loadConfig } from './config.js';
import { renderLayout } from './layout.js';
import { lang, t } from './i18n.js';
import { esc, getJSON, miniMap, backLink } from './own-common.js';
import { placeMap } from './place-map.js';
import { lines, bars, scatter, heat, legend } from './charts.js';
import { pcoa, bray } from './herb-research.js';
import { shell, kpiCard, checks } from './dash-shell.js';
import { info, kpiHelp } from './explain.js';

const { site } = await loadConfig();
renderLayout('apps', site);
const root = document.getElementById('birds');
const LOCALE = { he: 'he-IL', en: 'en-GB', ar: 'ar-u-nu-latn' }[lang];
const num = (v, d = 0) => Number(v || 0).toLocaleString(LOCALE, { maximumFractionDigits: d });
const bdi = (s) => `<bdi dir="ltr">${s}</bdi>`;
const mean = (a) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0);
const LINK = 'https://www.ramat-hanadiv.org.il/mehkarim/lter-nesting-birds/';
const REPORT = 'https://www.ramat-hanadiv.org.il/wp-content/uploads/2024/04/%D7%97%D7%91%D7%A8%D7%AA-%D7%94%D7%A2%D7%95%D7%A4%D7%95%D7%AA-%D7%94%D7%9E%D7%A7%D7%A0%D7%A0%D7%99%D7%9D-%D7%91%D7%A8%D7%9E%D7%AA-%D7%94%D7%A0%D7%93%D7%99%D7%91-%D7%9E%D7%A0%D7%97%D7%9D-%D7%90%D7%93%D7%A8-%D7%95%D7%90%D7%9C%D7%99-%D7%A4%D7%99%D7%A0%D7%A8%D7%95%D7%91.pdf';
const COLORS = ['#257de0', '#f47230', '#00b894', '#e09a00', '#c45aa0', '#008a17', '#6a4ce2', '#ec4647', '#5d7079'];
const PERIODS = [{ label: '2001–2010', color: '#7fb8e0', last: 2010 }, { label: '2013–2017', color: '#2f7fc1', last: 2017 }, { label: '2020–2026', color: '#0b2f5c', last: 9999 }];

try {
  const D = await getJSON('data/birds.json');
  const { years, days } = D;
  const sp = D.species.map(([he, latin], i) => ({ i, he, name: lang === 'he' ? he : latin || he }));
  const byName = (he) => sp.find((s) => s.he === he)?.i;
  const obs = D.obs.map(([y, d, s, lon, lat, hour, social, act, age]) => ({ y, year: years[y], d, s, lon, lat, hour, social: D.socials[social], act: D.activities[act], age: D.ages[age] }));
  const young = (o) => o.social === 'Family' || ['Nestling', 'Fledgling', 'Juvenile', 'Mixed'].includes(o.age);

  // --- טבלאות עזר: תצפיות לפי שנה ומין, ומספר ימי הסקר בכל שנה ---
  const count = sp.map(() => years.map(() => 0)), kids = sp.map(() => years.map(() => 0));
  obs.forEach((o) => { count[o.s][o.y]++; if (young(o)) kids[o.s][o.y]++; });
  // יום עם תצפיות בודדות הוא כנראה טעות בתאריך, ולכן לא נספר כיום סקר
  const perDay = days.map(() => 0);
  obs.forEach((o) => { perDay[o.d]++; });
  const oddDays = days.map((_, d) => d).filter((d) => perDay[d] < 20);
  const nDays = years.map((_, y) => new Set(obs.filter((o) => o.y === y && perDay[o.d] >= 20).map((o) => o.d)).size);
  // שפע: תצפיות בממוצע ליום סקר, כדי שמספר ימים שונה לא ישפיע
  const abundance = (s, y) => count[s][y] / nDays[y];
  // ההשוואה מתחילה ב-2004, כשנקבע פרוטוקול הניטור
  const base = years.findIndex((v) => v >= 2004), last = years.length - 1;
  const mon = years.map((_, y) => y).filter((y) => y >= base);
  const xs = mon.map((y) => String(years[y]));
  const total = sp.map((s) => mon.reduce((a, y) => a + count[s.i][y], 0));
  const all = mon.reduce((a, y) => a + obs.filter((o) => o.y === y).length, 0);
  const common = sp.map((s) => s.i).sort((a, b) => total[b] - total[a]).slice(0, 10);
  const richness = years.map((_, y) => count.filter((r) => r[y]).length);
  const every = count.filter((r) => mon.every((y) => r[y])).length;
  // שינוי באחוזים: ממוצע שני הסקרים האחרונים מול שני הראשונים, כדי לא להיתלות בשנה אחת
  const ends = (s) => [mean(mon.slice(0, 2).map((y) => abundance(s, y))), mean(mon.slice(-2).map((y) => abundance(s, y)))];
  const change = (s) => { const [a, b] = ends(s); return a ? (100 * (b - a)) / a : null; };
  const pct = (v) => (v === null ? t('מין חדש') : bdi(`${v > 0 ? '+' : ''}${num(v)}%`));
  const span = `${years[mon[0]]}, ${years[mon[1]]} → ${years[mon.at(-2)]}, ${years[last]}`;

  const card = (title, body, note = '', help = '') => `<section class="db-card"><header><h2>${title}${help ? info(help) : ''}</h2></header>${note ? `<p class="db-note">${note}</p>` : ''}${body}</section>`;
  const nameBtn = (s) => `<button type="button" class="br-name" data-sp="${s}" data-i18n-skip>${esc(sp[s].name)}</button>`;

  // --- מה המצב? ---
  function overview() {
    const jay = byName('עורבני'), dove = byName('תור מצוי'), myna = byName('מיינה הודית'), black = byName('סבכי שחור-ראש');
    const line = (s) => `<span data-i18n-skip>${esc(sp[s].name)}</span>: ${bdi(`${num(ends(s)[0], 1)} → ${num(ends(s)[1], 1)}`)}`;
    const cards = [
      ['האם המינים הנפוצים יציבים?', 'רוב המינים הנפוצים יציבים. מגמה מובהקת נמצאה רק בשניים: העורבני עולה והתור המצוי יורד.', `${t('תצפיות ליום סקר:')} ${line(jay)} · ${line(dove)}`, 'trends'],
      ['האם הרכב חברת העופות השתנה?', 'כן, ההרכב השתנה באופן מובהק בין 2004 ל-2023. תרמו לכך בעיקר תור מצוי, חוחית, בז עצים, עורבני, דררה ומיינה.', t('כל יום סקר הוא נקודה, וצבעה לפי השנה.'), 'community'],
      ['אילו מינים פולשים הופיעו?', 'המיינה המצויה והדררה הופיעו במהלך הניטור. המיינה פוגעת במינים מקומיים, ונוסתה לכידה שלה.', `${line(myna)}`, 'trends'],
      ['האם השינויים נובעים מהממשק בפארק?', 'השינויים המובהקים הם בקנה מידה ארצי ועולמי, ולכן קשה לקשור אותם לממשק. יש מינים נפוצים, כמו הצופית, שמתקשים להתרבות בפארק.', t('אחוז התצפיות עם צעירים, לפי שנה.'), 'young'],
    ];
    const series = (f) => mon.map((y) => Number(f(y).toFixed(1)));
    const kpi = (label, value, s) => kpiCard(label, value, { series: s || [], years: mon.map((y) => years[y]) });
    return `<section class="db-card hb-asks"><header><h2>${t('למה מנטרים, ומה נמצא')}${info('brAsks')}</h2></header>
      <p class="hb-goal">${t('העופות נבחרו כקבוצת מפתח שמעידה על מצב המערכת האקולוגית. הניטור עוקב אחר השינויים בחברת העופות המקננים בפארק, ובוחן את השפעת בית הגידול, פעולות הממשק ותהליכים אזוריים.')}</p>
      <div class="hb-qs">${cards.map(([q, a, now, view]) => `<article><h3>${t(q)}</h3><p>${t(a)}</p><small>${now}</small><button type="button" class="db-btn" data-view="${view}">${t('לתרשים')}</button></article>`).join('')}</div>
      <p class="db-note"><span>${t('התשובות מסכמות את המחקר של מנחם אדר ואלי פינרוב (נתוני 2004–2023). המספרים מתחתיהן מחושבים מהנתונים העדכניים.')}</span> <a href="${LINK}" target="_blank" rel="noopener">${t('לדף המחקר')}</a> · <a href="${REPORT}" target="_blank" rel="noopener">${t('למצגת')}</a></p></section>
      ${kpiHelp()}<div class="db-kpis">
        ${kpi(t('שנות ניטור'), bdi(`${years[base]}–${years[last]}`))}
        ${kpi(t('תצפיות'), num(all), series((y) => count.reduce((a, r) => a + r[y], 0)))}
        ${kpi(t('מינים בסקר האחרון'), num(richness[last]), mon.map((y) => richness[y]))}
        ${kpi(t('מינים בכל הסקרים'), num(every))}
        ${kpi(`${esc(sp[black].name)} · ${t('אחוז מהתצפיות')}`, bdi(`${num((100 * total[black]) / all)}%`), series((y) => (100 * count[black][y]) / count.reduce((a, r) => a + r[y], 0)))}
      </div>
      ${card(t('עושר המינים בכל סקר'), bars(xs, [{ name: t('מינים'), color: '#0e6b87', values: mon.map((y) => richness[y]) }], { digits: 0, wide: true }), '', 'brRich')}`;
  }

  // --- מה משתנה? ---
  function trends() {
    const talk = { [byName('עורבני')]: 'עולה', [byName('תור מצוי')]: 'יורד' };
    const small = common.map((s) => `<article class="ov-hab"><h3>${nameBtn(s)}</h3><p class="br-trend"><b>${pct(change(s))}</b> <span>${num(total[s])} ${t('תצפיות')}</span>${talk[s] ? `<em class="br-tag is-${talk[s] === 'עולה' ? 'up' : 'down'}">${t(talk[s])} · ${t('מובהק במחקר')}</em>` : ''}</p>${lines(xs, [{ name: sp[s].name, color: talk[s] === 'יורד' ? '#cc3e32' : '#257de0', values: mon.map((y) => Number(abundance(s, y).toFixed(1))) }])}</article>`).join('');
    const invaders = [byName('מיינה הודית'), byName('דררה')].filter((s) => s !== undefined);
    // מינים פחות נפוצים: כאלה שנעלמו מהסקרים האחרונים, וכאלה שהתחילו להופיע
    const early = mon.slice(0, 3), late = mon.slice(-3);
    const sum = (s, ys) => ys.reduce((a, y) => a + count[s][y], 0);
    const gone = sp.map((s) => s.i).filter((s) => sum(s, early) >= 3 && !sum(s, late)).sort((a, b) => sum(b, early) - sum(a, early));
    const came = sp.map((s) => s.i).filter((s) => !sum(s, early) && sum(s, late) >= 3).sort((a, b) => sum(b, late) - sum(a, late));
    const list = (ids, ys) => (ids.length ? `<ul class="br-list">${ids.map((s) => `<li>${nameBtn(s)} <b>${num(sum(s, ys))}</b></li>`).join('')}</ul>` : `<p class="db-empty">${t('אין')}</p>`);
    return `${card(t('עשרת המינים הנפוצים'), `<div class="ov-habs br-small">${small}</div>`, `<span>${t('תצפיות בממוצע ליום סקר בכל שנה. האחוז משווה את שני הסקרים האחרונים לשני הראשונים:')}</span> ${bdi(span)}`, 'brCommon')}
      ${card(t('מינים פולשים'), lines(xs, invaders.map((s, i) => ({ name: sp[s].name, color: COLORS[i ? 2 : 1], values: mon.map((y) => Number(abundance(s, y).toFixed(1))) }))), t('תצפיות בממוצע ליום סקר.'))}
      ${card(t('מי נעלם ומי הגיע'), `<div class="ov-change"><div><h3>${t('לא נרשמו בשלושת הסקרים האחרונים')}</h3>${list(gone, early)}</div><div><h3>${t('חדשים בשלושת הסקרים האחרונים')}</h3>${list(came, late)}</div></div>`, t('מינים עם לפחות שלוש תצפיות בתקופה. המספר: תצפיות בתקופה שבה נרשמו. מין שלא נרשם בסקר לא בהכרח נעלם מהשטח.'))}`;
  }

  // --- הרכב החברה ---
  const points = days.map((day, d) => ({ d, day, y: years.indexOf(Number(day.slice(0, 4))), c: new Map() }));
  obs.forEach((o) => points[o.d].c.set(o.s, (points[o.d].c.get(o.s) || 0) + 1));
  const used = points.filter((p) => p.y >= base && perDay[p.d] >= 20);
  const [ax, ay] = pcoa(used.map((a) => used.map((b) => bray(a.c, b.c))));
  function community(picked) {
    const chosen = picked === null ? null : Number(picked);
    const dots = used.map((p, k) => ({ x: ax[k], y: ay[k], color: COLORS[mon.indexOf(p.y)], dim: chosen !== null && p.y !== chosen, tip: p.day }));
    const centres = mon.map((y) => { const ks = used.map((p, k) => (p.y === y ? k : -1)).filter((k) => k >= 0); return { y, x: mean(ks.map((k) => ax[k])), v: mean(ks.map((k) => ay[k])) }; });
    const tags = centres.filter((c) => chosen === null || c.y === chosen).map((c) => ({ text: String(years[c.y]), x: c.x, y: c.v }));
    const moved = sp.map((s) => ({ s: s.i, a: abundance(s.i, base), b: abundance(s.i, last) })).sort((p, q) => Math.abs(q.b - q.a) - Math.abs(p.b - p.a)).slice(0, 10);
    const max = Math.max(...moved.flatMap((m) => [m.a, m.b]));
    const rows = moved.map((m) => `<li>${nameBtn(m.s)}<i><em style="width:${(100 * m.a) / max}%;background:#9aa7ad"></em></i><i><em style="width:${(100 * m.b) / max}%"></em></i><b>${bdi(`${num(m.a, 1)} → ${num(m.b, 1)}`)}</b></li>`).join('');
    return card(t('האם הרכב העופות משתנה?'), `<div class="hb-comp"><div>${scatter(dots, { path: chosen === null ? centres.map((c) => [c.x, c.v]) : [], tags })}${legend(mon.map((y, i) => ({ label: String(years[y]), color: COLORS[i] })))}
        <label class="hb-traj">${t('הדגשת שנה')}<select data-year><option value="">${t('כל השנים')}</option>${mon.map((y) => `<option value="${y}"${y === chosen ? ' selected' : ''}>${years[y]}</option>`).join('')}</select></label></div>
        <div><h3>${t('המינים ששינו הכי הרבה')}</h3><p class="db-note">${t('תצפיות ליום סקר.')} ${bdi(`${years[base]} → ${years[last]}`)}</p><ul class="br-pairs">${rows}</ul></div></div>`, t('כל נקודה היא יום סקר. ככל שהנקודות קרובות, הרכב המינים דומה יותר. הקו מחבר את מרכזי השנים. שיטה (PCoA) קרובה לזו שבמחקר (NMDS).'), 'brCommunity');
  }

  // --- צעירים ---
  function youngPage() {
    const pick = common.filter((s) => kids[s].reduce((a, v) => a + v, 0) >= 10);
    return card(t('האם הציפורים מתרבות בפארק?'), `<div class="ov-habs br-small">${pick.map((s) => `<article class="ov-hab"><h3>${nameBtn(s)}</h3>${bars(xs, [{ name: sp[s].name, color: '#00946f', values: mon.map((y) => (count[s][y] ? (100 * kids[s][y]) / count[s][y] : 0)) }], { digits: 0, unit: '%' })}</article>`).join('')}</div>`, t('אחוז התצפיות שבהן נרשמו צעירים או משפחה. זו הגדרה שלנו, והיא קרובה לזו שבמחקר אבל לא זהה.'), 'brYoung');
  }

  // --- כל המינים ---
  function speciesPage() {
    const order = sp.map((s) => s.i).sort((a, b) => total[b] - total[a]);
    const max = Math.max(...order.flatMap((s) => years.map((_, y) => abundance(s, y))));
    return card(t('כל המינים לפי שנה'), heat(order.map((s) => ({ label: sp[s].name, data: true, attrs: `data-sp="${s}" data-key="sp"`, cells: years.map((y, k) => (count[s][k] ? { v: max * Math.min(1, Math.sqrt(abundance(s, k) / max)), text: num(count[s][k]), tip: `${sp[s].name} · ${y}: ${num(count[s][k])}` } : null)) })), years.map(String)), t('מספר התצפיות. לחיצה על שם מין מציגה אותו במפה. 2001 נסקרה לפני שנקבע הפרוטוקול, ולכן אינה נכללת בהשוואות.'), 'brHeat');
  }

  // --- איכות נתונים ---
  function quality() {
    const blank = (f) => `${num((100 * obs.filter(f).length) / obs.length)}%`;
    return `${card(t('איכות הנתונים'), checks([
      [t('תצפיות'), num(obs.length)],
      [t('ימי סקר'), num(days.length - oddDays.length)],
      [t('תאריכים עם פחות מ-20 תצפיות (לא נספרים כיום סקר)'), bdi(oddDays.map((d) => `${days[d].split('-').reverse().join('.')} (${perDay[d]})`).join(', ') || '0'), oddDays.length ? t('כנראה טעות ברישום התאריך. התאריכים האלה לא נספרים כימי סקר, כדי שהממוצעים לא יוטו.') : ''],
      [t('מינים שנרשמו'), num(sp.length)],
      [t('תצפיות בלי התנהגות מוגדרת'), bdi(blank((o) => !o.act || o.act === 'Undefined')), t('לא צוין מה הציפור עשתה. זה לא משפיע על ספירת התצפיות והמינים.')],
      [t('תצפיות מחוץ לחודשי הקינון (מרס–יוני)'), num(obs.filter((o) => !['03', '04', '05', '06'].includes(days[o.d].slice(5, 7))).length), t('נרשמו לפני מרס או אחרי יוני. הן כלולות בתרשימים, וייתכן שחלקן טעות בתאריך.')],
    ]), t('העמוד מראה עד כמה אפשר לסמוך על המספרים. בנתונים שנאספים בשטח יש תמיד חסרים וטעויות, ולכן מפורט כאן מה חסר או חריג ואיך זה משפיע על התרשימים.'))}
      ${card(t('מאמץ הדיגום'), bars(years.map(String), [{ name: t('ימי סקר'), color: '#0e6b87', values: nDays }], { digits: 0, wide: true }), t('שלושה חתכים, ארבעה ביקורים בכל חתך, בין מרס ליוני. בגלל ההבדלים במספר הימים, ההשוואות הן לפי תצפיות ליום.'))}
      <p class="db-note hb-source"><span>${t('הנתונים עודכנו בתאריך')}</span> <b data-i18n-skip>${new Date(D.updated).toLocaleDateString(LOCALE)}</b>. <button type="button" class="db-btn" data-csv>${t('הורדת CSV')}</button></p>`;
  }

  root.innerHTML = `<section class="page-head">${backLink()}<h1>סקר קינון ציפורי שיר</h1><p>ניטור ארוך טווח של העופות המקננים בפארק הטבע: סקר אחת לשלוש שנים בעונת הקינון.</p></section><div class="db"></div><div class="db-tip" hidden></div>`;
  const $ = (s) => root.querySelector(s);
  const box = () => { const e = document.createElement('div'); e.className = 'hb-over'; return e; };
  const PAGES = [['overview', 'מה המצב?', 'dashboard'], ['trends', 'מה משתנה?', 'graph-line'], ['community', 'הרכב החברה', 'graph-scatter-plot'], ['young', 'צעירים וקינון', 'organization'], ['map', 'איפה?', 'map'], ['species', 'כל המינים', 'table'], ['quality', 'כמה לסמוך?', 'check-shield']];
  const nodes = Object.fromEntries(PAGES.map(([id]) => [id, box()]));
  nodes.map.innerHTML = `<div class="hb-scope br-scope"><label>${t('מין')}<select data-m="sp"></select></label><label>${t('שנה')}<select data-m="year"></select></label><button type="button" class="db-btn" data-play>${t('הפעלה')}</button></div>
    <section class="db-card"><header><h2 data-map-title></h2></header><div data-map-legend></div><div class="db-map"></div><p class="db-note">${t('כל נקודה היא תצפית. הקווים הם שלושת חתכי הסקר.')}</p></section>`;
  const state = { view: 'overview', sp: byName('עורבני') ?? 0, year: null };
  const hash = new URLSearchParams(location.hash.slice(1));
  if (PAGES.some(([id]) => id === hash.get('view'))) state.view = hash.get('view');
  if (sp[hash.get('sp')]) state.sp = Number(hash.get('sp'));
  const show = shell($('.db'), PAGES.map(([id, title, icon]) => ({ id, title: t(title), icon, nodes: [nodes[id]] })).toSpliced(1, 0, { href: 'monitor.html?m=birds#view=info', title: t('גלריית תרשימים'), icon: 'graph-pie' }).concat({ href: 'monitor.html?m=birds#view=data', title: t('חקר וכל הנתונים'), icon: 'table' }), { onNav: (id) => { go(id); scrollTo({ top: 0 }); } });

  nodes.overview.innerHTML = overview();
  // איפה נצפו: חתכי הסקר, ועיגול לכל אזור של כ-100 מטר לפי מספר התצפיות בו
  const where = placeMap();
  (nodes.overview.querySelector('.db-kpis') || nodes.overview.firstElementChild).after(where.el);
  const cellsAt = new Map();
  obs.filter((o) => o.lon).forEach((o) => { const k = `${o.lon.toFixed(3)},${o.lat.toFixed(3)}`; cellsAt.set(k, (cellsAt.get(k) || 0) + 1); });
  const most = Math.max(1, ...cellsAt.values());
  where.update({ title: t('איפה נצפו העופות'), note: t('הקווים הם חתכי הסקר. עיגול גדול יותר: יותר תצפיות בסביבה. למפה לפי מין ושנה עוברים ללשונית "איפה?".'), lines: D.transects.map((path) => ({ path })),
    points: [...cellsAt].map(([k, n]) => ({ at: k.split(',').map(Number), r: 3 + 10 * Math.sqrt(n / most), text: `${num(n)} ${t('תצפיות')}` })) });
  nodes.trends.innerHTML = trends();
  nodes.community.innerHTML = community(null);
  nodes.young.innerHTML = youngPage();
  nodes.species.innerHTML = speciesPage();
  nodes.quality.innerHTML = quality();

  // --- המפה (נוצרת בכניסה הראשונה לעמוד) ---
  let map = null, timer = null;
  const points2 = () => obs.filter((o) => o.s === state.sp && (state.year === null || o.y === state.year));
  const geo = () => ({ type: 'FeatureCollection', features: points2().map((o) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [o.lon, o.lat] }, properties: { color: PERIODS.find((p) => o.year <= p.last).color, tip: days[o.d] } })) });
  function drawMap() {
    const select = (k, list) => { const e = nodes.map.querySelector(`[data-m="${k}"]`); e.innerHTML = list.map(([v, l]) => `<option value="${v}">${esc(l)}</option>`).join(''); e.value = state[k] ?? ''; };
    select('sp', sp.map((s) => s.i).sort((a, b) => count[b].reduce((x, v) => x + v, 0) - count[a].reduce((x, v) => x + v, 0)).map((s) => [s, sp[s].name]));
    select('year', [['', t('כל השנים')], ...years.map((y, i) => [i, y])]);
    nodes.map.querySelector('[data-map-title]').innerHTML = `<span data-i18n-skip>${esc(sp[state.sp].name)}</span> · ${state.year === null ? t('כל השנים') : years[state.year]} · ${num(points2().length)} ${t('תצפיות')}`;
    nodes.map.querySelector('[data-map-legend]').innerHTML = legend(PERIODS);
    if (!map) {
      map = miniMap(nodes.map.querySelector('.db-map'), { center: [34.945, 32.549], zoom: 13.2 });
      map.on('load', () => {
        map.addSource('transects', { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'MultiLineString', coordinates: D.transects } } });
        map.addSource('obs', { type: 'geojson', data: geo() });
        map.addLayer({ id: 'transects', type: 'line', source: 'transects', paint: { 'line-color': '#c2500a', 'line-width': 2.5, 'line-opacity': 0.8 } });
        map.addLayer({ id: 'obs', type: 'circle', source: 'obs', paint: { 'circle-color': ['get', 'color'], 'circle-radius': ['interpolate', ['linear'], ['zoom'], 12, 3, 17, 8], 'circle-stroke-color': '#fff', 'circle-stroke-width': 1 } });
      });
    } else { map.getSource('obs')?.setData(geo()); map.resize(); }
  }
  const stop = () => { clearInterval(timer); timer = null; const b = nodes.map.querySelector('[data-play]'); b.textContent = t('הפעלה'); };
  function go(view) {
    state.view = view;
    if (view !== 'map') stop();
    show(view);
    if (view === 'map') drawMap();
    history.replaceState(null, '', `${location.pathname}${location.search}#view=${view}${view === 'map' ? `&sp=${state.sp}` : ''}`);
  }

  root.addEventListener('click', (e) => {
    let b;
    if ((b = e.target.closest('[data-view]'))) { go(b.dataset.view); scrollTo({ top: 0 }); }
    else if ((b = e.target.closest('[data-sp]'))) { state.sp = Number(b.dataset.sp); state.year = null; go('map'); scrollTo({ top: 0 }); }
    else if (e.target.closest('[data-play]')) {
      if (timer) return stop();
      e.target.closest('[data-play]').textContent = t('עצירה');
      state.year = base;
      drawMap();
      timer = setInterval(() => { if (state.year >= last) return stop(); state.year++; drawMap(); }, 1500);
    } else if (e.target.closest('[data-csv]')) csv();
  });
  root.addEventListener('change', (e) => {
    const k = e.target.dataset.m;
    if (k) { stop(); state[k] = e.target.value === '' ? null : Number(e.target.value); go('map'); }
    if (e.target.matches('[data-year]')) nodes.community.innerHTML = community(e.target.value === '' ? null : e.target.value);
  });
  function csv() {
    const cell = (v) => `"${String(v).replace(/"/g, '""')}"`;
    const out = [['שנה', 'מין', 'תצפיות', 'ימי סקר', 'תצפיות עם צעירים'].map((h) => t(h)), ...sp.flatMap((s) => years.map((y, k) => (count[s.i][k] ? [y, s.name, count[s.i][k], nDays[k], kids[s.i][k]] : null)).filter(Boolean))];
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\ufeff' + out.map((l) => l.map(cell).join(',')).join('\r\n')], { type: 'text/csv' }));
    a.download = 'nesting-birds-survey.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  const tip = $('.db-tip');
  root.addEventListener('pointermove', (e) => {
    const b = e.pointerType === 'mouse' && e.target.closest('[data-tip]');
    tip.hidden = !b;
    if (b) { tip.textContent = b.dataset.tip; tip.style.left = `${Math.min(e.clientX + 12, innerWidth - tip.offsetWidth - 8)}px`; tip.style.top = `${e.clientY + 14}px`; }
  });
  go(state.view);
} catch (e) {
  console.warn(e);
  root.innerHTML = `<p class="own-loading">לא ניתן לטעון את הנתונים כרגע. נסו לרענן את הדף.</p><p class="own-loading">${backLink()}</p>`;
}
