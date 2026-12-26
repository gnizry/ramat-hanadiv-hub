// צל לפי השמש: (1) צל שההרים והגבעות מטילים, והארה של המדרונות, מחושב ממודל הגבהים.
// (2) צל של מבנים ושל עצים המוצגים בתלת-ממד, לפי גובהם. הכול קירוב להמחשה.
import { treeList } from './mapgl-trees.js';

const RAD = Math.PI / 180;
// שטח החישוב: הפארק וסביבתו. אריחי גובה בזום 13 (כ-16 מטר לפיקסל)
const Z = 13, BOX = { west: 34.895, east: 34.995, south: 32.505, north: 32.605 };
const tileX = (lon) => ((lon + 180) / 360) * 2 ** Z;
const tileY = (lat) => ((1 - Math.asinh(Math.tan(lat * RAD)) / Math.PI) / 2) * 2 ** Z;
const lonOf = (x) => (x / 2 ** Z) * 360 - 180;
const latOf = (y) => Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / 2 ** Z))) / RAD;

let dem = null;
function loadDem(url) {
  dem ||= (async () => {
    const x0 = Math.floor(tileX(BOX.west)), x1 = Math.floor(tileX(BOX.east)), y0 = Math.floor(tileY(BOX.north)), y1 = Math.floor(tileY(BOX.south));
    const W = (x1 - x0 + 1) * 256, H = (y1 - y0 + 1) * 256;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d', { willReadFrequently: true });
    const jobs = [];
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) jobs.push(new Promise((ok, no) => {
      const img = new Image(); img.crossOrigin = 'anonymous';
      img.onload = () => { g.drawImage(img, (x - x0) * 256, (y - y0) * 256); ok(); }; img.onerror = no;
      img.src = url.replace('{z}', Z).replace('{x}', x).replace('{y}', y);
    }));
    await Promise.all(jobs);
    const px = g.getImageData(0, 0, W, H).data, h = new Float32Array(W * H);
    let max = 0;
    for (let i = 0; i < h.length; i++) { h[i] = Math.max(0, px[4 * i] * 256 + px[4 * i + 1] + px[4 * i + 2] / 256 - 32768); if (h[i] > max) max = h[i]; }
    const res = (40075016 * Math.cos(32.555 * RAD)) / (256 * 2 ** Z);
    const corners = [[lonOf(x0), latOf(y0)], [lonOf(x1 + 1), latOf(y0)], [lonOf(x1 + 1), latOf(y1 + 1)], [lonOf(x0), latOf(y1 + 1)]];
    return { h, W, H, max, res, corners };
  })().catch((e) => { dem = null; throw e; });
  return dem;
}

// תמונת הצל של השטח: כחול כהה בצל ובמדרון שפונה מהשמש, וחמים במדרון שפונה אליה
function paintTerrain({ h, W, H, max, res }, sun) {
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d'), img = g.createImageData(W, H), out = img.data;
  const dx = Math.sin(sun.az * RAD), dy = -Math.cos(sun.az * RAD), rise = Math.tan(Math.max(0.5, sun.alt) * RAD) * res;
  const sx = dx * Math.cos(sun.alt * RAD), sy = dy * Math.cos(sun.alt * RAD), sz = Math.sin(sun.alt * RAD);
  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      const i = y * W + x, z = h[i];
      // הולכים לכיוון השמש: אם השטח בדרך גבוה מקרן האור, הנקודה בצל
      let shadow = false;
      for (let s = 1.5; s < 260; s += 1 + s * 0.04) {
        const need = z + s * rise + 1.5;
        if (need > max) break;
        const px = Math.round(x + dx * s), py = Math.round(y + dy * s);
        if (px < 0 || py < 0 || px >= W || py >= H) break;
        if (h[py * W + px] > need) { shadow = true; break; }
      }
      const gx = (h[i + 1] - h[i - 1]) / (2 * res), gy = (h[i + W] - h[i - W]) / (2 * res);
      const facing = (sz - gx * sx - gy * sy) / Math.hypot(gx, gy, 1) - sz; // חיובי: פונה לשמש יותר ממישור
      let c = null;
      if (shadow) c = [18, 26, 62, 118];
      else if (facing < -0.02) c = [18, 26, 62, Math.min(105, -facing * 330)];
      else if (facing > 0.02) c = [255, 214, 120, Math.min(70, facing * 220)];
      // מטשטשים את קצות התמונה כדי שלא ייראה גבול
      if (c) { const edge = Math.min(1, Math.min(x, y, W - x, H - y) / 60); out.set([c[0], c[1], c[2], c[3] * edge], 4 * i); }
    }
  }
  g.putImageData(img, 0, 0);
  return cv.toDataURL();
}

// מעטפת קמורה של נקודות (לצורת הצל)
function hull(p) {
  p.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list) => { const h = []; for (const q of list) { while (h.length > 1 && cross(h.at(-2), h.at(-1), q) <= 0) h.pop(); h.push(q); } return h.slice(0, -1); };
  const ring = half(p).concat(half([...p].reverse()));
  return ring.concat([ring[0]]);
}

export function initShadows(map, demUrl) {
  let job = 0;
  const before = () => map.getStyle().layers.find((l) => l.type === 'symbol')?.id;
  const clearLayer = (id) => { if (map.getLayer(id)) map.removeLayer(id); if (map.getSource(id)) map.removeSource(id); };

  async function terrain(sun) {
    const mine = ++job;
    if (!sun || sun.alt <= 0) { clearLayer('sun-terrain'); return; }
    const d = await loadDem(demUrl);
    if (mine !== job) return;
    const url = paintTerrain(d, sun);
    if (map.getSource('sun-terrain')) { map.getSource('sun-terrain').updateImage({ url }); return; }
    map.addSource('sun-terrain', { type: 'image', url, coordinates: d.corners });
    map.addLayer({ id: 'sun-terrain', type: 'raster', source: 'sun-terrain', paint: { 'raster-fade-duration': 0 } }, before());
  }

  function objects(sun) {
    const features = [];
    if (sun && sun.alt > 2 && map.getZoom() >= 14.5) {
      const k = 1 / Math.tan(sun.alt * RAD), east = -Math.sin(sun.az * RAD), north = -Math.cos(sun.az * RAD);
      const mLat = 1 / 111320, mLon = 1 / (111320 * Math.cos(32.55 * RAD));
      const cast = (p, height) => { const len = Math.min(150, height * k); return [p[0] + east * len * mLon, p[1] + north * len * mLat]; };
      const add = (points) => features.push({ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [hull(points)] } });
      const bounds = map.getBounds();
      for (const t of treeList()) {
        if (features.length > 2500 || !bounds.contains(t.lngLat)) continue;
        const ring = Array.from({ length: 8 }, (_, i) => [t.lngLat[0] + Math.cos(i * 0.785) * (t.d / 2) * mLon, t.lngLat[1] + Math.sin(i * 0.785) * (t.d / 2) * mLat]);
        add([t.lngLat, ...ring.map((p) => cast(p, t.h * 0.75))]);
      }
      const layers = map.getStyle().layers.filter((l) => l.type === 'fill-extrusion').map((l) => l.id);
      if (layers.length) {
        for (const f of map.queryRenderedFeatures({ layers }).slice(0, 1500)) {
          const height = Number(f.properties.render_height ?? f.properties.height) || 4;
          const g = f.geometry, rings = g.type === 'Polygon' ? [g.coordinates[0]] : g.type === 'MultiPolygon' ? g.coordinates.map((c) => c[0]) : [];
          rings.forEach((r) => add([...r.map((p) => [...p]), ...r.map((p) => cast(p, height))]));
        }
      }
    }
    const data = { type: 'FeatureCollection', features };
    if (map.getSource('sun-objects')) { map.getSource('sun-objects').setData(data); return; }
    if (!features.length) return;
    map.addSource('sun-objects', { type: 'geojson', data });
    map.addLayer({ id: 'sun-objects', type: 'fill', source: 'sun-objects', paint: { 'fill-color': '#121a3e', 'fill-opacity': 0.34 } }, before());
  }

  return {
    terrain, objects,
    clear() { job++; clearLayer('sun-terrain'); clearLayer('sun-objects'); },
  };
}
