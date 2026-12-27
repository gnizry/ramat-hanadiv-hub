// לשונית "גשם ואקלים" בניתוח האלונים: משקעים וחום לצד מצב העצים, ובדיקה אם יש קשר ביניהם.
// הסקר נערך בסתיו, ולכן לכל שנת סקר מתאים החורף שלפניה (ספטמבר עד מאי) והקיץ של אותה שנה.
import { t } from './i18n.js';
import { getJSON } from './own-common.js';
import { rainBySeason } from './rain.js';

const num = (v, d = 0) => (v == null || Number.isNaN(v) ? '–' : (Number(v).toLocaleString('en-US', { maximumFractionDigits: d }).replace(/^-0$/, '0')));
const avg = (l) => (l.length ? l.reduce((s, v) => s + v, 0) / l.length : null);
const have = (tr, y, m) => tr.s[y]?.[m] != null;

// מדדי העצים: ערך לכל שנה. val מחזיר ערך לפי הסינון של הדף
const TREE = {
  change: { name: 'שינוי בעלווה מהשנה הקודמת', unit: ' נק׳', calc: (list, y, val) => avg(list.map((tr) => { const a = val(tr, y - 1, 0), b = val(tr, y, 0); return a == null || b == null ? null : b - a; }).filter((v) => v != null)) },
  density: { name: 'צפיפות עלווה', unit: '%', calc: (list, y, val) => avg(list.map((tr) => val(tr, y, 0)).filter((v) => v != null)) },
  dry: { name: 'עלים יבשים', unit: '%', calc: (list, y) => avg(list.filter((tr) => have(tr, y, 1)).map((tr) => tr.s[y][1])) },
  leafless: { name: 'עצים בלי עלווה', unit: '%', calc: (list, y) => { const m = list.filter((tr) => have(tr, y, 0)); return m.length ? (100 * m.filter((tr) => tr.s[y][0] === 0).length) / m.length : null; } },
  acorns: { name: 'עצים עם בלוטים', unit: '%', calc: (list, y) => { const m = list.filter((tr) => have(tr, y, 3)); return m.length ? (100 * m.filter((tr) => tr.s[y][3] > 0).length) / m.length : null; } },
};
const CLIMATE = {
  rain: { name: 'הגשם בחורף שלפני הסקר', unit: ' מ״מ', years: 1 },
  rain2: { name: 'ממוצע הגשם בשני החורפים האחרונים', unit: ' מ״מ', years: 2 },
  rain3: { name: 'ממוצע הגשם בשלושת החורפים האחרונים', unit: ' מ״מ', years: 3 },
  heat: { name: 'טמפרטורת מקסימום בקיץ', unit: '°', years: 0 },
};
// סף המתאם שמעבר לו קשה להסביר את הקשר במקרה (p<0.05), לפי מספר השנים
const CRIT = { 5: 0.88, 6: 0.81, 7: 0.75, 8: 0.71, 9: 0.67, 10: 0.63, 11: 0.6, 12: 0.58, 13: 0.55 };
function pearson(pairs) {
  if (pairs.length < 5) return null;
  const mx = avg(pairs.map((p) => p[0])), my = avg(pairs.map((p) => p[1]));
  let xy = 0, xx = 0, yy = 0;
  for (const [x, y] of pairs) { xy += (x - mx) * (y - my); xx += (x - mx) ** 2; yy += (y - my) ** 2; }
  return xx && yy ? xy / Math.sqrt(xx * yy) : null;
}
const verdict = (r, n) => (r == null ? 'אין מספיק שנים' : Math.abs(r) >= (CRIT[Math.min(n, 13)] || 0.55) ? 'נראה קשר' : Math.abs(r) >= 0.4 ? 'רמז לקשר, לא מובהק' : 'לא נראה קשר');

let weather;
export async function climatePage(host, { trees, val, years, pick }) {
  host.innerHTML = `<p class="db-empty">${t('טוען…')}</p>`;
  try { weather ||= await getJSON('data/weather.json'); } catch { host.innerHTML = `<p class="db-empty">${t('לא ניתן לטעון את הנתונים כרגע.')}</p>`; return; }
  const season = rainBySeason(weather);
  const all = Array.from({ length: new Date(weather.updated).getFullYear() - 2004 }, (_, i) => 2005 + i).filter((y) => season(y));
  const normal = avg(all.map((y) => season(y).mm));
  const heat = (y) => avg([6, 7, 8, 9].map((m) => weather.model[`${y}-${String(m).padStart(2, '0')}`]?.[1]).filter((v) => v != null));
  const climate = (k, y) => {
    if (k === 'heat') return heat(y);
    const list = Array.from({ length: CLIMATE[k].years }, (_, i) => season(y - i)?.mm);
    return list.every((v) => v != null) ? avg(list) : null;
  };
  const list = trees();
  const series = Object.fromEntries(Object.entries(TREE).map(([k, m]) => [k, years.map((y) => m.calc(list, y, val))]));
  const pairs = (c, m) => years.map((y, i) => [climate(c, y), series[m][i], y]).filter((p) => p[0] != null && p[1] != null);
  const rainColor = (mm) => (mm < normal * 0.85 ? '#d98e3c' : mm > normal * 1.15 ? '#1f6f9e' : '#9fb4bd');
  const allYears = Array.from({ length: years.at(-1) - years[0] + 1 }, (_, i) => years[0] + i); // כולל שנה בלי סקר

  // לוח עמודות. כל הלוחות חולקים את אותן שנים, כדי להשוות מלמעלה למטה
  const panel = (title, ys, get, { color, min = 0, line = null, unit = '' }) => {
    const v = ys.map(get), top = Math.max(...v.filter((x) => x != null).map(Math.abs), 1);
    const h = (x) => Math.max(2, Math.round((Math.max(0, Math.abs(x) - min) / (top - min || 1)) * 64));
    return `<h3 class="cl-h">${title}</h3><div class="cl-cols" dir="ltr">${line != null ? `<span class="cl-line" style="bottom:${17 + h(line)}px" data-tip="${t('ממוצע רב־שנתי')}: ${num(line)}${unit}"></span>` : ''}${ys.map((y, i) => `<div data-tip="${y}: ${v[i] == null ? t('לא נדגם') : `${num(v[i], 1)}${unit}`}"><em>${v[i] == null ? '' : num(v[i])}</em><i style="height:${v[i] == null ? 0 : h(v[i])}px;background:${color(v[i], y)}"></i><small>${String(y).slice(2)}</small></div>`).join('')}</div>`;
  };
  const card = (title, body, note = '') => `<section class="db-card"><header><h2>${title}</h2></header>${note ? `<p class="db-note">${note}</p>` : ''}${body}</section>`;
  const key = (items) => `<p class="cl-key">${items.map(([c, l]) => `<span><i style="background:${c}"></i>${l}</span>`).join('')}</p>`;
  const rainKey = key([['#d98e3c', t('חורף יבש')], ['#9fb4bd', t('חורף רגיל')], ['#1f6f9e', t('חורף גשום')]]);

  // ממצא בולט: החורף היבש ביותר בתקופת הסקר, ומה קרה לעלווה אחריו
  const dryest = years.filter((y) => season(y) && series.change[years.indexOf(y)] != null).sort((a, b) => season(a).mm - season(b).mm)[0];
  const after = (y) => { const i = years.indexOf(y); return i < 0 ? null : series.change[i]; };
  const signed = (v) => `<bdi dir="ltr">${v > 0 ? '+' : ''}${num(v, 1)}</bdi>`;
  const story = dryest ? `<p class="cl-story"><span>${t('החורף היבש ביותר בשנות הסקר')}:</span> <b><bdi dir="ltr">${dryest - 1}/${String(dryest).slice(2)}</bdi></b> (${num(season(dryest).mm)} ${t('מ״מ')}). <span>${t('השינוי בצפיפות העלווה באותו סתיו')}:</span> <b>${signed(after(dryest))}</b>${after(dryest + 1) == null ? '' : `. <span>${t('בשנה שאחריה')}</span> (${num(season(dryest + 1).mm)} ${t('מ״מ')}): <b>${signed(after(dryest + 1))}</b>`}</p>` : '';

  const matrix = `<div class="ch-scroll"><table class="cl-matrix"><thead><tr><th></th>${Object.values(CLIMATE).map((c) => `<th>${t(c.name)}</th>`).join('')}</tr></thead><tbody>${Object.entries(TREE).map(([mk, m]) => `<tr><th>${t(m.name)}</th>${Object.keys(CLIMATE).map((ck) => {
    const p = pairs(ck, mk), r = pearson(p);
    const a = r == null ? 0 : Math.min(1, Math.abs(r));
    return `<td><button type="button" data-cl="${ck}|${mk}" class="${pick.climate === ck && pick.tree === mk ? 'on' : ''}" style="background:rgba(${r > 0 ? '31,111,158' : '184,92,30'},${(a * 0.85).toFixed(2)});color:${a > 0.55 ? '#fff' : '#1d2f36'}" data-tip="${t(verdict(r, p.length))} · ${p.length} ${t('שנים')}"><bdi dir="ltr">${r == null ? '–' : r.toFixed(2)}</bdi>${verdict(r, p.length) === 'נראה קשר' ? ' ★' : ''}</button></td>`;
  }).join('')}</tr>`).join('')}</tbody></table></div>`;

  const chosen = pairs(pick.climate, pick.tree), r = pearson(chosen);
  const C = CLIMATE[pick.climate], M = TREE[pick.tree];
  const scatter = () => {
    if (chosen.length < 3) return `<p class="db-empty">${t('אין מספיק שנים')}</p>`;
    const W = 560, H = 320, L = 44, B = 30, T = 12, R = 16;
    const xs = chosen.map((p) => p[0]), ys = chosen.map((p) => p[1]);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const sx = (v) => L + ((v - x0) / (x1 - x0 || 1)) * (W - L - R), sy = (v) => H - B - ((v - y0) / (y1 - y0 || 1)) * (H - B - T);
    // קו מגמה
    const mx = avg(xs), my = avg(ys), slope = xs.reduce((s, x, i) => s + (x - mx) * (ys[i] - my), 0) / (xs.reduce((s, x) => s + (x - mx) ** 2, 0) || 1);
    const at = (x) => Math.max(y0, Math.min(y1, my + slope * (x - mx)));
    return `<svg viewBox="0 0 ${W} ${H}" direction="ltr" class="ch-svg" role="img"><line x1="${L}" y1="${H - B}" x2="${W - R}" y2="${H - B}" class="ch-grid"/><line x1="${L}" y1="${T}" x2="${L}" y2="${H - B}" class="ch-grid"/>
      <text x="${L - 6}" y="${sy(y0)}" text-anchor="end" class="ch-axis">${num(y0)}</text><text x="${L - 6}" y="${sy(y1) + 8}" text-anchor="end" class="ch-axis">${num(y1)}</text>
      <text x="${sx(x0)}" y="${H - 10}" class="ch-axis">${num(x0, 1)}</text><text x="${sx(x1)}" y="${H - 10}" text-anchor="end" class="ch-axis">${num(x1, 1)}</text>
      <line x1="${sx(x0)}" y1="${sy(at(x0))}" x2="${sx(x1)}" y2="${sy(at(x1))}" stroke="#40565e" stroke-width="1.5" stroke-dasharray="5 4"/>
      ${chosen.map(([x, y, yr]) => `<circle cx="${sx(x)}" cy="${sy(y)}" r="6" fill="#0e6b87" stroke="#fff" stroke-width="1.5" data-tip="${yr}: ${num(x, 1)}${t(C.unit)} · ${num(y, 1)}${t(M.unit)}"/><text x="${sx(x) + 7}" y="${sy(y) - 6}" class="ch-axis">${String(yr).slice(2)}</text>`).join('')}</svg>`;
  };
  const select = (k, map, value) => `<select data-cl-pick="${k}">${Object.entries(map).map(([id, m]) => `<option value="${id}"${id === value ? ' selected' : ''}>${t(m.name)}</option>`).join('')}</select>`;
  const last = all.at(-1);

  host.innerHTML = `
    ${card(t('חורף אחר חורף, מול מצב העצים'), `${story}${rainKey}
      ${panel(t('גשם בחורף שלפני הסקר (מ״מ)'), allYears, (y) => season(y)?.mm ?? null, { color: rainColor, line: normal, unit: ` ${t('מ״מ')}` })}
      ${panel(t('שינוי בצפיפות העלווה מהשנה הקודמת (נקודות)'), allYears, (y) => series.change[years.indexOf(y)] ?? null, { color: (v) => (v < 0 ? '#a8432a' : '#2f7d4a') })}
      ${key([['#2f7d4a', t('העלווה התעבתה')], ['#a8432a', t('העלווה הידלדלה')]])}
      ${panel(t('צפיפות עלווה ממוצעת (%)'), allYears, (y) => series.density[years.indexOf(y)] ?? null, { color: () => '#2f7d4a', unit: '%' })}
      ${panel(t('עלים יבשים בממוצע (%)'), allYears, (y) => series.dry[years.indexOf(y)] ?? null, { color: () => '#d98e3c', unit: '%' })}
      ${panel(t('חום הקיץ: מקסימום יומי ממוצע, יוני עד ספטמבר (°)'), allYears, heat, { color: () => '#c0563f', min: 28, unit: '°' })}`,
    t('כל הלוחות מסודרים לפי אותן שנים. השינוי מחושב לאותם עצים בשתי שנים עוקבות, ולכן הוא לא מושפע מעצים שמתו או שלא נמדדו.'))}
    ${card(t('יש קשר?'), matrix, t('מתאם בין כל נתון אקלים לכל מדד של העצים. כחול: עולים יחד. כתום: כשהאחד עולה השני יורד. ★: קשר שקשה להסביר במקרה. לחיצה על משבצת מציגה את השנים עצמן.'))}
    ${card(t('שנה אחר שנה'), `<div class="cl-picks"><label>${t('אקלים')} ${select('climate', CLIMATE, pick.climate)}</label><label>${t('מדד עצים')} ${select('tree', TREE, pick.tree)}</label></div>
      <p class="cl-story"><b>${t(verdict(r, chosen.length))}</b>${r == null ? '' : ` · <span>${t('מתאם')}</span> <bdi dir="ltr">${r.toFixed(2)}</bdi> · ${chosen.length} ${t('שנים')}`}</p>${scatter()}
      <p class="db-note">${t('כל נקודה היא שנת סקר. ימינה: ערך האקלים. למעלה: ערך המדד.')}</p>`)}
    ${card(t('התמונה הארוכה: גשם מאז 2005'), `${rainKey}${panel(t('גשם בכל חורף (מ״מ)'), all, (y) => season(y).mm, { color: rainColor, line: normal, unit: ` ${t('מ״מ')}` })}`,
    `${t('ממוצע רב־שנתי')}: ${num(normal)} ${t('מ״מ')}. ${t('עד 2023 מדידות התחנה של רמת הנדיב, ואחר כך אומדן ממודל מזג אוויר.')} ${last > years.at(-1) ? t('אין מדידות אלונים ציבוריות אחרי 2021.') : ''}`)}
    <p class="db-note">${t('מתאם אינו הוכחה לסיבה. יש מעט שנות סקר, בשנים 2009–2011 ההערכה הייתה בקטגוריות, וב־2010 ו־2012 חסרים נתונים.')}</p>`;
}
