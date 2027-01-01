// מגמות לאורך זמן למדד לוויני: לפי ימים, שבועות, חודשים, שנים או טווח מותאם, לאזור הנבחר.
// לכל תקופה נבחר תצלום בהיר (בשנים – אחד מכל עונה), ונקרא רק החלון של האזור ברזולוציה מוקטנת.
import { t, lang } from './i18n.js';

const DAY = 86400000;
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const FIRST = '2017-01-01';
const avg = (a) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : NaN);

export const PRESETS = [
  ['days', 'ימים (60 יום)', 'day', 60], ['weeks', 'שבועות (חצי שנה)', 'week', 182],
  ['months', 'חודשים (שנתיים)', 'month', 730], ['years', 'שנים (מ-2018)', 'year', null], ['custom', 'טווח מותאם', null, null],
];
export function trendRange(preset, from, to, step) {
  const today = iso(new Date());
  if (preset === 'custom') return { from: from < FIRST ? FIRST : from, to: to > today ? today : to, step };
  const [, , s, days] = PRESETS.find((p) => p[0] === preset);
  return { from: days ? iso(new Date(Date.now() - days * DAY)) : '2018-01-01', to: today, step: s };
}

const groupOf = (date, step) => {
  if (step === 'day') return date;
  if (step === 'month') return date.slice(0, 7);
  if (step === 'year') return date.slice(0, 4);
  const d = new Date(`${date}T12:00:00`); d.setDate(d.getDate() - d.getDay()); // שבוע שמתחיל ביום ראשון
  return iso(d);
};

// החודשים שצריך לסרוק. בתצוגת שנים מספיק חודש אחד מכל עונה
function monthsIn({ from, to, step }) {
  const out = [];
  for (let d = new Date(`${from.slice(0, 7)}-01T12:00:00`); iso(d).slice(0, 7) <= to.slice(0, 7); d.setMonth(d.getMonth() + 1))
    if (step !== 'year' || [0, 3, 6, 9].includes(d.getMonth())) out.push([d.getFullYear(), d.getMonth() + 1]);
  return out;
}

async function inBatches(list, size, job, progress) {
  const out = [];
  for (let i = 0; i < list.length; i += size) {
    out.push(...(await Promise.all(list.slice(i, i + size).map(job))));
    if (progress(Math.min(i + size, list.length), list.length) === false) return null;
  }
  return out;
}

// read(scene) מחזיר { mean, min, max, clouds, matched } לאזור, או null. onProgress(text) מחזיר false לביטול
export async function collectSeries(range, scenesOf, read, onProgress) {
  const lists = await inBatches(monthsIn(range), 3, ([y, m]) => scenesOf(y, m).catch(() => []), (i, n) => onProgress(`${t('מחפש תצלומים…')} ${i}/${n}`));
  if (!lists) return null;
  const groups = new Map();
  lists.flat().filter((s) => s.date >= range.from && s.date <= range.to && s.cloud < 60).forEach((s) => {
    // בשנים: תקופה = רבעון (אחר כך ממוצע שנתי)
    const key = range.step === 'year' ? s.date.slice(0, 7) : groupOf(s.date, range.step);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(s);
  });
  let keys = [...groups.keys()].sort();
  let thinned = false;
  if (keys.length > 80) { const every = Math.ceil(keys.length / 80); keys = keys.filter((_, i) => i % every === 0); thinned = true; }
  const found = await inBatches(keys, 3, async (k) => {
    for (const scene of groups.get(k).sort((a, b) => a.cloud - b.cloud).slice(0, 3)) {
      const st = await read(scene).catch(() => null);
      if (st) return { date: scene.date, ...st };
    }
    return null;
  }, (i, n) => onProgress(`${t('קורא תצלומים…')} ${i}/${n}`));
  if (!found) return null;
  let points = found.filter(Boolean).sort((a, b) => a.date.localeCompare(b.date));
  if (range.step === 'year') {
    const years = new Map();
    points.forEach((p) => { const y = p.date.slice(0, 4); if (!years.has(y)) years.set(y, []); years.get(y).push(p); });
    points = [...years].map(([y, list]) => ({ date: `${y}-07-01`, year: y, n: list.length, mean: avg(list.map((p) => p.mean)), min: Math.min(...list.map((p) => p.min)), max: Math.max(...list.map((p) => p.max)), matched: avg(list.map((p) => p.matched)) }));
  }
  return { points, thinned };
}

// שיפוע קו המגמה (שינוי לשנה)
export function slopePerYear(points, key) {
  if (points.length < 3) return null;
  const xs = points.map((p) => Date.parse(p.date) / (365.25 * DAY)), ys = points.map((p) => p[key]);
  const mx = avg(xs), my = avg(ys);
  const den = xs.reduce((s, x) => s + (x - mx) ** 2, 0);
  if (!den || xs[xs.length - 1] - xs[0] < 1) return null;
  const k = xs.reduce((s, x, i) => s + (x - mx) * (ys[i] - my), 0) / den;
  return { k, at: (date) => my + k * (Date.parse(date) / (365.25 * DAY) - mx) };
}

export function labelOf(p, step) {
  if (step === 'year') return p.year;
  const d = new Date(`${p.date}T12:00:00`), mm = String(d.getMonth() + 1).padStart(2, '0');
  if (step === 'month') return `${mm}/${p.date.slice(2, 4)}`;
  return d.toLocaleDateString(lang === 'en' ? 'en-GB' : 'he-IL', { day: 'numeric', month: 'numeric' });
}

// משקעים לאותן תקופות (לא חובה: אם שרת מזג האוויר לא זמין, הגרף מוצג בלעדיהם)
export async function rainFor(points, range, [lon, lat]) {
  const to = range.to >= iso(new Date()) ? iso(new Date(Date.now() - DAY)) : range.to;
  const r = await fetch(`https://archive-api.open-meteo.com/v1/archive?${new URLSearchParams({ latitude: lat, longitude: lon, start_date: range.from, end_date: to, daily: 'precipitation_sum', timezone: 'Asia/Jerusalem' })}`);
  if (!r.ok) throw new Error(r.status);
  const { daily } = await r.json();
  const sums = new Map();
  daily.time.forEach((d, i) => { const k = groupOf(d, range.step); sums.set(k, (sums.get(k) || 0) + (daily.precipitation_sum[i] || 0)); });
  return points.map((p) => sums.get(groupOf(p.date, range.step)) ?? null);
}

// גרף: קו ונקודות (לחיצות), קו מגמה מקווקו, ועמודות משקעים בציר ימני
export function trendChart({ points, key, step, color, digits, rain, line }) {
  const W = 360, H = 170, L = 34, R = rain ? 30 : 10, T = 10, B = 20;
  const vals = points.map((p) => p[key]);
  const unit = digits ? 0.1 : 10;
  const lo = Math.floor(Math.min(...vals) / unit) * unit, hi = Math.max(lo + unit, Math.ceil(Math.max(...vals) / unit) * unit);
  const t0 = Date.parse(points[0].date), t1 = Date.parse(points[points.length - 1].date);
  const x = (date) => L + 6 + ((Date.parse(date) - t0) / (t1 - t0 || 1)) * (W - L - R - 12);
  const y = (v) => T + ((hi - v) / (hi - lo)) * (H - T - B);
  const rainMax = rain ? Math.max(1, ...rain.filter((v) => v != null)) : 0;
  const bw = Math.min(14, ((W - L - R) / points.length) * 0.7);
  const every = Math.ceil(points.length / 6);
  return `<svg viewBox="0 0 ${W} ${H}" dir="ltr" role="img">
    ${[lo, (lo + hi) / 2, hi].map((v) => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#e3ecef"/><text x="${L - 4}" y="${y(v) + 3}" text-anchor="end">${v.toFixed(digits)}</text>`).join('')}
    ${rain ? `${points.map((p, i) => (rain[i] == null ? '' : `<rect x="${x(p.date) - bw / 2}" y="${H - B - (rain[i] / rainMax) * (H - T - B) * 0.55}" width="${bw}" height="${(rain[i] / rainMax) * (H - T - B) * 0.55}" fill="#2f7fc1" opacity=".3"><title>${Math.round(rain[i])} ${t('מ״מ')}</title></rect>`)).join('')}<text x="${W - R + 3}" y="${H - B - (H - T - B) * 0.55 + 3}">${Math.round(rainMax)}</text><text x="${W - R + 3}" y="${H - B}">mm</text>` : ''}
    ${line ? `<line x1="${x(points[0].date)}" y1="${y(line.at(points[0].date))}" x2="${x(points[points.length - 1].date)}" y2="${y(line.at(points[points.length - 1].date))}" stroke="#ea580c" stroke-width="1.5" stroke-dasharray="5 4"/>` : ''}
    <polyline fill="none" stroke="#0f5a6e" stroke-width="1.8" points="${points.map((p) => `${x(p.date).toFixed(1)},${y(p[key]).toFixed(1)}`).join(' ')}"/>
    ${points.map((p, i) => `<circle data-i="${i}" cx="${x(p.date)}" cy="${y(p[key])}" r="${points.length > 45 ? 2.8 : 4}" fill="rgb(${color(p[key]).map(Math.round).join(',')})" stroke="#0f5a6e" style="cursor:pointer"><title>${labelOf(p, step)}: ${p[key].toFixed(digits)}</title></circle>`).join('')}
    ${points.map((p, i) => (i % every === 0 ? `<text x="${x(p.date)}" y="${H - 5}" text-anchor="middle">${labelOf(p, step)}</text>` : '')).join('')}</svg>`;
}
