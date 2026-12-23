// שרטוטי אוטוקאד: קריאה וכתיבה של DWG ו-DXF בדפדפן (ספריית acad-ts, נטענת רק כשצריך). ב-GeoJSON הנקודות ב-WGS84.
import { toGrid, fromGrid } from './geo-grid.js';

let libPromise;
const lib = () => (libPromise ||= import('../vendor/acad.js'));

// מערכות הקואורדינטות של השרטוט
export const CAD_CRS = { auto: 'זיהוי אוטומטי', itm: 'רשת ישראל החדשה (ITM)', ics: 'רשת ישראל הישנה', utm: 'UTM אזור 36N (WGS84)', geo: 'גיאוגרפי (WGS84)' };
// רשת ישראל הישנה: בקירוב, בהזזה קבועה מהרשת החדשה (דיוק של מטרים בודדים)
const project = {
  itm: (x, y) => fromGrid('itm', x, y), ics: (x, y) => fromGrid('itm', x + 50000, y + 500000),
  utm: (x, y) => fromGrid('utm', x, y), geo: (x, y) => [x, y],
};
export function guessCrs(x, y) {
  if (Math.abs(x) <= 180 && Math.abs(y) <= 90) return 'geo';
  if (x > 80000 && x < 320000 && y > 350000 && y < 820000) return 'itm';
  if (x > 80000 && x < 320000 && y > -150000 && y < 320000) return 'ics';
  if (x > 500000 && x < 900000 && y > 3200000) return 'utm';
  return null;
}

const hex = (c) => `#${[c.r, c.g, c.b].map((v) => (v || 0).toString(16).padStart(2, '0')).join('')}`;
function colourOf(entity) {
  let c = entity.color;
  if (!c || c.isByLayer || c.isByBlock) c = entity.layer?.color;
  if (!c) return '#d6336c';
  const h = hex(c);
  return h === '#ffffff' ? '#222222' : h; // "לבן" באוטוקאד נראה שחור על רקע בהיר
}

// נקודות על קשת (זוויות ברדיאנים, נגד כיוון השעון)
function arcPoints(cx, cy, r, a0, a1) {
  let sweep = a1 - a0; while (sweep <= 0) sweep += Math.PI * 2;
  const n = Math.max(2, Math.ceil(sweep / (Math.PI / 36)));
  return Array.from({ length: n + 1 }, (_, i) => [cx + r * Math.cos(a0 + (sweep * i) / n), cy + r * Math.sin(a0 + (sweep * i) / n)]);
}
// קטע קשתי בפוליליין (bulge = טנגנס של רבע זווית הקשת)
function bulgePoints(p, q, b) {
  if (!b) return [q];
  const [x1, y1] = p, [x2, y2] = q, k = (1 - b * b) / (4 * b);
  const cx = (x1 + x2) / 2 - k * (y2 - y1), cy = (y1 + y2) / 2 + k * (x2 - x1), r = Math.hypot(x1 - cx, y1 - cy);
  const a0 = Math.atan2(y1 - cy, x1 - cx), sweep = 4 * Math.atan(b), n = Math.max(2, Math.ceil(Math.abs(sweep) / (Math.PI / 36)));
  return Array.from({ length: n }, (_, i) => { const a = a0 + (sweep * (i + 1)) / n; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; });
}

// ישות של השרטוט -> רשימת צורות בקואורדינטות השרטוט. tr: טרנספורמציה של בלוק
function shapes(e, tr, layerName, out, depth) {
  const kind = e.objectName;
  const layer = e.layer?.name && e.layer.name !== '0' ? e.layer.name : layerName || '0';
  const push = (type, coords, text) => out.push({ type, coords: type === 'Point' ? tr(coords) : coords.map(tr), layer, color: colourOf(e), text });
  const path = (vertices, closed, at) => {
    const pts = vertices.map(at);
    if (pts.length < 2) return;
    const line = [pts[0]];
    for (let i = 1; i < pts.length; i++) line.push(...bulgePoints(pts[i - 1], pts[i], vertices[i - 1].bulge));
    if (closed) line.push(...bulgePoints(pts.at(-1), pts[0], vertices.at(-1).bulge));
    push('LineString', line);
  };
  if (kind === 'LINE') push('LineString', [[e.startPoint.x, e.startPoint.y], [e.endPoint.x, e.endPoint.y]]);
  else if (kind === 'LWPOLYLINE') path([...e.vertices], e.isClosed, (v) => [v.location.x, v.location.y]);
  else if (kind === 'POLYLINE') path([...e.vertices], e.isClosed, (v) => [v.location.x, v.location.y]);
  else if (kind === 'ARC') push('LineString', arcPoints(e.center.x, e.center.y, e.radius, e.startAngle, e.endAngle));
  else if (kind === 'CIRCLE') push('LineString', arcPoints(e.center.x, e.center.y, e.radius, 0, Math.PI * 2));
  else if (kind === 'ELLIPSE' || kind === 'SPLINE') {
    let pts = [];
    try { pts = (e.polygonalVertexes?.(96) || []).map((p) => [p.x, p.y]); } catch { /* ספליין ללא נתונים מלאים */ }
    if (pts.length < 2) pts = [...(e.fitPoints?.length ? e.fitPoints : e.controlPoints || [])].map((p) => [p.x, p.y]);
    if (pts.length > 1) push('LineString', pts);
  } else if (kind === 'POINT') push('Point', [e.location.x, e.location.y]);
  else if (kind === 'TEXT' || kind === 'MTEXT') {
    const text = String(e.value || '').replace(/\\P/g, ' ').replace(/\\[A-Za-z][^;\\]*;|[{}]/g, '').trim();
    if (text) push('Point', [e.insertPoint.x, e.insertPoint.y], text);
  } else if (kind === 'INSERT' && e.block && depth < 4) { // בלוק: פורסים את הישויות שבו למקומן
    const c = Math.cos(e.rotation || 0), s = Math.sin(e.rotation || 0), sx = e.xScale ?? 1, sy = e.yScale ?? 1;
    const base = e.block.blockEntity?.basePoint || { x: 0, y: 0 }, at = e.insertPoint;
    const inner = ([x, y]) => { const u = (x - base.x) * sx, v = (y - base.y) * sy; return tr([at.x + u * c - v * s, at.y + u * s + v * c]); };
    for (const child of e.block.entities) shapes(child, inner, layer, out, depth + 1);
  }
}

// קובץ שרטוט -> { layers: Map(שם שכבה -> ישויות GeoJSON), crs, skipped }
export async function readDrawing(buffer, isDwg, crs) {
  const { DwgReader, DxfReader } = await lib();
  const doc = isDwg ? DwgReader.readFromStream(buffer, () => {}) : DxfReader.readFromStream(new Uint8Array(buffer), () => {});
  const out = [];
  let skipped = 0;
  for (const e of doc.modelSpace.entities) {
    const before = out.length;
    try { shapes(e, (p) => p, '', out, 0); } catch (err) { console.warn(e.objectName, err); }
    if (out.length === before) skipped++;
  }
  if (!out.length) throw new Error('empty');
  const first = out.find((s) => s.type === 'LineString') || out[0];
  const [x, y] = first.type === 'Point' ? first.coords : first.coords[0];
  const used = crs === 'auto' ? guessCrs(x, y) : crs;
  if (!used) throw new Error('crs');
  const to = ([px, py]) => project[used](px, py).map((v) => +v.toFixed(7));
  const layers = new Map();
  for (const s of out) {
    if (!layers.has(s.layer)) layers.set(s.layer, []);
    const geometry = { type: s.type, coordinates: s.type === 'Point' ? to(s.coords) : s.coords.map(to) };
    layers.get(s.layer).push({ type: 'Feature', geometry, properties: { color: s.color, ...(s.text ? { text: s.text } : {}) } });
  }
  return { layers, crs: used, skipped };
}

// שכבות GeoJSON -> קובץ DWG או DXF ברשת ישראל (ITM). layers: [{ name, color, features }]
export async function writeDrawing(layers, format) {
  const { DwgWriter, DxfWriter, CadDocument, ACadVersion, XYZ, XY, LwPolyline, LwPolylineVertex, Point, TextEntity, Layer, Color } = await lib();
  const doc = new CadDocument();
  doc.header.version = ACadVersion.AC1032;
  doc.header.codePage = 'ANSI_1255';
  const itm = ([lon, lat]) => toGrid('itm', lon, lat);
  let count = 0;
  const used = new Set();
  for (const { name, color, features } of layers) {
    let title = String(name).replace(/[<>/\\":;?*|=,`]/g, ' ').trim().slice(0, 200) || 'layer';
    while (used.has(title)) title += '_';
    used.add(title);
    const layer = new Layer(title);
    const rgb = /^#[0-9a-f]{6}$/i.test(color || '') ? [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16)) : null;
    if (rgb) layer.color = new Color(...rgb);
    doc.layers.add(layer);
    const add = (entity) => { entity.layer = layer; doc.modelSpace.entities.add(entity); count++; };
    const line = (coords, closed) => {
      const pts = closed ? coords.slice(0, -1) : coords;
      const pl = new LwPolyline();
      for (const c of pts) { const v = new LwPolylineVertex(); const [x, y] = itm(c); v.location = new XY(x, y); pl.vertices.push(v); }
      pl.isClosed = closed;
      add(pl);
    };
    for (const f of features) {
      const g = f.geometry; if (!g) continue;
      const label = Object.entries(f.properties || {}).find(([k, v]) => /^(name|nameheb|name_heb|labelheb|shem|title|text)$/i.test(k) && v)?.[1];
      const point = (c) => {
        const [x, y] = itm(c);
        add(new Point(new XYZ(x, y, 0)));
        if (label) { const tx = new TextEntity(); tx.value = String(label); tx.insertPoint = new XYZ(x + 1, y + 1, 0); tx.height = 2; add(tx); }
      };
      if (g.type === 'Point') point(g.coordinates);
      else if (g.type === 'MultiPoint') g.coordinates.forEach(point);
      else if (g.type === 'LineString') line(g.coordinates, false);
      else if (g.type === 'MultiLineString') g.coordinates.forEach((c) => line(c, false));
      else if (g.type === 'Polygon') g.coordinates.forEach((c) => line(c, true));
      else if (g.type === 'MultiPolygon') g.coordinates.forEach((p) => p.forEach((c) => line(c, true)));
    }
  }
  if (!count) throw new Error('empty');
  if (format === 'dwg') return DwgWriter.writeToBuffer(doc);
  const chunks = new Uint8Array(Math.max(4e6, count * 6000));
  new DxfWriter(chunks, doc).write();
  let end = chunks.length; while (end && !chunks[end - 1]) end--;
  return chunks.subarray(0, end);
}

export async function downloadDrawing(layers, format, fileName) {
  const data = await writeDrawing(layers, format);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([data], { type: 'application/octet-stream' }));
  a.download = `${String(fileName).replace(/[\\/:*?"<>|]/g, ' ')}.${format}`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
