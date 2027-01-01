// גיאומטריה לעדכון שטחי הגנים: פיצול, איחוד, חיתוך לפי שכנים, הצמדה ומרחקים. חישוב בלבד, בלי מפה ובלי שמירה.
// הקואורדינטות הן קו אורך וקו רוחב. turf מועבר מבחוץ כדי שייטען רק כשצריך.
const M_LON = 93900, M_LAT = 110900; // מטרים למעלה ברמת הנדיב
const xy = (p) => [p[0] * M_LON, p[1] * M_LAT];
const polys = (g) => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates);
const multi = (list) => (list.length === 1 ? { type: 'Polygon', coordinates: list[0] } : { type: 'MultiPolygon', coordinates: list });
const feat = (geometry) => ({ type: 'Feature', properties: {}, geometry });

// --- מרחקים ---
// a.edge: הטבעות במטרים. a.box: התיבה החוסמת. נשמרים על השטח עד שהצורה שלו משתנה
export function edge(a) {
  if (a.edgeOf !== a.geometry) {
    a.edgeOf = a.geometry; a.edge = polys(a.geometry).flat().map((r) => r.map(xy));
    a.box = [0, 1].flatMap((i) => { const v = a.edge.flat().map((p) => p[i]); return [Math.min(...v), Math.max(...v)]; });
  }
  return a;
}
function onLine(p, u, v) {
  const dx = v[0] - u[0], dy = v[1] - u[1], k = Math.max(0, Math.min(1, ((p[0] - u[0]) * dx + (p[1] - u[1]) * dy) / (dx * dx + dy * dy || 1)));
  return { k, d: Math.hypot(p[0] - u[0] - k * dx, p[1] - u[1] - k * dy) };
}
export function gapOf(a, b) {
  let d = Infinity;
  [[a, b], [b, a]].forEach(([p, q]) => p.edge.forEach((r) => r.forEach((pt) => q.edge.forEach((s) => { for (let i = 1; i < s.length; i++) d = Math.min(d, onLine(pt, s[i - 1], s[i]).d); }))));
  return d;
}
export const boxNear = (a, b, m) => b.box[0] < a.box[1] + m && b.box[1] > a.box[0] - m && b.box[2] < a.box[3] + m && b.box[3] > a.box[2] - m;
// מצמיד נקודה לפינה קרובה, ואם אין פינה אז לקו קרוב. lines: מערכים של [lon, lat]. max במטרים
export function snap(p, lines, max) {
  const m = xy(p); let corner = null, side = null;
  lines.forEach((l) => l.forEach((q, i) => {
    const v = xy(q), d = Math.hypot(v[0] - m[0], v[1] - m[1]); if (d <= max && (!corner || d < corner.d)) corner = { d, at: q };
    if (i) { const x = onLine(m, xy(l[i - 1]), v); if (x.d <= max && (!side || x.d < side.d)) side = { d: x.d, at: [0, 1].map((j) => l[i - 1][j] + (q[j] - l[i - 1][j]) * x.k) }; }
  }));
  return corner || side;
}
export const ringsOf = (g) => (g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : polys(g).flat());

// --- פיצול: הקו והגבולות נחתכים זה בזה, ומהקטעים נבנים השטחים מחדש ---
const cross = (a, b, c, d) => {
  const [p, q, r, s] = [a, b, c, d].map(xy), den = (q[0] - p[0]) * (s[1] - r[1]) - (q[1] - p[1]) * (s[0] - r[0]); if (Math.abs(den) < 1e-12) return null;
  const k = ((r[0] - p[0]) * (s[1] - r[1]) - (r[1] - p[1]) * (s[0] - r[0])) / den, m = ((r[0] - p[0]) * (q[1] - p[1]) - (r[1] - p[1]) * (q[0] - p[0])) / den;
  return k < 0 || k > 1 || m < 0 || m > 1 ? null : { k, m, at: [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k] };
};
// הקצוות מוארכים במטר, כדי שקו שנגמר בדיוק על הגבול באמת יחצה אותו
const stretch = (line) => {
  const more = (p, q) => { const [a, b] = [xy(p), xy(q)], l = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1; return [p[0] + (p[0] - q[0]) / l, p[1] + (p[1] - q[1]) / l]; };
  return [more(line[0], line[1]), ...line.slice(1, -1), more(line.at(-1), line.at(-2))];
};
export function split(turf, geometry, drawn) {
  const line = stretch(drawn), pieces = [], whole = [];
  polys(geometry).forEach((rings) => {
    const segs = [...rings.flatMap((r) => r.slice(1).map((q, i) => ({ a: r[i], b: q, on: [] }))), ...line.slice(1).map((q, i) => ({ a: line[i], b: q, on: [], cut: true }))];
    const edges = segs.filter((s) => !s.cut), cuts = segs.filter((s) => s.cut); let hits = 0;
    cuts.forEach((c) => edges.forEach((e) => { const x = cross(e.a, e.b, c.a, c.b); if (x) { hits++; const at = [0, 1].map((i) => Number(x.at[i].toFixed(11))); e.on.push([x.k, at]); c.on.push([x.m, at]); } }));
    if (hits < 2) { whole.push(rings); return; }
    const parts = [];
    segs.forEach((s) => { const l = [s.a, ...s.on.sort((p, q) => p[0] - q[0]).map((o) => o[1]), s.b]; for (let i = 1; i < l.length; i++) if (l[i][0] !== l[i - 1][0] || l[i][1] !== l[i - 1][1]) parts.push(feat({ type: 'LineString', coordinates: [l[i - 1], l[i]] })); });
    const origin = feat({ type: 'Polygon', coordinates: rings });
    let faces = turf.polygonize({ type: 'FeatureCollection', features: parts }).features.filter((f) => turf.area(f) > 1e-4 && turf.booleanPointInPolygon(turf.pointOnFeature(f), origin));
    // חור שהקו לא נגע בו: מחסירים אותו שוב, כי הבנייה מחדש עלולה לסתום אותו
    if (rings.length > 1) faces = faces.flatMap((f) => { const x = turf.intersect({ type: 'FeatureCollection', features: [f, origin] }); return x ? polys(x.geometry).map((c) => feat({ type: 'Polygon', coordinates: c })) : []; });
    // שבב זעיר (פחות מ-0.3 מ"ר) מצטרף לחלק שצמוד אליו
    const size = (f) => turf.area(f); faces.sort((x, y) => size(y) - size(x));
    for (let i = faces.length - 1; i > 0; i--) if (size(faces[i]) < 0.3) for (let j = 0; j < i; j++) { const u = turf.union({ type: 'FeatureCollection', features: [faces[j], faces[i]] }); if (u.geometry.type === 'Polygon') { faces[j] = feat(u.geometry); faces.splice(i, 1); break; } }
    if (faces.length < 2) whole.push(rings); else pieces.push(...faces.map((f) => f.geometry.coordinates));
  });
  if (pieces.length < 2) return null;
  const sorted = pieces.sort((a, b) => turf.area(feat({ type: 'Polygon', coordinates: b })) - turf.area(feat({ type: 'Polygon', coordinates: a })));
  return [multi([sorted[0], ...whole]), ...sorted.slice(1).map((p) => multi([p]))]; // הגדול ראשון, ואיתו חלקים שהקו לא נגע בהם
}

// --- איחוד: שטחים צמודים, גם אם יש ביניהם רווח של עד 30 ס"מ ---
export function merge(turf, list) {
  const count = (g) => polys(g).length, want = list.reduce((s, g) => s + count(g), 0) - list.length + 1, fc = (l) => ({ type: 'FeatureCollection', features: l });
  let out = turf.union(fc(list.map(feat)));
  if (count(out.geometry) > want) {
    const wide = list.map((g) => turf.buffer(feat(g), 0.16, { units: 'meters', steps: 4 })), links = [];
    wide.forEach((a, i) => wide.slice(i + 1).forEach((b) => { const x = turf.intersect(fc([a, b])); if (x) links.push(x); }));
    if (links.length) out = turf.union(fc([out, ...links]));
  }
  if (count(out.geometry) > want) return null;
  // חורים זעירים שנשארו לאורך התפר נסגרים
  return multi(polys(out.geometry).map((r) => r.filter((ring, i) => !i || turf.area(feat({ type: 'Polygon', coordinates: [ring] })) > 0.3)));
}

// --- שטח חדש: מורידים ממנו את מה שכבר ממופה ---
export function trim(turf, geometry, others) {
  const all = turf.area(feat(geometry)), hit = others.filter((g) => turf.booleanIntersects(feat(geometry), feat(g)));
  const rest = hit.length ? turf.difference({ type: 'FeatureCollection', features: [feat(geometry), ...hit.map(feat)] }) : feat(geometry);
  const keep = rest ? polys(rest.geometry).filter((r) => turf.area(feat({ type: 'Polygon', coordinates: r })) > 0.2) : [];
  const out = keep.length ? multi(keep) : null;
  return { geometry: out, cut: all - (out ? turf.area(feat(out)) : 0) };
}
export const twisted = (turf, geometry) => turf.kinks(feat(geometry)).features.length > 0;

// --- לשפה של ArcGIS: הטבעת החיצונית עם כיוון השעון, והחורים נגדו ---
const WGS = { wkid: 4326 };
const signed = (r) => r.slice(1).reduce((s, q, i) => s + (q[0] - r[i][0]) * (q[1] + r[i][1]), 0); // חיובי = עם כיוון השעון
export function toEsri(g) {
  if (g.type === 'Point') return { x: g.coordinates[0], y: g.coordinates[1], spatialReference: WGS };
  if (/Line/.test(g.type)) return { paths: ringsOf(g), spatialReference: WGS };
  return { rings: polys(g).flatMap((rings) => rings.map((r, i) => (signed(r) > 0 === (i === 0) ? r : [...r].reverse()))), spatialReference: WGS };
}
