// חישה מרחוק: תצלומי לוויין Sentinel-2 (חינם וללא מפתח) מתוך מאגר הקבצים הציבורי של AWS.
// בוחרים תאריך ומדד (צבע אמיתי, צמחייה, לחות, שריפה), משווים בין תאריכים, לוחצים לערך בנקודה ורואים מגמה שנתית.
// הקריאה היא רק של החלון שמעל רמת הנדיב מתוך כל קובץ (Cloud Optimized GeoTIFF), והחישוב בדפדפן.
import { toGrid, fromGrid } from './geo-grid.js';
import { t, lang } from './i18n.js';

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
const INDICES = {
  true: { name: 'תצלום בצבע אמיתי', bands: ['TCI'] },
  ndvi: { name: 'צמחייה (NDVI)', bands: ['B08', 'B04'], range: [-0.1, 0.8], low: 'קרקע חשופה', high: 'צמחייה צפופה',
    stops: [[-0.1, [120, 110, 100]], [0.1, [199, 170, 120]], [0.25, [232, 221, 140]], [0.4, [163, 204, 88]], [0.6, [68, 148, 58]], [0.8, [12, 84, 40]]],
    about: 'מדד ירקות הצמחייה: ככל שגבוה יותר, יש יותר צמחייה ירוקה ופעילה.' },
  ndmi: { name: 'לחות בצמחייה (NDMI)', bands: ['B8A', 'B11'], range: [-0.3, 0.4], low: 'יבש', high: 'לח',
    stops: [[-0.3, [166, 97, 26]], [-0.1, [223, 194, 125]], [0.05, [240, 240, 225]], [0.2, [110, 190, 190]], [0.4, [1, 80, 140]]],
    about: 'תכולת המים בעלווה. ערך נמוך מעיד על עקת יובש ועל חומר דליק.' },
  nbr: { name: 'צלקות שריפה (NBR)', bands: ['B8A', 'B12'], range: [-0.3, 0.6], low: 'שרוף או חשוף', high: 'צמחייה בריאה',
    stops: [[-0.3, [110, 20, 20]], [0, [215, 90, 45]], [0.2, [245, 205, 120]], [0.4, [150, 195, 100]], [0.6, [30, 110, 55]]],
    about: 'מדגיש שטחים שרופים. בהשוואה בין לפני ואחרי שריפה רואים את היקף הפגיעה.' },
  cir: { name: 'אינפרא-אדום צבעוני', bands: ['B08', 'B04', 'B03'], about: 'צמחייה ירוקה נראית באדום. שימושי להבחנה בין סוגי צומח.' },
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
          return { id, base: `${BUCKET}${TILE}${key}/${id}/`, date: p.datetime.slice(0, 10), cloud: p['eo:cloud_cover'] ?? 100,
            offset: p['earthsearch:boa_offset_applied'] || parseFloat(p['s2:processing_baseline']) < 4 ? 0 : -1000 };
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
async function indexGrid(scene, key) {
  const [a, b] = (await Promise.all(INDICES[key].bands.map((n) => band(scene, n)))).map((r) => r[0]);
  const out = new Float32Array(W * H);
  for (let i = 0; i < out.length; i++) {
    const x = a[i] + scene.offset, y = b[i] + scene.offset;
    out[i] = a[i] && b[i] && x + y > 0 ? Math.max(-1, Math.min(1, (x - y) / (x + y))) : NaN;
  }
  return out;
}
const cloudy = async (scene) => { // לפי שכבת הסיווג של הלוויין: 1 = עננים או צל ענן, 2 = מים
  const scl = (await band(scene, 'SCL'))[0];
  return Uint8Array.from(scl, (v) => (v === 3 || v === 8 || v === 9 || v === 10 ? 1 : v === 6 ? 2 : 0));
};

export function initRemote(ctx) {
  const { map } = ctx;
  const area = document.querySelector('.map-area'), menu = document.querySelector('#tools-menu');
  menu.querySelector('[data-an="query"]').insertAdjacentHTML('afterend', '<button data-rs="open">חישה מרחוק (לוויין)</button>');
  const panel = document.createElement('div'); panel.className = 'acct-panel tools-panel an-panel rs-panel'; panel.hidden = true; area.appendChild(panel);
  let state = null; // { key, scene, other, grid, cloud }
  let marker = null, run = 0, parkMask = null;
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
  async function parkStats(grid, cloud) {
    const m = await mask();
    let sum = 0, n = 0, clouds = 0, all = 0;
    for (let i = 0; i < m.length; i++) {
      if (!m[i]) continue;
      all++;
      if (cloud[i] === 1) clouds++; else if (!Number.isNaN(grid[i])) { sum += grid[i]; n++; }
    }
    return { mean: n ? sum / n : NaN, clouds: all ? clouds / all : 0 };
  }

  // --- ציור על המפה -------------------------------------------------------------------------
  // התצלום מוגש למפה כאריחים (ולא כמקור תמונה בודד, שנחתך בתצוגת תלת-ממד)
  let picture = null, version = 0;
  const merc = CORNERS.map((c) => maplibregl.MercatorCoordinate.fromLngLat(c));
  maplibregl.addProtocol('rsimg', async ({ url }) => {
    const [z, x, y] = url.split('/').slice(-3).map(Number);
    const n = 256 * 2 ** z, tile = new OffscreenCanvas(256, 256), g = tile.getContext('2d');
    const [tl, tr, , bl] = merc; // המרה אפינית מפיקסל בתצלום לפיקסל באריח
    g.imageSmoothingEnabled = false;
    g.setTransform(((tr.x - tl.x) * n) / W, ((tr.y - tl.y) * n) / W, ((bl.x - tl.x) * n) / H, ((bl.y - tl.y) * n) / H, tl.x * n - x * 256, tl.y * n - y * 256);
    if (picture) g.drawImage(picture, 0, 0);
    return { data: await createImageBitmap(tile) };
  });
  function show(canvas) {
    picture = canvas;
    const tiles = [`rsimg://${++version}/{z}/{x}/{y}`];
    const opacity = +panel.querySelector('[data-op]').value / 100;
    if (map.getSource('rs')) map.getSource('rs').setTiles(tiles);
    else {
      const lngs = CORNERS.map((c) => c[0]), lats = CORNERS.map((c) => c[1]);
      map.addSource('rs', { type: 'raster', tiles, tileSize: 256, maxzoom: 16, bounds: [Math.min(...lngs), Math.min(...lats), Math.max(...lngs), Math.max(...lats)] });
      // מתחת לשכבות האטלס (קווים, נקודות ושמות) ומעל מפת הרקע
      const before = map.getStyle().layers.find((l) => l.source && /^(src|an-|draw)/i.test(l.source))?.id
        || map.getStyle().layers.find((l) => l.type === 'symbol')?.id;
      map.addLayer({ id: 'rs', type: 'raster', source: 'rs', paint: { 'raster-opacity': opacity, 'raster-resampling': 'nearest', 'raster-fade-duration': 0 } }, before);
    }
    map.setPaintProperty('rs', 'raster-opacity', opacity);
  }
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
    run++; state = null; panel.hidden = true; marker?.remove(); marker = null; window.__drawing = false;
    if (map.getLayer('rs')) map.removeLayer('rs');
    if (map.getSource('rs')) map.removeSource('rs');
  }
  menu.querySelector('[data-rs="open"]').addEventListener('click', () => {
    menu.hidden = true;
    document.querySelector('.tools-panel:not([hidden]) .tbl-x')?.click();
    open();
  });

  function monthOptions() {
    const now = new Date(), out = [];
    for (let i = 0; i < 48; i++) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      out.push(`<option value="${d.getFullYear()}/${d.getMonth() + 1}">${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}</option>`);
    }
    return out.join('');
  }

  function open() {
    panel.innerHTML = `<div class="acct-head"><b>חישה מרחוק</b><button type="button" class="tbl-x" aria-label="סגירה">×</button></div>
      <label class="an-l">מה להציג?<select data-idx>${Object.entries(INDICES).map(([k, v]) => `<option value="${k}"${k === 'ndvi' ? ' selected' : ''}>${t(v.name)}</option>`).join('')}</select></label>
      <div class="acct-msg" data-about></div>
      <div class="an-l">תאריך התצלום<div class="rs-date"><select data-month="a" aria-label="חודש">${monthOptions()}</select><select data-day="a" aria-label="תאריך"></select></div></div>
      <label class="rs-check"><input type="checkbox" data-compare> השוואה לתאריך קודם</label>
      <div class="an-l" data-b-row hidden>תאריך להשוואה<div class="rs-date"><select data-month="b" aria-label="חודש להשוואה">${monthOptions()}</select><select data-day="b" aria-label="תאריך להשוואה"></select></div></div>
      <div class="acct-msg" data-msg></div>
      <div data-legend></div>
      <div data-stats></div>
      <label class="an-l">שקיפות<input data-op type="range" min="20" max="100" value="85"></label>
      <button type="button" class="acct-more" data-trend>מגמה בשנה האחרונה</button>
      <div data-chart></div>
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
      const key = q('[data-idx]').value, idx = INDICES[key], compare = q('[data-compare]').checked && !!idx.range;
      const scene = day('a'), other = compare ? day('b') : null;
      q('[data-compare]').disabled = !idx.range;
      q('[data-b-row]').hidden = !compare;
      q('[data-about]').textContent = t(idx.about || '');
      q('[data-trend]').hidden = !idx.range;
      if (!scene || (compare && !other)) return;
      msg.textContent = t('טוען תצלום מהלוויין…');
      try {
        let canvas, grid = null, cloud = null, stats = '';
        if (key === 'true') {
          const rgb = await band(scene, 'TCI');
          const lut = Uint8Array.from({ length: 256 }, (_, v) => Math.round(255 * (v / 255) ** 0.75)); // הבהרה קלה
          canvas = paint((i) => (rgb[i * 3] || rgb[i * 3 + 1] ? [lut[rgb[i * 3]], lut[rgb[i * 3 + 1]], lut[rgb[i * 3 + 2]]] : null));
        } else if (key === 'cir') {
          const bands = (await Promise.all(idx.bands.map((n) => band(scene, n)))).map((r) => r[0]);
          canvas = paint((i) => bands.map((b) => Math.max(0, Math.min(255, ((b[i] + scene.offset) / (b === bands[0] ? 5000 : 2500)) * 255))));
        } else {
          [grid, cloud] = await Promise.all([indexGrid(scene, key), cloudy(scene)]);
          grid = grid.map((v, i) => (cloud[i] ? NaN : v)); // עננים ומים לא נצבעים
          const now = await parkStats(grid, cloud);
          const row = (label, v) => `<div class="rs-stat"><span>${label}</span><b dir="ltr">${Number.isNaN(v) ? '—' : v.toFixed(2)}</b></div>`;
          if (compare) {
            const [before, beforeCloud] = await Promise.all([indexGrid(other, key), cloudy(other)]);
            const then = await parkStats(before, beforeCloud);
            // ההפרש תמיד "מאוחר פחות מוקדם"
            const sign = scene.date >= other.date ? 1 : -1;
            const diff = grid.map((v, i) => (cloud[i] || beforeCloud[i] ? NaN : (v - before[i]) * sign));
            grid = diff;
            const ramp_ = DIFF;
            canvas = paint((i) => (Number.isNaN(diff[i]) ? null : ramp_(diff[i])));
            stats = row(`${t('ממוצע בפארק')} ${fmtDate(scene.date)}`, now.mean) + row(`${t('ממוצע בפארק')} ${fmtDate(other.date)}`, then.mean);
          } else {
            const color = ramp(idx.stops);
            canvas = paint((i) => (Number.isNaN(grid[i]) ? null : color(grid[i])));
            stats = row(t('ממוצע בתוך גבול הפארק'), now.mean);
          }
          if (now.clouds > 0.05) stats += `<div class="acct-msg">${t('שימו לב: עננים מעל חלק מהפארק')} (${Math.round(now.clouds * 100)}%)</div>`;
        }
        if (id !== run) return;
        state = { key, grid, compare };
        show(canvas);
        msg.textContent = '';
        q('[data-stats]').innerHTML = stats;
        legend(idx, compare);
      } catch (e) {
        console.warn(e);
        if (id === run) msg.textContent = t('לא ניתן לטעון את התצלום. בדקו את החיבור ונסו שוב.');
      }
    }

    function legend(idx, compare) {
      const box = q('[data-legend]');
      if (!idx.range) { box.innerHTML = ''; return; }
      const [lo, hi] = compare ? [-0.3, 0.3] : idx.range;
      const color = compare ? DIFF : ramp(idx.stops);
      const stops = Array.from({ length: 9 }, (_, i) => `rgb(${color(lo + ((hi - lo) * i) / 8).map(Math.round).join(',')})`);
      box.innerHTML = `<div class="rs-ramp" dir="ltr" style="background:linear-gradient(to right,${stops.join(',')})"></div>
        <div class="rs-ends" dir="ltr"><span>${lo} ${t(compare ? 'ירידה' : idx.low)}</span><span>${t(compare ? 'עלייה' : idx.high)} ${hi}</span></div>
        <div class="acct-msg">${t('לחצו על המפה לקבלת הערך בנקודה.')}</div>`;
    }

    // --- מגמה: תצלום בהיר אחד לכל חודש בשנה האחרונה ---
    let point = null;
    async function trend() {
      const key = q('[data-idx]').value; if (!INDICES[key].range) return;
      const box = q('[data-chart]'), at = point;
      box.innerHTML = `<div class="acct-msg">${t('אוסף תצלומים מהשנה האחרונה…')}</div>`;
      const now = new Date();
      const series = [];
      try {
        const list = Array.from({ length: 12 }, (_, i) => new Date(now.getFullYear(), now.getMonth() - 11 + i, 1));
        for (let i = 0; i < list.length; i += 3) { // שלושה חודשים במקביל
          series.push(...(await Promise.all(list.slice(i, i + 3).map(async (d) => {
            try {
              const clear = (await scenesOf(d.getFullYear(), d.getMonth() + 1)).filter((s) => s.cloud < 40).sort((a, b) => a.cloud - b.cloud)[0];
              if (!clear) return null;
              const [grid, cloud] = await Promise.all([indexGrid(clear, key), cloudy(clear)]);
              const v = at != null ? (cloud[at] ? NaN : grid[at]) : (await parkStats(grid, cloud)).mean;
              return Number.isNaN(v) ? null : { date: clear.date, v };
            } catch { return null; }
          }))));
          if (!box.isConnected || panel.hidden) return;
          box.innerHTML = `<div class="acct-msg">${t('אוסף תצלומים מהשנה האחרונה…')} ${Math.min(i + 3, 12)}/12</div>`;
        }
        chart(box, series.filter(Boolean), INDICES[key], at != null);
      } catch (e) { console.warn(e); box.innerHTML = `<div class="acct-msg">${t('לא ניתן לטעון את התצלום. בדקו את החיבור ונסו שוב.')}</div>`; }
    }
    function chart(box, data, idx, atPoint) {
      if (data.length < 2) { box.innerHTML = `<div class="acct-msg">${t('אין מספיק תצלומים בהירים לגרף.')}</div>`; return; }
      const w = 360, h = 150, pad = { l: 30, r: 8, t: 8, b: 20 };
      const vals = data.map((d) => d.v);
      const lo = Math.floor(Math.min(...vals) * 10) / 10, hi = Math.max(lo + 0.1, Math.ceil(Math.max(...vals) * 10) / 10);
      const t0 = Date.parse(data[0].date), t1 = Date.parse(data[data.length - 1].date);
      const x = (d) => pad.l + ((Date.parse(d) - t0) / (t1 - t0 || 1)) * (w - pad.l - pad.r);
      const y = (v) => pad.t + ((hi - v) / (hi - lo)) * (h - pad.t - pad.b);
      const color = ramp(idx.stops);
      box.innerHTML = `<div class="rs-title">${t(idx.name)} · ${t(atPoint ? 'בנקודה שנבחרה' : 'ממוצע בתוך גבול הפארק')}</div>
        <svg viewBox="0 0 ${w} ${h}" dir="ltr" role="img">
        ${[lo, (lo + hi) / 2, hi].map((v) => `<line x1="${pad.l}" x2="${w - pad.r}" y1="${y(v)}" y2="${y(v)}" stroke="#e3ecef"/><text x="${pad.l - 4}" y="${y(v) + 3}" text-anchor="end">${v.toFixed(2)}</text>`).join('')}
        <polyline fill="none" stroke="#0f5a6e" stroke-width="2" points="${data.map((d) => `${x(d.date).toFixed(1)},${y(d.v).toFixed(1)}`).join(' ')}"/>
        ${data.map((d) => `<circle cx="${x(d.date)}" cy="${y(d.v)}" r="4" fill="rgb(${color(d.v).map(Math.round).join(',')})" stroke="#0f5a6e"><title>${fmtDate(d.date)}: ${d.v.toFixed(2)}</title></circle>`).join('')}
        ${data.filter((_, i) => i % 3 === 0).map((d) => `<text x="${x(d.date)}" y="${h - 5}" text-anchor="middle">${d.date.slice(5, 7)}/${d.date.slice(2, 4)}</text>`).join('')}
        </svg>`;
    }

    // לחיצה על המפה: ערך המדד בפיקסל
    state = null;
    window.__drawing = true; // שלא ייפתחו חלונות מידע של שכבות בזמן בדיקת ערכים
    panel.onPick = (lngLat) => {
      if (!state?.grid) return;
      const [e, n] = toGrid('utm', lngLat.lng, lngLat.lat);
      const col = Math.floor((e - WIN[0]) / 10), rowN = Math.floor((WIN[3] - n) / 10);
      if (col < 0 || col >= W || rowN < 0 || rowN >= H) return;
      point = rowN * W + col;
      const v = state.grid[point];
      marker?.remove(); marker = new maplibregl.Marker({ color: '#7c3aed', scale: 0.8 }).setLngLat(lngLat).addTo(map);
      msg.textContent = `${t(state.compare ? 'השינוי בנקודה' : 'הערך בנקודה')}: ${Number.isNaN(v) ? t('אין נתון (ענן או מים)') : v.toFixed(2)}`;
      q('[data-trend]').textContent = t('מגמה בנקודה שנבחרה');
    };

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
    function fail(e) { console.warn(e); msg.textContent = t('לא ניתן לטעון את התצלום. בדקו את החיבור ונסו שוב.'); }

    q('[data-about]').textContent = t(INDICES.ndvi.about);
    msg.textContent = t('מחפש תצלומים…');
    firstMonth('a', 0).then(() => { msg.textContent = ''; map.fitBounds([CORNERS[3], CORNERS[1]], { padding: { left: 420, right: 120, top: 20, bottom: 20 }, duration: 700 }); return render(); }).catch(fail);
  }

  map.on('click', (e) => { if (!panel.hidden) panel.onPick?.(e.lngLat); });
}
