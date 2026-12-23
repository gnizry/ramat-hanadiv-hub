// מפת מזג אוויר מונפשת: תחזית והיסטוריה (מודל Open-Meteo על רשת נקודות), מכ"ם גשם (RainViewer) ותצלומי לוויין יומיים (NASA GIBS).
import { t, lang } from './i18n.js';
import { setOverlay, removeOverlay } from './mapgl-overlay.js';

const FORECAST = 'https://api.open-meteo.com/v1/forecast';
const ARCHIVE = 'https://archive-api.open-meteo.com/v1/archive';
const RADAR = 'https://api.rainviewer.com/public/weather-maps.json';
const GIBS = 'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best';

// רשת הנקודות סביב הפארק (כ-45×40 ק"מ, מרווח של כ-5 ק"מ)
const BOX = { w: 34.72, e: 35.20, s: 32.37, n: 32.75 }, NX = 9, NY = 9;
const LONS = Array.from({ length: NX }, (_, i) => +(BOX.w + (i * (BOX.e - BOX.w)) / (NX - 1)).toFixed(3));
const LATS = Array.from({ length: NY }, (_, j) => +(BOX.n - (j * (BOX.n - BOX.s)) / (NY - 1)).toFixed(3));
const CORNERS = [[BOX.w, BOX.n], [BOX.e, BOX.n], [BOX.e, BOX.s], [BOX.w, BOX.s]];

// לכל משתנה: שם בתחזית השעתית ובנתונים היומיים, יחידה וסולם צבעים [ערך, צבע]
const RAIN_DAY = [[0, '#ffffff00'], [0.5, '#bfe3ffb0'], [3, '#7cc0f5'], [10, '#2f86d8'], [25, '#1b4fb0'], [50, '#5b2a9d'], [100, '#b0187a']];
const VARS = {
  rain: { he: 'גשם', hourly: 'precipitation', daily: 'precipitation_sum', unit: 'mm', sum: true, ramp: RAIN_DAY, hourRamp: [[0, '#ffffff00'], [0.1, '#bfe3ffb0'], [0.5, '#7cc0f5'], [2, '#2f86d8'], [5, '#1b4fb0'], [10, '#5b2a9d'], [20, '#b0187a']] },
  temp: { he: 'טמפרטורה', hourly: 'temperature_2m', daily: 'temperature_2m_max', unit: '°C', ramp: [[0, '#313695'], [8, '#4575b4'], [14, '#74add1'], [19, '#abd9a0'], [24, '#fee08b'], [29, '#fdae61'], [34, '#f46d43'], [40, '#a50026']] },
  wind: { he: 'רוח', hourly: 'wind_speed_10m', daily: 'wind_speed_10m_max', dirH: 'wind_direction_10m', dirD: 'wind_direction_10m_dominant', unit: 'קמ״ש', ramp: [[0, '#f7fbff'], [10, '#c6e2c3'], [20, '#f4e285'], [30, '#f4a259'], [45, '#e5573f'], [70, '#7b2d8e']] },
  cloud: { he: 'עננות', hourly: 'cloud_cover', daily: 'cloud_cover_mean', unit: '%', ramp: [[0, '#ffffff00'], [30, '#cfd8dc80'], [60, '#aab7bfbb'], [100, '#64757f']] },
  hum: { he: 'לחות', hourly: 'relative_humidity_2m', daily: 'relative_humidity_2m_mean', unit: '%', ramp: [[10, '#a6611a'], [30, '#dfc27d'], [50, '#f5f5f5'], [70, '#80cdc1'], [100, '#01665e']] },
};
const SAT = {
  rain: { he: 'עוצמת גשם מלוויין', layer: 'IMERG_Precipitation_Rate', level: 6, ext: 'png', first: '2000-06-01', lag: 2 },
  true: { he: 'תצלום עננים יומי', layer: 'VIIRS_NOAA20_CorrectedReflectance_TrueColor', level: 9, ext: 'jpg', first: '2020-01-02', lag: 1 },
};

const locale = () => (lang === 'en' ? 'en-GB' : lang === 'ar' ? 'ar' : 'he-IL');
const iso = (d) => d.toISOString().slice(0, 10);
const back = (days) => iso(new Date(Date.now() - days * 86400000));
const hex = (c) => [1, 3, 5, 7].map((i) => (i < c.length ? parseInt(c.slice(i, i + 2), 16) : 255));
function colour(ramp, v) {
  if (v <= ramp[0][0]) return hex(ramp[0][1]);
  for (let i = 1; i < ramp.length; i++) {
    if (v > ramp[i][0]) continue;
    const a = hex(ramp[i - 1][1]), b = hex(ramp[i][1]), k = (v - ramp[i - 1][0]) / (ramp[i][0] - ramp[i - 1][0]);
    return a.map((x, j) => x + (b[j] - x) * k);
  }
  return hex(ramp.at(-1)[1]);
}
// אינטרפולציה דו-קווית בתוך הרשת (fx, fy בין 0 ל-1)
function interp(vals, fx, fy) {
  const x = Math.min(NX - 1.001, Math.max(0, fx * (NX - 1))), y = Math.min(NY - 1.001, Math.max(0, fy * (NY - 1)));
  const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, at = (p, q) => vals[q * NX + p] ?? 0;
  return at(i, j) * (1 - a) * (1 - b) + at(i + 1, j) * a * (1 - b) + at(i, j + 1) * (1 - a) * b + at(i + 1, j + 1) * a * b;
}
function draw(spec, ramp, vals, dirs) {
  const S = 360, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const g = cv.getContext('2d'), img = g.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) img.data.set(colour(ramp, interp(vals, x / (S - 1), y / (S - 1))), (y * S + x) * 4);
  g.putImageData(img, 0, 0);
  if (dirs) { // חצי רוח: לאן הרוח נושבת
    g.strokeStyle = '#14262e'; g.lineWidth = 1.6; g.lineCap = 'round';
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
      const d = dirs[j * NX + i]; if (d == null) continue;
      g.save(); g.translate((i + 0.5) * (S / NX), (j + 0.5) * (S / NY)); g.rotate(((d + 180) * Math.PI) / 180);
      g.beginPath(); g.moveTo(0, 9); g.lineTo(0, -9); g.moveTo(-5, -3); g.lineTo(0, -9); g.lineTo(5, -3); g.stroke(); g.restore();
    }
  }
  return cv;
}

const cache = new Map();
function getJson(url) {
  if (!cache.has(url)) cache.set(url, fetch(url).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }).catch((e) => { cache.delete(url); throw e; }));
  return cache.get(url);
}

export function initWxMap(ctx) {
  const { map } = ctx;
  const area = document.querySelector('.map-area'), menu = document.querySelector('#tools-menu');
  menu.insertAdjacentHTML('beforeend', '<button data-wm="open">מפת מזג אוויר</button>');
  const panel = document.createElement('div'); panel.className = 'acct-panel tools-panel an-panel wm-panel'; panel.hidden = true; area.appendChild(panel);
  const q = (s) => panel.querySelector(s);
  let mode = 'forecast', key = 'rain', sat = 'rain', frames = [], at = 0, point = null, marker = null, timer = 0, run = 0, slot = 0, swap = 0;

  // --- ציור פריים: שתי שכבות מתחלפות, כדי שהאנימציה לא תהבהב ----------------------------------
  const ids = ['wm-a', 'wm-b'];
  const clearMap = () => { swap++; ids.forEach((id) => removeOverlay(map, id)); ['wm-tiles-a', 'wm-tiles-b'].forEach((id) => { if (map.getLayer(id)) map.removeLayer(id); if (map.getSource(id)) map.removeSource(id); }); };
  const opacity = () => +(q('[data-opacity]')?.value ?? 0.7);
  function reveal(next, prev) {
    const my = ++swap, t0 = performance.now();
    const tick = () => {
      if (my !== swap || !map.getLayer(next)) return;
      if (!map.isSourceLoaded(next) && performance.now() - t0 < 2500) return void setTimeout(tick, 60);
      map.setPaintProperty(next, 'raster-opacity', opacity());
      if (map.getLayer(prev)) map.setPaintProperty(prev, 'raster-opacity', 0);
    };
    setTimeout(tick, 60);
  }
  function show(i) {
    if (!frames.length) return;
    at = (i + frames.length) % frames.length;
    const f = frames[at];
    slot = 1 - slot;
    if (f.tiles) {
      const id = `wm-tiles-${'ab'[slot]}`, prev = `wm-tiles-${'ab'[1 - slot]}`;
      if (map.getSource(id)) map.getSource(id).setTiles([f.tiles]);
      else {
        map.addSource(id, { type: 'raster', tiles: [f.tiles], tileSize: 256, maxzoom: f.maxzoom });
        const before = map.getStyle().layers.find((l) => l.source && /^src/.test(l.source))?.id;
        map.addLayer({ id, type: 'raster', source: id, paint: { 'raster-opacity': 0, 'raster-fade-duration': 0 } }, before);
      }
      reveal(id, prev);
    } else {
      const spec = VARS[key];
      const cv = draw(spec, f.hourly ? spec.hourRamp || spec.ramp : spec.ramp, f.vals, f.dirs);
      setOverlay(map, ids[slot], cv, CORNERS, 0);
      reveal(ids[slot], ids[1 - slot]);
    }
    q('[data-time]').textContent = f.label;
    q('[data-slider]').value = at;
    q('[data-chart]')?.querySelector('.wm-cursor')?.setAttribute('transform', `translate(${(at / Math.max(1, frames.length - 1)) * 320},0)`);
  }
  const stop = () => { clearInterval(timer); timer = 0; const b = q('[data-play]'); if (b) b.textContent = '▶'; };
  function play() {
    if (timer) return stop();
    q('[data-play]').textContent = '❚❚';
    timer = setInterval(() => show(at + 1), 900);
  }

  // --- טעינת הנתונים --------------------------------------------------------------------------
  const label = (s, hourly) => new Date(hourly ? s : `${s}T12:00:00`).toLocaleDateString(locale(), { weekday: 'short', day: 'numeric', month: 'numeric', ...(hourly ? { hour: '2-digit', minute: '2-digit' } : { year: '2-digit' }) });
  async function grid(url, params, hourly) {
    const spec = VARS[key], field = hourly ? spec.hourly : spec.daily, dirField = hourly ? spec.dirH : spec.dirD;
    const lats = [], lons = [];
    LATS.forEach((la) => LONS.forEach((lo) => { lats.push(la); lons.push(lo); }));
    const res = await getJson(`${url}?${new URLSearchParams({ latitude: lats.join(','), longitude: lons.join(','), timezone: 'Asia/Jerusalem', [hourly ? 'hourly' : 'daily']: [field, dirField].filter(Boolean).join(','), ...params })}`);
    const block = hourly ? 'hourly' : 'daily';
    return res[0][block].time.map((time, i) => ({ time, hourly, label: label(time, hourly), vals: res.map((r) => r[block][field][i]), dirs: dirField ? res.map((r) => r[block][dirField][i]) : null }))
      .filter((f) => f.vals.some((v) => v != null));
  }
  const loaders = {
    async forecast() {
      const span = q('[data-span]').value;
      if (span === '48h') return grid(FORECAST, { forecast_hours: 48 }, true);
      return grid(FORECAST, { forecast_days: span }, false);
    },
    async history() {
      let from = q('[data-from]').value, to = q('[data-to]').value;
      if (!from || !to || from > to) throw new Error('range');
      if ((new Date(to) - new Date(from)) / 86400000 > 366) { from = iso(new Date(new Date(to) - 366 * 86400000)); q('[data-from]').value = from; }
      return grid(ARCHIVE, { start_date: from, end_date: to }, false);
    },
    async radar() {
      const d = await getJson(`${RADAR}?_=${Math.floor(Date.now() / 300000)}`);
      return d.radar.past.concat(d.radar.nowcast || []).map((f) => ({ label: new Date(f.time * 1000).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' }), tiles: `${d.host}${f.path}/256/{z}/{x}/{y}/2/1_1.png`, maxzoom: 7 }));
    },
    async satellite() {
      const s = SAT[sat], end = q('[data-to]').value || back(s.lag), n = +q('[data-days]').value;
      return Array.from({ length: n }, (_, i) => iso(new Date(new Date(`${end}T12:00:00Z`) - (n - 1 - i) * 86400000))).filter((d) => d >= s.first)
        .map((d) => ({ label: label(d, false), tiles: `${GIBS}/${s.layer}/default/${d}/GoogleMapsCompatible_Level${s.level}/{z}/{y}/{x}.${s.ext}`, maxzoom: s.level }));
    },
  };

  async function load() {
    const id = ++run;
    stop(); clearMap(); frames = [];
    const out = q('[data-out]'), player = q('[data-player]');
    player.hidden = true; out.innerHTML = `<div class="acct-msg">${t('טוען…')}</div>`;
    try {
      const list = await loaders[mode]();
      if (id !== run || panel.hidden) return;
      if (!list.length) throw new Error('empty');
      frames = list; player.hidden = false; out.innerHTML = '';
      q('[data-slider]').max = list.length - 1;
      // נפתחים בפריים המעניין: בתחזית הראשון, במכ"ם ובהיסטוריה האחרון
      show(mode === 'forecast' ? 0 : list.length - 1);
      info();
    } catch (e) {
      console.warn(e);
      if (id === run) out.innerHTML = `<div class="acct-msg">${t(e.message === '429' ? 'שרת מזג האוויר הגיע למכסה היומית. נסו שוב מחר.' : e.message === 'range' ? 'בחרו טווח תאריכים תקין.' : 'לא ניתן לטעון נתוני מזג אוויר כרגע.')}</div>`;
    }
  }

  // --- תחקור: מקרא, סיכום, גרף לנקודה ותקופות מעל סף --------------------------------------------
  const series = () => {
    const fx = point ? (point[0] - BOX.w) / (BOX.e - BOX.w) : (34.945 - BOX.w) / (BOX.e - BOX.w);
    const fy = point ? (BOX.n - point[1]) / (BOX.n - BOX.s) : (BOX.n - 32.555) / (BOX.n - BOX.s);
    return frames.map((f) => interp(f.vals, fx, fy));
  };
  function info() {
    const out = q('[data-out]');
    if (mode === 'radar') { out.innerHTML = `<div class="acct-msg">${t('מדידות מכ"ם של השעתיים האחרונות. כשאין גשם המפה ריקה.')}</div>`; return; }
    if (mode === 'satellite') { out.innerHTML = `<div class="acct-msg">${t('תצלומי לוויין יומיים של NASA, ברזולוציה אזורית.')}</div>`; return; }
    const spec = VARS[key], hourly = frames[0].hourly, ramp = hourly ? spec.hourRamp || spec.ramp : spec.ramp;
    const vals = series(), unit = t(spec.unit), fmt = (v) => (Math.abs(v) >= 10 ? Math.round(v) : Math.round(v * 10) / 10);
    const max = Math.max(...vals), min = Math.min(...vals), total = vals.reduce((a, b) => a + b, 0);
    const stat = (name, v) => `<div class="rs-stat"><span>${t(name)}</span><b dir="ltr">${v}</b></div>`;
    const lo = spec.sum ? 0 : Math.floor(min), hi = Math.max(lo + 1, Math.ceil(max)), y = (v) => 78 - ((v - lo) / (hi - lo)) * 70, x = (i) => (i / Math.max(1, vals.length - 1)) * 320;
    const shape = spec.sum ? vals.map((v, i) => `<rect x="${x(i) - 1.5}" y="${y(v)}" width="${Math.max(1.2, 280 / vals.length)}" height="${78 - y(v)}" fill="#2f86d8"/>`).join('')
      : `<polyline fill="none" stroke="#d9480f" stroke-width="2" points="${vals.map((v, i) => `${x(i)},${y(v)}`).join(' ')}"/>`;
    const threshold = +(q('[data-th]')?.value ?? (spec.sum ? (hourly ? 1 : 10) : Math.round((min + max) / 2)));
    out.innerHTML = `<div class="wm-legend" dir="ltr">${ramp.map(([v, c]) => `<span><i style="background:${c}"></i>${v}</span>`).join('')}<em>${unit}</em></div>
      <div class="rs-title">${t(point ? 'בנקודה שנבחרה' : 'ברמת הנדיב (לחצו על המפה לנקודה אחרת)')}</div>
      <svg data-chart viewBox="-4 0 328 92" dir="ltr" style="width:100%;cursor:pointer;direction:ltr;font-size:10px"><line x1="0" x2="320" y1="78" y2="78" stroke="#cfdbe0"/><text x="0" y="8">${fmt(hi)}</text><text x="0" y="90">${fmt(lo)}</text>${shape}<line class="wm-cursor" x1="0" x2="0" y1="6" y2="80" stroke="#14262e" stroke-width="1" transform="translate(${x(at)},0)"/></svg>
      ${spec.sum ? stat('סה״כ בתקופה', `${fmt(total)} mm`) : stat('ממוצע', `${fmt(total / vals.length)} ${unit}`) + stat('מינימום', `${fmt(min)} ${unit}`)}
      ${stat('מקסימום', `${fmt(max)} ${unit}`)}<div class="acct-msg">${t('בזמן:')} ${frames[vals.indexOf(max)].label}</div>
      <label class="wm-th"><span>${t('מתי מעל')}</span><input type="number" data-th step="1" value="${threshold}"><span>${unit}</span></label>
      <div class="wm-hits">${vals.map((v, i) => (v > threshold ? `<button type="button" data-go="${i}">${frames[i].label} · <b dir="ltr">${fmt(v)}</b></button>` : '')).join('') || `<span class="acct-msg">${t('אין תקופות כאלה.')}</span>`}</div>
      <div class="acct-row"><button type="button" class="acct-more" data-csv>${t('הורדת הנתונים (CSV)')}</button></div>`;
    q('[data-chart]').addEventListener('click', (e) => { const r = e.currentTarget.getBoundingClientRect(); stop(); show(Math.round(Math.min(1, Math.max(0, ((e.clientX - r.left) / r.width) * 328 / 320 - 4 / 320)) * (frames.length - 1))); });
    out.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => { stop(); show(+b.dataset.go); }));
    q('[data-th]').addEventListener('change', info);
    q('[data-csv]').addEventListener('click', () => {
      const rows = [['time', `${key}_${spec.unit === 'קמ״ש' ? 'kmh' : spec.unit}`], ...frames.map((f, i) => [f.time, vals[i].toFixed(2)])];
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + rows.map((r) => r.join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
      a.download = `weather-${key}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    });
  }

  // --- החלונית --------------------------------------------------------------------------------
  const sel = (name, items, value) => `<select data-${name}>${Object.entries(items).map(([v, text]) => `<option value="${v}" ${v === value ? 'selected' : ''}>${text}</option>`).join('')}</select>`;
  const varsSel = () => `<label class="wm-row"><span>נתון</span>${sel('var', Object.fromEntries(Object.entries(VARS).map(([k, v]) => [k, v.he])), key)}</label>`;
  function controls() {
    const box = q('[data-controls]');
    const day = (name, value) => `<input type="date" data-${name} value="${value}" max="${back(0)}">`;
    box.innerHTML = {
      forecast: () => `${varsSel()}<label class="wm-row"><span>טווח</span>${sel('span', { '48h': '48 שעות, לפי שעה', 7: '7 ימים', 16: '16 ימים' }, '48h')}</label>`,
      history: () => `${varsSel()}<label class="wm-row"><span>מתאריך</span>${day('from', back(35))}</label><label class="wm-row"><span>עד תאריך</span>${day('to', back(6))}</label><button type="button" class="acct-more" data-show>הצגה</button>`,
      radar: () => '',
      satellite: () => `<label class="wm-row"><span>שכבה</span>${sel('sat', Object.fromEntries(Object.entries(SAT).map(([k, v]) => [k, v.he])), sat)}</label><label class="wm-row"><span>עד תאריך</span>${day('to', back(SAT[sat].lag))}</label><label class="wm-row"><span>מספר ימים</span>${sel('days', { 7: '7', 14: '14', 30: '30' }, '7')}</label>`,
    }[mode]();
    box.querySelector('[data-var]')?.addEventListener('change', (e) => { key = e.target.value; load(); });
    box.querySelector('[data-sat]')?.addEventListener('change', (e) => { sat = e.target.value; load(); });
    box.querySelector('[data-span]')?.addEventListener('change', load);
    box.querySelector('[data-days]')?.addEventListener('change', load);
    box.querySelector('[data-show]')?.addEventListener('click', load);
    if (mode === 'satellite') box.querySelector('[data-to]').addEventListener('change', load);
    load();
  }
  let view = null;
  function close() { run++; stop(); clearMap(); panel.hidden = true; marker?.remove(); marker = null; point = null; window.__drawing = false; }
  menu.querySelector('[data-wm="open"]').addEventListener('click', () => {
    menu.hidden = true;
    document.querySelector('.tools-panel:not([hidden]) .tbl-x')?.click();
    mode = 'forecast';
    panel.innerHTML = `<div class="acct-head"><b>מפת מזג אוויר</b><button type="button" class="tbl-x" aria-label="סגירה">×</button></div>
      <div class="rs-roi wx-tabs"><button type="button" data-m="forecast" class="is-on">תחזית</button><button type="button" data-m="history">היסטוריה</button><button type="button" data-m="radar">מכ"ם</button><button type="button" data-m="satellite">לוויין</button></div>
      <div class="wm-controls" data-controls></div>
      <div class="wm-player" data-player hidden><button type="button" data-play aria-label="הפעלה">▶</button><input type="range" data-slider min="0" value="0" aria-label="זמן"><b data-time></b>
        <label class="wm-row"><span>שקיפות</span><input type="range" data-opacity min="0.2" max="1" step="0.05" value="0.7"></label></div>
      <div data-out></div>
      <div class="rs-src" dir="ltr">Open-Meteo.com (CC BY 4.0) · RainViewer · NASA GIBS</div>`;
    panel.hidden = false; window.__drawing = true;
    q('.tbl-x').addEventListener('click', close);
    q('[data-play]').addEventListener('click', play);
    q('[data-slider]').addEventListener('input', (e) => { stop(); show(+e.target.value); });
    q('[data-opacity]').addEventListener('input', () => [...ids, 'wm-tiles-a', 'wm-tiles-b'].forEach((id) => { if (map.getLayer(id) && map.getPaintProperty(id, 'raster-opacity') > 0) map.setPaintProperty(id, 'raster-opacity', opacity()); }));
    panel.querySelectorAll('[data-m]').forEach((b) => b.addEventListener('click', () => { mode = b.dataset.m; panel.querySelectorAll('[data-m]').forEach((x) => x.classList.toggle('is-on', x === b)); controls(); }));
    // מתרחקים כדי לראות את כל אזור הנתונים
    if (map.getZoom() > 10.5) map.easeTo({ center: [34.945, 32.555], zoom: 10, pitch: 0 });
    controls();
  });
  map.on('click', (e) => {
    if (panel.hidden || !frames.length || frames[0].tiles) return;
    point = [e.lngLat.lng, e.lngLat.lat];
    marker?.remove(); marker = new maplibregl.Marker({ color: '#14262e', scale: 0.7 }).setLngLat(point).addTo(map);
    info();
  });
}
