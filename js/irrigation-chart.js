// התרשימים של כלי ההשקיה. כל פונקציה מקבלת נתונים ומחזירה SVG כטקסט. הצבעים, הלחיצות והמצב נקבעים ב-irrigation.js
// הכיוון הולך עם השפה: בעברית ובערבית המים זורמים מימין לשמאל.
import { esc } from './own-common.js';

// רוחב של שם מודגש, כדי שהמספר יתחיל אחריו בלי להתערבב איתו בעברית
const pen = document.createElement('canvas').getContext('2d');
const wide = (s) => { pen.font = `700 12.5px ${getComputedStyle(document.body).fontFamily}`; return pen.measureText(s).width; };
const num = (n) => Number(n.toFixed(1));
const short = (s, max) => (s.length > max ? `${s.slice(0, max - 1)}…` : s);
// ציר אחד שמתחיל בצד שבו מתחילים לקרוא
const frame = (W, rtl) => ({
  x: (v) => num(rtl ? W - v : v),
  box: (x, y, w, h, more = '') => `<rect x="${num(rtl ? W - x - w : x)}" y="${num(y)}" width="${num(w)}" height="${num(h)}" ${more}/>`,
  text: (x, y, s, more = '') => `<text x="${num(rtl ? W - x : x)}" y="${num(y)}" direction="${rtl ? 'rtl' : 'ltr'}" ${more}>${esc(s)}</text>`,
});
const open = (W, H, label) => `<svg class="ic" viewBox="0 0 ${num(W)} ${num(H)}" width="${num(W)}" height="${num(H)}" role="img" aria-label="${esc(label)}" direction="ltr">`;
const act = (a) => (a ? Object.entries(a).map(([k, v]) => `data-${k}="${esc(v)}"`).join(' ') + ' tabindex="0" role="button"' : '');

// תרשים זרימה. cols: עמודות של { id, label, sub, color, v, act }. links: { a, b, v, color }
// גובה הצומת לפי השטח, עם מינימום שמספיק לשורת טקסט
export function flow({ W, H, rtl, cols, links, label }) {
  const f = frame(W, rtl), MIN = 15, GAP = 6, BAR = 12, TOP = 8, END = Math.max(W < 700 ? 118 : 165, ...cols.at(-1).map((n) => BAR + 20 + wide(short(n.label, 21)) + (n.sub ? wide(n.sub) : 0)));
  const h = Math.max(H, ...cols.map((c) => c.length * (MIN + GAP + 2))) - TOP * 2, at = new Map();
  cols.forEach((c, i) => {
    const total = c.reduce((s, n) => s + n.v, 0) || 1, k = (h - (c.length - 1) * GAP - c.length * MIN) / total;
    let y = TOP;
    c.forEach((n, order) => { const size = MIN + n.v * k; at.set(n.id, { ...n, x: 4 + (i * (W - END - BAR)) / (cols.length - 1), y, h: size, order, out: 0, into: 0 }); y += size + GAP; });
  });
  const sum = (id, side) => links.filter((l) => l[side] === id).reduce((s, l) => s + l.v, 0);
  const sorted = [...links].sort((p, q) => at.get(p.a).order - at.get(q.a).order || at.get(p.b).order - at.get(q.b).order);
  sorted.forEach((l) => { const a = at.get(l.a), w = (a.h * l.v) / sum(l.a, 'a'); l.y1 = a.y + a.out; l.w1 = w; a.out += w; });
  sorted.forEach((l) => { const b = at.get(l.b), w = (b.h * l.v) / sum(l.b, 'b'); l.y2 = b.y + b.into; l.w2 = w; b.into += w; });
  const ribbon = (l) => {
    const x1 = at.get(l.a).x + BAR, x2 = at.get(l.b).x, m = (x1 + x2) / 2, X = f.x, n = num;
    return `<path class="ic-link" data-a="${esc(l.a)}" data-b="${esc(l.b)}" fill="${l.color}" d="M${X(x1)} ${n(l.y1)}C${X(m)} ${n(l.y1)} ${X(m)} ${n(l.y2)} ${X(x2)} ${n(l.y2)}V${n(l.y2 + l.w2)}C${X(m)} ${n(l.y2 + l.w2)} ${X(m)} ${n(l.y1 + l.w1)} ${X(x1)} ${n(l.y1 + l.w1)}Z"><title>${esc(l.tip || '')}</title></path>`;
  };
  const node = (n) => `<g class="ic-node" data-n="${esc(n.id)}" ${act(n.act)}><title>${esc(`${n.label} · ${n.sub}`)}</title>${f.box(n.x, n.y, BAR, n.h, `rx="3" fill="${n.color}"`)}${f.text(n.x + BAR + 5, n.y + n.h / 2 + 4, short(n.label, 21), 'class="ic-name"')}${n.sub ? f.text(n.x + BAR + 11 + wide(short(n.label, 21)), n.y + n.h / 2 + 4, n.sub, 'class="ic-sub ic-halo"') : ''}</g>`;
  return `${open(W, h + TOP * 2, label)}${links.map(ribbon).join('')}${[...at.values()].map(node).join('')}</svg>`;
}

// הצורה האמיתית של שטח, מוקטנת לתוך ריבוע
function outline(ring, cx, cy, s) {
  const X = ring.map((p) => p[0] * 93900), Y = ring.map((p) => -p[1] * 110900), x0 = Math.min(...X), y0 = Math.min(...Y), w = Math.max(...X) - x0, h = Math.max(...Y) - y0, k = s / Math.max(w, h, 0.01);
  return `M${X.map((x, i) => `${num(cx + (x - x0 - w / 2) * k)} ${num(cy + (Y[i] - y0 - h / 2) * k)}`).join('L')}Z`;
}
// עץ של ראש מערכת אחד: ראש, מגופים, וכל השטחים בצורתם
// valves: [{ name, label, sub, color, off, areas: [{ id, m2, ring, color, tip, on, off }] }]
export function headTree({ W, rtl, code, color, sub, valves, label }) {
  const f = frame(W, rtl), small = W < 700, headX = small ? 40 : 60, vx = small ? 100 : 150, vw = small ? 158 : 215, ax = vx + vw + (small ? 22 : 46), room = W - ax - 10;
  // ראש עם מעט שטחים מקבל צורות גדולות יותר
  const few = valves.reduce((n, v) => n + v.areas.length, 0) < 60 && !small ? 1.5 : 1, side = (m2) => Math.max(15 * few, Math.min(66 * few, Math.sqrt(m2) * 2.1 * few));
  let y = 12;
  const rows = valves.map((v) => {
    let x = 0, top = 0, line = 0; // אריזה של השטחים בשורות, מהגדול לקטן
    const tiles = [...v.areas].sort((a, b) => b.m2 - a.m2).map((a) => { const s = side(a.m2); if (x + s > room && x) { x = 0; top += line + 5; line = 0; } const o = { ...a, s, x, top }; x += s + 6; line = Math.max(line, s); return o; });
    const h = Math.max(40, top + line), r = { ...v, tiles, y, h }; y += h + 14; return r;
  });
  const H = Math.max(y, 150), mid = H / 2;
  return `${open(W, H, label)}
    ${rows.map((v) => { const c = v.y + Math.min(v.h, 40) / 2, m = (headX + 24 + vx) / 2; return `<path class="ic-pipe${v.off ? ' is-off' : ''}" stroke="${v.color}" d="M${f.x(headX + 24)} ${num(mid)}C${f.x(m)} ${num(mid)} ${f.x(m)} ${num(c)} ${f.x(vx)} ${num(c)}M${f.x(vx + vw)} ${num(c)}H${f.x(ax - 7)}"/>`; }).join('')}
    ${rows.map((v) => `<g class="ic-node${v.off ? ' is-off' : ''}" ${act({ valve: v.name })}><title>${esc(v.label)}</title>${f.box(vx, v.y, vw, 40, `rx="9" fill="#fff" stroke="${v.color}" stroke-width="2"`)}${f.box(vx, v.y + 8, 5, 24, `fill="${v.color}"`)}${f.text(vx + 13, v.y + 17, short(v.label, small ? 20 : 29), 'class="ic-name"')}${f.text(vx + 13, v.y + 32, v.sub, 'class="ic-sub"')}</g>
      ${v.tiles.map((a) => `<g class="ic-area${a.on ? ' is-on' : ''}${a.off || v.off ? ' is-off' : ''}" ${act({ area: a.id })}><title>${esc(a.tip)}</title><rect x="${num(f.x(ax + a.x + a.s / 2) - a.s / 2 - 2)}" y="${num(v.y + a.top - 2)}" width="${num(a.s + 4)}" height="${num(a.s + 4)}" rx="5"/><path fill="${a.color}" d="${outline(a.ring, f.x(ax + a.x + a.s / 2), v.y + a.top + a.s / 2, a.s - 3)}"/></g>`).join('')}`).join('')}
    <circle ${act({ head: code })} cx="${f.x(headX)}" cy="${num(mid)}" r="27" fill="${color}" stroke="#fff" stroke-width="3"/><text x="${f.x(headX)}" y="${num(mid + 5)}" text-anchor="middle" class="ic-head" pointer-events="none">${esc(code)}</text><text x="${f.x(headX)}" y="${num(mid + 45)}" text-anchor="middle" class="ic-sub" direction="${rtl ? 'rtl' : 'ltr'}">${esc(sub)}</text></svg>`;
}

// הרשת הראשית כעץ: תחנת המים, קווים, מגופים ראשיים וראשים. kids: [{ kind, id, label, sub, color, pipe, act, pipeAct, kids }]
export function network({ W, H, rtl, root, label }) {
  const f = frame(W, rtl), leaves = [];
  const walk = (n, d) => { n.d = d; if (!n.kids.length) leaves.push(n); return Math.max(d, ...n.kids.map((k) => walk(k, d + 1))); };
  const deep = walk(root, 0), ROW = Math.max(25, Math.min(34, (H - 20) / leaves.length)), END = 108, x0 = 62, step = (W - END - x0) / deep;
  leaves.forEach((n, i) => { n.y = 18 + i * ROW; });
  const place = (n) => { n.kids.forEach(place); if (n.kids.length) n.y = (n.kids[0].y + n.kids.at(-1).y) / 2; n.x = n.kind === 'head' ? W - END : x0 + n.d * step; };
  place(root);
  const all = []; const list = (n) => { all.push(n); n.kids.forEach((k) => { k.up = n; list(k); }); }; list(root);
  const pipe = (n) => { const d = `M${f.x(n.up.x)} ${num(n.up.y)}V${num(n.y)}H${f.x(n.x)}`; return `<g class="ic-main" ${act(n.pipeAct)}><title>${esc(n.pipeTip || '')}</title><path class="ic-hit" d="${d}"/><path stroke="${n.pipe}" class="ic-line${n.broken ? ' is-broken' : ''}" d="${d}"/></g>`; };
  const mark = (n) => {
    const x = f.x(n.x), y = num(n.y);
    if (n.kind === 'head') return `<g class="ic-node" ${act(n.act)}><title>${esc(`${n.label} · ${n.sub}`)}</title><circle cx="${x}" cy="${y}" r="9" fill="${n.color}" stroke="#fff" stroke-width="2"/>${f.text(n.x + 14, n.y + 4, n.label, 'class="ic-name"')}${f.text(n.x + 20 + wide(n.label), n.y + 4, n.sub, 'class="ic-sub"')}</g>`;
    if (n.kind === 'valve') return `<g class="ic-node" ${act(n.act)}><title>${esc(n.tip)}</title><rect x="${x - 9}" y="${y - 9}" width="18" height="18" fill="${n.color}" stroke="#fff" stroke-width="2.5" transform="rotate(45 ${x} ${y})"/>${f.text(n.x + 2, n.y - 17, n.label, 'text-anchor="middle" class="ic-sub ic-halo"')}</g>`;
    if (n.kind === 'line') return f.text(n.x - 4, n.y - 7, n.label, 'text-anchor="end" class="ic-name ic-halo"');
    if (n.kind === 'root') return `<circle cx="${x}" cy="${y}" r="21" fill="#1677c8"/><text x="${x}" y="${y + 7}" text-anchor="middle" font-size="19">💧</text>${f.text(n.x, n.y - 29, n.label, 'text-anchor="middle" class="ic-name ic-halo"')}`;
    return '';
  };
  // קווים בלי מים מצוירים אחרונים, כדי שיבלטו גם בקטעים משותפים
  return `${open(W, Math.max(H - 4, leaves.length * ROW + 20), label)}${all.filter((n) => n.up).sort((a, b) => !!a.broken - !!b.broken).map(pipe).join('')}${all.map(mark).join('')}</svg>`;
}
