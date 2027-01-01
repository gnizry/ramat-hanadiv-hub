// השוואת תצלומי אוויר: מסך השוואה על כל שטח המפה, עם כמה דרכי השוואה, ציר שנים, סימון ממצאים ושמירת תמונה.
// שתי מפות זזות יחד: A מלמטה ו-B מעליה, וכל מצב קובע איזה חלק מ-B רואים.
import { t, lang } from './i18n.js';
import { SATELLITE as ESRI } from './aerial.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const BORDER_ID = 'abbaafda33bc457998158d8bf818107f';
const NAME = lang === 'he' ? 'LabelHeb' : 'LabelEng'; // שדה שם המקום בשכבת שמות המקומות
const MODES = [
  ['swipe', 'וילון לצדדים', 'גוררים את הקו ימינה ושמאלה'], ['swipeh', 'וילון למעלה ולמטה', 'גוררים את הקו למעלה ולמטה'],
  ['lens', 'עדשה', 'מזיזים את העכבר, ובעיגול רואים את התצלום השני'], ['side', 'זה לצד זה', 'שתי מפות שזזות יחד'],
  ['fade', 'מעבר הדרגתי', 'מחוון שמעביר מתצלום לתצלום'], ['blink', 'הבהוב', 'שני התצלומים מתחלפים, ושינויים קופצים לעין'],
  ['diff', 'הדגשת הבדלים', 'מה שלא השתנה נראה כהה. צללים ועונה אחרת נראים גם הם כהבדל'], ['time', 'ציר זמן', 'מריצים את כל השנים בזו אחר זו'],
];

export function initCompare(ctx) {
  const { map } = ctx;
  const area = document.querySelector('.map-area');
  let box = null, maps = [], sources = [], state = null, timer = null, marks = [], marking = false;

  // כל התצלומים שאפשר להשוות, מהישן לחדש, ובסוף תצלום הלוויין והמפה
  function listSources() {
    const photos = ctx.allLayers.filter((l) => l.category.id === 'imagery' && !/מפה היסטורית/.test(l.title)).map((l) => {
      const year = +(l.title.match(/(19|20)\d\d/)?.[0] || 0);
      const area_ = l.title.replace(/^(צילום אוויר|אורתופוטו)\s*/, '').replace(String(year), '').trim();
      return { id: l.itemId, cfg: l, year, part: !!area_ || /רחפן/.test(l.title), title: l.title, short: area_ ? `${year} ${area_}` : String(year) };
    }).sort((a, b) => a.part - b.part || a.year - b.year);
    return [...photos, { id: 'sat', year: 9998, title: 'לוויין עדכני (Esri)', short: 'לוויין' }, { id: 'map', year: 9999, title: 'המפה', short: 'מפה' }];
  }
  const src = (id) => sources.find((s) => s.id === id);
  const fullYears = () => sources.filter((s) => s.cfg && !s.part);

  async function open(options = {}) {
    if (box) close();
    sources = listSources();
    const years = fullYears(), has = (id) => (src(id) ? id : null);
    // ברירת מחדל: 2004 מול התצלום החדש ביותר, כדי שיהיה מה לראות
    state = { a: has(options.a) || (years.find((s) => s.year === 2004) || years.at(-2))?.id, b: has(options.b) || years.at(-1)?.id, mode: MODES.some((m) => m[0] === options.mode) ? options.mode : 'swipe', frac: 0.5, names: true, radius: 160, alpha: 0.5, speed: 1200 };
    const canvas = map.getCanvas(), middle = map.unproject([canvas.clientWidth / 2, canvas.clientHeight / 2]);
    const view = { center: options.center || middle, zoom: options.zoom ?? Math.max(map.getZoom(), 14), bearing: map.getBearing() };
    document.querySelector('.tools-panel:not([hidden]) .tbl-x')?.click();
    window.__drawing = true; // לחיצה וקליק ימני של המפה הראשית לא פועלים מתחת
    marks = []; marking = false;

    const pick = (side) => `<label class="cx-pick cx-pick--${side}"><b>${side.toUpperCase()}</b><button type="button" data-step="${side}:-1" aria-label="תצלום קודם">‹</button>
      <select data-src="${side}">${sources.map((s) => `<option value="${s.id}">${esc(t(s.title))}</option>`).join('')}</select><button type="button" data-step="${side}:1" aria-label="תצלום הבא">›</button></label>`;
    box = document.createElement('div'); box.className = 'cx';
    box.innerHTML = `
      <div class="cx-top">
        <strong>השוואת תצלומי אוויר</strong>
        ${pick('a')}<button type="button" class="cx-btn" data-swap title="החלפה בין הצדדים" aria-label="החלפה בין הצדדים">⇄</button>${pick('b')}
        <button type="button" class="cx-btn cx-exit" data-exit>חזרה למפה</button>
      </div>
      <div class="cx-modes" role="tablist">${MODES.map(([id, name]) => `<button type="button" role="tab" data-mode="${id}">${name}</button>`).join('')}</div>
      <div class="cx-stage">
        <div class="cx-map cx-a"></div><div class="cx-map cx-b"></div>
        <div class="cx-bar" role="slider" tabindex="0" aria-label="וילון השוואה"><span></span></div>
        <div class="cx-ring"></div>
        <div class="cx-tag cx-tag--a"></div><div class="cx-tag cx-tag--b"></div>
        <div class="cx-note" hidden></div>
        <aside class="cx-marks" hidden></aside>
      </div>
      <div class="cx-bottom">
        <div class="cx-ctl" data-ctl></div>
        <div class="cx-years">${fullYears().map((s) => `<button type="button" data-year="${s.id}">${s.short}</button>`).join('')}</div>
        <div class="cx-actions">
          <select data-place aria-label="מעבר לאזור"><option value="">מעבר לאזור…</option></select>
          <label><input type="checkbox" data-names checked> שמות וגבול</label>
          <button type="button" class="cx-btn" data-mark aria-pressed="false">סימון שינוי</button>
          <button type="button" class="cx-btn" data-shot>שמירת תמונה</button>
          <button type="button" class="cx-btn" data-link>העתקת קישור</button>
        </div>
      </div>`;
    area.appendChild(box);
    const q = (s) => box.querySelector(s);

    maps = ['.cx-a', '.cx-b'].map((sel) => new maplibregl.Map({
      locale: { 'ScaleControl.Meters': t('מ׳'), 'ScaleControl.Kilometers': t('ק״מ') }, // קנה המידה בשפת הממשק
      container: q(sel), ...view, pitch: 0, maxPitch: 0, attributionControl: false, preserveDrawingBuffer: true, maxZoom: 21,
      style: { version: 8, glyphs: map.getStyle().glyphs, sources: {}, layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#d8dee0' } }] },
    }));
    maps[0].addControl(new maplibregl.ScaleControl({ maxWidth: 110 }), 'bottom-left');
    let syncing = false;
    maps.forEach((m, i) => {
      m.on('move', () => { if (syncing) return; syncing = true; const o = maps[1 - i]; o.jumpTo({ center: m.getCenter(), zoom: m.getZoom(), bearing: m.getBearing() }); syncing = false; });
      m.on('click', (e) => { if (marking) addMark(e.lngLat); });
    });
    await Promise.all(maps.map((m) => new Promise((done) => (m.loaded() ? done() : m.once('load', done)))));
    if (!box) return;
    bindControls(q);
    fillPlaces(q('[data-place]'));
    addContext();
    await apply();
  }

  function close() {
    stop();
    if (!box) return;
    const c = maps[0]; if (c) map.jumpTo({ center: c.getCenter(), zoom: c.getZoom(), bearing: c.getBearing() });
    maps.forEach((m) => m.remove()); maps = []; box.remove(); box = null; window.__drawing = false;
    document.removeEventListener('keydown', onKey);
  }

  // --- שכבות התצלומים -------------------------------------------------------------------
  // מציג בכל מפה את המקור המבוקש; שכבה שכבר נטענה נשארת מוסתרת לטעינה מהירה בפעם הבאה
  async function show(m, id) {
    const s = src(id); if (!s) return;
    const lid = `p-${id}`;
    if (id === 'map') { if (!m.getLayer(lid)) await addBaseMap(m, lid); }
    else if (!m.getLayer(lid)) {
      let spec = { type: 'raster', tileSize: 256, tiles: [ESRI], maxzoom: 18 };
      if (s.cfg) {
        const L = await ctx.load(s.cfg);
        if (L.kind !== 'raster') throw new Error('not raster');
        s.bounds = L.bounds; spec = ctx.rasterSource(L);
      }
      if (!box || m.getLayer(lid)) return;
      m.addSource(lid, spec);
      m.addLayer({ id: lid, type: 'raster', source: lid, paint: { 'raster-fade-duration': 0 } }, m.getLayer('cx-border') ? 'cx-border' : undefined);
    }
    (m.getStyle().layers || []).forEach((l) => { if (l.id.startsWith('p-') || l.id.startsWith('osm-')) m.setLayoutProperty(l.id, 'visibility', (l.id === lid || (id === 'map' && l.id.startsWith('osm-'))) ? 'visible' : 'none'); });
  }
  // המפה הווקטורית (OpenFreeMap) כצד להשוואה
  async function addBaseMap(m, lid) {
    const style = await (await fetch('https://tiles.openfreemap.org/styles/liberty')).json();
    if (!box) return;
    Object.entries(style.sources).forEach(([k, v]) => { if (!m.getSource(`osm-${k}`)) m.addSource(`osm-${k}`, v); });
    m.setSprite(style.sprite);
    const before = m.getLayer('cx-border') ? 'cx-border' : undefined;
    m.addLayer({ id: lid, type: 'background', paint: { 'background-color': '#f4f1ec' } }, before);
    style.layers.filter((l) => l.source && l.type !== 'fill-extrusion').forEach((l) => m.addLayer({ ...l, id: `osm-${l.id}`, source: `osm-${l.source}` }, before));
  }
  // גבול רמת הנדיב ושמות מקומות מעל התצלומים, וגם נקודות הסימון
  async function addContext() {
    const border = ctx.allLayers.find((l) => l.itemId === BORDER_ID);
    const [b, places] = await Promise.all([border ? ctx.load(border).catch(() => null) : null, ctx.getPlaces().catch(() => [])]);
    if (!box) return;
    maps.forEach((m) => {
      if (b?.geojson) { m.addSource('cx-border', { type: 'geojson', data: b.geojson }); m.addLayer({ id: 'cx-border', type: 'line', source: 'cx-border', paint: { 'line-color': '#00e5ff', 'line-width': 1.6 } }); }
      if (places.length) {
        m.addSource('cx-places', { type: 'geojson', data: { type: 'FeatureCollection', features: places } });
        m.addLayer({ id: 'cx-places', type: 'symbol', source: 'cx-places', minzoom: 14.5, layout: { 'text-field': ['get', NAME], 'text-font': ['Noto Sans Regular'], 'text-size': 12 }, paint: { 'text-color': '#fff', 'text-halo-color': 'rgba(0,0,0,.75)', 'text-halo-width': 1.4 } });
      }
      m.addSource('cx-pins', { type: 'geojson', data: pins() });
      m.addLayer({ id: 'cx-pins', type: 'circle', source: 'cx-pins', paint: { 'circle-radius': 11, 'circle-color': '#e8590c', 'circle-stroke-color': '#fff', 'circle-stroke-width': 2 } });
      m.addLayer({ id: 'cx-pins-n', type: 'symbol', source: 'cx-pins', layout: { 'text-field': ['to-string', ['get', 'n']], 'text-font': ['Noto Sans Bold'], 'text-size': 12, 'text-allow-overlap': true }, paint: { 'text-color': '#fff' } });
    });
  }

  // --- מצבי ההשוואה ----------------------------------------------------------------------
  async function apply() {
    if (!box) return;
    const q = (s) => box.querySelector(s), { mode } = state;
    stop();
    box.dataset.mode = mode;
    box.querySelectorAll('[data-mode]').forEach((b) => { b.classList.toggle('is-on', b.dataset.mode === mode); b.setAttribute('aria-selected', b.dataset.mode === mode); });
    q('[data-src="a"]').value = state.a; q('[data-src="b"]').value = state.b;
    box.querySelectorAll('[data-year]').forEach((b) => { b.classList.toggle('is-a', b.dataset.year === state.a); b.classList.toggle('is-b', b.dataset.year === state.b && mode !== 'time'); });
    q('.cx-tag--a').textContent = t(src(state.a).title); q('.cx-tag--b').textContent = t(src(state.b).title);
    place();
    maps.forEach((m) => m.resize());
    if (maps[1] && maps[0]) maps[1].jumpTo({ center: maps[0].getCenter(), zoom: maps[0].getZoom(), bearing: maps[0].getBearing() });
    controls(q('[data-ctl]'));
    try {
      await Promise.all([show(maps[0], state.a), show(maps[1], state.b)]);
      coverage();
    } catch (e) {
      console.warn(e); note('לא ניתן לטעון את התצלום');
    }
    if (mode === 'blink') { let on = true; timer = setInterval(() => { on = !on; q('.cx-b').style.opacity = on ? 1 : 0; q('.cx-tag--b').style.opacity = on ? 1 : 0.25; q('.cx-tag--a').style.opacity = on ? 0.25 : 1; }, state.speed); }
  }
  function stop() {
    clearInterval(timer); timer = null;
    if (!box) return;
    box.querySelectorAll('.cx-b, .cx-tag').forEach((e) => { e.style.opacity = ''; });
  }
  function note(text) { const n = box?.querySelector('.cx-note'); if (!n) return; n.hidden = !text; n.textContent = text ? t(text) : ''; }
  // הודעה כשהתצלום מכסה רק אזור קטן ואנחנו מחוץ לו
  function coverage() {
    const c = maps[0].getCenter();
    const out = [state.a, state.b].map(src).find((s) => s.bounds && (c.lng < s.bounds[0] || c.lng > s.bounds[2] || c.lat < s.bounds[1] || c.lat > s.bounds[3]));
    note('');
    if (!out) return;
    const n = box.querySelector('.cx-note');
    n.hidden = false; n.innerHTML = `<span>${esc(t(out.title))}: ${t('התצלום לא מכסה את האזור הזה')}</span> <button type="button" class="cx-btn">${t('מעבר לאזור התצלום')}</button>`;
    n.querySelector('button').addEventListener('click', () => { maps[0].fitBounds([[out.bounds[0], out.bounds[1]], [out.bounds[2], out.bounds[3]]], { padding: 30, duration: 0 }); coverage(); });
  }
  // מיקום הקו, העדשה והחיתוך של B לפי המצב
  function place(x, y) {
    if (!box) return;
    const stage = box.querySelector('.cx-stage'), b = box.querySelector('.cx-b'), bar = box.querySelector('.cx-bar'), ring = box.querySelector('.cx-ring');
    const { mode, frac, radius, alpha } = state, W = stage.clientWidth, H = stage.clientHeight;
    b.style.clipPath = ''; b.style.mixBlendMode = mode === 'diff' ? 'difference' : ''; b.style.filter = '';
    stage.style.filter = mode === 'diff' ? 'brightness(1.8) contrast(1.2)' : '';
    bar.style.left = bar.style.top = '';
    if (mode === 'swipe') { b.style.clipPath = `inset(0 0 0 ${frac * 100}%)`; bar.style.left = `${frac * 100}%`; }
    if (mode === 'swipeh') { b.style.clipPath = `inset(${frac * 100}% 0 0 0)`; bar.style.top = `${frac * 100}%`; }
    if (mode === 'lens') {
      state.lens = x == null ? state.lens || [W / 2, H / 2] : [x, y];
      const [lx, ly] = state.lens;
      b.style.clipPath = `circle(${radius}px at ${lx}px ${ly}px)`;
      Object.assign(ring.style, { left: `${lx}px`, top: `${ly}px`, width: `${radius * 2}px`, height: `${radius * 2}px` });
    }
    if (mode === 'fade') b.style.opacity = alpha;
  }

  // --- פקדים --------------------------------------------------------------------------
  function controls(host) {
    const { mode } = state, info = MODES.find((m) => m[0] === mode)[2];
    host.innerHTML = `<span>${t(info)}</span>${
      mode === 'fade' ? `<input type="range" data-alpha min="0" max="1" step="0.01" value="${state.alpha}" aria-label="${t('מעבר הדרגתי')}">`
      : mode === 'lens' ? `<label>${t('גודל העדשה')} <input type="range" data-radius min="70" max="320" value="${state.radius}"></label>`
      : mode === 'blink' || mode === 'time' ? `<label>${t('קצב')} <select data-speed><option value="2200">${t('איטי')}</option><option value="1200">${t('רגיל')}</option><option value="500">${t('מהיר')}</option></select></label>${mode === 'time' ? `<button type="button" class="cx-btn" data-play>▶ ${t('הפעלה')}</button>` : ''}` : ''}`;
    const q = (s) => host.querySelector(s);
    q('[data-alpha]')?.addEventListener('input', (e) => { state.alpha = +e.target.value; place(); });
    q('[data-radius]')?.addEventListener('input', (e) => { state.radius = +e.target.value; place(); });
    if (q('[data-speed]')) { q('[data-speed]').value = state.speed; q('[data-speed]').addEventListener('change', (e) => { state.speed = +e.target.value; if (mode === 'blink') apply(); else if (timer) { play(); play(); } }); }
    q('[data-play]')?.addEventListener('click', play);
  }
  // ציר זמן: עובר על השנים בתצלום A
  function play() {
    const button = box.querySelector('[data-play]');
    if (timer) { clearInterval(timer); timer = null; button.textContent = `▶ ${t('הפעלה')}`; return; }
    button.textContent = `❚❚ ${t('עצירה')}`;
    const next = () => { const list = fullYears(); goYear(list[(list.findIndex((s) => s.id === state.a) + 1) % list.length].id); };
    timer = setInterval(next, state.speed); next();
  }
  async function goYear(id) {
    if (state.mode !== 'time') { state.b = id; return apply(); }
    state.a = id;
    box.querySelector('[data-src="a"]').value = id; box.querySelector('.cx-tag--a').textContent = t(src(id).title);
    box.querySelectorAll('[data-year]').forEach((b) => b.classList.toggle('is-a', b.dataset.year === id));
    await show(maps[0], id).catch(console.warn);
  }

  function bindControls(q) {
    q('[data-exit]').addEventListener('click', close);
    q('[data-swap]').addEventListener('click', () => { [state.a, state.b] = [state.b, state.a]; apply(); });
    box.querySelectorAll('[data-src]').forEach((s) => s.addEventListener('change', () => { state[s.dataset.src] = s.value; apply(); }));
    box.querySelectorAll('[data-step]').forEach((b) => b.addEventListener('click', (e) => {
      e.preventDefault();
      const [side, dir] = b.dataset.step.split(':'), list = fullYears(), at = list.findIndex((s) => s.id === state[side]);
      state[side] = list[((at < 0 ? 0 : at) + +dir + list.length) % list.length].id; apply();
    }));
    box.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => { state.mode = b.dataset.mode; apply(); }));
    box.querySelectorAll('[data-year]').forEach((b) => b.addEventListener('click', () => goYear(b.dataset.year)));
    q('[data-names]').addEventListener('change', (e) => maps.forEach((m) => ['cx-border', 'cx-places'].forEach((id) => m.getLayer(id) && m.setLayoutProperty(id, 'visibility', e.target.checked ? 'visible' : 'none'))));
    q('[data-mark]').addEventListener('click', () => { marking = !marking; q('[data-mark]').setAttribute('aria-pressed', marking); box.classList.toggle('is-marking', marking); renderMarks(); });
    q('[data-shot]').addEventListener('click', shot);
    q('[data-link]').addEventListener('click', link);
    maps[0].on('moveend', coverage);

    const bar = q('.cx-bar'), stage = q('.cx-stage');
    const drag = (e) => { const r = stage.getBoundingClientRect(); const f = state.mode === 'swipeh' ? (e.clientY - r.top) / r.height : (e.clientX - r.left) / r.width; state.frac = Math.min(0.98, Math.max(0.02, f)); place(); };
    bar.addEventListener('pointerdown', (e) => { bar.setPointerCapture(e.pointerId); bar.addEventListener('pointermove', drag); });
    bar.addEventListener('pointerup', () => bar.removeEventListener('pointermove', drag));
    stage.addEventListener('pointermove', (e) => { if (state.mode !== 'lens') return; const r = stage.getBoundingClientRect(); place(e.clientX - r.left, e.clientY - r.top); });
    document.addEventListener('keydown', onKey);
  }
  function onKey(e) {
    if (!box || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
    if (e.key === 'Escape') close();
    else if (e.key === ' ') { e.preventDefault(); [state.a, state.b] = [state.b, state.a]; apply(); }
    else if (e.key === '[' || e.key === ']') { const list = fullYears(), at = list.findIndex((s) => s.id === state.b); goYear(list[(at + (e.key === ']' ? 1 : -1) + list.length) % list.length].id); }
  }

  // --- אזורים, סימונים, תמונה וקישור ------------------------------------------------------
  async function fillPlaces(select) {
    const places = await ctx.getPlaces().catch(() => []);
    const list = places.filter((f) => f.properties[NAME] && f.geometry).sort((a, b) => String(a.properties[NAME]).localeCompare(String(b.properties[NAME]), 'he'));
    if (!list.length) { select.hidden = true; return; }
    select.insertAdjacentHTML('beforeend', list.map((f, i) => `<option value="${i}">${esc(f.properties[NAME])}</option>`).join(''));
    select.addEventListener('change', () => {
      const g = list[+select.value]?.geometry; if (!g) return;
      let c = g.coordinates; while (typeof c[0] !== 'number') c = c[0];
      maps[0].jumpTo({ center: c, zoom: 17 }); select.value = '';
    });
  }
  const pins = () => ({ type: 'FeatureCollection', features: marks.map((m, i) => ({ type: 'Feature', properties: { n: i + 1, 'הערה': m.note, 'תצלום קודם': m.a, 'תצלום חדש': m.b }, geometry: { type: 'Point', coordinates: m.at } })) });
  const refreshPins = () => maps.forEach((m) => m.getSource('cx-pins')?.setData(pins()));
  function addMark(ll) { marks.push({ at: [+ll.lng.toFixed(6), +ll.lat.toFixed(6)], note: '', a: src(state.a).short, b: src(state.b).short }); refreshPins(); renderMarks(); }
  function renderMarks() {
    const el = box.querySelector('.cx-marks');
    el.hidden = !marking && !marks.length;
    el.innerHTML = `<b>${t('סימוני שינוי')}</b>${marks.length ? '' : `<p>${t('לחצו על המפה במקום שבו רואים שינוי.')}</p>`}
      <ol>${marks.map((m, i) => `<li><input type="text" data-note="${i}" value="${esc(m.note)}" placeholder="${t('מה השתנה?')}"><small dir="ltr">${esc(m.a)} → ${esc(m.b)}</small><button type="button" data-del="${i}" aria-label="${t('מחיקה')}">×</button></li>`).join('')}</ol>
      ${marks.length ? `<div><button type="button" class="cx-btn" data-geo>${t('הורדת GeoJSON')}</button><button type="button" class="cx-btn" data-layer>${t('הוספה כשכבה למפה')}</button></div>` : ''}`;
    el.querySelectorAll('[data-note]').forEach((i) => i.addEventListener('input', () => { marks[+i.dataset.note].note = i.value; refreshPins(); }));
    el.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', () => { marks.splice(+b.dataset.del, 1); refreshPins(); renderMarks(); }));
    el.querySelector('[data-geo]')?.addEventListener('click', () => save('changes.geojson', new Blob([JSON.stringify(pins())], { type: 'application/geo+json' })));
    el.querySelector('[data-layer]')?.addEventListener('click', async () => {
      const url = URL.createObjectURL(new Blob([JSON.stringify(pins())], { type: 'application/geo+json' }));
      close();
      await ctx.addUserLayer('added', { id: `cx-${Date.now()}`, title: t('סימוני שינוי'), ext: { type: 'geojson', url } }, true);
    });
  }
  const save = (name, blob) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); };
  // תמונה של מה שרואים, עם שמות התצלומים
  function shot() {
    const [ca, cb] = maps.map((m) => m.getCanvas()), side = state.mode === 'side';
    const out = document.createElement('canvas'), g = out.getContext('2d');
    out.width = side ? ca.width + cb.width : ca.width; out.height = ca.height;
    const k = ca.width / ca.clientWidth;
    g.drawImage(ca, 0, 0);
    if (side) g.drawImage(cb, ca.width, 0);
    else if (state.mode !== 'time') {
      g.save(); g.beginPath();
      if (state.mode === 'swipe') g.rect(out.width * state.frac, 0, out.width, out.height);
      else if (state.mode === 'swipeh') g.rect(0, out.height * state.frac, out.width, out.height);
      else if (state.mode === 'lens') g.arc(state.lens[0] * k, state.lens[1] * k, state.radius * k, 0, 2 * Math.PI);
      else g.rect(0, 0, out.width, out.height);
      g.clip();
      if (state.mode === 'fade') g.globalAlpha = state.alpha;
      if (state.mode === 'diff') g.globalCompositeOperation = 'difference';
      g.drawImage(cb, 0, 0); g.restore();
    }
    g.font = `bold ${14 * k}px sans-serif`; g.textBaseline = 'middle';
    const tag = (text, x) => { const w = g.measureText(text).width + 16 * k; g.fillStyle = 'rgba(255,255,255,.92)'; g.fillRect(x < 0 ? out.width + x - w : x, 10 * k, w, 26 * k); g.fillStyle = '#123'; g.textAlign = 'left'; g.fillText(text, (x < 0 ? out.width + x - w : x) + 8 * k, 23 * k); };
    tag(t(src(state.a).title), 10 * k); if (state.mode !== 'time') tag(t(src(state.b).title), -10 * k);
    out.toBlob((blob) => blob && save(`compare-${src(state.a).year}-${src(state.b).year}.png`, blob));
  }
  async function link() {
    const c = maps[0].getCenter(), u = new URL(location.href);
    u.searchParams.set('cmp', [state.a, state.b, state.mode, c.lng.toFixed(5), c.lat.toFixed(5), maps[0].getZoom().toFixed(2)].join(','));
    const button = box.querySelector('[data-link]');
    try { await navigator.clipboard.writeText(u.href); button.textContent = t('הקישור הועתק'); } catch { prompt(t('העתקת קישור'), u.href); }
    setTimeout(() => { button.textContent = t('העתקת קישור'); }, 2000);
  }

  // כניסה לכלי: מתפריט "כלים", מכפתור בקטגוריית צילומי האוויר, ומקישור
  ctx.openCompare = open;
  const cat = document.querySelector('.cat[data-cat="imagery"] .cat__layers');
  if (cat) {
    const bar = document.createElement('div'); bar.className = 'preset';
    bar.innerHTML = '<button type="button" class="cx-open">השוואה בין שנים</button>';
    bar.firstChild.addEventListener('click', () => { document.querySelector('.map-shell')?.classList.remove('sidebar-open'); open(); });
    cat.before(bar);
  }
  const param = new URLSearchParams(location.search).get('cmp');
  if (param) { const [a, b, mode, lng, lat, zoom] = param.split(','); open({ a, b, mode, center: +lng && +lat ? [+lng, +lat] : undefined, zoom: +zoom || undefined }); }
}
