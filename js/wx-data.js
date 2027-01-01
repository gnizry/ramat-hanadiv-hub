// לשונית "נתונים" בכלי מזג האוויר: בוחרים משתנים, טווח זמן ורזולוציה, ומקבלים גרפים, סיכומים, טבלה וקובץ CSV.
// מקור: Open-Meteo (מודל מטאורולוגי). ארכיון משנת 1940 ותחזית ל-16 יום.
import { t, lang } from './i18n.js';

const NOW = 'https://api.open-meteo.com/v1/forecast';
const HISTORY = 'https://archive-api.open-meteo.com/v1/archive';
const KEY = 'rh.wxData';
const DAY = 86400000;
const locale = () => (lang === 'en' ? 'en-GB' : lang === 'ar' ? 'ar' : 'he-IL');
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const addDays = (s, n) => { const d = new Date(`${s}T12:00:00`); d.setDate(d.getDate() + n); return iso(d); };
const today = () => iso(new Date());

// המשתנים: daily = שם ב-API היומי, hourly = שם בשעתי, how = איך מסכמים לחודש או שנה
const VARS = [
  { id: 'rain', label: 'גשם', unit: 'מ״מ', daily: 'precipitation_sum', hourly: 'precipitation', how: 'sum', bars: true, color: '#2f7fc1' },
  { id: 'tmax', label: 'טמפרטורה מרבית', unit: '°C', daily: 'temperature_2m_max', how: 'mean', color: '#d9480f' },
  { id: 'tmean', label: 'טמפרטורה ממוצעת', unit: '°C', daily: 'temperature_2m_mean', hourly: 'temperature_2m', how: 'mean', color: '#e8a100' },
  { id: 'tmin', label: 'טמפרטורה מזערית', unit: '°C', daily: 'temperature_2m_min', how: 'mean', color: '#1c7ed6' },
  { id: 'feel', label: 'עומס חום (טמפרטורה מורגשת)', unit: '°C', daily: 'apparent_temperature_max', hourly: 'apparent_temperature', how: 'mean', color: '#c2255c' },
  { id: 'rh', label: 'לחות יחסית', unit: '%', daily: 'relative_humidity_2m_mean', hourly: 'relative_humidity_2m', how: 'mean', color: '#0ca678' },
  { id: 'wind', label: 'מהירות רוח', unit: 'קמ״ש', daily: 'wind_speed_10m_max', hourly: 'wind_speed_10m', how: 'mean', color: '#5f3dc4' },
  { id: 'gust', label: 'משבי רוח', unit: 'קמ״ש', daily: 'wind_gusts_10m_max', hourly: 'wind_gusts_10m', how: 'max', color: '#862e9c' },
  { id: 'dir', label: 'כיוון רוח', unit: '°', daily: 'wind_direction_10m_dominant', hourly: 'wind_direction_10m', how: 'angle', color: '#495057' },
  { id: 'et0', label: 'אידוי-דיות (ET0)', unit: 'מ״מ', daily: 'et0_fao_evapotranspiration', hourly: 'et0_fao_evapotranspiration', how: 'sum', bars: true, color: '#e67700' },
  { id: 'balance', label: 'מאזן מים (גשם פחות אידוי)', unit: 'מ״מ', how: 'sum', bars: true, color: '#1098ad' },
  { id: 'rainh', label: 'שעות גשם', unit: 'שע׳', daily: 'precipitation_hours', how: 'sum', bars: true, color: '#4263eb' },
  { id: 'rad', label: 'קרינת שמש', unit: 'מגה־ג׳ול/מ״ר', daily: 'shortwave_radiation_sum', how: 'sum', color: '#f08c00' },
  { id: 'sun', label: 'שעות שמש', unit: 'שע׳', daily: 'sunshine_duration', how: 'sum', bars: true, color: '#fab005', scale: 1 / 3600 },
];
const RANGES = [['7', '7 ימים'], ['30', '30 יום'], ['90', '3 חודשים'], ['365', 'שנה'], ['1825', '5 שנים'], ['7300', '20 שנה'], ['fc', 'תחזית 16 יום'], ['custom', 'תאריכים אחרים']];
const STEPS = [['auto', 'אוטומטי'], ['hour', 'שעה'], ['day', 'יום'], ['month', 'חודש'], ['year', 'שנה']];
const DIRS = ['צפון', 'צפון-מזרח', 'מזרח', 'דרום-מזרח', 'דרום', 'דרום-מערב', 'מערב', 'צפון-מערב'];

const saved = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
const state = { vars: ['rain', 'tmax', 'tmin'], range: '30', step: 'auto', compare: false, from: addDays(today(), -60), to: today(), ...saved() };
const save = () => localStorage.setItem(KEY, JSON.stringify(state));

const cache = new Map();
async function get(base, params) {
  const url = `${base}?${new URLSearchParams({ timezone: 'Asia/Jerusalem', ...params })}`;
  if (!cache.has(url)) cache.set(url, fetch(url).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }).catch((e) => { cache.delete(url); throw e; }));
  return cache.get(url);
}

// טווח התאריכים לפי הבחירה
function period() {
  if (state.range === 'custom') return [state.from, state.to].sort();
  if (state.range === 'fc') return [today(), addDays(today(), 15)];
  return [addDays(today(), -Number(state.range)), addDays(today(), -1)];
}
const stepFor = (days) => {
  if (state.step === 'hour' && days > 16) return 'day';
  if (state.step !== 'auto') return state.step;
  return days <= 3 ? 'hour' : days <= 120 ? 'day' : days <= 1900 ? 'month' : 'year';
};

// קריאת הנתונים: התקופה הרחוקה מהארכיון, החודשים האחרונים והעתיד משרת התחזית
async function load(pos, from, to, kind, fields) {
  const recent = addDays(today(), -60), last = addDays(today(), 15);
  const end = to > last ? last : to;
  const parts = [];
  if (from < recent) parts.push([HISTORY, from, end < recent ? end : addDays(recent, -1)]);
  if (end >= recent) parts.push([NOW, from < recent ? recent : from, end]);
  const res = await Promise.all(parts.map(([base, a, b]) => get(base, { ...pos, start_date: a, end_date: b, [kind]: fields.join(',') })));
  const out = { time: [] }; fields.forEach((f) => (out[f] = []));
  res.forEach((r) => Object.keys(out).forEach((k) => out[k].push(...r[kind][k])));
  return out;
}

const sum = (a) => a.reduce((s, v) => s + v, 0);
const angle = (a) => (Math.round((Math.atan2(sum(a.map((v) => Math.sin((v * Math.PI) / 180))), sum(a.map((v) => Math.cos((v * Math.PI) / 180)))) * 180) / Math.PI) + 360) % 360;
const combine = (how, a) => (!a.length ? null : how === 'sum' ? sum(a) : how === 'max' ? Math.max(...a) : how === 'angle' ? angle(a) : sum(a) / a.length);
const fmt = (v) => (v == null ? '–' : Math.abs(v) >= 100 ? Math.round(v).toLocaleString('en') : String(Math.round(v * 10) / 10));

function label(key, step) {
  if (step === 'year') return key;
  if (step === 'month') return `${+key.slice(5, 7)}/${key.slice(2, 4)}`;
  const d = `${+key.slice(8, 10)}/${+key.slice(5, 7)}`;
  return step === 'hour' ? `${d} ${key.slice(11, 16)}` : d;
}

// סדרות לפי רזולוציה: { keys, values: { rain: [...], ... } }
async function series(pos, from, to, vars, step) {
  const kind = step === 'hour' ? 'hourly' : 'daily';
  const need = vars.flatMap((v) => (v.id === 'balance' ? VARS.filter((x) => x.id === 'rain' || x.id === 'et0') : [v])).filter((v) => v[kind]);
  const fields = [...new Set(need.map((v) => v[kind]))];
  if (!fields.length) return { keys: [], values: {}, whole: [] };
  const raw = await load(pos, from, to, kind, fields);
  const cut = step === 'month' ? 7 : step === 'year' ? 4 : 99;
  const groups = new Map();
  raw.time.forEach((s, i) => { const k = s.slice(0, cut); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(i); });
  const values = {};
  for (const v of vars) {
    values[v.id] = [...groups.values()].map((idx) => {
      if (v.id === 'balance') {
        const p = raw[kind === 'daily' ? 'precipitation_sum' : 'precipitation'], e = raw.et0_fao_evapotranspiration;
        const list = idx.filter((i) => p[i] != null && e[i] != null);
        return list.length ? sum(list.map((i) => p[i] - e[i])) : null;
      }
      if (!v[kind]) return null;
      return combine(v.how, idx.map((i) => raw[v[kind]][i]).filter((x) => x != null).map((x) => x * (v.scale || 1)));
    });
  }
  // חודש או שנה שהטווח מכסה רק בחלקם לא משתתפים ב"הגבוה" וב"הנמוך"
  const need_ = step === 'month' ? 27 : step === 'year' ? 360 : 0, perDay = kind === 'hourly' ? 24 : 1;
  return { keys: [...groups.keys()], values, whole: [...groups.values()].map((idx) => idx.length >= need_ * perDay) };
}

// גרף: עמודות או קו, וקו מקווקו לשנה הקודמת. ריחוף מציג את הערך
function chart(v, keys, values, prev, step) {
  const W = 360, H = 130, L = 34, R = 6, T = 8, B = 18, n = keys.length;
  const all = [...values, ...(prev || [])].filter((x) => x != null);
  if (!all.length) return `<div class="acct-msg">${t('אין נתונים בתקופה הזו')}</div>`;
  let lo = Math.min(...all), hi = Math.max(...all);
  if (v.bars || v.id === 'gust' || v.id === 'wind') lo = Math.min(0, lo);
  if (v.id === 'rh') { lo = 0; hi = 100; }
  const nice = hi - lo > 40 ? 10 : hi - lo > 8 ? 5 : 1;
  hi = Math.ceil(hi / nice) * nice; lo = Math.floor(lo / nice) * nice;
  if (hi === lo) hi = lo + nice;
  const w = (W - L - R) / n, x = (i) => L + (i + 0.5) * w, y = (val) => T + ((hi - val) / (hi - lo)) * (H - T - B);
  const line = (list, extra) => {
    let d = '', pen = 'M';
    list.forEach((val, i) => { if (val == null) { pen = 'M'; return; } d += `${pen}${x(i).toFixed(1)} ${y(val).toFixed(1)}`; pen = 'L'; });
    return `<path d="${d}" fill="none" stroke="${v.color}" ${extra}/>`;
  };
  const every = Math.ceil(n / 6);
  return `<svg class="wx-chart" viewBox="0 0 ${W} ${H}" dir="ltr">
    ${[lo, (lo + hi) / 2, hi].map((g) => `<line x1="${L}" x2="${W - R}" y1="${y(g)}" y2="${y(g)}" stroke="#e3ecef"/><text x="${L - 4}" y="${y(g) + 3}" text-anchor="end">${fmt(g)}</text>`).join('')}
    ${v.bars ? values.map((val, i) => (val == null ? '' : `<rect x="${x(i) - w * 0.4}" y="${Math.min(y(val), y(0))}" width="${Math.max(0.6, w * 0.8)}" height="${Math.abs(y(val) - y(0))}" fill="${val < 0 ? '#e8590c' : v.color}"/>`)).join('') : line(values, 'stroke-width="2"')}
    ${prev ? line(prev, 'stroke-width="1.3" stroke-dasharray="4 3" opacity=".65"') : ''}
    ${keys.map((k, i) => (i % every === 0 ? `<text x="${x(i)}" y="${H - 5}" text-anchor="middle">${label(k, step).split(' ')[0]}</text>` : '')).join('')}
    ${keys.map((k, i) => `<rect class="wx-hit" x="${x(i) - w / 2}" y="${T}" width="${w}" height="${H - T - B}"><title>${label(k, step)}: ${fmt(values[i])} ${t(v.unit)}${prev ? ` (${t('שנה קודם')}: ${fmt(prev[i])})` : ''}</title></rect>`).join('')}</svg>`;
}

// שושנת רוחות פשוטה: כמה מהזמן נשבה הרוח מכל כיוון
function windRose(values) {
  const count = new Array(8).fill(0), list = values.filter((x) => x != null);
  list.forEach((d) => (count[Math.round(d / 45) % 8] += 1));
  const top = Math.max(1, ...count);
  return count.map((c, i) => `<div class="fire-day"><span>${t(DIRS[i])}</span><i><u style="width:${(c / top) * 100}%;background:#5f3dc4"></u></i><em dir="ltr">${list.length ? Math.round((c / list.length) * 100) : 0}%</em></div>`).join('');
}

function summary(v, keys, values, prev, step, whole) {
  const list = values.map((x, i) => [x, keys[i], whole[i]]).filter(([x]) => x != null);
  if (!list.length) return '';
  const nums = list.map(([x]) => x), full = list.some((r) => r[2]) ? list.filter((r) => r[2]) : list;
  const max = full.reduce((a, b) => (b[0] > a[0] ? b : a)), min = full.reduce((a, b) => (b[0] < a[0] ? b : a));
  const total = v.how === 'sum', main = total ? sum(nums) : sum(nums) / nums.length;
  const before = prev?.filter((x) => x != null);
  const was = before?.length ? (total ? sum(before) : sum(before) / before.length) : null;
  const item = (name, value, note = '') => `<span>${t(name)} <b dir="ltr">${fmt(value)}</b>${note ? ` <small dir="ltr">${note}</small>` : ''}</span>`;
  return `<div class="wx-sum">${item(total ? 'סה״כ' : 'ממוצע', main)}${item('הגבוה', max[0], label(max[1], step))}${item('הנמוך', min[0], label(min[1], step))}${was == null ? '' : item('שנה קודם', was, `${main - was >= 0 ? '+' : ''}${fmt(main - was)}`)}</div>`;
}

export function wxData(out, pos, stale) {
  out.innerHTML = `
    <div class="rs-title">${t('מה להציג')}</div>
    <div class="wx-vars">${VARS.map((v) => `<button type="button" data-var="${v.id}" aria-pressed="${state.vars.includes(v.id)}" style="--c:${v.color}">${t(v.label)}</button>`).join('')}</div>
    <div class="wx-pick"><label>${t('טווח זמן')}<select data-range>${RANGES.map(([k, n]) => `<option value="${k}">${t(n)}</option>`).join('')}</select></label>
      <label>${t('כל נקודה בגרף היא')}<select data-step>${STEPS.map(([k, n]) => `<option value="${k}">${t(n)}</option>`).join('')}</select></label></div>
    <div class="wx-pick" data-dates><label>${t('מתאריך')}<input type="date" data-from min="1940-01-01"></label><label>${t('עד תאריך')}<input type="date" data-to min="1940-01-01"></label></div>
    <label class="wx-check"><input type="checkbox" data-compare> ${t('השוואה לאותה תקופה שנה קודם (קו מקווקו)')}</label>
    <div data-charts></div>`;
  const q = (s) => out.querySelector(s);
  q('[data-range]').value = state.range; q('[data-step]').value = state.step; q('[data-compare]').checked = state.compare;
  q('[data-from]').value = state.from; q('[data-to]').value = state.to;
  q('[data-from]').max = q('[data-to]').max = addDays(today(), 15);

  let run = 0;
  async function draw() {
    const id = ++run, box = q('[data-charts]');
    q('[data-dates]').hidden = state.range !== 'custom';
    const vars = VARS.filter((v) => state.vars.includes(v.id));
    if (!vars.length) { box.innerHTML = `<div class="acct-msg">${t('בחרו לפחות נתון אחד')}</div>`; return; }
    box.innerHTML = `<div class="acct-msg">${t('טוען…')}</div>`;
    try {
      const [from, to] = period();
      const days = Math.round((new Date(to) - new Date(from)) / DAY) + 1;
      const step = stepFor(days);
      const data = await series(pos, from, to, vars, step);
      const prev = state.compare ? await series(pos, addDays(from, -365), addDays(to, -365), vars, step) : null;
      if (id !== run || stale()) return;
      const missing = vars.filter((v) => step === 'hour' && !v.hourly && v.id !== 'balance');
      const date = (s) => new Date(`${s}T12:00:00`).toLocaleDateString(locale());
      box.innerHTML = `<div class="acct-msg">${date(from)} – ${date(to)}</div>
        ${vars.filter((v) => !missing.includes(v)).map((v) => {
          const values = data.values[v.id] || [], before = prev && v.id !== 'dir' ? prev.values[v.id]?.slice(0, data.keys.length) : null;
          return `<section class="wx-var"><div class="rs-title">${t(v.label)} <small dir="auto">${t(v.unit)}</small></div>${v.id === 'dir' ? windRose(values) : summary(v, data.keys, values, before, step, data.whole) + chart(v, data.keys, values, before, step)}</section>`;
        }).join('')}
        ${missing.length ? `<div class="acct-msg">${t('אין ערכים לפי שעה עבור')}: ${missing.map((v) => t(v.label)).join(', ')}</div>` : ''}
        <details class="wx-table"><summary>${t('טבלה')}</summary><div></div></details>
        <div class="acct-row"><button type="button" class="acct-more" data-csv-data>${t('הורדת הנתונים (CSV)')}</button></div>`;
      const shown = vars.filter((v) => !missing.includes(v));
      const rows = data.keys.map((k, i) => [k.replace('T', ' '), ...shown.map((v) => { const x = data.values[v.id]?.[i]; return x == null ? '' : Math.round(x * 10) / 10; })]);
      // הטבלה נבנית רק כשפותחים אותה
      box.querySelector('.wx-table').addEventListener('toggle', (e) => {
        const host = e.target.querySelector('div');
        if (!e.target.open || host.firstChild) return;
        host.innerHTML = `<table><tr><th>${t('תאריך')}</th>${shown.map((v) => `<th>${t(v.label)}</th>`).join('')}</tr>${rows.slice(0, 800).map((r) => `<tr>${r.map((c) => `<td dir="ltr">${c}</td>`).join('')}</tr>`).join('')}</table>`;
      });
      box.querySelector('[data-csv-data]').addEventListener('click', () => {
        const head = ['date', ...shown.map((v) => `${v.daily || v.id}`)];
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob(['\ufeff' + [head, ...rows].map((r) => r.join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
        a.download = `weather-${from}-${to}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      });
    } catch (e) {
      console.warn(e);
      if (id === run) box.innerHTML = `<div class="acct-msg">${t('לא ניתן לטעון נתוני מזג אוויר כרגע.')}</div>`;
    }
  }

  out.querySelectorAll('[data-var]').forEach((b) => b.addEventListener('click', () => {
    const id = b.dataset.var, on = !state.vars.includes(id);
    state.vars = on ? [...state.vars, id] : state.vars.filter((x) => x !== id);
    b.setAttribute('aria-pressed', on); save(); draw();
  }));
  const bind = (sel, key, prop = 'value') => q(sel).addEventListener('change', (e) => { if (e.target[prop] !== '') { state[key] = e.target[prop]; save(); draw(); } });
  bind('[data-range]', 'range'); bind('[data-step]', 'step'); bind('[data-from]', 'from'); bind('[data-to]', 'to'); bind('[data-compare]', 'compare', 'checked');
  draw();
}
