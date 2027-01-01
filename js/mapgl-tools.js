// כלים נוספים באטלס: שיתוף (קישור + QR), קפיצה לקואורדינטות, מקרא, ייצוא שכבות, ציור והערות, ומידע בנקודה (קליק ימני / לחיצה ארוכה)
import { BUTTERFLY_ITEM, BUTTERFLY_SOCIETY } from './partner-credit.js';
import { t } from './i18n.js';
import { patternOf, patternUrl, patternInk } from './carto.js';
import { shade } from './style.js';
import { pinSymbol } from './icons.js';
import { initDraw } from './mapgl-draw.js';
import qrcode from '../vendor/qrcode.mjs';
import { CRS, toGrid, fromGrid } from './geo-grid.js';
import { elev, terrainAt } from './mapgl-profile.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $ = (s, r = document) => r.querySelector(s);
const download = (name, text, type) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); };
const copy = async (text) => { try { await navigator.clipboard.writeText(text); return true; } catch { return false; } };

export function initTools(ctx) {
  const { map } = ctx;
  let drawing = null;
  const area = $('.map-area'), bar = $('.toolbar');

  // --- תפריט "כלים" -------------------------------------------------------------------
  const wrap = document.createElement('div'); wrap.className = 'tool';
  wrap.innerHTML = `<button type="button" class="tool__btn" id="tools-btn" aria-haspopup="true" title="כלים נוספים"><calcite-icon icon="wrench" scale="s"></calcite-icon><span>כלים</span></button>
    <div class="menu" id="tools-menu" hidden>
      <button data-t="share">שיתוף וקישור (QR)</button><button data-t="goto">קפיצה לקואורדינטות</button><button data-t="draw">ציור והערות</button>
      <button data-t="swipe">השוואת תצלומי אוויר</button><button data-t="export">ייצוא השכבות הגלויות</button>
    </div>`;
  bar.appendChild(wrap);
  drawing = initDraw(ctx);
  const btn = $('#tools-btn', wrap), menu = $('#tools-menu', wrap);
  btn.addEventListener('click', (e) => { e.stopPropagation(); const o = menu.hidden; document.querySelectorAll('.menu').forEach((m) => { m.hidden = true; }); menu.hidden = !o; if (o) document.querySelector('.map-shell')?.classList.remove('sidebar-open'); });
  menu.addEventListener('click', (e) => e.stopPropagation());

  // לוח צף אחד לכל הכלים (נפתח במקום הקודם)
  const panel = document.createElement('div'); panel.className = 'acct-panel tools-panel'; panel.hidden = true; area.appendChild(panel);
  const open = (title, html) => { panel.innerHTML = `<div class="acct-head"><b>${title}</b><button type="button" class="tbl-x" aria-label="סגירה">×</button></div>${html}`; panel.hidden = false; $('.tbl-x', panel).addEventListener('click', closePanel); };
  let onClose = null;
  function closePanel() { panel.hidden = true; onClose?.(); onClose = null; }
  menu.addEventListener('click', (e) => { const t = e.target.dataset?.t; if (!t) return; menu.hidden = true; onClose?.(); onClose = null; ({ share, goto: gotoCoords, draw: () => drawing.open(), swipe: () => ctx.openCompare(), export: exportLayers })[t](); });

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
  lgBtn.type = 'button'; lgBtn.className = 'bm__more lg-btn'; lgBtn.setAttribute('aria-expanded', 'false');
  lgBtn.innerHTML = '<calcite-icon icon="legend" scale="s" aria-hidden="true"></calcite-icon><span>מקרא</span>';
  const lgPanel = document.createElement('div'); lgPanel.className = 'lg-panel'; lgPanel.hidden = true;
  lgPanel.innerHTML = '<div class="lg-top"><b>מקרא</b><button type="button" class="tbl-x" aria-label="סגירה">×</button></div><div class="lg-body"></div>';
  lgPanel.querySelector('.tbl-x').addEventListener('click', () => { lgBtn.click(); lgBtn.focus(); });
  // הכפתור יושב בכרטיס של מפות הרקע, והחלונית נפתחת לצידו כדי ששום דבר לא יסתיר אותה
  area.querySelector('.bm').append(lgBtn); area.append(lgPanel);
  let lgShown = '';
  // סמל במקרא לפי סוג הגאומטריה: קו, שטח (מילוי ומסגרת) או נקודה (כולל האייקון של השכבה)
  function swatch(L, cfg, color, value) {
    const c = esc(color), type = cfg.itemId === 'abbaafda33bc457998158d8bf818107f' ? 'esriGeometryPolyline' : L.meta?.geometryType; // גבול הפארק מצויר כקו
    const own = L.opts?.mode; // המשתמש צבע מחדש: בלי מרקמים של הסימבולוגיה המקורית
    if (type === 'esriGeometryPolyline') return lineSwatch(cfg, color, !own && cfg.dashed?.includes(value));
    if (type === 'esriGeometryPolygon') {
      const pat = L.cs && !own && patternOf(cfg, value);
      const id = `lg${c.slice(1)}${pat || ''}`;
      return `<svg class="lg-sw" viewBox="0 0 26 18">${pat ? `<defs><pattern id="${id}" width="16" height="16" patternUnits="userSpaceOnUse"><image href="${patternUrl(pat, patternInk(color))}" width="16" height="16"/></pattern></defs>` : ''}<path d="M3 5 L12 2 L23 6 L21 15 L6 16 Z" fill="${c}" fill-opacity=".5"/>${pat ? `<path d="M3 5 L12 2 L23 6 L21 15 L6 16 Z" fill="url(#${id})"/>` : ''}<path d="M3 5 L12 2 L23 6 L21 15 L6 16 Z" fill="none" stroke="${/^#[0-9a-f]{6}$/i.test(color) ? shade(color, 0.3) : c}" stroke-width="1.5" stroke-linejoin="round"/></svg>`;
    }
    if (cfg.iconField && !L.opts?.icon && !own) color = cfg.iconColors?.[cfg.icons?.[value] || cfg.icon] || color; // צבע לפי האייקון
    const icon = L.opts?.icon || cfg.icons?.[value] || cfg.icon, marker = L.opts?.marker || cfg.marker;
    if (icon || marker) return `<img class="lg-sw lg-sw--pin" alt="" src="${pinSymbol(color, icon || 'dot', 30, marker).url}">`;
    return `<svg class="lg-sw" viewBox="0 0 26 18"><circle cx="13" cy="9" r="6" fill="${c}" stroke="#fff" stroke-width="2"/><circle cx="13" cy="9" r="7.2" fill="none" stroke="#000" stroke-opacity=".2"/></svg>`;
  }
  // קו במקרא לפי סוג הקו: מקווקו, גדר עם צלבים, זרימה עם חץ, צינור, דרך או סימון שביל ישראל
  function lineSwatch(cfg, color, dashed) {
    const c = esc(color), d = 'M2 13C8 3 16 17 24 5', kind = cfg.lineStyle, p = (stroke, w, more = '') => `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${w}" ${more}/>`;
    const dash = dashed || kind === 'dash' ? 'stroke-dasharray="4 2.6"' : 'stroke-linecap="round"';
    const art = kind === 'israel' ? `<g transform="translate(0 -2.4)">${p('#c9d2d5', 2.6)}</g>${p('#1f5fae', 2.6)}<g transform="translate(0 2.4)">${p('#f07f1a', 2.6)}</g>`
      : kind === 'road' ? p('#3c4a50', 5) + p(c, 3) : kind === 'pipe' ? p(c, 4.4, dash) + p('#fff', 1.2, 'opacity=".7"')
        : p(c, kind === 'fence' ? 2 : 3, dash) + (kind === 'fence' ? `<path d="M5.5 6.5l4 4m0-4l-4 4M15.5 8.5l4 4m0-4l-4 4" stroke="${c}" stroke-width="1.6"/>` : kind === 'stream' ? `<path d="M11.5 6l4 4.2l-5 2.3" fill="none" stroke="${c}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>` : '');
    return `<svg class="lg-sw" viewBox="0 0 26 18">${art}</svg>`;
  }
  ctx.legendSwatch = swatch; // גם ההדפסה מציירת את אותן דוגמיות
  // הסבר לסמל שגודלו לפי כמות
  function sizeNote(L, cfg) {
    const f = L.meta?.fields?.find((x) => x.name === (cfg.sizeBy || cfg.widthBy)), name = f && ctx.fieldLabel({ name: f.name, alias: f.alias }, cfg);
    return f ? `<small class="lg-note">${t(cfg.sizeBy ? 'עיגול גדול יותר: כמות גדולה יותר' : 'קו עבה יותר: כמות גדולה יותר')}${name ? ` (<span data-i18n-skip>${esc(name)}</span>)` : ''}</small>` : '';
  }
  function legend() {
    if (lgPanel.hidden) return;
    const items = [...ctx.mounted].map((k) => ({ L: ctx.cache.get(k), cfg: ctx.allLayers.find((l) => ctx.layerKey(l) === k) })).filter((x) => ['feature', 'vt'].includes(x.L?.kind) && x.L.legend?.length && x.cfg && x.cfg.style !== 'places' && x.cfg.style !== 'contours');
    // שכבה של גוף אחר: שם הגוף מתחת לשם השכבה
    const owner = (cfg) => (cfg.itemId === BUTTERFLY_ITEM ? `<small class="data-owner">© ${esc(BUTTERFLY_SOCIETY)}</small>` : '');
    const html = items.length ? `<div class="legend-list">${items.map(({ L, cfg }) => (L.legend.length === 1
      ? `<div class="lg-row lg-single">${swatch(L, cfg, L.legend[0].color)}<b>${esc(cfg.title)}${owner(cfg)}${sizeNote(L, cfg)}</b></div>`
      : `<div class="lg-layer"><b>${esc(cfg.title)}</b>${owner(cfg)}${L.legend.map((r) => `<div class="lg-row">${swatch(L, cfg, r.color, r.value)}<span>${esc(r.label || '')}</span></div>`).join('')}</div>`)).join('')}</div>` : '<p class="acct-msg">אין שכבות דולקות. הפעילו שכבות ברשימת השכבות.</p>';
    if (html !== lgShown) { lgShown = html; lgPanel.querySelector('.lg-body').innerHTML = html; }
  }
  lgBtn.addEventListener('click', () => {
    lgPanel.hidden = !lgPanel.hidden;
    lgBtn.setAttribute('aria-expanded', String(!lgPanel.hidden));
    legend();
  });
  map.on('idle', legend);
  // במחשב, בהדלקה הראשונה של שכבה עם כמה צבעים המקרא נפתח מעצמו. פעם אחת בלבד, כדי לא להציק
  ctx.autoLegend = () => {
    try { if (innerWidth <= 760 || localStorage.getItem('rh.legend.auto')) return; localStorage.setItem('rh.legend.auto', '1'); } catch { return; }
    if (lgPanel.hidden) lgBtn.click();
  };

  // --- ייצוא השכבות הגלויות -------------------------------------------------------------
  function exportLayers() {
    const feats = [];
    ctx.mounted.forEach((k) => { const L = ctx.cache.get(k); const cfg = ctx.allLayers.find((l) => ctx.layerKey(l) === k); if (L?.kind !== 'feature' || !cfg) return; L.geojson.features.forEach((f) => feats.push({ ...f, properties: { _layer: cfg.title, ...f.properties } })); });
    open('ייצוא השכבות הגלויות', feats.length ? `<p class="acct-msg">${feats.length} ישויות מכל השכבות הדולקות (כל הישויות, לא רק מה שנראה במסך).</p><div class="acct-row"><button type="button" class="acct-more" data-gj>הורדה כ-GeoJSON</button><button type="button" class="acct-more" data-kml>הורדה כ-KML</button></div>` : '<p class="acct-msg">אין שכבות דולקות לייצוא.</p>');
    $('[data-gj]', panel)?.addEventListener('click', () => download('map-layers.geojson', JSON.stringify({ type: 'FeatureCollection', features: feats }), 'application/geo+json'));
    $('[data-kml]', panel)?.addEventListener('click', () => download('map-layers.kml', toKml(feats), 'application/vnd.google-earth.kml+xml'));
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
    ctxPopup = new maplibregl.Popup({ maxWidth: '300px' }).setLngLat(lngLat).setHTML(`<div class="rh-pop"><h3>מידע בנקודה</h3><dl class="rh-rows">${rows.map(([k, v]) => `<dt>${k}</dt><dd dir="ltr" data-copy="${esc(v)}" style="cursor:copy" title="לחיצה מעתיקה">${v}</dd>`).join('')}<dt>גובה</dt><dd data-elev>…</dd><dt>שיפוע</dt><dd data-slope>…</dd><dt>מפנה</dt><dd data-aspect>…</dd></dl><p class="acct-msg" style="margin:6px 0 0">מבוסס על מודל גובה גס (כ-30 מ')</p><button type="button" class="acct-more" data-here>מה נסקר כאן?</button></div>`).addTo(map);
    ctxPopup.getElement().querySelector('[data-here]').addEventListener('click', () => { ctxPopup.remove(); ctx.whatsHere?.(lngLat); });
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
}
