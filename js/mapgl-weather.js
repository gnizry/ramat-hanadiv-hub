// מזג אוויר ומשקעים (Open-Meteo, חינם וללא מפתח): מצב נוכחי, תחזית ל-7 ימים והיסטוריה.
// הנתונים ממודל מטאורולוגי לנקודה (לא מתחנה מדידה ברמת הנדיב).
import { t, lang } from './i18n.js';

const NOW = 'https://api.open-meteo.com/v1/forecast';
const HISTORY = 'https://archive-api.open-meteo.com/v1/archive';
const PARK = [34.945, 32.555];
const locale = () => (lang === 'en' ? 'en-GB' : lang === 'ar' ? 'ar' : 'he-IL');
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const WEATHER = [[0, '☀️', 'בהיר'], [2, '🌤️', 'מעונן חלקית'], [3, '☁️', 'מעונן'], [48, '🌫️', 'ערפל'], [57, '🌦️', 'טפטוף'], [67, '🌧️', 'גשם'], [77, '❄️', 'שלג'], [82, '🌧️', 'ממטרים'], [86, '❄️', 'שלג'], [99, '⛈️', 'סופת רעמים']];
const sky = (code) => WEATHER.find(([max]) => code <= max) || WEATHER[0];
const WIND = ['צפון', 'צפון-מזרח', 'מזרח', 'דרום-מזרח', 'דרום', 'דרום-מערב', 'מערב', 'צפון-מערב'];

const cache = new Map();
async function get(base, params) {
  const url = `${base}?${new URLSearchParams({ timezone: 'Asia/Jerusalem', ...params })}`;
  if (!cache.has(url)) cache.set(url, fetch(url).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }).catch((e) => { cache.delete(url); throw e; }));
  return cache.get(url);
}
const sum = (a) => a.reduce((s, v) => s + (v || 0), 0);
const avg = (a) => { const v = a.filter((x) => x != null); return v.length ? sum(v) / v.length : NaN; };

// גרף עמודות (משקעים) ו/או קווים (טמפרטורה)
function chart({ labels, bars, lines = [], unit, highlight }) {
  const W = 360, H = 160, L = 30, R = 6, T = 10, B = 20, n = labels.length;
  const all = [...(bars || []), ...lines.flatMap((l) => l.values)].filter((v) => v != null);
  const hi = Math.max(1, Math.ceil(Math.max(...all) / 5) * 5), lo = bars ? 0 : Math.floor(Math.min(...all) / 5) * 5;
  const x = (i) => L + ((i + 0.5) / n) * (W - L - R), y = (v) => T + ((hi - v) / (hi - lo || 1)) * (H - T - B);
  const every = Math.ceil(n / 8);
  return `<svg viewBox="0 0 ${W} ${H}" dir="ltr" style="width:100%">
    ${[lo, (lo + hi) / 2, hi].map((v) => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#e3ecef"/><text x="${L - 4}" y="${y(v) + 3}" text-anchor="end">${Math.round(v)}</text>`).join('')}
    ${(bars || []).map((v, i) => `<rect x="${x(i) - ((W - L - R) / n) * 0.35}" y="${y(v || 0)}" width="${((W - L - R) / n) * 0.7}" height="${Math.max(0, y(0) - y(v || 0))}" fill="${i === highlight ? '#ea580c' : '#2f7fc1'}"><title>${labels[i]}: ${Math.round(v)} ${unit}</title></rect>`).join('')}
    ${lines.map((l) => `<polyline fill="none" stroke="${l.color}" stroke-width="2" points="${l.values.map((v, i) => `${x(i)},${y(v)}`).join(' ')}"/>`).join('')}
    ${labels.map((s, i) => (i % every === 0 ? `<text x="${x(i)}" y="${H - 6}" text-anchor="middle">${s}</text>` : '')).join('')}</svg>`;
}

// מדד Fosberg לסכנת שריפה לפי טמפרטורה (°C), לחות יחסית (%) ורוח (קמ"ש), 0 עד 100
export function fosberg(tempC, rh, windKmh) {
  const f = tempC * 9 / 5 + 32, mph = windKmh / 1.609;
  const m = rh < 10 ? 0.03229 + 0.281073 * rh - 0.000578 * rh * f : rh <= 50 ? 2.22749 + 0.160107 * rh - 0.01478 * f : 21.0606 + 0.005565 * rh * rh - 0.00035 * rh * f - 0.483199 * rh;
  const x = Math.max(0, Math.min(30, m)) / 30;
  return Math.min(100, ((1 - 2 * x + 1.5 * x * x - 0.5 * x ** 3) * Math.sqrt(1 + mph * mph)) / 0.3002);
}
const DANGER = [[12, 'נמוכה', '#2f9e44'], [24, 'בינונית', '#e8a100'], [38, 'גבוהה', '#e8590c'], [50, 'גבוהה מאוד', '#c92a2a'], [Infinity, 'קיצונית', '#7a1f6b']];
const danger = (v) => DANGER.find(([max]) => v < max);

export function initWeather(ctx) {
  const { map } = ctx;
  const area = document.querySelector('.map-area'), menu = document.querySelector('#tools-menu');
  menu.insertAdjacentHTML('beforeend', '<button data-wx="open">מזג אוויר ומשקעים</button>');
  const panel = document.createElement('div'); panel.className = 'acct-panel tools-panel an-panel wx-panel'; panel.hidden = true; area.appendChild(panel);
  const q = (s) => panel.querySelector(s);
  let at = PARK, marker = null, run = 0, view = 'now';

  function close() { run++; panel.hidden = true; marker?.remove(); marker = null; at = PARK; window.__drawing = false; }
  menu.insertAdjacentHTML('beforeend', '<button data-wx="fire">מדד סכנת שריפה</button>');
  const open = (first) => {
    menu.hidden = true;
    document.querySelector('.tools-panel:not([hidden]) .tbl-x')?.click();
    view = first;
    panel.innerHTML = `<div class="acct-head"><b>מזג אוויר ומשקעים</b><button type="button" class="tbl-x" aria-label="סגירה">×</button></div>
      <div class="rs-roi wx-tabs"><button type="button" data-v="now">עכשיו</button><button type="button" data-v="fire">שריפה</button><button type="button" data-v="month">30 יום</button><button type="button" data-v="year">שנה</button><button type="button" data-v="rain">עונות גשם</button></div>
      <div class="acct-msg">רמת הנדיב. אפשר ללחוץ על המפה לבחירת נקודה אחרת.</div>
      <div data-out></div>
      <div class="rs-src" dir="ltr">Weather data by Open-Meteo.com (CC BY 4.0)</div>`;
    panel.hidden = false; window.__drawing = true;
    q('.tbl-x').addEventListener('click', close);
    panel.querySelectorAll('[data-v]').forEach((b) => b.addEventListener('click', () => { view = b.dataset.v; panel.querySelectorAll('[data-v]').forEach((x) => x.classList.toggle('is-on', x === b)); render(); }));
    panel.querySelector(`[data-v="${view}"]`).classList.add('is-on');
    render();
  };
  menu.querySelector('[data-wx="open"]').addEventListener('click', () => open('now'));
  menu.querySelector('[data-wx="fire"]').addEventListener('click', () => open('fire'));
  map.on('click', (e) => {
    if (panel.hidden) return;
    at = [e.lngLat.lng, e.lngLat.lat];
    marker?.remove(); marker = new maplibregl.Marker({ color: '#2f7fc1', scale: 0.8 }).setLngLat(at).addTo(map);
    render();
  });

  async function render() {
    const id = ++run, out = q('[data-out]');
    out.innerHTML = `<div class="acct-msg">${t('טוען…')}</div>`;
    try {
      const html = await { now, fire, month, year, rain }[view]({ latitude: at[1].toFixed(3), longitude: at[0].toFixed(3) });
      if (id !== run) return;
      out.innerHTML = html;
      out.querySelector('[data-csv]')?.addEventListener('click', download);
    } catch (e) {
      console.warn(e);
      if (id === run) out.innerHTML = `<div class="acct-msg">${t('לא ניתן לטעון נתוני מזג אוויר כרגע.')}</div>`;
    }
  }

  let table = [];
  function download() {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + table.map((r) => r.join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
    a.download = `weather-${view}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  const csvButton = () => `<div class="acct-row"><button type="button" class="acct-more" data-csv>${t('הורדת הנתונים (CSV)')}</button></div>`;
  const stat = (label, value) => `<div class="rs-stat"><span>${t(label)}</span><b dir="ltr">${value}</b></div>`;

  async function fire(pos) {
    const d = await get(NOW, { ...pos, daily: 'temperature_2m_max,relative_humidity_2m_min,wind_speed_10m_max,precipitation_sum', past_days: 60, forecast_days: 7 });
    const D = d.daily, today = iso(new Date()), from = Math.max(0, D.time.indexOf(today));
    let dry = 60; // ימים מאז גשם של 5 מ"מ ומעלה
    const days = D.time.map((day, i) => {
      dry = (D.precipitation_sum[i] ?? 0) >= 5 ? 0 : Math.min(60, dry + 1);
      // אחרי גשם הצומח והקרקע לחים ולכן הסכנה מופחתת, וחוזרת למלואה אחרי כשבועיים יבשים
      const raw = fosberg(D.temperature_2m_max[i], D.relative_humidity_2m_min[i], D.wind_speed_10m_max[i]);
      return { day, i, dry, value: Math.round(raw * (0.4 + 0.6 * Math.min(1, dry / 14))) };
    }).slice(from);
    const first = days[0], [, level, color] = danger(first.value);
    const name = (s) => new Date(s).toLocaleDateString(locale(), { weekday: 'short', day: 'numeric', month: 'numeric' });
    table = [['date', 'index', 'temp_max_c', 'humidity_min_pct', 'wind_max_kmh', 'rain_mm', 'days_since_rain'], ...days.map((x) => [x.day, x.value, D.temperature_2m_max[x.i], D.relative_humidity_2m_min[x.i], D.wind_speed_10m_max[x.i], D.precipitation_sum[x.i], x.dry])];
    return `<div class="fire-now" style="background:${color}"><span>${t('סכנת שריפה היום')}</span><b>${t(level)}</b><small dir="ltr">${first.value} / 100</small></div>
      ${stat('טמפרטורה מרבית', `${Math.round(D.temperature_2m_max[first.i])}°`)}${stat('לחות מזערית', `${Math.round(D.relative_humidity_2m_min[first.i])}%`)}${stat('רוח מרבית (קמ"ש)', Math.round(D.wind_speed_10m_max[first.i]))}${stat('ימים מאז גשם משמעותי', first.dry >= 60 ? '60+' : first.dry)}
      <div class="rs-title">${t('השבוע הקרוב')}</div>
      ${days.map((x) => { const [, l, c] = danger(x.value); return `<div class="fire-day"><span>${name(x.day)}</span><i><u style="width:${Math.max(4, x.value)}%;background:${c}"></u></i><em>${t(l)}</em></div>`; }).join('')}
      <div class="acct-msg">${t('הערכה בלבד, לפי מדד Fosberg ומספר הימים מאז גשם. אינה תחליף להנחיות כבאות והצלה ולשירות המטאורולוגי.')}</div>${csvButton()}`;
  }

  async function now(pos) {
    const d = await get(NOW, { ...pos, current: 'temperature_2m,relative_humidity_2m,precipitation,weather_code,wind_speed_10m,wind_direction_10m', daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max' });
    const c = d.current, D = d.daily, [, icon, text] = sky(c.weather_code);
    return `<div class="wx-now"><span>${icon}</span><b dir="ltr">${Math.round(c.temperature_2m)}°</b><div>${t(text)}<br><small>${t('לחות')} ${c.relative_humidity_2m}% · ${t('רוח')} ${Math.round(c.wind_speed_10m)} ${t('קמ״ש')} ${t(WIND[Math.round(c.wind_direction_10m / 45) % 8])}</small></div></div>
      <div class="wx-days">${D.time.map((day, i) => `<div><small>${new Date(`${day}T12:00:00`).toLocaleDateString(locale(), { weekday: 'short' })}</small><span>${sky(D.weather_code[i])[1]}</span><b dir="ltr">${Math.round(D.temperature_2m_max[i])}°</b><small dir="ltr">${Math.round(D.temperature_2m_min[i])}°</small><em dir="ltr">${D.precipitation_sum[i] >= 0.1 ? `${D.precipitation_sum[i].toFixed(1)}mm` : ''}</em></div>`).join('')}</div>`;
  }
  async function daily(pos, from, to) {
    const d = await get(HISTORY, { ...pos, start_date: iso(from), end_date: iso(to), daily: 'precipitation_sum,temperature_2m_max,temperature_2m_min' });
    return d.daily;
  }
  const yesterday = () => new Date(Date.now() - 86400000);

  async function month(pos) {
    const to = yesterday(), from = new Date(to.getTime() - 29 * 86400000);
    const D = await daily(pos, from, to);
    const labels = D.time.map((s) => `${+s.slice(8)}/${+s.slice(5, 7)}`);
    table = [['date', 'rain_mm', 'tmax_c', 'tmin_c'], ...D.time.map((s, i) => [s, D.precipitation_sum[i] ?? '', D.temperature_2m_max[i] ?? '', D.temperature_2m_min[i] ?? ''])];
    return `${stat('סה״כ גשם', `${Math.round(sum(D.precipitation_sum))} mm`)}${stat('ימי גשם', D.precipitation_sum.filter((v) => v >= 1).length)}
      <div class="rs-title">${t('משקעים (מ״מ)')}</div>${chart({ labels, bars: D.precipitation_sum, unit: 'mm' })}
      <div class="rs-title">${t('טמפרטורה: מקסימום ומינימום')}</div>${chart({ labels, lines: [{ values: D.temperature_2m_max, color: '#d9480f' }, { values: D.temperature_2m_min, color: '#2f7fc1' }], unit: '°' })}${csvButton()}`;
  }
  async function year(pos) {
    const to = yesterday(), from = new Date(to.getFullYear(), to.getMonth() - 11, 1);
    const D = await daily(pos, from, to);
    const months = new Map();
    D.time.forEach((s, i) => { const k = s.slice(0, 7); if (!months.has(k)) months.set(k, { rain: [], max: [], min: [] }); const m = months.get(k); m.rain.push(D.precipitation_sum[i]); m.max.push(D.temperature_2m_max[i]); m.min.push(D.temperature_2m_min[i]); });
    const rows = [...months].map(([k, m]) => ({ k, label: `${+k.slice(5)}/${k.slice(2, 4)}`, rain: sum(m.rain), max: avg(m.max), min: avg(m.min) }));
    table = [['month', 'rain_mm', 'avg_tmax_c', 'avg_tmin_c'], ...rows.map((r) => [r.k, r.rain.toFixed(1), r.max.toFixed(1), r.min.toFixed(1)])];
    return `${stat('גשם ב-12 החודשים האחרונים', `${Math.round(sum(rows.map((r) => r.rain)))} mm`)}
      <div class="rs-title">${t('משקעים לפי חודש (מ״מ)')}</div>${chart({ labels: rows.map((r) => r.label), bars: rows.map((r) => r.rain), unit: 'mm' })}
      <div class="rs-title">${t('טמפרטורה ממוצעת: מקסימום ומינימום')}</div>${chart({ labels: rows.map((r) => r.label), lines: [{ values: rows.map((r) => r.max), color: '#d9480f' }, { values: rows.map((r) => r.min), color: '#2f7fc1' }], unit: '°' })}${csvButton()}`;
  }
  // עונת גשם: מ-1 בספטמבר עד 31 באוגוסט
  async function rain(pos) {
    const to = yesterday();
    const current = to.getMonth() >= 8 ? to.getFullYear() : to.getFullYear() - 1;
    const first = current - 19;
    const D = await daily(pos, new Date(first, 8, 1), to);
    const seasons = new Map();
    const cut = iso(to).slice(5); // לאותו תאריך בכל עונה
    const order = (md) => (md >= '09-01' ? `0${md}` : `1${md}`);
    D.time.forEach((s, i) => {
      const y = +s.slice(0, 4) - (+s.slice(5, 7) >= 9 ? 0 : 1);
      if (!seasons.has(y)) seasons.set(y, { total: 0, sofar: 0 });
      const v = D.precipitation_sum[i] || 0, season = seasons.get(y);
      season.total += v; if (order(s.slice(5)) <= order(cut)) season.sofar += v;
    });
    const rows = [...seasons].map(([y, v]) => ({ y, label: `${String(y).slice(2)}/${String(y + 1).slice(2)}`, ...v }));
    const past = rows.filter((r) => r.y !== current);
    const mean = avg(past.map((r) => r.total)), sofarMean = avg(past.map((r) => r.sofar)), now_ = rows.find((r) => r.y === current);
    table = [['season', 'rain_mm', 'rain_to_same_date_mm'], ...rows.map((r) => [`${r.y}-${r.y + 1}`, r.total.toFixed(1), r.sofar.toFixed(1)])];
    return `${stat('העונה עד היום', `${Math.round(now_?.sofar || 0)} mm`)}${stat('ממוצע עד אותו תאריך', `${Math.round(sofarMean)} mm`)}${stat('ממוצע עונה שלמה', `${Math.round(mean)} mm`)}
      <div class="rs-title">${t('משקעים לעונה (מ״מ), 20 שנה')}</div>${chart({ labels: rows.map((r) => r.label), bars: rows.map((r) => r.total), unit: 'mm', highlight: rows.length - 1 })}${csvButton()}`;
  }
}
