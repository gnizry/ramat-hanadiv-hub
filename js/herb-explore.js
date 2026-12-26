// חקר חופשי של סקר העשבוניים: בוחרים מדד וחלקות, ורואים לאורך השנים ביקורת מול טיפול,
// את ההפרש מהביקורת, ואת הגשם בחורף שלפני כל סקר. הכול מחושב מ-data/herb.json.
import { t } from './i18n.js';
import { esc, getJSON } from './own-common.js';
import { heat } from './charts.js';
import { HAB_COLOR } from './herb-research.js';
import { rainBySeason } from './rain.js';

const mean = (a) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : null);
const counts = (list) => { const c = new Map(); list.forEach((v) => v.list.forEach((s) => c.set(s, (c.get(s) || 0) + 1))); return c; };
const perTransect = (list, f) => { const by = new Map(); list.forEach((v) => (by.get(v.t) || by.set(v.t, []).get(v.t)).push(v)); return mean([...by.values()].map(f)); };
const shares = (list) => { const c = [...counts(list).values()]; const n = c.reduce((s, v) => s + v, 0) || 1; return c.map((v) => v / n); };

export function explorer({ el, D, visits, sp, TREAT, HABITAT, TREAT_COLOR, num }) {
  const { plots, years } = D;
  const cell = plots.map(() => years.map(() => []));
  visits.forEach((v) => cell[v.p][v.y].push(v));
  const habitats = Object.keys(HAB_COLOR).filter((h) => plots.some((p) => p.habitat === h));
  const inHab = (h) => plots.map((_, i) => i).filter((i) => plots[i].habitat === h);
  const controlOf = (i) => inHab(plots[i].habitat).find((k) => plots[k].treatment === 'Control');
  const groups = [...new Set(sp.map((s) => s.group))].sort((a, b) => a.localeCompare(b, 'he'));
  const species = [...counts(visits)].sort((a, b) => b[1] - a[1]).slice(0, 80);

  const METRICS = {
    rich: { label: 'עושר: מינים בחתך', digits: 1, f: (l) => perTransect(l, (x) => counts(x).size) },
    quad: { label: 'עושר: מינים בריבוע', digits: 1, f: (l) => mean(l.map((v) => v.list.length)) },
    plot: { label: 'עושר: מינים בחלקה כולה', digits: 0, f: (l) => counts(l).size },
    shannon: { label: 'מגוון: מדד Shannon', digits: 2, f: (l) => perTransect(l, (x) => -shares(x).reduce((s, p) => s + p * Math.log(p), 0)) },
    simpson: { label: 'מגוון: מדד Simpson', digits: 3, f: (l) => perTransect(l, (x) => 1 - shares(x).reduce((s, p) => s + p * p, 0)) },
    group: { label: 'שפע: קבוצה תפקודית (מינים בריבוע)', digits: 2, pick: 'group', f: (l) => mean(l.map((v) => v.list.filter((i) => sp[i].group === state.group).length)) },
    species: { label: 'שפע: מין (אחוז מהריבועים)', digits: 0, pick: 'species', f: (l) => (100 * l.filter((v) => v.list.includes(state.species)).length) / l.length },
  };
  const state = { metric: 'rich', group: groups.includes('קטניות') ? 'קטניות' : groups[0], species: species[0]?.[0], view: 'values', on: new Set(inHab(habitats[0])) };
  let rain = null;
  getJSON('data/weather.json').then((W) => { rain = rainBySeason(W); draw(); }).catch((e) => console.warn('rain', e));

  // תרשים קווים עם אפשרות לערכים שליליים. קו מקווקו = חלקת ביקורת
  function chart(series, digits) {
    const W = 640, H = 270, L = 40, R = 14, T = 10, B = 24;
    const all = series.flatMap((s) => s.values).filter((v) => v !== null);
    if (!all.length) return `<p class="db-empty">${t('אין נתונים בסינון הזה')}</p>`;
    let min = Math.min(0, ...all), max = Math.max(0, ...all);
    const pad = (max - min) * 0.08 || 1; max += pad; if (min < 0) min -= pad;
    const x = (i) => L + (i / (years.length - 1)) * (W - L - R), y = (v) => T + (1 - (v - min) / (max - min)) * (H - T - B);
    const grid = Array.from({ length: 5 }, (_, k) => min + ((max - min) * k) / 4).map((v) => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="ch-grid"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end" class="ch-axis">${num(v, max - min < 5 ? 2 : 0)}</text>`).join('');
    const zero = min < 0 ? `<line x1="${L}" x2="${W - R}" y1="${y(0)}" y2="${y(0)}" stroke="#334" stroke-width="1.2"/>` : '';
    const ticks = years.map((yr, i) => `<text x="${x(i)}" y="${H - 6}" text-anchor="middle" class="ch-axis">${String(yr).slice(2)}</text>`).join('');
    const body = series.map((s) => {
      const pts = s.values.map((v, i) => (v === null ? null : [x(i), y(v), v, i])).filter(Boolean);
      return `<polyline points="${pts.map((p) => `${p[0]},${p[1]}`).join(' ')}" fill="none" stroke="${s.color}" stroke-width="2.5"${s.dash ? ' stroke-dasharray="6 4"' : ''}/>${pts.map((p) => `<circle cx="${p[0]}" cy="${p[1]}" r="4" fill="${s.dash ? '#fff' : s.color}" stroke="${s.color}" stroke-width="2"><title>${esc(s.name)} · ${years[p[3]]}: ${num(p[2], digits)}</title></circle>`).join('')}`;
    }).join('');
    return `<svg class="hx-chart" viewBox="0 0 ${W} ${H}" direction="ltr" role="img">${grid}${zero}${ticks}${body}</svg>
      <ul class="ch-legend">${series.map((s) => `<li><i style="background:${s.color}${s.dash ? ';opacity:.45' : ''}"></i><span>${esc(s.name)}</span></li>`).join('')}</ul>`;
  }

  function rainBars() {
    if (!rain) return '';
    const v = years.map((y) => rain(y)), max = Math.max(1, ...v.map((r) => r?.mm || 0));
    return `<h3>${t('גשם בחורף שלפני הסקר (מ"מ)')}</h3><div class="hx-rain" dir="ltr">${years.map((y, i) => `<div title="${y}: ${v[i] ? v[i].mm : '–'}"><em>${v[i] ? v[i].mm : ''}</em><span><b class="${v[i]?.estimated ? 'is-est' : ''}" style="height:${v[i] ? (100 * v[i].mm) / max : 0}%"></b></span><small>${String(y).slice(2)}</small></div>`).join('')}</div>
      <p class="db-note">${t('עמודה מלאה: התחנה ברמת הנדיב. עמודה מפוספסת: אומדן ממודל, כשאין נתוני תחנה.')}</p>`;
  }

  function draw() {
    const m = METRICS[state.metric];
    const value = plots.map((_, i) => years.map((_, y) => (cell[i][y].length ? m.f(cell[i][y]) : null)));
    const chosen = plots.map((_, i) => i).filter((i) => state.on.has(i));
    const oneHabitat = new Set(chosen.map((i) => plots[i].habitat)).size === 1;
    const color = (i) => (oneHabitat ? TREAT_COLOR[plots[i].treatment] : HAB_COLOR[plots[i].habitat]);
    const diff = state.view === 'diff';
    const list = diff ? chosen.filter((i) => plots[i].treatment !== 'Control' && controlOf(i) !== undefined) : chosen;
    const series = list.map((i) => ({
      name: `${t(HABITAT[plots[i].habitat])} · ${t(TREAT[plots[i].treatment])}`, color: color(i), dash: !diff && plots[i].treatment === 'Control',
      values: years.map((_, y) => (!diff ? value[i][y] : value[i][y] === null || value[controlOf(i)][y] === null ? null : value[i][y] - value[controlOf(i)][y])),
    }));
    const option = (v, label, cur) => `<option value="${v}"${String(v) === String(cur) ? ' selected' : ''}>${esc(label)}</option>`;
    el.innerHTML = `<section class="db-card hx"><header><h2>${t('חקר חופשי: ביקורת מול טיפול לאורך השנים')}</h2></header>
      <div class="hx-bar">
        <label>${t('מה להציג')}<select data-x="metric">${Object.entries(METRICS).map(([k, x]) => option(k, t(x.label), state.metric)).join('')}</select></label>
        ${m.pick === 'group' ? `<label>${t('קבוצה תפקודית')}<select data-x="group">${groups.map((g) => option(g, t(g), state.group)).join('')}</select></label>` : ''}
        ${m.pick === 'species' ? `<label>${t('מין (80 השכיחים)')}<select data-x="species" data-i18n-skip>${species.map(([s]) => option(s, sp[s].name, state.species)).join('')}</select></label>` : ''}
        <div class="db-seg"><button type="button" data-view="values" aria-pressed="${!diff}">${t('ערכים')}</button><button type="button" data-view="diff" aria-pressed="${diff}">${t('הפרש מהביקורת')}</button></div>
      </div>
      <div class="hx-habs">${habitats.map((h) => `<fieldset><legend><button type="button" data-hab="${h}"><i style="background:${HAB_COLOR[h]}"></i>${t(HABITAT[h])}</button></legend>${inHab(h).map((i) => `<label><input type="checkbox" data-plot="${i}"${state.on.has(i) ? ' checked' : ''}> ${t(TREAT[plots[i].treatment])}</label>`).join('')}</fieldset>`).join('')}</div>
      <p class="db-note">${t(diff ? 'מעל האפס: יותר מאשר בחלקת הביקורת באותו בית גידול. בבית גידול בלי ביקורת אין הפרש.' : 'קו מקווקו: חלקת ביקורת בלי רעייה. לחיצה על שם בית גידול מציגה רק אותו.')}</p>
      ${series.length ? chart(series, m.digits) : `<p class="db-empty">${t('בחרו לפחות חלקה אחת להשוואה')}</p>`}
      ${rainBars()}
      <h3>${t('כל החלקות והשנים')}</h3>${heat(plots.map((p, i) => ({ label: `${t(HABITAT[p.habitat])} · ${t(TREAT[p.treatment])}`, cells: years.map((yr, y) => (value[i][y] === null ? null : { v: value[i][y], text: num(value[i][y], m.digits), tip: `${t(p.name)} · ${yr}` })) })), years.map((y) => String(y).slice(2)), { digits: m.digits })}
      <p class="db-note">${t('קשר שנראה בתרשים אינו מוכיח סיבה. לא נערך כאן מבחן מובהקות, ומספר הריבועים שנדגמו משתנה בין שנים.')}</p></section>`;
  }
  el.addEventListener('change', (e) => {
    const k = e.target.dataset.x, p = e.target.dataset.plot;
    if (k) state[k] = k === 'species' ? Number(e.target.value) : e.target.value;
    else if (p !== undefined) state.on[e.target.checked ? 'add' : 'delete'](Number(p));
    else return;
    draw();
  });
  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-view], [data-hab]');
    if (!b) return;
    if (b.dataset.view) state.view = b.dataset.view; else state.on = new Set(inHab(b.dataset.hab));
    draw();
  });
  draw();
}
