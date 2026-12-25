// תמונת-על של סקר העשבוניים: טיפול מול ביקורת בכל בית גידול, מגמות ארוכות טווח ומינים.
// כל המספרים מחושבים מ-data/herb.json, כך שאחרי דיגום חדש הם מתעדכנים לבד.
import { t } from './i18n.js';
import { esc } from './own-common.js';
import { lines } from './charts.js';
import { kpiCard } from './dash-shell.js';

export const TREAT_COLOR = { Control: '#5d7079', CattleGrazing: '#257de0', GoatCattleGrazing: '#f47230', Koreset: '#00b894', CypressGrazing: '#e09a00' };
const mean = (a) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : null);

export function overview({ D, visits, sp, TREAT, HABITAT, MAIN, num }) {
  const { plots, years } = D;
  const signed = (v, d = 1) => `<bdi dir="ltr">${v > 0 ? '+' : ''}${num(v, d)}</bdi>`;
  const byPlotYear = plots.map(() => years.map(() => []));
  visits.forEach((v) => byPlotYear[v.p][v.y].push(v));
  const richness = byPlotYear.map((row) => row.map((list) => mean(list.map((v) => v.list.length))));
  const habitats = [...new Set(plots.map((p) => p.habitat))].map((key) => {
    const ids = plots.map((p, i) => i).filter((i) => plots[i].habitat === key);
    // נקודת ההשוואה: חלקת הביקורת. בכבארה אין ביקורת, ולכן משווים בין שני סוגי הרעייה
    const control = ids.find((i) => plots[i].treatment === 'Control');
    const base = control ?? ids.find((i) => plots[i].treatment === 'CattleGrazing');
    const pairs = ids.filter((i) => i !== base).map((i) => {
      const common = years.map((_, y) => y).filter((y) => richness[i][y] !== null && richness[base][y] !== null);
      const diffs = common.map((y) => richness[i][y] - richness[base][y]);
      // הבדל לפי קבוצה תפקודית: מינים בממוצע לריבוע מכל קבוצה, בשנים המשותפות
      const groups = MAIN.map((name) => {
        const per = (p) => mean(common.flatMap((y) => byPlotYear[p][y]).map((v) => v.list.filter((s) => sp[s].group === name).length));
        return per(i) - per(base);
      });
      return { i, base, diff: mean(diffs), higher: diffs.filter((d) => d > 0).length, n: common.length, groups };
    });
    return { key, ids, control, base, pairs };
  });

  // מגמה בכל הפארק: רק חלקות שנדגמו ברציפות, ורק שנים שבהן כולן נדגמו (אחרת ההשוואה מוטה)
  const last = years.length - 1;
  const core = plots.map((_, i) => i).filter((i) => richness[i][last] !== null && richness[i].findIndex((v) => v !== null) <= years.indexOf(2008));
  const coreYears = years.map((_, y) => y).filter((y) => core.every((i) => richness[i][y] !== null));
  const early = coreYears.slice(0, 2), late = coreYears.slice(-2);
  const span = (ys) => ys.map((y) => years[y]).join(', ');
  const coreList = coreYears.map((y) => core.flatMap((i) => byPlotYear[i][y]));
  const parkRich = coreList.map((list) => mean(list.map((v) => v.list.length)));

  // שינוי בשכיחות כל מין: אחוז הריבועים, שתי השנים האחרונות פחות שתי הראשונות
  const freq = coreYears.map((y, k) => { const c = new Map(); coreList[k].forEach((v) => v.list.forEach((s) => c.set(s, (c.get(s) || 0) + 1))); return c; });
  const share = (s, ys) => mean(ys.map((y) => { const k = coreYears.indexOf(y); return (100 * (freq[k].get(s) || 0)) / coreList[k].length; }));
  // צמחים שלא זוהו עד רמת המין ("ב.מ.") משתנים לפי אופן הזיהוי, ולכן לא נכנסים לדירוג
  const changes = sp.filter((s) => !s.name.includes('ב.מ')).map((s) => ({ s, from: share(s.i, early), to: share(s.i, late) })).map((x) => ({ ...x, d: x.to - x.from })).sort((a, b) => b.d - a.d);
  const up = changes.slice(0, 8), down = changes.slice(-8).reverse();
  const maxD = Math.max(...[...up, ...down].map((x) => Math.abs(x.d)), 1);
  const bars = (list, cls) => list.map((x) => `<button type="button" class="ov-sp ${cls}" data-go="sp:${x.s.i}"><span data-i18n-skip>${esc(x.s.name)}</span><i><em style="width:${(100 * Math.abs(x.d)) / maxD}%"></em></i><b><bdi dir="ltr">${num(x.from, 0)}% → ${num(x.to, 0)}%</bdi></b></button>`).join('');

  // מינים לפי בית גידול: בשתי שנות הדיגום האחרונות
  const habList = habitats.map((h) => {
    const list = h.ids.flatMap((i) => late.flatMap((y) => byPlotYear[i][y]));
    const all = h.ids.flatMap((i) => byPlotYear[i].flat());
    const c = new Map(); list.forEach((v) => v.list.forEach((s) => c.set(s, (c.get(s) || 0) + 1)));
    return { ...h, n: list.length, c, ever: new Set(all.flatMap((v) => v.list)) };
  }).filter((h) => h.n);
  const picked = [...new Set(habList.flatMap((h) => [...h.c].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([s]) => s)))];
  const onlyHere = (h) => [...h.ever].filter((s) => habList.every((o) => o === h || !o.ever.has(s))).length;
  const shade = (v) => `background:rgba(14,107,135,${(0.06 + 0.94 * Math.min(1, v / 100)).toFixed(2)});color:${v > 45 ? '#fff' : '#12323c'}`;

  // צבע מתפצל: כחול יותר מינים מהביקורת, אדום פחות, אפור בלי הבדל
  const div = (v) => { const a = Math.min(1, Math.abs(v) / 1.5); const to = v > 0 ? [37, 110, 200] : [204, 62, 50]; const c = [236, 240, 241].map((x, k) => Math.round(x + (to[k] - x) * a)); return `background:rgb(${c});color:${a > 0.55 ? '#fff' : '#12323c'}`; };

  const habCards = habitats.map((h) => {
    const ys = years.map((_, y) => y).filter((y) => h.ids.some((i) => richness[i][y] !== null));
    const series = h.ids.map((i) => ({ name: t(TREAT[plots[i].treatment]), color: TREAT_COLOR[plots[i].treatment], values: ys.map((y) => richness[i][y]) }));
    const facts = h.pairs.map((x) => `<li><button type="button" data-go="p:${x.i}"><i style="background:${TREAT_COLOR[plots[x.i].treatment]}"></i>${t(TREAT[plots[x.i].treatment])}</button> <b>${signed(x.diff)}</b> <span>${t('מינים לריבוע')}. ${t('גבוה יותר בשנים:')} <bdi dir="ltr">${x.higher}/${x.n}</bdi></span></li>`).join('');
    return `<article class="ov-hab"><h3>${t(HABITAT[h.key])}</h3><p class="db-note">${t(h.control === undefined ? 'אין חלקת ביקורת. ההשוואה מול רעיית בקר.' : 'ההשוואה מול חלקת הביקורת.')}</p><ul>${facts}</ul>${lines(ys.map((y) => String(years[y])), series)}</article>`;
  }).join('');

  const groupRows = habitats.flatMap((h) => h.pairs.map((x) => `<tr><th data-go="p:${x.i}">${t(plots[x.i].name)}<small>${t('מול')} ${t(plots[x.base].name)}</small></th>${x.groups.map((v, k) => `<td style="${div(v)}" data-tip="${esc(`${t(plots[x.i].name)} · ${t(MAIN[k])}: ${v > 0 ? '+' : ''}${num(v, 2)}`)}">${signed(v)}</td>`).join('')}</tr>`)).join('');

  const coreNames = coreYears.map((y) => String(years[y]));
  const trendSeries = habitats.map((h, k) => ({ name: t(HABITAT[h.key]), color: ['#257de0', '#f47230', '#00b894', '#e09a00', '#c45aa0'][k], ids: h.ids.filter((i) => core.includes(i)) })).filter((s) => s.ids.length)
    .map((s) => ({ ...s, values: coreYears.map((y) => mean(s.ids.flatMap((i) => byPlotYear[i][y]).map((v) => v.list.length))) }));
  const delta = (vals) => mean(vals.slice(-2)) - mean(vals.slice(0, 2));
  // לכל מדד גרף זעיר לפי שנות החלקות הרציפות
  const coreYearNums = coreYears.map((y) => years[y]);
  const kpi = (label, value, series) => kpiCard(label, value, { series, years: coreYearNums });

  const html = `
    <div class="db-kpis">
      ${kpi(t('שנות ניטור'), `<bdi dir="ltr">${years[0]}–${years[last]}</bdi>`)}
      ${kpi(t('מינים שנרשמו'), num(sp.length), coreList.map((l) => new Set(l.flatMap((v) => v.list)).size))}
      ${kpi(t('מינים לריבוע, השנים הראשונות'), num(mean(parkRich.slice(0, 2)), 1))}
      ${kpi(t('מינים לריבוע, השנים האחרונות'), num(mean(parkRich.slice(-2)), 1), parkRich.map((v) => Number(v.toFixed(1))))}
      ${kpi(t('שינוי'), signed(delta(parkRich)))}
    </div>
    <section class="db-card"><header><h2>${t('טיפול מול ביקורת, בכל בית גידול')}</h2></header>
      <p class="db-note">${t('ממוצע ההפרש במינים לריבוע, בשנים שבהן שתי החלקות נדגמו. יש חלקה אחת לכל טיפול, ולכן זו אינדיקציה ולא הוכחה סטטיסטית.')}</p>
      <div class="ov-habs">${habCards}</div></section>
    <section class="db-card"><header><h2>${t('מגמה ארוכת טווח בכל הפארק')}</h2></header>
      <p class="db-note">${t('מינים בממוצע לריבוע לפי בית גידול. רק חלקות שנדגמו ברציפות ושנים שבהן כולן נדגמו. חלק מהשינויים בין שנים נובע מהגשם, ולכן את השפעת הטיפול בודקים מול הביקורת.')}</p>
      <ul class="ov-deltas">${trendSeries.map((s) => `<li><i style="background:${s.color}"></i>${s.name} <b>${signed(delta(s.values))}</b></li>`).join('')}</ul>
      ${lines(coreNames, trendSeries)}</section>
    <section class="db-card"><header><h2>${t('מינים בעלייה ובירידה')}</h2></header>
      <p class="db-note"><span>${t('אחוז הריבועים שבהם המין נמצא, בחלקות הרציפות, בלי צמחים שלא זוהו עד רמת המין.')}</span> <bdi dir="ltr">${span(early)} → ${span(late)}</bdi>. <span>${t('לחיצה על מין פותחת אותו.')}</span></p>
      <div class="ov-change"><div><h3>${t('בעלייה')}</h3>${bars(up, 'is-up')}</div><div><h3>${t('בירידה')}</h3>${bars(down, 'is-down')}</div></div></section>
    <section class="db-card"><header><h2>${t('אילו מינים נמצאים בכל בית גידול')}</h2></header>
      <p class="db-note"><span>${t('חמשת המינים השכיחים בכל בית גידול, ואחוז הריבועים שבהם נמצאו בשנים:')}</span> <bdi dir="ltr">${span(late)}</bdi></p>
      <div class="ch-scroll"><table class="ov-table"><thead><tr><th></th>${habList.map((h) => `<th>${t(HABITAT[h.key])}</th>`).join('')}</tr></thead><tbody>
      <tr class="ov-sum"><th>${t('מינים שנרשמו')}</th>${habList.map((h) => `<td>${num(h.ever.size)}</td>`).join('')}</tr>
      <tr class="ov-sum"><th>${t('מינים שנמצאו רק כאן')}</th>${habList.map((h) => `<td>${num(onlyHere(h))}</td>`).join('')}</tr>
      ${picked.map((s) => `<tr><th data-go="sp:${s}" data-i18n-skip>${esc(sp[s].name)}</th>${habList.map((h) => { const v = (100 * (h.c.get(s) || 0)) / h.n; return `<td style="${shade(v)}">${num(v, 0)}%</td>`; }).join('')}</tr>`).join('')}
      </tbody></table></div></section>
    <details class="db-card hb-more"><summary>${t('מה הטיפול משנה: קבוצות תפקודיות')}</summary>
      <p class="db-note">${t('מינים בממוצע לריבוע, החלקה המטופלת פחות חלקת ההשוואה. כחול: יותר. אדום: פחות.')}</p>
      <div class="ch-scroll"><table class="ov-table"><thead><tr><th></th>${MAIN.map((m) => `<th>${t(m)}</th>`).join('')}</tr></thead><tbody>${groupRows}</tbody></table></div></details>`;
  const part = document.createElement('template');
  part.innerHTML = html;
  const [kpis, treat, park, change, habitatsCard, groups] = [...part.content.children].map((e) => e.outerHTML);
  return { kpis, treat, park, change, habitats: habitatsCard, groups };
}
