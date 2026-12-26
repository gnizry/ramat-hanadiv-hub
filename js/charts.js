// ספריית תרשימים קטנה לניתוחי נתונים (SVG/HTML בלי תלויות). כל פונקציה מחזירה HTML.
// data-tip = טקסט לריחוף. attrs = מאפיינים נוספים (למשל data-key לסינון בלחיצה).
import { esc } from './own-common.js';

// פלטה קטגוריאלית קבועה ונבדקת (גם לעיוורון צבעים). הצבע צמוד לקטגוריה ולא לדירוג שלה
export const PALETTE = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];
export const OTHER = '#9aa7ad';
const attr = (tip, attrs = '') => ` data-tip="${esc(tip)}" ${attrs}`;
const f1 = (v) => (Math.round(v * 10) / 10).toLocaleString('en-US');
const polar = (cx, cy, r, a) => [cx + r * Math.sin(a), cy - r * Math.cos(a)];

export const legend = (items) => `<ul class="ch-legend">${items.map((i) => `<li${i.attrs ? ` ${i.attrs}` : ''}><i style="background:${i.color}"></i><span${i.data ? ' data-i18n-skip' : ''}>${esc(i.label)}</span>${i.note ? `<em>${esc(i.note)}</em>` : ''}</li>`).join('')}</ul>`;

function arc(cx, cy, r0, r1, a0, a1) {
  const big = a1 - a0 > Math.PI ? 1 : 0;
  const [x0, y0] = polar(cx, cy, r1, a0), [x1, y1] = polar(cx, cy, r1, a1), [x2, y2] = polar(cx, cy, r0, a1), [x3, y3] = polar(cx, cy, r0, a0);
  return `M${x0} ${y0}A${r1} ${r1} 0 ${big} 1 ${x1} ${y1}L${x2} ${y2}A${r0} ${r0} 0 ${big} 0 ${x3} ${y3}Z`;
}

// טבעת ("בייגלה") עם מספר במרכז ומקרא לידה
export function donut(items, { center = '', sub = '' } = {}) {
  const total = items.reduce((s, i) => s + i.value, 0);
  if (!total) return '';
  let a = 0;
  const paths = items.map((i) => {
    const next = a + (i.value / total) * Math.PI * 2;
    const p = `<path d="${arc(100, 100, 58, 94, a, Math.min(next, a + Math.PI * 1.9999))}" fill="${i.color}" stroke="#fff" stroke-width="2"${attr(`${i.label}: ${f1((100 * i.value) / total)}%`, i.attrs)}/>`;
    a = next;
    return p;
  }).join('');
  return `<div class="ch-donut"><svg viewBox="0 0 200 200" direction="ltr" role="img">${paths}<text x="100" y="100" text-anchor="middle" class="ch-big">${esc(center)}</text><text x="100" y="122" text-anchor="middle" class="ch-small">${esc(sub)}</text></svg>${legend(items.map((i) => ({ ...i, note: `${f1((100 * i.value) / total)}%` })))}</div>`;
}

// תרשים עכביש: פרופיל של עד שלוש סדרות על אותם צירים
// שם ארוך בציר נשבר לשתי שורות
const wrap = (s) => { const w = String(s).split(' '); if (s.length <= 12 || w.length < 2) return [s]; const k = Math.ceil(w.length / 2); return [w.slice(0, k).join(' '), w.slice(k).join(' ')]; };

export function radar(axes, series, { unit = '%' } = {}) {
  const n = axes.length, R = 105, cx = 210, cy = 150;
  if (n < 3) return '';
  const max = Math.max(1, ...series.flatMap((s) => s.values));
  const at = (i, v) => polar(cx, cy, (R * v) / max, (i / n) * Math.PI * 2);
  const ring = (k) => `<polygon points="${axes.map((_, i) => at(i, max * k).join(',')).join(' ')}" class="ch-grid"/>`;
  const spokes = axes.map((a, i) => {
    const [x, y] = at(i, max), [tx, ty] = polar(cx, cy, R + 14, (i / n) * Math.PI * 2);
    const anchor = Math.abs(tx - cx) < 12 ? 'middle' : tx > cx ? 'start' : 'end';
    return `<line x1="${cx}" y1="${cy}" x2="${x}" y2="${y}" class="ch-grid"/>${wrap(a).map((l, k, all) => `<text x="${tx}" y="${ty + 4 + 13 * k - (ty < cy ? 13 * (all.length - 1) : 0)}" text-anchor="${anchor}" class="ch-axis">${esc(l)}</text>`).join('')}`;
  }).join('');
  const shapes = series.map((s) => `<polygon points="${s.values.map((v, i) => at(i, v).join(',')).join(' ')}" fill="${s.color}" fill-opacity=".12" stroke="${s.color}" stroke-width="2"/>${s.values.map((v, i) => { const [x, y] = at(i, v); return `<circle cx="${x}" cy="${y}" r="4.5" fill="${s.color}" stroke="#fff" stroke-width="1.5"${attr(`${s.name} · ${axes[i]}: ${f1(v)}${unit}`)}/>`; }).join('')}`).join('');
  return `<svg viewBox="-20 -14 460 328" direction="ltr" class="ch-svg" role="img">${[0.25, 0.5, 0.75, 1].map(ring).join('')}${spokes}${shapes}</svg>${legend(series.map((s) => ({ label: s.name, color: s.color })))}`;
}

// קווים לאורך זמן; null = לא נדגם
export function lines(xs, series, { unit = '' } = {}) {
  const W = 560, H = 250, L = 34, B = 24, T = 10, R = 22;
  const max = Math.max(1, ...series.flatMap((s) => s.values.filter((v) => v !== null))) * 1.08;
  const x = (i) => L + (xs.length < 2 ? 0.5 : i / (xs.length - 1)) * (W - L - R), y = (v) => T + (1 - v / max) * (H - T - B);
  const step = Math.max(1, Math.ceil(max / 4));
  let grid = '';
  for (let v = 0; v <= max; v += step) grid += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="ch-grid"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end" class="ch-axis">${v}</text>`;
  const every = xs.length > 9 ? 2 : 1;
  const ticks = xs.map((t, i) => ((xs.length - 1 - i) % every ? '' : `<text x="${x(i)}" y="${H - 6}" text-anchor="middle" class="ch-axis">${esc(t)}</text>`)).join('');
  const body = series.map((s) => {
    const pts = s.values.map((v, i) => (v === null ? null : [x(i), y(v), v, i])).filter(Boolean);
    return `<polyline points="${pts.map((p) => `${p[0]},${p[1]}`).join(' ')}" fill="none" stroke="${s.color}" stroke-width="2.5" stroke-linejoin="round"/>${pts.map((p) => `<circle cx="${p[0]}" cy="${p[1]}" r="4.5" fill="${s.color}" stroke="#fff" stroke-width="1.5"${attr(`${s.name} · ${xs[p[3]]}: ${f1(p[2])}${unit}`)}/>`).join('')}`;
  }).join('');
  return `<svg viewBox="0 0 ${W} ${H}" direction="ltr" class="ch-svg" role="img">${grid}${ticks}${body}</svg>${series.length > 1 ? legend(series.map((s) => ({ label: s.name, color: s.color }))) : ''}`;
}

// עמודות 100%: הרכב בכל שנה
export function stacked(columns, keys) {
  return `<div class="ch-stack" dir="ltr">${columns.map((c) => {
    const total = c.values.reduce((s, v) => s + v, 0) || 1;
    return `<div><span class="ch-col">${c.values.map((v, i) => (v ? `<b style="height:${(100 * v) / total}%;background:${keys[i].color}"${attr(`${c.label} · ${keys[i].label}: ${f1((100 * v) / total)}%`)}></b>` : '')).join('')}</span><small>${esc(c.label)}</small></div>`;
  }).join('')}</div>${legend(keys)}`;
}

// עמודות מפוצלות: מעלה מול מטה (מה נוסף ומה נעלם)
export function diverging(columns, up, down) {
  const max = Math.max(1, ...columns.flatMap((c) => [c.up, c.down]));
  return `<div class="ch-div" dir="ltr">${columns.map((c) => `<div><span class="up"><em>${c.up}</em><b style="height:${(100 * c.up) / max}%;background:${PALETTE[0]}"${attr(`${c.label} · ${up}: ${c.up}`)}></b></span><span class="down"><b style="height:${(100 * c.down) / max}%;background:${PALETTE[7]}"${attr(`${c.label} · ${down}: ${c.down}`)}></b><em>${c.down}</em></span><small>${esc(c.label)}</small></div>`).join('')}</div>${legend([{ label: up, color: PALETTE[0] }, { label: down, color: PALETTE[7] }])}`;
}

// עמודות אנכיות בצבע אחד
export function columns(items) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return `<div class="ch-cols" dir="ltr">${items.map((i) => `<div${attr(i.tip || `${i.label}: ${f1(i.value)}`, i.attrs)}><em>${f1(i.value)}</em><span><b style="height:${(100 * i.value) / max}%"></b></span><small>${esc(i.label)}</small></div>`).join('')}</div>`;
}

// מפת עץ (treemap): שטח לפי כמות. חלוקה בינארית רקורסיבית
export function treemap(items) {
  const out = [];
  const split = (list, x, y, w, h) => {
    if (!list.length) return;
    if (list.length === 1) { out.push({ ...list[0], x, y, w, h }); return; }
    const total = list.reduce((s, i) => s + i.value, 0);
    let k = 0, acc = 0;
    while (k < list.length - 1 && acc + list[k].value / 2 < total / 2) acc += list[k++].value;
    k = Math.max(1, k);
    const share = list.slice(0, k).reduce((s, i) => s + i.value, 0) / total;
    if (w * 1.6 > h) { split(list.slice(0, k), x, y, w * share, h); split(list.slice(k), x + w * share, y, w * (1 - share), h); } else { split(list.slice(0, k), x, y, w, h * share); split(list.slice(k), x, y + h * share, w, h * (1 - share)); }
  };
  split([...items].sort((a, b) => b.value - a.value), 0, 0, 100, 100);
  return `<div class="ch-tree">${out.map((i) => `<button type="button" style="left:${i.x}%;top:${i.y}%;width:${i.w}%;height:${i.h}%;--c:${i.color}"${attr(`${i.label}: ${i.note}`, i.attrs)}>${i.w > 9 && i.h > 9 ? `<span data-i18n-skip>${esc(i.label)}</span><em>${esc(i.note)}</em>` : ''}</button>`).join('')}</div>`;
}

// צבע הכיתוב על תא חום (כחול בשקיפות על לבן): הכהה או הלבן, לפי הניגודיות הגבוהה
function inkOn(alpha) {
  const lum = [14, 107, 135].map((c) => (255 + (c - 255) * alpha) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0);
  return 1.05 / (lum + 0.05) >= (lum + 0.05) / 0.05 ? '#fff' : '#000';
}

// טבלת חום: שורות × עמודות, גוון אחד
export function heat(rows, cols, { digits = 1, cls = '' } = {}) {
  const max = Math.max(0.0001, ...rows.flatMap((r) => r.cells.map((c) => c?.v || 0)));
  return `<div class="ch-scroll"><table class="ch-heat ${cls}"><thead><tr><th></th>${cols.map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr><th${r.data ? ' data-i18n-skip' : ''}${r.attrs ? ` ${r.attrs}` : ''}>${esc(r.label)}</th>${r.cells.map((c) => {
    if (!c) return '<td><span class="ch-none"></span></td>';
    const a = (c.v / max) ** 0.7;
    return `<td><button type="button" style="background:rgba(14,107,135,${(0.07 + 0.93 * a).toFixed(2)});color:${inkOn(0.07 + 0.93 * a)}"${attr(c.tip, c.attrs)}>${c.text ?? (digits === null ? '' : f1(c.v))}</button></td>`;
  }).join('')}</tr>`).join('')}</tbody></table></div>`;
}

// שעון 24 שעות: אורך כל פלח לפי הכמות בשעה הזאת
export function clock(values, { unit = '' } = {}) {
  const max = Math.max(1, ...values), cx = 150, cy = 150;
  const slices = values.map((v, h) => `<path d="${arc(cx, cy, 34, 34 + 86 * Math.sqrt(v / max), (h / 24) * Math.PI * 2 + 0.012, ((h + 1) / 24) * Math.PI * 2 - 0.012)}" fill="${PALETTE[0]}"${attr(`${h}:00–${h + 1}:00 · ${f1(v)} ${unit}`)}/>`).join('');
  const marks = [0, 6, 12, 18].map((h) => { const [x, y] = polar(cx, cy, 136, (h / 24) * Math.PI * 2); return `<text x="${x}" y="${y + 4}" text-anchor="middle" class="ch-axis">${h}:00</text>`; }).join('');
  return `<svg viewBox="0 0 300 300" direction="ltr" class="ch-svg ch-clock" role="img"><circle cx="${cx}" cy="${cy}" r="120" class="ch-grid"/><circle cx="${cx}" cy="${cy}" r="77" class="ch-grid"/>${slices}${marks}</svg>`;
}

// עמודות מקובצות עם קו סטיית תקן (errors). null = לא נדגם
export function bars(xs, series, { digits = 1, unit = '', wide = false } = {}) {
  // בטלפון ציור צר יותר, כדי שהכיתוב לא יוקטן
  const narrow = globalThis.innerWidth < 600;
  const W = wide ? 900 : narrow ? 360 : 560, H = 250, L = 38, B = 24, T = 10, R = 4;
  const max = Math.max(0.001, ...series.flatMap((s) => s.values.map((v, i) => (v === null ? 0 : v + (s.errors?.[i] || 0))))) * 1.05;
  const y = (v) => T + (1 - v / max) * (H - T - B), slot = (W - L - R) / xs.length, w = Math.min(26, (slot * 0.8) / series.length);
  const fmt = (v) => v.toLocaleString('en-US', { maximumFractionDigits: digits });
  const raw = max / 4, mag = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 5, 10].map((k) => k * mag).find((k) => k >= raw);
  let grid = '';
  for (let k = 0; k * step <= max; k++) grid += `<line x1="${L}" x2="${W - R}" y1="${y(k * step)}" y2="${y(k * step)}" class="ch-grid"/><text x="${L - 6}" y="${y(k * step) + 4}" text-anchor="end" class="ch-axis">${+(k * step).toFixed(3)}</text>`;
  const every = xs.length > (narrow ? 7 : 9) && !wide ? 2 : 1;
  const body = xs.map((x, i) => {
    const x0 = L + slot * i + (slot - w * series.length) / 2;
    const cols = series.map((s, k) => {
      const v = s.values[i];
      if (v === null) return '';
      const err = s.errors?.[i] || 0, cx = x0 + w * k + w / 2;
      return `<rect x="${x0 + w * k + 1}" y="${y(v)}" width="${Math.max(2, w - 2)}" height="${Math.max(0, y(0) - y(v))}" rx="2" fill="${s.color}"${attr(`${s.name} · ${x}: ${fmt(v)}${unit}${err ? ` ±${fmt(err)}` : ''}`)}/>${err ? `<line x1="${cx}" x2="${cx}" y1="${y(v + err)}" y2="${y(Math.max(0, v - err))}" stroke="#40565e" stroke-width="1.2" pointer-events="none"/>` : ''}`;
    }).join('');
    return cols + ((xs.length - 1 - i) % every ? '' : `<text x="${L + slot * (i + 0.5)}" y="${H - 6}" text-anchor="middle" class="ch-axis">${esc(x)}</text>`);
  }).join('');
  return `<div class="${wide ? 'ch-wide' : ''}"><svg viewBox="0 0 ${W} ${H}" direction="ltr" class="ch-svg" role="img">${grid}${body}</svg></div>${legend(series.map((s) => ({ label: s.name, color: s.color })))}`;
}

// פיזור נקודות (בלי צירים מספריים): path = מסלול לפי הסדר, tags = שמות קבוצות
export function scatter(points, { path = [], tags = [] } = {}) {
  const W = 560, H = 440, P = 24;
  const span = (k) => [Math.min(...points.map((p) => p[k])), Math.max(...points.map((p) => p[k]))];
  const [x0, x1] = span('x'), [y0, y1] = span('y');
  const sx = (v) => P + ((v - x0) / (x1 - x0 || 1)) * (W - 2 * P), sy = (v) => H - P - ((v - y0) / (y1 - y0 || 1)) * (H - 2 * P);
  const dots = points.map((p) => `<circle cx="${sx(p.x)}" cy="${sy(p.y)}" r="${p.dim ? 4 : 6}" fill="${p.hollow ? '#fff' : p.color}" stroke="${p.hollow ? p.color : '#fff'}" stroke-width="${p.hollow ? 2.5 : 1.5}" opacity="${p.dim ? 0.18 : 1}"${attr(p.tip)}/>${p.label ? `<text x="${sx(p.x) + 8}" y="${sy(p.y) - 6}" class="ch-axis">${esc(p.label)}</text>` : ''}`).join('');
  const line = path.length > 1 ? `<polyline points="${path.map(([a, b]) => `${sx(a)},${sy(b)}`).join(' ')}" fill="none" stroke="#40565e" stroke-width="1.5"/>` : '';
  // שמות שנופלים זה על זה מוזזים מטה
  const placed = [];
  const spots = tags.map((g) => ({ text: g.text, x: sx(g.x), y: sy(g.y) })).sort((a, b) => a.y - b.y);
  spots.forEach((g) => { placed.forEach((o) => { if (Math.abs(o.x - g.x) < 90 && Math.abs(o.y - g.y) < 20) g.y = o.y + 20; }); placed.push(g); });
  const names = spots.map((g) => `<text x="${g.x}" y="${g.y}" text-anchor="middle" class="ch-tag">${esc(g.text)}</text>`).join('');
  return `<svg viewBox="0 0 ${W} ${H}" direction="ltr" class="ch-svg" role="img"><rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="10" fill="none" class="ch-grid"/>${line}${dots}${names}</svg>`;
}
