// מרשת פיקסלים לשכבה וקטורית: איחוד פיקסלים סמוכים מאותה קבוצה לפוליגונים (עם חורים), וסיווג לא מונחה (k-means).

// classes: Uint8Array ברוחב W (0 = ללא קבוצה). מחזיר [{ value, pixels, rings }] כשהטבעות בפינות פיקסלים [col,row]
export function regions(classes, W, H, minPixels = 1) {
  const seen = new Uint8Array(W * H), comp = new Int32Array(W * H), out = [];
  let id = 0;
  for (let start = 0; start < W * H; start++) {
    const value = classes[start];
    if (!value || seen[start]) continue;
    id++;
    const stack = [start], cells = [];
    seen[start] = 1;
    while (stack.length) {
      const i = stack.pop(), c = i % W, r = (i - c) / W;
      cells.push(i); comp[i] = id;
      for (const j of [c > 0 ? i - 1 : -1, c < W - 1 ? i + 1 : -1, r > 0 ? i - W : -1, r < H - 1 ? i + W : -1]) if (j >= 0 && !seen[j] && classes[j] === value) { seen[j] = 1; stack.push(j); }
    }
    if (cells.length >= minPixels) out.push({ value, pixels: cells.length, rings: outline(cells, comp, id, W, H) });
  }
  return out;
}

// צלעות הגבול של אזור, מחוברות לטבעות. כיוון: הטבעת החיצונית עם שטח חיובי (בקואורדינטות שורה/עמודה), חורים שלילי
function outline(cells, comp, id, W, H) {
  const inside = (c, r) => c >= 0 && r >= 0 && c < W && r < H && comp[r * W + c] === id;
  const from = new Map(); // נקודת התחלה -> צלעות יוצאות
  const add = (x1, y1, x2, y2) => { const k = y1 * (W + 1) + x1; if (!from.has(k)) from.set(k, []); from.get(k).push([x1, y1, x2, y2]); };
  for (const i of cells) {
    const c = i % W, r = (i - c) / W;
    if (!inside(c, r - 1)) add(c, r, c + 1, r);
    if (!inside(c + 1, r)) add(c + 1, r, c + 1, r + 1);
    if (!inside(c, r + 1)) add(c + 1, r + 1, c, r + 1);
    if (!inside(c - 1, r)) add(c, r + 1, c, r);
  }
  const rings = [];
  for (const list of from.values()) {
    while (list.length) {
      let edge = list.pop();
      const ring = [[edge[0], edge[1]]];
      const sx = edge[0], sy = edge[1];
      while (edge[2] !== sx || edge[3] !== sy) {
        const next = from.get(edge[3] * (W + 1) + edge[2]);
        const dx = edge[2] - edge[0], dy = edge[3] - edge[1];
        // בפינה משותפת לשני פיקסלים באלכסון מעדיפים את אותה פנייה, כדי שהטבעות לא יחתכו זו את זו
        let k = next.findIndex((e) => e[2] - e[0] === dy && e[3] - e[1] === -dx);
        if (k < 0) k = 0;
        const nx = next.splice(k, 1)[0];
        if (nx[2] - nx[0] !== dx || nx[3] - nx[1] !== dy) ring.push([nx[0], nx[1]]); // רק פינות
        edge = nx;
      }
      ring.push(ring[0]);
      rings.push(ring);
    }
  }
  const area = (g) => g.reduce((s, p, i) => (i ? s + g[i - 1][0] * p[1] - p[0] * g[i - 1][1] : 0), 0) / 2;
  return rings.sort((a, b) => area(b) - area(a)); // החיצונית ראשונה
}

// k-means על כמה מדדים יחד. layers: מערך של Float32Array; px: אינדקסי הפיקסלים לסיווג
export function kmeans(layers, px, k, iterations = 14) {
  const valid = px.filter((i) => layers.every((l) => !Number.isNaN(l[i])));
  if (valid.length < k) return null;
  const sorted = [...valid].sort((a, b) => layers[0][a] - layers[0][b]);
  // מרכזים התחלתיים לפי אחוזונים של המדד הראשון: תוצאה קבועה בכל הרצה
  let centres = Array.from({ length: k }, (_, j) => layers.map((l) => l[sorted[Math.floor(((j + 0.5) / k) * sorted.length)]]));
  const labels = new Uint8Array(layers[0].length);
  for (let it = 0; it < iterations; it++) {
    const sum = centres.map(() => new Array(layers.length).fill(0)), count = new Array(k).fill(0);
    for (const i of valid) {
      let best = 0, d = Infinity;
      for (let j = 0; j < k; j++) { let s = 0; for (let n = 0; n < layers.length; n++) s += (layers[n][i] - centres[j][n]) ** 2; if (s < d) { d = s; best = j; } }
      labels[i] = best + 1; count[best]++;
      for (let n = 0; n < layers.length; n++) sum[best][n] += layers[n][i];
    }
    centres = centres.map((c, j) => (count[j] ? sum[j].map((v) => v / count[j]) : c));
  }
  return { labels, centres };
}
