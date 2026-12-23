// סימולטור גשם: תרחיש לפי עוצמה ומשך, אירוע מהתחזית או אירוע עבר (Open-Meteo), עם אנימציה של גשם והיקוות.
import { t, lang } from './i18n.js';
import { setOverlay, removeOverlay } from './mapgl-overlay.js';
import { infilGrid } from './rain-infil.js';

const FORECAST = 'https://api.open-meteo.com/v1/forecast';
const ARCHIVE = 'https://archive-api.open-meteo.com/v1/archive';
const PARK = 'latitude=32.555&longitude=34.945&timezone=Asia%2FJerusalem&hourly=precipitation';
const LEVELS = [[5, [147, 210, 255, 110], 'עד 3 ס״מ'], [30, [66, 160, 245, 170], '3–10 ס״מ'], [100, [25, 105, 210, 200], '10–30 ס״מ'], [300, [13, 60, 160, 225], '30–100 ס״מ'], [1000, [74, 20, 140, 235], 'מעל מטר']];
const INFIL = [[25, 'חורש צפוף'], [15, 'שיחייה ובתה'], [8, 'שטח פתוח או סלעי'], [3, 'קרקע חשופה, שרופה או רוויה'], [1, 'אזור בנוי וסלול']];
const num = (v, d = 0) => v.toLocaleString(lang === 'en' ? 'en-US' : 'he-IL', { maximumFractionDigits: d });
const day = (s) => new Date(s).toLocaleDateString(lang === 'en' ? 'en-GB' : 'he-IL', { day: 'numeric', month: 'numeric', year: '2-digit' });
const iso = (d) => d.toISOString().slice(0, 10);

// חלוקת סדרה שעתית לאירועי גשם (הפסקה של יותר מ-5 שעות מפרידה בין אירועים)
export function events(time, mm) {
  const out = [];
  let ev = null, dry = 0;
  mm.forEach((v, i) => {
    if (v >= 0.2) { if (!ev || dry > 5) out.push((ev = { from: i, to: i })); ev.to = i; dry = 0; } else dry++;
  });
  return out.map((e) => {
    const rain = mm.slice(e.from, e.to + 1).map((v) => v || 0).slice(0, 48);
    return { start: time[e.from], rain, total: rain.reduce((a, b) => a + b, 0), peak: Math.max(...rain) };
  }).filter((e) => e.total >= 3);
}

export function rainSimulator(map, box, { grid, terrain, onStart, loadLayer }) {
  let worker = null, frames = [], peak = null, ponds = [], marker = null, meta = null, at = 0, playing = false, timer = 0, raf = 0, done = false, list = [];
  const water = document.createElement('canvas'), sky = document.createElement('canvas');
  sky.className = 'rain-sky';
  const q = (s) => box.querySelector(s), say = (s) => { const m = q('[data-rmsg]'); if (m) m.textContent = s; };
  const year = new Date().getMonth() >= 9 ? new Date().getFullYear() : new Date().getFullYear() - 1;
  box.innerHTML = `<div class="rs-title">סימולטור גשם</div>
    <label class="an-l">מקור הגשם<select data-src><option value="design">תרחיש לפי עוצמה</option><option value="next">התחזית לשבוע הקרוב</option><option value="past">אירוע גשם מהעבר</option></select></label>
    <div data-design>
      <label class="an-l">עוצמה<select data-mm><option value="5">גשם קל – 5 מ״מ לשעה</option><option value="15">גשם בינוני – 15 מ״מ לשעה</option><option value="35" selected>גשם חזק – 35 מ״מ לשעה</option><option value="70">גשם קיצוני – 70 מ״מ לשעה</option></select></label>
      <label class="an-l">משך<select data-dur><option value="1" selected>שעה</option><option value="2">שעתיים</option><option value="3">3 שעות</option><option value="6">6 שעות</option></select></label>
    </div>
    <label class="an-l" data-past hidden>עונת החורף<select data-year>${Array.from({ length: 12 }, (_, i) => `<option value="${year - i}">${year - i}/${String(year - i + 1).slice(2)}</option>`).join('')}</select></label>
    <label class="an-l" data-evs hidden>אירוע<select data-ev></select></label>
    <label class="an-l">חידור לקרקע<select data-inf><option value="map" selected>דיפרנציאלי, לפי שכבות הנגר של רמת הנדיב</option>${INFIL.map(([v, n], i) => `<option value="${v}">אחיד: ${n}</option>`).join('')}</select></label>
    <button type="button" class="acct-more an-run" data-go>הפעלת הסימולציה</button>
    <div class="acct-msg" data-rmsg></div>
    <div data-player hidden>
      <div class="rain-ctl"><button type="button" data-play>❚❚</button><input type="range" data-time min="0" max="0" value="0"><b data-clock></b></div>
      <div data-chart></div>
      <div class="trip-facts"><div><b data-s="rain"></b><small>עוצמת גשם (מ״מ לשעה)</small></div><div><b data-s="total"></b><small>גשם מצטבר (מ״מ)</small></div><div><b data-s="stored"></b><small>מים על פני השטח (מ״ק)</small></div><div><b data-s="wet"></b><small>שטח מוצף מעל 10 ס״מ (דונם)</small></div><div><b data-s="flow"></b><small>יציאה מהשטח (מ״ק לשנייה)</small></div><div><b data-s="max"></b><small>עומק מרבי (ס״מ)</small></div></div>
      <div class="rain-leg">${LEVELS.map(([, c, label]) => `<span><i style="background:rgb(${c.slice(0, 3)})"></i>${label}</span>`).join('')}</div>
      <label class="an-check"><input type="checkbox" data-peak> היכן נקוו מים (עומק מרבי לאורך האירוע)</label>
      <div data-ponds></div>
      <button type="button" class="acct-more" data-end>סיום הסימולציה</button>
    </div>
    <div class="rs-src">הדמיה מקורבת על רשת גסה: ללא מעבירי מים ותעלות. החידור הדיפרנציאלי הוא הערכה מתוך נתוני נגר וחידור שנתיים (מורן, 2022), ומחוץ לשטח הממופה 8 מ״מ לשעה. נתוני הגשם: Open-Meteo (מודל, שמחליק שיאים מקומיים).</div>`;

  async function load() {
    const src = q('[data-src]').value;
    q('[data-design]').hidden = src !== 'design';
    q('[data-past]').hidden = src !== 'past';
    q('[data-evs]').hidden = src === 'design';
    say('');
    if (src === 'design') return;
    const sel = q('[data-ev]'); sel.innerHTML = ''; list = [];
    say(t('טוען את נתוני הגשם…'));
    try {
      let url = `${FORECAST}?${PARK}&forecast_days=7`;
      if (src === 'past') {
        const y = +q('[data-year]').value, end = new Date(Math.min(Date.parse(`${y + 1}-05-15`), Date.now() - 6 * 864e5));
        url = `${ARCHIVE}?${PARK}&start_date=${y}-10-01&end_date=${iso(end)}`;
      }
      const r = await (await fetch(url)).json();
      if (!r.hourly) throw new Error(r.reason || 'no data');
      list = events(r.hourly.time, r.hourly.precipitation);
      if (src === 'past') list = list.sort((a, b) => b.total - a.total).slice(0, 15);
      sel.innerHTML = list.map((e, i) => `<option value="${i}">${day(e.start)} · ${num(e.total)} ${t('מ״מ')} · ${e.rain.length} ${t('שעות')}</option>`).join('');
      say(list.length ? '' : t(src === 'next' ? 'אין בתחזית אירוע גשם משמעותי. אפשר לבחור תרחיש או אירוע מהעבר.' : 'לא נמצאו אירועי גשם.'));
    } catch (e) { console.warn(e); say(t('לא ניתן לטעון את נתוני הגשם כרגע.')); }
  }

  async function start() {
    const src = q('[data-src]').value;
    const rain = src === 'design' ? Array(+q('[data-dur]').value).fill(+q('[data-mm]').value) : list[+q('[data-ev]').value]?.rain;
    if (!rain) return;
    stop(); onStart();
    const hours = rain.length + 1; // ועוד שעה של ניקוז אחרי הגשם
    // ככל שהאירוע ארוך יותר הרשת גסה יותר, כדי שהחישוב יישאר מהיר
    const cells = Math.max(15000, Math.min(120000, 6e5 / Math.sqrt(hours) / (hours > 6 ? 3 : 1)));
    const factor = Math.max(1, Math.ceil(Math.sqrt((grid.W * grid.H) / cells)));
    say(t('מחשב…'));
    const ground = await terrain(factor);
    const lonOf = (x) => (x / (256 * 2 ** grid.z)) * 360 - 180, latOf = (y) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / (256 * 2 ** grid.z)))) * 180) / Math.PI;
    const size = 256 * 2 ** grid.z;
    const toPixel = ([lon, lat]) => [(((lon + 180) / 360) * size - grid.x0) / factor, (((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * size - grid.y0) / factor];
    const choice = q('[data-inf]').value;
    const infil = choice === 'map' ? await infilGrid(loadLayer, { W: ground.W, H: ground.H, toPixel, fallback: 8 }) : +choice;
    const x1 = grid.x0 + ground.W * factor, y1 = grid.y0 + ground.H * factor;
    meta = { W: ground.W, H: ground.H, cell: grid.cell * factor, rain, hours, corners: [[lonOf(grid.x0), latOf(grid.y0)], [lonOf(x1), latOf(grid.y0)], [lonOf(x1), latOf(y1)], [lonOf(grid.x0), latOf(y1)]] };
    water.width = meta.W; water.height = meta.H;
    frames = []; peak = null; ponds = []; at = 0; done = false; playing = true;
    q('[data-peak]').checked = false; q('[data-ponds]').replaceChildren();
    worker = new Worker(new URL('./rain-worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = (e) => {
      if (e.data.done) { done = true; peak = e.data.peak; ponds = findPonds(peak); listPonds(); say(''); return; }
      frames.push(e.data);
      q('[data-time]').max = frames.length - 1;
      if (frames.length === 1) draw();
      if (!done) say(`${t('מחשב…')} ${Math.round((e.data.t / (meta.hours * 3600)) * 100)}% · ${t('תא של')} ${num(meta.cell)} ${t('מ׳')}`);
    };
    worker.onerror = (e) => { console.warn(e.message); say(t('החישוב נכשל.')); };
    worker.postMessage({ W: meta.W, H: meta.H, cell: meta.cell, z: ground.z, rain, infil, hours, frames: Math.min(120, hours * 20) }, [ground.z.buffer]);
    q('[data-player]').hidden = false;
    q('[data-player]').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    document.querySelector('.map-area').append(sky);
    tick(); drops();
  }

  function draw() {
    const f = frames[at]; if (!f) return;
    const depth = q('[data-peak]').checked && peak ? peak : f.depth;
    const g = water.getContext('2d'), img = g.createImageData(meta.W, meta.H);
    for (let i = 0; i < depth.length; i++) {
      const d = depth[i];
      if (d < 5) continue;
      let c = LEVELS[0][1];
      for (const [from, colour] of LEVELS) if (d >= from) c = colour;
      img.data.set(c, i * 4);
    }
    g.putImageData(img, 0, 0);
    const set = (k, v) => { q(`[data-s="${k}"]`).textContent = v; };
    const mm = meta.rain.slice(0, Math.ceil(f.t / 3600)).reduce((s, v, i) => s + v * Math.min(1, f.t / 3600 - i), 0);
    set('rain', num(f.rain, 1)); set('total', num(mm, 1)); set('stored', num(f.stored)); set('wet', num(f.wet / 1000)); set('flow', num(f.flow, 2)); set('max', num(f.hmax * 100));
    q('[data-time]').value = at;
    const min = Math.round(f.t / 60);
    q('[data-clock]').textContent = `${Math.floor(min / 60)}:${String(min % 60).padStart(2, '0')}`;
    chart(f);
    setOverlay(map, 'rain-water', water, meta.corners, 0.92);
  }
  // אתרי ההיקוות הגדולים: קבוצות תאים סמוכים שהעומק המרבי בהם מעל 20 ס״מ
  function findPonds(depth) {
    const { W, H, cell } = meta, seen = new Uint8Array(depth.length), found = [];
    for (let s = 0; s < depth.length; s++) {
      if (seen[s] || depth[s] < 200) continue;
      const stack = [s]; seen[s] = 1;
      let cells = 0, volume = 0, deep = s;
      while (stack.length) {
        const i = stack.pop(), x = i % W, y = (i / W) | 0;
        cells++; volume += depth[i] / 1000; if (depth[i] > depth[deep]) deep = i;
        for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, y > 0 ? i - W : -1, y < H - 1 ? i + W : -1]) if (j >= 0 && !seen[j] && depth[j] >= 200) { seen[j] = 1; stack.push(j); }
      }
      const [nw, ne, , sw] = meta.corners, fx = ((deep % W) + 0.5) / W, fy = (((deep / W) | 0) + 0.5) / H;
      found.push({ area: cells * cell * cell, volume: volume * cell * cell, max: depth[deep] / 1000, at: [nw[0] + (ne[0] - nw[0]) * fx, nw[1] + (sw[1] - nw[1]) * fy] });
    }
    return found.sort((a, b) => b.volume - a.volume).slice(0, 5);
  }
  function listPonds() {
    const el = q('[data-ponds]');
    el.innerHTML = ponds.length ? `<div class="acct-msg">${t('אתרי ההיקוות הגדולים (לחיצה מקרבת):')}</div><ul class="acct-list">${ponds.map((p, i) => `<li><span>${i + 1}. ${num(p.volume)} ${t('מ״ק')} · ${num(p.area / 1000, 1)} ${t('דונם')} · ${t('עומק')} ${num(p.max * 100)} ${t('ס״מ')}</span><button type="button" data-pond="${i}">הצגה</button></li>`).join('')}</ul>` : `<div class="acct-msg">${t('לא נקוו מים בעומק של מעל 20 ס״מ.')}</div>`;
    el.querySelectorAll('[data-pond]').forEach((b) => b.addEventListener('click', () => {
      const p = ponds[+b.dataset.pond];
      marker?.remove(); marker = new maplibregl.Marker({ color: '#4a148c' }).setLngLat(p.at).addTo(map);
      q('[data-peak]').checked = true; draw();
      map.easeTo({ center: p.at, zoom: Math.max(map.getZoom(), 16) });
    }));
  }
  // גרף: עמודות גשם שעתיות וקו ספיקת היציאה, עם סמן הזמן
  function chart(f) {
    const W = 260, H = 70, total = meta.hours * 3600, top = Math.max(5, ...meta.rain), flow = Math.max(0.01, ...frames.map((x) => x.flow));
    const x = (s) => (s / total) * W;
    const bars = meta.rain.map((v, i) => `<rect x="${x(i * 3600) + 1}" y="0" width="${Math.max(1, x(3600) - 2)}" height="${(v / top) * H * 0.55}" fill="#7fb8ee"/>`).join('');
    const line = frames.map((d) => `${x(d.t).toFixed(1)},${(H - (d.flow / flow) * H * 0.6 - 1).toFixed(1)}`).join(' ');
    q('[data-chart]').innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="100%" style="direction:ltr;background:#f4f8fa;border-radius:8px">${bars}<polyline points="${line}" fill="none" stroke="#d6336c" stroke-width="1.8"/><line x1="${x(f.t)}" x2="${x(f.t)}" y1="0" y2="${H}" stroke="#14262e"/></svg>`;
  }
  function tick() {
    clearInterval(timer);
    timer = setInterval(() => {
      if (!playing || !frames.length) return;
      if (at < frames.length - 1) { at++; draw(); } else if (done) { playing = false; q('[data-play]').textContent = '▶'; }
    }, 250);
  }
  // טיפות גשם מעל המפה, בצפיפות לפי העוצמה ברגע המוצג
  function drops() {
    cancelAnimationFrame(raf);
    const g = sky.getContext('2d'), list_ = [];
    const frame = () => {
      const w = sky.clientWidth, h = sky.clientHeight;
      if (sky.width !== w || sky.height !== h) { sky.width = w; sky.height = h; }
      const mm = playing ? frames[at]?.rain || 0 : 0, want = Math.min(900, Math.round(Math.sqrt(mm) * 75));
      while (list_.length < want) list_.push({ x: Math.random() * w, y: Math.random() * h, v: 9 + Math.random() * 8 });
      list_.length = want;
      g.clearRect(0, 0, w, h);
      sky.style.background = mm ? `rgba(40,60,85,${Math.min(0.22, mm / 250)})` : 'transparent';
      g.strokeStyle = 'rgba(210,230,255,.75)'; g.lineWidth = 1.2; g.beginPath();
      for (const d of list_) {
        g.moveTo(d.x, d.y); g.lineTo(d.x - d.v * 0.25, d.y + d.v * 1.6);
        d.y += d.v; d.x -= d.v * 0.16;
        if (d.y > h) { d.y = -20; d.x = Math.random() * (w + 80); }
      }
      g.stroke();
      raf = requestAnimationFrame(frame);
    };
    frame();
  }

  function stop() {
    worker?.terminate(); worker = null; marker?.remove(); marker = null; clearInterval(timer); cancelAnimationFrame(raf); playing = false; frames = [];
    if (map.getSource('rain-water')) removeOverlay(map, 'rain-water');
    sky.remove();
    const p = q('[data-player]'); if (p) p.hidden = true;
  }

  q('[data-src]').addEventListener('change', load);
  q('[data-year]').addEventListener('change', load);
  q('[data-go]').addEventListener('click', () => start().catch((e) => { console.warn(e); say(t('החישוב נכשל.')); }));
  q('[data-play]').addEventListener('click', () => {
    if (!playing && at >= frames.length - 1) at = 0;
    playing = !playing; q('[data-play]').textContent = playing ? '❚❚' : '▶'; draw();
  });
  q('[data-time]').addEventListener('input', (e) => { at = +e.target.value; playing = false; q('[data-play]').textContent = '▶'; draw(); });
  q('[data-peak]').addEventListener('change', draw);
  q('[data-end]').addEventListener('click', () => { stop(); say(''); });
  return { destroy: () => { stop(); box.replaceChildren(); } };
}
