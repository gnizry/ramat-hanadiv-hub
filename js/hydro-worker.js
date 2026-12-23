// ניתוח הידרולוגי של רשת גבהים (רץ ב-Web Worker כדי לא לתקוע את הדף):
// מילוי שקעים (priority-flood), כיוון זרימה D8, צבירת זרימה, תתי-אגנים, ואגן ניקוז לנקודה.
let W, H, cell, z, filled, down, order, count, acc;

// ערימת מינימום של מספרי תאים לפי הגובה
function heap(n) {
  const a = new Int32Array(n); let size = 0;
  const less = (i, j) => filled[i] < filled[j];
  return {
    push(v) { let i = size++; while (i) { const p = (i - 1) >> 1; if (!less(v, a[p])) break; a[i] = a[p]; i = p; } a[i] = v; },
    pop() {
      const top = a[0], v = a[--size]; let i = 0;
      for (;;) { let c = 2 * i + 1; if (c >= size) break; if (c + 1 < size && less(a[c + 1], a[c])) c++; if (!less(a[c], v)) break; a[i] = a[c]; i = c; }
      a[i] = v; return top;
    },
    get size() { return size; },
  };
}
const DX = [1, 1, 0, -1, -1, -1, 0, 1], DY = [0, 1, 1, 1, 0, -1, -1, -1];

function analyse() {
  const n = W * H;
  filled = Float32Array.from(z); down = new Int32Array(n).fill(-1); order = new Int32Array(n); count = 0;
  const seen = new Uint8Array(n), open = heap(n);
  const valid = (i) => !Number.isNaN(z[i]);
  // זורעים את תאי השוליים (קצה השטח או ליד תא ללא נתונים): מהם המים יוצאים
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x; if (!valid(i)) continue;
    let edge = x === 0 || y === 0 || x === W - 1 || y === H - 1;
    for (let k = 0; !edge && k < 8; k++) edge = !valid(i + DY[k] * W + DX[k]);
    if (edge) { seen[i] = 1; open.push(i); }
  }
  // ממלאים מהשוליים פנימה: כל תא "זורם" לתא שממנו הגענו אליו, או לשכן התלול ביותר שכבר טופל
  const done = new Uint8Array(n);
  while (open.size) {
    const i = open.pop(), x = i % W, y = (i / W) | 0;
    done[i] = 1; order[count++] = i;
    let best = -1, slope = 0;
    for (let k = 0; k < 8; k++) {
      const nx = x + DX[k], ny = y + DY[k]; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const j = ny * W + nx; if (!valid(j)) continue;
      if (done[j]) { const s = (filled[i] - filled[j]) / (k & 1 ? 1.4142 : 1); if (s > slope) { slope = s; best = j; } }
      else if (!seen[j]) { seen[j] = 1; if (filled[j] <= filled[i]) filled[j] = filled[i] + 0.0005; down[j] = i; open.push(j); }
    }
    if (best >= 0 && down[i] >= 0) down[i] = best;
  }
  acc = new Float32Array(n);
  for (let k = count - 1; k >= 0; k--) { const i = order[k]; acc[i] += 1; if (down[i] >= 0) acc[down[i]] += acc[i]; }
}

const xy = (i) => [i % W, (i / W) | 0];
// קווי הזרימה: תאים שצברו שטח ניקוז מעל הסף, מחולקים לקטעים בין צמתים, עם דרגת Strahler
function streams(min) {
  const n = W * H, inflow = new Uint8Array(n), strahler = new Uint8Array(n), top = new Uint8Array(n), ties = new Uint8Array(n);
  for (let k = count - 1; k >= 0; k--) {
    const i = order[k]; if (acc[i] < min) continue;
    strahler[i] = !inflow[i] ? 1 : ties[i] > 1 ? top[i] + 1 : top[i];
    const d = down[i]; if (d < 0) continue;
    inflow[d]++;
    if (strahler[i] > top[d]) { top[d] = strahler[i]; ties[d] = 1; } else if (strahler[i] === top[d]) ties[d]++;
  }
  const lines = [];
  for (let k = count - 1; k >= 0; k--) {
    let i = order[k]; if (acc[i] < min || inflow[i] === 1) continue; // מתחילים בראש זרימה או בצומת
    const cells = [xy(i)], order_ = strahler[i];
    let end = i;
    while (down[end] >= 0) { end = down[end]; cells.push(xy(end)); if (inflow[end] !== 1) break; }
    if (cells.length > 2) lines.push({ cells: cells.filter((_, j) => j % 3 === 0 || j === cells.length - 1), order: order_, area: acc[end] });
  }
  return lines;
}
// חלוקה לתתי-אגנים: כל יובל ששטחו מעל הסף מקבל מזהה, ותאים יורשים את המזהה של התא שאליו הם זורמים
function basins(min) {
  const n = W * H, big = new Uint8Array(n), id = new Int32Array(n);
  for (let k = count - 1; k >= 0; k--) { const i = order[k]; if (acc[i] >= min && down[i] >= 0 && big[down[i]] < 2) big[down[i]]++; }
  const size = [0];
  for (let k = 0; k < count; k++) {
    const i = order[k], d = down[i];
    id[i] = d < 0 ? (acc[i] >= min / 4 ? size.push(0) - 1 : 0) : acc[i] >= min && big[d] > 1 ? size.push(0) - 1 : id[d];
    size[id[i]]++;
  }
  return { id, size };
}
// אגן הניקוז של נקודה: מצמידים לתא עם הצבירה הגדולה בסביבה, ואוספים את כל מה שזורם אליו
function catchment(px, py, snap) {
  let at = -1;
  for (let y = Math.max(0, py - snap); y <= Math.min(H - 1, py + snap); y++) for (let x = Math.max(0, px - snap); x <= Math.min(W - 1, px + snap); x++) {
    const i = y * W + x; if (!Number.isNaN(z[i]) && (at < 0 || acc[i] > acc[at])) at = i;
  }
  if (at < 0) return null;
  const mask = new Uint8Array(W * H), len = new Float32Array(W * H);
  mask[at] = 1;
  let cells = 0, edge = false, far = at, lo = z[at], hi = z[at], slope = 0;
  for (let k = 0; k < count; k++) {
    const i = order[k], d = down[i];
    if (i !== at) { if (d < 0 || !mask[d]) continue; mask[i] = 1; len[i] = len[d] + (Math.abs((i % W) - (d % W)) && Math.abs(((i / W) | 0) - ((d / W) | 0)) ? 1.4142 : 1) * cell; }
    cells++;
    const [x, y] = xy(i);
    if (x <= 1 || y <= 1 || x >= W - 2 || y >= H - 2 || Number.isNaN(z[i - 2]) || Number.isNaN(z[i + 2]) || Number.isNaN(z[i - 2 * W]) || Number.isNaN(z[i + 2 * W])) edge = true;
    if (len[i] > len[far]) far = i;
    lo = Math.min(lo, z[i]); hi = Math.max(hi, z[i]);
    if (d >= 0) slope += Math.max(0, z[i] - z[d]) / cell;
  }
  const path = [];
  for (let i = far; i >= 0; i = i === at ? -1 : down[i]) path.push(xy(i));
  const after = [];
  for (let i = at; i >= 0; i = down[i]) after.push(xy(i));
  return { mask, cells, edge, outlet: xy(at), length: len[far], lo, hi, slope: (slope / cells) * 100, path: path.filter((_, j) => j % 3 === 0 || j === path.length - 1), after: after.filter((_, j) => j % 3 === 0 || j === after.length - 1) };
}

onmessage = ({ data: m }) => {
  if (m.type === 'dem') {
    ({ W, H, cell, z } = m);
    analyse();
    const depth = new Float32Array(W * H);
    for (let i = 0; i < depth.length; i++) depth[i] = filled[i] - z[i] || 0;
    postMessage({ id: m.id, depth, cells: count });
  } else if (m.type === 'terrain') {
    // רשת גסה יותר לסימולציית הגשם: ממוצע של f×f תאים
    const f = m.factor, w = Math.ceil(W / f), h = Math.ceil(H / f), sum = new Float64Array(w * h), num = new Uint16Array(w * h);
    for (let i = 0; i < W * H; i++) if (!Number.isNaN(z[i])) { const j = Math.floor(((i / W) | 0) / f) * w + Math.floor((i % W) / f); sum[j] += z[i]; num[j]++; }
    const out = new Float32Array(w * h);
    for (let j = 0; j < w * h; j++) out[j] = num[j] >= (f * f) / 3 ? sum[j] / num[j] : NaN;
    postMessage({ id: m.id, z: out, W: w, H: h });
  } else if (m.type === 'network') postMessage({ id: m.id, lines: streams(m.streamMin), basins: basins(m.basinMin) });
  else if (m.type === 'catchment') postMessage({ id: m.id, result: catchment(m.x, m.y, m.snap) });
};
