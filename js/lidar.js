// קריאת ענן נקודות (LiDAR 2012) משירות הסצנה של ArcGIS Online (פורמט I3S) ישירות בדפדפן.
// פענוח הקואורדינטות (LEPCC) מותאם מהקוד הפתוח של Esri (github.com/Esri/lepcc, רישיון Apache 2.0).
const BASE = 'https://tiles.arcgis.com/tiles/8lB32dT1LAPsoSlg/arcgis/rest/services/RamatHanadivLidar2012/SceneServer/layers/0';
export const LIDAR_EXTENT = [34.905275, 32.509995, 34.974792, 32.580156];

async function bytes(path) {
  const r = await fetch(`${BASE}/${path}`);
  if (!r.ok) throw new Error(`lidar ${r.status}`);
  let buf = new Uint8Array(await r.arrayBuffer());
  if (buf[0] === 0x1f && buf[1] === 0x8b) buf = new Uint8Array(await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  return buf;
}

// --- LEPCC XYZ ---------------------------------------------------------------------------
export function decodeXyz(buf) {
  const v = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const f = (o) => v.getFloat64(o, true);
  const lower = [f(24), f(32), f(40)], upper = [f(48), f(56), f(64)], cw = [f(72) * 2, f(80) * 2, f(88) * 2];
  const count = v.getUint32(96, true);
  let p = 104;
  const uint = (n) => { const x = n === 1 ? v.getUint8(p) : n === 2 ? v.getUint16(p, true) : v.getUint32(p, true); p += n; return x; };
  const unstuff = (n, bits) => { // n ערכים של bits ביטים, מהביט הנמוך
    const out = new Uint32Array(n);
    let acc = 0, have = 0;
    for (let i = 0; i < n; i++) {
      while (have < bits) { acc += buf[p++] * 2 ** have; have += 8; }
      const m = 2 ** bits;
      out[i] = acc % m; acc = Math.floor(acc / m); have -= bits;
    }
    return out;
  };
  const block = () => {
    const head = buf[p++], sizeBits = head >> 6, nb = sizeBits === 0 ? 4 : 3 - sizeBits, lut = head & 32, bits = head & 31;
    const n = uint(nb);
    if (!lut) return bits ? unstuff(n, bits) : new Uint32Array(n);
    const size = buf[p++] - 1, table = unstuff(size, bits);
    let indexBits = 0; while (size >> indexBits) indexBits++;
    return unstuff(n, indexBits).map((i) => (i ? table[i - 1] : 0));
  };
  const section = () => { // מינימום לכל מקטע, ואחריו ההפרשים
    const mins = block(), out = [];
    for (let i = 0; i < mins.length; i++) for (const x of block()) out.push(x + mins[i]);
    return out;
  };
  const dy = section(), perRow = section(), dx = section(), z = section();
  const xyz = new Float64Array(count * 3);
  let cnt = 0, iy = 0;
  for (let r = 0; r < dy.length; r++) {
    iy += dy[r];
    let ix = 0;
    for (let j = 0; j < perRow[r]; j++, cnt++) {
      ix += dx[cnt];
      xyz[cnt * 3] = Math.min(upper[0], lower[0] + ix * cw[0]);
      xyz[cnt * 3 + 1] = Math.min(upper[1], lower[1] + iy * cw[1]);
      xyz[cnt * 3 + 2] = Math.min(upper[2], lower[2] + z[cnt] * cw[2]);
    }
  }
  return xyz;
}

// --- עץ הצמתים ----------------------------------------------------------------------------
const pages = new Map();
const node = async (i) => {
  const start = i - (i % 64);
  if (!pages.has(start)) pages.set(start, bytes(`nodepages/${start}`).then((b) => JSON.parse(new TextDecoder().decode(b)).nodes).catch((e) => { pages.delete(start); throw e; }));
  return (await pages.get(start))[i - start];
};
// תיבה חוסמת (OBB) נתונה במערכת גאוצנטרית: מחשבים את הפינות וממירים ל-lon/lat
const A = 6378137, E2 = 6.69437999014e-3, RAD = Math.PI / 180;
function box(obb) {
  const [lon, lat, h] = obb.center, s = Math.sin(lat * RAD), c = Math.cos(lat * RAD), N = A / Math.sqrt(1 - E2 * s * s);
  const o = [(N + h) * c * Math.cos(lon * RAD), (N + h) * c * Math.sin(lon * RAD), (N * (1 - E2) + h) * s];
  const [qx, qy, qz, qw] = obb.quaternion;
  const out = [180, 90, -180, -90];
  for (let k = 0; k < 8; k++) {
    const v = obb.halfSize.map((x, i) => (k & (1 << i) ? x : -x));
    const tx = 2 * (qy * v[2] - qz * v[1]), ty = 2 * (qz * v[0] - qx * v[2]), tz = 2 * (qx * v[1] - qy * v[0]);
    const x = o[0] + v[0] + qw * tx + qy * tz - qz * ty, y = o[1] + v[1] + qw * ty + qz * tx - qx * tz, z = o[2] + v[2] + qw * tz + qx * ty - qy * tx;
    const lo = Math.atan2(y, x) / RAD, p = Math.hypot(x, y);
    const la = Math.atan2(z, p * (1 - E2)) / RAD;
    out[0] = Math.min(out[0], lo); out[1] = Math.min(out[1], la); out[2] = Math.max(out[2], lo); out[3] = Math.max(out[3], la);
  }
  return out;
}
const touches = (a, b) => a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1];

// כל הנקודות בתוך bbox [lon0,lat0,lon1,lat1], ברזולוציה של כ-spacing מטרים בין נקודות.
// onPoint(lon, lat, z, classCode). progress(done, total) לעדכון המשתמש
export async function readPoints(bbox, spacing, onPoint, progress) {
  const picked = [];
  let level = [await node(0)];
  while (level.length) {
    const next = [];
    for (const n of level) {
      if (!touches(box(n.obb), bbox)) continue;
      const points = n.vertexCount ?? n.pointCount;
      if (!n.childCount || Math.sqrt((n.effectiveArea || 0) / Math.max(1, points)) <= spacing) picked.push(n);
      else for (let k = 0; k < n.childCount; k++) next.push(n.firstChild + k);
    }
    level = await Promise.all(next.map(node));
    if (picked.length > 1500) throw new Error('big');
  }
  let done = 0, total = 0;
  const queue = [...picked];
  await Promise.all(Array.from({ length: 8 }, async () => {
    for (let n = queue.pop(); n; n = queue.pop()) {
      const [geo, cls] = await Promise.all([bytes(`nodes/${n.resourceId}/geometries/0`), bytes(`nodes/${n.resourceId}/attributes/8`)]);
      const xyz = decodeXyz(geo);
      for (let i = 0; i < xyz.length / 3; i++) {
        const x = xyz[i * 3], y = xyz[i * 3 + 1];
        if (x < bbox[0] || x > bbox[2] || y < bbox[1] || y > bbox[3]) continue;
        onPoint(x, y, xyz[i * 3 + 2], cls[i]); total++;
      }
      progress?.(++done, picked.length);
    }
  }));
  return total;
}

// השלמת רשת הקרקע: תאים בלי נקודת קרקע (מתחת לצמרות, מבנים) מקבלים את ממוצע השכנים, בסבבים
export function fillGround(g, w, h) {
  for (let pass = 0; pass < 200; pass++) {
    const next = [];
    for (let i = 0; i < g.length; i++) {
      if (g[i] !== Infinity) continue;
      const x = i % w; let s = 0, n = 0;
      for (const j of [i - 1, i + 1, i - w, i + w]) if (j >= 0 && j < g.length && Math.abs((j % w) - x) <= 1 && g[j] !== Infinity) { s += g[j]; n++; }
      if (n) next.push([i, s / n]);
    }
    if (!next.length) break;
    next.forEach(([i, v]) => { g[i] = v; });
  }
}
