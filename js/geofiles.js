// קריאת קבצים גאוגרפיים בדפדפן: SHP (ב-zip), ‏KML/KMZ, ‏GPX, ‏GeoJSON, ‏CSV ו-Excel עם קואורדינטות.
// מחזיר { layers: Map(שם -> ישויות ב-WGS84), crs: תיאור קצר }. כל ישות: properties { attrs, text?, color? }.
import { fromGrid } from './geo-grid.js';

export const GEO_EXT = /\.(zip|kml|kmz|gpx|geojson|json|csv|xlsx)$/i;
const fail = (code) => { throw new Error(code); };
const feature = (type, coordinates, attrs = {}, extra = {}) => ({ type: 'Feature', geometry: { type, coordinates }, properties: { attrs, ...extra } });
const label = (attrs) => { const k = Object.keys(attrs).find((n) => /^(name|title|label|שם|שם_|תיאור)/i.test(n)); return k && attrs[k] != null && String(attrs[k]).trim() ? String(attrs[k]).slice(0, 60) : ''; };
const point = (lon, lat, attrs) => feature('Point', [lon, lat], attrs, label(attrs) ? { text: label(attrs) } : {});

// --- zip (ל-KMZ ול-xlsx) -----------------------------------------------------------------
async function unzip(buffer) {
  const v = new DataView(buffer), out = new Map();
  let end = buffer.byteLength - 22;
  while (end >= 0 && v.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) fail('read');
  let p = v.getUint32(end + 16, true);
  for (let i = 0; i < v.getUint16(end + 10, true); i++) {
    const method = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true), n = v.getUint16(p + 28, true), extra = v.getUint16(p + 30, true), comment = v.getUint16(p + 32, true), local = v.getUint32(p + 42, true);
    const name = new TextDecoder().decode(new Uint8Array(buffer, p + 46, n));
    const start = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
    out.set(name, async () => {
      const bytes = new Uint8Array(buffer, start, size);
      const data = method === 0 ? bytes : new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
      if (data.length > 80e6) fail('big');
      return new TextDecoder().decode(data);
    });
    p += 46 + n + extra + comment;
  }
  return out;
}
const parseXml = (text) => new DOMParser().parseFromString(text, 'text/xml');
const all = (node, name) => [...node.getElementsByTagNameNS('*', name)];
const first = (node, name) => all(node, name)[0];

// --- KML / GPX ---------------------------------------------------------------------------
function kml(text) {
  const doc = parseXml(text), layers = new Map();
  const coords = (node) => (first(node, 'coordinates')?.textContent || '').trim().split(/\s+/).map((c) => c.split(',').slice(0, 2).map(Number)).filter((c) => c.length === 2 && c.every(Number.isFinite));
  for (const pm of all(doc, 'Placemark')) {
    const attrs = {};
    const name = [...pm.children].find((c) => c.localName === 'name')?.textContent.trim();
    if (name) attrs.name = name;
    const desc = [...pm.children].find((c) => c.localName === 'description')?.textContent.replace(/<[^>]*>/g, ' ').trim();
    if (desc) attrs.description = desc.slice(0, 500);
    for (const d of [...all(pm, 'Data'), ...all(pm, 'SimpleData')]) attrs[d.getAttribute('name')] = (first(d, 'value') || d).textContent.trim();
    let folder = pm.parentElement; while (folder && folder.localName !== 'Folder') folder = folder.parentElement;
    const layer = (folder && [...folder.children].find((c) => c.localName === 'name')?.textContent.trim()) || 'KML';
    const out = layers.get(layer) || layers.set(layer, []).get(layer);
    const extra = name ? { text: name } : {};
    all(pm, 'Point').forEach((g) => { const c = coords(g); if (c[0]) out.push(feature('Point', c[0], attrs, extra)); });
    all(pm, 'LineString').forEach((g) => { const c = coords(g); if (c.length > 1) out.push(feature('LineString', c, attrs)); });
    all(pm, 'Polygon').forEach((g) => { const rings = all(g, 'LinearRing').map(coords).filter((r) => r.length > 3); if (rings.length) out.push(feature('Polygon', rings, attrs)); });
  }
  return layers;
}
function gpx(text) {
  const doc = parseXml(text), layers = new Map();
  const at = (n) => [+n.getAttribute('lon'), +n.getAttribute('lat')];
  const info = (n) => { const a = {}; for (const c of n.children) if (['name', 'desc', 'time', 'ele', 'type'].includes(c.localName)) a[c.localName] = c.textContent.trim(); return a; };
  const add = (layer, f) => (layers.get(layer) || layers.set(layer, []).get(layer)).push(f);
  all(doc, 'wpt').forEach((w) => add('נקודות ציון', point(...at(w), info(w))));
  all(doc, 'trk').forEach((tr) => all(tr, 'trkseg').forEach((seg) => { const c = all(seg, 'trkpt').map(at); if (c.length > 1) add('מסלולים', feature('LineString', c, info(tr))); }));
  all(doc, 'rte').forEach((r) => { const c = all(r, 'rtept').map(at); if (c.length > 1) add('נתיבים', feature('LineString', c, info(r))); });
  return layers;
}

// --- טבלה עם קואורדינטות -----------------------------------------------------------------
function csvRows(text) {
  const sep = [',', ';', '\t'].map((s) => [s, text.split('\n')[0].split(s).length]).sort((a, b) => b[1] - a[1])[0][0];
  const rows = [[]]; let cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') quoted = false; else cell += c; }
    else if (c === '"') quoted = true;
    else if (c === sep) { rows.at(-1).push(cell); cell = ''; }
    else if (c === '\n') { rows.at(-1).push(cell.replace(/\r$/, '')); cell = ''; rows.push([]); }
    else cell += c;
  }
  rows.at(-1).push(cell);
  return rows.filter((r) => r.some((v) => v.trim() !== ''));
}
async function xlsxSheets(buffer) {
  const files = await unzip(buffer), read = async (n) => parseXml(await (files.get(n) || fail('read'))());
  const shared = files.has('xl/sharedStrings.xml') ? all(await read('xl/sharedStrings.xml'), 'si').map((si) => all(si, 't').map((x) => x.textContent).join('')) : [];
  const rels = new Map(all(await read('xl/_rels/workbook.xml.rels'), 'Relationship').map((r) => [r.getAttribute('Id'), r.getAttribute('Target')]));
  const sheets = [];
  for (const s of all(await read('xl/workbook.xml'), 'sheet')) {
    const target = rels.get(s.getAttribute('r:id'));
    if (!target) continue;
    const rows = all(await read(target.startsWith('/') ? target.slice(1) : `xl/${target}`), 'row').map((row) => {
      const out = [];
      all(row, 'c').forEach((c, i) => {
        const ref = c.getAttribute('r');
        const col = ref ? [...ref.replace(/\d+$/, '')].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1 : i;
        const type = c.getAttribute('t'), v = first(c, 'v')?.textContent;
        out[col] = type === 's' ? shared[+v] : type === 'inlineStr' ? all(c, 't').map((x) => x.textContent).join('') : v ?? '';
      });
      return Array.from(out, (v) => v ?? '');
    });
    if (rows.length > 1) sheets.push([s.getAttribute('name'), rows]);
  }
  return sheets;
}
const COLS = {
  lat: /^(lat|latitude|y_wgs.*|point_lat|קו[ _]?רוחב|רוחב)$/i, lon: /^(lon|lng|long|longitude|x_wgs.*|point_lon|קו[ _]?אורך|אורך)$/i,
  x: /^(x|east|easting|itm_?x|x_?itm|point_x|מזרח|נ\.?צ\.? ?x)$/i, y: /^(y|north|northing|itm_?y|y_?itm|point_y|צפון|נ\.?צ\.? ?y)$/i,
};
function table(rows, crsOut) {
  const head = rows[0].map((h) => String(h).trim());
  const find = (re) => head.findIndex((h) => re.test(h));
  let ix = find(COLS.lon), iy = find(COLS.lat);
  if (ix < 0 || iy < 0) { ix = find(COLS.x); iy = find(COLS.y); }
  if (ix < 0 || iy < 0) return null;
  const features = [];
  for (const r of rows.slice(1)) {
    let x = parseFloat(String(r[ix]).replace(',', '.')), y = parseFloat(String(r[iy]).replace(',', '.'));
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    if (Math.abs(x) > 180 || Math.abs(y) > 90) { // רשת: ITM, או הרשת הישנה (בקירוב)
      if (x > 80000 && x < 320000 && y > 350000 && y < 820000) [x, y] = fromGrid('itm', x, y);
      else if (x > 80000 && x < 320000 && y > 0 && y < 350000) [x, y] = fromGrid('itm', x + 50000, y + 500000);
      else if (x > 500000 && x < 900000 && y > 3200000) [x, y] = fromGrid('utm', x, y);
      else continue;
      crsOut.add('ITM');
    } else crsOut.add('WGS84');
    features.push(point(x, y, Object.fromEntries(head.map((h, i) => [h || `col${i + 1}`, r[i] ?? '']))));
  }
  return features.length ? features : null;
}

// --- GeoJSON (גם מה שמחזירה ספריית ה-SHP) -------------------------------------------------
function geojson(data, layerName, layers) {
  const list = data.type === 'FeatureCollection' ? data.features : data.type === 'Feature' ? [data] : data.type ? [{ geometry: data, properties: {} }] : [];
  const out = [];
  for (const f of list || []) {
    const g = f.geometry; if (!g?.coordinates) continue;
    let c = g.coordinates; while (Array.isArray(c[0])) c = c[0];
    if (Math.abs(c[0]) > 180 || Math.abs(c[1]) > 90) fail('crs'); // ללא קובץ prj לא ניתן להמיר
    const attrs = f.properties || {};
    out.push(feature(g.type, g.coordinates, attrs, g.type === 'Point' && label(attrs) ? { text: label(attrs) } : {}));
  }
  if (out.length) layers.set(layerName, out);
}

export async function readGeoFile(file) {
  const ext = file.name.split('.').pop().toLowerCase(), base = file.name.replace(/\.[^.]+$/, '');
  let layers = new Map(); const crs = new Set(['WGS84']);
  if (ext === 'zip') {
    const shp = (await import('../vendor/shp.js')).default;
    const r = await shp(await file.arrayBuffer());
    (Array.isArray(r) ? r : [r]).forEach((fc) => geojson(fc, (fc.fileName || base).split('/').pop(), layers));
  } else if (ext === 'kml') layers = kml(await file.text());
  else if (ext === 'kmz') {
    const files = await unzip(await file.arrayBuffer());
    const name = [...files.keys()].find((n) => /\.kml$/i.test(n)) || fail('empty');
    layers = kml(await files.get(name)());
  } else if (ext === 'gpx') layers = gpx(await file.text());
  else if (ext === 'geojson' || ext === 'json') geojson(JSON.parse(await file.text()), base, layers);
  else {
    crs.clear();
    const sheets = ext === 'csv' ? [[base, csvRows((await file.text()).replace(/^﻿/, ''))]] : await xlsxSheets(await file.arrayBuffer());
    for (const [name, rows] of sheets) { const f = rows.length > 1 && table(rows, crs); if (f) layers.set(name, f); }
    if (!layers.size) fail('columns');
  }
  for (const [k, v] of layers) if (!v.length) layers.delete(k);
  if (!layers.size) fail('empty');
  return { layers, crs: [...crs].join(', ') };
}
