// סימולציית גשם והיקוות על רשת גבהים (Web Worker).
// בכל צעד: מוסיפים גשם, מחסרים חידור, ומזרימים מים בין תאים שכנים לפי שיפוע פני המים
// (קירוב "אינרציה מקומית", Bates ואחרים 2010). בשולי השטח המים יוצאים ולא חוזרים.
onmessage = ({ data: m }) => run(m);

async function run({ W, H, cell, z, rain, infil, hours, frames }) {
  const n = W * H, g = 9.81, nMan = 0.06;
  const h = new Float32Array(n), qx = new Float32Array(n), qy = new Float32Array(n), out = new Float32Array(n);
  const valid = new Uint8Array(n), edge = new Uint8Array(n), peak = new Uint16Array(n); // peak: עומק מרבי לתא (מ"מ)
  for (let i = 0; i < n; i++) valid[i] = Number.isNaN(z[i]) ? 0 : 1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    if (valid[i] && (x === 0 || y === 0 || x === W - 1 || y === H - 1 || !valid[i - 1] || !valid[i + 1] || !valid[i - W] || !valid[i + W])) edge[i] = 1;
  }
  const area = cell * cell, total = hours * 3600, every = total / frames;
  let t = 0, next = every, hmax = 0.01, rained = 0, soaked = 0, left = 0, leftAt = 0, tAt = 0, last = performance.now();
  // שטף על פאה בין תא i לתא j (מ"ר לשנייה, חיובי מ-i ל-j)
  // קצב החידור: אחיד (מספר) או לכל תא (מערך), במ"מ לשעה
  const rate = typeof infil === 'number' ? () => infil : (i) => infil[i];
  const flux = (q, i, j, dt) => {
    if (!valid[i] || !valid[j]) return 0;
    const zi = z[i], zj = z[j], wi = zi + h[i], wj = zj + h[j];
    const hf = (wi > wj ? wi : wj) - (zi > zj ? zi : zj);
    if (hf < 0.001) return 0;
    let v = (q - (g * hf * dt * (wj - wi)) / cell) / (1 + (g * dt * nMan * nMan * Math.abs(q)) / (hf * hf * Math.cbrt(hf)));
    const lim = hf * Math.sqrt(g * hf); // לא מהר מזרימה קריטית
    return v > lim ? lim : v < -lim ? -lim : v;
  };
  while (t < total - 1e-6) {
    const dt = Math.min(0.7 * cell / Math.sqrt(g * Math.max(hmax, 0.05)), next - t, 6);
    const r = (rain[Math.min(rain.length - 1, Math.floor(t / 3600))] || 0) / 1000 / 3600; // מ' לשנייה
    for (let i = 0; i < n; i++) {
      if (!valid[i]) continue;
      h[i] += r * dt; rained += r * dt;
      const s = Math.min(h[i], (rate(i) / 3.6e6) * dt); h[i] -= s; soaked += s;
    }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x;
      qx[i] = x < W - 1 ? flux(qx[i], i, i + 1, dt) : 0;
      qy[i] = y < H - 1 ? flux(qy[i], i, i + W, dt) : 0;
    }
    // תא לא מוציא יותר מים ממה שיש בו
    const k = dt / cell;
    for (let i = 0; i < n; i++) out[i] = ((qx[i] > 0 ? qx[i] : 0) + (qy[i] > 0 ? qy[i] : 0) + (i % W && qx[i - 1] < 0 ? -qx[i - 1] : 0) + (i >= W && qy[i - W] < 0 ? -qy[i - W] : 0)) * k;
    for (let i = 0; i < n; i++) {
      const a = qx[i], b = qy[i];
      if (a) { const s = a > 0 ? i : i + 1; if (out[s] > h[s]) qx[i] = a * (h[s] / out[s]); }
      if (b) { const s = b > 0 ? i : i + W; if (out[s] > h[s]) qy[i] = b * (h[s] / out[s]); }
    }
    hmax = 0;
    for (let i = 0; i < n; i++) {
      if (!valid[i]) continue;
      let d = h[i] + k * ((i % W ? qx[i - 1] : 0) - qx[i] + (i >= W ? qy[i - W] : 0) - qy[i]);
      if (d < 0) d = 0;
      if (edge[i]) { // יציאה מהשטח בקצב זרימה של המים בתא
        const lost = Math.min(d, (d * Math.sqrt(g * d) * dt) / cell * 0.5); d -= lost; left += lost;
      }
      h[i] = d; if (d > hmax) hmax = d;
      const mm = Math.min(65535, d * 1000); if (mm > peak[i]) peak[i] = mm;
    }
    t += dt;
    if (t >= next - 1e-6) {
      next += every;
      const depth = new Uint16Array(n);
      let stored = 0, wet = 0;
      for (let i = 0; i < n; i++) { if (!valid[i]) continue; depth[i] = Math.min(65535, h[i] * 1000); stored += h[i]; if (h[i] > 0.1) wet++; }
      postMessage({ depth, t, rain: r * 3.6e6, rained: rained * area, soaked: soaked * area, out: left * area, flow: ((left - leftAt) * area) / Math.max(1, t - tAt), stored: stored * area, wet: wet * area, hmax }, [depth.buffer]);
      leftAt = left; tAt = t;
      if (performance.now() - last > 100) { await new Promise((ok) => setTimeout(ok, 0)); last = performance.now(); }
    }
  }
  postMessage({ done: true, peak }, [peak.buffer]);
}
