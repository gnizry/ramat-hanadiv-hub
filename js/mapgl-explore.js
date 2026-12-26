// כלים מהירים: "מה יש כאן?" (סיכום סביב נקודה), "הקרוב ביותר" ומפת צפיפות.
import { t } from './i18n.js';
import { elev } from './mapgl-profile.js';
import { around } from './around.js';
import { initTimeline } from './survey-timeline.js';
import { nowData, dateText } from './now.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const DIRS = ['צפון', 'צפון-מזרח', 'מזרח', 'דרום-מזרח', 'דרום', 'דרום-מערב', 'מערב', 'צפון-מערב'];
let turfPromise;
const loadTurf = () => (window.turf ? Promise.resolve(window.turf) : (turfPromise ||= new Promise((ok, fail) => {
  const s = document.createElement('script'); s.src = 'vendor/turf.min.js';
  s.onload = () => ok(window.turf); s.onerror = () => { turfPromise = null; fail(new Error('turf')); };
  document.head.appendChild(s);
})));

export function initExplore(ctx) {
  const { map } = ctx;
  const area = document.querySelector('.map-area'), menu = document.querySelector('#tools-menu');
  menu.insertAdjacentHTML('afterbegin', '<button data-ex="now">מה קורה עכשיו בטבע</button><button data-ex="years">הניטור לאורך השנים</button><button data-ex="here">מה יש כאן?</button><button data-ex="near">הקרוב ביותר</button><button data-ex="heat">מפת צפיפות</button>');
  const panel = document.createElement('div'); panel.className = 'acct-panel tools-panel an-panel'; panel.hidden = true; area.appendChild(panel);
  const q = (s) => panel.querySelector(s);
  let mode = null, point = null, run = 0;

  const usable = () => ctx.allLayers.filter((l) => !['contours', 'places'].includes(l.style) && l.category.id !== 'imagery');
  const mounted = () => usable().filter((l) => ctx.mounted.has(ctx.layerKey(l)) && ctx.cache.get(ctx.layerKey(l))?.kind === 'feature');
  const feature = (geometry) => ({ type: 'Feature', properties: {}, geometry });
  const nameOf = (L, cfg, ft) => { const f = cfg.lineLabels || ctx.nameField(L.meta)?.name; return String((f && ft.properties?.[f]) ?? '').trim(); };

  function draw(features) {
    const data = { type: 'FeatureCollection', features };
    if (!map.getSource('an-near')) {
      map.addSource('an-near', { type: 'geojson', data });
      map.addLayer({ id: 'an-near-l', type: 'line', source: 'an-near', paint: { 'line-color': '#7c3aed', 'line-width': 2, 'line-dasharray': [2, 1.5] } });
      map.addLayer({ id: 'an-near-p', type: 'circle', source: 'an-near', filter: ['==', ['geometry-type'], 'Point'], paint: { 'circle-radius': 6, 'circle-color': '#7c3aed', 'circle-stroke-color': '#fff', 'circle-stroke-width': 2 } });
    } else map.getSource('an-near').setData(data);
    ['an-near-l', 'an-near-p'].forEach((l) => map.moveLayer(l));
  }
  function clear() {
    run++; point = null;
    ['an-near-l', 'an-near-p', 'an-heat'].forEach((l) => map.getLayer(l) && map.removeLayer(l));
    ['an-near', 'an-heat'].forEach((s) => map.getSource(s) && map.removeSource(s));
  }
  function close() { timeline.stop(); clear(); mode = null; panel.hidden = true; window.__drawing = false; map.getCanvas().style.cursor = ''; }

  const layerOptions = (list) => {
    const on = list.filter((l) => ctx.mounted.has(ctx.layerKey(l)));
    const opt = (l) => `<option value="${esc(ctx.layerKey(l))}">${esc(l.title)}</option>`;
    return `<option value="">${t('בחרו שכבה…')}</option>${on.length ? `<optgroup label="${t('שכבות דולקות')}">${on.map(opt).join('')}</optgroup>` : ''}<optgroup label="${t('כל השכבות')}">${list.map(opt).join('')}</optgroup>`;
  };

  function open(kind) {
    menu.hidden = true;
    document.querySelector('.tools-panel:not([hidden]) .tbl-x')?.click();
    timeline.stop(); clear(); // כלי קודם: מפסיקים הנפשה ומוחקים את הסימונים שלו
    mode = kind;
    const title = { years: 'הניטור לאורך השנים', now: 'מה קורה עכשיו בטבע', here: 'מה יש כאן?', near: 'הקרוב ביותר', heat: 'מפת צפיפות' }[kind];
    const body = {
      now: `<div class="acct-msg">מינים שנצפו פורחים בתחנות הניטור בתקופה הזו של השנה. לחיצה על מין מציגה את התחנות שלו.</div>`,
      years: '',
      here: `<div class="acct-msg">לחצו על נקודה במפה. יוצג מה נסקר סביבה לאורך השנים, ומה יש שם בשכבות הדולקות.</div>
        <label class="an-l">רדיוס<select data-radius><option value="50">50 מטר</option><option value="100" selected>100 מטר</option><option value="250">250 מטר</option><option value="500">500 מטר</option><option value="1000">קילומטר</option></select></label>`,
      near: `<label class="an-l">מה לחפש?<select data-layer>${layerOptions(usable())}</select></label><div class="acct-msg">לחצו על נקודת המוצא במפה.</div>`,
      heat: `<label class="an-l">שכבת נקודות<select data-layer>${layerOptions(usable())}</select></label>
        <label class="an-l">רוחב האזור<input data-r type="range" min="8" max="60" value="24"></label><div class="acct-msg">אזורים חמים = ריכוז גבוה של נקודות.</div>`,
    }[kind];
    panel.innerHTML = `<div class="acct-head"><b>${title}</b><button type="button" class="tbl-x" aria-label="סגירה">×</button></div>${body}<div data-out></div>`;
    panel.hidden = false;
    const picks = kind === 'here' || kind === 'near'; // כלים שמחכים ללחיצה על המפה
    window.__drawing = picks; map.getCanvas().style.cursor = picks ? 'crosshair' : '';
    if (kind === 'now') nature();
    if (kind === 'years') timeline(q('[data-out]'));
    q('.tbl-x').addEventListener('click', close);
    q('[data-radius]')?.addEventListener('change', () => point && here());
    if (kind === 'near') q('[data-layer]').addEventListener('change', () => point && nearest());
    if (kind === 'heat') {
      q('[data-layer]').addEventListener('change', heat);
      q('[data-r]').addEventListener('input', (e) => map.getLayer('an-heat') && map.setPaintProperty('an-heat', 'heatmap-radius', +e.target.value));
    }
  }
  const timeline = initTimeline(ctx);
  ['now', 'years', 'here', 'near', 'heat'].forEach((k) => menu.querySelector(`[data-ex="${k}"]`).addEventListener('click', () => open(k)));
  // קישור מדף הבית: map.html#tool=now
  ctx.openNature = () => open('now');

  async function nature() {
    const id = ++run, out = q('[data-out]');
    out.innerHTML = `<div class="acct-msg">${t('טוען נתוני ניטור…')}</div>`;
    let D;
    try { D = await nowData(); } catch (e) { console.warn(e); if (id === run) out.innerHTML = `<div class="acct-msg">${t('טעינת הנתונים נכשלה')}</div>`; return; }
    if (id !== run) return;
    const top = D.flowers.slice(0, 25);
    const show = (list) => {
      const points = [...new Map(list.flatMap((f) => [...f.points])).values()];
      draw(points.map((c) => feature({ type: 'Point', coordinates: c })));
      if (!points.length) return;
      const b = points.reduce((x, p) => x.extend(p), new maplibregl.LngLatBounds(points[0], points[0]));
      const side = innerWidth > 900 ? { left: panel.offsetWidth + 40, right: 420 } : { left: 30, right: 30 }; // לא מאחורי החלוניות
      map.fitBounds(b, { padding: { top: 90, bottom: 90, ...side }, maxZoom: 15.5 });
    };
    out.innerHTML = `<div class="rs-mini"><span>${t('הסקר האחרון')}: <b>${dateText(D.lastSurvey.date)}</b></span></div>
      ${top.length ? `<button type="button" class="now-sp is-on" data-n="-1">${t('כל המינים')}</button>${top.map((f, i) => `<button type="button" class="now-sp" data-n="${i}"><b data-i18n-skip>${esc(f.name)}</b><small>${t('נצפה פורח בשנים')}: <bdi>${f.years.size}/${D.years}</bdi></small></button>`).join('')}` : `<div class="acct-msg">${t('אין רשומות פריחה לתקופה הזו.')}</div>`}`;
    out.onclick = (e) => {
      const btn = e.target.closest('.now-sp');
      if (!btn) return;
      out.querySelectorAll('.now-sp').forEach((x) => x.classList.toggle('is-on', x === btn));
      show(btn.dataset.n === '-1' ? top : [top[btn.dataset.n]]);
    };
    show(top);
  }

  map.on('click', (e) => {
    if (panel.hidden || !mode || mode === 'heat') return;
    point = [e.lngLat.lng, e.lngLat.lat];
    draw([feature({ type: 'Point', coordinates: point })]);
    (mode === 'here' ? here : nearest)();
  });

  // פתיחה מחלון "מידע בנקודה" (קליק ימני או לחיצה ארוכה)
  ctx.whatsHere = (lngLat) => {
    open('here');
    q('[data-radius]').value = '250';
    point = [lngLat.lng, lngLat.lat];
    draw([feature({ type: 'Point', coordinates: point })]);
    here();
  };

  async function here() {
    const id = ++run, out = q('[data-out]'), radius = +q('[data-radius]').value, at = point;
    out.innerHTML = `<div class="acct-msg">${t('מחשב…')}</div>`;
    const turf = await loadTurf();
    const circle = turf.buffer(feature({ type: 'Point', coordinates: at }), radius, { units: 'meters' });
    const height = await elev(...at).catch(() => null);
    if (id !== run) return;
    draw([circle, feature({ type: 'Point', coordinates: at })]);
    const rows = mounted().filter((cfg) => cfg.itemId !== 'abbaafda33bc457998158d8bf818107f').map((cfg) => { // בלי גבול הפארק
      const L = ctx.cache.get(ctx.layerKey(cfg));
      const hits = L.geojson.features.filter((ft) => ft.geometry && turf.booleanIntersects(ft, circle));
      return { cfg, hits, names: [...new Set(hits.map((ft) => nameOf(L, cfg, ft)).filter(Boolean))] };
    }).filter((r) => r.hits.length).sort((a, b) => b.hits.length - a.hits.length);
    out.innerHTML = `${height == null ? '' : `<div class="rs-mini"><span>${t('גובה')}: <b>${Math.round(height)}</b> ${t('מ׳')}</span></div>`}<div data-around><div class="acct-msg">${t('טוען נתוני ניטור…')}</div></div><h4 class="ar-head">${t('בשכבות הדולקות')}</h4>${rows.length ? rows.map((r) => `<div class="an-hit"><b>${esc(r.cfg.title)}</b> <span>${r.hits.length}</span>${r.names.length ? `<small data-i18n-skip>${esc(r.names.slice(0, 8).join(' · '))}${r.names.length > 8 ? ' …' : ''}</small>` : ''}</div>`).join('') : `<div class="acct-msg">${t('אין ישויות בסביבה הזו בשכבות הדולקות.')}</div>`}`;
    await around(at, radius, (html) => { if (id === run) q('[data-around]').innerHTML = html; });
  }

  async function nearest() {
    const id = ++run, out = q('[data-out]'), key = q('[data-layer]').value, at = point;
    if (!key) { out.innerHTML = `<div class="acct-msg">${t('בחרו שכבה לחיפוש.')}</div>`; return; }
    out.innerHTML = `<div class="acct-msg">${t('מחשב…')}</div>`;
    const cfg = ctx.allLayers.find((l) => ctx.layerKey(l) === key);
    const [turf, L] = await Promise.all([loadTurf(), ctx.load(cfg)]);
    if (id !== run) return;
    if (L.kind !== 'feature') { out.innerHTML = `<div class="acct-msg">${t('לשכבה הזו אין נתונים לשאילתה (שכבת תמונה)')}</div>`; return; }
    const from = turf.point(at);
    // מרחק לישות: לנקודה ישירות, לקו/שטח – לנקודה הקרובה ביותר על הקו/המתאר (0 אם נמצאים בתוך השטח)
    const closest = (ft) => {
      const g = ft.geometry;
      if (g.type === 'Point') return g.coordinates;
      if (/Polygon/.test(g.type) && turf.booleanPointInPolygon(from, ft)) return at;
      let best = null, d = Infinity;
      turf.flattenEach(/Polygon/.test(g.type) ? turf.polygonToLine(ft) : ft, (part) => {
        turf.flattenEach(part, (line) => { const p = turf.nearestPointOnLine(line, from, { units: 'meters' }); const dd = turf.distance(from, p, { units: 'meters' }); if (dd < d) { d = dd; best = p.geometry.coordinates; } });
      });
      return best;
    };
    const found = L.geojson.features.filter((ft) => ft.geometry).map((ft) => { const p = closest(ft); return p && { ft, p, d: turf.distance(from, p, { units: 'meters' }) }; })
      .filter(Boolean).sort((a, b) => a.d - b.d).slice(0, 5);
    draw([feature({ type: 'Point', coordinates: at }), ...found.flatMap((f) => [feature({ type: 'LineString', coordinates: [at, f.p] }), feature({ type: 'Point', coordinates: f.p })])]);
    out.innerHTML = found.length ? found.map((f, i) => `<button type="button" class="an-near" data-i="${i}"><b data-i18n-skip>${esc(nameOf(L, cfg, f.ft) || `${cfg.title} ${i + 1}`)}</b><span>${Math.round(f.d).toLocaleString()} ${t('מטר')}${f.d > 1 ? ` · ${t(DIRS[Math.round(((turf.bearing(from, turf.point(f.p)) + 360) % 360) / 45) % 8])}` : ''}</span></button>`).join('') : `<div class="acct-msg">${t('לא נמצאו ישויות.')}</div>`;
    out.querySelectorAll('[data-i]').forEach((b) => b.addEventListener('click', () => map.flyTo({ center: found[+b.dataset.i].p, zoom: Math.max(map.getZoom(), 16) })));
  }

  async function heat() {
    const id = ++run, out = q('[data-out]'), key = q('[data-layer]').value;
    ['an-heat'].forEach((l) => map.getLayer(l) && map.removeLayer(l));
    if (map.getSource('an-heat')) map.removeSource('an-heat');
    out.innerHTML = ''; if (!key) return;
    out.innerHTML = `<div class="acct-msg">${t('טוען…')}</div>`;
    const L = await ctx.load(ctx.allLayers.find((l) => ctx.layerKey(l) === key));
    if (id !== run) return;
    if (L.kind !== 'feature' || L.meta.geometryType !== 'esriGeometryPoint') { out.innerHTML = `<div class="acct-msg">${t('מפת צפיפות אפשרית רק לשכבת נקודות.')}</div>`; return; }
    map.addSource('an-heat', { type: 'geojson', data: L.geojson });
    map.addLayer({ id: 'an-heat', type: 'heatmap', source: 'an-heat', paint: {
      'heatmap-radius': +q('[data-r]').value, 'heatmap-opacity': 0.8,
      'heatmap-color': ['interpolate', ['linear'], ['heatmap-density'], 0, 'rgba(0,0,0,0)', 0.2, '#4cc3c9', 0.45, '#9be15d', 0.65, '#ffd23f', 0.85, '#f46a2f', 1, '#b3123b'],
    } });
    const b = new maplibregl.LngLatBounds();
    L.geojson.features.forEach((f) => f.geometry && b.extend(f.geometry.coordinates));
    if (!b.isEmpty()) map.fitBounds(b, { padding: { left: 420, right: 100, top: 60, bottom: 60 }, maxZoom: 17, duration: 700 });
    out.innerHTML = `<div class="rs-mini"><span><b>${L.geojson.features.length.toLocaleString()}</b> ${t('נקודות')}</span></div>`;
  }
}
