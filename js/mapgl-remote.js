// חישה מרחוק: תצלומי לוויין Sentinel-2 (חינם וללא מפתח) מתוך מאגר הקבצים הציבורי של AWS.
// בוחרים תאריך ומדד (צבע אמיתי, צמחייה, לחות, שריפה), משווים בין תאריכים, לוחצים לערך בנקודה ורואים מגמה שנתית.
// הקריאה היא רק של החלון שמעל רמת הנדיב מתוך כל קובץ (Cloud Optimized GeoTIFF), והחישוב בדפדפן.
import { toGrid, fromGrid } from './geo-grid.js';
import { t, lang } from './i18n.js';
import { PRESETS, trendRange, collectSeries, slopePerYear, labelOf, trendChart, rainFor } from './mapgl-trend.js';
import { setOverlay, removeOverlay } from './mapgl-overlay.js';
import { paletteControl } from './rs-palettes.js';
import { initLab } from './rs-lab.js';

const BUCKET = 'https://sentinel-cogs.s3.us-west-2.amazonaws.com/';
const TILE = 'sentinel-s2-l2a-cogs/36/S/XB/';
const BOUNDARY = 'abbaafda33bc457998158d8bf818107f';
// חלון הצפייה (UTM 36N, מטרים): רמת הנדיב וסביבתה, כולל חוף הים
const WIN = (() => {
  const [x0, y0] = toGrid('utm', 34.890, 32.500), [x1, y1] = toGrid('utm', 34.985, 32.590);
  const snap = (v) => Math.round(v / 20) * 20;
  return [snap(x0), snap(y0), snap(x1), snap(y1)];
})();
const W = (WIN[2] - WIN[0]) / 10, H = (WIN[3] - WIN[1]) / 10; // פיקסלים של 10 מטר
const CORNERS = [[WIN[0], WIN[3]], [WIN[2], WIN[3]], [WIN[2], WIN[1]], [WIN[0], WIN[1]]].map(([e, n]) => fromGrid('utm', e, n));

const ramp = (stops) => (v) => {
  if (v <= stops[0][0]) return stops[0][1];
  for (let i = 1; i < stops.length; i++) {
    const [b, cb] = stops[i], [a, ca] = stops[i - 1];
    if (v <= b) { const k = (v - a) / (b - a); return ca.map((c, j) => c + (cb[j] - c) * k); }
  }
  return stops[stops.length - 1][1];
};
// calc מקבל את ערכי ההחזרה (0–1) של הערוצים לפי הסדר ב-bands
const nd = (a, b) => (a + b > 0 ? Math.max(-1, Math.min(1, (a - b) / (a + b))) : NaN);
const INDICES = {
  ndvi: { group: 'מדדי צמחייה ושטח', name: 'צמחייה (NDVI)', bands: ['B08', 'B04'], calc: nd, range: [-0.1, 0.8], low: 'קרקע חשופה', high: 'צמחייה צפופה',
    stops: [[-0.1, [120, 110, 100]], [0.1, [199, 170, 120]], [0.25, [232, 221, 140]], [0.4, [163, 204, 88]], [0.6, [68, 148, 58]], [0.8, [12, 84, 40]]],
    about: 'מדד ירקות הצמחייה: ככל שגבוה יותר, יש יותר צמחייה ירוקה ופעילה.' },
  evi: { group: 'מדדי צמחייה ושטח', name: 'צמחייה צפופה (EVI)', bands: ['B08', 'B04', 'B02'], calc: (n, r, b) => Math.max(-1, Math.min(1, (2.5 * (n - r)) / (n + 6 * r - 7.5 * b + 1))), range: [0, 0.7], low: 'מעט צמחייה', high: 'הרבה צמחייה',
    stops: [[0, [190, 170, 140]], [0.2, [232, 221, 140]], [0.35, [163, 204, 88]], [0.5, [68, 148, 58]], [0.7, [12, 84, 40]]], about: 'כמו NDVI, רגיש יותר בצמחייה צפופה כמו חורש.' },
  savi: { group: 'מדדי צמחייה ושטח', name: 'צמחייה דלילה (SAVI)', bands: ['B08', 'B04'], calc: (n, r) => (1.5 * (n - r)) / (n + r + 0.5), range: [0, 0.7], low: 'קרקע חשופה', high: 'צמחייה',
    stops: [[0, [150, 120, 90]], [0.15, [220, 196, 140]], [0.3, [200, 214, 110]], [0.5, [90, 165, 65]], [0.7, [20, 95, 45]]], about: 'מפחית את השפעת צבע הקרקע, מתאים לבתה ולשטחים דלילים.' },
  ndmi: { group: 'מים ולחות', name: 'לחות בצמחייה (NDMI)', bands: ['B8A', 'B11'], calc: nd, range: [-0.3, 0.4], low: 'יבש', high: 'לח',
    stops: [[-0.3, [166, 97, 26]], [-0.1, [223, 194, 125]], [0.05, [240, 240, 225]], [0.2, [110, 190, 190]], [0.4, [1, 80, 140]]],
    about: 'תכולת המים בעלווה. ערך נמוך מעיד על עקת יובש ועל חומר דליק.' },
  ndwi: { group: 'מים ולחות', name: 'מים פתוחים (NDWI)', bands: ['B03', 'B08'], calc: nd, range: [-0.6, 0.4], low: 'יבשה', high: 'מים', water: true,
    stops: [[-0.6, [205, 190, 150]], [-0.2, [232, 228, 205]], [0, [160, 210, 230]], [0.4, [15, 80, 165]]], about: 'מדגיש גופי מים: בריכות, שלוליות חורף ומאגרים.' },
  nbr: { group: 'שריפה ובינוי', name: 'צלקות שריפה (NBR)', bands: ['B8A', 'B12'], calc: nd, range: [-0.3, 0.6], low: 'שרוף או חשוף', high: 'צמחייה בריאה',
    stops: [[-0.3, [110, 20, 20]], [0, [215, 90, 45]], [0.2, [245, 205, 120]], [0.4, [150, 195, 100]], [0.6, [30, 110, 55]]],
    about: 'מדגיש שטחים שרופים. בהשוואה בין לפני ואחרי שריפה רואים את היקף הפגיעה.' },
  ndbi: { group: 'שריפה ובינוי', name: 'שטח בנוי (NDBI)', bands: ['B11', 'B08'], calc: nd, range: [-0.4, 0.3], low: 'צמחייה', high: 'בנוי או חשוף',
    stops: [[-0.4, [40, 120, 60]], [-0.15, [200, 215, 150]], [0, [235, 232, 220]], [0.1, [215, 140, 120]], [0.3, [140, 40, 80]]], about: 'מדגיש בינוי, כבישים וקרקע חשופה.' },
  bsi: { group: 'שריפה ובינוי', name: 'קרקע חשופה (BSI)', bands: ['B11', 'B04', 'B08', 'B02'], calc: (sw, r, n, b) => nd(sw + r, n + b), range: [-0.3, 0.3], low: 'מכוסה', high: 'חשופה',
    stops: [[-0.3, [35, 110, 55]], [-0.1, [185, 210, 130]], [0.05, [235, 220, 170]], [0.15, [200, 140, 80]], [0.3, [130, 75, 40]]], about: 'איתור קרקע חשופה וסיכון לסחף.' },
  true: { group: 'תצלומים', name: 'תצלום בצבע אמיתי', bands: ['TCI'] },
  cir: { group: 'תצלומים', name: 'אינפרא-אדום צבעוני', bands: ['B08', 'B04', 'B03'], gain: [5000, 2500, 2500], about: 'צמחייה ירוקה נראית באדום. שימושי להבחנה בין סוגי צומח.' },
  swir: { group: 'תצלומים', name: 'אינפרא-אדום קצר (שריפות וגאולוגיה)', bands: ['B12', 'B8A', 'B04'], gain: [3500, 4500, 3000], about: 'חודר עשן ואובך; שטחים שרופים נראים בחום-אדום.' },
  agri: { group: 'תצלומים', name: 'חקלאות', bands: ['B11', 'B08', 'B02'], gain: [4000, 4500, 2500], about: 'גידולים פעילים בירוק בוהק, קרקע מעובדת בחום.' },
  scl: { group: 'תצלומים', name: 'סיווג כיסוי השטח', bands: ['SCL'], classes: [[4, 'צמחייה', [70, 150, 60]], [5, 'קרקע חשופה ובינוי', [214, 178, 120]], [6, 'מים', [40, 110, 200]], [7, 'לא מסווג', [170, 170, 170]], [3, 'צל ענן', [90, 90, 110]], [8, 'עננים', [225, 225, 235]], [9, 'עננים', [225, 225, 235]], [10, 'עננים', [225, 225, 235]], [2, 'צל', [60, 60, 60]], [11, 'שלג', [255, 255, 255]]],
    about: 'סיווג אוטומטי של הלוויין לכל פיקסל. אינו מדויק כמו סקר שטח.' },
  dem: { group: 'טופוגרפיה (ללא תאריך)', name: 'גובה', topo: true, range: [0, 250], low: 'מ׳', high: 'מ׳', digits: 0,
    stops: [[0, [46, 130, 90]], [60, [170, 200, 110]], [120, [235, 210, 130]], [180, [180, 120, 70]], [250, [245, 240, 235]]], about: 'גובה פני השטח מעל פני הים (מודל גבהים פתוח).' },
  slope: { group: 'טופוגרפיה (ללא תאריך)', name: 'שיפוע', topo: true, range: [0, 30], low: 'מישור', high: 'תלול', digits: 1,
    stops: [[0, [240, 242, 230]], [8, [240, 215, 140]], [18, [215, 120, 60]], [30, [130, 30, 30]]], about: 'שיפוע במעלות.' },
  aspect: { group: 'טופוגרפיה (ללא תאריך)', name: 'כיוון המדרון', topo: true, range: [0, 360], low: 'צפון', high: 'צפון', digits: 0,
    stops: [[0, [65, 105, 200]], [90, [235, 205, 80]], [180, [210, 75, 60]], [270, [80, 160, 100]], [360, [65, 105, 200]]], about: 'לאן פונה המדרון, במעלות מהצפון. מדרונות צפוניים לחים יותר.' },
};
const DIFF = ramp([[-0.3, [178, 24, 43]], [-0.12, [239, 138, 98]], [0, [247, 247, 247]], [0.12, [127, 191, 123]], [0.3, [27, 120, 55]]]);

let libPromise;
const loadLib = () => (libPromise ||= new Promise((ok, fail) => {
  const s = document.createElement('script'); s.src = 'vendor/geotiff.js';
  s.onload = () => ok(window.GeoTIFF); s.onerror = () => { libPromise = null; fail(new Error('geotiff')); };
  document.head.appendChild(s);
}));

// --- רשימת תצלומים לפי חודש ----------------------------------------------------------------
const months = new Map();
function scenesOf(y, m) {
  const key = `${y}/${m}`;
  if (!months.has(key)) {
    months.set(key, (async () => {
      const r = await fetch(`${BUCKET}?list-type=2&delimiter=/&prefix=${TILE}${key}/`);
      if (!r.ok) throw new Error(r.status);
      const ids = [...(await r.text()).matchAll(/<Prefix>[^<]*\/(S2[^/<]+)\/<\/Prefix>/g)].map((a) => a[1]);
      const all = await Promise.all(ids.map(async (id) => {
        try {
          const j = await (await fetch(`${BUCKET}${TILE}${key}/${id}/${id}.json`)).json();
          if (!covers(j.geometry)) return null; // תצלום שלא מגיע עד רמת הנדיב (קצה המסלול)
          const p = j.properties;
          return { id, base: `${BUCKET}${TILE}${key}/${id}/`, date: p.datetime.slice(0, 10), sat: (p.platform || id.slice(0, 3)).replace(/^sentinel-2|^S2/i, 'Sentinel-2').replace(/.$/, (x) => x.toUpperCase()), cloud: p['eo:cloud_cover'] ?? 100,
            offset: 0 }; // הערכים במאגר הזה כבר מתוקנים (גם כשהדגל boa_offset_applied כבוי)
        } catch { return null; }
      }));
      // תצלום אחד לכל תאריך
      const byDate = new Map();
      all.filter(Boolean).sort((a, b) => a.id.localeCompare(b.id)).forEach((s) => byDate.set(s.date, s));
      return [...byDate.values()].sort((a, b) => b.date.localeCompare(a.date));
    })().catch((e) => { months.delete(key); throw e; }));
  }
  return months.get(key);
}
function covers(geom) {
  const rings = geom.type === 'Polygon' ? [geom.coordinates[0]] : geom.coordinates.map((p) => p[0]);
  const inside = ([x, y]) => rings.some((r) => {
    let odd = false;
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > y) !== (r[j][1] > y) && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) odd = !odd;
    return odd;
  });
  return CORNERS.every(inside);
}

// --- קריאת ערוצים -------------------------------------------------------------------------
const cache = new Map(); // כתובת -> הבטחה למערך הפיקסלים בחלון
function band(scene, name) {
  const url = `${scene.base}${name}.tif`;
  if (!cache.has(url)) {
    cache.set(url, (async () => {
      const G = await loadLib();
      const image = await (await G.fromUrl(url)).getImage();
      const [ox, oy] = image.getOrigin(), [res] = image.getResolution();
      const window_ = [(WIN[0] - ox) / res, (oy - WIN[3]) / res, (WIN[2] - ox) / res, (oy - WIN[1]) / res].map(Math.round);
      // ערוצים של 20 מטר נדגמים לאותה רשת של 10 מטר
      return image.readRasters({ window: window_, width: W, height: H, resampleMethod: 'nearest', interleave: name === 'TCI' });
    })().catch((e) => { cache.delete(url); throw e; }));
    if (cache.size > 60) cache.delete(cache.keys().next().value);
  }
  return cache.get(url);
}
const files = new Map();
const open_ = (url) => {
  if (!files.has(url)) { files.set(url, loadLib().then((G) => G.fromUrl(url)).catch((e) => { files.delete(url); throw e; })); if (files.size > 300) files.delete(files.keys().next().value); }
  return files.get(url);
};
// grid: { bbox: UTM, width, height }
async function windowStats(scene, key, grid, keep, test) {
  const idx = INDICES[key];
  const read = async (name) => (await (await open_(`${scene.base}${name}.tif`)).readRasters({ bbox: grid.bbox, width: grid.width, height: grid.height, resampleMethod: 'nearest' }))[0];
  const [scl, ...bands] = await Promise.all(['SCL', ...idx.bands].map(read));
  const v = new Array(bands.length);
  let sum = 0, n = 0, clouds = 0, all = 0, matched = 0, min = Infinity, max = -Infinity;
  for (let i = 0; i < keep.length; i++) {
    if (!keep[i]) continue;
    all++;
    const c = scl[i];
    if (c === 3 || c === 8 || c === 9 || c === 10) { clouds++; continue; }
    if (c === 6 && !idx.water) continue;
    let ok = true;
    for (let k = 0; k < bands.length; k++) { if (!bands[k][i]) ok = false; v[k] = (bands[k][i] + scene.offset) / 10000; }
    if (!ok) continue;
    const value = idx.calc(...v);
    if (Number.isNaN(value)) continue;
    sum += value; n++; min = Math.min(min, value); max = Math.max(max, value);
    if (test?.(value)) matched++;
  }
  if (!n || clouds / all > 0.3) return null;
  return { mean: sum / n, min, max, matched: (matched / n) * all };
}

async function indexGrid(scene, key) {
  const idx = INDICES[key];
  const bands = (await Promise.all(idx.bands.map((n) => band(scene, n)))).map((r) => r[0]);
  const out = new Float32Array(W * H), v = new Array(bands.length);
  for (let i = 0; i < out.length; i++) {
    let ok = true;
    for (let k = 0; k < bands.length; k++) { if (!bands[k][i]) ok = false; v[k] = (bands[k][i] + scene.offset) / 10000; }
    out[i] = ok ? idx.calc(...v) : NaN;
  }
  return out;
}
// --- טופוגרפיה: אריחי גבהים פתוחים (Terrarium) שנדגמים לאותה רשת פיקסלים ---
let demPromise;
function elevation() {
  return (demPromise ||= (async () => {
    const Z = 14, n = 2 ** Z;
    const [tl, tr, , bl] = CORNERS.map(([lon, lat]) => [((lon + 180) / 360) * n, ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * n]);
    const xs = [tl[0], tr[0], bl[0], tr[0] + bl[0] - tl[0]], ys = [tl[1], tr[1], bl[1], tr[1] + bl[1] - tl[1]];
    const x0 = Math.floor(Math.min(...xs)), x1 = Math.floor(Math.max(...xs)), y0 = Math.floor(Math.min(...ys)), y1 = Math.floor(Math.max(...ys));
    const cv = document.createElement('canvas'); cv.width = (x1 - x0 + 1) * 256; cv.height = (y1 - y0 + 1) * 256;
    const g = cv.getContext('2d', { willReadFrequently: true });
    const jobs = [];
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) jobs.push(fetch(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${Z}/${x}/${y}.png`)
      .then((r) => { if (!r.ok) throw new Error(r.status); return r.blob(); })
      .then((b) => createImageBitmap(b, { colorSpaceConversion: 'none' })).then((im) => g.drawImage(im, (x - x0) * 256, (y - y0) * 256)));
    await Promise.all(jobs);
    const d = g.getImageData(0, 0, cv.width, cv.height).data;
    const at = (px, py) => { const i = (py * cv.width + px) * 4; return d[i] * 256 + d[i + 1] + d[i + 2] / 256 - 32768; };
    const out = new Float32Array(W * H);
    for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
      const u = (c + 0.5) / W, v = (r + 0.5) / H;
      const px = (tl[0] + (tr[0] - tl[0]) * u + (bl[0] - tl[0]) * v - x0) * 256 - 0.5, py = (tl[1] + (tr[1] - tl[1]) * u + (bl[1] - tl[1]) * v - y0) * 256 - 0.5;
      const ix = Math.max(0, Math.min(cv.width - 2, Math.floor(px))), iy = Math.max(0, Math.min(cv.height - 2, Math.floor(py))), fx = px - ix, fy = py - iy;
      out[r * W + c] = (at(ix, iy) * (1 - fx) + at(ix + 1, iy) * fx) * (1 - fy) + (at(ix, iy + 1) * (1 - fx) + at(ix + 1, iy + 1) * fx) * fy;
    }
    return out;
  })().catch((e) => { demPromise = null; throw e; }));
}
async function topoGrid(key) {
  const dem = await elevation();
  if (key === 'dem') return dem;
  const out = new Float32Array(W * H);
  const z = (c, r) => dem[Math.max(0, Math.min(H - 1, r)) * W + Math.max(0, Math.min(W - 1, c))];
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
    const dx = (z(c + 2, r) - z(c - 2, r)) / 40, dy = (z(c, r - 2) - z(c, r + 2)) / 40; // מזרח, צפון (חלון של 40 מ')
    const slope = (Math.atan(Math.hypot(dx, dy)) * 180) / Math.PI;
    out[r * W + c] = key === 'slope' ? slope : slope < 1 || z(c, r) <= 0 ? NaN : ((Math.atan2(-dx, -dy) * 180) / Math.PI + 360) % 360;
  }
  return out;
}

const cloudy = async (scene) => { // לפי שכבת הסיווג של הלוויין: 1 = עננים או צל ענן, 2 = מים
  const scl = (await band(scene, 'SCL'))[0];
  return Uint8Array.from(scl, (v) => (v === 3 || v === 8 || v === 9 || v === 10 ? 1 : v === 6 ? 2 : 0));
};

// ערך ממוצע של מדד בתוך טבעת (lon/lat), מהתצלום האחרון עם מעט עננים. משמש את דוח האזור
export async function areaIndex(ring, key) {
  const utm = ring.map((p) => toGrid('utm', p[0], p[1]));
  const xs = utm.map((p) => p[0]), ys = utm.map((p) => p[1]);
  const bbox = [Math.floor(Math.min(...xs) / 10) * 10, Math.floor(Math.min(...ys) / 10) * 10, Math.ceil(Math.max(...xs) / 10) * 10, Math.ceil(Math.max(...ys) / 10) * 10];
  const width = Math.min(600, Math.max(1, Math.round((bbox[2] - bbox[0]) / 10))), height = Math.min(600, Math.max(1, Math.round((bbox[3] - bbox[1]) / 10)));
  const keep = new Uint8Array(width * height);
  for (let r = 0; r < height; r++) for (let c = 0; c < width; c++) {
    const x = bbox[0] + ((c + 0.5) / width) * (bbox[2] - bbox[0]), y = bbox[3] - ((r + 0.5) / height) * (bbox[3] - bbox[1]);
    let odd = false;
    for (let i = 0, j = utm.length - 1; i < utm.length; j = i++) if ((utm[i][1] > y) !== (utm[j][1] > y) && x < ((utm[j][0] - utm[i][0]) * (y - utm[i][1])) / (utm[j][1] - utm[i][1]) + utm[i][0]) odd = !odd;
    keep[r * width + c] = odd ? 1 : 0;
  }
  const now = new Date();
  for (let back = 0; back < 4; back++) {
    const d = new Date(now.getFullYear(), now.getMonth() - back, 1);
    for (const scene of (await scenesOf(d.getFullYear(), d.getMonth() + 1)).filter((x) => x.cloud < 30).slice(0, 4)) {
      const st = await windowStats(scene, key, { bbox, width, height }, keep);
      if (st) return { ...st, date: scene.date };
    }
  }
  return null;
}

export function initRemote(ctx) {
  const { map } = ctx;
  const area = document.querySelector('.map-area'), menu = document.querySelector('#tools-menu');
  menu.querySelector('[data-an="toolbox"]').insertAdjacentHTML('afterend', '<button data-rs="open">חישה מרחוק (לוויין)</button>');
  const panel = document.createElement('div'); panel.className = 'acct-panel tools-panel an-panel rs-panel'; panel.hidden = true; area.appendChild(panel);
  let state = null; // { key, scene, other, grid, cloud }
  let run = 0, parkMask = null, tab = 'view';
  let colorOf = (idx, range, diff) => (diff ? DIFF : ramp(idx.stops)); // מוחלף כשנבחרת פלטה
  const fmtDate = (d) => new Date(`${d}T12:00:00`).toLocaleDateString(lang === 'en' ? 'en-GB' : lang === 'ar' ? 'ar' : 'he-IL');

  // מסכת גבול הפארק על רשת הפיקסלים (לחישוב ממוצעים בתוך הפארק בלבד)
  async function mask() {
    if (parkMask) return parkMask;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d', { willReadFrequently: true });
    const cfg = ctx.allLayers.find((l) => l.itemId === BOUNDARY);
    const L = await ctx.load(cfg);
    g.beginPath();
    L.geojson.features.forEach((ft) => {
      const polys = ft.geometry?.type === 'Polygon' ? [ft.geometry.coordinates] : ft.geometry?.coordinates || [];
      polys.forEach((rings) => rings.forEach((r) => {
        r.forEach(([lon, lat], i) => { const [e, n] = toGrid('utm', lon, lat); g[i ? 'lineTo' : 'moveTo']((e - WIN[0]) / 10, (WIN[3] - n) / 10); });
        g.closePath();
      }));
    });
    g.fill('evenodd');
    const d = g.getImageData(0, 0, W, H).data;
    return (parkMask = Uint8Array.from({ length: W * H }, (_, i) => (d[i * 4 + 3] > 127 ? 1 : 0)));
  }
  // אזור העניין: { type: 'park' | 'poly' | 'line' | 'point', coords }
  let roi = { type: 'park' }, drawing = null, pts = [];
  // הפיקסלים של אזור העניין; בקו – לפי סדר, כל 10 מטר, עם המרחק מתחילת הקו
  async function roiPixels() {
    const pixel = (e, n) => { const c = Math.floor((e - WIN[0]) / 10), r = Math.floor((WIN[3] - n) / 10); return c < 0 || c >= W || r < 0 || r >= H ? -1 : r * W + c; };
    if (roi.type === 'park') return { px: indices(await mask()) };
    const utm = roi.coords.map(([lon, lat]) => toGrid('utm', lon, lat));
    if (roi.rings) { // ישות שטחית משכבה: כל הטבעות, כולל חורים
      const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
      const g = cv.getContext('2d', { willReadFrequently: true });
      g.beginPath();
      roi.rings.forEach((ring) => { ring.forEach(([lon, lat], i) => { const [e, n] = toGrid('utm', lon, lat); g[i ? 'lineTo' : 'moveTo']((e - WIN[0]) / 10, (WIN[3] - n) / 10); }); g.closePath(); });
      g.fill('evenodd');
      const d = g.getImageData(0, 0, W, H).data;
      return { px: indices(Uint8Array.from({ length: W * H }, (_, i) => (d[i * 4 + 3] > 127 ? 1 : 0))) };
    }
    if (roi.type === 'point') return { px: [pixel(...utm[0])].filter((i) => i >= 0) };
    if (roi.type === 'line') {
      const px = [], dist = [];
      let total = 0;
      for (let k = 1; k < utm.length; k++) {
        const [a, b] = [utm[k - 1], utm[k]], len = Math.hypot(b[0] - a[0], b[1] - a[1]), steps = Math.max(1, Math.round(len / 10));
        for (let j = k > 1 ? 1 : 0; j <= steps; j++) {
          const i = pixel(a[0] + ((b[0] - a[0]) * j) / steps, a[1] + ((b[1] - a[1]) * j) / steps);
          if (i >= 0) { px.push(i); dist.push(total + (len * j) / steps); }
        }
        total += len;
      }
      return { px, dist, length: total };
    }
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d', { willReadFrequently: true });
    g.beginPath(); utm.forEach(([e, n], i) => g[i ? 'lineTo' : 'moveTo']((e - WIN[0]) / 10, (WIN[3] - n) / 10)); g.closePath(); g.fill();
    const d = g.getImageData(0, 0, W, H).data;
    return { px: indices(Uint8Array.from({ length: W * H }, (_, i) => (d[i * 4 + 3] > 127 ? 1 : 0))) };
  }
  const indices = (m) => { const out = []; for (let i = 0; i < m.length; i++) if (m[i]) out.push(i); return out; };
  function roiStats(grid, cloud, px) {
    const values = [];
    let clouds = 0;
    for (const i of px) { if (cloud?.[i] === 1) clouds++; else if (!Number.isNaN(grid[i])) values.push(grid[i]); }
    let sum = 0, min = Infinity, max = -Infinity;
    for (const v of values) { sum += v; min = Math.min(min, v); max = Math.max(max, v); }
    const n = values.length, mean = n ? sum / n : NaN;
    return { values, mean, min: n ? min : NaN, max: n ? max : NaN, std: n ? Math.sqrt(values.reduce((a, v) => a + (v - mean) ** 2, 0) / n) : NaN, clouds: px.length ? clouds / px.length : 0 };
  }
  const roiName = () => roi.label || t({ park: 'בתוך גבול הפארק', poly: 'בשטח ששרטטת', line: 'לאורך הקו', point: 'בנקודה שנבחרה' }[roi.type]);
  const save = (name, rows) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + rows.map((r) => r.join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); };

  function drawRoi(coords, type) {
    const feature = (geometry) => ({ type: 'Feature', properties: {}, geometry });
    const list = type === 'rings' ? coords.map((c) => feature({ type: 'LineString', coordinates: c })) : coords.map((c) => feature({ type: 'Point', coordinates: c }));
    if (type !== 'rings' && coords.length > 1) list.push(feature({ type: 'LineString', coordinates: type === 'poly' && coords.length > 2 ? [...coords, coords[0]] : coords }));
    const data = { type: 'FeatureCollection', features: list };
    if (map.getSource('rs-roi')) map.getSource('rs-roi').setData(data);
    else {
      map.addSource('rs-roi', { type: 'geojson', data });
      map.addLayer({ id: 'rs-roi-case', type: 'line', source: 'rs-roi', paint: { 'line-color': '#fff', 'line-width': 5 } });
      map.addLayer({ id: 'rs-roi-line', type: 'line', source: 'rs-roi', paint: { 'line-color': '#7c3aed', 'line-width': 2.5 } });
      map.addLayer({ id: 'rs-roi-pt', type: 'circle', source: 'rs-roi', filter: ['==', ['geometry-type'], 'Point'], paint: { 'circle-radius': 5, 'circle-color': '#7c3aed', 'circle-stroke-color': '#fff', 'circle-stroke-width': 2 } });
    }
    ['rs-roi-case', 'rs-roi-line', 'rs-roi-pt'].forEach((l) => map.moveLayer(l));
  }
  const removeRoi = () => { ['rs-roi-case', 'rs-roi-line', 'rs-roi-pt'].forEach((l) => map.getLayer(l) && map.removeLayer(l)); if (map.getSource('rs-roi')) map.removeSource('rs-roi'); };

  // --- ציור על המפה -------------------------------------------------------------------------
  const show = (canvas) => setOverlay(map, 'rs', canvas, CORNERS, +panel.querySelector('[data-op]').value / 100);
  function paint(colorAt) {
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d'), img = g.createImageData(W, H);
    for (let i = 0; i < W * H; i++) {
      const c = colorAt(i); if (!c) continue;
      img.data[i * 4] = c[0]; img.data[i * 4 + 1] = c[1]; img.data[i * 4 + 2] = c[2]; img.data[i * 4 + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    return cv;
  }

  // --- החלונית --------------------------------------------------------------------------------
  function close() {
    run++; state = null; panel.hidden = true; drawing = null; pts = []; roi = { type: 'park' }; window.__drawing = false; map.getCanvas().style.cursor = ''; map.doubleClickZoom.enable(); removeRoi();
    removeOverlay(map, 'rs'); removeOverlay(map, 'rs-q');
  }
  menu.querySelector('[data-rs="open"]').addEventListener('click', () => {
    menu.hidden = true;
    document.querySelector('.tools-panel:not([hidden]) .tbl-x')?.click();
    open();
  });

  function monthOptions() {
    const now = new Date(), out = [];
    for (let i = 0; i < 108; i++) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      out.push(`<option value="${d.getFullYear()}/${d.getMonth() + 1}">${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}</option>`);
    }
    return out.join('');
  }

  function open() {
    panel.innerHTML = `<div class="acct-head"><b>חישה מרחוק</b><button type="button" class="tbl-x" aria-label="סגירה">×</button></div>
      <div class="src-tabs rs-tabs" role="tablist">${[['view', 'תצוגה'], ['change', 'שינויים'], ['classify', 'סיווג'], ['insights', 'תובנות'], ['help', 'עזרה']].map(([v, x]) => `<button type="button" role="tab" data-tab="${v}" aria-selected="${v === 'view'}">${t(x)}</button>`).join('')}</div>
      <div data-pane="view"><label class="an-l">מה להציג?<select data-idx>${[...new Set(Object.values(INDICES).map((v) => v.group))].map((grp) => `<optgroup label="${t(grp)}">${Object.entries(INDICES).filter(([, v]) => v.group === grp).map(([k, v]) => `<option value="${k}">${t(v.name)}</option>`).join('')}</optgroup>`).join('')}</select></label>
      <div class="acct-msg" data-about></div>
      </div>
      <div data-common><div class="an-l" data-a-row>תאריך התצלום<div class="rs-date"><select data-month="a" aria-label="חודש">${monthOptions()}</select><select data-day="a" aria-label="תאריך"></select></div></div>
      <div class="rs-src" data-sat></div>
      <label class="rs-check" data-compare-row><input type="checkbox" data-compare> השוואה לתאריך קודם</label>
      <div class="an-l" data-b-row hidden>תאריך להשוואה<div class="rs-date"><select data-month="b" aria-label="חודש להשוואה">${monthOptions()}</select><select data-day="b" aria-label="תאריך להשוואה"></select></div></div>
      <div class="acct-msg" data-msg></div>
      <div class="an-l">איפה לנתח?<div class="rs-roi"><button type="button" data-roi="park" class="is-on">כל הפארק</button><button type="button" data-roi="poly">שטח</button><button type="button" data-roi="line">קו</button><button type="button" data-roi="point">נקודה</button><button type="button" data-roi="feature">${t('ישות משכבה')}</button></div></div>
      <div class="acct-row" data-finish-row hidden><button type="button" class="acct-more" data-finish>סיום השרטוט</button></div></div>
      <div data-pane="change" hidden></div><div data-pane="classify" hidden></div><div data-pane="insights" hidden></div><div data-pane="help" hidden></div>
      <div data-pane="view">
      <div data-legend></div>
      <div data-pal-slot></div>
      <div data-stats></div>
      <div data-profile></div>
      <details class="an-d" data-query-box><summary>תחקור: איפה הערך מעל או מתחת לסף?</summary>
        <div class="rs-query"><select data-qop><option value="">ללא</option><option value="gt">מעל</option><option value="lt">מתחת ל־</option><option value="between">בין</option></select>
        <input data-q1 type="number" step="0.05" value="0.3" aria-label="ערך"><input data-q2 type="number" step="0.05" value="0.6" aria-label="ערך עליון" hidden></div>
        <div data-qout></div></details>
      </div>
      <label class="an-l" data-op-row>שקיפות<input data-op type="range" min="20" max="100" value="85"></label>
      <div data-pane="view"><details class="an-d" data-trend-box><summary>מגמה לאורך זמן</summary>
        <label class="an-l">תקופה<select data-period>${PRESETS.map(([k, name]) => `<option value="${k}"${k === 'months' ? ' selected' : ''}>${t(name)}</option>`).join('')}</select></label>
        <div class="rs-custom" data-custom hidden><label class="an-l">מתאריך<input data-from type="date" min="2017-01-01"></label><label class="an-l">עד תאריך<input data-to type="date"></label>
          <label class="an-l">נקודה לכל<select data-step><option value="day">תצלום</option><option value="week">שבוע</option><option value="month" selected>חודש</option><option value="year">שנה</option></select></label></div>
        <label class="rs-check"><input type="checkbox" data-rain checked> להציג גם משקעים</label>
        <button type="button" class="acct-more" data-trend>הצגת המגמה</button>
        <div data-chart></div></details></div>
      <div class="rs-src" dir="ltr">Contains modified Copernicus Sentinel data · Earth Search / AWS</div>`;
    panel.hidden = false;
    const q = (s) => panel.querySelector(s);
    const msg = q('[data-msg]');
    q('.tbl-x').addEventListener('click', close);
    const scenes = { a: [], b: [] };
    const day = (k) => scenes[k].find((s) => s.id === q(`[data-day="${k}"]`).value);

    async function fillDays(k) {
      const sel = q(`[data-day="${k}"]`);
      const [y, m] = q(`[data-month="${k}"]`).value.split('/');
      sel.innerHTML = `<option value="">${t('טוען…')}</option>`;
      const list = await scenesOf(y, m);
      if (q(`[data-month="${k}"]`).value !== `${y}/${m}`) return false;
      scenes[k] = list;
      sel.innerHTML = list.length ? list.map((s) => `<option value="${s.id}">${fmtDate(s.date)} · ${t('עננות')} ${Math.round(s.cloud)}%</option>`).join('') : `<option value="">${t('אין תצלומים בחודש זה')}</option>`;
      const best = list.find((s) => s.cloud < 5) || [...list].sort((a, b) => a.cloud - b.cloud)[0]; // התאריך הבהיר האחרון
      if (best) sel.value = best.id;
      return !!best;
    }
    // החודש האחרון (החל מ-from) שיש בו תצלום
    async function firstMonth(k, from) {
      const sel = q(`[data-month="${k}"]`);
      for (let i = from; i < from + 6 && i < sel.options.length; i++) {
        sel.selectedIndex = i;
        if (await fillDays(k)) return;
      }
    }

    async function render() {
      const id = ++run;
      const key = q('[data-idx]').value, idx = INDICES[key], numeric = !!idx.range, dated = !idx.topo;
      const compare = q('[data-compare]').checked && numeric && dated;
      const scene = dated ? day('a') : null, other = compare ? day('b') : null;
      q('[data-sat]').textContent = dated && scene ? `${t('לוויין')}: ${scene.sat} · ${t('פיקסל של 10 מטר')}` : '';
      if (tab !== 'view') return;
      q('[data-a-row]').hidden = !dated;
      q('[data-compare-row]').hidden = !(numeric && dated);
      q('[data-b-row]').hidden = !compare;
      q('[data-about]').textContent = t(idx.about || '');
      q('[data-trend-box]').hidden = !(numeric && dated);
      q('[data-query-box]').hidden = !numeric;
      if (dated && (!scene || (compare && !other))) return;
      msg.textContent = t(dated ? 'טוען תצלום מהלוויין…' : 'טוען מודל גבהים…');
      try {
        let canvas, grid = null, cloud = null, classes = null, before = null;
        if (key === 'true') {
          const rgb = await band(scene, 'TCI');
          const lut = Uint8Array.from({ length: 256 }, (_, v) => Math.round(255 * (v / 255) ** 0.75)); // הבהרה קלה
          canvas = paint((i) => (rgb[i * 3] || rgb[i * 3 + 1] ? [lut[rgb[i * 3]], lut[rgb[i * 3 + 1]], lut[rgb[i * 3 + 2]]] : null));
        } else if (idx.gain) {
          const bands = (await Promise.all(idx.bands.map((n) => band(scene, n)))).map((r) => r[0]);
          canvas = paint((i) => (bands[0][i] ? bands.map((b, k) => Math.max(0, Math.min(255, ((b[i] + scene.offset) / idx.gain[k]) * 255))) : null));
        } else if (idx.classes) {
          classes = (await band(scene, 'SCL'))[0];
          const colors = new Map(idx.classes.map(([v, , c]) => [v, c]));
          canvas = paint((i) => colors.get(classes[i]));
        } else {
          if (idx.topo) grid = await topoGrid(key);
          else {
            [grid, cloud] = await Promise.all([indexGrid(scene, key), cloudy(scene)]);
            grid = grid.map((v, i) => (cloud[i] === 1 || (cloud[i] === 2 && !idx.water) ? NaN : v)); // עננים (ומים) לא נצבעים
          }
          if (compare) {
            const [old, oldCloud] = await Promise.all([indexGrid(other, key), cloudy(other)]);
            before = { grid: old, cloud: oldCloud };
            // ההפרש תמיד "מאוחר פחות מוקדם"
            const sign = scene.date >= other.date ? 1 : -1;
            const diff = grid.map((v, i) => (cloud[i] || oldCloud[i] ? NaN : (v - old[i]) * sign));
            const dc = colorOf(idx, [-0.3, 0.3], true);
            canvas = paint((i) => (Number.isNaN(diff[i]) ? null : dc(diff[i])));
            before.diff = diff;
          } else {
            const color = colorOf(idx, idx.range);
            canvas = paint((i) => (Number.isNaN(grid[i]) ? null : color(grid[i])));
          }
        }
        if (id !== run) return;
        state = { key, idx, grid, cloud, classes, before, scene, other };
        show(canvas);
        msg.textContent = '';
        legend(idx, compare);
        await analyze();
      } catch (e) {
        console.warn(e);
        if (id === run) msg.textContent = t('לא ניתן לטעון את התצלום. בדקו את החיבור ונסו שוב.');
      }
    }

    // סטטיסטיקה, התפלגות ופרופיל לאזור שנבחר
    async function analyze() {
      const box = q('[data-stats]'), prof = q('[data-profile]');
      box.innerHTML = ''; prof.innerHTML = ''; q('[data-chart]').innerHTML = ''; q('[data-qout]').innerHTML = ''; removeOverlay(map, 'rs-q'); trendRun++;
      if (!state || (roi.type !== 'park' && !roi.coords)) return;
      const { idx, grid, cloud, classes, before, scene, other } = state;
      if (!grid && !classes) { box.innerHTML = `<div class="acct-msg">${t('בתצלום אין ערכים מספריים. בחרו מדד כדי לנתח.')}</div>`; return; }
      const { px, dist, length } = await roiPixels();
      if (!px.length) { box.innerHTML = `<div class="acct-msg">${t('האזור מחוץ לתחום התצלום.')}</div>`; return; }
      const d = idx.digits ?? 2;
      const fmt = (v) => (Number.isNaN(v) ? '—' : v.toFixed(d));
      const size = roi.type === 'line' ? `${Math.round(length).toLocaleString()} ${t('מטר')}` : roi.type === 'point' ? '' : `${Math.round(px.length / 10).toLocaleString()} ${t('דונם')}`;
      const head = `<div class="rs-title">${roiName()}${size ? ` · ${size}` : ''}</div>`;
      const bars = (rows) => `<div class="an-groups">${rows.filter((r) => r.n).map((r) => `<div class="an-g"><span><em style="background:rgb(${r.color.map(Math.round).join(',')})"></em>${r.label}</span><b>${roi.type === 'line' ? `${Math.round((r.n / px.length) * 100)}%` : `${(r.n / 10).toLocaleString(undefined, { maximumFractionDigits: 0 })} ${t('דונם')} · ${Math.round((r.n / px.length) * 100)}%`}</b></div>`).join('')}</div>`;
      if (classes) {
        const rows = new Map();
        for (const i of px) { const c = idx.classes.find((x) => x[0] === classes[i]); if (!c) continue; const r = rows.get(c[1]) || { label: t(c[1]), color: c[2], n: 0 }; r.n++; rows.set(c[1], r); }
        box.innerHTML = head + (roi.type === 'point' ? `<div class="rs-stat"><span>${[...rows.values()][0]?.label || '—'}</span></div>` : bars([...rows.values()].sort((a, b) => b.n - a.n)));
        return;
      }
      const shown = before ? before.diff : grid;
      query().catch(console.warn);
      const now = roiStats(grid, cloud, px);
      const row = (label, v) => `<div class="rs-stat"><span>${label}</span><b dir="ltr">${v}</b></div>`;
      let html = head;
      if (before) {
        const then = roiStats(before.grid, before.cloud, px);
        html += row(fmtDate(scene.date), fmt(now.mean)) + row(fmtDate(other.date), fmt(then.mean));
      } else if (roi.type === 'point') html += row(t('הערך בנקודה'), fmt(now.mean));
      else html += row(t('ממוצע'), fmt(now.mean)) + `<div class="rs-mini"><span>${t('מינימום')} <b dir="ltr">${fmt(now.min)}</b></span><span>${t('מקסימום')} <b dir="ltr">${fmt(now.max)}</b></span><span>${t('סטיית תקן')} <b dir="ltr">${fmt(now.std)}</b></span></div>`;
      if (roi.type !== 'point') { // התפלגות לחמש דרגות
        const [lo, hi] = before ? [-0.25, 0.25] : idx.range, color = before ? colorOf(idx, [-0.3, 0.3], true) : colorOf(idx, idx.range);
        const step = (hi - lo) / 5;
        const rows = Array.from({ length: 5 }, (_, k) => ({ label: `<span dir="ltr">${k === 0 ? `< ${(lo + step).toFixed(d)}` : k === 4 ? `> ${(hi - step).toFixed(d)}` : `${(lo + k * step).toFixed(d)} … ${(lo + (k + 1) * step).toFixed(d)}`}</span>`, color: color(lo + (k + 0.5) * step), n: 0 }));
        for (const i of px) { const v = shown[i]; if (!Number.isNaN(v)) rows[Math.max(0, Math.min(4, Math.floor((v - lo) / step)))].n++; }
        html += bars(rows);
      }
      if (now.clouds > 0.05) html += `<div class="acct-msg">${t('שימו לב: עננים מעל חלק מהאזור')} (${Math.round(now.clouds * 100)}%)</div>`;
      box.innerHTML = html;
      if (roi.type === 'line') {
        const data = px.map((i, k) => ({ x: dist[k], v: shown[i] })).filter((p) => !Number.isNaN(p.v));
        if (data.length > 1) {
          lineChart(prof, data, before ? colorOf(idx, [-0.3, 0.3], true) : colorOf(idx, idx.range), { title: `${t('חתך לאורך הקו')} · ${t(idx.name)}`, d, label: (x) => `${Math.round(x)} ${t('מ׳')}`, ticks: 4 });
          prof.insertAdjacentHTML('beforeend', `<button type="button" class="acct-more" data-csv>${t('הורדת החתך (CSV)')}</button>`);
          prof.querySelector('[data-csv]').addEventListener('click', () => save('profile.csv', [['distance_m', 'value'], ...data.map((p) => [Math.round(p.x), p.v.toFixed(3)])]));
        }
      }
    }

    function lineChart(box, data, color, { title, d, label, ticks }) {
      const w = 360, h = 150, pad = { l: 32, r: 10, t: 8, b: 20 };
      const vals = data.map((p) => p.v);
      const step = d ? 0.1 : 10;
      const lo = Math.floor(Math.min(...vals) / step) * step, hi = Math.max(lo + step, Math.ceil(Math.max(...vals) / step) * step);
      const x0 = data[0].x, x1 = data[data.length - 1].x;
      const x = (v) => pad.l + ((v - x0) / (x1 - x0 || 1)) * (w - pad.l - pad.r);
      const y = (v) => pad.t + ((hi - v) / (hi - lo)) * (h - pad.t - pad.b);
      box.innerHTML = `<div class="rs-title">${title}</div><svg viewBox="0 0 ${w} ${h}" dir="ltr" role="img">
        ${[lo, (lo + hi) / 2, hi].map((v) => `<line x1="${pad.l}" x2="${w - pad.r}" y1="${y(v)}" y2="${y(v)}" stroke="#e3ecef"/><text x="${pad.l - 4}" y="${y(v) + 3}" text-anchor="end">${v.toFixed(d)}</text>`).join('')}
        <polyline fill="none" stroke="#0f5a6e" stroke-width="1.8" points="${data.map((p) => `${x(p.x).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ')}"/>
        ${data.length > 40 ? '' : data.map((p) => `<circle cx="${x(p.x)}" cy="${y(p.v)}" r="4" fill="rgb(${color(p.v).map(Math.round).join(',')})" stroke="#0f5a6e"><title>${label(p.x)}: ${p.v.toFixed(d)}</title></circle>`).join('')}
        ${Array.from({ length: ticks }, (_, i) => x0 + ((x1 - x0) * i) / (ticks - 1)).map((v, i) => `<text x="${x(v)}" y="${h - 5}" text-anchor="${i === 0 ? 'start' : i === ticks - 1 ? 'end' : 'middle'}">${label(v)}</text>`).join('')}
        </svg>`;
    }

    function legend(idx, compare) {
      const box = q('[data-legend]');
      if (idx.classes) {
        const seen = new Map(idx.classes.map(([, name, c]) => [name, c]));
        box.innerHTML = `<div class="rs-mini">${[...seen].slice(0, 4).map(([name, c]) => `<span><em style="background:rgb(${c.join(',')})"></em>${t(name)}</span>`).join('')}</div>`;
        return;
      }
      if (!idx.range) { box.innerHTML = ''; return; }
      const [lo, hi] = compare ? [-0.3, 0.3] : idx.range;
      const color = colorOf(idx, [lo, hi], compare);
      const stops = Array.from({ length: 9 }, (_, i) => `rgb(${color(lo + ((hi - lo) * i) / 8).map(Math.round).join(',')})`);
      box.innerHTML = `<div class="rs-ramp" dir="ltr" style="background:linear-gradient(to right,${stops.join(',')})"></div>
        <div class="rs-ends" dir="ltr"><span>${lo} ${t(compare ? 'ירידה' : idx.low)}</span><span>${t(compare ? 'עלייה' : idx.high)} ${hi}</span></div>
`;
    }

    // --- תחקור: הדגשת הפיקסלים שעונים לתנאי ---
    const condition = () => {
      const op = q('[data-qop]').value, a = +q('[data-q1]').value, b = +q('[data-q2]').value;
      if (!op) return null;
      return op === 'gt' ? (v) => v > a : op === 'lt' ? (v) => v < a : (v) => v >= Math.min(a, b) && v <= Math.max(a, b);
    };
    async function query() {
      const out = q('[data-qout]'), test = condition();
      q('[data-q2]').hidden = q('[data-qop]').value !== 'between';
      out.innerHTML = ''; removeOverlay(map, 'rs-q');
      if (!test || !state?.grid || (roi.type !== 'park' && !roi.coords)) return;
      const { px } = await roiPixels();
      const shown = state.before ? state.before.diff : state.grid;
      const hit = new Uint8Array(W * H);
      let n = 0, total = 0;
      for (const i of px) { const v = shown[i]; if (Number.isNaN(v)) continue; total++; if (test(v)) { n++; hit[i] = 1; } }
      setOverlay(map, 'rs-q', paint((i) => (hit[i] ? [224, 0, 180] : null)), CORNERS, 0.9);
      out.innerHTML = `<div class="rs-stat"><span><em style="background:#e000b4"></em>${t('עונים לתנאי')}</span><b>${total ? Math.round((n / total) * 100) : 0}%${roi.type === 'park' || roi.type === 'poly' ? ` · ${Math.round(n / 10).toLocaleString()} ${t('דונם')}` : ''}</b></div>`;
    }

    // --- מגמה לאורך זמן לאזור שנבחר ---
    let trendRun = 0;
    async function trend() {
      const key = q('[data-idx]').value, idx = INDICES[key]; if (!idx.range || idx.topo) return;
      const box = q('[data-chart]'), id = ++trendRun;
      const alive = () => id === trendRun && !panel.hidden && box.isConnected;
      const say = (text) => { box.innerHTML = `<div class="acct-msg">${text}</div>`; return alive(); };
      if (roi.type !== 'park' && !roi.coords) { say(t('שרטטו קודם את האזור על המפה.')); return; }
      say(t('מחפש תצלומים…'));
      const range = trendRange(q('[data-period]').value, q('[data-from]').value, q('[data-to]').value, q('[data-step]').value);
      if (!range.from || !range.to || range.from > range.to) { say(t('בחרו תאריך התחלה וסיום.')); return; }
      try {
        const { px } = await roiPixels();
        if (!px.length) { say(t('האזור מחוץ לתחום התצלום.')); return; }
        // חלון סביב האזור, ברזולוציה שמתאימה לגודלו
        const inside = new Uint8Array(W * H);
        let c0 = W, c1 = 0, r0 = H, r1 = 0;
        for (const i of px) { const c = i % W, r = (i - c) / W; inside[i] = 1; c0 = Math.min(c0, c); c1 = Math.max(c1, c); r0 = Math.min(r0, r); r1 = Math.max(r1, r); }
        const k = px.length > 20000 ? 4 : px.length > 2000 ? 2 : 1;
        const width = Math.ceil((c1 - c0 + 1) / k), height = Math.ceil((r1 - r0 + 1) / k);
        const grid = { width, height, bbox: [WIN[0] + c0 * 10, WIN[3] - (r0 + height * k) * 10, WIN[0] + (c0 + width * k) * 10, WIN[3] - r0 * 10] };
        const keep = new Uint8Array(width * height);
        for (let r = 0; r < height; r++) for (let c = 0; c < width; c++) keep[r * width + c] = inside[Math.min(H - 1, r0 + r * k + (k >> 1)) * W + Math.min(W - 1, c0 + c * k + (k >> 1))];
        if (k === 1 || !keep.some(Boolean)) keep.fill(0), px.forEach((i) => { const c = Math.floor(((i % W) - c0) / k), r = Math.floor((Math.floor(i / W) - r0) / k); keep[r * width + c] = 1; });
        const test = condition();
        const series = await collectSeries(range, scenesOf, (scene) => windowStats(scene, key, grid, keep, test), say);
        if (!series || !alive()) return;
        if (series.points.length < 2) { say(t('אין מספיק תצלומים בהירים לגרף.')); return; }
        let rain = null;
        if (q('[data-rain]').checked) { rain = await rainFor(series.points, range, [34.945, 32.555]).catch(() => null); }
        if (!alive()) return;
        showSeries(box, series, range, idx, key, px.length, k, rain, test);
      } catch (e) { console.warn(e); say(t('לא ניתן לטעון את התצלום. בדקו את החיבור ונסו שוב.')); }
    }
    function showSeries(box, { points, thinned }, range, idx, key, pixels, k, rain, test) {
      const wantRain = q('[data-rain]').checked;
      const withArea = test && (roi.type === 'park' || roi.type === 'poly');
      // שטח שעונה לתנאי (דונם): כל פיקסל מוקטן הוא k² פיקסלים של 10 מטר
      points.forEach((p) => { p.dunam = (p.matched * k * k) / 10; });
      const draw = (measure) => {
        const line = slopePerYear(points, measure);
        const d = measure === 'mean' ? 2 : 0;
        const vals = points.map((p) => p[measure]);
        const change = vals[vals.length - 1] - vals[0];
        const best = points.reduce((a, b) => (b[measure] > a[measure] ? b : a)), worst = points.reduce((a, b) => (b[measure] < a[measure] ? b : a));
        q('[data-series]').innerHTML = `${trendChart({ points, key: measure, step: range.step, digits: d, rain, line, color: measure === 'mean' ? colorOf(idx, idx.range) : () => [224, 0, 180] })}
          <div class="rs-mini"><span>${t('שיא')}: <b dir="ltr">${best[measure].toFixed(d)}</b> (${labelOf(best, range.step)})</span><span>${t('שפל')}: <b dir="ltr">${worst[measure].toFixed(d)}</b> (${labelOf(worst, range.step)})</span>
          <span>${t('שינוי מתחילה לסוף')}: <b dir="ltr">${change > 0 ? '+' : ''}${change.toFixed(d)}</b></span>${line ? `<span style="color:#ea580c">${t('מגמה לשנה')}: <b dir="ltr">${line.k > 0 ? '+' : ''}${line.k.toFixed(d ? 3 : 0)}</b></span>` : ''}</div>`;
        q('[data-series]').querySelectorAll('[data-i]').forEach((c) => c.addEventListener('click', () => goTo(points[+c.dataset.i], range.step)));
      };
      box.innerHTML = `<div class="rs-title">${t(idx.name)} · ${roiName()}</div>
        ${withArea ? `<select data-measure><option value="mean">${t('ממוצע')}</option><option value="dunam">${t('שטח שעונה לתנאי (דונם)')}</option></select>` : ''}
        <div data-series></div>
        ${wantRain && !rain ? `<div class="acct-msg">${t('נתוני המשקעים אינם זמינים כרגע.')}</div>` : ''}
        ${thinned ? `<div class="acct-msg">${t('הטווח ארוך: מוצגות 80 נקודות לכל היותר.')}</div>` : ''}
        ${range.step === 'year' ? '' : `<div class="acct-msg">${t('לחיצה על נקודה מציגה את התצלום שלה במפה.')}</div>`}
        <button type="button" class="acct-more" data-csv>${t('הורדת המגמה (CSV)')}</button>`;
      box.querySelector('[data-measure]')?.addEventListener('change', (e) => draw(e.target.value));
      box.querySelector('[data-csv]').addEventListener('click', () => save(`${key}-trend.csv`, [['date', 'mean', 'min', 'max', ...(withArea ? ['matched_dunam'] : []), ...(rain ? ['rain_mm'] : [])],
        ...points.map((p, i) => [p.year || p.date, p.mean.toFixed(3), p.min.toFixed(3), p.max.toFixed(3), ...(withArea ? [p.dunam.toFixed(0)] : []), ...(rain ? [rain[i]?.toFixed(1) ?? ''] : [])])]));
      draw('mean');
    }
    // הצגת התצלום של נקודה בגרף (בלי לאבד את הגרף)
    async function goTo(point, step) {
      if (step === 'year') return;
      const [y, m] = point.date.split('-');
      q('[data-month="a"]').value = `${+y}/${+m}`;
      if (q('[data-month="a"]').value !== `${+y}/${+m}`) { msg.textContent = t('התאריך ישן מדי להצגה במפה.'); return; }
      await fillDays('a');
      const scene = scenes.a.find((s) => s.date === point.date);
      if (!scene) return;
      q('[data-day="a"]').value = scene.id;
      const chartHtml = [...q('[data-chart]').childNodes]; // הגרף נשמר בזמן החלפת התצלום
      await render();
      q('[data-chart]').replaceChildren(...chartHtml);
    }

    // --- בחירת אזור העניין ---
    state = null; tab = 'view';
    window.__drawing = true; // שלא ייפתחו חלונות מידע של שכבות בזמן שרטוט ובדיקת ערכים
    const finishRow = q('[data-finish-row]');
    function finish() {
      if (!drawing || pts.length < (drawing === 'poly' ? 3 : drawing === 'line' ? 2 : 1)) return;
      roi = { type: drawing, coords: pts };
      drawRoi(pts, drawing);
      drawing = null; pts = []; finishRow.hidden = true; msg.textContent = ''; map.getCanvas().style.cursor = '';
      setTimeout(() => map.doubleClickZoom.enable(), 300);
      analyze().catch(fail);
    }
    panel.onPick = (lngLat) => {
      if (!drawing) return;
      if (drawing === 'feature') return pickFeature(lngLat);
      const p = [lngLat.lng, lngLat.lat], last = pts[pts.length - 1];
      if (last) { const a = map.project(last), b = map.project(p); if (Math.hypot(a.x - b.x, a.y - b.y) < 6) return; } // לחיצה כפולה
      pts.push(p); drawRoi(pts, drawing);
      if (drawing === 'point') finish();
    };
    panel.onDouble = finish;
    q('[data-finish]').addEventListener('click', finish);
    panel.querySelectorAll('[data-roi]').forEach((b) => b.addEventListener('click', () => {
      const type = b.dataset.roi;
      panel.querySelectorAll('[data-roi]').forEach((x) => x.classList.toggle('is-on', x === b));
      removeRoi(); pts = []; q('[data-stats]').innerHTML = ''; q('[data-profile]').innerHTML = ''; q('[data-chart]').innerHTML = '';
      lab.stop();
      if (type === 'park') { drawing = null; roi = { type }; finishRow.hidden = true; msg.textContent = ''; map.getCanvas().style.cursor = ''; map.doubleClickZoom.enable(); analyze().catch(fail); return; }
      drawing = type; roi = { type }; finishRow.hidden = type === 'point' || type === 'feature'; map.getCanvas().style.cursor = 'crosshair'; map.doubleClickZoom.disable();
      msg.textContent = t({ poly: 'לחצו במפה על פינות השטח, ולחיצה כפולה לסיום.', line: 'לחצו במפה לאורך הקו, ולחיצה כפולה לסיום.', point: 'לחצו על נקודה במפה.', feature: 'לחצו במפה על ישות בשכבה דולקת (שטח, קו או נקודה).' }[type]);
    }));

    // בחירת ישות משכבה קיימת: לוקחים את הגאומטריה המלאה מנתוני השכבה (ולא את החתוכה מהאריח)
    function pickFeature(lngLat) {
      const at = map.project(lngLat), box = [[at.x - 6, at.y - 6], [at.x + 6, at.y + 6]];
      const hits = map.queryRenderedFeatures(box).filter((f) => /^src-/.test(f.source));
      const size = { Point: 0, LineString: 1, Polygon: 2 };
      // נקודה לפני קו לפני שטח; בין שטחים – העליון, ולא גבול הפארק
      hits.sort((a, b) => size[a.geometry.type.replace('Multi', '')] - size[b.geometry.type.replace('Multi', '')]);
      const hit = hits[0];
      if (!hit) { msg.textContent = t('אין שם ישות. הדליקו שכבה ולחצו על ישות בה.'); return; }
      const key = hit.source.slice(4), L = ctx.cache.get(key), cfg = ctx.allLayers.find((l) => ctx.layerKey(l) === key);
      const same = (ft) => Object.entries(hit.properties).every(([k, v]) => v === null || typeof v === 'object' || String(ft.properties?.[k]) === String(v));
      // כמה ישויות יכולות להיות עם אותם נתונים: בוחרים את זו שמכילה את הלחיצה, או הקרובה אליה
      const gap = ({ coordinates, type }) => {
        let best = Infinity, odd = false;
        const walk = (c) => {
          if (typeof c[0] === 'number') { best = Math.min(best, Math.hypot(c[0] - lngLat.lng, c[1] - lngLat.lat)); return; }
          if (/Polygon/.test(type) && typeof c[0]?.[0] === 'number') c.forEach(([x, y], i) => { const [px, py] = c[(i || c.length) - 1]; if ((y > lngLat.lat) !== (py > lngLat.lat) && lngLat.lng < ((px - x) * (lngLat.lat - y)) / (py - y) + x) odd = !odd; });
          c.forEach(walk);
        };
        walk(coordinates);
        return odd ? 0 : best;
      };
      const full = (L?.geojson?.features || []).filter((ft) => ft.geometry && same(ft)).sort((a, b) => gap(a.geometry) - gap(b.geometry))[0] || hit;
      const g = full.geometry, name = hit.properties.name || hit.properties.Name || hit.properties.NAME || hit.properties.LabelHeb;
      const label = `${cfg?.title || t('ישות')}${name ? ` · ${name}` : ''}`;
      removeRoi();
      if (/Polygon/.test(g.type)) {
        const rings = g.type === 'Polygon' ? g.coordinates : g.coordinates.flat();
        roi = { type: 'poly', rings, coords: rings[0], label }; drawRoi(rings, 'rings');
      } else if (/Line/.test(g.type)) {
        const coords = g.type === 'LineString' ? g.coordinates : g.coordinates.flat();
        roi = { type: 'line', coords, label }; drawRoi(coords, 'line');
        if (map.getLayer('rs-roi-pt')) map.removeLayer('rs-roi-pt');
      } else {
        const coords = [g.type === 'Point' ? g.coordinates : g.coordinates[0]];
        roi = { type: 'point', coords, label }; drawRoi(coords, 'point');
      }
      drawing = null; msg.textContent = `${t('נבחר')}: ${label}`; map.getCanvas().style.cursor = ''; setTimeout(() => map.doubleClickZoom.enable(), 300);
      if (tab === 'view') analyze().catch(fail);
    }

    // --- פלטת צבעים, לשוניות והכלים המתקדמים ---
    const palette = paletteControl(() => render());
    q('[data-pal-slot]').appendChild(palette.el);
    colorOf = (idx, range, diff) => palette.get(range) || (diff ? DIFF : ramp(idx.stops));
    const lab = initLab({
      ctx, map, W, H, INDICES, scenesOf, fmtDate, paint, colorOf: (idx, range) => colorOf(idx, range),
      sceneA: () => day('a'), sceneB: () => day('b'),
      showCanvas: (canvas) => show(canvas),
      clearRaster: () => { removeOverlay(map, 'rs'); removeOverlay(map, 'rs-q'); },
      toLonLat: (c, r) => fromGrid('utm', WIN[0] + c * 10, WIN[3] - r * 10).map((v) => +v.toFixed(6)),
      roiPixels: async () => ((roi.type !== 'park' && !roi.coords) ? [] : (await roiPixels()).px),
      parkPixels: async () => indices(await mask()),
      // רשת של מדד בתאריך, בלי עננים (ומים, חוץ ממדדי מים)
      grid: async (scene, key) => {
        const [g, cloud] = await Promise.all([indexGrid(scene, key), cloudy(scene)]);
        return g.map((v, i) => (cloud[i] === 1 || (cloud[i] === 2 && !INDICES[key].water && key !== 'ndvi') ? NaN : v));
      },
      outline: (rings) => { drawRoi(rings, 'rings'); },
      needsSecondDate: (on) => { if (tab === 'change') q('[data-b-row]').hidden = !on; },
    }, Object.fromEntries(['change', 'classify', 'insights', 'help'].map((k) => [k, panel.querySelector(`[data-pane="${k}"]`)])));
    async function setTab(next) {
      tab = next; lab.stop();
      panel.querySelectorAll('[data-tab]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === tab)));
      panel.querySelectorAll('[data-pane]').forEach((p) => { p.hidden = p.dataset.pane !== tab; });
      const data = tab === 'view' || tab === 'change' || tab === 'classify';
      q('[data-common]').hidden = !data; q('[data-op-row]').hidden = tab === 'help';
      removeOverlay(map, 'rs'); removeOverlay(map, 'rs-q');
      if (roi.type !== 'park' && roi.coords) drawRoi(roi.rings || roi.coords, roi.rings ? 'rings' : roi.type); else if (!drawing) removeRoi();
      q('[data-compare-row]').hidden = tab !== 'view';
      if (tab === 'view') return render();
      q('[data-a-row]').hidden = false;
      q('[data-b-row]').hidden = tab !== 'change';
      // לזיהוי שינויים נדרש תאריך שני: ברירת מחדל – אותו חודש לפני שנה
      if (tab === 'change') { if (!scenes.b.length) await firstMonth('b', q('[data-month="a"]').selectedIndex + 12).catch(fail); lab.syncMethod(); }
    }
    panel.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => setTab(b.dataset.tab).catch(fail)));

    q('[data-idx]').addEventListener('change', () => { q('[data-chart]').innerHTML = ''; state = null; render(); });
    q('[data-month="a"]').addEventListener('change', () => fillDays('a').then(render).catch(fail));
    q('[data-month="b"]').addEventListener('change', () => fillDays('b').then(render).catch(fail));
    q('[data-day="a"]').addEventListener('change', render);
    q('[data-day="b"]').addEventListener('change', render);
    q('[data-compare]').addEventListener('change', async (e) => {
      q('[data-b-row]').hidden = !e.target.checked;
      // ברירת מחדל להשוואה: אותו חודש לפני שנה
      if (e.target.checked && !scenes.b.length) await firstMonth('b', q('[data-month="a"]').selectedIndex + 12).catch(fail);
      render();
    });
    q('[data-op]').addEventListener('input', (e) => { if (map.getLayer('rs')) map.setPaintProperty('rs', 'raster-opacity', e.target.value / 100); });
    q('[data-trend]').addEventListener('click', trend);
    q('[data-period]').addEventListener('change', (e) => { q('[data-custom]').hidden = e.target.value !== 'custom'; });
    q('[data-to]').value = new Date().toISOString().slice(0, 10);
    q('[data-from]').value = new Date(Date.now() - 365 * 86400000).toISOString().slice(0, 10);
    ['[data-qop]', '[data-q1]', '[data-q2]'].forEach((x) => q(x).addEventListener('change', () => query().catch(fail)));
    function fail(e) { console.warn(e); msg.textContent = t('לא ניתן לטעון את התצלום. בדקו את החיבור ונסו שוב.'); }

    q('[data-about]').textContent = t(INDICES.ndvi.about);
    msg.textContent = t('מחפש תצלומים…');
    firstMonth('a', 0).then(() => { msg.textContent = ''; map.fitBounds([CORNERS[3], CORNERS[1]], { padding: { left: 420, right: 120, top: 20, bottom: 20 }, duration: 700 }); return render(); }).catch(fail);
  }

  map.on('click', (e) => { if (!panel.hidden) panel.onPick?.(e.lngLat); });
  map.on('dblclick', (e) => { if (!panel.hidden) { e.preventDefault(); panel.onDouble?.(); } });
}
