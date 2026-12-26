// לשונית "מזג אוויר" בניתוחי הנתונים של הניטור: גשם בחורף לפני כל שנה, ומזג האוויר ביום הסקר ולפניו.
// גשם עונתי: data/weather.json (התחנה ברמת הנדיב). נתוני ימים: Open-Meteo (מודל ERA5), נטענים בדפדפן.
import { t } from './i18n.js';
import { esc, getJSON } from './own-common.js';
import { rainBySeason } from './rain.js';

let daily = null, seasonal = null;
const addDays = (iso, n) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
function loadDaily(from, to) {
  daily ||= getJSON(`https://archive-api.open-meteo.com/v1/archive?latitude=32.553&longitude=34.946&start_date=${addDays(from, -30)}&end_date=${to}&daily=temperature_2m_max,precipitation_sum&timezone=Asia%2FJerusalem&models=era5`)
    .then((j) => new Map(j.daily.time.map((d, i) => [d, { tmax: j.daily.temperature_2m_max[i], rain: j.daily.precipitation_sum[i] }])))
    .catch((e) => { daily = null; throw e; });
  return daily;
}

// פיזור פשוט: כל נקודה היא יום סקר
function scatter(points, xLabel, yLabel, num) {
  if (points.length < 3) return `<p class="db-empty">${t('אין מספיק ימי סקר לתרשים')}</p>`;
  const W = 420, H = 260, L = 40, R = 12, T = 10, B = 26;
  const xs = points.map((p) => p.x), min = Math.min(0, ...xs), max = Math.max(...xs) * 1.05 || 1, top = Math.max(...points.map((p) => p.y)) * 1.08 || 1;
  const x = (v) => L + ((v - min) / (max - min)) * (W - L - R), y = (v) => T + (1 - v / top) * (H - T - B);
  const grid = [0, 0.25, 0.5, 0.75, 1].map((k) => `<line x1="${L}" x2="${W - R}" y1="${y(top * k)}" y2="${y(top * k)}" class="ch-grid"/><text x="${L - 6}" y="${y(top * k) + 4}" text-anchor="end" class="ch-axis">${num(top * k)}</text><text x="${x(min + (max - min) * k)}" y="${H - 8}" text-anchor="middle" class="ch-axis">${num(min + (max - min) * k)}</text>`).join('');
  return `<figure class="wx-fig"><figcaption>${yLabel} ${t('מול')} ${xLabel}</figcaption><svg viewBox="0 0 ${W} ${H}" direction="ltr" role="img">${grid}${points.map((p) => `<circle cx="${x(p.x)}" cy="${y(p.y)}" r="4" fill="#0e6b87" fill-opacity=".55"><title>${esc(p.tip)}</title></circle>`).join('')}</svg></figure>`;
}

const bars = (items, digits, color, num) => {
  const max = Math.max(1e-9, ...items.map((i) => i.v || 0));
  return `<div class="hx-rain wx-bars" dir="ltr">${items.map((i) => `<div title="${esc(i.label)}: ${i.v == null ? '–' : num(i.v, digits)}"><em>${i.v == null ? '' : num(i.v, digits)}</em><span><b class="${i.est ? 'is-est' : ''}" style="height:${i.v == null ? 0 : (100 * i.v) / max}%${color && !i.est ? `;background:${color}` : ''}"></b></span><small>${esc(i.short)}</small></div>`).join('')}</div>`;
};

// years: [{ year, label, value }] · days: [{ date, value }] · rainYear: איזו שנת גשם שייכת לשנת הסקר
export async function surveyWeather(el, { years, days, rainYear, measure, digits, num, dayName }) {
  const run = (el.dataset.run = String(Number(el.dataset.run || 0) + 1));
  el.innerHTML = `<section class="db-card wx"><header><h2>${t('השנים מול הגשם')}</h2></header><p class="db-note">${esc(measure)}</p>
      ${bars(years.map((y) => ({ v: y.value, label: y.label, short: String(y.label).slice(2) })), digits, '#0e6b87', num)}
      <h3>${t('גשם בחורף (מ"מ)')}</h3><div data-rain></div>
      <p class="db-note">${t('עמודה מלאה: התחנה ברמת הנדיב. עמודה מפוספסת: אומדן ממודל, כשאין נתוני תחנה.')}</p></section>
    <section class="db-card wx"><header><h2>${t('ביום הסקר ולפניו')}</h2></header><p class="db-note">${t('כל נקודה היא יום סקר, לפי הסינון שנבחר. הטמפרטורה והגשם היומיים הם ממודל (ERA5) ולא ממדידה בשטח.')}</p><div class="wx-grid" data-days><p class="db-empty">${t('טוען נתוני מזג אוויר…')}</p></div>
      <p class="db-note">${t('קשר שנראה בתרשים אינו מוכיח סיבה. עונת השנה משפיעה גם על מזג האוויר וגם על מה שנצפה.')}</p></section>`;
  try {
    seasonal ||= getJSON('data/weather.json').then(rainBySeason);
    const rain = await seasonal;
    if (el.dataset.run !== run) return;
    el.querySelector('[data-rain]').innerHTML = bars(years.map((y) => { const r = rain(rainYear(y.year)); return { v: r?.mm, est: r?.estimated, label: y.label, short: String(y.label).slice(2) }; }), 0, '#2a86c4', num);
  } catch (e) { seasonal = null; console.warn('rain', e); }
  const box = el.querySelector('[data-days]');
  if (!days.length) { box.innerHTML = `<p class="db-empty">${t('אין נתונים בסינון הזה')}</p>`; return; }
  try {
    const all = days.map((d) => d.date).sort();
    const W = await loadDaily(all[0], all.at(-1));
    if (el.dataset.run !== run) return;
    const point = (d, x) => (x == null ? null : { x, y: d.value, tip: `${dayName(d.date)}: ${num(d.value, digits)} · ${num(x, 1)}` });
    const temp = days.map((d) => point(d, W.get(d.date)?.tmax)).filter(Boolean);
    const before = days.map((d) => { let sum = 0; for (let k = 1; k <= 30; k++) { const v = W.get(addDays(d.date, -k))?.rain; if (v == null) return null; sum += v; } return point(d, Math.round(sum)); }).filter(Boolean);
    box.innerHTML = scatter(temp, t('טמפרטורה מרבית ביום הסקר (°C)'), esc(measure), num) + scatter(before, t('גשם ב-30 הימים שלפני (מ"מ)'), esc(measure), num);
  } catch (e) {
    console.warn('weather', e);
    if (el.dataset.run === run) box.innerHTML = `<p class="db-empty">${t('נתוני מזג האוויר היומיים לא נטענו כרגע. נסו שוב מאוחר יותר.')}</p>`;
  }
}
