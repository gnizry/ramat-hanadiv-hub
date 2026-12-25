// קואורדינטות על המפה: (1) רשת קווים לפי ITM / UTM / גיאוגרפי, עם מרווח שמתאים את עצמו לזום.
// (2) סרגל בתחתית המפה עם מיקום העכבר בשתי מערכות לבחירה, גובה, שיפוע, מפנה וקנה מידה. אפשר לקפל אותו.
import { toGrid, fromGrid } from './geo-grid.js';
import { terrainAt } from './mapgl-profile.js';
import { t } from './i18n.js';

// --- מערכות קואורדינטות -------------------------------------------------------------------
const dms = (v, pos, neg, seconds = true) => {
  const a = Math.abs(v), d = Math.floor(a), mf = (a - d) * 60, m = Math.floor(mf);
  return seconds ? `${d}°${String(m).padStart(2, '0')}'${((mf - m) * 60).toFixed(1).padStart(4, '0')}"${v < 0 ? neg : pos}` : `${d}°${mf.toFixed(4).padStart(7, '0')}'${v < 0 ? neg : pos}`;
};
const grid = (key) => (ll) => toGrid(key, ll[0], ll[1]).map((v) => Math.round(v)).join(' / ');
const SYSTEMS = {
  itm: { name: 'רשת ישראל החדשה', format: grid('itm') },
  dd: { name: 'מעלות עשרוניות', format: ([x, y]) => `${y.toFixed(6)}, ${x.toFixed(6)}` },
  utm: { name: 'UTM 36N', format: grid('utm') },
  dms: { name: 'מעלות, דקות, שניות', format: ([x, y]) => `${dms(y, 'N', 'S')} ${dms(x, 'E', 'W')}` },
  dm: { name: 'מעלות ודקות', format: ([x, y]) => `${dms(y, 'N', 'S', false)} ${dms(x, 'E', 'W', false)}` },
  merc: { name: 'Web Mercator', format: ([x, y]) => `${Math.round((x * 20037508.34) / 180)} / ${Math.round((Math.log(Math.tan(((90 + y) * Math.PI) / 360)) * 6378137))}` },
};
const EXTRA = [['elev', 'גובה'], ['slope', 'שיפוע'], ['aspect', 'מפנה'], ['scale', 'קנה מידה']];
// רשתות שאפשר לצייר, והמרווחים האפשריים (מטרים או מעלות)
const GRIDS = {
  itm: { name: 'רשת ישראל החדשה', short: 'ITM', steps: [10, 25, 50, 100, 250, 500, 1000, 2000, 5000, 10000, 25000, 50000, 100000] },
  utm: { name: 'UTM 36N', short: 'UTM', steps: [10, 25, 50, 100, 250, 500, 1000, 2000, 5000, 10000, 25000, 50000, 100000] },
  geo: { name: 'גיאוגרפי (מעלות)', short: '°', geo: true, steps: [0.0001, 0.00025, 0.0005, 0.001, 0.0025, 0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1] },
};

// סמל הקיפול: חץ כפול שמאלה, לכיוון הכפתור שאליו הסרגל מתכווץ
const HIDE = '<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3 3 8l5 5M13 3 8 8l5 5"/></svg>';

const KEY = 'rh.coords';
const saved = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };

export function initCoords(ctx) {
  const { map } = ctx;
  const state = { open: window.innerWidth > 700, a: 'itm', b: 'dd', show: { elev: true, slope: false, aspect: false, scale: false }, grid: false, gridCrs: 'itm', gridStep: 0, ...saved() };
  const save = () => localStorage.setItem(KEY, JSON.stringify(state));
  const area = document.querySelector('.map-area');

  // --- רשת הקווים ------------------------------------------------------------------------
  const empty = { type: 'FeatureCollection', features: [] };
  function ensure() {
    if (map.getSource('cg')) return;
    map.addSource('cg', { type: 'geojson', data: empty });
    map.addLayer({ id: 'cg-case', type: 'line', source: 'cg', filter: ['==', '$type', 'LineString'], paint: { 'line-color': '#fff', 'line-width': 2.4, 'line-opacity': 0.6 } });
    map.addLayer({ id: 'cg-line', type: 'line', source: 'cg', filter: ['==', '$type', 'LineString'], paint: { 'line-color': '#1f2a44', 'line-width': 1.1, 'line-opacity': 0.8 } });
    map.addLayer({ id: 'cg-lbl', type: 'symbol', source: 'cg', filter: ['==', '$type', 'Point'], layout: { 'text-field': ['get', 't'], 'text-font': ['Noto Sans Bold'], 'text-size': 11.5, 'text-allow-overlap': true, 'text-ignore-placement': true }, paint: { 'text-color': '#1f2a44', 'text-halo-color': '#fff', 'text-halo-width': 2 } });
  }
  function buildGrid() {
    const spec = GRIDS[state.gridCrs], canvas = map.getCanvas(), W = canvas.clientWidth, H = canvas.clientHeight;
    // תחום התצוגה במערכת הרשת (בתלת־ממד מגבילים את הקצה הרחוק)
    const top = map.getPitch() > 30 ? H * 0.2 : 0;
    const corners = [[0, top], [W / 2, top], [W, top], [W, H / 2], [W, H], [W / 2, H], [0, H], [0, H / 2]].map(([x, y]) => map.unproject([x, y]));
    const xy = corners.map((p) => (spec.geo ? [p.lng, p.lat] : toGrid(state.gridCrs, p.lng, p.lat)));
    const xs = xy.map((p) => p[0]), ys = xy.map((p) => p[1]);
    const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    // מרווח אוטומטי: בערך קו כל 170 פיקסלים
    const want = Math.max((maxX - minX) / Math.max(3, W / 170), (maxY - minY) / Math.max(3, H / 170));
    let step = +state.gridStep || spec.steps.find((s) => s >= want) || spec.steps.at(-1);
    while ((maxX - minX) / step > 60 || (maxY - minY) / step > 60) step = spec.steps[spec.steps.indexOf(step) + 1] ?? step * 2; // מרווח ידני קטן מדי לזום
    const back = (x, y) => (spec.geo ? [x, y] : fromGrid(state.gridCrs, x, y));
    const decimals = spec.geo ? Math.max(0, (String(step).split('.')[1] || '').length) : 0;
    const text = (v) => (spec.geo ? `${v.toFixed(decimals)}°` : String(Math.round(v)));
    const features = [];
    const line = (vertical, v) => {
      const [from, to] = vertical ? [minY, maxY] : [minX, maxX], pad = step;
      const pts = Array.from({ length: 41 }, (_, i) => { const u = from - pad + (i / 40) * (to - from + 2 * pad); return vertical ? back(v, u) : back(u, v); });
      features.push({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: pts } });
      // תווית בקצה המסך: לקווים אנכיים למעלה, לאופקיים משמאל
      let best = null;
      pts.forEach((p, i) => {
        if (!i) return;
        const a = map.project(pts[i - 1]), b = map.project(p);
        const edge = vertical ? 'y' : 'x', other = vertical ? 'x' : 'y', target = vertical ? top + 70 : 100;
        if ((a[edge] - target) * (b[edge] - target) > 0 || a[edge] === b[edge]) return;
        const k = (target - a[edge]) / (b[edge] - a[edge]), at = a[other] + (b[other] - a[other]) * k;
        if (at > 90 && at < (vertical ? W : H) - 30) best = [pts[i - 1][0] + (p[0] - pts[i - 1][0]) * k, pts[i - 1][1] + (p[1] - pts[i - 1][1]) * k];
      });
      if (best) features.push({ type: 'Feature', properties: { t: text(v) }, geometry: { type: 'Point', coordinates: best } });
    };
    for (let v = Math.ceil(minX / step) * step; v <= maxX; v += step) line(true, v);
    for (let v = Math.ceil(minY / step) * step; v <= maxY; v += step) line(false, v);
    return { data: { type: 'FeatureCollection', features }, step };
  }
  let drawn = null;
  function drawGrid() {
    if (!state.grid) { if (map.getSource('cg')) map.getSource('cg').setData(empty); drawn = null; info(); return; }
    ensure();
    const g = buildGrid(); drawn = g.step;
    map.getSource('cg').setData(g.data);
    ['cg-case', 'cg-line', 'cg-lbl'].forEach((id) => map.moveLayer(id));
    info();
  }

  // --- הגדרות הרשת בתפריט "הגדרות" -----------------------------------------------------------
  const settings = document.querySelector('#settings-menu'), box = document.createElement('div'); box.className = 'cg-set';
  box.innerHTML = `<button type="button" class="set-toggle" data-grid aria-pressed="false">רשת קואורדינטות</button>
    <div class="cg-opts" hidden><label>מערכת<select data-gcrs>${Object.entries(GRIDS).map(([k, g]) => `<option value="${k}">${g.name}</option>`).join('')}</select></label>
      <label>מרווח<select data-gstep></select></label></div>`;
  settings.append(box);
  const stepName = (s) => (GRIDS[state.gridCrs].geo ? `${s}°` : s >= 1000 ? `${s / 1000} ${t('ק"מ')}` : `${s} ${t("מ'")}`);
  function syncSettings() {
    const b = box.querySelector('[data-grid]');
    b.classList.toggle('is-on', state.grid); b.setAttribute('aria-pressed', state.grid);
    box.querySelector('.cg-opts').hidden = !state.grid;
    box.querySelector('[data-gcrs]').value = state.gridCrs;
    const sel = box.querySelector('[data-gstep]');
    sel.innerHTML = `<option value="0">${t('אוטומטי')}</option>${GRIDS[state.gridCrs].steps.map((s) => `<option value="${s}">${stepName(s)}</option>`).join('')}`;
    sel.value = String(state.gridStep);
    syncBarGrid();
  }
  const setGrid = (patch) => { Object.assign(state, patch); save(); syncSettings(); drawGrid(); };
  box.querySelector('[data-grid]').addEventListener('click', () => setGrid({ grid: !state.grid }));
  box.querySelector('[data-gcrs]').addEventListener('change', (e) => setGrid({ gridCrs: e.target.value, gridStep: 0 }));
  box.querySelector('[data-gstep]').addEventListener('change', (e) => setGrid({ gridStep: +e.target.value }));

  // --- סרגל הקואורדינטות ---------------------------------------------------------------------
  const bar = document.createElement('div'); bar.className = 'cbar'; area.append(bar);
  let last = null, extra = {}, timer = null, run = 0;
  const options = (selected, none) => `${none ? `<option value="">${t('ללא')}</option>` : ''}${Object.entries(SYSTEMS).map(([k, s]) => `<option value="${k}"${k === selected ? ' selected' : ''}>${t(s.name)}</option>`).join('')}`;
  function render() {
    bar.classList.toggle('is-closed', !state.open);
    if (!state.open) {
      bar.innerHTML = `<button type="button" class="cbar-open" title="${t('הצגת קואורדינטות')}" aria-label="${t('הצגת קואורדינטות')}">⌖ XY</button>`;
      bar.firstChild.addEventListener('click', () => { state.open = true; save(); render(); });
      return;
    }
    const field = (key) => `<span class="cbar-f"><select data-sys="${key}" aria-label="${t('מערכת קואורדינטות')}">${options(state[key], key === 'b')}</select>${state[key] ? `<button type="button" data-copy="${key}" title="${t('העתקה')}"><bdi dir="ltr">—</bdi></button>` : ''}</span>`;
    bar.innerHTML = `${field('a')}${field('b')}
      ${EXTRA.filter(([k]) => state.show[k]).map(([k, name]) => `<span class="cbar-f"><small>${t(name)}</small><b data-v="${k}">—</b></span>`).join('')}
      <span class="cbar-f"><button type="button" dir="auto" data-bargrid aria-expanded="false" title="${t('בחירת רשת קואורדינטות על המפה')}"></button>
        <button type="button" data-more aria-expanded="false" title="${t('מה להציג')}" aria-label="${t('מה להציג')}">⋯</button>
        <button type="button" data-close title="${t('הסתרה')}" aria-label="${t('הסתרה')}">${HIDE}</button></span>
      <div class="cbar-pop" hidden>${EXTRA.map(([k, name]) => `<label><input type="checkbox" data-show="${k}"${state.show[k] ? ' checked' : ''}> ${t(name)}</label>`).join('')}<small data-step></small></div>
      <div class="cbar-pop cbar-grid" hidden><b>${t('רשת קואורדינטות על המפה')}</b>
        ${[['', 'ללא רשת'], ...Object.entries(GRIDS).map(([k, g]) => [k, g.name])].map(([k, name]) => `<label><input type="radio" name="cbar-grid" value="${k}"${(state.grid ? state.gridCrs : '') === k ? ' checked' : ''}> ${t(name)}</label>`).join('')}
        <label class="cbar-step">${t('מרווח')} <select data-bstep></select></label></div>`;
    bar.querySelectorAll('[data-sys]').forEach((s) => s.addEventListener('change', () => { state[s.dataset.sys] = s.value; save(); render(); }));
    bar.querySelectorAll('[data-copy]').forEach((b) => b.addEventListener('click', async () => {
      const value = b.querySelector('bdi').textContent;
      try { await navigator.clipboard.writeText(value); b.querySelector('bdi').textContent = t('הועתק'); setTimeout(values, 900); } catch { /* אין גישה ללוח */ }
    }));
    bar.querySelectorAll('[data-show]').forEach((c) => c.addEventListener('change', () => { state.show[c.dataset.show] = c.checked; save(); render(); bar.querySelector('.cbar-pop:not(.cbar-grid)').hidden = false; terrain(); }));
    // שתי חלוניות: בחירת הרשת, ומה להציג בסרגל. פתיחת אחת סוגרת את השנייה
    const pops = [[bar.querySelector('[data-bargrid]'), bar.querySelector('.cbar-grid')], [bar.querySelector('[data-more]'), bar.querySelector('.cbar-pop:not(.cbar-grid)')]];
    pops.forEach(([button, pop]) => button.addEventListener('click', () => {
      const open = pop.hidden;
      pops.forEach(([b, x]) => { x.hidden = true; b.setAttribute('aria-expanded', 'false'); });
      pop.hidden = !open; button.setAttribute('aria-expanded', open);
    }));
    bar.querySelectorAll('[name="cbar-grid"]').forEach((r) => r.addEventListener('change', () => setGrid(r.value ? { grid: true, gridCrs: r.value, gridStep: r.value === state.gridCrs ? state.gridStep : 0 } : { grid: false })));
    bar.querySelector('[data-bstep]').addEventListener('change', (e) => setGrid({ gridStep: +e.target.value }));
    syncBarGrid();
    bar.querySelector('[data-close]').addEventListener('click', () => { state.open = false; save(); render(); });
    values(); info();
  }
  // כפתור הרשת מראה איזו רשת דולקת, והחלונית מסונכרנת עם "הגדרות"
  function syncBarGrid() {
    const button = bar.querySelector('[data-bargrid]'); if (!button) return;
    button.textContent = `▦ ${t('רשת')}${state.grid ? `: ${GRIDS[state.gridCrs].short}` : ''} ▴`;
    button.classList.toggle('is-on', state.grid);
    bar.querySelectorAll('[name="cbar-grid"]').forEach((r) => { r.checked = r.value === (state.grid ? state.gridCrs : ''); });
    const sel = bar.querySelector('[data-bstep]');
    sel.innerHTML = `<option value="0">${t('אוטומטי')}</option>${GRIDS[state.gridCrs].steps.map((s) => `<option value="${s}">${stepName(s)}</option>`).join('')}`;
    sel.value = String(state.gridStep);
    bar.querySelector('.cbar-step').hidden = !state.grid;
  }
  function info() { const el = bar.querySelector('[data-step]'); if (el) el.textContent = state.grid && drawn ? `${t('מרווח הרשת')}: ${stepName(drawn)}` : ''; }
  // ערכים מהירים (בלי קריאת נתונים)
  function values() {
    if (!state.open) return;
    const c = last || map.getCenter(), ll = [c.lng, c.lat];
    bar.querySelectorAll('[data-copy]').forEach((b) => { b.querySelector('bdi').textContent = SYSTEMS[state[b.dataset.copy]].format(ll); });
    const set = (k, v) => { const el = bar.querySelector(`[data-v="${k}"]`); if (el) el.textContent = v; };
    set('elev', extra.elev != null ? `${Math.round(extra.elev)} ${t("מ'")}` : '—');
    set('slope', extra.slope != null ? `${Math.round(extra.slope)}°` : '—');
    set('aspect', extra.aspectName ? t(extra.aspectName) : '—');
    // קנה מידה למסך של 96 dpi
    set('scale', `1:${Math.round((40075016.686 * Math.cos((c.lat * Math.PI) / 180)) / (512 * 2 ** map.getZoom()) / (0.0254 / 96)).toLocaleString('en')}`);
  }
  // גובה, שיפוע ומפנה: אחרי שהעכבר נעצר לרגע
  function terrain() {
    clearTimeout(timer);
    if (!state.open || !(state.show.elev || state.show.slope || state.show.aspect)) return;
    timer = setTimeout(async () => {
      const id = ++run, c = last || map.getCenter();
      try { const r = await terrainAt(c.lng, c.lat); if (id === run) { extra = r; values(); } } catch { /* אין נתוני גובה */ }
    }, 90);
  }
  let frame = 0;
  const moved = () => { if (!frame) frame = requestAnimationFrame(() => { frame = 0; values(); }); terrain(); };
  map.on('mousemove', (e) => { last = e.lngLat; moved(); });
  map.on('click', (e) => { last = e.lngLat; moved(); }); // במגע: מיקום ההקשה
  map.on('dragstart', () => { if (matchMedia('(pointer: coarse)').matches) last = null; });
  map.on('moveend', () => { if (state.grid) drawGrid(); values(); if (!last) terrain(); });
  map.on('style.load', () => { if (state.grid) drawGrid(); });

  render(); syncSettings(); terrain();
  if (state.grid) (map.loaded() ? drawGrid() : map.once('load', drawGrid));
}
