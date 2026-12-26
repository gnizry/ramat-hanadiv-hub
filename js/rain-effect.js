// "גשם ומועדים": איך הגשם קשור למועד ההופעה (מוקדם, מאוחר, לא הופיע) בכל עונת ניטור.
// מבוסס על תאריכי הסקרים בלבד: "הופעה ראשונה" היא הסקר הראשון שבו נרשם, לא היום שבו התחיל בפועל.
import { t, lang } from './i18n.js';
import { esc, getJSON } from './own-common.js';
import { rainBySeason } from './rain.js';

const DAY = 864e5;
const RAIN_MONTHS = [9, 10, 11, 12, 1, 2, 3, 4, 5];
const median = (a) => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : null; };
const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
function pearson(pts) {
  if (pts.length < 5) return null;
  const mx = mean(pts.map((p) => p.x)), my = mean(pts.map((p) => p.y));
  let xy = 0, xx = 0, yy = 0;
  pts.forEach((p) => { xy += (p.x - mx) * (p.y - my); xx += (p.x - mx) ** 2; yy += (p.y - my) ** 2; });
  return xx && yy ? xy / Math.sqrt(xx * yy) : null;
}
// מה נחשב "המועד" של מין בעונה
const WHEN = { first: 'הופעה ראשונה', mid: 'מרכז התצפיות (חציון)', last: 'הופעה אחרונה' };
function whenDay(list, how) {
  const s = [...list].sort((a, b) => a.day - b.day);
  if (how !== 'mid') return how === 'last' ? s.at(-1).day : s[0].day;
  let half = s.reduce((n, x) => n + x.w, 0) / 2;
  return s.find((x) => (half -= x.w) <= 0).day;
}
// מדדי גשם לבחירה. v: ערכים חודשיים מספטמבר עד מאי
const sum = (v, a, b) => (v.slice(a, b).every((x) => x != null) ? v.slice(a, b).reduce((s, x) => s + x, 0) : null);
const METRICS = {
  early: { label: 'גשם מוקדם (ספטמבר עד נובמבר)', unit: 'מ"מ', f: (v) => sum(v, 0, 3) },
  winter: { label: 'גשם חורף (דצמבר עד פברואר)', unit: 'מ"מ', f: (v) => sum(v, 3, 6) },
  spring: { label: 'גשם אביב (מרץ עד מאי)', unit: 'מ"מ', f: (v) => sum(v, 6, 9) },
  total: { label: 'גשם בכל העונה', unit: 'מ"מ', f: (v) => sum(v, 0, 9) },
  onset: { label: 'מתי הצטברו 100 מ"מ (ימים מ-1 בספטמבר)', unit: 'ימים', f: (v) => { let c = 0; for (let i = 0; i < 9; i++) { if (v[i] == null) return null; const prev = c; c += v[i]; if (c >= 100) return Math.round((i + (100 - prev) / v[i]) * 30.4); } return null; } },
};

export function rainEffect(el) {
  const state = { dim: null, item: null, metric: 'early', order: 'year', when: null };
  let rain = null, ctx = null;
  getJSON('data/weather.json').then((W) => { rain = rainBySeason(W); draw(); }).catch((e) => console.warn('rain', e));

  function compute() {
    const { rows, surveys, F, cfg, yearOf } = ctx;
    // הציר מתחיל תמיד בספטמבר, כדי לראות גם את גשמי הסתיו שלפני הסקרים
    const startMonth = 9;
    const dayIn = (d, y) => Math.round((Date.parse(d) - Date.UTC(cfg.season ? y : y - 1, startMonth - 1, 1)) / DAY);
    const seasons = [...new Set(surveys.map(yearOf))].filter((y) => y >= ctx.from && y <= ctx.to).sort((a, b) => a - b)
      .map((y) => {
        const days = surveys.filter((d) => yearOf(d) === y).map((d) => dayIn(d, y)).sort((a, b) => a - b);
        const rainYear = cfg.season ? y + 1 : y;
        const months = RAIN_MONTHS.map((m) => rain.month(`${m >= 9 ? rainYear - 1 : rainYear}-${String(m).padStart(2, '0')}`));
        const v = months.map((x) => x?.mm ?? null);
        return { y, days, months, metric: METRICS[state.metric].f(v), estimated: months.some((x) => x?.estimated), total: METRICS.total.f(v) };
      });
    const dim = state.dim;
    const items = new Map();
    rows.forEach((r) => {
      if (r.y < ctx.from || r.y > ctx.to) return;
      const k = r.v[dim], it = items.get(k) || items.set(k, { k, n: 0, by: new Map() }).get(k);
      it.n++;
      const list = it.by.get(r.y) || it.by.set(r.y, []).get(r.y);
      list.push({ day: dayIn(r.d, r.y), w: r.w || 1 });
    });
    items.forEach((it) => {
      it.median = median([...it.by.values()].map((l) => whenDay(l, state.when)));
      it.cells = seasons.map((s) => {
        const list = it.by.get(s.y);
        if (list) {
          const at = whenDay(list, state.when);
          // אם נרשם כבר בסקר הראשון (או עדיין בסקר האחרון), המועד האמיתי יכול להיות מחוץ לסקר
          const edge = state.when === 'first' ? at === s.days[0] : state.when === 'last' && at === s.days.at(-1);
          return { seen: true, at, delta: Math.round(at - it.median), edge };
        }
        // "לא הופיע" נאמר רק אם היו סקרים סביב המועד הרגיל, ואחריו
        const covered = s.days.some((d) => Math.abs(d - it.median) <= 21) && s.days.at(-1) >= it.median + 21;
        return { seen: false, absent: covered };
      });
      it.points = seasons.map((s, i) => (it.cells[i].seen && s.metric != null ? { x: s.metric, y: it.cells[i].at, s } : null)).filter(Boolean);
      it.r = pearson(it.points);
    });
    return { seasons, items, startMonth };
  }

  const monthName = (m) => new Date(2001, m - 1, 15).toLocaleDateString(lang === 'he' ? 'he-IL' : lang === 'ar' ? 'ar' : 'en-GB', { month: 'short' });
  const dateOfDay = (day, startMonth) => new Date(Date.UTC(2001, startMonth - 1, 1) + day * DAY).toLocaleDateString(lang === 'he' ? 'he-IL' : lang === 'ar' ? 'ar' : 'en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });

  // ציר זמן: שורה לכל עונה. ריבועים כחולים: גשם בחודש. קווים אפורים: ימי סקר. עיגולים: נרשם
  function timeline(it, seasons, startMonth) {
    const nMonths = Math.max(9, Math.ceil((Math.max(...seasons.flatMap((s) => s.days)) + 1) / 30.4));
    const W = 760, L = 108, R = 8, row = 34, T = 22, span = nMonths * 30.4;
    const list = seasons.map((s, i) => ({ s, i }));
    if (state.order === 'rain') list.sort((a, b) => (a.s.metric ?? 1e9) - (b.s.metric ?? 1e9));
    const H = T + list.length * row + 4, x = (day) => L + (Math.max(0, Math.min(span, day)) / span) * (W - L - R);
    const months = Array.from({ length: nMonths }, (_, k) => ((startMonth - 1 + k) % 12) + 1);
    const axis = months.map((m, k) => `<text x="${x(k * 30.4 + 15)}" y="12" text-anchor="middle" class="ch-axis">${monthName(m)}</text><line x1="${x(k * 30.4)}" x2="${x(k * 30.4)}" y1="${T - 4}" y2="${H}" class="ch-grid"/>`).join('');
    const body = list.map(({ s, i }, n) => {
      const y = T + n * row, cell = it.cells[i], obs = it.by.get(s.y) || [];
      // גשם לפי חודשי לוח, במיקום שלהם על הציר
      const wet = RAIN_MONTHS.map((m, k) => {
        const at = months.indexOf(m), v = s.months[k];
        return at < 0 || !v ? '' : `<rect x="${x(at * 30.4) + 1}" y="${y + 2}" width="${x(30.4) - L - 2}" height="${row - 6}" fill="#2a86c4" fill-opacity="${Math.min(0.75, v.mm / 260).toFixed(2)}"><title>${monthName(m)}: ${Math.round(v.mm)} ${t('מ"מ')}${v.estimated ? ` (${t('אומדן')})` : ''}</title></rect>`;
      }).join('');
      const byDay = new Map();
      obs.forEach((o) => byDay.set(o.day, Math.max(byDay.get(o.day) || 0, o.w)));
      const dots = [...byDay].map(([d, w]) => `<circle cx="${x(d)}" cy="${y + row / 2}" r="${3 + w}" fill="#2b8a3e" stroke="#fff" stroke-width="1"><title>${dateOfDay(d, startMonth)}</title></circle>`).join('')
        + (cell.seen ? `<circle cx="${x(cell.at)}" cy="${y + row / 2}" r="5" fill="#d9480f" stroke="#fff" stroke-width="1.5"><title>${t(WHEN[state.when])}: ${dateOfDay(cell.at, startMonth)}</title></circle>` : '');
      const note = cell.seen ? '' : `<text x="${x(it.median)}" y="${y + row / 2 + 4}" text-anchor="middle" font-size="11" font-weight="700" fill="${cell.absent ? '#c92a2a' : '#868e96'}">${t(cell.absent ? 'לא נצפה' : 'אין מספיק סקרים')}</text>`;
      return `${wet}${s.days.map((d) => `<line x1="${x(d)}" x2="${x(d)}" y1="${y + row - 9}" y2="${y + row - 4}" stroke="#495057"/>`).join('')}${dots}${note}
        <text x="${L - 6}" y="${y + row / 2}" text-anchor="end" font-size="11.5" font-weight="700" fill="#0a3a4c">${ctx.yearName(s.y)}</text><text x="${L - 6}" y="${y + row / 2 + 12}" text-anchor="end" font-size="10" fill="#52666e">${s.metric == null ? '–' : `${Math.round(s.metric)} ${t(METRICS[state.metric].unit)}`}${s.estimated ? '*' : ''}</text>`;
    }).join('');
    const med = `<line x1="${x(it.median)}" x2="${x(it.median)}" y1="${T - 4}" y2="${H}" stroke="#d9480f" stroke-dasharray="4 3" stroke-width="1.5"/>`;
    return `<div class="ch-scroll"><svg class="re-time" viewBox="0 0 ${W} ${H}" direction="ltr" role="img">${axis}${body}${med}</svg></div>`;
  }

  function scatter(it, startMonth) {
    if (it.points.length < 3) return `<p class="db-empty">${t('אין מספיק עונות לתרשים')}</p>`;
    const W = 460, H = 280, L = 78, R = 14, T = 10, B = 26;
    const xs = it.points.map((p) => p.x), ys = it.points.map((p) => p.y);
    const x0 = Math.min(...xs) * 0.9, x1 = Math.max(...xs) * 1.08 || 1, y0 = Math.max(0, Math.min(...ys) - 10), y1 = Math.max(...ys) + 10;
    const x = (v) => L + ((v - x0) / (x1 - x0 || 1)) * (W - L - R), y = (v) => T + (1 - (v - y0) / (y1 - y0 || 1)) * (H - T - B);
    const grid = [0, 0.25, 0.5, 0.75, 1].map((k) => `<line x1="${L}" x2="${W - R}" y1="${y(y0 + (y1 - y0) * k)}" y2="${y(y0 + (y1 - y0) * k)}" class="ch-grid"/><text x="${L - 6}" y="${y(y0 + (y1 - y0) * k) + 4}" text-anchor="end" class="ch-axis">${dateOfDay(Math.round(y0 + (y1 - y0) * k), startMonth)}</text><text x="${x(x0 + (x1 - x0) * k)}" y="${H - 8}" text-anchor="middle" class="ch-axis">${Math.round(x0 + (x1 - x0) * k)}</text>`).join('');
    let trend = '';
    if (it.r != null) {
      const mx = mean(xs), my = mean(ys), b = it.points.reduce((s, p) => s + (p.x - mx) * (p.y - my), 0) / it.points.reduce((s, p) => s + (p.x - mx) ** 2, 0);
      trend = `<line x1="${x(Math.min(...xs))}" y1="${y(my + b * (Math.min(...xs) - mx))}" x2="${x(Math.max(...xs))}" y2="${y(my + b * (Math.max(...xs) - mx))}" stroke="#d9480f" stroke-width="1.5" stroke-dasharray="6 4"/>`;
    }
    return `<svg class="re-scatter" viewBox="0 0 ${W} ${H}" direction="ltr" role="img">${grid}${trend}${it.points.map((p) => `<circle cx="${x(p.x)}" cy="${y(p.y)}" r="5" fill="${p.s.estimated ? '#fff' : '#0e6b87'}" stroke="#0e6b87" stroke-width="2"><title>${ctx.yearName(p.s.y)}: ${Math.round(p.x)} · ${dateOfDay(p.y, startMonth)}</title></circle><text x="${x(p.x) + 7}" y="${y(p.y) - 5}" font-size="10" fill="#52666e">${String(ctx.yearName(p.s.y)).slice(2)}</text>`).join('')}</svg>`;
  }

  function draw() {
    if (!ctx || !rain) return;
    const { F, D, cfg, label } = ctx;
    if (!state.when) state.when = cfg.season ? 'first' : 'mid';
    const dims = F.map((f, i) => [i, f]).filter(([i]) => D.dicts[i].length > 1);
    if (state.dim === null) state.dim = F.indexOf(cfg.season ? 'מין' : F[0]);
    const { seasons, items, startMonth } = compute();
    // רק ערכים שנרשמו בלפחות 4 עונות: אחרת אין למה להשוות
    const usable = [...items.values()].filter((it) => it.by.size >= Math.min(4, seasons.length)).sort((a, b) => b.by.size - a.by.size || b.n - a.n);
    if (!usable.length || !seasons.length) { el.innerHTML = `<section class="db-card"><p class="db-empty">${t('אין מספיק עונות להשוואה בסינון הזה. הרחיבו את טווח השנים.')}</p></section>`; return; }
    const it = usable.find((u) => u.k === state.item) || usable[0];
    state.item = it.k;
    const option = (v, l, cur, skip) => `<option value="${v}"${String(v) === String(cur) ? ' selected' : ''}${skip ? ' data-i18n-skip' : ''}>${esc(l)}</option>`;
    const absentIn = it.cells.map((c, i) => (c.absent ? ctx.yearName(seasons[i].y) : null)).filter(Boolean);
    const strength = it.r == null ? t('אין מספיק עונות להעריך קשר.') : Math.abs(it.r) < 0.35 ? t('לא נראה קשר ברור.') : it.r < 0 ? t('בעונות עם ערך גבוה יותר של מדד הגשם, המועד נוטה להיות מוקדם יותר.') : t('בעונות עם ערך גבוה יותר של מדד הגשם, המועד נוטה להיות מאוחר יותר.');

    // מפת מוקדם/מאוחר: שורה לכל ערך, עמודה לכל עונה, ממוינות לפי מדד הגשם
    const cols = seasons.map((s, i) => ({ s, i })).sort((a, b) => (a.s.metric ?? 1e9) - (b.s.metric ?? 1e9));
    const rows = usable.filter((u) => u.r != null).sort((a, b) => Math.abs(b.r) - Math.abs(a.r)).concat(usable.filter((u) => u.r == null)).slice(0, 40);
    const tint = (d) => { const a = Math.min(1, Math.abs(d) / 45); return d < -7 ? `rgba(28,126,214,${0.25 + 0.7 * a})` : d > 7 ? `rgba(230,119,0,${0.25 + 0.7 * a})` : '#e9ecef'; };
    const maxRain = Math.max(1, ...cols.map((c) => c.s.metric || 0));
    const matrix = `<div class="ch-scroll re-matrix"><table><thead><tr><th></th>${cols.map(({ s }) => `<th><span class="re-bar"><b style="height:${(100 * (s.metric || 0)) / maxRain}%"></b></span><small>${s.metric == null ? '–' : Math.round(s.metric)}</small><em>${String(ctx.yearName(s.y)).slice(2)}</em></th>`).join('')}<th>r</th></tr></thead><tbody>${rows.map((u) => `<tr><th><button type="button" data-item="${u.k}" data-i18n-skip>${esc(label(state.dim, u.k))}</button></th>${cols.map(({ s, i }) => {
      const c = u.cells[i];
      if (c.seen) return `<td style="background:${tint(c.delta)}" title="${ctx.yearName(s.y)}: ${dateOfDay(c.at, startMonth)} (${c.delta > 0 ? '+' : ''}${c.delta} ${t('ימים')})">${c.edge ? '‹' : ''}</td>`;
      return c.absent ? `<td class="is-absent" title="${ctx.yearName(s.y)}: ${t('לא נצפה')}">✕</td>` : '<td class="is-na"></td>';
    }).join('')}<td><bdi dir="ltr">${u.r == null ? '' : u.r.toFixed(2)}</bdi></td></tr>`).join('')}</tbody></table></div>`;

    // כמה הקדימו, איחרו ולא נצפו בכל עונה
    const tally = cols.map(({ s, i }) => ({ s, early: usable.filter((u) => u.cells[i].seen && u.cells[i].delta < -7).length, late: usable.filter((u) => u.cells[i].seen && u.cells[i].delta > 7).length, absent: usable.filter((u) => u.cells[i].absent).length }));
    const maxT = Math.max(1, ...tally.flatMap((x) => [x.early, x.late, x.absent]));
    const counts = `<div class="re-counts">${tally.map((x) => `<div><span>${[['early', '#1c7ed6', 'הקדימו'], ['late', '#e67700', 'איחרו'], ['absent', '#c92a2a', 'לא נצפו']].map(([k, c, l]) => `<b style="height:${(100 * x[k]) / maxT}%;background:${c}" title="${ctx.yearName(x.s.y)} · ${t(l)}: ${x[k]}"></b>`).join('')}</span><small>${String(ctx.yearName(x.s.y)).slice(2)}</small><em>${x.s.metric == null ? '–' : Math.round(x.s.metric)}</em></div>`).join('')}</div>
      <ul class="ch-legend"><li><i style="background:#1c7ed6"></i><span>${t('הקדימו')}</span></li><li><i style="background:#e67700"></i><span>${t('איחרו')}</span></li><li><i style="background:#c92a2a"></i><span>${t('לא נצפו')}</span></li></ul>`;

    el.innerHTML = `<section class="db-card"><header><h2>${t('גשם ומועדים: מוקדם, מאוחר או לא הופיע')}</h2></header>
        <div class="hx-bar">
          <label>${t('איזה מועד')}<select data-re="when">${Object.entries(WHEN).map(([k, l]) => option(k, t(l), state.when)).join('')}</select></label>
          <label>${t('לבחון לפי')}<select data-re="dim">${dims.map(([i, f]) => option(i, t(f), state.dim)).join('')}</select></label>
          <label>${t('מה לבחון')}<select data-re="item">${usable.map((u) => option(u.k, label(state.dim, u.k), it.k, true)).join('')}</select></label>
          <label>${t('מדד הגשם')}<select data-re="metric">${Object.entries(METRICS).map(([k, m]) => option(k, t(m.label), state.metric)).join('')}</select></label>
          <label>${t('סדר העונות')}<select data-re="order">${option('year', t('לפי שנה'), state.order)}${option('rain', t('לפי מדד הגשם, מהנמוך לגבוה'), state.order)}</select></label>
        </div>
        <p class="db-note">${t('שורה לכל עונה. רקע כחול: גשם בחודש (כהה יותר, יותר גשם). עיגול כתום: המועד שנבחר. עיגול ירוק: תצפיות. קו אפור קטן: יום סקר. קו כתום מקווקו: המועד הרגיל (חציון).')}</p>
        ${timeline(it, seasons, startMonth)}
        <p class="db-note">${t('כוכבית: חלק מנתוני הגשם בעונה הם אומדן ממודל ולא מדידה בתחנה.')}</p></section>
      <div class="db-grid"><section class="db-card"><header><h2>${t(WHEN[state.when])}: ${t('המועד מול הגשם')}</h2></header>${scatter(it, startMonth)}
          <p class="db-note">${strength}${it.r == null ? '' : ` <bdi dir="ltr">r = ${it.r.toFixed(2)}, n = ${it.points.length}</bdi>`}</p>
          <p class="db-note">${t('עונות בלי תצפית')}: ${absentIn.length ? absentIn.join(', ') : t('אין')}</p></section>
        <section class="db-card"><header><h2>${t('בכל עונה: כמה הקדימו, איחרו או לא נצפו')}</h2></header><p class="db-note">${t('העונות ממוינות לפי מדד הגשם, מהנמוך לגבוה. המספר מתחת לשנה הוא ערך המדד.')}</p>${counts}</section></div>
      <section class="db-card"><header><h2>${t('מפת מוקדם ומאוחר')}</h2></header><p class="db-note">${t('כחול: הקדים ביותר משבוע לעומת המועד הרגיל שלו. כתום: איחר. אפור: בזמן. ✕: לא נצפה. ריק: אין מספיק סקרים. ‹: נרשם בקצה הסקר, והמועד האמיתי יכול להיות מחוץ לו. העמודות ממוינות לפי מדד הגשם, והשורות לפי עוצמת הקשר (r). לחיצה על שם מציגה אותו למעלה.')}</p>${matrix}
        <p class="db-note">${t('זה כלי לחיפוש רמזים ולא הוכחה. יש מעט עונות, ובודקים הרבה מינים, ולכן חלק מהקשרים יופיעו במקרה. הסקר נעשה בערך פעם בשבועיים, ולכן הפרשים קטנים משבועיים אינם ודאיים.')}</p></section>`;
  }

  el.addEventListener('change', (e) => {
    const k = e.target.dataset.re; if (!k) return;
    state[k] = k === 'dim' || k === 'item' ? Number(e.target.value) : e.target.value;
    if (k === 'dim') state.item = null;
    draw();
  });
  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-item]'); if (!b) return;
    state.item = Number(b.dataset.item);
    draw();
    el.scrollIntoView({ behavior: 'smooth' });
  });
  return (next) => { ctx = next; draw(); };
}
