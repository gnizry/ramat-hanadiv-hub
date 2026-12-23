// כלים נוספים באטלס: שיתוף (קישור + QR), קפיצה לקואורדינטות, מקרא, ייצוא שכבות, ציור והערות, השוואת תצלומי אוויר (וילון), ומידע בנקודה (קליק ימני / לחיצה ארוכה)
import { pinSymbol } from './icons.js';
import qrcode from '../vendor/qrcode.mjs';
import { CRS, toGrid, fromGrid } from './geo-grid.js';
import { elev, terrainAt } from './mapgl-profile.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $ = (s, r = document) => r.querySelector(s);
const download = (name, text, type) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); };
const copy = async (text) => { try { await navigator.clipboard.writeText(text); return true; } catch { return false; } };

export function initTools(ctx) {
  const { map } = ctx;
  const area = $('.map-area'), bar = $('.toolbar');

  // --- תפריט "כלים" -------------------------------------------------------------------
  const wrap = document.createElement('div'); wrap.className = 'tool';
  wrap.innerHTML = `<button type="button" class="tool__btn" id="tools-btn" aria-haspopup="true" title="כלים נוספים"><calcite-icon icon="wrench" scale="s"></calcite-icon><span>כלים</span></button>
    <div class="menu" id="tools-menu" hidden>
      <button data-t="share">שיתוף וקישור (QR)</button><button data-t="goto">קפיצה לקואורדינטות</button><button data-t="draw">ציור והערות</button>
      <button data-t="swipe">השוואת תצלומי אוויר</button><button data-t="export">ייצוא השכבות הגלויות</button>
    </div>`;
  bar.appendChild(wrap);
  const btn = $('#tools-btn', wrap), menu = $('#tools-menu', wrap);
  btn.addEventListener('click', (e) => { e.stopPropagation(); const o = menu.hidden; document.querySelectorAll('.menu').forEach((m) => { m.hidden = true; }); menu.hidden = !o; if (o) document.querySelector('.map-shell')?.classList.remove('sidebar-open'); });
  menu.addEventListener('click', (e) => e.stopPropagation());

  // לוח צף אחד לכל הכלים (נפתח במקום הקודם)
  const panel = document.createElement('div'); panel.className = 'acct-panel tools-panel'; panel.hidden = true; area.appendChild(panel);
  const open = (title, html) => { panel.innerHTML = `<div class="acct-head"><b>${title}</b><button type="button" class="tbl-x" aria-label="סגירה">×</button></div>${html}`; panel.hidden = false; $('.tbl-x', panel).addEventListener('click', closePanel); };
  let onClose = null;
  function closePanel() { panel.hidden = true; onClose?.(); onClose = null; }
  menu.addEventListener('click', (e) => { const t = e.target.dataset?.t; if (!t) return; menu.hidden = true; onClose?.(); onClose = null; ({ share, goto: gotoCoords, draw: drawTool, swipe: swipeTool, export: exportLayers })[t](); });

  // --- שיתוף ----------------------------------------------------------------------------
  function share() {
    ctx.saveHash?.();
    const url = location.href;
    const qr = qrcode(0, 'M'); qr.addData(url); qr.make();
    open('שיתוף המפה', `<p class="acct-msg">הקישור שומר את המיקום, התצוגה, מפת הרקע והשכבות הדולקות.</p>
      <input type="text" readonly value="${esc(url)}" data-url style="font:inherit;padding:7px 10px;border:1px solid #cfdde2;border-radius:10px;direction:ltr">
      <div class="acct-row"><button type="button" class="acct-more" data-copy>העתקת קישור</button>${navigator.share ? '<button type="button" class="acct-more" data-share>שיתוף…</button>' : ''}</div>
      <div class="qr-box">${qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true })}</div>`);
    $('[data-copy]', panel).addEventListener('click', async (e) => { e.target.textContent = (await copy(url)) ? 'הועתק ✓' : 'לא ניתן להעתיק'; });
    $('[data-share]', panel)?.addEventListener('click', () => navigator.share({ title: document.title, url }).catch(() => {}));
    $('[data-url]', panel).addEventListener('focus', (e) => e.target.select());
  }

  // --- קפיצה לקואורדינטות ---------------------------------------------------------------
  let pin;
  function parseCoords(sys, a, b) {
    const x = parseFloat(String(a).replace(',', '.')), y = parseFloat(String(b).replace(',', '.'));
    if (!isFinite(x) || !isFinite(y)) return null;
    if (sys === 'geo') return Math.abs(x) <= 90 && Math.abs(y) <= 180 ? [y, x] : [x, y]; // (קו רוחב, קו אורך)
    return fromGrid(sys, x, y);
  }
  function gotoCoords() {
    open('קפיצה לקואורדינטות', `<div class="acct-row"><select data-sys><option value="geo">גיאוגרפי: קו רוחב, קו אורך</option><option value="itm">ITM: מזרח, צפון</option><option value="utm">UTM 36N: מזרח, צפון</option></select>
      <input data-a placeholder="קו רוחב / מזרח (E)" inputmode="decimal" style="direction:ltr"><input data-b placeholder="קו אורך / צפון (N)" inputmode="decimal" style="direction:ltr">
      <button type="button" class="acct-more" data-go>עבור</button></div><div class="acct-msg" data-msg></div>`);
    const sys = $('[data-sys]', panel), A = $('[data-a]', panel), B = $('[data-b]', panel);
    A.addEventListener('paste', (e) => { // הדבקה של "32.55, 34.94" או "222300 631500" בשדה הראשון
      const t = (e.clipboardData?.getData('text') || '').trim().split(/[\s,;]+/);
      if (t.length === 2) { e.preventDefault(); A.value = t[0]; B.value = t[1]; }
    });
    $('[data-go]', panel).addEventListener('click', () => {
      const c = parseCoords(sys.value, A.value, B.value);
      if (!c || !isFinite(c[0]) || !isFinite(c[1])) { $('[data-msg]', panel).textContent = 'קואורדינטות לא תקינות'; return; }
      pin?.remove(); pin = new maplibregl.Marker({ color: '#e8590c' }).setLngLat(c).addTo(map);
      map.flyTo({ center: c, zoom: Math.max(map.getZoom(), 16) });
      $('[data-msg]', panel).textContent = `${c[1].toFixed(5)}, ${c[0].toFixed(5)}`;
    });
  }

  // --- מקרא: כפתור קבוע על המפה, עם חלונית שמתעדכנת כשמדליקים ומכבים שכבות -------------
  const lgBtn = document.createElement('button');
  lgBtn.type = 'button'; lgBtn.className = 'lg-btn'; lgBtn.setAttribute('aria-expanded', 'false');
  lgBtn.innerHTML = '<calcite-icon icon="legend" scale="s"></calcite-icon>מקרא';
  const lgPanel = document.createElement('div'); lgPanel.className = 'lg-panel'; lgPanel.hidden = true;
  area.append(lgBtn, lgPanel);
  let lgShown = '';
  // סמל במקרא לפי סוג הגאומטריה: קו, שטח (מילוי ומסגרת) או נקודה (כולל האייקון של השכבה)
  function swatch(L, cfg, color) {
    const c = esc(color), type = cfg.itemId === 'abbaafda33bc457998158d8bf818107f' ? 'esriGeometryPolyline' : L.meta?.geometryType; // גבול הפארק מצויר כקו
    if (type === 'esriGeometryPolyline') return `<svg class="lg-sw" viewBox="0 0 26 18"><path d="M2 13 C8 3, 16 17, 24 5" fill="none" stroke="${c}" stroke-width="3" stroke-linecap="round"/></svg>`;
    if (type === 'esriGeometryPolygon') return `<svg class="lg-sw" viewBox="0 0 26 18"><path d="M3 5 L12 2 L23 6 L21 15 L6 16 Z" fill="${c}" fill-opacity=".45" stroke="${c}" stroke-width="1.8" stroke-linejoin="round"/></svg>`;
    const icon = L.opts?.icon || cfg.icon;
    if (icon && (L.opts?.icon || !L.dense)) return `<img class="lg-sw lg-sw--pin" alt="" src="${pinSymbol(color, icon, 30).url}">`;
    return `<svg class="lg-sw" viewBox="0 0 26 18"><circle cx="13" cy="9" r="6" fill="${c}" stroke="#fff" stroke-width="2"/><circle cx="13" cy="9" r="7.2" fill="none" stroke="#000" stroke-opacity=".2"/></svg>`;
  }
  function legend() {
    if (lgPanel.hidden) return;
    const items = [...ctx.mounted].map((k) => ({ L: ctx.cache.get(k), cfg: ctx.allLayers.find((l) => ctx.layerKey(l) === k) })).filter((x) => x.L?.kind === 'feature' && x.L.legend?.length && x.cfg && x.cfg.style !== 'places' && x.cfg.style !== 'contours');
    const html = items.length ? `<div class="legend-list">${items.map(({ L, cfg }) => (L.legend.length === 1
      ? `<div class="lg-row lg-single">${swatch(L, cfg, L.legend[0].color)}<b>${esc(cfg.title)}</b></div>`
      : `<div class="lg-layer"><b>${esc(cfg.title)}</b>${L.legend.map((r) => `<div class="lg-row">${swatch(L, cfg, r.color)}<span>${esc(r.label || '')}</span></div>`).join('')}</div>`)).join('')}</div>` : '<p class="acct-msg">אין שכבות דולקות. הפעילו שכבות ברשימת השכבות.</p>';
    if (html !== lgShown) { lgShown = html; lgPanel.innerHTML = html; }
  }
  lgBtn.addEventListener('click', () => {
    lgPanel.hidden = !lgPanel.hidden;
    lgBtn.setAttribute('aria-expanded', String(!lgPanel.hidden));
    legend();
  });
  map.on('idle', legend);

  // --- ייצוא השכבות הגלויות -------------------------------------------------------------
  function exportLayers() {
    const feats = [];
    ctx.mounted.forEach((k) => { const L = ctx.cache.get(k); const cfg = ctx.allLayers.find((l) => ctx.layerKey(l) === k); if (L?.kind !== 'feature' || !cfg) return; L.geojson.features.forEach((f) => feats.push({ ...f, properties: { _layer: cfg.title, ...f.properties } })); });
    open('ייצוא השכבות הגלויות', feats.length ? `<p class="acct-msg">${feats.length} ישויות מכל השכבות הדולקות (כל הישויות, לא רק מה שנראה במסך).</p><div class="acct-row"><button type="button" class="acct-more" data-gj>הורדה כ-GeoJSON</button><button type="button" class="acct-more" data-kml>הורדה כ-KML</button></div>` : '<p class="acct-msg">אין שכבות דולקות לייצוא.</p>');
    $('[data-gj]', panel)?.addEventListener('click', () => download('atlas-layers.geojson', JSON.stringify({ type: 'FeatureCollection', features: feats }), 'application/geo+json'));
    $('[data-kml]', panel)?.addEventListener('click', () => download('atlas-layers.kml', toKml(feats), 'application/vnd.google-earth.kml+xml'));
  }
  function toKml(feats) {
    const ring = (r) => r.map((c) => `${c[0]},${c[1]},0`).join(' ');
    const geom = (g) => !g ? '' : ({ Point: () => `<Point><coordinates>${g.coordinates[0]},${g.coordinates[1]},0</coordinates></Point>`, LineString: () => `<LineString><coordinates>${ring(g.coordinates)}</coordinates></LineString>`, Polygon: () => `<Polygon><outerBoundaryIs><LinearRing><coordinates>${ring(g.coordinates[0])}</coordinates></LinearRing></outerBoundaryIs>${g.coordinates.slice(1).map((h) => `<innerBoundaryIs><LinearRing><coordinates>${ring(h)}</coordinates></LinearRing></innerBoundaryIs>`).join('')}</Polygon>`, MultiPoint: () => `<MultiGeometry>${g.coordinates.map((c) => geom({ type: 'Point', coordinates: c })).join('')}</MultiGeometry>`, MultiLineString: () => `<MultiGeometry>${g.coordinates.map((c) => geom({ type: 'LineString', coordinates: c })).join('')}</MultiGeometry>`, MultiPolygon: () => `<MultiGeometry>${g.coordinates.map((c) => geom({ type: 'Polygon', coordinates: c })).join('')}</MultiGeometry>` }[g.type]?.() || '');
    const name = (p) => p.name || p.Name || p.NameHeb || p.LabelHeb || p._layer || '';
    return `<?xml version="1.0" encoding="UTF-8"?><kml xmlns="http://www.opengis.net/kml/2.2"><Document>${feats.map((f) => `<Placemark><name>${esc(name(f.properties || {}))}</name><description>${esc(Object.entries(f.properties || {}).filter(([, v]) => v != null && v !== '').map(([k, v]) => `${k}: ${v}`).join('\n'))}</description>${geom(f.geometry)}</Placemark>`).join('')}</Document></kml>`;
  }

  // --- מידע בנקודה: קליק ימני או לחיצה ארוכה --------------------------------------------
  let ctxPopup;
  async function pointInfo(lngLat) {
    const { lng, lat } = lngLat;
    const itm = toGrid('itm', lng, lat), utm = toGrid('utm', lng, lat);
    const rows = [['גיאוגרפי', `${lat.toFixed(6)}, ${lng.toFixed(6)}`], ['ITM', `${Math.round(itm[0])}, ${Math.round(itm[1])}`], ['UTM 36N', `${Math.round(utm[0])}, ${Math.round(utm[1])}`]];
    ctxPopup?.remove();
    ctxPopup = new maplibregl.Popup({ maxWidth: '300px' }).setLngLat(lngLat).setHTML(`<div class="rh-pop"><h3>מידע בנקודה</h3><dl class="rh-rows">${rows.map(([k, v]) => `<dt>${k}</dt><dd dir="ltr" data-copy="${esc(v)}" style="cursor:copy" title="לחיצה מעתיקה">${v}</dd>`).join('')}<dt>גובה</dt><dd data-elev>…</dd><dt>שיפוע</dt><dd data-slope>…</dd><dt>מפנה</dt><dd data-aspect>…</dd></dl><p class="acct-msg" style="margin:6px 0 0">מבוסס על מודל גובה גס (כ-30 מ')</p></div>`).addTo(map);
    ctxPopup.getElement().addEventListener('click', async (e) => { const v = e.target.closest('[data-copy]')?.dataset.copy; if (v && await copy(v)) e.target.closest('[data-copy]').style.color = '#2e9e47'; });
    try {
      const T = await terrainAt(lng, lat); const root = ctxPopup.getElement(); if (!root) return;
      root.querySelector('[data-elev]').textContent = `${Math.round(T.elev)} מ'`;
      root.querySelector('[data-slope]').textContent = `${T.slope.toFixed(1)}° (${T.percent.toFixed(0)}%)`;
      root.querySelector('[data-aspect]').textContent = T.aspect == null ? 'מישורי' : `${T.aspectName} (${Math.round(T.aspect)}°)`;
    } catch { /* ללא נתוני קרקע */ }
  }
  map.on('contextmenu', (e) => { if (window.__measuring || window.__drawing) return; e.preventDefault?.(); pointInfo(e.lngLat); });
  let lp; // לחיצה ארוכה במגע
  map.on('touchstart', (e) => { if (e.points?.length !== 1 || window.__measuring || window.__drawing) return; lp = setTimeout(() => pointInfo(e.lngLat), 650); });
  ['touchend', 'touchmove', 'touchcancel', 'dragstart', 'zoomstart'].forEach((ev) => map.on(ev, () => clearTimeout(lp)));

  // --- ציור והערות ----------------------------------------------------------------------
  const COLORS = ['#e8590c', '#d63a2f', '#1f6fd1', '#2e9e47', '#7b3fa0', '#1c2b33'];
  let drawn = []; try { drawn = JSON.parse(localStorage.getItem('rh.draw') || '[]'); } catch { /* ריק */ }
  let dMode = null, dPts = [], dColor = COLORS[0];
  const save = () => { try { localStorage.setItem('rh.draw', JSON.stringify(drawn)); } catch { /* מלא */ } };
  const fc = () => {
    const feats = drawn.map((f, i) => ({ ...f, id: i }));
    if (dPts.length) feats.push({ type: 'Feature', properties: { color: dColor, tmp: 1 }, geometry: dMode === 'polygon' && dPts.length > 2 ? { type: 'Polygon', coordinates: [[...dPts, dPts[0]]] } : dPts.length > 1 ? { type: 'LineString', coordinates: dPts } : { type: 'Point', coordinates: dPts[0] } });
    return { type: 'FeatureCollection', features: feats };
  };
  function ensureDraw() {
    if (map.getSource('draw')) return;
    map.addSource('draw', { type: 'geojson', data: fc() });
    map.addLayer({ id: 'draw-fill', type: 'fill', source: 'draw', filter: ['==', '$type', 'Polygon'], paint: { 'fill-color': ['get', 'color'], 'fill-opacity': 0.22 } });
    map.addLayer({ id: 'draw-line', type: 'line', source: 'draw', filter: ['!=', '$type', 'Point'], layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': ['get', 'color'], 'line-width': 3 } });
    map.addLayer({ id: 'draw-pt', type: 'circle', source: 'draw', filter: ['==', '$type', 'Point'], paint: { 'circle-radius': 7, 'circle-color': ['get', 'color'], 'circle-stroke-color': '#fff', 'circle-stroke-width': 2.5 } });
    map.addLayer({ id: 'draw-lbl', type: 'symbol', source: 'draw', filter: ['has', 'text'], layout: { 'text-field': ['get', 'text'], 'text-font': ['Noto Sans Bold'], 'text-size': 13, 'text-offset': [0, 1.2], 'text-anchor': 'top', 'text-max-width': 9 }, paint: { 'text-color': '#1c2b33', 'text-halo-color': 'rgba(255,255,255,.95)', 'text-halo-width': 1.8 } });
  }
  const refreshDraw = () => { ensureDraw(); map.getSource('draw').setData(fc()); };
  map.on('style.load', () => { if (drawn.length || dPts.length) refreshDraw(); });
  if (drawn.length) { const go = () => refreshDraw(); map.style?._loaded ? go() : map.once('style.load', go); }
  function finishShape() {
    if (!dPts.length) return;
    const geometry = dMode === 'point' ? { type: 'Point', coordinates: dPts[0] } : dMode === 'polygon' && dPts.length > 2 ? { type: 'Polygon', coordinates: [[...dPts, dPts[0]]] } : { type: 'LineString', coordinates: dPts };
    const mid = dMode === 'point' ? dPts[0] : dPts[Math.floor(dPts.length / 2)];
    const feat = { type: 'Feature', properties: { color: dColor, text: '' }, geometry };
    const pop = new maplibregl.Popup({ closeOnClick: false, maxWidth: '260px' }).setLngLat(mid).setHTML('<div class="rh-pop"><h3>הערה</h3><input type="text" class="dr-text" placeholder="טקסט (לא חובה)" style="font:inherit;padding:6px 10px;border:1px solid #cfdde2;border-radius:10px;width:100%;box-sizing:border-box"><button type="button" class="acct-more dr-ok" style="margin-top:8px">שמירה</button></div>').addTo(map);
    const done = () => { feat.properties.text = $('.dr-text', pop.getElement())?.value || ''; drawn.push(feat); dPts = []; save(); refreshDraw(); pop.remove(); drawn.length && updateDrawInfo(); };
    $('.dr-ok', pop.getElement()).addEventListener('click', done);
    $('.dr-text', pop.getElement()).addEventListener('keydown', (e) => { if (e.key === 'Enter') done(); });
    $('.dr-text', pop.getElement()).focus();
  }
  map.on('click', (e) => {
    if (!dMode) return;
    dPts.push([e.lngLat.lng, e.lngLat.lat]); refreshDraw();
    if (dMode === 'point') finishShape();
  });
  map.on('dblclick', (e) => { if (!dMode || dMode === 'point') return; e.preventDefault(); dPts.pop(); finishShape(); });
  let updateDrawInfo = () => {};
  function drawTool() {
    open('ציור והערות', `<div class="acct-row dr-modes"><button type="button" data-m="point">נקודה</button><button type="button" data-m="line">קו</button><button type="button" data-m="polygon">שטח</button></div>
      <div class="dr-colors">${COLORS.map((c) => `<button type="button" data-c="${c}" style="background:${c}" aria-label="צבע"></button>`).join('')}</div>
      <div class="acct-msg" data-info></div>
      <div class="acct-row"><button type="button" class="acct-more" data-undo>ביטול אחרון</button><button type="button" class="acct-more" data-clear>מחיקת הכול</button></div>
      <div class="acct-row"><button type="button" class="acct-more" data-exp>ייצוא GeoJSON</button><label class="acct-more" style="text-align:center;cursor:pointer">ייבוא קובץ<input type="file" accept=".geojson,.json" data-imp hidden></label></div>
      <p class="acct-msg">לקו או שטח: לחיצה מוסיפה נקודה ולחיצה כפולה מסיימת. הציורים נשמרים בדפדפן הזה.</p>`);
    window.__drawing = !!dMode;
    const info = $('[data-info]', panel);
    updateDrawInfo = () => { info.textContent = `${drawn.length} פריטים בציור${dMode ? ' · מצב: ' + { point: 'נקודה', line: 'קו', polygon: 'שטח' }[dMode] : ''}`; };
    const mark = () => { panel.querySelectorAll('[data-m]').forEach((b) => b.classList.toggle('is-on', b.dataset.m === dMode)); panel.querySelectorAll('[data-c]').forEach((b) => b.classList.toggle('is-on', b.dataset.c === dColor)); updateDrawInfo(); };
    panel.querySelectorAll('[data-m]').forEach((b) => b.addEventListener('click', () => { dMode = dMode === b.dataset.m ? null : b.dataset.m; dPts = []; window.__drawing = !!dMode; map.getCanvas().style.cursor = dMode ? 'crosshair' : ''; refreshDraw(); mark(); }));
    panel.querySelectorAll('[data-c]').forEach((b) => b.addEventListener('click', () => { dColor = b.dataset.c; mark(); }));
    $('[data-undo]', panel).addEventListener('click', () => { if (dPts.length) dPts.pop(); else drawn.pop(); save(); refreshDraw(); mark(); });
    $('[data-clear]', panel).addEventListener('click', () => { if (drawn.length && !confirm('למחוק את כל הציורים?')) return; drawn = []; dPts = []; save(); refreshDraw(); mark(); });
    $('[data-exp]', panel).addEventListener('click', () => download('atlas-drawing.geojson', JSON.stringify({ type: 'FeatureCollection', features: drawn }), 'application/geo+json'));
    $('[data-imp]', panel).addEventListener('change', async (e) => {
      try { const g = JSON.parse(await e.target.files[0].text()); (g.features || []).forEach((f) => drawn.push({ type: 'Feature', geometry: f.geometry, properties: { color: f.properties?.color || COLORS[2], text: f.properties?.text || f.properties?.name || '' } })); save(); refreshDraw(); mark(); } catch { info.textContent = 'קובץ לא תקין'; }
    });
    onClose = () => { dMode = null; dPts = []; window.__drawing = false; map.getCanvas().style.cursor = ''; refreshDraw(); };
    mark();
  }

  // --- השוואת תצלומי אוויר (וילון) ------------------------------------------------------
  let cmp;
  async function swipeTool() {
    const years = ctx.allLayers.filter((l) => l.category.id === 'imagery');
    open('השוואת תצלומי אוויר', `<p class="acct-msg">בחרו תצלום אוויר שיוצג בצד אחד של הקו; בצד השני נשארת המפה הנוכחית (אפשר להדליק בה תצלום אחר). גררו את הידית כדי להשוות.</p><div class="acct-row"><select data-yr>${years.map((l) => `<option value="${ctx.layerKey(l)}">${esc(l.title)}</option>`).join('')}</select><button type="button" class="acct-more" data-on>הפעלה</button><button type="button" class="acct-more" data-off>כיבוי</button></div><div class="acct-msg" data-msg></div>`);
    $('[data-off]', panel).addEventListener('click', stopSwipe);
    $('[data-on]', panel).addEventListener('click', async () => {
      const cfg = years.find((l) => ctx.layerKey(l) === $('[data-yr]', panel).value); const msg = $('[data-msg]', panel);
      msg.textContent = 'טוען…';
      try { await startSwipe(cfg); msg.textContent = `מוצג: ${cfg.title}`; } catch (e) { msg.textContent = 'לא ניתן לטעון את התצלום'; }
    });
    onClose = null; // ההשוואה נשארת פעילה אחרי סגירת הלוח; מכבים בכפתור "כיבוי"
  }
  async function startSwipe(cfg) {
    stopSwipe();
    if (ctx.getMode() === '3d') $('#mode-2d')?.click();
    const L = await ctx.loadLayer(cfg);
    if (L.kind !== 'raster') throw new Error('not raster');
    const box = document.createElement('div'); box.className = 'cmp-box'; box.innerHTML = '<div class="cmp-map"></div><div class="cmp-bar" role="slider" aria-label="וילון השוואה"><span></span></div><div class="cmp-lbl"></div>';
    area.appendChild(box); $('.cmp-lbl', box).textContent = cfg.title;
    const m2 = new maplibregl.Map({ container: $('.cmp-map', box), interactive: false, attributionControl: false, center: map.getCenter(), zoom: map.getZoom(), bearing: map.getBearing(), pitch: 0,
      style: { version: 8, sources: { r: { type: 'raster', tileSize: 256, ...(L.bounds ? { bounds: L.bounds } : {}), ...(L.maxzoom ? { maxzoom: L.maxzoom } : {}), tiles: [L.tileUrl || (L.tiled ? `${L.url}/tile/{z}/{y}/{x}` : `${L.url}/export?bbox={bbox-epsg-3857}&bboxSR=3857&imageSR=3857&size=256,256&format=png32&transparent=true&f=image`)] } }, layers: [{ id: 'r', type: 'raster', source: 'r' }] } });
    let frac = 0.5;
    const place = () => { box.style.setProperty('--x', `${frac * 100}%`); };
    const sync = () => m2.jumpTo({ center: map.getCenter(), zoom: map.getZoom(), bearing: map.getBearing(), pitch: 0 });
    map.on('move', sync); m2.on('load', sync);
    const bar = $('.cmp-bar', box);
    const drag = (e) => { const r = area.getBoundingClientRect(); frac = Math.min(0.98, Math.max(0.02, (e.clientX - r.left) / r.width)); place(); };
    bar.addEventListener('pointerdown', (e) => { bar.setPointerCapture(e.pointerId); bar.addEventListener('pointermove', drag); });
    bar.addEventListener('pointerup', () => bar.removeEventListener('pointermove', drag));
    place();
    cmp = { box, m2, sync };
  }
  function stopSwipe() { if (!cmp) return; map.off('move', cmp.sync); cmp.m2.remove(); cmp.box.remove(); cmp = null; }
}
