// "שמש ועננות ביום הניטור": איך מזג האוויר בשעות הסקר קשור למה שנצפה.
// הנתונים: Open-Meteo (מודל ERA5), ממוצע השעות 9:00 עד 14:00 בכל יום ניטור, נטענים בדפדפן.
import { t, lang } from './i18n.js';
import { esc, getJSON } from './own-common.js';

const HOURS = [9, 14];
const VARS = {
  sun: { label: 'קרינת שמש', unit: 'W/m²', api: 'shortwave_radiation' },
  cloud: { label: 'עננות', unit: '%', api: 'cloud_cover' },
  temp: { label: 'טמפרטורה', unit: '°C', api: 'temperature_2m' },
  wind: { label: 'רוח', unit: 'קמ"ש', api: 'wind_speed_10m' },
};
const BINS = ['נמוך', 'בינוני', 'גבוה'];
const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
function pearson(p) {
  if (p.length < 8) return null;
  const mx = mean(p.map((q) => q.x)), my = mean(p.map((q) => q.y));
  let xy = 0, xx = 0, yy = 0;
  p.forEach((q) => { xy += (q.x - mx) * (q.y - my); xx += (q.x - mx) ** 2; yy += (q.y - my) ** 2; });
  return xx && yy ? xy / Math.sqrt(xx * yy) : null;
}

const cache = new Map(); // מזג האוויר לכל טווח תאריכים, כדי לא לבקש שוב
function loadRange(from, to) {
  const key = `${from}_${to}`;
  if (!cache.has(key)) {
    cache.set(key, getJSON(`https://archive-api.open-meteo.com/v1/archive?latitude=32.553&longitude=34.946&start_date=${from}&end_date=${to}&hourly=${Object.values(VARS).map((v) => v.api).join(',')}&timezone=Asia%2FJerusalem&models=era5`)
      .then((j) => {
        const sums = new Map();
        j.hourly.time.forEach((time, i) => {
          const h = Number(time.slice(11, 13));
          if (h < HOURS[0] || h > HOURS[1]) return;
          const d = time.slice(0, 10), o = sums.get(d) || sums.set(d, {}).get(d);
          Object.entries(VARS).forEach(([k, v]) => { const x = j.hourly[v.api][i]; if (x != null) (o[k] ||= []).push(x); });
        });
        return new Map([...sums].map(([d, o]) => [d, Object.fromEntries(Object.entries(o).map(([k, a]) => [k, mean(a)]))]));
      })
      .catch((e) => { cache.delete(key); throw e; }));
  }
  return cache.get(key);
}
// בקשה נפרדת לכל שנה, רק מיום הסקר הראשון עד האחרון
async function loadDays(dates) {
  const years = new Map();
  [...dates].sort().forEach((d) => (years.get(d.slice(0, 4)) || years.set(d.slice(0, 4), []).get(d.slice(0, 4))).push(d));
  const maps = await Promise.all([...years.values()].map((l) => loadRange(l[0], l.at(-1))));
  return new Map(maps.flatMap((m) => [...m]));
}

export function sunEffect(el) {
  const state = { v: 'sun', dim: null, item: '', fair: true };
  let ctx = null, weather = null, failed = false, run = 0;

  const fmt = (v, d = 0) => v.toLocaleString(lang === 'en' ? 'en' : 'he', { maximumFractionDigits: d });
  // בהשוואה בתוך החודש הטווח הוא הפרש מהממוצע, ולכן עם סימן
  const signed = (v) => `${state.fair && Math.round(v) > 0 ? '+' : ''}${fmt(Math.round(v) || 0)}`;
  const dayLabel = (d) => `${d.slice(8)}.${d.slice(5, 7)}.${d.slice(0, 4)}`;
  const monthColor = (m) => ['#4263eb', '#1c7ed6', '#0ca678', '#74b816', '#f59f00', '#e8590c', '#c92a2a', '#9c36b5'][Math.max(0, Math.min(7, m - 1))];

  // נקודה לכל יום ניטור. "בתוך החודש": משווים לממוצע של אותו חודש, כדי שעונת השנה לא תטעה
  function points(vKey, item) {
    const { days, value } = ctx;
    const raw = days.map(({ date, list }) => {
      const x = weather.get(date)?.[vKey];
      if (x == null) return null;
      return { date, m: Number(date.slice(5, 7)), rawX: x, rawY: value(item === '' ? list : list.filter((r) => r.v[state.dim] === item)) };
    }).filter(Boolean);
    const byMonth = new Map();
    raw.forEach((p) => (byMonth.get(p.m) || byMonth.set(p.m, []).get(p.m)).push(p));
    return raw.map((p) => {
      if (!state.fair) return { ...p, x: p.rawX, y: p.rawY };
      const same = byMonth.get(p.m), my = mean(same.map((q) => q.rawY));
      // חודש עם פחות משלושה ימים או בלי תצפיות כלל אינו בסיס להשוואה
      if (same.length < 3 || !my) return null;
      return { ...p, x: p.rawX - mean(same.map((q) => q.rawX)), y: (100 * p.rawY) / my };
    }).filter(Boolean);
  }

  function bins(p) {
    const V = VARS[state.v], sorted = [...p].sort((a, b) => a.x - b.x), n = sorted.length;
    const groups = [sorted.slice(0, Math.round(n / 3)), sorted.slice(Math.round(n / 3), Math.round((2 * n) / 3)), sorted.slice(Math.round((2 * n) / 3))];
    const vals = groups.map((g) => (g.length ? mean(g.map((q) => q.y)) : 0)), max = Math.max(1e-9, ...vals);
    return `<div class="se-bins">${groups.map((g, i) => (g.length ? `<div><em>${fmt(vals[i], 1)}${state.fair ? '%' : ''}</em><span><b style="height:${(100 * vals[i]) / max}%"></b></span><strong>${t(V.label)}: ${t(BINS[i])}</strong><small><bdi dir="ltr">${signed(g[0].x)} … ${signed(g.at(-1).x)} ${t(V.unit)}</bdi></small><small>${g.length} ${t('ימי ניטור')}</small></div>` : '')).join('')}</div>`;
  }

  function scatter(p) {
    const V = VARS[state.v], W = 460, H = 280, L = 46, R = 14, T = 10, B = 40;
    const xs = p.map((q) => q.x), ys = p.map((q) => q.y), x0 = Math.min(...xs), x1 = Math.max(...xs), top = Math.max(1, ...ys) * 1.08;
    const x = (v) => L + ((v - x0) / (x1 - x0 || 1)) * (W - L - R), y = (v) => T + (1 - v / top) * (H - T - B);
    const grid = [0, 0.25, 0.5, 0.75, 1].map((k) => `<line x1="${L}" x2="${W - R}" y1="${y(top * k)}" y2="${y(top * k)}" class="ch-grid"/><text x="${L - 6}" y="${y(top * k) + 4}" text-anchor="end" class="ch-axis">${fmt(top * k)}</text><text x="${x(x0 + (x1 - x0) * k)}" y="${H - 22}" text-anchor="middle" class="ch-axis">${fmt(x0 + (x1 - x0) * k)}</text>`).join('');
    const mx = mean(xs), my = mean(ys), den = p.reduce((s, q) => s + (q.x - mx) ** 2, 0), b = den ? p.reduce((s, q) => s + (q.x - mx) * (q.y - my), 0) / den : 0;
    const trend = `<line x1="${x(x0)}" y1="${y(Math.max(0, Math.min(top, my + b * (x0 - mx))))}" x2="${x(x1)}" y2="${y(Math.max(0, Math.min(top, my + b * (x1 - mx))))}" stroke="#d9480f" stroke-width="1.5" stroke-dasharray="6 4"/>`;
    const months = [...new Set(p.map((q) => q.m))].sort((a, b2) => a - b2);
    const monthName = (m) => new Date(2001, m - 1, 15).toLocaleDateString(lang === 'he' ? 'he-IL' : lang === 'ar' ? 'ar' : 'en-GB', { month: 'short' });
    return `<svg class="re-scatter" viewBox="0 0 ${W} ${H}" direction="ltr" role="img">${grid}${trend}${p.map((q) => `<circle cx="${x(q.x)}" cy="${y(q.y)}" r="4.5" fill="${monthColor(q.m)}" fill-opacity=".75" stroke="#fff"><title>${dayLabel(q.date)}: ${fmt(q.rawY, 1)} · ${fmt(q.rawX, 1)} ${t(V.unit)}</title></circle>`).join('')}
      <text x="${(L + W) / 2}" y="${H - 5}" text-anchor="middle" class="ch-axis">${t(V.label)} ${state.fair ? t('(הפרש מממוצע החודש)') : ''} ${t(V.unit)}</text></svg>
      <ul class="ch-legend">${months.map((m) => `<li><i style="background:${monthColor(m)}"></i><span>${monthName(m)}</span></li>`).join('')}</ul>`;
  }

  function draw() {
    if (!ctx) return;
    const { F, D, label, measure, days } = ctx;
    const head = `<header><h2>${t('שמש, עננות, טמפרטורה ורוח ביום הניטור')}</h2></header>`;
    if (failed) { el.innerHTML = `<section class="db-card">${head}<p class="db-empty">${t('נתוני מזג האוויר היומיים לא נטענו כרגע. נסו שוב מאוחר יותר.')}</p></section>`; return; }
    if (!weather) { el.innerHTML = `<section class="db-card">${head}<p class="db-empty">${t('טוען נתוני מזג אוויר…')}</p></section>`; return; }
    const dims = F.map((f, i) => [i, f]).filter(([i]) => D.dicts[i].length > 1);
    if (state.dim === null) state.dim = F.indexOf('סוג דבורה') >= 0 ? F.indexOf('סוג דבורה') : dims[0][0];
    const totals = new Map();
    days.forEach((d) => d.list.forEach((r) => totals.set(r.v[state.dim], (totals.get(r.v[state.dim]) || 0) + (r.w || 1))));
    const items = [...totals].sort((a, b) => b[1] - a[1]).map((x) => x[0]).slice(0, 12);
    if (state.item !== '' && !items.includes(state.item)) state.item = '';
    const p = points(state.v, state.item), r = pearson(p), V = VARS[state.v];
    const option = (v, l, cur, skip) => `<option value="${v}"${String(v) === String(cur) ? ' selected' : ''}${skip ? ' data-i18n-skip' : ''}>${esc(l)}</option>`;
    const says = r == null ? t('אין מספיק ימי ניטור להעריך קשר.') : Math.abs(r) < 0.25 ? t('לא נראה קשר ברור.') : r > 0 ? t('בימים עם ערך גבוה יותר נצפה יותר.') : t('בימים עם ערך גבוה יותר נצפה פחות.');
    const cell = (value, v) => {
      const c = pearson(points(v, value));
      const bg = c == null ? '' : ` style="background:${c > 0 ? `rgba(230,119,0,${Math.min(0.85, Math.abs(c) * 1.6).toFixed(2)})` : `rgba(28,126,214,${Math.min(0.85, Math.abs(c) * 1.6).toFixed(2)})`}"`;
      return `<td${bg}><button type="button" data-v="${v}" data-item="${value}"><bdi dir="ltr">${c == null ? '–' : c.toFixed(2)}</bdi></button></td>`;
    };
    el.innerHTML = `<section class="db-card">${head}
        <div class="hx-bar">
          <label>${t('מזג אוויר')}<select data-se="v">${Object.entries(VARS).map(([k, x]) => option(k, t(x.label), state.v)).join('')}</select></label>
          <label>${t('לבחון לפי')}<select data-se="dim">${dims.map(([i, f]) => option(i, t(f), state.dim)).join('')}</select></label>
          <label>${t('מה לבחון')}<select data-se="item">${option('', t('הכול'), state.item)}${items.map((k) => option(k, label(state.dim, k), state.item, true)).join('')}</select></label>
          <label class="se-check"><input type="checkbox" data-se="fair"${state.fair ? ' checked' : ''}> ${t('להשוות בתוך אותו חודש')}</label>
        </div>
        <p class="db-note">${state.fair ? t('100% הוא הממוצע של ימי הניטור באותו חודש. כך ההבדל בין פברואר ליוני לא נראה כהשפעה של השמש.') : `${esc(measure)}`}</p>
        ${p.length < 3 ? `<p class="db-empty">${t('אין מספיק ימי ניטור להעריך קשר.')}</p>` : `<div class="db-grid"><div>${bins(p)}<p class="db-note">${says}${r == null ? '' : ` <bdi dir="ltr">r = ${r.toFixed(2)}, n = ${p.length}</bdi>`}</p></div><div>${scatter(p)}</div></div>`}</section>
      <section class="db-card"><header><h2>${t('מה קשור למה')}</h2></header><p class="db-note">${t('כתום: נצפה יותר כשהערך גבוה. כחול: נצפה פחות. צבע חזק: קשר חזק יותר. לחיצה על משבצת מציגה אותה בתרשימים למעלה.')}</p>
        <div class="ch-scroll se-matrix"><table><thead><tr><th></th>${Object.values(VARS).map((x) => `<th>${t(x.label)}</th>`).join('')}</tr></thead><tbody>${['', ...items].map((k) => `<tr><th${k === '' ? '' : ' data-i18n-skip'}>${k === '' ? t('הכול') : esc(label(state.dim, k))}</th>${Object.keys(VARS).map((v) => cell(k, v)).join('')}</tr>`).join('')}</tbody></table></div>
        <p class="db-note">${t('מזג האוויר הוא ממוצע השעות 9:00 עד 14:00 ממודל (ERA5), ולא מדידה בשעת הסקר ובמקומו. יוצאים לניטור בעיקר בימים נוחים, ולכן טווח התנאים צר והקשרים עשויים להיראות חלשים. זה רמז ולא הוכחה.')}</p></section>`;
  }

  el.addEventListener('change', (e) => {
    const k = e.target.dataset.se; if (!k) return;
    state[k] = k === 'fair' ? e.target.checked : k === 'v' ? e.target.value : e.target.value === '' ? '' : Number(e.target.value);
    if (k === 'dim') state.item = '';
    draw();
  });
  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-item]'); if (!b) return;
    state.v = b.dataset.v;
    state.item = b.dataset.item === '' ? '' : Number(b.dataset.item);
    draw();
    el.scrollIntoView({ behavior: 'smooth' });
  });
  // days: [{ date, list }] · value: מה שנספר מרשימת תצפיות
  return async (next) => {
    ctx = next;
    const mine = ++run;
    failed = false; weather = null; draw();
    if (!ctx.days.length) { el.innerHTML = ''; return; }
    try { const w = await loadDays(ctx.days.map((d) => d.date)); if (mine !== run) return; weather = w; } catch (e) { if (mine !== run) return; console.warn('weather', e); failed = true; }
    draw();
  };
}
