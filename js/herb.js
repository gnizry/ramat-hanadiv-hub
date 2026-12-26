// דשבורד סקר העשבוניים. ארבע רמות: חלקה › חתך › ריבוע › מין. כל התרשימים מתעדכנים לפי הרמה שבוחרים.
// הנתונים: data/herb.json (נבנה ב-tools/build-herb.py מהתצוגה הציבורית, בלי שמות אנשים).
import { loadConfig } from './config.js';
import { renderLayout } from './layout.js';
import { lang, t } from './i18n.js';
import { esc, getJSON, miniMap, backLink } from './own-common.js';
import { placeMap } from './place-map.js';
import { PALETTE, OTHER, legend, donut, radar, lines, stacked, diverging, columns, treemap, heat } from './charts.js';
import { overview, TREAT_COLOR } from './herb-overview.js';
import { research } from './herb-research.js';
import { explorer } from './herb-explore.js';
import { shell, kpiCard, checks } from './dash-shell.js';
import { info, kpiHelp } from './explain.js';

const { site } = await loadConfig();
renderLayout('apps', site);
const root = document.getElementById('herb');
const LOCALE = { he: 'he-IL', en: 'en-GB', ar: 'ar-u-nu-latn' }[lang];
const num = (v, d = 0) => Number(v || 0).toLocaleString(LOCALE, { maximumFractionDigits: d });
const TREAT = { Control: 'ביקורת (בלי טיפול)', CattleGrazing: 'רעיית בקר', GoatCattleGrazing: 'רעיית בקר ועיזים', Koreset: 'טיפול בקורסת', CypressGrazing: 'רעייה בין ברושים' };
const HABITAT = { Garrigue: 'גריגה', Cabara: 'כבארה', FuelBreak: 'אזור חיץ', Pines: 'אורנים', Cypress: 'ברושים' };
// שבע הקבוצות הגדולות מקבלות צבע קבוע, השאר מאוחדות ל"אחר"
const MAIN = ['דו-פסיגיים נוספים', 'מורכבים', 'קטניות', 'עצים ושיחים', 'גיאופיטים', 'דגנים חד שנתיים', 'מטפסים'];
const FAMILIES = [...MAIN.map((label, i) => ({ label, color: PALETTE[i] })), { label: 'אחר', color: OTHER }];
const fam = (name) => { const i = MAIN.indexOf(name); return i < 0 ? MAIN.length : i; };

try {
  const D = await getJSON('data/herb.json');
  const { plots, transects, years } = D;
  const sp = D.species.map(([name, g], i) => ({ i, name, group: D.groups[g] || name, fam: fam(D.groups[g]) }));
  const byName = new Map(sp.map((s) => [s.name, s]));
  const visits = D.visits.map(([p, tr, q, y, rock, ...list]) => ({ p, t: tr, q, y, year: years[y], rock, list }));
  const transectsOf = (p) => transects.filter((x) => x.p === p).map((x) => x.t).sort((a, b) => a - b);

  const state = { view: null, p: null, t: null, q: null, year: null, fam: null, sp: null, a: null, b: null };
  const readHash = () => {
    Object.keys(state).forEach((k) => { state[k] = null; });
    new URLSearchParams(location.hash.slice(1)).forEach((v, k) => { if (k in state) state[k] = k === 'a' || k === 'b' || k === 'view' ? v : Number(v); });
    // קישור ישן שמצביע על חלקה או מין נפתח ישר בתצוגת החקירה
    if (!state.view && location.hash.length > 1) state.view = 'explore';
  };
  readHash();

  const has = (v) => (state.sp !== null ? v.list.includes(state.sp) : true);
  // המינים בביקור, אחרי סינון לפי קבוצה
  const listOf = (v) => (state.fam === null ? v.list : v.list.filter((i) => sp[i].fam === state.fam));
  const inScope = (v) => (state.p === null || v.p === state.p) && (state.t === null || v.t === state.t) && (state.q === null || v.q === state.q);
  const inYear = (v) => state.year === null || v.y === state.year;
  // הערך שצובע את המפה והטבלאות: מינים בממוצע לריבוע, או שכיחות המין שנבחר
  const value = (list) => (!list.length ? null : state.sp !== null ? (100 * list.filter(has).length) / list.length : list.reduce((s, v) => s + listOf(v).length, 0) / list.length);
  const valueName = () => (state.sp !== null ? 'אחוז מהריבועים שבהם המין נמצא' : 'מינים בממוצע לריבוע');
  const unit = () => (state.sp !== null ? '%' : '');
  const cellTip = (label, list) => `${label}: ${num(value(list), 1)}${unit()} · ${t(valueName())}`;
  const group = (list, key) => list.reduce((m, v) => ((m.get(v[key]) || m.set(v[key], []).get(v[key])).push(v), m), new Map());
  const speciesIn = (list) => { const s = new Set(); list.forEach((v) => listOf(v).forEach((i) => s.add(i))); return s; };
  const famCounts = (list) => { const c = new Array(FAMILIES.length).fill(0); list.forEach((v) => v.list.forEach((i) => { c[sp[i].fam]++; })); return c; };

  const card = (title, name, cls = '', note = '', help = '') => `<section class="db-card ${cls}" data-card="${name}"><header><h2><span>${title}</span>${help ? info(help) : ''}</h2></header>${note ? `<p class="db-note">${note}</p>` : ''}<div data-chart="${name}"></div></section>`;
  root.innerHTML = `
    <section class="page-head">${backLink()}<h1>סקר עשבוניים</h1><p>ניטור ארוך טווח של הצומח העשבוני: איך הרעייה, הכריתה והיער משפיעים על מגוון המינים.</p></section>
    <div class="db">
      <div class="hb-over" data-over></div>
      <div class="hb-explore" data-explore>
      <ol class="hb-levels" data-levels></ol>
      <div class="hb-scope">
        <label>חלקה<select data-s="p"></select></label>
        <label>חתך<select data-s="t"></select></label>
        <label>ריבוע<select data-s="q"></select></label>
        <label>שנה<select data-s="year"></select></label>
        <label>קבוצה תפקודית<select data-s="fam"></select></label>
        <label>מין<input data-sp list="hb-species" placeholder="חיפוש מין"><datalist id="hb-species">${sp.map((s) => `<option value="${esc(s.name)}"></option>`).join('')}</datalist></label>
        <button type="button" class="db-btn" data-reset>ניקוי הכול</button>
      </div>
      <div data-kpi-help>${kpiHelp()}</div><div class="db-kpis" data-kpis></div>
      <div class="hb-main">
        <section class="db-card hb-nav"><header><h2 data-nav-title></h2><div data-nav-step></div></header><p class="db-note" data-nav-note></p><div data-nav></div></section>
        <section class="db-card hb-mapcard"><header><h2>המפה</h2></header><div class="db-map"></div><p class="db-note">לחיצה על חלקה, חתך או ריבוע מתמקדת בו.</p></section>
      </div>
      <div class="db-grid">
        ${card('מינים לריבוע לאורך השנים', 'trend')}
        <section class="db-card"><header><h2>תרשים עכביש: המינים השכיחים${info('radar')}</h2></header><p class="db-note">אחוז הריבועים שבהם נמצא כל מין.</p><div class="hb-compare"><select data-s="a" aria-label="השוואה א"></select><span>מול</span><select data-s="b" aria-label="השוואה ב"></select></div><div data-chart="radar"></div></section>
        ${card('תחלופה: מינים שנוספו ונעלמו', 'turn', '', 'לעומת שנת הדיגום הקודמת, בריבועים שנדגמו בשתי השנים.', 'hbTurn')}
        ${card('התמדה: בכמה שנים כל מין נמצא', 'persist', '', 'עמודה גבוהה משמאל: הרבה מינים שמופיעים רק לעיתים.', 'hbYears')}
        ${card('מפת המינים', 'tree', 'db-wide', '40 המינים השכיחים. שטח גדול יותר: נמצא ביותר ריבועים. לחיצה בוחרת מין.')}
      </div>
      <details class="db-card hb-more"><summary>קבוצות תפקודיות</summary>
        <div class="db-grid">
          ${card('הרכב הקבוצות התפקודיות', 'donut', '', 'חלקה של כל קבוצה בתצפיות. לחיצה מסננת.')}
          ${card('הרכב הצומח בכל שנה', 'stack')}
          ${card('טביעת אצבע: קבוצות בכל חלקה', 'print', 'db-wide', 'מינים בממוצע לריבוע מכל קבוצה. לחיצה על שם חלקה פותחת אותה.', 'hbGroups')}
        </div>
      </details>
      </div>
      <p class="db-note hb-source"><span>הנתונים עודכנו בתאריך</span> <b data-i18n-skip>${new Date(D.updated).toLocaleDateString(LOCALE)}</b>. <button type="button" class="db-btn" data-csv>הורדת CSV</button></p>
    </div><div class="db-tip" hidden></div>`;
  const $ = (s) => root.querySelector(s), $$ = (s) => [...root.querySelectorAll(s)];
  const PAGES = ['overview', 'composition', 'treatment', 'trends', 'habitats', 'explore', 'charts', 'quality'];
  // מעביר את אזורי החקירה לעמודים. הקוד שמעדכן אותם ממשיך לעבוד כמו שהוא
  const db = $('.db');
  const box = (attrs) => { const e = document.createElement('div'); e.className = 'hb-over'; e.setAttribute(attrs, ''); return e; };
  const [oMain, oComp, oTreat, oTrend, oHab, oQual] = ['data-o-main', 'data-o-comp', 'data-o-treat', 'data-o-trend', 'data-o-hab', 'data-o-qual'].map(box);
  const scope = document.createElement('div');
  scope.className = 'hb-explore';
  scope.append($('[data-levels]'), $('.hb-scope'));
  const exploreKpis = $('[data-kpis]'), kpiNote = $('[data-kpi-help]'), main = $('.hb-main'), grid = $('.db-grid'), more = $('.hb-more'), source = $('.hb-source');
  const show = shell(db, [
    { id: 'overview', title: 'מה המצב?', icon: 'dashboard', nodes: [oMain] },
    { href: 'monitor.html?m=herb#view=info', title: 'גלריית תרשימים', icon: 'graph-pie' },
    { id: 'composition', title: 'אתר או טיפול?', icon: 'graph-scatter-plot', nodes: [oComp] },
    { id: 'treatment', title: 'מה הטיפול עושה?', icon: 'compare', nodes: [oTreat] },
    { id: 'trends', title: 'מה משתנה?', icon: 'graph-line', nodes: [oTrend] },
    { id: 'habitats', title: 'מה גדל איפה?', icon: 'organization', nodes: [oHab] },
    { id: 'explore', title: 'חלקה, חתך וריבוע', icon: 'map', nodes: [kpiNote, exploreKpis, main] },
    { id: 'charts', title: 'לעומק', icon: 'graph-bar', nodes: [grid, more] },
    { id: 'quality', title: 'כמה לסמוך?', icon: 'check-shield', nodes: [oQual, source] },
    { href: 'monitor.html?m=herb#view=data', title: 'חקר וכל הנתונים', icon: 'table' },
  ], { bar: scope, onNav: (id) => { state.view = id; draw(); scrollTo({ top: 0 }); } });
  $('[data-over]').remove(); $('[data-explore]').remove();

  const chart = (name, html) => { $(`[data-chart="${name}"]`).innerHTML = html || '<p class="db-empty">אין נתונים בסינון הזה</p>'; };
  const plotName = (p) => t(plots[p].name);

  // --- השוואה בתרשים העכביש: טיפולים או חלקות ---
  const sides = [...[...new Set(plots.map((p) => p.treatment))].map((k) => [`t:${k}`, TREAT[k] || k]), ...plots.map((p, i) => [`p:${i}`, p.name])];
  const sideVisits = (key) => { const [kind, v] = key.split(':'); return visits.filter((x) => inYear(x) && (kind === 'p' ? x.p === Number(v) : plots[x.p].treatment === v)); };
  const defaultSides = () => {
    if (state.p === null) return ['t:Control', 't:CattleGrazing'];
    const me = plots[state.p];
    const other = plots.findIndex((x, i) => i !== state.p && x.habitat === me.habitat && (me.treatment === 'Control' ? x.treatment !== 'Control' : x.treatment === 'Control'));
    return [`p:${state.p}`, other >= 0 ? `p:${other}` : 't:Control'];
  };

  // --- ניווט בין הרמות ---
  function navigator() {
    const title = $('[data-nav-title]'), note = $('[data-nav-note]'), box = $('[data-nav]'), step = $('[data-nav-step]');
    const stepper = (k, list) => { const i = list.indexOf(state[k]); return `<div class="db-seg"><button type="button" data-go="${k}:${list[i - 1] ?? ''}" ${i <= 0 ? 'disabled' : ''}>הקודם</button><button type="button" data-go="${k}:${list[i + 1] ?? ''}" ${i >= list.length - 1 ? 'disabled' : ''}>הבא</button></div>`; };
    const scoped = visits.filter(inScope);
    step.innerHTML = '';
    if (state.p === null) {
      title.textContent = t('בוחרים חלקה');
      note.textContent = t('11 חלקות ב-5 בתי גידול. בכל כרטיס: הטיפול, הערך הנוכחי והשינוי לאורך השנים.');
      const habitats = [...new Set(plots.map((p) => p.habitat))];
      const all = plots.map((_, p) => years.map((_, y) => value(visits.filter((v) => v.p === p && v.y === y))));
      const max = Math.max(1, ...all.flat().filter((v) => v !== null));
      box.innerHTML = habitats.map((h) => `<div class="hb-habitat"><h3>${esc(HABITAT[h] || h)}</h3><div class="hb-plots">${plots.map((p, i) => {
        if (p.habitat !== h) return '';
        const now = value(visits.filter((v) => v.p === i && inYear(v)));
        const spark = all[i].map((v, y) => `<i style="height:${v === null ? 0 : Math.max(6, (100 * v) / max)}%" class="${state.year === y ? 'is-on' : ''}"></i>`).join('');
        return `<button type="button" class="hb-plot" data-go="p:${i}"><span class="hb-chip">${esc(TREAT[p.treatment] || p.treatment)}</span><b>${now === null ? '–' : num(now, 1) + unit()}</b><span>${esc(p.name)}</span><span class="hb-spark" dir="ltr">${spark}</span></button>`;
      }).join('')}</div></div>`).join('');
    } else if (state.t === null) {
      title.textContent = plotName(state.p);
      note.textContent = `${t('כל שורה היא חתך, וכל משבצת ריבוע דגימה.')} ${t(valueName())}.`;
      step.innerHTML = stepper('p', plots.map((_, i) => i));
      const qs = Array.from({ length: 25 }, (_, i) => i + 1);
      box.innerHTML = heat(transectsOf(state.p).map((tr) => ({ label: `${t('חתך')} ${tr}`, attrs: `data-key="t" data-go="t:${tr}"`, cells: qs.map((q) => { const list = scoped.filter((v) => v.t === tr && v.q === q && inYear(v)); return list.length ? { v: value(list), tip: cellTip(`${t('חתך')} ${tr} · ${t('ריבוע')} ${q}`, list), attrs: `data-go="tq:${tr}.${q}"`, text: '' } : null; }) })), qs, { cls: 'is-strip' });
    } else if (state.q === null) {
      title.textContent = `${plotName(state.p)} · ${t('חתך')} ${state.t}`;
      note.textContent = `${t('שורה לכל שנת דיגום, משבצת לכל ריבוע לאורך החתך.')} ${t(valueName())}.`;
      step.innerHTML = stepper('t', transectsOf(state.p));
      const qs = Array.from({ length: 25 }, (_, i) => i + 1);
      box.innerHTML = heat([...group(scoped, 'y')].sort((a, b) => b[0] - a[0]).map(([y, list]) => ({ label: String(years[y]), attrs: `data-key="y" data-go="year:${y}"`, cells: qs.map((q) => { const l = list.filter((v) => v.q === q); return l.length ? { v: value(l), tip: cellTip(`${years[y]} · ${t('ריבוע')} ${q}`, l), attrs: `data-go="q:${q}"`, text: '' } : null; }) })), qs, { cls: 'is-strip' });
    } else {
      title.textContent = `${plotName(state.p)} · ${t('חתך')} ${state.t} · ${t('ריבוע')} ${state.q}`;
      note.textContent = t('אילו מינים נמצאו בריבוע ובאילו שנים. לחיצה על שם מין בוחרת אותו.');
      step.innerHTML = stepper('q', Array.from({ length: 25 }, (_, i) => i + 1));
      const sampled = [...new Set(scoped.map((v) => v.y))].sort((a, b) => a - b);
      const present = [...speciesIn(scoped)].map((i) => sp[i]).sort((a, b) => a.fam - b.fam || a.name.localeCompare(b.name, 'he'));
      box.innerHTML = present.length ? `<div class="ch-scroll hb-matrix"><table class="ch-heat"><thead><tr><th></th>${sampled.map((y) => `<th class="${state.year === y ? 'is-on' : ''}">${String(years[y]).slice(2)}</th>`).join('')}</tr></thead><tbody>${present.map((s) => `<tr><th data-go="sp:${s.i}" data-key="sp"><i style="background:${FAMILIES[s.fam].color}"></i><span data-i18n-skip>${esc(s.name)}</span></th>${sampled.map((y) => `<td><span class="hb-dot${scoped.some((v) => v.y === y && v.list.includes(s.i)) ? ' is-on' : ''}" style="--c:${FAMILIES[s.fam].color}" data-tip="${esc(s.name)} · ${years[y]}"></span></td>`).join('')}</tr>`).join('')}</tbody></table></div>${legend(FAMILIES)}` : '<p class="db-empty">אין נתונים בסינון הזה</p>';
    }
  }

  // --- התרשימים ---
  function charts() {
    const scoped = visits.filter(inScope), now = scoped.filter(inYear);
    const counts = famCounts(now);
    chart('donut', donut(FAMILIES.map((f, i) => ({ ...f, value: counts[i], attrs: i < MAIN.length ? `data-key="fam" data-go="fam:${i}"` : '' })).filter((x) => x.value), { center: num(speciesIn(now).size), sub: t('מינים') }));

    const [a, b] = [state.a, state.b].map((v, i) => v || defaultSides()[i]);
    const label = (k) => t(sides.find((s) => s[0] === k)?.[1] || k);
    const sideA = sideVisits(a), sideB = sideVisits(b);
    const count = (list) => { const c = new Map(); list.forEach((v) => listOf(v).forEach((i) => c.set(i, (c.get(i) || 0) + 1))); return c; };
    const A = count(sideA), B = count(sideB);
    const share = (c, list, i) => (100 * (c.get(i) || 0)) / (list.length || 1);
    const common = [...new Set([...A.keys(), ...B.keys()])].sort((x, y) => share(B, sideB, y) + share(A, sideA, y) - share(B, sideB, x) - share(A, sideA, x)).slice(0, 8);
    chart('radar', common.length > 2 ? radar(common.map((i) => sp[i].name), [{ name: label(a), color: PALETTE[0], values: common.map((i) => share(A, sideA, i)) }, { name: label(b), color: PALETTE[1], values: common.map((i) => share(B, sideB, i)) }]) : '');
    $('[data-s="a"]').value = a; $('[data-s="b"]').value = b;

    const xs = years.map(String);
    const perYear = (list) => years.map((_, y) => value(list.filter((v) => v.y === y)));
    let series;
    if (state.p === null) series = ['Control', 'CattleGrazing', 'GoatCattleGrazing', 'Koreset'].map((k, i) => ({ name: t(TREAT[k]), color: PALETTE[i], values: perYear(visits.filter((v) => plots[v.p].treatment === k)) }));
    else {
      const me = state.t === null ? plotName(state.p) : `${t(state.q === null ? 'חתך' : 'ריבוע')} ${state.q ?? state.t}`;
      series = [{ name: me, color: PALETTE[0], values: perYear(scoped) }];
      if (state.t !== null) series.push({ name: `${t('ממוצע החלקה')}`, color: PALETTE[1], values: perYear(visits.filter((v) => v.p === state.p)) });
      else { const pair = defaultSides()[1]; if (pair.startsWith('p:')) series.push({ name: label(pair), color: PALETTE[1], values: perYear(visits.filter((v) => v.p === Number(pair.slice(2)))) }); }
    }
    chart('trend', lines(xs, series, { unit: unit() }));
    $('[data-card="trend"] h2 span').textContent = t(state.sp !== null ? 'שכיחות המין לאורך השנים' : 'מינים לריבוע לאורך השנים');

    const sampled = [...group(scoped, 'y')].sort((x, y) => x[0] - y[0]);
    chart('stack', stacked(sampled.map(([y, list]) => ({ label: String(years[y]), values: famCounts(list) })), FAMILIES));

    // תחלופה: משווים רק ריבועים שנדגמו גם בשנה הקודמת וגם בנוכחית
    const id = (v) => `${v.p}.${v.t}.${v.q}`;
    const turns = sampled.slice(1).map(([y, list], i) => {
      const prev = sampled[i][1], both = new Set(prev.map(id));
      const cur = list.filter((v) => both.has(id(v))), ids = new Set(cur.map(id));
      const A = speciesIn(prev.filter((v) => ids.has(id(v)))), B = speciesIn(cur);
      return { label: String(years[y]), up: [...B].filter((s) => !A.has(s)).length, down: [...A].filter((s) => !B.has(s)).length, n: cur.length };
    }).filter((x) => x.n);
    chart('turn', turns.length ? diverging(turns, t('נוספו'), t('נעלמו')) : '');

    const seen = new Map();
    scoped.forEach((v) => listOf(v).forEach((i) => (seen.get(i) || seen.set(i, new Set()).get(i)).add(v.y)));
    const total = sampled.length;
    chart('persist', total > 1 && seen.size ? columns(Array.from({ length: total }, (_, k) => ({ label: String(k + 1), value: [...seen.values()].filter((s) => s.size === k + 1).length, tip: `${t('מינים שנמצאו בשנים:')} ${k + 1} · ${num([...seen.values()].filter((s) => s.size === k + 1).length)}` }))) : '');

    const freq = new Map();
    now.forEach((v) => listOf(v).forEach((i) => freq.set(i, (freq.get(i) || 0) + 1)));
    const top = [...freq].sort((x, y) => y[1] - x[1]).slice(0, 40).map(([i, n]) => ({ label: sp[i].name, value: n, note: `${num((100 * n) / now.length, 1)}%`, color: '#0e6b87', attrs: `data-go="sp:${i}"` }));
    chart('tree', top.length ? treemap(top) : '');

    const cells = plots.map((_, p) => { const list = visits.filter((v) => v.p === p && inYear(v)); const c = famCounts(list); return list.length ? c.map((n) => n / list.length) : null; });
    chart('print', heat(plots.map((p, i) => ({ label: p.name, attrs: `data-key="p" data-go="p:${i}"`, cells: FAMILIES.map((f, k) => (cells[i] ? { v: cells[i][k], tip: `${plotName(i)} · ${t(f.label)}: ${num(cells[i][k], 2)}`, attrs: `data-go="${k < MAIN.length ? `pf:${i}.${k}` : `p:${i}`}"` } : null)) })), FAMILIES.map((f) => t(f.label))));
  }

  // --- מפה ---
  const map = miniMap($('.db-map'), { center: [34.945, 32.552], zoom: 13 });
  const color = (v, max) => { if (v === null) return '#d7dee1'; const a = Math.min(1, v / (max || 1)) ** 0.8; const mix = (x, y) => Math.round(x + (y - x) * a); return `rgb(${mix(214, 7)},${mix(236, 66)},${mix(242, 86)})`; };
  function mapData() {
    const plotV = plots.map((_, p) => value(visits.filter((v) => v.p === p && inYear(v))));
    const quadV = new Map();
    if (state.p !== null) group(visits.filter((v) => v.p === state.p && inYear(v)).map((v) => ({ ...v, k: `${v.p}.${v.t}.${v.q}` })), 'k').forEach((list, k) => quadV.set(k, value(list)));
    const qmax = Math.max(1, ...quadV.values());
    const pmax = Math.max(1, ...plotV.filter((v) => v !== null));
    return {
      plots: { type: 'FeatureCollection', features: plots.map((p, i) => ({ type: 'Feature', geometry: { type: 'Polygon', coordinates: p.rings }, properties: { i, color: color(plotV[i], pmax), on: state.p === i, name: plotName(i) } })) },
      lines: { type: 'FeatureCollection', features: transects.map((x) => ({ type: 'Feature', geometry: { type: 'LineString', coordinates: x.line }, properties: { p: x.p, t: x.t, on: state.p === x.p && state.t === x.t } })) },
      quads: { type: 'FeatureCollection', features: state.p === null ? [] : Object.entries(D.quads).filter(([k]) => k.startsWith(`${state.p}.`)).map(([k, c]) => { const [, tr, q] = k.split('.').map(Number); return { type: 'Feature', geometry: { type: 'Point', coordinates: c }, properties: { t: tr, q, color: color(quadV.get(k) ?? null, qmax), on: state.t === tr && state.q === q, tip: `${t('חתך')} ${tr} · ${t('ריבוע')} ${q}` } }; }) },
    };
  }
  let framed = '';
  function drawMap() {
    if (!map.getSource('plots')) return;
    const d = mapData();
    Object.entries(d).forEach(([k, v]) => map.getSource(k).setData(v));
    map.setPaintProperty('plot-fill', 'fill-opacity', state.p === null ? 0.82 : 0.12);
    const key = `${state.p}.${state.t}`;
    if (key === framed) return;
    framed = key;
    const coords = state.t !== null ? transects.find((x) => x.p === state.p && x.t === state.t)?.line : state.p !== null ? plots[state.p].rings[0] : plots.flatMap((p) => p.rings[0]);
    if (!coords) return;
    const bounds = coords.reduce((b, c) => b.extend(c), new maplibregl.LngLatBounds(coords[0], coords[0]));
    map.fitBounds(bounds, { padding: state.t !== null ? 70 : 36, maxZoom: 19, duration: 700 });
  }
  map.on('load', () => {
    const d = mapData();
    Object.entries(d).forEach(([k, v]) => map.addSource(k, { type: 'geojson', data: v }));
    map.addLayer({ id: 'plot-fill', type: 'fill', source: 'plots', paint: { 'fill-color': ['get', 'color'], 'fill-opacity': 0.82 } });
    map.addLayer({ id: 'plot-line', type: 'line', source: 'plots', paint: { 'line-color': ['case', ['get', 'on'], '#c2500a', '#0c566e'], 'line-width': ['case', ['get', 'on'], 3, 1.5] } });
    map.addLayer({ id: 'tr-line', type: 'line', source: 'lines', minzoom: 14.5, paint: { 'line-color': ['case', ['get', 'on'], '#c2500a', '#40565e'], 'line-width': ['case', ['get', 'on'], 4, 2] } });
    map.addLayer({ id: 'quad', type: 'circle', source: 'quads', paint: { 'circle-color': ['get', 'color'], 'circle-radius': ['interpolate', ['linear'], ['zoom'], 15, 3, 18, 8, 20, 13], 'circle-stroke-color': ['case', ['get', 'on'], '#c2500a', '#fff'], 'circle-stroke-width': ['case', ['get', 'on'], 3.5, 1] } });
    map.on('click', (e) => {
      const q = map.queryRenderedFeatures(e.point, { layers: ['quad'] })[0];
      if (q) return go(`tq:${q.properties.t}.${q.properties.q}`);
      const line = map.queryRenderedFeatures([[e.point.x - 8, e.point.y - 8], [e.point.x + 8, e.point.y + 8]], { layers: ['tr-line'] })[0];
      if (line) return go(`pt:${line.properties.p}.${line.properties.t}`);
      const p = map.queryRenderedFeatures(e.point, { layers: ['plot-fill'] })[0];
      if (p) go(`p:${p.properties.i}`);
    });
    ['plot-fill', 'quad', 'tr-line'].forEach((l) => { map.on('mouseenter', l, () => { map.getCanvas().style.cursor = 'pointer'; }); map.on('mouseleave', l, () => { map.getCanvas().style.cursor = ''; }); });
    drawMap();
  });

  // --- סרגל הבחירה ---
  const options = (list, all) => `<option value="">${all}</option>${list.map(([v, l]) => `<option value="${v}">${esc(l)}</option>`).join('')}`;
  function controls() {
    $('[data-s="p"]').innerHTML = options(plots.map((p, i) => [i, p.name]), 'כל החלקות');
    $('[data-s="t"]').innerHTML = options(state.p === null ? [] : transectsOf(state.p).map((v) => [v, v]), 'כל החתכים');
    $('[data-s="q"]').innerHTML = options(state.t === null ? [] : Array.from({ length: 25 }, (_, i) => [i + 1, i + 1]), 'כל הריבועים');
    $('[data-s="year"]').innerHTML = options(years.map((y, i) => [i, y]).reverse(), 'כל השנים');
    $('[data-s="fam"]').innerHTML = options(MAIN.map((m, i) => [i, m]), 'כל הקבוצות');
    ['p', 't', 'q', 'year', 'fam'].forEach((k) => { const e = $(`[data-s="${k}"]`); e.value = state[k] ?? ''; e.classList.toggle('is-on', state[k] !== null); });
    $('[data-s="t"]').disabled = state.p === null; $('[data-s="q"]').disabled = state.t === null;
    $('[data-sp]').value = state.sp === null ? '' : sp[state.sp].name;
    ['a', 'b'].forEach((k) => { $(`[data-s="${k}"]`).innerHTML = sides.map(([v, l]) => `<option value="${v}">${esc(l)}</option>`).join(''); });
    const crumbs = [['חלקה', state.p === null ? 'כל החלקות' : plots[state.p].name, 'up:p', state.p !== null], ['חתך', state.t === null ? '11 × 6' : state.t, 'up:t', state.t !== null], ['ריבוע', state.q === null ? '66 × 25' : state.q, 'up:q', state.q !== null], ['מין', state.sp === null ? String(sp.length) : sp[state.sp].name, 'up:sp', state.sp !== null]];
    $('[data-levels]').innerHTML = crumbs.map(([l, v, act, on], i) => `<li class="${on ? 'is-on' : ''}"><button type="button" data-go="${act}"><i>${i + 1}</i><span>${l}</span><b${i === 3 && on ? ' data-i18n-skip' : ''}>${esc(v)}</b></button></li>`).join('');
  }

  function kpis() {
    const now = visits.filter((v) => inScope(v) && inYear(v));
    const rocks = now.map((v) => v.rock).filter((v) => v !== null);
    const scoped = visits.filter(inScope);
    const by = years.map((_, y) => scoped.filter((v) => v.y === y));
    const per = (f) => by.map((l) => (l.length ? Number(f(l).toFixed(1)) : null));
    const rockMean = (l) => { const r = l.map((v) => v.rock).filter((v) => v !== null); return r.length ? r.reduce((s, v) => s + v, 0) / r.length : 0; };
    const items = [['מינים', num(speciesIn(now).size), per((l) => speciesIn(l).size)], [valueName(), value(now) === null ? '–' : num(value(now), 1) + unit(), per(value)], ['ריבועים שנדגמו', num(new Set(now.map((v) => `${v.p}.${v.t}.${v.q}`)).size), per((l) => l.length)], ['שנות דיגום', num(new Set(now.map((v) => v.y)).size), []], ['כיסוי סלע ממוצע', rocks.length ? `${num(rocks.reduce((s, v) => s + v, 0) / rocks.length, 0)}%` : '–', per(rockMean)]];
    $('[data-kpis]').innerHTML = items.map(([l, v, series]) => kpiCard(l, v, { series, years })).join('');
  }

  let shown = false;
  function drawOverview() {
    const o = overview({ D, visits, sp, TREAT, HABITAT, MAIN, num });
    const r = research({ D, visits, sp, TREAT, HABITAT, TREAT_COLOR, num });
    oMain.innerHTML = r.questions() + kpiHelp() + o.kpis + o.park; oTrend.innerHTML = r.persistence() + o.change; oHab.innerHTML = o.habitats + r.distribution();
    const where = placeMap((i) => go(`p:${i}`));
    oMain.querySelector('.db-kpis').after(where.el);
    where.update({ title: t('איפה חלקות הניטור'), note: t('כל שטח הוא חלקה, בצבע לפי הטיפול. לחיצה פותחת את החלקה.'), fit: 'areas',
      areas: plots.map((p, i) => ({ rings: p.rings, color: TREAT_COLOR[p.treatment], label: t(p.name), pick: String(i), text: `${t(p.name)} · ${t(TREAT[p.treatment] || p.treatment)}` })),
      key: [...new Set(plots.map((p) => p.treatment))].map((k) => ({ label: t(TREAT[k] || k), color: TREAT_COLOR[k] })) });
    // בחירת מדד או מסלול מציירת מחדש רק את הכרטיס שלה
    // החקר החופשי יושב בקופסה משלו, כדי שהבחירות בו לא יתאפסו כשמחליפים מדד בכרטיסים שמתחתיו
    const exBox = document.createElement('div'), restBox = document.createElement('div');
    oTreat.replaceChildren(exBox, restBox);
    explorer({ el: exBox, D, visits, sp, TREAT, HABITAT, TREAT_COLOR, num });
    const treat = (m) => { restBox.innerHTML = r.treatment(m) + r.plotTable() + r.hetero() + o.groups; };
    treat('transect'); oComp.innerHTML = r.composition(null);
    oTreat.onclick = (e) => { const b = e.target.closest('[data-metric]'); if (b) treat(b.dataset.metric); };
    oComp.onchange = (e) => { if (e.target.matches('[data-traj]')) oComp.innerHTML = r.composition(e.target.value === '' ? null : e.target.value); };
    // איכות נתונים: כמה ריבועים נדגמו בכל חלקה ושנה
    const cells = plots.map((_, p) => years.map((_, y) => visits.filter((v) => v.p === p && v.y === y).length));
    oQual.innerHTML = `<section class="db-card"><header><h2>${t('איכות הנתונים')}</h2></header><p class="db-note">${t('העמוד מראה עד כמה אפשר לסמוך על המספרים. בנתונים שנאספים בשטח יש תמיד חסרים וטעויות, ולכן מפורט כאן מה חסר או חריג ואיך זה משפיע על התרשימים.')}</p>${checks([
      [t('ביקורי דגימה (ריבוע בשנה)'), num(visits.length)],
      [t('תצפיות צומח'), num(visits.reduce((a, v) => a + v.list.length, 0))],
      [t('ביקורים בלי אף מין'), num(visits.filter((v) => !v.list.length).length), t('ייתכן שהריבוע היה ריק וייתכן שהרישום חסר. הביקורים האלה נכללים בממוצעים.')],
      [t('ביקורים בלי כיסוי סלע'), num(visits.filter((v) => v.rock === null).length), t('לא נרשם כמה מהריבוע מכוסה סלע. ספירת המינים לא מושפעת.')],
      [t('שמות שלא זוהו עד רמת המין'), num(sp.filter((x) => x.name.includes('ב.מ')).length), t('צמחים שזוהו רק בקירוב. הם לא נכללים בדירוג המינים שבעלייה ובירידה.')],
      [t('חלקות שנדגמו בסקר האחרון'), `${num(cells.filter((r) => r.at(-1)).length)} / ${num(plots.length)}`],
    ])}</section><section class="db-card"><header><h2>${t('כמה ריבועים נדגמו בכל חלקה ושנה')}</h2></header><p class="db-note">${t('מתוך 150 בחלקה. משבצת ריקה: החלקה לא נדגמה באותה שנה.')}</p>${heat(plots.map((p, i) => ({ label: p.name, cells: cells[i].map((n, y) => (n ? { v: n, text: num(n), tip: `${t(p.name)} · ${years[y]}: ${num(n)}` } : null)) })), years.map(String))}</section>`;
  }
  function draw() {
    if (!PAGES.includes(state.view)) state.view = 'overview';
    show(state.view);
    const exploring = state.view === 'explore' || state.view === 'charts';
    scope.hidden = !exploring;
    if (!shown) { shown = true; drawOverview(); }
    if (exploring) { controls(); kpis(); navigator(); charts(); map.resize(); drawMap(); }
    const hash = new URLSearchParams(Object.entries(state).filter(([, v]) => v !== null)).toString();
    history.replaceState(null, '', `${location.pathname}${location.search}${hash ? `#${hash}` : ''}`);
  }
  // שינוי רמה מאפס את הרמות שמתחתיה
  function set(k, v) {
    state[k] = v;
    if (k === 'p') { state.t = state.q = state.a = state.b = null; }
    if (k === 't') state.q = null;
  }
  function go(action) {
    const [k, raw] = action.split(':'), n = raw === undefined || raw === '' ? null : raw.split('.').map(Number);
    if (k === 'view') { state.view = raw; draw(); return; }
    // לחיצה על חלקה או מין בתמונת-העל עוברת לחקירה
    if (state.view !== 'explore' && state.view !== 'charts') { state.view = 'explore'; scrollTo({ top: 0 }); }
    if (k === 'up') { const lvl = raw; if (lvl === 'p') set('p', null); else if (lvl === 't') set('t', null); else set(lvl, null); }
    else if (k === 'tq') { state.t = n[0]; state.q = n[1]; }
    else if (k === 'pt') { set('p', n[0]); state.t = n[1]; }
    else if (k === 'pf') { set('p', n[0]); state.fam = n[1]; }
    else if (k === 'fam' || k === 'year' || k === 'sp') state[k] = state[k] === n[0] ? null : n[0];
    else if (n) set(k, n[0]);
    draw();
  }

  root.addEventListener('click', (e) => {
    let b;
    if ((b = e.target.closest('[data-go]'))) go(b.dataset.go);
    else if (e.target.closest('[data-reset]')) { Object.keys(state).forEach((k) => { state[k] = null; }); state.view = 'explore'; draw(); }
    else if (e.target.closest('[data-csv]')) csv();
  });
  root.addEventListener('change', (e) => {
    const k = e.target.dataset.s;
    if (k === 'a' || k === 'b') { state[k] = e.target.value; charts(); return; }
    if (k) { set(k, e.target.value === '' ? null : Number(e.target.value)); draw(); }
    if (e.target.matches('[data-sp]')) { const found = byName.get(e.target.value.trim()); if (found || !e.target.value.trim()) { state.sp = found ? found.i : null; draw(); } }
  });
  // שורות הנתונים של התחום הנבחר: מין בכל חלקה ושנה
  function csv() {
    const rows = new Map();
    visits.filter((v) => inScope(v) && inYear(v)).forEach((v) => listOf(v).forEach((i) => { if (state.sp === null || state.sp === i) { const k = `${v.p}|${v.y}|${i}`; rows.set(k, (rows.get(k) || 0) + 1); } }));
    const cell = (v) => `"${String(v).replace(/"/g, '""')}"`;
    const out = [['חלקה', 'טיפול', 'שנה', 'מין', 'קבוצה תפקודית', 'ריבועים'].map((h) => t(h)), ...[...rows].map(([k, n]) => { const [p, y, i] = k.split('|').map(Number); return [plotName(p), t(TREAT[plots[p].treatment]), years[y], sp[i].name, t(sp[i].group), n]; })];
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\ufeff' + out.map((l) => l.map(cell).join(',')).join('\r\n')], { type: 'text/csv' }));
    a.download = 'herbaceous-survey.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  const tip = $('.db-tip');
  root.addEventListener('pointermove', (e) => {
    const b = e.pointerType === 'mouse' && e.target.closest('[data-tip]');
    tip.hidden = !b;
    if (b) { tip.textContent = b.dataset.tip; tip.style.left = `${Math.min(e.clientX + 12, innerWidth - tip.offsetWidth - 8)}px`; tip.style.top = `${e.clientY + 14}px`; }
  });
  addEventListener('hashchange', () => { readHash(); draw(); });
  draw();
} catch (e) {
  console.warn(e);
  root.innerHTML = `<p class="own-loading">לא ניתן לטעון את הנתונים כרגע. נסו לרענן את הדף.</p><p class="own-loading">${backLink()}</p>`;
}
