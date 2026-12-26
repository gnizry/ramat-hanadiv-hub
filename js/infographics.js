// אינפוגרפיקות לדשבורדי הניטור (בהשראת התרשימים של Flourish): מרוץ, בועות, כוורת, זרימה, נהר, שושנה, וופל, דירוג, שיפוע ולוח ימים.
// כולן מחושבות מהנתונים המסוננים, ולחיצה על צורה מסננת את הדשבורד (data-pick="עמודה:ערך").
import { fromPesach } from './pesach.js';
import { esc } from './own-common.js';
import { PALETTE, OTHER, treemap } from './charts.js';

const sum = (a) => a.reduce((s, v) => s + v, 0);
const group = (list, key) => list.reduce((m, r) => { const k = key(r); (m.get(k) || m.set(k, []).get(k)).push(r); return m; }, new Map());
const short = (s, n) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const tip = (s) => ` data-tip="${esc(s)}"`;
const svg = (w, h, body, cls = '') => `<svg viewBox="0 0 ${w} ${h}" direction="ltr" class="ig-svg ${cls}" role="img">${body}</svg>`;
// עקומה חלקה דרך נקודות (להמשך מסלול: בלי M בהתחלה)
const smooth = (p) => p.slice(1).reduce((d, [x, y], i) => { const [px, py] = p[i], mx = (px + x) / 2; return `${d}C${mx} ${py} ${mx} ${y} ${x} ${y}`; }, '');
const textOn = (hex) => { const n = parseInt(hex.slice(1), 16); return ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000 > 150 ? '#14262e' : '#fff'; };

export function infographics(ctx) {
  const { t, num, value, label, F, mainAt, spAt, years, yearName, colorOf, months, monthName, yearOnly, pesach } = ctx;
  let timer = null;
  const stop = () => { clearInterval(timer); timer = null; };

  function render(host, now, { card, empty, surveysOf }) {
    stop();
    if (!now.length) { host.innerHTML = card(t('גלריית תרשימים'), empty); return; }
    const byItem = [...group(now, (r) => r.v[spAt])].map(([k, l]) => ({ k, l, v: value(l) })).filter((x) => x.v > 0).sort((a, b) => b.v - a.v);
    // צבע לכל פריט: לפי הקטגוריה הראשית שלו, ואם הפריט הוא הקטגוריה עצמה אז לפי הדירוג
    const domain = (l) => [...group(l, (r) => r.v[mainAt])].sort((a, b) => value(b[1]) - value(a[1]))[0][0];
    byItem.forEach((x, i) => { x.name = label(spAt, x.k); x.color = spAt === mainAt ? PALETTE[i] || OTHER : colorOf(domain(x.l)); });
    const colorK = new Map(byItem.map((x) => [x.k, x.color]));
    const ys = years.filter((y) => now.some((r) => r.y === y));
    const byYear = group(now, (r) => r.y);
    const what = t(F[spAt]), measure = ctx.measureName();
    const pick = (i, k) => ` data-pick="${i}:${k}"`;
    const legendMain = () => (spAt === mainAt ? '' : `<ul class="ch-legend">${[...group(now, (r) => r.v[mainAt])].sort((a, b) => value(b[1]) - value(a[1])).slice(0, 8).map(([k]) => `<li><i style="background:${colorOf(k)}"></i><span data-i18n-skip>${esc(label(mainAt, k))}</span></li>`).join('')}</ul>`);

    // --- מספרים בולטים ---
    const total = value(now), first = byItem[0];
    const bestYear = [...byYear].sort((a, b) => value(b[1]) - value(a[1]))[0];
    const half = (() => { let acc = 0, n = 0; const whole = sum(byItem.map((x) => x.v)); for (const x of byItem) { acc += x.v; n++; if (acc >= whole / 2) break; } return n; })();
    const facts = [
      [num(total), measure],
      [first.name, `${t('במקום הראשון')} · ${num((100 * first.v) / sum(byItem.map((x) => x.v)))}%`],
      [num(half), `${what}: ${t('מספיקים כדי להגיע לחצי מהסך')}`],
      [yearName(bestYear[0]), `${t('השנה הגבוהה ביותר')} · ${num(value(bestYear[1]))}`],
    ];
    const hero = `<div class="ig-facts">${facts.map(([big, small], i) => `<div style="--c:${PALETTE[i]}"><b data-i18n-skip>${esc(big)}</b><span>${esc(small)}</span></div>`).join('')}</div>`;

    // --- וופל: 100 משבצות ---
    const parts = (() => {
      const list = [...group(now, (r) => r.v[mainAt])].map(([k, l]) => ({ k, v: value(l), name: label(mainAt, k), color: colorOf(k) })).sort((a, b) => b.v - a.v);
      const top = list.slice(0, 7), rest = sum(list.slice(7).map((x) => x.v));
      if (rest) top.push({ k: null, v: rest, name: t('אחר'), color: OTHER });
      const all = sum(top.map((x) => x.v));
      top.forEach((x) => { x.share = (100 * x.v) / all; x.cells = Math.floor(x.share); });
      // השארית מתחלקת לפי השבר הגדול ביותר, כך שהסך הוא בדיוק 100
      [...top].sort((a, b) => (b.share % 1) - (a.share % 1)).slice(0, 100 - sum(top.map((x) => x.cells))).forEach((x) => x.cells++);
      return top;
    })();
    let at = 0;
    const waffle = `<div class="ig-waffle">${svg(200, 200, parts.map((p) => Array.from({ length: p.cells }, () => { const i = at++; return `<rect x="${(i % 10) * 20 + 1.5}" y="${180 - Math.floor(i / 10) * 20 + 1.5}" width="17" height="17" rx="4" fill="${p.color}"${tip(`${p.name}: ${num(p.share)}%`)}${p.k === null ? '' : pick(mainAt, p.k)}/>`; }).join('')).join(''))}
      <ul>${parts.map((p) => `<li${p.k === null ? '' : pick(mainAt, p.k)}><i style="background:${p.color}"></i><span data-i18n-skip>${esc(p.name)}</span><b>${num(p.share)}%</b></li>`).join('')}</ul></div>`;

    // --- בועות: כל עיגול בגודל הכמות, נארזים בספירלה מהמרכז ---
    const bubbles = (() => {
      const items = byItem.slice(0, 45), max = items[0].v, placed = [];
      items.forEach((x) => {
        const r = Math.max(10, 70 * Math.sqrt(x.v / max));
        for (let a = 0; ; a += 0.25) {
          const d = a * 2.2, px = d * Math.cos(a) * 1.6, py = d * Math.sin(a);
          if (placed.every((c) => Math.hypot(c.x - px, c.y - py) >= c.r + r + 2)) { placed.push({ ...x, x: px, y: py, r }); break; }
        }
      });
      const x0 = Math.min(...placed.map((c) => c.x - c.r)), x1 = Math.max(...placed.map((c) => c.x + c.r)), y0 = Math.min(...placed.map((c) => c.y - c.r)), y1 = Math.max(...placed.map((c) => c.y + c.r));
      return `<svg viewBox="${x0 - 4} ${y0 - 4} ${x1 - x0 + 8} ${y1 - y0 + 8}" class="ig-svg ig-bubbles" direction="ltr" role="img">${placed.map((c, i) => `<g${tip(`${c.name}: ${num(c.v)}`)}${pick(spAt, c.k)} style="--d:${i * 25}ms"><circle cx="${c.x}" cy="${c.y}" r="${c.r}" fill="${c.color}"/>${c.r > 24 ? `<text x="${c.x}" y="${c.y}" text-anchor="middle" fill="${textOn(c.color)}" font-size="${Math.max(9, c.r / 5)}" data-i18n-skip>${esc(short(c.name, Math.round(c.r / 3.6)))}<tspan x="${c.x}" dy="1.25em" font-weight="800">${num(c.v)}</tspan></text>` : ''}</g>`).join('')}</svg>`;
    })();

    // --- כוורת: משושים, מהמרכז החוצה לפי הדירוג ---
    const hive = (() => {
      const R = 34, items = byItem.slice(0, 61), cells = [];
      for (let q = -5; q <= 5; q++) for (let r = -5; r <= 5; r++) { const x = R * Math.sqrt(3) * (q + r / 2), y = R * 1.5 * r; if (Math.abs(q + r) <= 5) cells.push({ x, y, d: Math.hypot(x / 1.5, y) + (x > 0 ? 0.1 : 0) }); }
      cells.sort((a, b) => a.d - b.d);
      const max = items[0].v;
      const hex = (x, y) => Array.from({ length: 6 }, (_, i) => { const a = (Math.PI / 3) * i + Math.PI / 6; return `${x + (R - 1.5) * Math.cos(a)},${y + (R - 1.5) * Math.sin(a)}`; }).join(' ');
      const used = items.map((x, i) => ({ ...x, ...cells[i] }));
      const bx = Math.max(...used.map((c) => Math.abs(c.x))) + R, by = Math.max(...used.map((c) => Math.abs(c.y))) + R;
      return `<svg viewBox="${-bx} ${-by} ${2 * bx} ${2 * by}" class="ig-svg ig-hive" direction="ltr" role="img">${used.map((c) => { const op = 0.28 + 0.72 * Math.sqrt(c.v / max); return `<g${tip(`${c.name}: ${num(c.v)}`)}${pick(spAt, c.k)}><polygon points="${hex(c.x, c.y)}" fill="${c.color}" fill-opacity="${op.toFixed(2)}"/><text x="${c.x}" y="${c.y - 2}" text-anchor="middle" fill="${op > 0.65 ? textOn(c.color) : '#14262e'}" data-i18n-skip>${esc(short(c.name, 11))}</text><text x="${c.x}" y="${c.y + 11}" text-anchor="middle" font-weight="800" fill="${op > 0.65 ? textOn(c.color) : '#14262e'}">${num(c.v)}</text></g>`; }).join('')}</svg>`;
    })();

    // --- זרימה (Sankey): מהקטגוריה הראשית אל הפריטים ---
    const toAt = spAt !== mainAt ? spAt : F.findIndex((_, i) => i !== mainAt && new Set(now.map((r) => r.v[i])).size > 1);
    const flow = toAt < 0 ? '' : (() => {
      const top = (i, n) => [...group(now, (r) => r.v[i])].sort((a, b) => value(b[1]) - value(a[1])).slice(0, n).map(([k]) => k);
      const left = top(mainAt, spAt === mainAt ? 10 : 6), right = top(toAt, 12);
      const links = [];
      left.forEach((a) => right.forEach((b) => { const l = now.filter((r) => r.v[mainAt] === a && r.v[toAt] === b); if (l.length) links.push({ a, b, v: value(l) }); }));
      if (!links.length) return '';
      const H = 420, W = 800, gap = 6, size = (side, k) => sum(links.filter((l) => l[side] === k).map((l) => l.v));
      const all = sum(links.map((l) => l.v)), scale = (H - gap * Math.max(left.length, right.length)) / all;
      const stack = (keys, side) => { let y = 0; return new Map(keys.map((k) => { const node = { y, h: size(side, k) * scale, used: 0 }; y += node.h + gap; return [k, node]; })); };
      const L = stack(left, 'a'), R = stack(right, 'b');
      const paths = links.sort((x, y) => left.indexOf(x.a) - left.indexOf(y.a) || right.indexOf(x.b) - right.indexOf(y.b)).map((l) => {
        const a = L.get(l.a), b = R.get(l.b), h = l.v * scale, y1 = a.y + a.used, y2 = b.y + b.used;
        a.used += h; b.used += h;
        return `<path d="M170 ${y1}${smooth([[170, y1], [630, y2]])}L630 ${y2 + h}${smooth([[630, y2 + h], [170, y1 + h]])}Z" fill="${colorOf(l.a)}" fill-opacity=".38"${tip(`${label(mainAt, l.a)} ← ${label(toAt, l.b)}: ${num(l.v)}`)}/>`;
      }).join('');
      const nodes = (map, i, x, tx, anchor, color) => [...map].map(([k, n]) => `<g${pick(i, k)}${tip(`${label(i, k)}: ${num(n.h / scale)}`)}><rect x="${x}" y="${n.y}" width="12" height="${Math.max(1, n.h)}" rx="3" fill="${color(k)}"/><text x="${tx}" y="${n.y + n.h / 2 + 4}" text-anchor="${anchor}" data-i18n-skip>${esc(short(label(i, k), 24))}</text></g>`).join('');
      return svg(W, H, paths + nodes(L, mainAt, 158, 150, 'end', colorOf) + nodes(R, toAt, 630, 650, 'start', (k) => (toAt === spAt ? colorK.get(k) : '#33474f')), 'ig-flow');
    })();

    // --- נהר: כמה היה מכל פריט בכל שנה ---
    const river = ys.length < 3 ? '' : (() => {
      const items = byItem.slice(0, 8);
      const data = items.map((x) => { const g = group(x.l, (r) => r.y); return ys.map((y) => { const v = g.has(y) ? value(g.get(y)) : 0; return ctx.perDay() ? v / (surveysOf(y) || 1) : v; }); });
      const totals = ys.map((_, i) => sum(data.map((d) => d[i]))), max = Math.max(...totals, 1e-9);
      const W = 800, H = 320, x = (i) => 30 + (i * (W - 60)) / (ys.length - 1);
      let base = totals.map((v) => H / 2 - (v / max) * (H / 2 - 24) - 8);
      const layers = items.map((item, k) => {
        const upper = base.map((y, i) => [x(i), y]);
        base = base.map((y, i) => y + (data[k][i] / max) * (H - 48));
        const lower = base.map((y, i) => [x(i), y]).reverse();
        return `<path d="M${upper[0][0]} ${upper[0][1]}${smooth(upper)}L${lower[0][0]} ${lower[0][1]}${smooth(lower)}Z" fill="${PALETTE[k]}" stroke="#fff" stroke-width="1"${tip(`${item.name}: ${num(sum(data[k]), ctx.perDay() ? 1 : 0)}`)}${pick(spAt, item.k)}/>`;
      }).join('');
      return svg(W, H, layers + ys.map((y, i) => `<text x="${x(i)}" y="${H - 4}" text-anchor="middle" class="ch-axis">${yearName(y)}</text>`).join(''))
        + `<ul class="ch-legend">${items.map((i, k) => `<li><i style="background:${PALETTE[k]}"></i><span data-i18n-skip>${esc(i.name)}</span></li>`).join('')}</ul>`;
    })();

    // --- דירוג לאורך השנים (bump) ---
    const bump = ys.length < 3 ? '' : (() => {
      const items = byItem.slice(0, 8);
      const ranks = ys.map((y) => [...group(byYear.get(y), (r) => r.v[spAt])].map(([k, l]) => [k, value(l)]).filter((x) => x[1] > 0).sort((a, b) => b[1] - a[1]));
      const W = 800, H = 330, rows = 10, x = (i) => 30 + (i * (W - 220)) / (ys.length - 1), y = (n) => 20 + (n * (H - 50)) / (rows - 1);
      const lines = items.map((item, k) => {
        const pts = ys.map((_, i) => { const n = ranks[i].findIndex((r) => r[0] === item.k); return n < 0 ? null : [x(i), y(Math.min(n, rows - 1)), n + 1, ranks[i][n][1]]; });
        const known = pts.filter(Boolean), last = pts.at(-1);
        return `<g class="ig-line"${pick(spAt, item.k)}>${known.length > 1 ? `<path d="M${known[0][0]} ${known[0][1]}${smooth(known)}" fill="none" stroke="${PALETTE[k]}" stroke-width="5" stroke-linecap="round"/>` : ''}${pts.map((p, i) => (p ? `<g${tip(`${item.name} · ${yearName(ys[i])}: ${t('מקום')} ${p[2]} · ${num(p[3])}`)}><circle cx="${p[0]}" cy="${p[1]}" r="11" fill="#fff" stroke="${PALETTE[k]}" stroke-width="3"/><text x="${p[0]}" y="${p[1] + 4}" text-anchor="middle" font-weight="800">${p[2]}</text></g>` : '')).join('')}${last && last[2] <= rows ? `<text x="${last[0] + 18}" y="${last[1] + 4}" data-i18n-skip>${esc(short(item.name, 22))}</text>` : ''}</g>`;
      }).join('');
      return svg(W, H, lines + ys.map((yy, i) => `<text x="${x(i)}" y="${H - 4}" text-anchor="middle" class="ch-axis">${yearName(yy)}</text>`).join(''), 'ig-bump')
        + `<ul class="ch-legend">${items.map((i, k) => `<li><i style="background:${PALETTE[k]}"></i><span data-i18n-skip>${esc(i.name)}</span></li>`).join('')}</ul>`;
    })();

    // --- שיפוע: שלוש השנים הראשונות מול שלוש האחרונות ---
    const slope = ys.length < 4 ? '' : (() => {
      const k = Math.min(3, Math.floor(ys.length / 2)), a = ys.slice(0, k), b = ys.slice(-k);
      // בסקר שנתי (עשבוניים) מספר החלקות משתנה בין השנים, ולכן משווים אחוז מכלל ההופעות
      const inP = (l, period) => value(l.filter((r) => period.includes(r.y)));
      const avg = (l, period) => (yearOnly ? (100 * inP(l, period)) / (inP(now, period) || 1) : inP(l, period) / (sum(period.map((y) => surveysOf(y))) || 1));
      const items = byItem.slice(0, 12).map((x) => ({ ...x, a: avg(x.l, a), b: avg(x.l, b) }));
      const max = Math.max(...items.flatMap((x) => [x.a, x.b]), 1e-9), H = 420, y = (v) => 40 + (1 - Math.sqrt(v / max)) * (H - 60);
      // מרווח בין תוויות כדי שלא יעלו זו על זו
      const spread = (side) => { let prev = -99; return new Map([...items].sort((p, q) => q[side] - p[side]).map((x) => { prev = Math.max(y(x[side]), prev + 16); return [x.k, prev]; })); };
      const la = spread('a'), lb = spread('b');
      const span = (p) => (p.length > 1 ? `${yearName(p[0])}–${yearName(p.at(-1))}` : yearName(p[0]));
      return svg(800, Math.max(H, ...la.values(), ...lb.values()) + 12, `<text x="250" y="18" text-anchor="middle" font-weight="800">${span(a)}</text><text x="550" y="18" text-anchor="middle" font-weight="800">${span(b)}</text>${items.map((x) => {
        const up = x.b >= x.a, c = up ? '#008a5a' : '#c0392b', f = (v) => `${num(v, 1)}${yearOnly ? '%' : ''}`;
        return `<g class="ig-line"${pick(spAt, x.k)}${tip(`${x.name}: ${f(x.a)} → ${f(x.b)}`)}><line x1="250" y1="${y(x.a)}" x2="550" y2="${y(x.b)}" stroke="${c}" stroke-width="2.5"/><circle cx="250" cy="${y(x.a)}" r="5" fill="${c}"/><circle cx="550" cy="${y(x.b)}" r="5" fill="${c}"/><text x="240" y="${la.get(x.k) + 4}" text-anchor="end" data-i18n-skip>${esc(short(x.name, 24))} ${f(x.a)}</text><text x="560" y="${lb.get(x.k) + 4}" data-i18n-skip>${f(x.b)} ${esc(short(x.name, 24))}</text></g>`;
      }).join('')}`, 'ig-slope');
    })();

    // --- שושנה (Nightingale): שנה קטנה לכל שנה, פלח לכל חודש ---
    const rose = yearOnly || pesach ? '' : (() => {
      const cells = ys.map((y) => months.map((m) => { const l = byYear.get(y).filter((r) => r.m === m); const days = surveysOf(y, m); return days ? { v: value(l) / days, l, days } : null; }));
      const max = Math.max(...cells.flat().map((c) => c?.v || 0), 1e-9);
      const wedge = (i, r) => { const a0 = (i / 12) * 2 * Math.PI, a1 = ((i + 1) / 12) * 2 * Math.PI; return `M80 80L${80 + r * Math.sin(a0)} ${80 - r * Math.cos(a0)}A${r} ${r} 0 0 1 ${80 + r * Math.sin(a1)} ${80 - r * Math.cos(a1)}Z`; };
      return `<div class="ig-multiples">${ys.map((y, j) => `<figure>${svg(160, 160, `<circle cx="80" cy="80" r="62" class="ch-grid" fill="none"/>${cells[j].map((c, i) => `${c && c.v ? `<path d="${wedge(i, 62 * Math.sqrt(c.v / max))}" fill="${PALETTE[Math.floor((months[i] % 12) / 3)]}" stroke="#fff"${tip(`${monthName(months[i])} ${yearName(y)}: ${num(c.v, 1)} ${t('ליום סקר')}`)}/>` : ''}<text x="${80 + 72 * Math.sin(((i + 0.5) / 12) * 2 * Math.PI)}" y="${83 - 72 * Math.cos(((i + 0.5) / 12) * 2 * Math.PI)}" text-anchor="middle" class="ig-tiny">${months[i]}</text>`).join('')}`)}<figcaption>${yearName(y)}</figcaption></figure>`).join('')}</div>`;
    })();

    // --- לוח ימי הסקר: נקודה לכל יום, לאורך השנה ---
    const calendar = yearOnly || pesach ? '' : (() => {
      const days = [...group(now, (r) => r.d)].map(([d, l]) => ({ d, y: l[0].y, v: value(l) }));
      const max = Math.max(...days.map((x) => x.v), 1), W = 800, H = 26 * ys.length + 24;
      const pos = (d) => { const m = months.indexOf(Number(d.slice(5, 7))); return 60 + ((m + (Number(d.slice(8)) - 1) / 31) * (W - 70)) / 12; };
      return svg(W, H, ys.map((y, i) => `<line x1="60" x2="${W - 10}" y1="${14 + 26 * i}" y2="${14 + 26 * i}" class="ch-grid"/><text x="50" y="${18 + 26 * i}" text-anchor="end" class="ch-axis">${yearName(y)}</text>`).join('')
        + days.map((x) => `<circle cx="${pos(x.d)}" cy="${14 + 26 * ys.indexOf(x.y)}" r="${(3 + 9 * Math.sqrt(x.v / max)).toFixed(1)}" fill="#0e6b87" fill-opacity=".55"${tip(`${x.d.split('-').reverse().join('.')}: ${num(x.v)}`)}/>`).join('')
        + months.map((m, i) => `<text x="${60 + ((i + 0.5) * (W - 70)) / 12}" y="${H - 4}" text-anchor="middle" class="ch-axis">${esc(monthName(m))}</text>`).join(''), 'ig-cal');
    })();

    // --- מפת עץ: שטח המלבן לפי הכמות ---
    const tree = byItem.length < 3 ? '' : treemap(byItem.slice(0, 30).map((x) => ({ label: x.name, value: x.v, color: x.color, note: num(x.v), attrs: `data-pick="${spAt}:${x.k}"` })));

    // --- כפולות קטנות: לכל פריט גרף משלו לאורך השנים ---
    const trends = ys.length < 3 ? '' : `<div class="ig-small">${byItem.slice(0, 24).map((x) => {
      const g = group(x.l, (r) => r.y), vals = ys.map((y) => { const v = g.has(y) ? value(g.get(y)) : 0; return ctx.perDay() ? v / (surveysOf(y) || 1) : v; });
      const max = Math.max(...vals, 1e-9), pts = vals.map((v, i) => [4 + (i * 192) / (ys.length - 1), 58 - (v / max) * 50]);
      return `<figure data-pick="${spAt}:${x.k}"><figcaption data-i18n-skip>${esc(x.name)}</figcaption>${svg(200, 62, `<path d="M4 60L${pts[0][0]} ${pts[0][1]}${smooth(pts)}L196 60Z" fill="${x.color}" fill-opacity=".25"/><path d="M${pts[0][0]} ${pts[0][1]}${smooth(pts)}" fill="none" stroke="${x.color}" stroke-width="2.5"/>${pts.map((q, i) => `<circle cx="${q[0]}" cy="${q[1]}" r="3.5" fill="${x.color}"${tip(`${x.name} · ${yearName(ys[i])}: ${num(vals[i], ctx.perDay() ? 1 : 0)}`)}/>`).join('')}`)}<small>${esc(yearName(ys[0]))} – ${esc(yearName(ys.at(-1)))} · ${num(x.v)}</small></figure>`;
    }).join('')}</div>`;

    // --- מטריצה: שורה לכל פריט ועמודה לכל שנה או חודש, עיגול לפי הכמות ---
    const matrix = (items, cols, colName, of) => {
      const data = items.map((x) => { const g = group(x.l, of); return cols.map((c) => (g.has(c) ? value(g.get(c)) : 0)); });
      const W = 800, lab = 190, step = (W - lab - 10) / cols.length, row = 26, H = items.length * row + 26;
      return svg(W, H, items.map((x, j) => {
        const max = Math.max(...data[j], 1), y = 14 + j * row;
        return `<g${pick(spAt, x.k)}><line x1="${lab}" x2="${W - 10}" y1="${y}" y2="${y}" class="ch-grid"/><text x="${lab - 10}" y="${y + 4}" text-anchor="end" data-i18n-skip>${esc(short(x.name, 26))}</text>${data[j].map((v, i) => (v ? `<circle cx="${lab + (i + 0.5) * step}" cy="${y}" r="${(3 + 8.5 * Math.sqrt(v / max)).toFixed(1)}" fill="${x.color}"${tip(`${x.name} · ${colName(cols[i])}: ${num(v)}`)}/>` : '')).join('')}</g>`;
      }).join('') + cols.map((c, i) => `<text x="${lab + (i + 0.5) * step}" y="${H - 4}" text-anchor="middle" class="ch-axis">${esc(colName(c))}</text>`).join(''), 'ig-matrix');
    };
    const presence = ys.length < 3 || byItem.length < 2 ? '' : matrix(byItem.slice(0, 40), ys, yearName, (r) => r.y);
    const punch = yearOnly || pesach || months.length < 3 || byItem.length < 2 ? '' : matrix(byItem.slice(0, 20), months, monthName, (r) => r.m);

    // --- מרימקו: רוחב העמודה לפי הסך בשנה, והחלוקה שבתוכה לפי הקטגוריה הראשית ---
    const mekko = ys.length < 2 ? '' : (() => {
      const cats = [...group(now, (r) => r.v[mainAt])].sort((a, b) => value(b[1]) - value(a[1])).slice(0, 8).map(([k]) => k);
      const cols = ys.map((y) => { const g = group(byYear.get(y), (r) => r.v[mainAt]); const v = cats.map((k) => (g.has(k) ? value(g.get(k)) : 0)); v.push(Math.max(0, value(byYear.get(y)) - sum(v))); return { y, v, all: sum(v) }; });
      const all = sum(cols.map((c) => c.all)) || 1, W = 800, H = 340;
      let x = 0;
      return svg(W, H, cols.map((c) => {
        const w = (c.all / all) * W, x0 = x; x += w; let top = 0;
        return c.v.map((v, i) => { if (!v) return ''; const h = (v / c.all) * (H - 40), y = 4 + top; top += h; const k = cats[i]; const name = i < cats.length ? label(mainAt, k) : t('אחר'); return `<rect x="${x0 + 1}" y="${y}" width="${Math.max(1, w - 2)}" height="${Math.max(0, h - 1)}" fill="${i < cats.length ? colorOf(k) : OTHER}"${tip(`${yearName(c.y)} · ${name}: ${num(v)} (${num((100 * v) / c.all)}%)`)}${i < cats.length ? pick(mainAt, k) : ''}/>`; }).join('')
          + (w > 26 ? `<text x="${x0 + w / 2}" y="${H - 18}" text-anchor="middle" class="ch-axis">${yearName(c.y)}</text><text x="${x0 + w / 2}" y="${H - 4}" text-anchor="middle" class="ig-tiny">${num(c.all)}</text>` : '');
      }).join(''), 'ig-mekko') + `<ul class="ch-legend">${cats.map((k) => `<li><i style="background:${colorOf(k)}"></i><span data-i18n-skip>${esc(label(mainAt, k))}</span></li>`).join('')}</ul>`;
    })();

    // --- מעגל עמודות: עשרים הנפוצים סביב מעגל ---
    const radial = byItem.length < 6 ? '' : (() => {
      const items = byItem.slice(0, 20), max = items[0].v, n = items.length, C = 300;
      return svg(600, 600, items.map((x, i) => {
        const a0 = (i / n) * 2 * Math.PI + 0.012, a1 = ((i + 1) / n) * 2 * Math.PI - 0.012, mid = (a0 + a1) / 2, r0 = 62, r1 = r0 + 12 + 118 * (x.v / max);
        const at = (r, a) => `${C + r * Math.sin(a)} ${C - r * Math.cos(a)}`;
        const deg = (mid * 180) / Math.PI - 90, flip = mid > Math.PI;
        return `<g${pick(spAt, x.k)}${tip(`${x.name}: ${num(x.v)}`)}><path d="M${at(r0, a0)}L${at(r1, a0)}A${r1} ${r1} 0 0 1 ${at(r1, a1)}L${at(r0, a1)}A${r0} ${r0} 0 0 0 ${at(r0, a0)}Z" fill="${x.color}"/><text transform="translate(${at(r1 + 6, mid)}) rotate(${flip ? deg + 180 : deg})" text-anchor="${flip ? 'end' : 'start'}" dy="4" data-i18n-skip>${esc(short(x.name, 15))}</text></g>`;
      }).join('') + `<text x="${C}" y="${C}" text-anchor="middle" font-size="26" font-weight="800">${num(total)}</text><text x="${C}" y="${C + 18}" text-anchor="middle">${esc(measure)}</text>`, 'ig-radial');
    })();

    // --- עלייה וירידה משנה לשנה ---
    const change = ys.length < 3 ? '' : (() => {
      const vals = ys.map((y) => { const v = value(byYear.get(y)); return ctx.perDay() || (!yearOnly && surveysOf(y)) ? v / (surveysOf(y) || 1) : v; });
      const diff = vals.slice(1).map((v, i) => ({ y: ys[i + 1], d: vals[i] ? (100 * (v - vals[i])) / vals[i] : 0, v }));
      const max = Math.max(...diff.map((x) => Math.abs(x.d)), 1), W = 800, H = 260, step = (W - 20) / diff.length, mid = H / 2 - 8, k = (H / 2 - 40) / max;
      return svg(W, H, `<line x1="10" x2="${W - 10}" y1="${mid}" y2="${mid}" class="ch-grid"/>` + diff.map((x, i) => {
        const h = Math.abs(x.d) * k, up = x.d >= 0, cx = 10 + (i + 0.5) * step, w = Math.min(46, step * 0.7);
        return `<g${tip(`${yearName(x.y)}: ${up ? '+' : ''}${num(x.d)}%`)}><rect x="${cx - w / 2}" y="${up ? mid - h : mid}" width="${w}" height="${Math.max(1, h)}" rx="4" fill="${up ? '#008a5a' : '#c0392b'}"/><text x="${cx}" y="${up ? mid - h - 6 : mid + h + 14}" text-anchor="middle" font-weight="800" class="ig-tiny">${up ? '+' : ''}${num(x.d)}%</text><text x="${cx}" y="${H - 4}" text-anchor="middle" class="ch-axis">${yearName(x.y)}</text></g>`;
      }).join(''));
    })();

    // --- כמה סוגים שונים נרשמו בכל שנה ---
    const variety = ys.length < 3 || byItem.length < 3 || spAt < 0 ? '' : (() => {
      const vals = ys.map((y) => new Set(byYear.get(y).map((r) => r.v[spAt])).size), max = Math.max(...vals), W = 800, H = 240, step = (W - 20) / ys.length;
      return svg(W, H, ys.map((y, i) => { const cx = 10 + (i + 0.5) * step, top = H - 30 - (vals[i] / max) * (H - 60); return `<g${tip(`${yearName(y)}: ${num(vals[i])}`)}><line x1="${cx}" x2="${cx}" y1="${H - 24}" y2="${top}" stroke="#0e6b87" stroke-width="4"/><circle cx="${cx}" cy="${top}" r="14" fill="#0e6b87"/><text x="${cx}" y="${top + 4}" text-anchor="middle" fill="#fff" font-weight="800">${num(vals[i])}</text><text x="${cx}" y="${H - 6}" text-anchor="middle" class="ch-axis">${yearName(y)}</text></g>`; }).join(''));
    })();

    // --- כל יום סקר כנקודה: פיזור הימים בכל שנה ---
    const strip = yearOnly ? '' : (() => {
      const rows = ys.map((y) => [...group(byYear.get(y), (r) => r.d)].map(([d, l]) => ({ d, v: value(l) })).sort((a, b) => a.v - b.v));
      const max = Math.max(...rows.flat().map((x) => x.v), 1), W = 800, H = 30 * ys.length + 24, x = (v) => 60 + Math.sqrt(v / max) * (W - 80);
      return svg(W, H, ys.map((y, i) => { const cy = 16 + 30 * i, med = rows[i][Math.floor(rows[i].length / 2)];
        return `<line x1="60" x2="${W - 10}" y1="${cy}" y2="${cy}" class="ch-grid"/><text x="50" y="${cy + 4}" text-anchor="end" class="ch-axis">${yearName(y)}</text>${rows[i].map((p, j) => `<circle cx="${x(p.v)}" cy="${cy + ((j % 5) - 2) * 3.5}" r="4" fill="#0e6b87" fill-opacity=".45"${tip(`${p.d.split('-').reverse().join('.')}: ${num(p.v)}`)}/>`).join('')}<rect x="${x(med.v) - 2}" y="${cy - 11}" width="4" height="22" rx="2" fill="#c0392b"${tip(`${t('חציון')} ${yearName(y)}: ${num(med.v)}`)}/>`; }).join('')
        + [0, 0.25, 0.5, 0.75, 1].map((f) => `<text x="${x(max * f * f)}" y="${H - 4}" text-anchor="middle" class="ig-tiny">${num(max * f * f)}</text>`).join(''));
    })();

    // --- ספירת פרפרים: כל שנה סביב פסח, במקום תרשימי החודשים ---
    const around = !pesach ? '' : (() => {
      const days = [...group(now, (r) => r.d)].map(([d, l]) => ({ d, y: l[0].y, n: fromPesach(d), v: value(l) })).filter((x) => x.n >= -10 && x.n <= 28);
      if (!days.length) return '';
      const max = Math.max(...days.map((x) => x.v), 1), lo = Math.min(...days.map((x) => x.n), 0), hi = Math.max(...days.map((x) => x.n), 6);
      const W = 800, H = 30 * ys.length + 26, x = (n) => 60 + ((n - lo + 0.5) / (hi - lo + 1)) * (W - 70), w = (W - 70) / (hi - lo + 1);
      return svg(W, H, `<rect x="${x(1) - w / 2}" y="0" width="${6 * w}" height="${H - 20}" fill="#f4c542" fill-opacity=".22"${tip(t('חול המועד פסח'))}/>`
        + ys.map((y, i) => `<line x1="60" x2="${W - 10}" y1="${16 + 30 * i}" y2="${16 + 30 * i}" class="ch-grid"/><text x="50" y="${20 + 30 * i}" text-anchor="end" class="ch-axis">${yearName(y)}</text>`).join('')
        + days.map((p) => `<circle cx="${x(p.n)}" cy="${16 + 30 * ys.indexOf(p.y)}" r="${(3 + 10 * Math.sqrt(p.v / max)).toFixed(1)}" fill="#0e6b87" fill-opacity=".6"${tip(`${p.d.split('-').reverse().join('.')}: ${num(p.v)}`)}/>`).join('')
        + Array.from({ length: hi - lo + 1 }, (_, i) => lo + i).filter((n) => n % 5 === 0).map((n) => `<text x="${x(n)}" y="${H - 4}" text-anchor="middle" class="ch-axis">${n}</text>`).join(''), 'ig-cal');
    })();
    // לכל מין: באיזה בית גידול חלקו גדול יותר. האחוז מחושב בתוך כל בית גידול, כדי שמספר הדיווחים בו לא יטה
    const home = !pesach ? '' : (() => {
      const h = F.indexOf('בית גידול');
      if (h < 0 || byItem.length < 2) return '';
      const places = [...group(now.filter((r) => label(h, r.v[h])), (r) => r.v[h])].sort((a, b) => value(b[1]) - value(a[1])).slice(0, 7).map(([k, l]) => ({ k, all: value(l), by: group(l, (r) => r.v[spAt]) }));
      const items = byItem.slice(0, 15);
      const share = items.map((x) => places.map((p) => (p.by.has(x.k) && p.all ? (100 * value(p.by.get(x.k))) / p.all : 0)));
      const W = 800, lab = 190, step = (W - lab - 10) / places.length, row = 26, H = items.length * row + 26;
      return svg(W, H + 28, items.map((x, j) => { const max = Math.max(...share[j], 1e-9), y = 14 + j * row;
        return `<g${pick(spAt, x.k)}><line x1="${lab}" x2="${W - 10}" y1="${y}" y2="${y}" class="ch-grid"/><text x="${lab - 10}" y="${y + 4}" text-anchor="end" data-i18n-skip>${esc(short(x.name, 26))}</text>${share[j].map((v, i) => (v ? `<circle cx="${lab + (i + 0.5) * step}" cy="${y}" r="${(3 + 8.5 * Math.sqrt(v / max)).toFixed(1)}" fill="${x.color}"${tip(`${x.name} · ${label(h, places[i].k)}: ${num(v, 1)}%`)}/>` : '')).join('')}</g>`;
      }).join('') + places.map((p, i) => { // שם ארוך של בית גידול נשבר לשורות
        const lines = t(label(h, p.k)).split(' ').reduce((l, word) => { const last = l.at(-1); if (last && `${last} ${word}`.length <= 15) l[l.length - 1] = `${last} ${word}`; else l.push(word); return l; }, []).slice(0, 3);
        const x0 = lab + (i + 0.5) * step;
        return `<text y="${H - 2}" text-anchor="middle" class="ig-tiny" data-i18n-skip>${lines.map((line, n) => `<tspan x="${x0}" ${n ? 'dy="12"' : ''}>${esc(line)}</tspan>`).join('')}</text>`;
      }).join(''), 'ig-matrix');
    })();

    const race = ys.length < 3 ? '' : `<div class="ig-race"><div class="ig-race-head"><button type="button" class="db-btn" data-race>${t('הפעלה')}</button><input type="range" min="0" max="${ys.length - 1}" value="${ys.length - 1}" aria-label="${t('שנה')}"><output></output></div><ol></ol></div>`;

    const c = (title, body, note, cls = '') => (body ? card(title, body, { note, cls: `ig-card ${cls}` }) : '');
    host.innerHTML = hero
      + c(t('מרוץ לאורך השנים'), race, t('לחצו "הפעלה" וראו מי עוקף את מי. הסכום מצטבר משנה לשנה.'))
      + `<div class="db-grid">${c(`${t('מתוך כל מאה')} · ${t(F[mainAt])}`, waffle, t('כל משבצת היא אחוז אחד.'))}${c(`${t('בועות')}: ${what}`, bubbles, t('עיגול גדול יותר: יותר. לחיצה מסננת.'))}</div>`
      + c(`${t('כוורת')}: ${what}`, hive, t('הנפוצים במרכז. צבע חזק יותר: יותר.') + '') + legendMain()
      + c(`${t('זרימה')}: ${t(F[mainAt])} ← ${toAt < 0 ? '' : t(F[toAt])}`, flow, t('פס עבה יותר: יותר. ריחוף מציג את המספר.'))
      + c(t('נהר השנים'), river, t('עובי כל שכבה הוא הכמות באותה שנה.'))
      + c(t('דירוג לאורך השנים'), bump, t('מקום 1 למעלה. קו שעולה: עלה בדירוג.'))
      + c(t('אז מול עכשיו'), slope, yearOnly ? t('החלק של כל מין מכלל ההופעות: השנים הראשונות מול האחרונות. ירוק עלה, אדום ירד.') : t('ממוצע ליום סקר: השנים הראשונות מול האחרונות. ירוק עלה, אדום ירד.'))
      + c(t('כל ספירה סביב פסח'), around, t('הספירה נערכת כל שנה באותה תקופה. 0 הוא היום הראשון של פסח, והרקע הצהוב הוא חול המועד. עיגול גדול יותר: יותר פרפרים באותו יום.'))
      + c(t('איזה פרפר מאפיין איזה בית גידול'), home, t('עיגול גדול: בבית הגידול הזה המין תופס חלק גדול יותר מהפרפרים, ביחס לשאר בתי הגידול באותה שורה.'))
      + c(t('שושנת החודשים'), rose, t('כל שושנה היא שנה וכל פלח הוא חודש. פלח ארוך: יותר ליום סקר. חודש ריק: לא נדגם או לא נמצא.'))
      + c(t('ימי הסקר על לוח השנה'), calendar, t('כל עיגול הוא יום שבו נרשמו תצפיות.'))
      + c(`${t('מפת עץ')}: ${what}`, tree, t('מלבן גדול יותר: יותר. לחיצה מסננת.'))
      + c(t('כל אחד לאורך השנים'), trends, t('לכל גרף סולם משלו, כדי לראות את הצורה גם אצל הנדירים.'))
      + c(t('מי נמצא באיזו שנה'), presence, t('עיגול ריק: לא נרשם באותה שנה. גודל העיגול ביחס לשיא של אותה שורה.'))
      + c(t('מתי בשנה רואים כל אחד'), punch, t('גודל העיגול ביחס לחודש השיא של אותה שורה.'))
      + c(t('רוחב וגובה: כל שנה והרכבה'), mekko, t('עמודה רחבה: שנה עם יותר. הצבעים מחלקים את אותה שנה.'))
      + `<div class="db-grid">${c(t('מעגל הנפוצים'), radial, t('עמודה ארוכה יותר: יותר.'))}${c(t('כמה סוגים שונים בכל שנה'), variety, t('מספר הסוגים השונים שנרשמו.'))}</div>`
      + c(t('עלייה וירידה משנה לשנה'), change, yearOnly ? t('השינוי באחוזים לעומת השנה הקודמת. ירוק עלה, אדום ירד.') : t('השינוי באחוזים בממוצע ליום סקר לעומת השנה הקודמת. ירוק עלה, אדום ירד.'))
      + c(t('ימים רגילים וימים חריגים'), strip, t('כל נקודה היא יום. ימינה: יותר באותו יום. הקו האדום הוא יום אופייני (חציון).'));

    // קפיצה מהירה בין התרשימים
    const nav = document.createElement('nav');
    nav.className = 'ig-nav';
    host.querySelectorAll('.ig-card').forEach((el) => {
      const title = el.querySelector('h2, h3')?.textContent.split(':')[0];
      if (!title) return;
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = title;
      b.addEventListener('click', () => el.scrollIntoView({ behavior: 'smooth', block: 'center' }));
      nav.append(b);
    });
    host.querySelector('.ig-facts').after(nav);

    // --- הפעלת המרוץ ---
    const box = host.querySelector('.ig-race');
    if (!box) return;
    const list = box.querySelector('ol'), range = box.querySelector('input'), out = box.querySelector('output'), button = box.querySelector('[data-race]');
    const items = byItem.slice(0, 30).map((x) => { const g = group(x.l, (r) => r.y); let acc = 0; return { ...x, at: ys.map((y) => (acc += g.has(y) ? value(g.get(y)) : 0)) }; });
    const rows = items.map((x) => {
      const li = document.createElement('li');
      li.innerHTML = `<span data-i18n-skip>${esc(x.name)}</span><i><em style="background:${x.color}"></em></i><b></b>`;
      li.dataset.pick = `${spAt}:${x.k}`;
      list.append(li);
      return li;
    });
    list.style.height = `${Math.min(12, items.length) * 28}px`;
    const frame = (i) => {
      range.value = i; out.textContent = yearName(ys[i]);
      const order = items.map((x, n) => n).sort((a, b) => items[b].at[i] - items[a].at[i]);
      const max = Math.max(items[order[0]].at[i], 1);
      order.forEach((n, place) => {
        const li = rows[n];
        li.style.transform = `translateY(${Math.min(place, 12) * 28}px)`;
        li.style.opacity = place < 12 && items[n].at[i] ? 1 : 0;
        li.querySelector('em').style.width = `${(100 * items[n].at[i]) / max}%`;
        li.querySelector('b').textContent = num(items[n].at[i]);
      });
    };
    frame(ys.length - 1);
    range.addEventListener('input', () => { stop(); button.textContent = t('הפעלה'); frame(Number(range.value)); });
    button.addEventListener('click', () => {
      if (timer) { stop(); button.textContent = t('הפעלה'); return; }
      let i = Number(range.value) >= ys.length - 1 ? 0 : Number(range.value);
      frame(i); button.textContent = t('עצירה');
      timer = setInterval(() => { if (++i >= ys.length || !box.isConnected) { stop(); button.textContent = t('הפעלה'); return; } frame(i); }, 1100);
    });
  }
  return { render, stop };
}
