// המרות קואורדינטות לגריד במפות מודפסות: ישראל החדשה (ITM, EPSG:2039), UTM אזור 36 צפון (EPSG:32636) וגיאוגרפי (WGS84).
// הכול בקוד מקומי (טרנסוורס מרקטור בטור Krüger + טרנספורם Helmert לדאטום ישראל 1993), בלי ספריות חיצוניות.
const D2R = Math.PI / 180;
const WGS84 = { a: 6378137, f: 1 / 298.257223563 };
const GRS80 = { a: 6378137, f: 1 / 298.257222101 };

export const CRS = {
  itm: { name: 'רשת ישראל החדשה (ITM)', ell: GRS80, lat0: 31.7343936111111, lon0: 35.2045169444444, k0: 1.0000067, fe: 219529.584, fn: 626907.39,
    // towgs84 (המרת דאטום ישראל 1993 ל-WGS84): הזזה במטרים, סיבובים בשניות קשת, קנה מידה ב-ppm
    helmert: [-24.0024, -17.1032, -17.8444, -0.33077, -1.85269, 1.66969, 5.4248], steps: [100, 250, 500, 1000, 2000, 5000] },
  utm: { name: 'UTM אזור 36N (WGS84)', ell: WGS84, lat0: 0, lon0: 33, k0: 0.9996, fe: 500000, fn: 0, steps: [100, 250, 500, 1000, 2000, 5000] },
  geo: { name: 'גיאוגרפי (WGS84)', geo: true, steps: [0.001, 0.0025, 0.005, 0.01, 0.025, 0.05] },
};

const ecc = (e) => { const f = e.f; return Math.sqrt(2 * f - f * f); };
function geodeticToEcef(lat, lon, h, e) {
  const e2 = ecc(e) ** 2, s = Math.sin(lat), c = Math.cos(lat);
  const N = e.a / Math.sqrt(1 - e2 * s * s);
  return [(N + h) * c * Math.cos(lon), (N + h) * c * Math.sin(lon), (N * (1 - e2) + h) * s];
}
function ecefToGeodetic([X, Y, Z], e) {
  const e2 = ecc(e) ** 2, p = Math.hypot(X, Y);
  let lat = Math.atan2(Z, p * (1 - e2));
  for (let i = 0; i < 6; i++) { const s = Math.sin(lat), N = e.a / Math.sqrt(1 - e2 * s * s); lat = Math.atan2(Z + e2 * N * s, p); }
  return [lat, Math.atan2(Y, X)];
}
const AS = Math.PI / (180 * 3600);
function helmertToWgs([X, Y, Z], [dx, dy, dz, rx, ry, rz, s]) { // מקומי -> WGS84
  rx *= AS; ry *= AS; rz *= AS; const k = 1 + s * 1e-6;
  return [dx + k * (X - rz * Y + ry * Z), dy + k * (rz * X + Y - rx * Z), dz + k * (-ry * X + rx * Y + Z)];
}
function helmertFromWgs([X, Y, Z], [dx, dy, dz, rx, ry, rz, s]) { // WGS84 -> מקומי (היפוך מקורב מדויק לסיבובים קטנים)
  rx *= AS; ry *= AS; rz *= AS; const k = 1 + s * 1e-6;
  const x = (X - dx) / k, y = (Y - dy) / k, z = (Z - dz) / k;
  return [x + rz * y - ry * z, -rz * x + y + rx * z, ry * x - rx * y + z];
}

function tmConsts(c) {
  const e = ecc(c.ell), n = c.ell.f / (2 - c.ell.f), n2 = n * n, n3 = n2 * n, n4 = n3 * n;
  const A = (c.ell.a / (1 + n)) * (1 + n2 / 4 + n4 / 64);
  const al = [n / 2 - (2 * n2) / 3 + (5 * n3) / 16 + (41 * n4) / 180, (13 * n2) / 48 - (3 * n3) / 5 + (557 * n4) / 1440, (61 * n3) / 240 - (103 * n4) / 140];
  const be = [n / 2 - (2 * n2) / 3 + (37 * n3) / 96 - n4 / 360, n2 / 48 + n3 / 15 - (437 * n4) / 1440, (17 * n3) / 480 - (37 * n4) / 840];
  const chi = (lat) => { const s = Math.sin(lat); return Math.atan(Math.sinh(Math.atanh(s) - e * Math.atanh(e * s))); };
  const x0 = chi(c.lat0 * D2R);
  const xi0 = x0 + al.reduce((acc, a, j) => acc + a * Math.sin(2 * (j + 1) * x0), 0);
  return { e, A, al, be, chi, xi0 };
}
const cache = {};
const K = (key) => (cache[key] ||= tmConsts(CRS[key]));

// WGS84 (lon, lat במעלות) -> E,N ברשת
export function toGrid(key, lon, lat) {
  const c = CRS[key], k = K(key);
  let la = lat * D2R, lo = lon * D2R;
  if (c.helmert) { // דרך ECEF לדאטום המקומי
    const w = geodeticToEcef(la, lo, 0, WGS84);
    [la, lo] = ecefToGeodetic(helmertFromWgs(w, c.helmert), c.ell);
  }
  const dl = lo - c.lon0 * D2R, ch = k.chi(la);
  const xp = Math.atan2(Math.tan(ch), Math.cos(dl)), ep = Math.atanh(Math.cos(ch) * Math.sin(dl));
  let xi = xp, et = ep;
  k.al.forEach((a, j) => { const m = 2 * (j + 1); xi += a * Math.sin(m * xp) * Math.cosh(m * ep); et += a * Math.cos(m * xp) * Math.sinh(m * ep); });
  return [c.fe + c.k0 * k.A * et, c.fn + c.k0 * k.A * (xi - k.xi0)];
}
// E,N -> WGS84 [lon, lat]
export function fromGrid(key, E, N) {
  const c = CRS[key], k = K(key);
  const xi = (N - c.fn) / (c.k0 * k.A) + k.xi0, et = (E - c.fe) / (c.k0 * k.A);
  let xp = xi, ep = et;
  k.be.forEach((b, j) => { const m = 2 * (j + 1); xp -= b * Math.sin(m * xi) * Math.cosh(m * et); ep -= b * Math.cos(m * xi) * Math.sinh(m * et); });
  const ch = Math.asin(Math.sin(xp) / Math.cosh(ep));
  let lo = c.lon0 * D2R + Math.atan2(Math.sinh(ep), Math.cos(xp));
  let la = ch;
  for (let i = 0; i < 8; i++) la = Math.atan(Math.sinh(Math.asinh(Math.tan(ch)) + k.e * Math.atanh(k.e * Math.sin(la))));
  if (c.helmert) {
    const w = helmertToWgs(geodeticToEcef(la, lo, 0, c.ell), c.helmert);
    [la, lo] = ecefToGeodetic(w, WGS84);
  }
  return [lo / D2R, la / D2R];
}
