// "שמיים ומזג אוויר": הדמיה להמחשה של עננים, גשם ושלג, ושל אור היום לפי שעה ותאריך.
// כיוון הצללים בשטח מחושב ממיקום השמש. אין הטלת צל של עצים ומבנים על הקרקע.
import { t } from './i18n.js';
import { getJSON } from './own-common.js';
import { initShadows } from './sky-shadows.js';

const DEM_URL = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png';
const LAT = 32.553, LON = 34.946;
const RAD = Math.PI / 180;

// גובה השמש ואזימוט (מעלות, מצפון עם כיוון השעון) בקירוב אסטרונומי פשוט. date: זמן אמיתי (UTC)
export function sunAt(date) {
  const d = date.getTime() / 864e5 - 10957.5; // ימים מ-1.1.2000 בצהריים
  const g = (357.529 + 0.98560028 * d) * RAD, q = 280.459 + 0.98564736 * d;
  const L = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD, e = (23.439 - 4e-7 * d) * RAD;
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)), dec = Math.asin(Math.sin(e) * Math.sin(L));
  const gmst = (18.697374558 + 24.06570982441908 * d) % 24;
  const h = (gmst * 15 + LON) * RAD - ra;
  const alt = Math.asin(Math.sin(LAT * RAD) * Math.sin(dec) + Math.cos(LAT * RAD) * Math.cos(dec) * Math.cos(h));
  const az = Math.atan2(Math.sin(h), Math.cos(h) * Math.sin(LAT * RAD) - Math.tan(dec) * Math.cos(LAT * RAD));
  return { alt: alt / RAD, az: (az / RAD + 180 + 360) % 360 };
}
// שעה בשעון ישראל לתאריך נתון, כזמן אמיתי
function israelTime(day, minutes) {
  const guess = new Date(`${day}T00:00:00Z`);
  guess.setUTCMinutes(minutes);
  const offset = (d) => Number(new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Jerusalem', timeZoneName: 'shortOffset' }).formatToParts(d).find((p) => p.type === 'timeZoneName').value.replace('GMT', '') || 0);
  return new Date(guess.getTime() - offset(guess) * 36e5);
}

// זריחה ושקיעה (שעון ישראל), בדיוק של כמה דקות
function riseSet(day) {
  let rise = null, set = null, up = false;
  for (let m = 0; m < 1440; m += 5) {
    const now = sunAt(israelTime(day, m)).alt > -0.83;
    if (now && !up) rise = m; if (!now && up) set = m;
    up = now;
  }
  return { rise, set };
}
const hhmm = (m) => (m == null ? '–' : `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);
const SIDES = ['צפון', 'צפון־מזרח', 'מזרח', 'דרום־מזרח', 'דרום', 'דרום־מערב', 'מערב', 'צפון־מערב'];
// מצפן: איפה השמש (כתום) ולאן נופל הצל (קו כהה). שמש גבוהה קרובה למרכז
function dial(sun) {
  const at = (az, r) => [60 + r * Math.sin(az * RAD), 60 - r * Math.cos(az * RAD)];
  const up = sun.alt > 0, [x, y] = at(sun.az, up ? 48 * (1 - sun.alt / 100) : 48), [sx, sy] = at(sun.az + 180, up ? Math.min(46, 9 / Math.tan(Math.max(8, sun.alt) * RAD)) : 0);
  return `<svg viewBox="0 0 120 120" width="112" height="112" direction="ltr" role="img"><circle cx="60" cy="60" r="50" fill="#f4f8fa" stroke="#9db0b8"/>
    ${[['N', 0], ['E', 90], ['S', 180], ['W', 270]].map(([n, a]) => { const [tx, ty] = at(a, 56); return `<text x="${tx}" y="${ty + 3}" text-anchor="middle" font-size="9" fill="#52666e">${n}</text>`; }).join('')}
    <line x1="60" y1="60" x2="${sx}" y2="${sy}" stroke="#1d2b4f" stroke-width="5" stroke-linecap="round" opacity=".6"/>
    <line x1="60" y1="60" x2="${x}" y2="${y}" stroke="#f08c00" stroke-width="1.5" stroke-dasharray="3 3"/>
    <circle cx="${x}" cy="${y}" r="7" fill="${up ? '#ffc400' : '#adb5bd'}" stroke="#e8590c"/><circle cx="60" cy="60" r="3" fill="#0a3a4c"/></svg>`;
}

export function initSky(ctx) {
  const { map } = ctx;
  const shadows = initShadows(map, DEM_URL);
  let shadowTimer = 0;
  // חישוב הצל כבד יחסית, ולכן לכל היותר כל רבע שנייה
  const cast = () => { if (shadowTimer) return; shadowTimer = setTimeout(() => {
    shadowTimer = 0;
    if (!tint) return;
    const on = state.shade && state.clouds < 95 ? sun : null; // בשמיים מעוננים לגמרי אין צל
    shadows.terrain(on).catch((e) => console.warn('shadows', e)); shadows.objects(on);
  }, 250); };
  const area = document.querySelector('.map-area'), menu = document.querySelector('#tools-menu');
  menu.insertAdjacentHTML('beforeend', '<button data-sky="open">שמיים, אור ומזג אוויר</button>');
  const panel = document.createElement('div'); panel.className = 'acct-panel tools-panel an-panel sky-panel'; panel.hidden = true; area.appendChild(panel);
  const q = (s) => panel.querySelector(s);
  let tint = null, canvas = null, frame = 0, timer = null, drops = [], clouds = [], daylight = 1, glow = 0, sun = null, pitchWas = null;
  const state = { clouds: 20, rain: 0, snow: 0, minutes: 720, day: '', shade: true };

  function light() {
    if (!tint) return;
    sun = sunAt(israelTime(state.day, state.minutes));
    const day = Math.max(0, Math.min(1, (sun.alt + 6) / 18)); // 0 לילה, 1 יום
    const low = sun.alt > -6 && sun.alt < 12 ? 1 - Math.abs(sun.alt - 3) / 9 : 0; // זריחה ושקיעה
    const grey = state.clouds / 100;
    daylight = day;
    glow = Math.max(0, low);
    tint.style.background = `linear-gradient(to bottom, rgba(${Math.round(8 + 247 * low)}, ${Math.round(18 + 110 * low)}, ${Math.round(58 - 10 * low)}, ${(0.68 * (1 - day) + 0.28 * Math.max(0, low)).toFixed(2)}), rgba(8, 18, 58, ${(0.6 * (1 - day)).toFixed(2)})), rgba(90, 100, 112, ${(0.1 * grey * day).toFixed(2)})`;
    if (map.getLayer('hill')) {
      map.setLayoutProperty('hill', 'visibility', 'visible');
      map.setPaintProperty('hill', 'hillshade-illumination-anchor', 'map');
      map.setPaintProperty('hill', 'hillshade-illumination-direction', Math.round(sun.az));
      // שמש נמוכה: צל חזק יותר. עננות מטשטשת את הצל
      map.setPaintProperty('hill', 'hillshade-exaggeration', sun.alt <= 0 ? 0.2 : Math.max(0.15, Math.min(0.9, 1 - sun.alt / 90) * (1 - 0.7 * grey)));
    }
    map.setLight({ anchor: 'map', position: [1.3, sun.az, Math.max(5, Math.min(85, 90 - sun.alt))], color: low > 0.3 ? '#ffd2a1' : '#ffffff', intensity: 0.15 + 0.35 * day * (1 - 0.6 * grey) });
    const clock = `${String(Math.floor(state.minutes / 60)).padStart(2, '0')}:${String(state.minutes % 60).padStart(2, '0')}`;
    q('[data-clock]').textContent = clock;
    const { rise, set } = riseSet(state.day);
    q('[data-dial]').innerHTML = dial(sun);
    q('[data-sun]').innerHTML = `${sun.alt > 0 ? `<b>${t('גובה השמש')}: ${Math.round(sun.alt)}°</b><span>${t('כיוון השמש')}: ${t(SIDES[Math.round(sun.az / 45) % 8])} (${Math.round(sun.az)}°)</span>` : `<b>${t('השמש מתחת לאופק')}</b>`}
      <span>${t('זריחה')} ${hhmm(rise)} · ${t('שקיעה')} ${hhmm(set)}</span>
      ${sun.alt > 3 ? `<span>${t('צל של עץ בגובה 5 מטר')}: ${Math.round(5 / Math.tan(sun.alt * RAD))} ${t('מטר')}</span>` : ''}`;
    cast();
  }

  // שמיים: צבע לפי האור, שמש או ירח (בתצוגה הקטנה) ועננים לפי אחוז העננות. h: גובה הרצועה בפיקסלים
  function drawSky(g, W, h, shift, body) {
    const cover = state.clouds / 100, wet = state.rain || state.snow;
    const mix = (a, b, k) => a.map((v, i) => Math.round(v + (b[i] - v) * k));
    const top = mix([10, 18, 45], mix([78, 138, 214], [138, 150, 164], cover * 0.85), daylight);
    const bottom = mix(mix([26, 36, 70], mix([196, 224, 246], [202, 208, 214], cover), daylight), [255, 160, 96], glow * (1 - 0.6 * cover));
    const back = g.createLinearGradient(0, 0, 0, h);
    back.addColorStop(0, `rgb(${top})`); back.addColorStop(1, `rgb(${bottom})`);
    g.fillStyle = back; g.fillRect(0, 0, W, h);
    if (body) {
      // בתצוגה הקטנה: מזרח מימין לשמאל לפי כיוון השעון, והגובה לפי גובה השמש
      const up = body.alt > 0, x = W * Math.max(0.06, Math.min(0.94, up ? (body.az - 60) / 240 : 0.78)), y = up ? h * (0.92 - Math.min(70, body.alt) / 90) : h * 0.3;
      const halo = g.createRadialGradient(x, y, 0, x, y, h * 0.35);
      halo.addColorStop(0, up ? 'rgba(255,236,170,.9)' : 'rgba(220,230,255,.45)'); halo.addColorStop(1, 'rgba(255,236,170,0)');
      g.fillStyle = halo; g.fillRect(0, 0, W, h);
      g.fillStyle = up ? '#ffd43b' : '#e9ecf5'; g.beginPath(); g.arc(x, y, h * 0.09, 0, Math.PI * 2); g.fill();
    }
    const colour = mix([58, 68, 94], wet ? [150, 160, 172] : mix([255, 255, 255], [214, 220, 226], cover * 0.6), daylight).join(',');
    const size = Math.max(W * 0.05, h * 0.55);
    clouds.slice(0, Math.round(cover * clouds.length)).forEach((c) => {
      c.x = (c.x + c.v) % 1;
      // ענן נמוך ברצועה רחוק יותר, ולכן קטן יותר
      const r = size * (0.5 + c.r * 3) * (1 - 0.55 * c.y), x = ((((c.x - shift) % 1) + 1) % 1) * (W + 4 * r) - 2 * r, y = h * (0.08 + c.y * 0.8);
      c.puffs.forEach(([dx, dy, k]) => {
        g.save(); g.translate(x + dx * r, y + dy * r * 0.6); g.scale(k * r, k * r * 0.42);
        const fill = g.createRadialGradient(0, 0, 0, 0, 0, 1);
        fill.addColorStop(0, `rgba(${colour},.92)`); fill.addColorStop(0.55, `rgba(${colour},.6)`); fill.addColorStop(1, `rgba(${colour},0)`);
        g.fillStyle = fill; g.fillRect(-1, -1, 2, 2); g.restore();
      });
    });
  }
  // קו האופק במסך, לפי זווית ההטיה. ערך שלילי: השמיים לא נראים במבט הזה
  const horizon = () => canvas.height / 2 - map.transform.cameraToCenterDistance * Math.tan((90 - map.getPitch()) * RAD);

  function paint() {
    const g = canvas.getContext('2d'), W = canvas.width, H = canvas.height, edge = horizon();
    g.clearRect(0, 0, W, H);
    if (edge > 8) {
      g.save(); g.beginPath(); g.rect(0, 0, W, edge); g.clip();
      drawSky(g, W, edge, map.getBearing() / 360);
      g.restore();
      // מעבר רך בין השמיים לקרקע
      const haze = g.createLinearGradient(0, edge, 0, edge + 26), tone = Math.round(40 + 175 * daylight);
      haze.addColorStop(0, `rgba(${tone},${tone + 8},${tone + 18},.85)`); haze.addColorStop(1, `rgba(${tone},${tone + 8},${tone + 18},0)`);
      g.fillStyle = haze; g.fillRect(0, edge, W, 26);
    }
    const view = q('.sky-view');
    if (view) drawSky(view.getContext('2d'), view.width, view.height, 0, sun);
    const snow = state.snow > 0, n = Math.round((snow ? state.snow : state.rain) * 6);
    g.strokeStyle = 'rgba(120,160,215,.7)'; g.fillStyle = 'rgba(255,255,255,.95)'; g.lineWidth = 1.2;
    g.beginPath();
    drops.slice(0, n).forEach((p) => {
      p.y = (p.y + (snow ? 0.002 : 0.022) * p.s) % 1; if (snow) p.x = (p.x + Math.sin(p.y * 20 + p.s * 9) * 0.0006 + 1) % 1;
      const x = p.x * W, y = p.y * H;
      if (snow) { g.moveTo(x + 2.4 * p.s, y); g.arc(x, y, 2.4 * p.s, 0, Math.PI * 2); } else { g.moveTo(x, y); g.lineTo(x - 2, y + 14 * p.s); }
    });
    if (snow) g.fill(); else g.stroke();
  }
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  function loop() {
    frame = 0;
    if (!canvas) return;
    if (canvas.width !== area.clientWidth || canvas.height !== area.clientHeight) { canvas.width = area.clientWidth; canvas.height = area.clientHeight; }
    paint();
    if (!still && (state.clouds || state.rain || state.snow)) frame = requestAnimationFrame(loop);
  }
  const redraw = () => { if (!frame) loop(); };

  function close() {
    clearInterval(timer); timer = null; cancelAnimationFrame(frame); frame = 0;
    tint?.remove(); canvas?.remove(); tint = canvas = null; panel.hidden = true;
    map.off('move', redraw);
    map.off('moveend', cast);
    clearTimeout(shadowTimer); shadowTimer = 0; shadows.clear();
    if (pitchWas !== null) {
      map.once('moveend', () => map.setMaxPitch(75));
      map.easeTo({ pitch: pitchWas, duration: 700 }, { rhHistory: true });
      pitchWas = null;
    }
    if (map.getLayer('hill')) {
      map.setPaintProperty('hill', 'hillshade-illumination-anchor', 'viewport');
      map.setPaintProperty('hill', 'hillshade-illumination-direction', 335);
      map.setPaintProperty('hill', 'hillshade-exaggeration', 0.35);
      map.setLayoutProperty('hill', 'visibility', ctx.mode?.() === '2d' ? 'none' : 'visible');
    }
    map.setLight({ anchor: 'viewport', position: [1.15, 210, 30], color: '#ffffff', intensity: 0.5 });
  }

  async function now(button) {
    button.disabled = true;
    try {
      const j = await getJSON(`https://api.open-meteo.com/v1/forecast?latitude=${LAT}&longitude=${LON}&current=cloud_cover,rain,showers,snowfall&timezone=Asia%2FJerusalem`);
      const c = j.current, rain = (c.rain || 0) + (c.showers || 0);
      state.clouds = c.cloud_cover; state.rain = rain ? Math.min(100, 25 + rain * 20) : 0; state.snow = c.snowfall ? 50 : 0;
      state.day = c.time.slice(0, 10); state.minutes = Number(c.time.slice(11, 13)) * 60 + Number(c.time.slice(14, 16));
      sync(); light(); redraw();
      q('[data-msg]').textContent = `${t('לפי Open-Meteo, עכשיו')}: ${t('עננות')} ${c.cloud_cover}%, ${t('גשם')} ${rain} ${t('מ"מ')}`;
    } catch (e) { console.warn(e); q('[data-msg]').textContent = t('נתוני מזג האוויר לא נטענו כרגע. נסו שוב מאוחר יותר.'); }
    button.disabled = false;
  }
  const sync = () => ['clouds', 'rain', 'snow', 'minutes', 'day'].forEach((k) => { q(`[data-v="${k}"]`).value = state[k]; });

  function open() {
    menu.hidden = true;
    document.querySelector('.tools-panel:not([hidden]) .tbl-x')?.click();
    close();
    const today = new Date();
    state.day ||= new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(today);
    const range = (k, label, max, step = 5) => `<label class="an-l">${t(label)}<input type="range" data-v="${k}" min="0" max="${max}" step="${step}" dir="ltr"></label>`;
    panel.innerHTML = `<div class="acct-head"><b>${t('שמיים, אור ומזג אוויר')}</b><button type="button" class="tbl-x" aria-label="${t('סגירה')}">×</button></div>
      <canvas class="sky-view" width="560" height="130" role="img" aria-label="${t('השמיים')}"></canvas>
      <div class="tl-year"><b data-clock></b><button type="button" class="acct-more" data-play>${t('הנפשת יממה')}</button></div>
      ${range('minutes', 'שעה', 1435)}
      <div class="sky-sun"><span data-dial></span><div class="acct-msg" data-sun></div></div>
      <label class="sky-check"><input type="checkbox" data-shade${state.shade ? ' checked' : ''}> ${t('הצגת צל על הקרקע')}</label>
      <label class="an-l">${t('תאריך')}<input type="date" data-v="day"></label>
      ${range('clouds', 'עננות', 100)}${range('rain', 'גשם', 100)}${range('snow', 'שלג', 100)}
      <div class="cad-tools"><button type="button" data-now>${t('מזג האוויר עכשיו')}</button></div><div class="acct-msg" data-msg></div>
      <p class="ar-note">${t('זו הדמיה להמחשה. צל ההרים מחושב ממודל הגבהים. צל של מבנים ועצים מוצג מקרוב, והעצים רק כשהשכבה שלהם מוצגת בתלת-ממד.')}</p>`;
    panel.hidden = false;
    tint = document.createElement('div'); tint.className = 'sky-tint';
    canvas = document.createElement('canvas'); canvas.className = 'sky-canvas';
    area.append(tint, canvas);
    const rnd = (i) => { const x = Math.sin(i * 91.7 + 13.1) * 43758.5453; return x - Math.floor(x); };
    drops = Array.from({ length: 600 }, (_, i) => ({ x: rnd(i), y: rnd(i + 1000), s: 0.6 + rnd(i + 2000) * 0.7 }));
    clouds = Array.from({ length: 25 }, (_, i) => ({ x: rnd(i + 5), y: rnd(i + 50) * 0.55, r: 0.08 + rnd(i + 90) * 0.12, v: 0.0001 + rnd(i + 130) * 0.0002,
      puffs: Array.from({ length: 5 }, (_, k) => [(rnd(i * 7 + k) - 0.5) * 1.8, (rnd(i * 11 + k + 3) - 0.5) * 0.6, 0.55 + rnd(i * 13 + k + 9) * 0.6]) }));
    sync(); light(); redraw();
    map.on('move', redraw);
    map.on('moveend', cast);
    q('[data-shade]').addEventListener('change', (e) => { state.shade = e.target.checked; cast(); });
    // בתלת-ממד מטים את המבט כדי לראות את השמיים מעל האופק
    if (ctx.mode?.() !== '2d') {
      pitchWas = map.getPitch();
      map.setMaxPitch(82);
      map.easeTo({ pitch: 80, duration: 900 }, { rhHistory: true });
    }
    q('.tbl-x').addEventListener('click', close);
    panel.oninput = (e) => {
      const k = e.target.dataset.v; if (!k) return;
      state[k] = k === 'day' ? e.target.value || state.day : Number(e.target.value);
      if (k === 'rain' && state.rain) { state.snow = 0; state.clouds = Math.max(state.clouds, 60); sync(); }
      if (k === 'snow' && state.snow) { state.rain = 0; state.clouds = Math.max(state.clouds, 60); sync(); }
      light(); redraw();
    };
    const play = q('[data-play]');
    play.addEventListener('click', () => {
      if (timer) { clearInterval(timer); timer = null; play.textContent = t('הנפשת יממה'); return; }
      play.textContent = t('עצירה');
      timer = setInterval(() => { state.minutes = (state.minutes + 10) % 1440; sync(); light(); redraw(); }, 100);
    });
    q('[data-now]').addEventListener('click', (e) => now(e.target));
  }
  menu.querySelector('[data-sky="open"]').addEventListener('click', open);
}
