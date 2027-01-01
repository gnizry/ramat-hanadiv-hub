// דף ניסוי: אותה מפה ואותן שכבות, אבל מצוירת במנוע MapLibre GL JS (כמו "מפה לעם") במקום מנוע Esri.
// הנתונים עדיין נשלפים משירותי ArcGIS Online הציבוריים (GeoJSON), והעיצוב נגזר מאותה פלטת צבעים
// ומאותה הגדרת קטגוריות (config/layers.json). אין כאן מפתחות או שרת.
import { SATELLITE, aerialSources, aerialLayers } from './aerial.js';
import { BUTTERFLY_ITEM, BUTTERFLY_SOCIETY } from './partner-credit.js';
import { showLayerInfo } from './layer-info.js';
import { stripPrivate } from './private-fields.js';
import { osmFeatures } from './osm.js';
import { autoStyle } from './auto-style.js';
import { altQuery } from './keyboard.js';
import { addEdge, saveEdge, edgeMenu } from './park-edge.js';
import { addRelated, addTableItems, fitGrids, fitPopup } from './mapgl-related.js';
import { loadConfig, layerKey, presetLayers } from './config.js';
import { addIconPoints, addClusters, clusterProps, addLines, addPolygons, sizeFactor, colorOfFeature } from './carto.js';
import { cardHtml, addPhotos, addActions, countPhotos, fitFacts } from './popup-card.js';
import { surveyStyle, addSurveyLayers } from './survey-carto.js';
import { t, lang } from './i18n.js';
import { renderLayout } from './layout.js';
import { buildSidebar } from './sidebar.js';
import { readHash, writeHash } from './urlstate.js';
import { bootMyMap, initMyMap } from './mymap.js';
import { PALETTE, variant, shade, tint, mix, fieldLabel } from './style.js';
import { pinSymbol } from './icons.js';
import { showTable } from './mapgl-table.js';
import { buildOptions, reapplyOptions, colorFor } from './mapgl-options.js';
import { openGallery, IMAGE_URL } from './table-images.js';
import { initTrees, syncTrees, pickTree, debugTree } from './mapgl-trees.js';
import { initPrint } from './mapgl-print.js';
import { initMeasure, featureTools } from './mapgl-measure.js';
import { gardenPattern, gardenSpec } from './mapgl-garden.js';
import { initAnalysis } from './mapgl-analysis.js';
import { initToolbox } from './mapgl-toolbox.js';
import { initCoords } from './mapgl-coords.js';
import { initExplore } from './mapgl-explore.js';
import { initWeather } from './mapgl-weather.js';
import { initWxMap } from './mapgl-wxmap.js';
import { initSky } from './mapgl-sky.js';
import { initCad } from './mapgl-cad.js';
import { initReport } from './mapgl-report.js';
import { initTrip } from './mapgl-trip.js';
import { initLidar } from './mapgl-lidar.js';
import { initField } from './mapgl-field.js';
import { initHydro } from './mapgl-hydro.js';
import { arrangeToolsMenu } from './mapgl-menu.js';
import { localizeStyle } from './basemap-labels.js';
import { initSight } from './mapgl-sight.js';
import { initTrailProfile } from './mapgl-trail.js';
import { initRemote } from './mapgl-remote.js';
import { initAccount } from './mapgl-account.js';
import { initTools } from './mapgl-tools.js';
import { initCompare } from './mapgl-compare.js';
import { initStreetView } from './mapgl-street.js';
import { withToken } from './auth.js';
import { filterPanel, isFiltered, totalCount, shownCount, clearFilter } from './layer-filter.js';

// קטגוריות של שכבות המשתמש (מוגדרות כאן כי טעינת שכבה כבר בודקת אותן)
const USER_CATS = { added: { id: 'added', title: 'שכבות שהוספתי', icon: 'plus-circle', color: '#b5473a', layers: [] }, 'org-private': { id: 'org-private', title: 'שכבות הארגון (למחוברים)', icon: 'lock', color: '#6b4fa0', layers: [] }, 'my-content': { id: 'my-content', title: 'השכבות שלי ב-ArcGIS Online', icon: 'lock', color: '#2f6fb0', layers: [] }, webmap: { id: 'webmap', title: 'מפה מהאונליין', icon: 'map', color: '#0e6b87', layers: [] } };

const { site, categories } = await loadConfig();
renderLayout('map', site, { footer: false });
const $ = (s) => document.querySelector(s);
const PORTAL = 'https://www.arcgis.com/sharing/rest/content/items';
const NEUTRAL = '#9aa7ab';
const FONT = ['Noto Sans Regular'];
const FONT_B = ['Noto Sans Bold'];
// גופני התוויות של השכבות שלנו (FONT/FONT_B): מ-OpenFreeMap, כי בגופנים של Esri חסרות אותיות עבריות ושמות המקומות נעלמו ברקעים של גוגל ו-Esri
const GLYPHS = 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf';
const ownGlyphs = (url, type) => {
  const m = type === 'Glyphs' && decodeURIComponent(url).match(/\/(Noto Sans (?:Regular|Bold))\/(\d+-\d+)\.pbf/);
  return m ? { url: GLYPHS.replace('{fontstack}', encodeURIComponent(m[1])).replace('{range}', m[2]) } : undefined;
};
const DEM = { type: 'raster-dem', tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'], tileSize: 256, maxzoom: 15, encoding: 'terrarium', attribution: 'Terrain: Mapzen / AWS' };
// זום של Esri (אריחי 256) = זום MapLibre (אריחי 512) + 1; הקישורים נשארים תואמים לדף המפה הרגיל
const toGl = (z) => z - 1, toEsri = (z) => z + 1;

// --- מפות רקע: סגנונות וקטוריים של Esri בעברית (פריטי הארגון), ותצלום אוויר ----------------
const BASEMAPS = [
  { id: 'outdoor', title: 'שטח (Outdoor, עברית)', style: 'https://www.arcgis.com/sharing/rest/content/items/c021f70d5e1544acacb92ce1fcfa0274/resources/styles/root.json' },
  { id: 'nav', title: 'ניווט (עברית)', style: 'https://cdn.arcgis.com/sharing/rest/content/items/968e22d811fe4aa98518e51be8218f4f/resources/styles/root.json' },
  { id: 'community', title: 'קהילה (עברית)', style: 'https://www.arcgis.com/sharing/rest/content/items/8511ee24621c44ac9f4f33cd589bcdb3/resources/styles/root.json' },
  // OpenFreeMap: מפת וקטורית חופשית מבוססת OpenStreetMap, בלי מפתח (זו מפת הרקע הווקטורית שבה משתמשת "מפה לעם")
  { id: 'ofm-liberty', title: 'OpenStreetMap וקטורית (Liberty)', style: 'https://tiles.openfreemap.org/styles/liberty' },
  { id: 'ofm-bright', title: 'OpenStreetMap וקטורית (Bright)', style: 'https://tiles.openfreemap.org/styles/bright' },
  { id: 'ofm-positron', title: 'OpenStreetMap בהירה (Positron)', style: 'https://tiles.openfreemap.org/styles/positron' },
  // לוויין היברידי: תצלום של Esri עם שמות מקומות ודרכים מ-OpenStreetMap (במקום אריחי גוגל, שאסור למשוך ישירות)
  { id: 'esri-sat', title: 'לוויין וצילום אוויר', ortho: true, hybrid: 'https://tiles.openfreemap.org/styles/liberty', raster: SATELLITE },
  { id: 'imagery', title: 'לוויין וצילום אוויר ללא שמות', ortho: true, raster: SATELLITE },
  // מפות רקע של Esri בעברית (סגנונות וקטוריים ציבוריים, בלי מפתח) ומפות אריחים של Esri
  { id: 'he-nav', title: 'Esri ניווט (עברית)', style: 'https://www.arcgis.com/sharing/rest/content/items/20aa6023c1a441b78f8d3f795f8a6293/resources/styles/root.json' },
  { id: 'he-topo', title: 'Esri טופוגרפית (עברית)', style: 'https://www.arcgis.com/sharing/rest/content/items/bf36cbae639c40eb862ed66f264889ba/resources/styles/root.json' },
  { id: 'he-topo-c', title: 'Esri טופוגרפית עם קווי גובה (עברית)', style: 'https://www.arcgis.com/sharing/rest/content/items/01a1fb56c8084c79b8abf00b49df19e1/resources/styles/root.json' },
  { id: 'he-streets', title: 'Esri רחובות (עברית)', style: 'https://www.arcgis.com/sharing/rest/content/items/8ba25b55d9f043e3aa2d865af2c864e3/resources/styles/root.json' },
  { id: 'he-night', title: 'Esri רחובות – לילה (עברית)', style: 'https://www.arcgis.com/sharing/rest/content/items/fc3c8684653e48c8ab257b844c8a908c/resources/styles/root.json' },
  { id: 'he-terrain', title: 'Esri שטח וריליף (עברית)', style: 'https://www.arcgis.com/sharing/rest/content/items/db22a59dada84ac487d8c97f6c6ddb59/resources/styles/root.json' },
  { id: 'he-light', title: 'Esri אפור בהיר (עברית)', style: 'https://www.arcgis.com/sharing/rest/content/items/1e3219627d074d4d903868e17ce2139e/resources/styles/root.json' },
  { id: 'he-dark', title: 'Esri אפור כהה (עברית)', style: 'https://www.arcgis.com/sharing/rest/content/items/5a04cc31597d4b1a83c75e0a6bf84aac/resources/styles/root.json' },
  { id: 'he-natgeo', title: 'Esri נשיונל ג׳יאוגרפיק (עברית)', style: 'https://www.arcgis.com/sharing/rest/content/items/cffb3e839d1d472bb189be7555932fe5/resources/styles/root.json' },
  { id: 'he-pencil', title: 'Esri עיפרון צבעוני (עברית)', style: 'https://www.arcgis.com/sharing/rest/content/items/80da1bde8b164f6fa7eab97ce0e0b52e/resources/styles/root.json' },
  { id: 'he-news', title: 'Esri עיתון (עברית)', style: 'https://www.arcgis.com/sharing/rest/content/items/4def7fd4ae174efd8ad0865627b5cc8f/resources/styles/root.json' },
  { id: 'he-antique', title: 'Esri עתיק מודרני (עברית)', style: 'https://www.arcgis.com/sharing/rest/content/items/1e9a5b762fc3479eb83de13f1878f1d3/resources/styles/root.json' },
  { id: 'he-mid', title: 'Esri אמצע המאה (עברית)', style: 'https://www.arcgis.com/sharing/rest/content/items/658f035d66b646789b5b38d5be60295c/resources/styles/root.json' },
  { id: 'he-nova', title: 'Esri נובה (עברית)', style: 'https://www.arcgis.com/sharing/rest/content/items/4998b4067ec44c4f95ded6f6c1a6597b/resources/styles/root.json' },
  { id: 'he-charted', title: 'Esri טריטוריה מוכרטת (עברית)', style: 'https://www.arcgis.com/sharing/rest/content/items/333a46681c1c4a9eb63c1895b1d9937e/resources/styles/root.json' },
  { id: 'he-osm', title: 'OpenStreetMap בסגנון Esri (עברית)', style: 'https://www.arcgis.com/sharing/rest/content/items/dfa97303c62b4a6f9e43a8c238f317c2/resources/styles/root.json' },
  { id: 'esri-topo', title: 'Esri טופוגרפית (אנגלית)', raster: 'https://services.arcgisonline.com/arcgis/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}', attr: 'Esri' },
  { id: 'esri-street', title: 'Esri רחובות (אנגלית)', raster: 'https://services.arcgisonline.com/arcgis/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}', attr: 'Esri' },
  { id: 'esri-gray', title: 'Esri אפור בהיר (אנגלית)', raster: 'https://services.arcgisonline.com/arcgis/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}', attr: 'Esri' },
  { id: 'esri-dgray', title: 'Esri אפור כהה (אנגלית)', raster: 'https://services.arcgisonline.com/arcgis/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}', attr: 'Esri' },
  { id: 'esri-natgeo', title: 'Esri נשיונל ג׳יאוגרפיק (אנגלית)', raster: 'https://services.arcgisonline.com/arcgis/rest/services/NatGeo_World_Map/MapServer/tile/{z}/{y}/{x}', attr: 'Esri' },
  { id: 'esri-terrain', title: 'Esri שטח (אנגלית)', raster: 'https://services.arcgisonline.com/arcgis/rest/services/World_Terrain_Base/MapServer/tile/{z}/{y}/{x}', attr: 'Esri' },
];
// אריחי הווקטור של Esri מגיעים דחוסים (gzip) בלי כותרת Content-Encoding, ו-MapLibre לא פותח אותם לבד.
// פרוטוקול "esrigz://" מוריד ומפענח את האריח בדפדפן.
maplibregl.addProtocol('esrigz', async (params, abort) => {
  const res = await fetch(params.url.replace(/^esrigz:\/\//, ''), { signal: abort?.signal });
  if (!res.ok) throw new Error(`tile ${res.status}`);
  const buf = new Uint8Array(await res.arrayBuffer());
  if (buf[0] === 0x1f && buf[1] === 0x8b) {
    const out = await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    return { data: out };
  }
  return { data: buf.buffer };
});
const styleCache = new Map();
const ORTHO_ITEM = '89cd3c41e30449278528af2d3a1e94fa'; // פריט האורתופוטו 2025 בארגון
// מפת לוויין היברידית: תצלום אוויר ומעליו רק תוויות השמות מהסגנון הווקטורי, בלבן עם הילה כהה
async function hybridStyle(b) {
  if (!styleCache.has(b.id)) {
    const s = await (await fetch(b.hybrid)).json();
    const labels = s.layers.filter((l) => l.type === 'symbol' && ['place', 'transportation_name', 'water_name'].includes(l['source-layer']) && !/shield/.test(l.id));
    labels.forEach((l) => {
      delete l.layout['icon-image'];
      l.paint = { ...l.paint, 'text-color': '#fff', 'text-halo-color': 'rgba(0,0,0,.8)', 'text-halo-width': 1.4 };
    });
    s.sources.base = { type: 'raster', tiles: [b.raster], tileSize: 256, maxzoom: 18, attribution: 'Esri, Maxar, Earthstar Geographics' };
    styleCache.set(b.id, { version: 8, glyphs: s.glyphs, sources: { base: s.sources.base, ...aerialSources(), openmaptiles: s.sources.openmaptiles }, layers: [{ id: 'base', type: 'raster', source: 'base' }, ...aerialLayers(), ...labels] });
  }
  return structuredClone(styleCache.get(b.id));
}
async function basemapStyle(b) {
  if (b.hybrid) return localizeStyle(await hybridStyle(b));
  if (b.raster) {
    const st = { version: 8, glyphs: GLYPHS, sources: { base: { type: 'raster', tiles: [b.raster], tileSize: 256, maxzoom: b.ortho ? 18 : 19, attribution: b.attr || 'Esri, Maxar' } }, layers: [{ id: 'base', type: 'raster', source: 'base' }] };
    if (b.ortho) { Object.assign(st.sources, aerialSources()); st.layers.push(...aerialLayers()); }
    return st;
  }
  if (!styleCache.has(b.id)) {
    const s = await (await fetch(b.style)).json();
    // המקורות של Esri מכילים גם url של שירות (לא TileJSON); משאירים רק את tiles
    Object.values(s.sources).forEach((src) => { if (src.tiles) { delete src.url; if (src.type === 'vector') src.tiles = src.tiles.map((t) => 'esrigz://' + t); } });
    // חלק מסגנונות Esri (למשל נשיונל ג׳יאוגרפיק) מכילים line-offset כמערך, ערך ש-MapLibre דוחה ואז המפה לא נטענת
    s.layers.forEach((l) => { const v = l.paint?.['line-offset']; if (Array.isArray(v) && typeof v[0] === 'number') delete l.paint['line-offset']; });
    styleCache.set(b.id, s);
  }
  return localizeStyle(structuredClone(styleCache.get(b.id)));
}

// --- מצב התחלתי מהכתובת --------------------------------------------------------------
// חזרה למפה בלי פרטים בכתובת (למשל מהתפריט): משחזרים את השכבות והמבט מהביקור הקודם באותה לשונית
// קישור שפותח כלי (map.html#tool=now): קוראים לפני שהכתובת נכתבת מחדש
const startTool = new URLSearchParams(location.hash.slice(1)).get('tool');
// "המפה שלי": בפתיחה חדשה של האטלס (לא חזרה באותה לשונית) נפתחת המפה השמורה
const myMap = bootMyMap(sessionStorage.getItem('rh.map'));
try { if (!location.hash && sessionStorage.getItem('rh.map')) history.replaceState(null, '', `${location.pathname}${location.search}${sessionStorage.getItem('rh.map')}`); } catch { /* אחסון חסום */ }
const state = readHash();
const defaultMode = site.map.defaultMode || '2d';
let mode = state.mode || defaultMode;
// מבט הפתיחה: הזום בהגדרות מתאים לאזור מפה של 1500×850 פיקסלים, ומותאם לגודל המסך כדי שהפארק כולו ייראה
const PITCH_3D = site.map.pitch ?? 45;
// כשחלונית השכבות פתוחה מעל המפה (מחשב), מזיזים את המבט כך שהפארק יופיע בחלק הגלוי
const goHome = () => {
  map.jumpTo({ center: site.map.center, zoom: toGl(homeZoom()), bearing: 0 });
  const area = document.querySelector('.map-area').getBoundingClientRect(), side = document.querySelector('#sidebar').getBoundingClientRect();
  if (side.width && side.width < area.width / 2 && side.left > area.left + area.width / 2) map.panBy([(area.right - side.left) / 2, 0], { duration: 0 });
};
const homeZoom = () => { const el = document.querySelector('.map-area'); return site.map.zoom + Math.max(-2, Math.min(0.5, Math.log2(Math.min(el.clientWidth / 1100, el.clientHeight / 850) || 1))); };
let exag = 1.5; // הגזמת גובה ברירת מחדל (מתון)
// ברירת מחדל: אותה מפת רקע שמפה לעם נפתחת איתה (OpenFreeMap Liberty)
const DEFAULT_BASE = 'ofm-liberty';
// קישורים ישנים עם לוויין גוגל נפתחים בלוויין של Esri
if (state.basemap === 'google-sat') state.basemap = 'esri-sat';
let basemapId = state.basemap && BASEMAPS.some((b) => b.id === state.basemap) ? state.basemap : DEFAULT_BASE;
// תוויות בעברית: בלי תוסף כתיבה מימין לשמאל הטקסט מוצג הפוך. כתובת מלאה כי התוסף נטען בתוך worker.
maplibregl.setRTLTextPlugin(new URL('vendor/maplibre-gl/mapbox-gl-rtl-text.js', location.href).href, false);
const map = new maplibregl.Map({
  locale: { 'ScaleControl.Meters': t('מ׳'), 'ScaleControl.Kilometers': t('ק״מ') }, // קנה המידה בשפת הממשק
  container: 'gl',
  transformRequest: ownGlyphs,
  style: await basemapStyle(BASEMAPS.find((b) => b.id === basemapId)),
  center: state.center || site.map.center,
  zoom: toGl(state.zoom ?? homeZoom()),
  pitch: mode === '3d' ? PITCH_3D : 0,
  maxPitch: 75,
  attributionControl: { compact: true },
  preserveDrawingBuffer: true, // נדרש לייצוא תמונה של המפה
  canvasContextAttributes: { preserveDrawingBuffer: true },
});
window.__rh = { map, mounted: new Set(), addPopupResize: (p) => addPopupResize(p) }; // למבחנים
map.on('error', (e) => { if (!e.tile) console.warn('map error', e.error?.message); }); // שגיאות של אריחים ריקים מתעלמים
const nav = new maplibregl.NavigationControl({ visualizePitch: true });
map.addControl(nav, 'bottom-left');
// כפתור בית ליד + ו-: חזרה למבט ברירת המחדל על רמת הנדיב. השכבות הדולקות לא משתנות
const homeBtn = document.createElement('button');
homeBtn.type = 'button'; homeBtn.className = 'home-btn'; homeBtn.title = 'חזרה למבט על רמת הנדיב'; homeBtn.setAttribute('aria-label', homeBtn.title);
homeBtn.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 11.5 12 4l8.5 7.5M6 10v10h4.5v-5h3v5H18V10"/></svg>';
homeBtn.addEventListener('click', () => { map.stop(); map.jumpTo({ pitch: mode === '3d' ? PITCH_3D : 0 }); goHome(); }); // מבט הפתיחה של האתר
nav._container.prepend(homeBtn);
// חיצים לתצוגה הקודמת ולתצוגה הבאה, כמו ב-Map Viewer. נשמרות 50 התצוגות האחרונות
const views = []; let viewAt = -1, viewTimer;
const viewCtrl = document.createElement('div'); viewCtrl.className = 'maplibregl-ctrl maplibregl-ctrl-group view-hist';
const ARROW = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5M11 6l-6 6 6 6"/></svg>';
const [prevBtn, nextBtn] = [['prev', 'לתצוגה הקודמת', -1], ['next', 'לתצוגה הבאה', 1]].map(([cls, label, step]) => {
  const b = document.createElement('button'); b.type = 'button'; b.className = `view-${cls}`; b.title = label; b.setAttribute('aria-label', label); b.innerHTML = ARROW; b.disabled = true;
  b.addEventListener('click', () => {
    if (viewTimer) flushView(); // תזוזה שעדיין לא נרשמה
    if (!views[viewAt + step]) return;
    viewAt += step; syncViews(); map.easeTo({ ...views[viewAt], duration: 500 }, { rhHistory: true });
  });
  viewCtrl.append(b); return b;
});
function flushView() { clearTimeout(viewTimer); viewTimer = 0; addView(); }
function syncViews() { prevBtn.disabled = viewAt <= 0; nextBtn.disabled = viewAt >= views.length - 1; }
function addView() {
  const v = { center: map.getCenter().toArray(), zoom: map.getZoom(), bearing: map.getBearing(), pitch: map.getPitch() }, last = views[viewAt];
  if (last && Math.abs(last.zoom - v.zoom) < 0.05 && Math.abs(last.bearing - v.bearing) < 1 && Math.abs(last.pitch - v.pitch) < 1) {
    const p = map.project(last.center), q = map.project(v.center);
    if (Math.hypot(p.x - q.x, p.y - q.y) < 8) return;
  }
  views.splice(viewAt + 1, Infinity, v); if (views.length > 50) views.shift();
  viewAt = views.length - 1; syncViews();
}
// ממתינים רגע אחרי תזוזה, כדי שכמה גלגולי עכבר ברצף ייחשבו כצעד אחד
map.on('moveend', (e) => { if (e.rhHistory) return; clearTimeout(viewTimer); viewTimer = setTimeout(flushView, 450); });
map.once('load', () => { if (!views.length) addView(); });
map.addControl({ onAdd: () => viewCtrl, onRemove: () => viewCtrl.remove() }, 'bottom-left');
map.addControl(new maplibregl.GeolocateControl({ positionOptions: { enableHighAccuracy: true }, trackUserLocation: false }), 'bottom-left');
initStreetView(map);
map.addControl(new maplibregl.ScaleControl({ unit: 'metric' }), 'bottom-right');

// --- שכבות ------------------------------------------------------------------------
const allLayers = categories.flatMap((c) => c.layers.map((l, i) => ({ ...l, category: c, idxInCat: i })));
// גבול רמת הנדיב (אזור העניין): מודגש, והסביבה מוחשכת קלות. מצויר מתחת לשאר השכבות
const BORDER_ID = 'abbaafda33bc457998158d8bf818107f';
const order = new Map(allLayers.map((l, i) => [layerKey(l), l.category.id === 'imagery' ? -100000 + i : l.style === 'contours' ? -500 : l.itemId === BORDER_ID ? -400 : l.style === 'places' ? 100000 : l.top ? 500 + i : i]));
// סדר ציור: שטחים הכי למטה, מעליהם קווים ומעליהם נקודות (בתוך כל סוג לפי הסדר ברשימה). תצלומי אוויר, גבול וקווי גובה תמיד למטה.
const TIER = { esriGeometryPolygon: 0, esriGeometryPolyline: 1, esriGeometryPoint: 2, esriGeometryMultipoint: 2 };
const rank = (k) => { const b = order.get(k); if (b < 0) return b; if (cache.get(k)?.kind === 'raster') return -300 + b / 1e6; return (TIER[cache.get(k)?.meta?.geometryType] ?? 1) * 1000 + b; };
const cache = new Map();   // key -> { cfg, meta, data, ... } אחרי טעינה
window.__rh.cache = cache;
const mounted = window.__rh.mounted; // מפתחות של שכבות שמצוירות כרגע
const loading = new Map(), mounting = new Set(); // שכבות שנטענות או מצוירות כרגע
// בדף הזה שכבת קווי הגובה של רמת הנדיב כבויה בפתיחה (קווי הגובה הכלליים מה-DEM דולקים במקומה)
const active = new Set(state.layers.length ? state.layers : allLayers.filter((l) => l.visible && !l.alwaysOn).map(layerKey));

// מחכה שהסגנון (לא האריחים) ייטען; isStyleLoaded() כוללת גם אריחים ולכן אינה מתאימה
const styleReady = () => (map.style?._loaded ? Promise.resolve() : new Promise((r) => map.once('style.load', r)));
// קריאה ל-ArcGIS: קודם בלי אסימון (שכבות ציבוריות לא צריכות אותו, ואסימון של ארגון אחר עלול להידחות), ורק אם הוחזרה שגיאת הרשאה חוזרים עם אסימון המשתמש
const AUTH_ERR = [498, 499, 403, 401];
// תקלה רגעית (ניתוק רשת, שרת עמוס או תשובה קטועה): מנסים שוב לפני שמוותרים על השכבה
const BUSY = [429, 500, 502, 503, 504], RETRY_WAITS = [600, 1800, 4000];
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const j = async (url) => {
  const once = async (u, again) => {
    let r;
    try {
      r = await fetch(u, again ? { cache: 'reload' } : undefined); // בניסיון חוזר לא מקבלים תשובה תקולה מהמטמון
      const text = await r.text();
      const d = JSON.parse(text);
      if (r.ok || d?.error) return d;
    } catch (e) { if (!r || r.ok) return { error: { code: 0, message: e.message, retry: true } }; /* שגיאת שרת בלי JSON */ }
    return { error: { code: r.status, message: 'HTTP ' + r.status } };
  };
  const get = async (u) => {
    let d = await once(u);
    for (const ms of RETRY_WAITS) {
      if (!d?.error || !(d.error.retry || BUSY.includes(+d.error.code))) break;
      await pause(ms * (0.8 + Math.random() * 0.4)); // פיזור קל, כדי שכל השכבות לא יפנו שוב באותו רגע
      d = await once(u, true);
    }
    return d;
  };
  let d = await get(url);
  if (d?.error && (AUTH_ERR.includes(+d.error.code) || +d.error.code === 400) && withToken(url) !== url) d = await get(withToken(url));
  // שגיאת שירות של ArcGIS מגיעה לפעמים כ-200 עם error: מציגים אותה ולא מחזירים שכבה ריקה
  if (d && d.error) throw new Error(`ArcGIS ${d.error.code}: ${d.error.message || ''}`);
  return d;
};
const scaleToZoom = (s) => Math.log2(559082264.028 / s) - 1; // קנה מידה -> זום MapLibre

// טוען פריט + נתונים. מחזיר { kind:'feature'|'raster', ... }
// --- שכבות ממפת רשת (מי נגר): כתובת השירות והסימול נלקחים מהגדרת השכבה במפה ---
const webMaps = new Map();
const hex = (c) => '#' + c.slice(0, 3).map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
function symColor(sym) { // צבע ראשי של סימול Esri רגיל או CIM
  if (!sym) return null;
  if (Array.isArray(sym.color)) return hex(sym.color);
  const layers = sym.symbol?.symbolLayers || sym.symbolLayers || [];
  const fill = layers.find((l) => l.type === 'CIMSolidFill' && Array.isArray(l.color));
  const stroke = layers.find((l) => l.type === 'CIMSolidStroke' && Array.isArray(l.color));
  const m = fill || stroke; if (m) return hex(m.color);
  return sym.symbol?.symbol ? symColor(sym.symbol) : null;
}
function normRenderer(r) { // מוסיף color לכל סימול
  if (!r) return r;
  const o = { ...r };
  if (r.symbol) o.color = symColor(r.symbol);
  if (r.uniqueValueInfos) o.uniqueValueInfos = r.uniqueValueInfos.map((u) => ({ ...u, color: symColor(u.symbol) }));
  if (r.classBreakInfos) o.classBreakInfos = r.classBreakInfos.map((u) => ({ ...u, color: symColor(u.symbol) }));
  return o;
}
async function webMapLayer(cfg) {
  if (!webMaps.has(cfg.webMapId)) webMaps.set(cfg.webMapId, j(`${PORTAL}/${cfg.webMapId}/data?f=json`).catch((e) => { webMaps.delete(cfg.webMapId); throw e; }));
  const d = await webMaps.get(cfg.webMapId);
  let found;
  const walk = (ls) => ls.forEach((l) => { if (l.layers) walk(l.layers); else if (!found && (l.title || '').trim() === cfg.webMapLayer.trim() && l.url) found = l; });
  walk(d.operationalLayers || []);
  if (!found) throw new Error('השכבה לא נמצאה במפת הרשת');
  return found;
}
// שכבה ממקור חיצוני לפי כתובת (לא פריט של ArcGIS Online): GeoJSON, ‏WMS, או שירות ArcGIS
async function loadExternal(cfg) {
  const { url, type } = cfg.ext;
  if (type === 'wms') {
    const q = new URLSearchParams({ service: 'WMS', version: '1.1.1', request: 'GetMap', layers: cfg.ext.layer, styles: '', format: 'image/png', transparent: 'true', srs: 'EPSG:3857', width: 256, height: 256 });
    return { kind: 'raster', url, tileUrl: `${url}${url.includes('?') ? '&' : '?'}${q}&bbox={bbox-epsg-3857}`, bounds: cfg.ext.bounds };
  }
  if (type === 'geojson' || type === 'inat' || type === 'osm') {
    const g = type === 'inat' ? await inatFeatures(url, cfg.ext.layer) : type === 'osm' ? await osmFeatures(cfg.ext.layer) : await j(url);
    const features = (g.features || []).filter((f) => f.geometry);
    if (!features.length) throw new Error('אין ישויות בשכבה');
    const t = features[0].geometry.type;
    const geometryType = /Polygon/.test(t) ? 'esriGeometryPolygon' : /Line/.test(t) ? 'esriGeometryPolyline' : 'esriGeometryPoint';
    const ALIAS = type === 'inat' ? { name: 'שם', scientific: 'שם מדעי', date: 'תאריך', accuracy: 'דיוק המיקום', link: 'קישור לתצפית', photo: 'תמונה', credit: 'קרדיט לתמונה', hasPhoto: 'צולמה' } : {};
    const fields = Object.keys(features[0].properties || {}).map((name) => ({ name, alias: ALIAS[name] || name, type: typeof features[0].properties[name] === 'number' ? 'esriFieldTypeDouble' : 'esriFieldTypeString' }));
    features.forEach((f, i) => { f.properties = { ...f.properties }; f.properties.OBJECTID ??= i + 1; });
    return { kind: 'feature', url: null, lid: 0, meta: { geometryType, fields, objectIdField: 'OBJECTID', ...(g.renderer ? { drawingInfo: { renderer: g.renderer } } : {}) }, siblings: [], geojson: { type: 'FeatureCollection', features } };
  }
  // אריחים וקטוריים מ-over.org.il (למשל מפת הסלולר של משרד התקשורת): צביעה לפי ערך מספרי וסינון קבוע
  if (type === 'over') {
    const v = { ...cfg.ext.vt };
    // צביעה לפי קוד ייעוד: טבלת הצבעים הרשמית של מבא״ת (config/mavat-colors.json)
    if (v.palette) v.codes = await j(v.palette);
    if (v.title) cfg.popupTitle = v.title;
    const fields = Object.entries(v.fields).map(([name, alias]) => ({ name, alias, type: 'esriFieldTypeString' }));
    const geometryType = v.point || v.gt === 'point' ? 'esriGeometryPoint' : v.gt === 'line' ? 'esriGeometryPolyline' : 'esriGeometryPolygon';
    const legend = v.legend ? v.legend.map(([color, label]) => ({ color, label })) : v.colors.map((color, i) => ({ color, label: v.labels[i] }));
    return { kind: 'vt', vt: v, tiles: `${url}/tiles/{z}/{x}/{y}.mvt`, meta: { geometryType, fields }, legend, geojson: { type: 'FeatureCollection', features: [] } };
  }
  throw new Error('סוג מקור לא מוכר, רעננו את הדף');
}
// תצפיות טבע של הציבור מ-iNaturalist (ברמת מחקר) באזור רמת הנדיב. layer = קבוצה (למשל Aves). ללא שמות צופים
async function inatFeatures(url, group) {
  // מציגים רק תמונות ברישיון פתוח (Creative Commons), עם הקרדיט של הצלם כנדרש ברישיון
  const openPhoto = (o) => { const ph = o.photos?.find((x) => x.license_code); return { photo: ph ? ph.url.replace('square', 'medium') : '', credit: ph?.attribution || '' }; };
  const features = [];
  for (let page = 1; page <= 5; page++) {
    const q = new URLSearchParams({ swlat: 32.525, swlng: 34.915, nelat: 32.575, nelng: 34.975, quality_grade: 'research', geo: 'true', per_page: 200, page, order_by: 'observed_on', locale: lang === 'en' ? 'en' : lang === 'ar' ? 'ar' : 'he', ...(group ? { iconic_taxa: group } : {}) });
    const r = await (await fetch(`${url}?${q}`)).json();
    for (const o of r.results || []) {
      if (!o.geojson) continue;
      features.push({ type: 'Feature', geometry: o.geojson, properties: { name: o.taxon?.preferred_common_name || o.taxon?.name || '', scientific: o.taxon?.name || '', date: o.observed_on || '', accuracy: o.obscured ? 'מיקום מעורפל להגנה על המין' : '', link: o.uri, hasPhoto: !!o.photos?.length, ...openPhoto(o) } });
    }
    if (page * 200 >= (r.total_results || 0)) break;
  }
  return { features };
}
const TRAILS_AR = { 'The vultures trail': 'مسار النسور', 'The manor trail': 'مسار القصر', 'The spring trail': 'مسار النبع', 'Connecting trail': 'درب واصل' };
const envelope = (box) => ({ geometry: box.join(), geometryType: 'esriGeometryEnvelope', inSR: '4326', spatialRel: 'esriSpatialRelIntersects' });
const BIG = 8000, BIG_ZOOM = 13;
// התחום לטעינה: מה שבתצוגה. בתלת-ממד מוטה רואים עד האופק, ושם מוגבלים לסביבה הקרובה כדי לא להעמיס על כרטיס המסך
function loadView() {
  const b = map.getBounds(), c = map.getCenter(), el = map.getContainer();
  const px = 360 / (512 * 2 ** map.getZoom()), rx = el.clientWidth * px * 0.75, ry = el.clientHeight * px * 1.1;
  return [Math.max(b.getWest(), c.lng - rx), Math.max(b.getSouth(), c.lat - ry), Math.min(b.getEast(), c.lng + rx), Math.min(b.getNorth(), c.lat + ry)].map((v) => +v.toFixed(5));
}
const inside = (a, b) => a[0] >= b[0] && a[1] >= b[1] && a[2] <= b[2] && a[3] <= b[3];
// שכבה כבדה: טוענים את הישויות שבתצוגה הנוכחית, מקרוב בלבד, ומרעננים כשיוצאים מהאזור שכבר נטען
async function refreshBig(key) {
  const L = cache.get(key);
  if (!L?.big || !active.has(key)) return;
  const run = (L.run = (L.run || 0) + 1);
  // סינון שהשאיר מעט ישויות: טוענים את כולן פעם אחת, בלי קשר לתצוגה
  const all = L.where && L.shown <= BIG;
  if (all && L.loaded === L.where) return;
  if (!all && map.getZoom() < BIG_ZOOM) return sidebar.setStatus(key, 'התקרבו כדי לראות');
  const cfg = allLayers.find((l) => layerKey(l) === key), view = loadView();
  // התקרבות בתוך אזור שנטען במלואו: הכול כבר כאן
  if (!all && L.area && L.area.where === L.where && inside(view, L.area.view)) return sidebar.setStatus(key, '');
  sidebar.setStatus(key, 'טוען…');
  const features = [];
  let more = false;
  for (let off = 0; off < BIG;) {
    const q = new URLSearchParams({ where: L.where || cfg.where || '1=1', ...(all ? (cfg.clip ? envelope(cfg.clip) : {}) : envelope(view)), outFields: '*', outSR: '4326', f: 'geojson', resultOffset: off, resultRecordCount: 2000, geometryPrecision: 6 });
    const g = await j(`${L.url}/${L.lid}/query?${q}`);
    if (run !== L.run) return; // המפה זזה בינתיים
    features.push(...(g.features || []));
    off += g.features?.length || 0; // השרת עשוי להחזיר פחות ממה שביקשנו
    more = !!(g.exceededTransferLimit || g.properties?.exceededTransferLimit);
    if (!more || !g.features?.length) break;
  }
  if (!USER_CATS[cfg.category?.id]) stripPrivate(L.meta, features);
  L.geojson = { type: 'FeatureCollection', features };
  L.loaded = all ? L.where : null;
  L.area = all || more ? null : { view, where: L.where };
  map.getSource(`src-${key}`)?.setData(L.geojson);
  sidebar.setStatus(key, more ? 'מוצג חלק, התקרבו' : '');
}
// כששכבת המבנים של סקר 2025 מוצגת מקרוב, מסתירים את מבני התלת-ממד של מפת הרקע כדי שלא יסתירו אותה
map.on('idle', () => {
  const hide = map.getZoom() >= 15.5 && [...mounted].some((k) => cache.get(k)?.meta?.name === 'RH2025_Buildings');
  map.getStyle().layers.filter((l) => l.type === 'fill-extrusion' && l['source-layer'] === 'building')
    .forEach((l) => map.setLayoutProperty(l.id, 'visibility', hide ? 'none' : 'visible'));
});
let bigTimer;
map.on('moveend', () => { clearTimeout(bigTimer); bigTimer = setTimeout(() => mounted.forEach((k) => cache.get(k)?.big && refreshBig(k).catch((e) => { console.warn(e); sidebar.setStatus(k, 'שגיאה בטעינה', true); })), 400); });
// הגדרת מקור האריחים של שכבת רסטר (תצלום אוויר)
function rasterSource(L) {
  return { type: 'raster', tileSize: 256, ...(L.bounds ? { bounds: L.bounds } : {}), ...(L.maxzoom ? { maxzoom: L.maxzoom } : {}),
    tiles: [L.tileUrl || (L.priv ? withToken : (u) => u)(L.tiled ? `${L.url}/tile/{z}/{y}/{x}` : `${L.url}/export?bbox={bbox-epsg-3857}&bboxSR=3857&imageSR=3857&size=256,256&format=png32&transparent=true&f=image`)] };
}

async function loadLayer(cfg) {
  if (cfg.ext && cfg.ext.type !== 'arcgis') return loadExternal(cfg);
  const wl = cfg.webMapId ? await webMapLayer(cfg) : null;
  // שירות לפי כתובת: MapServer בלי מספר שכבה מוצג כתמונה, אחרת נטענות הישויות
  const direct = cfg.ext && { url: cfg.ext.url, type: /\/MapServer\/?$/i.test(cfg.ext.url) ? 'Map Service' : 'Feature Service' };
  const item = direct || (wl ? { url: wl.url, type: 'Feature Service' } : await j(`${PORTAL}/${cfg.itemId}?f=json`));
  let url = item.url.replace(/\/$/, '');
  if (item.type === 'Map Service') {
    const m = await j(`${url}?f=json`).catch(() => ({}));
    if (m.status === 'error') throw new Error('השרת אינו זמין');
    const merc = (x, y) => [(x * 180) / 20037508.34, (Math.atan(Math.exp((y * Math.PI) / 20037508.34)) * 360) / Math.PI - 90];
    const fe = m.fullExtent;
    const wkid = fe?.spatialReference?.latestWkid || fe?.spatialReference?.wkid;
    const bounds = wkid === 3857 || wkid === 102100 ? [...merc(fe.xmin, fe.ymin), ...merc(fe.xmax, fe.ymax)] : wkid === 4326 ? [fe.xmin, fe.ymin, fe.xmax, fe.ymax] : undefined;
    // שירות אריחים (cache): כתובות /tile/z/y/x; שירות דינמי: export
    return { kind: 'raster', priv: cfg.ext?.priv || (item.access && item.access !== 'public'), url, tiled: !!m.singleFusedMapCache, bounds, maxzoom: m.tileInfo?.lods ? Math.min(m.tileInfo.lods.at(-1).level, m.maxLOD ?? 99) : undefined };
  }
  let lid = cfg.layerId;
  const m = url.match(/\/(FeatureServer|MapServer)\/(\d+)$/);
  if (m) { if (lid == null) lid = +m[2]; url = url.replace(/\/\d+$/, ''); }
  // מידע על השירות כולו: אם יש בו עוד שכבות (למשל שכבה פוליגונלית, קווית וכו' באותו שירות) מציעים גם אותן
  const svc = await j(`${url}?f=json`).catch(() => ({}));
  if (lid == null) lid = svc.layers?.[0]?.id ?? 0; // כמו Layer.fromPortalItem: השכבה הראשונה בשירות
  const siblings = cfg.user && cfg.layerId == null && !m && (svc.layers || []).length > 1 ? svc.layers.map((x) => ({ id: x.id, name: x.name, visible: x.defaultVisibility !== false })) : [];
  const meta = await j(`${url}/${lid}?f=json`);
  if (wl?.layerDefinition?.drawingInfo?.renderer) meta.drawingInfo = { renderer: normRenderer(wl.layerDefinition.drawingInfo.renderer) };
  else if (cfg.renderer) meta.drawingInfo = { renderer: normRenderer(cfg.renderer) }; // הסימול כפי שנשמר במפה מהאונליין
  else if ((cfg.user || cfg.style === 'item') && meta.drawingInfo?.renderer) meta.drawingInfo = { renderer: normRenderer(meta.drawingInfo.renderer) }; // שכבה שהוספה: הסימול המקורי של הפריט
  const st = cfg.ext?.style;
  if (st?.outline) meta.drawingInfo = { renderer: { type: 'simple', symbol: { type: 'esriSFS', color: null, outline: { color: null } } }, outline: st.outline };
  if (st?.rendererFrom) {
    // צבעים משכבת ייעודי הקרקע, במקרא רק היעודים שקיימים באזור
    const src = await j(`${st.rendererFrom}?f=json`);
    const q = new URLSearchParams({ where: '1=1', ...(cfg.clip ? envelope(cfg.clip) : {}), outFields: src.drawingInfo.renderer.field1, returnDistinctValues: true, returnGeometry: false, f: 'json' });
    const used = new Set(((await j(`${url}/${lid}/query?${q}`)).features || []).map((f) => String(Object.values(f.attributes)[0])));
    const r = normRenderer(src.drawingInfo.renderer);
    meta.drawingInfo = { renderer: { ...r, uniqueValueInfos: r.uniqueValueInfos.filter((u) => used.has(String(u.value))) } };
  }
  // שכבה שנוספה עם עשרות אלפי ישויות (למשל חלקות בכל הארץ): לא טוענים הכל, אלא רק את מה שבתצוגה (refreshBig)
  if (cfg.user) {
    const q = new URLSearchParams({ where: cfg.where || '1=1', ...(cfg.clip ? envelope(cfg.clip) : {}), returnCountOnly: true, f: 'json' });
    const { count } = await j(`${url}/${lid}/query?${q}`).catch(() => ({}));
    if (count > BIG) return { kind: 'feature', url, lid, meta, siblings, big: true, total: count, geojson: { type: 'FeatureCollection', features: [] } };
  }
  // שליפה בדפים (עד 2000 ישויות בכל בקשה)
  const features = [];
  for (let off = 0; off < 200000;) {
    // קווי גובה (50 ס"מ, כבדים מאוד): רק כל 5 מטר, בפישוט קל של הגאומטריה
    const where = cfg.style === 'contours' ? 'Elevation - 5 * FLOOR(Elevation / 5) = 0' : cfg.where || '1=1'; // cfg.where: סינון קבוע לשכבה
    const q = new URLSearchParams({ where, ...(cfg.clip ? envelope(cfg.clip) : {}), outFields: '*', outSR: '4326', f: 'geojson', resultOffset: off, resultRecordCount: 2000, geometryPrecision: 6, ...(cfg.style === 'contours' ? { maxAllowableOffset: 0.00003 } : {}) });
    const g = await j(`${url}/${lid}/query?${q}`);
    features.push(...(g.features || []));
    off += g.features?.length || 0; // יש שירותים שמחזירים 1,000 בלבד לבקשה, ואסור לדלג על השאר
    if (!g.exceededTransferLimit && !(g.properties?.exceededTransferLimit)) break;
    if (!g.features?.length) break;
  }
  // בשכבות של האטלס עצמו (לא כאלה שהמשתמש הוסיף) לא מציגים פרטי קשר אישיים
  if (!USER_CATS[cfg.category?.id]) stripPrivate(meta, features);
  if (cfg.heights) await addHeights(features, cfg.heights).catch((e) => console.warn('heights', e));
  if (cfg.fieldNames) (meta.fields || []).forEach((f) => { if (cfg.fieldNames[f.name]) f.alias = cfg.fieldNames[f.name]; });
  return { kind: 'feature', url, lid, meta, siblings, geojson: { type: 'FeatureCollection', features } };
}

// גובה מדוד לעצים משכבה אחרת, לפי העץ הקרוב ביותר מאותו סוג. נשמר על הישות (לא במאפיינים, ולכן לא בחלונית ובהורדה)
async function addHeights(features, h) {
  const src = [];
  for (let off = 0; off < 20000; off += 1000) {
    const q = new URLSearchParams({ where: `${h.field} >= 1`, outFields: `Genus,${h.field}`, outSR: '4326', f: 'geojson', resultOffset: off, resultRecordCount: 1000 });
    const page = (await j(`${h.url}/query?${q}`)).features || [];
    src.push(...page);
    if (page.length < 1000) break;
  }
  const metres = ([x, y]) => [x * 93800, y * 110940];
  const genus = (f) => String(f.properties?.Genus || '').trim().toLowerCase();
  const grid = new Map(); // תאים בגודל המרחק המרבי
  src.forEach((f, i) => {
    if (!f.geometry) return;
    const [x, y] = metres(f.geometry.coordinates);
    const key = `${Math.floor(x / h.distance)},${Math.floor(y / h.distance)}`;
    if (!grid.has(key)) grid.set(key, []);
    grid.get(key).push({ i, x, y, genus: genus(f), height: f.properties[h.field] });
  });
  const pairs = [];
  for (const f of features) {
    if (f.geometry?.type !== 'Point') continue;
    const [x, y] = metres(f.geometry.coordinates);
    const cx = Math.floor(x / h.distance), cy = Math.floor(y / h.distance);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const s of grid.get(`${cx + a},${cy + b}`) || []) {
      const d = Math.hypot(s.x - x, s.y - y);
      if (d <= h.distance && s.genus === genus(f)) pairs.push({ d, f, s });
    }
  }
  // הזוגות הקרובים ביותר קודם, וכל מדידה משמשת עץ אחד בלבד
  const used = new Set();
  for (const { f, s } of pairs.sort((a, b) => a.d - b.d)) if (!f.height && !used.has(s.i)) { f.height = s.height; used.add(s.i); }
}

// --- צבעים: אותו מנוע פלטה כמו בדף הראשי -----------------------------------------------
// שמות קריאים לערכים (valueNames ב-config), למשל כשהערך בשירות באנגלית
function colorSpec(L, cfg, base, n) {
  const cs = rawColorSpec(L, cfg, base, n);
  if (cfg.valueNames && cs.uv) cs.uvLabels = cs.uv.map((v, i) => cfg.valueNames[v] ?? cs.uvLabels[i]);
  return cs;
}
function rawColorSpec(L, cfg, base, n) {
  // בסינון לכמה ערכים (למשל שני מינים) כל ערך בצבע משלו
  if (L.colorBy) {
    const { field, values, labels, colors } = L.colorBy, args = [];
    values.forEach((v, i) => args.push(v, colors[i]));
    return { color: ['match', ['to-string', ['get', field]], ...args, NEUTRAL], field, uv: values, uvLabels: labels, uvColors: colors };
  }
  if (cfg.single) return { color: base }; // שכבה עם עשרות ערכים: צבע אחד ברור, והערך מופיע בחלון המידע
  if (cfg.style === 'garden') return gardenSpec(); // אזורי הגנים: צבע ומרקם לפי סוג השטח
  if (cfg.unitField) {
    // שכבת יחידות (קרקע/גאולוגיה/נוף): צבע לכל ערך של השדה, לפי cfg.colors (ערך→צבע), ואחרת מהפלטה
    const vals = [...new Set((L.full || L.geojson.features).map((f) => f.properties?.[cfg.unitField]).filter((v) => v != null && v !== ''))].map(String);
    const cols = vals.map((v, i) => cfg.colors?.[v] || PALETTE[i % PALETTE.length]);
    const args = []; vals.forEach((v, i) => args.push(v, cols[i]));
    return { color: ['match', ['to-string', ['get', cfg.unitField]], ...args, NEUTRAL], field: cfg.unitField, uv: vals, uvLabels: vals.map((v) => v.replace(/\s+/g, ' ')), uvColors: cols };
  }
  const r = L.meta.drawingInfo?.renderer;
  const dense = n > 1500;
  const only = L.meta.drawingInfo?.outline; // קווים כחולים: קו מתאר בלי מילוי
  if (only) return { color: only, fillAlpha: 0, outline: only, outlineWidth: 2 };
  if ((cfg.user || cfg.style === 'item') && r?.type === 'simple' && L.meta.geometryType === 'esriGeometryPolygon' && r.symbol?.type === 'esriSFS') {
    // פוליגון עם סימול פשוט: מילוי ושקיפות כמו בפריט (גם בלי מילוי), וקו מתאר בצבעו ובעוביו
    const fc = r.symbol.color, o = r.symbol.outline;
    const line = o?.color ? hex(o.color) : (fc ? shade(hex(fc), 0.25) : base);
    return { color: fc ? hex(fc) : line, fillAlpha: fc ? Math.max(0.15, (fc[3] ?? 255) / 255) : 0, outline: line, outlineWidth: Math.max(1, (o?.width ?? 1) * 1.3) };
  }
  if ((cfg.webMapId || cfg.user || cfg.style === 'item') && r) { // סימול מקורי ממפת הרשת או מהפריט
    if (r.type === 'uniqueValue' && r.uniqueValueInfos?.length) {
      const args = []; r.uniqueValueInfos.forEach((u, i) => args.push(String(u.value), cfg.colors?.[u.value] || u.color || PALETTE[i % PALETTE.length]));
      return { color: ['match', ['to-string', ['get', r.field1]], ...args, NEUTRAL], field: r.field1, uv: r.uniqueValueInfos.map((u) => String(u.value)), uvLabels: r.uniqueValueInfos.map((u) => u.label || String(u.value)), uvColors: args.filter((_, i) => i % 2) };
    }
    if (r.type === 'classBreaks' && r.classBreakInfos?.length && r.classBreakInfos[0].color) {
      const infos = r.classBreakInfos;
      const expr = ['step', ['to-number', ['get', r.field], 0], infos[0].color];
      for (let i = 1; i < infos.length; i++) expr.push(infos[i - 1].classMaxValue, infos[i].color);
      return { color: expr, legend: infos.map((u) => ({ label: u.label || '', color: u.color })) };
    }
    if (r.color && !cfg.color) return { color: r.color };
  }
  if (r?.type === 'uniqueValue' && r.field1 && r.uniqueValueInfos?.length && !(dense && r.uniqueValueInfos.length > 12)) {
    const f = r.field1;
    const args = [];
    r.uniqueValueInfos.forEach((u, i) => args.push(String(u.value), cfg.colors?.[u.value] || PALETTE[i % PALETTE.length]));
    return { color: ['match', ['to-string', ['get', f]], ...args, NEUTRAL], field: f, uv: r.uniqueValueInfos.map((u) => String(u.value)), uvLabels: r.uniqueValueInfos.map((u) => u.label || String(u.value)), uvColors: args.filter((_, i) => i % 2) };
  }
  if (r?.type === 'classBreaks' && r.field && r.classBreakInfos?.length && !dense) {
    const infos = r.classBreakInfos, k = infos.length;
    const col = (i) => mix(tint(base, 0.7), shade(base, 0.25), k < 2 ? 1 : i / (k - 1));
    const expr = ['step', ['to-number', ['get', r.field], 0], col(0)];
    for (let i = 1; i < k; i++) expr.push(infos[i - 1].classMaxValue, col(i));
    return { color: expr };
  }
  return { color: base };
}

// תמונת סיכה (עיגול לבן + אייקון צבעוני) כתמונת מפה
async function ensurePin(color, glyph, marker = '') {
  const id = `pin|${color}|${glyph}|${marker}`;
  if (map.hasImage(id)) return id;
  const S = 4, px = 30; // פי 4, כדי שהסמל יישאר חד גם במסכים צפופים
  const sym = pinSymbol(color, glyph, px * S, marker);
  const img = new Image(px * S, px * S);
  img.src = sym.url;
  await img.decode();
  const c = document.createElement('canvas'); c.width = c.height = px * S;
  c.getContext('2d').drawImage(img, 0, 0, px * S, px * S);
  if (!map.hasImage(id)) map.addImage(id, c.getContext('2d').getImageData(0, 0, px * S, px * S), { pixelRatio: S });
  return id;
}

const beforeIdFor = (key) => {
  // שכבות בעלות סדר גבוה יותר מצוירות מעל; מחפשים את הנמוכה שבהן שכבר מוצגת
  const my = rank(key);
  if (my < -50000 && map.getLayer('hill')) return 'hill'; // תצלום אוויר: מתחת לצללית השטח וקווי הגובה הכלליים
  let best = null;
  mounted.forEach((k) => { if (k !== key && cache.get(k)?.ids?.length && rank(k) > my && (!best || rank(k) < rank(best))) best = k; });
  return best ? cache.get(best).ids[0] : undefined;
};

// מסדר מחדש את כל שכבות הקטלוג המצוירות לפי הדירוג: שטחים, מעליהם קווים, מעליהם נקודות ומעל הכול שמות מקומות.
// נדרש כי טעינה היא אסינכרונית ושכבות יכולות להסתיים בכל סדר.
function restack() {
  const drawn = [...cache].filter(([k, L]) => L?.ids?.length && rank(k) > -50000).sort((a, b) => rank(a[0]) - rank(b[0]));
  const ids = drawn.flatMap(([, L]) => L.ids.filter((id) => map.getLayer(id)));
  if (!ids.length) return;
  const set = new Set(ids), style = map.getStyle().layers.map((l) => l.id);
  let top = style.length - 1;
  while (top >= 0 && !set.has(style[top])) top--;
  const anchor = style[top + 1]; // שכבות הכלים שמעל הקטלוג נשארות מעליו
  ids.forEach((id) => map.moveLayer(id, anchor));
  style.filter((id) => id.startsWith('draw-')).forEach((id) => map.moveLayer(id)); // הציורים תמיד למעלה
  liftLines();
  clearIcons();
}
// שם מקום שנופל על סמל של נקודה זז אל מתחת לסמל, כדי שהשם (שמצויר מעל) לא יסתיר אותו
function clearIcons() {
  const icons = [], names = [];
  cache.forEach((L, k) => {
    if (!L?.ids?.length || L.kind !== 'feature' || !/Point/i.test(L.meta.geometryType)) return;
    if (L.cfg?.style === 'places' || rank(k) >= 100000) names.push([k, L]);
    else if (L.geojson.features.length <= 1500) L.geojson.features.forEach((f) => f.geometry?.type === 'Point' && icons.push(f.geometry.coordinates));
  });
  for (const [k, L] of names) {
    let changed = false;
    L.geojson.features.forEach((f) => {
      if (f.geometry?.type !== 'Point') return;
      const [x, y] = f.geometry.coordinates;
      const under = icons.some(([a, b]) => Math.abs(a - x) * 93800 < 45 && Math.abs(b - y) * 110940 < 30);
      if (!!f.properties._under !== under) { f.properties._under = under; changed = true; }
    });
    if (changed) map.getSource(`src-${k}`)?.setData(L.geojson);
  }
}
// קווי מסלול, קו מובלט וקו של חתך גובה מצוירים מתחת לנקודות
function liftLines() {
  const first = [...cache].filter(([k, L]) => L?.ids?.length && rank(k) >= 2000).sort((a, b) => rank(a[0]) - rank(b[0]))[0]?.[1].ids.find((id) => map.getLayer(id));
  if (first) ['trip-case', 'trip-line', 'trip-free', 'fd-track-l', 'prof-line-glow', 'prof-line-core', 'rh-hl-g', 'rh-hl-l'].forEach((id) => map.getLayer(id) && map.moveLayer(id, first));
}

// שקיפות ברירת מחדל לשטחים: סוגים שונים לפי ערך בצבע מלא יותר; צבע אחד עדין, ועדין יותר כשיש הרבה יחידות
const polyAlpha = (cs, cfg, n) => (Array.isArray(cs.color) ? (cfg.webMapId ? 0.7 : 0.48) : n > 40 ? 0.14 : 0.26);

// בונה את שכבות MapLibre של שכבת ArcGIS אחת ומוסיף אותן למפה
async function mount(cfg) {
  await buildLayers(cfg);
  restack();
}
async function buildLayers(cfg) {
  const key = layerKey(cfg);
  const L = cache.get(key);
  const sid = `src-${key}`;
  const before = beforeIdFor(key);
  const ids = [];
  const add = (spec) => { map.addLayer({ ...spec, source: sid }, before); ids.push(spec.id); };
  L.ids = ids;
  L.base0 = null;
  L.cfg = cfg;
  const cat = cfg.category;
  const base = cfg.color || (cat.color ? variant(cat.color, cfg.idxInCat) : '#0e6b87');
  const minzoom = cfg.minScale ? Math.max(0, scaleToZoom(cfg.minScale)) : undefined;
  const maxzoom = cfg.maxScale ? scaleToZoom(cfg.maxScale) : undefined;
  const zr = { ...(minzoom != null ? { minzoom } : {}), ...(maxzoom != null ? { maxzoom } : {}) };

  if (L.kind === 'raster') {
    map.addSource(sid, rasterSource(L));
    add({ id: `${sid}-r`, type: 'raster', ...(cfg.ext?.minzoom ? { minzoom: cfg.ext.minzoom } : {}), paint: { 'raster-opacity': L.opacity ?? 1 } });
    return;
  }
  if (L.kind === 'vt') {
    const v = L.vt;
    L.cfg = cfg; L.popup = true;
    map.addSource(sid, { type: 'vector', tiles: [L.tiles], minzoom: cfg.ext.minzoom || 10, maxzoom: 14, attribution: v.credit });
    const filter = ['all',
      ...Object.entries(v.filter || {}).map(([k, val]) => (Array.isArray(val) ? ['in', ['get', k], ['literal', val]] : ['==', ['get', k], val])),
      ...(v.field && !v.values ? [['!=', ['to-string', ['get', v.field]], '']] : [])];
    const colour = v.codes ? ['match', ['to-string', ['get', v.codeField]], ...Object.entries(v.codes).flat(), v.color]
      : v.values ? ['match', ['get', v.field], ...v.values.flatMap((x, i) => [x, v.colors[i]]), v.colors.at(-1)]
        : v.breaks ? ['step', ['to-number', ['get', v.field]], v.colors[0], ...v.breaks.flatMap((x, i) => [x, v.colors[i + 1]])]
          : v.color;
    const base = { 'source-layer': 'f', filter };
    if (v.point || v.gt === 'point') add({ id: `${sid}-pt`, type: 'circle', ...base, paint: { 'circle-radius': 6, 'circle-color': colour, 'circle-stroke-color': '#fff', 'circle-stroke-width': 1.5 } });
    else if (v.gt === 'line') add({ id: `${sid}-ln`, type: 'line', ...base, paint: { 'line-color': colour, 'line-width': 2.5 } });
    else {
      add({ id: `${sid}-f`, type: 'fill', ...base, paint: { 'fill-color': colour, 'fill-opacity': 0.55, 'fill-outline-color': 'rgba(255,255,255,.5)' } });
      if (v.gt) add({ id: `${sid}-o`, type: 'line', ...base, paint: { 'line-color': v.color, 'line-width': 1 } });
    }
    return;
  }
  const gt = L.meta.geometryType;
  const n = L.big ? L.total : L.geojson.features.length;
  const dense = gt === 'esriGeometryPoint' && (n > 1500 || !!cfg.cluster); // cluster ב-config: איגוד גם לשכבה קטנה יותר אך צפופה
  const cs = colorSpec(L, cfg, base, n);
  L.cfg = cfg; L.base = base; L.cs = cs; L.popup = L.popup !== false; // מקרא ברירת מחדל (לייצוא): ערכי הסמל לפי הצבעים בפועל
  L.legend = cs.legend ? cs.legend : cs.uv ? cs.uv.slice(0, 10).map((v, i) => ({ value: v, label: cs.uvLabels[i], color: cs.uvColors[i] })) : [{ label: '', color: typeof cs.color === 'string' ? cs.color : base }];
  // שבילים צבועים לפי צבע: במקרא בעברית מציגים את שם השביל (lineLabels) ולא את תווית הסמל באנגלית
  if (lang === 'he' && cfg.lineLabels && cs.uv && !cs.legend) {
    L.legend = cs.uv.slice(0, 10).map((v, i) => ({ label: L.geojson.features.find((f) => String(f.properties?.[cs.field]) === String(v) && f.properties?.[cfg.lineLabels])?.properties[cfg.lineLabels] || cs.uvLabels[i], color: cs.uvColors[i] }));
  }
  // בערבית: תוויות המקרא של השבילים מגיעות מהנתונים באנגלית
  // ערכים שונים שמוצגים באותו שם ובאותו צבע (כתיב שונה בנתונים) מופיעים במקרא פעם אחת
  L.legend = L.legend.filter((e, i, all) => all.findIndex((x) => x.color === e.color && x.label === e.label) === i);
  if (lang === 'ar') L.legend = L.legend.map((e) => ({ ...e, label: TRAILS_AR[e.label] || e.label }));
  const survey = surveyStyle(L.meta); // שכבות סקר 2025: עיצוב קרטוגרפי משלהן (js/survey-carto.js)
  map.addSource(sid, { type: 'geojson', data: L.geojson, ...(cfg.itemId === BUTTERFLY_ITEM ? { attribution: `${t('ספירת הפרפרים')}: ${t(BUTTERFLY_SOCIETY)}` } : {}), ...(dense && !survey ? { cluster: true, clusterRadius: 62, ...(clusterProps(cs) ? { clusterProperties: clusterProps(cs) } : {}), clusterMaxZoom: cfg.clusterMaxZoom || 15, ...(cfg.clusterMaxZoom ? { maxzoom: cfg.clusterMaxZoom + 2 } : {}) } : {}) });
  if (survey) { L.legend = addSurveyLayers(survey, { add, sid, gt, field: cs.field }); return; }

  if (cfg.style === 'contours') {
    // קווי גובה: עובי לפי דרגה (100/50/10/5/שאר), רמות פירוט לפי זום, מספרי גובה על הקו
    const E = ['to-number', ['get', 'Elevation'], 0];
    const m = (d) => ['==', ['%', E, d], 0];
    const w = ['case', m(100), 1.7, m(50), 1.25, m(10), 0.85, 0.45];
    const onImg = onImagery();
    const col = onImg ? '#ffe9bf' : (cfg.color || '#8d5a35');
    const lv = [
      ['c50', m(50), undefined, undefined],
      ['c10', ['all', m(10), ['!', m(50)]], 12.5],
      ['c5', ['all', m(5), ['!', m(10)]], 14.5],
    ];
    lv.forEach(([nm, filter, mz]) => {
      // קו בהיר רחב מתחת, כדי שיראו גם על תצלום אוויר
      add({ id: `${sid}-${nm}-case`, type: 'line', filter, ...(mz ? { minzoom: mz } : {}), layout: { 'line-join': 'round' }, paint: { 'line-color': onImg ? '#000' : '#fff', 'line-opacity': onImg ? 0.4 : 0.35, 'line-width': ['+', w, 1.6] } });
      add({ id: `${sid}-${nm}`, type: 'line', filter, ...(mz ? { minzoom: mz } : {}), layout: { 'line-join': 'round' }, paint: { 'line-color': col, 'line-width': w } });
    });
    add({ id: `${sid}-lbl`, type: 'symbol', minzoom: 13, filter: m(50), layout: { 'symbol-placement': 'line', 'text-field': ['to-string', ['round', E]], 'text-font': FONT, 'text-size': 11, 'symbol-spacing': 400 }, paint: { 'text-color': onImg ? '#fff4d9' : shade(col, 0.2), 'text-halo-color': onImg ? 'rgba(0,0,0,.7)' : 'rgba(255,255,255,.9)', 'text-halo-width': 1.4 } });
    return;
  }
  if (cfg.style === 'places' && gt === 'esriGeometryPoint') {
    // שמות מקומות: טקסט בלבד, מופיע לפי גודל התווית והזום (הגדולים קודם), בלי חפיפות; צבע והילה לפי הרקע
    const tiers = { 'הכי ענק': [10, 17], 'ענק': [11, 15.5], 'גדול': [12, 14], 'בינוני': [13.5, 12.5], 'נחל': [13, 12], 'קטן': [15, 11] };
    const T = (i) => ['match', ['get', 'LabelSize'], ...Object.entries(tiers).flatMap(([k, v]) => [k, v[i]]), tiers['קטן'][i]];
    const prio = ['match', ['get', 'LabelSize'], 'הכי ענק', 0, 'ענק', 1, 'גדול', 2, 'בינוני', 3, 'נחל', 3, 4];
    add({ id: `${sid}-lbl`, type: 'symbol', filter: ['all', ['has', 'LabelHeb'], ['!=', ['to-string', ['get', 'LabelHeb']], ''], ['>=', ['zoom'], T(0)]],
      layout: { 'text-field': ['to-string', lang === 'en' ? ['coalesce', ['get', 'LabelEng'], ['get', 'LabelHeb']] : ['get', 'LabelHeb']], 'text-font': FONT_B, 'text-size': ['interpolate', ['linear'], ['zoom'], 10, ['*', T(1), 0.8], 17, ['*', T(1), 1.15]], 'text-max-width': 7, 'text-padding': 8, 'text-letter-spacing': 0.03, 'symbol-sort-key': prio, 'text-optional': true, 'text-anchor': ['case', ['==', ['get', '_under'], true], 'top', 'center'], 'text-offset': ['case', ['==', ['get', '_under'], true], ['literal', [0, 1.1]], ['literal', [0, 0]]] },
      paint: placePaint(onImagery()) });
    return;
  }
  if (cfg.itemId === BORDER_ID && gt === 'esriGeometryPolygon') {
    const holes = [];
    L.geojson.features.forEach((f) => {
      const g = f.geometry; if (!g) return;
      (g.type === 'Polygon' ? [g.coordinates] : g.coordinates).forEach((poly) => holes.push(poly[0]));
    });
    // האזור שמחוץ לגבול: החשכה, הבהרה או עיצוב אחר לפי הבחירה (js/park-edge.js)
    const edge = addEdge({ map, add, sid, holes, before, imagery: onImagery }); ids.push(...edge.ids); L.edge = edge.update;
    add({ id: `${sid}-glow`, type: 'line', paint: { 'line-color': '#3f8f92', 'line-opacity': 0.2, 'line-width': ['interpolate', ['linear'], ['zoom'], 10, 4, 16, 9], 'line-blur': 5 } });
    // קו נקודה-מקף (סימן גבול מקובל) על קו לבן דק, ותווית לאורך הגבול כשמתקרבים
    add({ id: `${sid}-case`, type: 'line', layout: { 'line-join': 'round' }, paint: { 'line-color': '#fff', 'line-opacity': 0.6, 'line-width': ['interpolate', ['linear'], ['zoom'], 10, 2, 16, 3.4] } });
    add({ id: `${sid}-line`, type: 'line', layout: { 'line-join': 'round' }, paint: { 'line-color': '#3d7f83', 'line-opacity': 0.85, 'line-width': ['interpolate', ['linear'], ['zoom'], 10, 0.9, 16, 1.6] } });
    add({ id: `${sid}-lbl`, type: 'symbol', minzoom: 13.5, layout: { 'symbol-placement': 'line', 'text-field': t('גבול רמת הנדיב'), 'text-font': FONT_B, 'text-size': 12, 'symbol-spacing': 450, 'text-offset': [0, 1.1], 'text-letter-spacing': 0.05 }, paint: { 'text-color': '#0b6572', 'text-halo-color': 'rgba(255,255,255,.95)', 'text-halo-width': 1.6 } });
    edge.update();
    return;
  }
  if (gt === 'esriGeometryPolygon' && cfg.unitField) {
    // גבולות ברורים בכל רקע: קו כהה דק עם הילה לבנה דקה, ותווית של שם היחידה
    addPolygons({ add, map, sid, zr, cfg: { band: true, ...cfg }, cs, n, alpha: cfg.fillAlpha ?? 0.58, outlineWidth: 0.9 });
    add({ id: `${sid}-lbl`, type: 'symbol', ...zr, minzoom: Math.max(zr.minzoom ?? 0, 11.5), layout: { 'text-field': ['to-string', ['coalesce', ['get', cfg.labelField || cfg.unitField], '']], 'text-font': FONT, 'text-size': ['interpolate', ['linear'], ['zoom'], 11.5, 10, 16, 13], 'text-max-width': 7, 'text-optional': true }, paint: { 'text-color': '#1c2b33', 'text-halo-color': 'rgba(255,255,255,.92)', 'text-halo-width': 1.6 } });
  } else if (gt === 'esriGeometryPolygon' && cfg.style === 'garden') {
    add({ id: `${sid}-fill`, type: 'fill', ...zr, paint: { 'fill-pattern': gardenPattern(map), 'fill-opacity': cfg.fillAlpha ?? 0.95 } });
    add({ id: `${sid}-line`, type: 'line', ...zr, paint: { 'line-color': '#ffffff', 'line-width': ['interpolate', ['linear'], ['zoom'], 15, 0.3, 19, 1.4], 'line-opacity': 0.75 } });
  } else if (gt === 'esriGeometryPolygon') {
    addPolygons({ add, map, sid, zr, cfg, cs, n, alpha: cs.fillAlpha ?? cfg.fillAlpha ?? polyAlpha(cs, cfg, n), outlineWidth: cfg.outlineWidth ?? cs.outlineWidth });
  } else if (gt === 'esriGeometryPolyline') {
    addLines({ add, map, sid, zr, cfg, cs, features: L.geojson.features });
    // שם הקו (למשל שביל מסומן) לאורך הקו; שדה השם נקבע ב-config (lineLabels)
    if (cfg.lineLabels) add({ id: `${sid}-lbl`, type: 'symbol', ...zr, minzoom: Math.max(zr.minzoom ?? 0, 12.5), layout: { 'symbol-placement': 'line', 'text-field': ['to-string', ['coalesce', ['get', cfg.lineLabels], '']], 'text-font': FONT_B, 'text-size': ['interpolate', ['linear'], ['zoom'], 12.5, 10.5, 17, 13], 'symbol-spacing': 380, 'text-offset': [0, 1.1], 'text-letter-spacing': 0.02, 'text-max-angle': 35 }, paint: { 'text-color': '#1c2b33', 'text-halo-color': 'rgba(255,255,255,.95)', 'text-halo-width': 1.8 } });
  } else {
    // נקודות
    const own = L.opts?.icon; // אייקון שנבחר בהגדרות השכבה
    const glyph = (g) => own || g;
    const shape = L.opts?.marker || cfg.marker || ''; // צורת הסמל שנבחרה
    const makePin = (c, g) => ensurePin(c, g, shape);
    if (dense) {
      addClusters({ add, map, sid, zr, base, cs, font: FONT_B });
    }
    const single = dense ? { filter: ['!', ['has', 'point_count']] } : {}; // באיגוד: רק הנקודות הבודדות
    if (dense && !own && !shape && !cfg.icon && !cfg.icons) {
      add({ id: `${sid}-pt`, type: 'circle', ...zr, ...single, paint: { 'circle-color': cs.color, 'circle-radius': ['interpolate', ['linear'], ['zoom'], 11, 3.5, 17, 7], 'circle-stroke-color': '#fff', 'circle-stroke-width': 0.6 } });
    } else if (own || shape || cfg.icon || cfg.icons) {
      // סיכה עגולה עם אייקון: תמונה לכל צבע/אייקון
      let imageExpr, dotColor;
      if (cfg.iconField && !L.colorBy) {
        // אייקון וצבע לפי ערך בשדה (למשל: מחצבה מול אתר מים)
        const args = [];
        for (const [v, icon] of Object.entries(cfg.icons || {})) args.push(v, await makePin(cfg.iconColors?.[icon] || base, glyph(icon)));
        imageExpr = ['match', ['to-string', ['get', cfg.iconField]], ...args, await makePin(cfg.iconColors?.[cfg.icon] || base, glyph(cfg.icon || 'dot'))];
        const cols = Object.entries(cfg.icons || {}).flatMap(([v, icon]) => [v, cfg.iconColors?.[icon] || base]);
        dotColor = cols.length ? ['match', ['to-string', ['get', cfg.iconField]], ...cols, cfg.iconColors?.[cfg.icon] || base] : base;
      } else if (cs.uv) {
        const args = [];
        for (let i = 0; i < cs.uv.length; i++) args.push(cs.uv[i], await makePin(cs.uvColors[i], glyph(cfg.icons?.[cs.uv[i]] || cfg.icon || 'dot')));
        imageExpr = ['match', ['to-string', ['get', cs.field]], ...args, await makePin(NEUTRAL, glyph(cfg.icon || 'dot'))];
        dotColor = cs.color;
      } else { dotColor = typeof cs.color === 'string' ? cs.color : base; imageExpr = await makePin(dotColor, glyph(cfg.icon || 'dot')); }
      // ככל שיש יותר נקודות, האייקונים מופיעים בזום קרוב יותר, כדי שלא ייווצרו גושים
      const from = own || L.opts?.marker || cfg.badge ? 0 : dense || n > 150 ? 17 : n > 60 ? 16 : n > 25 ? 14.5 : 0;
      const k = cfg.sizeBy ? sizeFactor(L.geojson.features, cfg.sizeBy) : 1;
      // סמל פרופורציונלי: עיגול שקוף ששטחו לפי הכמות, והאייקון במרכזו
      if (cfg.sizeBy) add({ id: `${sid}-bub`, type: 'circle', ...zr, paint: { 'circle-color': base, 'circle-opacity': 0.2, 'circle-stroke-color': base, 'circle-stroke-opacity': 0.7, 'circle-stroke-width': 1.2, 'circle-radius': ['interpolate', ['linear'], ['zoom'], 11, ['*', k, 8], 15, ['*', k, 21], 18, ['*', k, 34]] } });
      addIconPoints({ add, sid, zr, single, from, image: imageExpr, dotColor, scale: (cfg.iconScale || 1) * (shape === 'pin' ? 1.2 : 1), shape, first: cfg.iconsFirst && cs.field ? { field: cs.field, values: cfg.iconsFirst } : null, dotScale: n > 1200 ? 0.72 : 1, badge: cfg.badge && { field: cfg.badge, font: FONT_B, color: shade(base, 0.15) } });
    } else {
      add({ id: `${sid}-pt`, type: 'circle', ...zr, paint: { 'circle-color': cs.color, 'circle-radius': ['interpolate', ['linear'], ['zoom'], 11, 3.5, 17, 7], 'circle-stroke-color': '#fff', 'circle-stroke-width': 1.5 } });
    }
  }
  // מספר תחנה מתחת לסמל (labelField בשכבת נקודות)
  if (cfg.labelField && gt === 'esriGeometryPoint') add({ id: `${sid}-num`, type: 'symbol', ...zr, layout: { 'text-field': ['to-string', ['get', cfg.labelField]], 'text-font': FONT_B, 'text-size': 12, 'text-offset': [0, 1.15], 'text-anchor': 'top', 'text-allow-overlap': ['step', ['zoom'], false, 15, true] }, paint: { 'text-color': '#14262e', 'text-halo-color': '#fff', 'text-halo-width': 2 } });
  // תוויות: רק כשהוגדר ב-config (labels) ויש שדה שם
  const nf = nameField(L.meta);
  if (cfg.labels && nf) add({ id: `${sid}-lbl`, type: 'symbol', ...zr, layout: { 'text-field': ['get', nf.name], 'text-font': FONT, 'text-size': 12, 'text-offset': gt === 'esriGeometryPoint' ? [0, 1.2] : [0, 0], 'text-anchor': gt === 'esriGeometryPoint' ? 'top' : 'center' }, paint: { 'text-color': '#14262e', 'text-halo-color': 'rgba(255,255,255,.9)', 'text-halo-width': 1.4 } });
}

function unmount(key) {
  const L = cache.get(key);
  if (!L?.ids) return;
  L.ids.forEach((id) => map.getLayer(id) && map.removeLayer(id));
  [`src-${key}`, `src-${key}-mask`, `src-${key}-around`].forEach((sid) => map.getSource(sid) && map.removeSource(sid));
  L.ids = null;
}

function nameField(meta) {
  // שם של אדם (מדווח, סוקר, עורך) אינו שם של ישות: לא משמש ככותרת, כתווית או ברשימת "קרוב אליי"
  const fields = (meta.fields || []).filter((f) => f.type !== 'esriFieldTypeOID' && f.type !== 'esriFieldTypeGlobalID' && !/inspector|reporter|surveyor|observer|creator|editor|מדווח|סוקר|בודק/i.test(`${f.name} ${f.alias || ''}`));
  return fields.find((f) => f.name === meta.displayField) || fields.find((f) => f.type === 'esriFieldTypeString' && /name|title|label|שם|heb/i.test(f.name + f.alias)) || fields.find((f) => f.type === 'esriFieldTypeString');
}

async function setLayerVisible(cfg, on) {
  const key = layerKey(cfg);
  if (on) {
    active.add(key);
    // שכבות רקע (קטגוריית צילומי אוויר) הן בלעדיות
    if (cfg.category.id === 'imagery') allLayers.filter((l) => l.category.id === 'imagery' && layerKey(l) !== key && active.has(layerKey(l))).forEach((l) => { sidebar.setChecked(layerKey(l), false); setLayerVisible(l, false); });
    if (!cache.has(key)) {
      sidebar.setStatus(key, 'טוען…');
      // שתי הדלקות במקביל (למשל מפה מוכנה) טוענות פעם אחת: אובייקט שני היה דורס את זה שכבר צויר, והשכבה לא הייתה מגיבה ללחיצה
      let data;
      try {
        let p = loading.get(key);
        if (!p) loading.set(key, (p = loadLayer(cfg).finally(() => loading.delete(key))));
        data = await p;
      } catch (e) { console.warn(cfg.title, e); sidebar.setStatus(key, `השכבה לא נטענה, אפשר להדליק אותה שוב (${String(e.message).replace(/https?:\/\/\S+/g, '').slice(0, 60)})`, true); sidebar.setChecked(key, false); active.delete(key); return; }
      if (!allLayers.includes(cfg)) return; // השכבה הוסרה בזמן הטעינה
      sidebar.setStatus(key, '');
      if (!cache.has(key)) {
        cache.set(key, data);
        if (data.kind !== 'feature') sidebar.setNoTable(key);
        else { addTableItems(ctx, sidebar, key, data, cfg); addSiblings(cfg, data); }
      }
    }
    if (cfg.category.id === 'added') autoStyle(cfg, cache.get(key)); // צבע ואייקון לפי הנושא
    const fresh = cache.get(key);
    if (cfg.opacity != null && cfg.opacity < 0.99 && !fresh.opts) fresh.opts = { opacity: Math.round(cfg.opacity * 100) / 100 };
    if (cfg.noPopup) fresh.popup = false;
    if (!active.has(key) || mounted.has(key)) return;
    await styleReady();
    if (mounted.has(key) || mounting.has(key)) return;
    mounting.add(key);
    const draw = async () => {
      const style = map.style;
      try { await mount(cfg); } catch (e) { // הרקע הוחלף באמצע הציור: מציירים שוב על הרקע החדש
        if (map.style === style && map.style._loaded) throw e;
        await styleReady(); unmount(key); await mount(cfg);
      }
    };
    try { await draw(); mounted.add(key); } catch (e) { console.error('mount', cfg.title, e); sidebar.setStatus(key, 'שגיאה בציור', true); sidebar.setChecked(key, false); active.delete(key); unmount(key); return; } finally { mounting.delete(key); }
    if (!active.has(key)) { unmount(key); mounted.delete(key); return; } // כובתה בזמן הציור
    await reapplyOptions(ctx, key);
    if (cache.get(key).kind === 'feature') addFilterTool(cfg);
    if (cfg.style !== 'places' && cfg.style !== 'contours') sidebar.setSwatch(key, ctx.legendSwatch?.(cache.get(key), cfg, cache.get(key).base || cfg.color || '#0e6b87') || '');
    refreshBig(key).catch((e) => { console.warn(e); sidebar.setStatus(key, 'שגיאה בטעינה', true); });
    syncTrees();
    if (rank(key) < -50000) { liftBasemapContours(); applyDemContours(); }
  } else {
    active.delete(key);
    if (mounted.has(key)) { const img = rank(key) < -50000; unmount(key); mounted.delete(key); if (img) applyDemContours(); clearIcons(); }
  }
  syncTrees();
  saveHash();
}

// --- חלונית מידע ----------------------------------------------------------------------
// לחיצה על תמונה בחלונית המידע: הגדלה בתוך הדף, עם מעבר בין התמונות של אותה ישות
document.addEventListener('click', (e) => {
  const hit = e.target.closest?.('.rh-pop .rh-zoom');
  if (!hit) return;
  const pop = hit.closest('.rh-pop'), all = [...pop.querySelectorAll('.rh-zoom')];
  // תמונה שכבר נטענה (blob) מוצגת כמו שהיא, כדי שגם שכבה פרטית תעבוד
  openGallery(all.map((b) => { const im = b.querySelector('img'); return { url: im.src.startsWith('blob:') ? im.src : im.dataset.src }; }), pop.querySelector('h3')?.textContent || '', all.indexOf(hit));
});

const HIDDEN = /^(objectid|fid|globalid|shape|shape__|created_|last_edited|creationdate|editdate|creator|editor|x|y)/i;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// כרטיס תצפית טבע: תמונה (כשצולמה ברישיון פתוח), שם המין, תאריך וקישור
function inatCard(cfg, p) {
  const link = /^https:\/\//.test(p.link) ? esc(p.link) : '';
  const img = /^https:\/\//.test(p.photo) ? `<button type="button" class="in-photo rh-zoom" title="${t('הגדלת התמונה')}"><img src="${esc(p.photo)}" data-src="${esc(p.photo.replace('/medium.', '/large.'))}" alt="${esc(p.name)}"></button>` : `<div class="in-nophoto">${p.hasPhoto ? 'התמונה זמינה באתר iNaturalist' : 'ללא תמונה'}</div>`;
  return `<div class="rh-pop rh-inat">${img}<div class="in-body"><h3>${esc(p.name)}</h3>${p.scientific && p.scientific !== p.name ? `<i dir="ltr">${esc(p.scientific)}</i>` : ''}
    <div class="in-tags"><span style="background:${cfg.category.color || '#0e6b87'}">${esc(cfg.title)}</span>${p.date ? `<span>${esc(p.date.split('-').reverse().join('.'))}</span>` : ''}</div>
    ${p.accuracy ? `<p>⚠ ${esc(p.accuracy)}</p>` : ''}${link ? `<a class="in-link" href="${link}" target="_blank" rel="noopener">לתצפית ב-iNaturalist</a>` : ''}${p.credit ? `<small dir="ltr">${esc(p.credit)}</small>` : ''}</div></div>`;
}
function popupHtml(cfg, L, props) {
  if (cfg.ext?.type === 'inat') return inatCard(cfg, props);
  const fields = L.meta.fields || [];
  const nf = L.kind === 'vt' ? null : nameField(L.meta); // בשכבת אריחים אין שדה שם: כל השדות בפרטים
  // popupTitle בהגדרות השכבה: כותרת מתבנית עם {שם שדה}; שדה השם עובר לשורות הפרטים
  const o = L.opts || {};
  // בחירת המשתמש בהגדרות השכבה גוברת: שדה לכותרת, ורשימת שדות לפי הסדר שנבחר
  const tf = o.popupTitle && fields.find((f) => f.name === o.popupTitle);
  const custom = tf ? String(tf.domain?.codedValues?.find((c) => c.code === props[tf.name])?.name ?? props[tf.name] ?? '')
    : t(cfg.popupTitle || '').replace(/\{([^}]+)\}/g, (_, name) => props[name] ?? '').trim();
  // הערך שלפיו הישות צבועה במפה (סוג, מצב): תגית בצבע שלו, והכותרת כשאין לישות שם
  const cs = L.cs, kindAt = cs?.uv && cs.field ? cs.uv.indexOf(String(props[cs.field])) : -1;
  const kindName = kindAt >= 0 ? t(String(cs.uvLabels[kindAt])) : '';
  const title = custom ? esc(custom) : nf && nf.name !== cs?.field && props[nf.name] ? esc(props[nf.name]) : esc(kindName || cfg.title);
  const chosen = o.popupFields ? o.popupFields.map((n) => fields.find((f) => f.name === n)).filter(Boolean) : fields;
  const rows = [];
  chosen.forEach((f) => {
    if (HIDDEN.test(f.name) || (!o.popupFields && f === nf && !custom) || f === tf) return;
    let v = props[f.name];
    if (v == null || String(v).trim() === '' || esc(String(v).trim()) === title.trim()) return; // ריק, או חוזר על הכותרת
    const label = fieldLabel({ name: f.name, alias: f.alias }, cfg);
    if (!label) return;
    const dom = f.domain?.codedValues?.find((c) => c.code === v);
    if (dom) v = dom.name;
    else if (f.type === 'esriFieldTypeDate') v = new Date(v).toLocaleDateString('he-IL');
    else if (typeof v === 'number') v = Number.isInteger(v) ? String(v) : v.toLocaleString('he-IL', { maximumFractionDigits: 2 });
    const raw = props[f.name], url = /^https?:\/\//.test(String(v));
    // שדה הסימול כבר מופיע כתגית או ככותרת
    if (kindAt >= 0 && f.name === cs.field && !o.popupFields) { rows.push({ label, text: kindName, kind: 'status', color: cs.uvColors[kindAt] }); return; }
    // שם קריא לערך: בשדה הסימול, ובשאר השדות רק כשהערך הוא מילה (קוד מספרי חוזר בשדות שונים)
    if (cfg.valueNames?.[raw] && (f.name === cs?.field || /[a-z]/i.test(raw))) v = t(cfg.valueNames[raw]);
    const kind = /^https:\/\//.test(String(v)) && IMAGE_URL.test(v) ? 'image' : url ? 'link' : f.type === 'esriFieldTypeDate' ? 'date' : typeof raw === 'number' && !dom ? 'num' : 'text';
    rows.push({ label, text: String(v).trim(), kind });
  });
  const geom = { esriGeometryPolygon: 'area', esriGeometryPolyline: 'line' }[L.meta.geometryType] || (L.kind === 'vt' && !/point/.test(L.vt.gt || '') && !L.vt.point ? 'area' : 'point');
  // "מספר נקודה: 14" מתחת לכותרת "תחנה 14" הוא חזרה, ומזהה פנימי (GUID) לא אומר דבר לקורא
  const numbers = String(title).match(/\d+/g) || [];
  return cardHtml({
    title, layer: cfg.title, rows: rows.filter((r) => !/^\{?[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\}?$/i.test(r.text) && !(r.kind === 'num' && /^מספר/.test(r.label) && numbers.includes(r.text))), geom, color: o.mode ? colorFor(L, props) || L.base : colorOfFeature(cs, props, L.base || cfg.category.color || '#0e6b87'),
    glyph: o.icon || (cfg.iconField && cfg.icons?.[props[cfg.iconField]]) || (cs?.uv && cfg.icons?.[props[cs.field]]) || (cfg.icon === 'none' ? '' : cfg.icon), marker: o.marker || cfg.marker,
    credit: cfg.itemId === BUTTERFLY_ITEM ? `${t('נתונים')}: ${t(BUTTERFLY_SOCIETY)}` : '',
  });
}
// הדגשת הישות שמוצגת בפופאפ
// geometry: צורה אחת, או רשימה של צורות (בחירה מכרטיס השכבה)
function highlight(geometry, color = '#0e6b87', pin = false) {
  const data = { type: 'FeatureCollection', features: [geometry].flat().filter(Boolean).map((g) => ({ type: 'Feature', properties: { c: color }, geometry: g })) };
  if (map.getSource('rh-hl')) map.getSource('rh-hl').setData(data);
  else {
    if (!geometry) return;
    map.addSource('rh-hl', { type: 'geojson', data });
    // הילה לבנה רחבה ומעליה קו בצבע השכבה: בולט גם על מפה וגם על תצלום אוויר
    const line = (id, paint) => map.addLayer({ id, type: 'line', source: 'rh-hl', filter: ['!=', ['geometry-type'], 'Point'], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint });
    line('rh-hl-g', { 'line-color': '#fff', 'line-width': 11, 'line-opacity': 0.85, 'line-blur': 2 });
    line('rh-hl-l', { 'line-color': ['get', 'c'], 'line-width': 4.5 });
    const ring = (id, paint) => map.addLayer({ id, type: 'circle', source: 'rh-hl', filter: ['==', ['geometry-type'], 'Point'], paint: { 'circle-opacity': 0, ...paint } });
    ring('rh-hl-q', { 'circle-radius': 19, 'circle-stroke-color': '#fff', 'circle-stroke-width': 7, 'circle-stroke-opacity': 0.8 });
    ring('rh-hl-p', { 'circle-radius': 20.5, 'circle-stroke-color': ['get', 'c'], 'circle-stroke-width': 3 });
  }
  ['rh-hl-g', 'rh-hl-l', 'rh-hl-q', 'rh-hl-p'].forEach((id) => map.getLayer(id) && map.moveLayer(id));
  // בסיכה הטבעת מקיפה את ראש הסיכה, לא את החוד שלה
  ['rh-hl-q', 'rh-hl-p'].forEach((id) => map.getLayer(id) && map.setPaintProperty(id, 'circle-translate', [0, pin ? -21 : 0]));
  liftLines(); // הקו המובלט לא מכסה נקודות
}
// פופאפ אחד לכל הישויות שנמצאות בנקודת הלחיצה, עם דפדוף ביניהן (כמו ב-Map Viewer)
let infoPopup = null;
function showPopup(lngLat, items, options) {
  infoPopup?.remove();
  // נקודה: החלון נצמד לסמל עצמו ונפתח מעליו, בלי להסתיר אותו
  const g0 = items[0].geometry, c0 = allLayers.find((l) => layerKey(l) === items[0].key);
  if (g0?.type === 'Point' && !options) {
    lngLat = g0.coordinates.slice(0, 2);
    const up = (cache.get(items[0].key)?.opts?.marker || c0?.marker) === 'pin' ? 40 : 24;
    options = { offset: { bottom: [0, -up], 'bottom-left': [10, -up + 6], 'bottom-right': [-10, -up + 6], top: [0, 24], 'top-left': [10, 20], 'top-right': [-10, 20], left: [24, 0], right: [-24, 0] } };
  }
  const popup = (infoPopup = new maplibregl.Popup({ maxWidth: '320px', className: 'rh-popup', ...options }).setLngLat(lngLat));
  let at = 0;
  const show = () => {
    const { key, props, geometry } = items[at], cfg = allLayers.find((l) => layerKey(l) === key), L = cache.get(key);
    popup.rhRoots = [];
    const c = popup.getElement()?.querySelector('.maplibregl-popup-content'); // רוחב שנקבע אוטומטית לישות הקודמת
    if (c?.dataset.auto) { delete c.dataset.auto; c.style.width = ''; c.style.maxWidth = ''; }
    popup.setHTML(popupHtml(cfg, L, props));
    fitFacts(popup.getElement()?.querySelector('.maplibregl-popup-content'));
    if (items.length > 1) {
      const nav = document.createElement('div'); nav.className = 'rh-pager';
      nav.innerHTML = `<button type="button" data-d="1" aria-label="הבא">‹</button><span>${at + 1} / ${items.length}</span><button type="button" data-d="-1" aria-label="הקודם">›</button>`;
      nav.querySelectorAll('button').forEach((b) => b.addEventListener('click', (ev) => { ev.stopPropagation(); at = (at + +b.dataset.d + items.length) % items.length; show(); }));
      popup.getElement()?.querySelector('.rh-pop')?.prepend(nav);
    }
    const host = popup.getElement()?.querySelector('.rh-pop');
    highlight(geometry, host?.style.getPropertyValue('--c') || undefined, (L.opts?.marker || cfg.marker) === 'pin');
    host?.querySelectorAll('.rc-photos:not([hidden])').forEach(countPhotos);
    const nf = nameField(L.meta);
    // שביל שמורכב מכמה ישויות עם אותו שם: אפשר לקבל חתך לכולו
    const name = nf && props[nf.name];
    if (L.kind === 'feature') featureTools(ctx, popup, popup.getElement()?.querySelector('.rh-pop'), geometry, String(name || ''), name ? L.geojson.features.filter((f) => f.properties?.[nf.name] === name && f.geometry).map((f) => f.geometry) : [],
      map.getLayer(`src-${key}-line`) ? { color: map.getPaintProperty(`src-${key}-line`, 'line-color'), properties: props } : undefined);
    addActions(ctx, host, geometry, popup.getLngLat());
    addAttachments(popup, L, props);
    addRelated(ctx, popup, L, props, (nf && props[nf.name]) || cfg.title);
  };
  popup.addTo(map);
  popup.on('close', () => { if (infoPopup === popup) { infoPopup = null; highlight(null); } });
  show();
  addPopupResize(popup);
  fitPopup(ctx, popup);
  // בנייד החלון נפתח כגיליון בתחתית המסך, ולכן מזיזים את המפה כך שהישות תישאר גלויה מעליו
  if (innerWidth <= 640) map.easeTo({ center: lngLat, offset: [0, -map.getContainer().clientHeight * 0.27], duration: 350 });
}
// שכבות עיצוב בלבד (צל, הילה, מסגרת, מרקם): לא נלחצות
const DECOR = /-(case|lbl|cn|num|mask|around\d|glow|shadow|band|pattern|mark|shine|sideA|sideB|halo-dot|halo-cl|bub)$/;
map.on('click', (e) => {
  if (window.__measuring || window.__drawing) return; // במצב מדידה לא פותחים חלון מידע
  const live = [...mounted].filter((k) => cache.get(k).kind !== 'raster' && cache.get(k).ids && cache.get(k).popup !== false);
  const ids = live.flatMap((k) => cache.get(k).ids.filter((id) => !DECOR.test(id)));
  const pad = 6;
  const hits = map.queryRenderedFeatures([[e.point.x - pad, e.point.y - pad], [e.point.x + pad, e.point.y + pad]], { layers: ids });
  // נקודות לפני קווים לפני שטחים, ובתוך כל סוג שכבה שמצוירת מעל קודמת (כדי שגבול הפארק לא יחסום את שאר השכבות)
  const layerOf = (lid) => live.find((k) => cache.get(k).ids.includes(lid));
  const rank = (h) => ({ Point: 0, MultiPoint: 0, LineString: 1, MultiLineString: 1 }[h.geometry.type] ?? 2) * 10000 - (order.get(layerOf(h.layer.id)) ?? 0);
  const tree = pickTree(e.point);
  if (!tree && hits[0]?.properties?.cluster) { map.easeTo({ center: hits[0].geometry.coordinates, zoom: map.getZoom() + 2 }); return; }
  const items = [], seen = new Set();
  const add = (key, props, shape) => {
    const L = cache.get(key), oid = L.meta.objectIdField || 'OBJECTID';
    const id = `${key}|${props[oid] ?? props.OBJECTID ?? JSON.stringify(props)}`;
    if (seen.has(id)) return;
    seen.add(id);
    // הגאומטריה המלאה מהשכבה (בתוצאות הלחיצה היא חתוכה לאריחים)
    const full = props[oid] == null ? null : L.geojson.features.find((f) => f.properties?.[oid] === props[oid]);
    items.push({ key, props, geometry: full?.geometry || shape });
  };
  // דגם תלת-ממדי שנלחץ קודם לקווים ולשטחים שמתחתיו
  if (tree) add(tree.key, tree.feature.properties, tree.feature.geometry);
  hits.filter((h) => !h.properties?.cluster).sort((a, b) => rank(a) - rank(b)).forEach((h) => { const k = layerOf(h.layer.id); if (k) add(k, h.properties, h.geometry); });
  if (items.length) {
    showPopup(e.lngLat, items);
    const { key, props } = items[0];
    document.dispatchEvent(new CustomEvent('rh-pick', { detail: { key, props } }));
  }
});

// ידיות בארבע הפינות לשינוי גודל הפופאפ. הגודל חל על תיבת התוכן עצמה (כך שסרגל הגלילה בתוכה); הפופאפ מעוגן במרכז-תחתית ולכן
// הרוחב גדל לשני הצדדים והגובה כלפי מעלה. הגודל אינו נשמר
function addPopupResize(popup) {
  popup.setMaxWidth('none');
  const root = popup.getElement(), content = root?.querySelector('.maplibregl-popup-content'); if (!content) return;
  let sz = {}; // כל פופאפ נפתח בגודל הטבעי של התוכן שלו; גרירת ידית משנה רק את הפופאפ הנוכחי
  const apply = () => { requestAnimationFrame(() => fitGrids(content)); content.style.boxSizing = 'border-box'; if (sz.w || sz.h) { content.style.maxWidth = 'none'; content.style.maxHeight = 'none'; } if (sz.w) content.style.width = Math.min(sz.w, innerWidth - 24) + 'px'; if (sz.h) content.style.height = Math.min(sz.h, Math.round(innerHeight * 0.75)) + 'px'; }; // הגודל השמור לא יחרוג מהמסך
  apply();
  // הידיות יושבות בדיוק על פינות תיבת התוכן (הפופאפ כולל גם חץ, ולכן המיקום מחושב ולא קבוע)
  const handles = [];
  const place = () => handles.forEach((h) => {
    const c = h.dataset.c;
    h.style.left = (content.offsetLeft + (c.endsWith('r') ? content.offsetWidth - 16 : 0)) + 'px';
    h.style.top = (content.offsetTop + (c.startsWith('b') ? content.offsetHeight - 16 : 0)) + 'px';
  });
  new ResizeObserver(place).observe(content);
  new MutationObserver(() => requestAnimationFrame(place)).observe(root, { attributes: true, attributeFilter: ['class'] }); // כיוון העיגון השתנה
  requestAnimationFrame(place);
  ['tl', 'tr', 'bl', 'br'].forEach((c) => {
    const h = document.createElement('div'); h.className = 'rh-resize'; h.dataset.c = c; h.title = 'גרירה להגדלה/הקטנה';
    root.appendChild(h); handles.push(h);
    h.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation();
      const x0 = e.clientX, y0 = e.clientY, w0 = content.offsetWidth, h0 = content.offsetHeight;
      const sx = c.endsWith('r') ? 1 : -1, sy = c.startsWith('t') ? -1 : 1; // כיוון הגדלה לפי הפינה
      const move = (ev) => {
        delete content.dataset.auto;
        sz = { w: Math.max(220, Math.min(innerWidth - 24, w0 + sx * (ev.clientX - x0) * 2)), h: Math.max(120, Math.min(Math.round(innerHeight * 0.75), h0 + sy * (ev.clientY - y0))) };
        apply();
      };
      const up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); };
      addEventListener('pointermove', move); addEventListener('pointerup', up);
    });
  });
}
// קבצים מצורפים לישות (attachments): תמונות כתמונות ממוזערות, שאר הקבצים כקישורים
async function addAttachments(popup, L, props) {
  if (!L.meta.hasAttachments) return;
  const oidName = L.meta.objectIdField || 'OBJECTID';
  const oid = props[oidName] ?? props.OBJECTID ?? props.FID;
  if (oid == null) return;
  const host = popup.getElement()?.querySelector('.rh-pop');
  try {
    const r = await j(`${L.url}/${L.lid}/${oid}/attachments?f=json`);
    const list = r.attachmentInfos || [];
    if (!list.length || !popup.isOpen()) return;
    const html = list.map((a) => {
      const href = `${L.url}/${L.lid}/${oid}/attachments/${a.id}`;
      return /^image\//.test(a.contentType || '')
        ? `<button type="button" class="rh-zoom" title="${t('הגדלת התמונה')}"><img class="rh-att" src="${href}" data-src="${href}" alt="${esc(a.name || '')}" loading="lazy"></button>`
        : `<a class="rh-attf" href="${href}" target="_blank" rel="noopener">${esc(a.name || 'קובץ מצורף')}</a>`;
    }).join('');
    const box = document.createElement('div'); box.className = 'rh-atts'; box.innerHTML = html;
    // קבצים של שכבה פרטית דורשים אסימון: קישורים נפתחים עם אסימון, ותמונות נטענות ב-fetch (עם אסימון אם צריך) ומוצגות מ-blob, כדי שתהיה גם שגיאה ברורה אם נכשל
    box.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => { a.href = withToken(a.href); }));
    box.querySelectorAll('img').forEach(async (im) => {
      const src = im.dataset.src; im.removeAttribute('src');
      try {
        let r = await fetch(src);
        if (!r.ok || /json|html/.test(r.headers.get('content-type') || '')) r = await fetch(withToken(src));
        if (!r.ok) throw new Error('HTTP ' + r.status);
        const blob = await r.blob();
        if (!/^image\//.test(blob.type)) throw new Error(blob.type || 'לא תמונה');
        im.src = URL.createObjectURL(blob);
      } catch (e) { im.replaceWith(Object.assign(document.createElement('small'), { textContent: `התמונה לא נטענה (${e.message})`, className: 'rh-none' })); }
    });
    addPhotos(host, [...box.querySelectorAll('.rh-zoom')]);
    fitPopup(ctx, popup); // החלון גבה: מזיזים את המפה כדי שכולו ייראה
    if (box.children.length) host?.querySelector('.rc-body')?.appendChild(box);
  } catch { /* אין הרשאה או אין קבצים */ }
}
// בזמן גרירת המפה הסמן הוא יד אוחזת, גם כשכלי שרטוט פעיל
map.on('dragstart', () => map.getContainer().classList.add('is-panning'));
map.on('dragend', () => map.getContainer().classList.remove('is-panning'));
map.on('mousemove', (e) => {
  // לא דורסים סמן של כלי פעיל (צלב, הזזת נקודה, טקסט)
  if (!['', 'pointer'].includes(map.getCanvas().style.cursor)) return;
  const ids = [...mounted].flatMap((k) => (cache.get(k).ids || []).filter((id) => !DECOR.test(id)));
  const hit = ids.length ? map.queryRenderedFeatures(e.point, { layers: ids }) : [];
  map.getCanvas().style.cursor = hit.length ? 'pointer' : '';
  hoverTip(hit, e.point);
});
map.on('mouseout', () => hoverTip([]));
map.on('movestart', () => hoverTip([]));
// שם הישות ליד הסמן, במחשב בלבד. רק לנקודות ולקווים, כדי ששטחים גדולים לא יציפו את המפה בתוויות
let tip = null;
function hoverTip(hits, at) {
  const h = matchMedia('(hover: hover)').matches && hits.find((x) => x.geometry.type !== 'Polygon' && x.geometry.type !== 'MultiPolygon');
  if (!h) { if (tip) tip.hidden = true; return; }
  if (!tip) { tip = document.createElement('div'); tip.className = 'map-tip'; map.getContainer().append(tip); }
  const key = [...mounted].find((k) => cache.get(k).ids?.includes(h.layer.id)), L = cache.get(key), p = h.properties;
  const cs = L?.cs, i = cs?.uv && cs.field ? cs.uv.indexOf(String(p[cs.field])) : -1, nf = L?.kind === 'feature' ? nameField(L.meta) : null;
  const kind = i >= 0 ? t(String(cs.uvLabels[i])) : '';
  const name = p.cluster ? `${p.point_count} ${t('נקודות')}` : (nf && nf.name !== cs?.field && p[nf.name]) || kind;
  tip.innerHTML = `${name ? `<b>${esc(String(name).slice(0, 60))}</b>` : ''}<small>${esc(t(L?.cfg?.title || ''))}</small>`;
  tip.hidden = false;
  tip.style.transform = `translate(${Math.round(at.x)}px, ${Math.round(at.y)}px) translate(-50%, calc(-100% - 16px))`;
}

// --- קווי גובה כלליים מתוך מודל הגובה (DEM), כמו במפה לעם: נוצרים בדפדפן עם maplibre-contour ---------
let demContours = true;
// מודל הגובה לקווים נלקח עד זום 12 בלבד (כ-30 מ' לפיקסל): ברזולוציה עדינה יותר יש "רעש" שיוצר סלסולים במישור
const demSource = new mlcontour.DemSource({ url: DEM.tiles[0], encoding: 'terrarium', maxzoom: 12, worker: true });
demSource.setupMaplibre(maplibregl);
// נראות קווי הגובה: ברירת המחדל לכל המשתמשים ב-config/site.json (contours), וכל משתמש יכול לשנות לעצמו בחלונית
const CONTOUR_DEFAULTS = { color: '#a9835f', colorDark: '#f6e4c0', opacity: 1, width: 1, interval: 10, labels: true, ...site.contours };
const contourStyle = { ...CONTOUR_DEFAULTS };
try { Object.assign(contourStyle, JSON.parse(localStorage.getItem('rh.contours') || '{}')); } catch {}
// לכל זום: [מרווח דק, מרווח עבה] במטרים. בזום רחוק המרווח גדל אוטומטית
const contourSteps = () => { const i = +contourStyle.interval || 10; return { 10: [i * 10, i * 50], 11: [i * 5, i * 20], 12: [Math.max(25, i * 2), Math.max(100, i * 10)], 13: [i, i * 5] }; };
// רקע של תצלום אוויר, או שכבת צילום אוויר דולקת: קווי הגובה בצבע בהיר
const onImagery = () => !!BASEMAPS.find((b) => b.id === basemapId)?.raster || [...mounted].some((k) => rank(k) < -50000);
// צבע תוויות שמות המקומות: בהיר עם הילה כהה על תצלום אוויר, כהה עם הילה בהירה על רקע בהיר
const placePaint = (img) => ({ 'text-color': img ? '#fff8e6' : '#2b2118', 'text-halo-color': img ? 'rgba(10,18,22,.85)' : 'rgba(255,255,255,.95)', 'text-halo-width': 1.7, 'text-halo-blur': 0.4 });
// עיצוב האזור שמחוץ לפארק (נשמר בדפדפן)
const updateEdges = () => mounted.forEach((k) => cache.get(k).edge?.());
function setEdge(mode) { saveEdge(mode); updateEdges(); }
edgeMenu($('#edge-opts'), setEdge);
function restylePlaces() {
  updateEdges();
  const p = placePaint(onImagery());
  mounted.forEach((k) => { const L = cache.get(k); if (L?.cfg?.style !== 'places') return; L.ids.forEach((id) => { if (map.getLayer(id)) Object.entries(p).forEach(([a, v]) => map.setPaintProperty(id, a, v)); }); });
}
function applyDemContours() {
  restylePlaces();
  ['dc-shadow', 'dc-minor', 'dc-major', 'dc-lbl'].forEach((id) => map.getLayer(id) && map.removeLayer(id));
  if (map.getSource('dc')) map.removeSource('dc');
  if (!demContours) return;
  map.addSource('dc', { type: 'vector', maxzoom: 15, tiles: [demSource.contourProtocolUrl({ thresholds: contourSteps(), elevationKey: 'ele', levelKey: 'level', contourLayer: 'contours', overzoom: 2 })] });
  const before = firstCustomId();
  // על תצלום אוויר: קו בהיר עם צל כהה דק, כדי שיבלוט
  const onImg = onImagery();
  const C = contourStyle, col = onImg ? C.colorDark : C.color;
  const above = ['>', ['get', 'ele'], 0]; // בלי קווים בגובה פני הים ומתחתיו
  const op = (v) => Math.min(1, v * C.opacity);
  const line = (id, level, opacity, w10, w16) => map.addLayer({ id, type: 'line', source: 'dc', 'source-layer': 'contours', filter: ['all', above, ['==', ['get', 'level'], level]], layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': col, 'line-opacity': op(opacity), 'line-width': ['interpolate', ['linear'], ['zoom'], 10, w10 * C.width, 16, w16 * C.width] } }, before);
  if (onImg) map.addLayer({ id: 'dc-shadow', type: 'line', source: 'dc', 'source-layer': 'contours', filter: above, paint: { 'line-color': '#000', 'line-opacity': op(0.22), 'line-blur': 0.8, 'line-width': ['interpolate', ['linear'], ['zoom'], 10, C.width, 16, 2 * C.width] } }, before);
  line('dc-minor', 0, onImg ? 0.6 : 0.5, 0.4, 0.8);
  line('dc-major', 1, onImg ? 0.8 : 0.7, 0.7, 1.3);
  if (!C.labels) return;
  map.addLayer({ id: 'dc-lbl', type: 'symbol', source: 'dc', 'source-layer': 'contours', filter: ['all', above, ['==', ['get', 'level'], 1]], layout: { 'symbol-placement': 'line', 'text-field': ['concat', ['number-format', ['get', 'ele'], {}], t(' מ׳')], 'text-font': FONT, 'text-size': 11 }, paint: { 'text-color': onImg ? C.colorDark : C.color, 'text-halo-color': onImg ? 'rgba(0,0,0,.7)' : 'rgba(255,255,255,.9)', 'text-halo-width': 1.5 } }, before);
}
// נראות קווי הגובה (בתוך תפריט ההגדרות)
(function contourPanel() {
  const wrap = $('#contour-opts');
  wrap.insertAdjacentHTML('beforeend', `<div class="ct-menu">
      <label>צבע<input type="color" data-c="color"></label>
      <label>צבע על לוויין<input type="color" data-c="colorDark"></label>
      <label>שקיפות<input type="range" min="0.2" max="1.8" step="0.1" data-c="opacity"></label>
      <label>עובי<input type="range" min="0.4" max="2.5" step="0.1" data-c="width"></label>
      <label>מרווח<select data-c="interval"><option value="5">5 מ'</option><option value="10">10 מ'</option><option value="20">20 מ'</option><option value="25">25 מ'</option><option value="50">50 מ'</option></select></label>
      <label><span>תוויות גובה</span><input type="checkbox" data-c="labels"></label>
      <button type="button" data-ct-reset>איפוס לברירת המחדל</button>
    </div>`);
  const inputs = [...wrap.querySelectorAll('[data-c]')];
  const fill = () => inputs.forEach((i) => { if (i.type === 'checkbox') i.checked = contourStyle[i.dataset.c]; else i.value = contourStyle[i.dataset.c]; });
  const save = () => { try { localStorage.setItem('rh.contours', JSON.stringify(contourStyle)); } catch {} };
  inputs.forEach((i) => i.addEventListener('change', () => {
    const k = i.dataset.c;
    contourStyle[k] = i.type === 'checkbox' ? i.checked : i.type === 'color' ? i.value : +i.value;
    save();
    if (!demContours) $('#contours-btn').click(); else applyDemContours();
  }));
  wrap.querySelector('[data-ct-reset]').addEventListener('click', () => {
    Object.assign(contourStyle, CONTOUR_DEFAULTS); try { localStorage.removeItem('rh.contours'); } catch {}
    fill(); applyDemContours();
  });
  fill();
})();
$('#contours-btn').addEventListener('click', () => {
  demContours = !demContours;
  $('#contours-btn').classList.toggle('is-on', demContours); $('#contours-btn').setAttribute('aria-pressed', demContours);
  applyDemContours();
});

// --- תלת-ממד: שטח (DEM) עם הגזמת גובה, והטיה 45° מדרום ---------------------------------------
function applyTerrain() {
  if (!map.getSource('dem')) { map.addSource('dem', DEM); map.addSource('dem-hs', DEM); }
  if (!map.getLayer('hill')) map.addLayer({ id: 'hill', type: 'hillshade', source: 'dem-hs', paint: { 'hillshade-exaggeration': 0.35, 'hillshade-shadow-color': '#40362a' } }, firstCustomId());
  map.setLayoutProperty('hill', 'visibility', mode === '3d' ? 'visible' : 'none');
  map.setTerrain(mode === '3d' ? { source: 'dem', exaggeration: exag } : null);
  applyDemContours();
  liftBasemapContours();
}
// קווי הגובה של מפת הרקע (שכבות הסגנון שמקורן ב-contours) מועלים מעל תצלומי האוויר, כדי שלא יוסתרו
function liftBasemapContours() {
  const st = map.getStyle(); if (!st?.layers || !map.getLayer('hill')) return;
  st.layers.filter((l) => l.source === 'contours' || /contour/i.test(l.id)).filter((l) => !/^dc-/.test(l.id)).forEach((l) => map.moveLayer(l.id, 'hill'));
}
function firstCustomId() {
  let best = null;
  mounted.forEach((k) => { if (rank(k) > -50000 && (!best || rank(k) < rank(best))) best = k; });
  return best ? cache.get(best).ids?.[0] : undefined;
}
function setMode(m) {
  mode = m;
  $('#mode-2d').classList.toggle('is-on', m === '2d'); $('#mode-2d').setAttribute('aria-pressed', m === '2d');
  $('#mode-3d').classList.toggle('is-on', m === '3d'); $('#mode-3d').setAttribute('aria-pressed', m === '3d');
  $('#exag').hidden = m !== '3d';
  applyTerrain();
  syncTrees();
  map.easeTo({ pitch: m === '3d' ? PITCH_3D : 0, bearing: 0, duration: 700 });
  saveHash();
}
$('#mode-2d').addEventListener('click', () => setMode('2d'));
$('#mode-3d').addEventListener('click', () => setMode('3d'));
$('#exag-range').addEventListener('input', (e) => {
  exag = +e.target.value; $('#exag-value').textContent = `×${exag}`;
  if (mode === '3d') map.setTerrain({ source: 'dem', exaggeration: exag });
});

// --- החלפת רקע: אחרי setStyle משחזרים את כל השכבות והשטח ---------------------------------------
let remounting = []; // שכבות שעדיין לא חזרו אחרי החלפת רקע
async function remountAll() {
  applyTerrain.pending = true;
  const style = map.style, lost = [];
  const keys = [...new Set([...mounted, ...remounting])].sort((a, b) => rank(a) - rank(b));
  remounting = keys;
  mounted.clear();
  keys.forEach((k) => { cache.get(k).ids = null; });
  for (const k of keys) {
    if (map.style !== style) return; // הרקע הוחלף שוב בינתיים
    if (!active.has(k) || mounted.has(k)) continue;
    // שכבה אחת שנכשלת לא עוצרת את השכבות שאחריה
    try { await mount(allLayers.find((l) => layerKey(l) === k)); mounted.add(k); await reapplyOptions(ctx, k); } catch (e) { if (map.style !== style) return; console.error('remount', k, e); unmount(k); mounted.delete(k); lost.push(k); }
  }
  remounting = [];
  lost.forEach((k) => { active.delete(k); setLayerVisible(allLayers.find((l) => layerKey(l) === k), true); }); // ניסיון נוסף, עם הודעה אם נכשל
  applyTerrain();
  syncTrees();
}
const AERIAL = ['esri-sat', 'imagery'];
async function setBasemap(id) {
  // חזרה מלוויין למפה: מכבים גם את שכבת האורתופוטו 2025, שאחרת הייתה מסתירה את המפה
  if (AERIAL.includes(basemapId) && !AERIAL.includes(id)) {
    allLayers.filter((l) => l.itemId === ORTHO_ITEM && active.has(layerKey(l))).forEach((l) => { sidebar.setChecked(layerKey(l), false); setLayerVisible(l, false); });
  }
  basemapId = id;
  const style = await basemapStyle(BASEMAPS.find((b) => b.id === id));
  map.setStyle(style, { diff: false });
  map.once('style.load', remountAll);
  buildBasemapMenu();
  saveHash();
}
// מפות רקע: לחיצה אחת על התמונה מחליפה בין הלוויין למפה האחרונה שנבחרה, והרצועה שמתחתיה פותחת את כל המפות
const BASE_TILES = [['ofm-liberty', 'מפה', 'map'], ['esri-sat', 'לוויין', 'sat'], ['he-topo', 'טופוגרפית', 'topo'], ['outdoor', 'שטח', 'outdoor']];
const lastBase = { map: 'ofm-liberty', sat: 'esri-sat' }; // הבחירה האחרונה בכל סוג, כדי שההחלפה תחזור אליה
function buildBasemapMenu() {
  const btn = $('#bm-swap'), menu = $('#bm-menu');
  // הכפתור מראה לאן עוברים: תמונה ושם של הרקע השני
  const isSat = AERIAL.includes(basemapId);
  lastBase[isSat ? 'sat' : 'map'] = basemapId;
  const target = lastBase[isSat ? 'map' : 'sat'], tile = BASE_TILES.find(([id]) => id === target);
  btn.dataset.base = target;
  btn.style.backgroundImage = `url(assets/bm/${isSat ? tile?.[2] || 'map' : 'sat'}.jpg)`;
  btn.firstElementChild.textContent = t(isSat ? tile?.[1] || 'מפה' : 'לוויין');
  btn.title = isSat ? t('מעבר למפה') : t('מעבר ללוויין'); btn.setAttribute('aria-label', btn.title);
  if (!menu.childElementCount) {
    const item = (id, title, img) => {
      const b = document.createElement('button'); b.type = 'button'; b.dataset.base = id; b.className = img ? 'bm-tile' : 'bm-item';
      if (img) b.innerHTML = `<img src="assets/bm/${img}.jpg" alt="">`;
      b.append(title);
      b.addEventListener('click', () => setBasemap(id));
      return b;
    };
    const tiles = document.createElement('div'); tiles.className = 'bm-tiles';
    tiles.append(...BASE_TILES.map((x) => item(...x)));
    const more = document.createElement('details'); more.className = 'bm-more';
    more.innerHTML = '<summary>עוד מפות רקע</summary>';
    more.append(...BASEMAPS.filter((b) => !BASE_TILES.some(([id]) => id === b.id)).map((b) => item(b.id, b.title)));
    menu.append(tiles, more);
  }
  menu.querySelectorAll('[data-base]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.base === basemapId)));
}
function closeMenus() { document.querySelectorAll('.menu').forEach((m) => { m.hidden = true; }); document.querySelectorAll('[aria-haspopup]').forEach((b) => b.setAttribute('aria-expanded', 'false')); }
function bindMenu(btn, menu) {
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    const open = menu.hidden;
    closeMenus();
    menu.hidden = !open; btn.setAttribute('aria-expanded', String(open));
    if (open) { shell.classList.remove('sidebar-open'); syncToggle(); }
  });
  menu.addEventListener('click', (e) => e.stopPropagation());
}
document.addEventListener('click', closeMenus);
$('#bm-swap').addEventListener('click', () => setBasemap($('#bm-swap').dataset.base));
bindMenu($('#bm-btn'), $('#bm-menu'));
bindMenu($('#settings-btn'), $('#settings-menu'));

// הקשר משותף למודולים של אפשרויות שכבה והדפסה
const ctx = { setEdge, j, map, cache, mounted, allLayers, layerKey, ensurePin, fieldLabel, nameField, getBasemap: () => BASEMAPS.find((b) => b.id === basemapId), getMode: () => mode, getBearing: () => map.getBearing() };
// מצייר מחדש שכבה (למשל אחרי החלפת אייקון)
ctx.remount = async (key) => {
  const cfg = allLayers.find((l) => layerKey(l) === key);
  if (!mounted.has(key)) return;
  unmount(key); mounted.delete(key);
  await mount(cfg); mounted.add(key);
  await reapplyOptions(ctx, key);
  syncTrees();
};
ctx.syncTrees = syncTrees;
// לטבלה ולסינון: פופאפ והדגשה של ישות שנבחרה
Object.assign(ctx, { showPopup, highlight, closePopup: () => infoPopup?.remove() });
ctx.refreshBig = refreshBig;
// שאילתה לשכבה כפי שהיא מוצגת באטלס (כולל חיתוך לאזור)
ctx.queryLayer = (cfg, L, params) => j(`${L.url}/${L.lid}/query?${new URLSearchParams({ ...(cfg.clip ? envelope(cfg.clip) : {}), ...params, f: 'json' })}`);
ctx.getMode = () => mode;
ctx.setMode = (m) => { if (m !== mode) setMode(m); };
ctx.restack = restack;
// מציג ישויות נבחרות של שכבה על המפה: מדליק אותה, מתקרב אליהן ומדגיש. ישות אחת נפתחת בחלון המידע
ctx.showFeatures = async (cfg, oids) => {
  await ctx.turnOn(cfg);
  const key = layerKey(cfg), L = cache.get(key), id = L.meta.objectIdField || 'OBJECTID', want = new Set(oids);
  const found = L.geojson.features.filter((f) => f.geometry && want.has(f.properties[id] ?? f.properties.OBJECTID));
  if (!found.length) return;
  infoPopup?.remove();
  const box = new maplibregl.LngLatBounds(), each = (c) => (Array.isArray(c[0]) ? c.forEach(each) : box.extend(c.slice(0, 2)));
  found.forEach((f) => each(f.geometry.coordinates));
  const side = document.querySelector('.sidebar-open #sidebar, #sidebar')?.offsetWidth || 0;
  map.fitBounds(box, { padding: innerWidth > 900 ? { top: 90, bottom: 90, left: 90, right: Math.min(side + 90, innerWidth * 0.45) } : 60, maxZoom: found.length > 1 ? 16.5 : 17, duration: 900 });
  map.once('moveend', () => {
    if (found.length === 1) showPopup(box.getCenter(), [{ key, props: found[0].properties, geometry: found[0].geometry }]);
    else { highlight(found.map((f) => f.geometry), L.base, (L.opts?.marker || cfg.marker) === 'pin'); map.once('click', () => { if (!infoPopup) highlight(null); }); }
  });
};
// שם של ישות כמו בכותרת חלון המידע שלה
ctx.titleOf = (cfg, L, props) => { const nf = nameField(L.meta); return t(cfg.popupTitle || '').replace(/\{([^}]+)\}/g, (_, n) => props[n] ?? '').trim() || String((nf && props[nf.name]) ?? '').trim(); };
// טעינת נתוני שכבה (גם כשהיא כבויה): לכלי הניתוח
// הדלקת שכבה מתוך כלי (אם כבויה): מסומנת גם ברשימת השכבות
ctx.isOn = (cfg) => active.has(layerKey(cfg));
ctx.turnOff = async (cfg) => { sidebar.setChecked(layerKey(cfg), false); await setLayerVisible(cfg, false); };
ctx.zoomToLayer = (cfg) => zoomToLayer(layerKey(cfg), cfg);
ctx.turnOn = async (cfg) => { const key = layerKey(cfg); if (mounted.has(key)) return; sidebar.setChecked(key, true); await setLayerVisible(cfg, true); };
ctx.load = async (cfg) => { const key = layerKey(cfg); if (!cache.has(key)) cache.set(key, await loadLayer(cfg)); return cache.get(key); };
// רקע כהה (תצלום לוויין/אוויר או מפת לילה): משמש את ההדפסה לבחירת צבע קווי הגריד
ctx.isDarkBackground = () => ['esri-sat', 'imagery', 'he-dark', 'he-night', 'esri-dgray'].includes(basemapId) || [...mounted].some((k) => rank(k) < -50000);
ctx.colorFor = (key, props) => colorFor(cache.get(key), props);
initTrees(ctx);
window.__rh.debugTree = debugTree;
window.__rh.ctx = ctx;

// כפתור הסינון ליד השכבה ברשימה, ושורת "מוצגים X מתוך Y" כשהסינון פעיל
function addFilterTool(cfg) {
  const key = layerKey(cfg);
  sidebar.addFilter(key, (panel) => filterPanel(ctx, cfg, panel), () => clearFilter(ctx, cfg));
}
document.addEventListener('rh-filter', ({ detail: { key } }) => {
  const L = cache.get(key);
  if (L) sidebar.setFiltered(key, isFiltered(L) ? [shownCount(L), totalCount(L)] : null);
});

// --- סרגל צד ------------------------------------------------------------------------------
const shell = $('.map-shell');
const sidebar = buildSidebar($('#sidebar-body'), categories, { onPreset: (cat, sub) => runPreset(cat, sub), onRemove: (cfg) => ctx.removeUserLayer(cfg), onReorder: (c, keys) => ctx.reorderUserLayers(c, keys), onToggle: (cfg, on) => toggleLayer(allLayers.find((l) => layerKey(l) === layerKey(cfg)), on), onGroup: (cfgs, on) => toggleGroup(cfgs.map((c) => allLayers.find((l) => layerKey(l) === layerKey(c))), on), onOptions: (cfg, root) => buildOptions(ctx, cfg, root), onAction: (cfg, name) => layerAction(allLayers.find((l) => layerKey(l) === layerKey(cfg)), name), onInfo: (cfg) => showLayerInfo(ctx, allLayers.find((l) => layerKey(l) === layerKey(cfg))), initialOn: active });
buildBasemapMenu();
const syncToggle = () => $('#sidebar-toggle').classList.toggle('is-on', shell.classList.contains('sidebar-open'));
$('#sidebar-toggle').addEventListener('click', () => { shell.classList.toggle('sidebar-open'); syncToggle(); });
// בטלפון: הקטנת הרשימה כדי לראות את המפה, והגדלה בחזרה
$('#sheet-size').addEventListener('click', (e) => { e.target.textContent = $('#sidebar').classList.toggle('is-peek') ? 'הגדלת הרשימה' : 'הצגת המפה'; });
$('#sidebar-close').addEventListener('click', () => { shell.classList.remove('sidebar-open'); syncToggle(); });
if (innerWidth > 760) shell.classList.add('sidebar-open');
if (!state.center) goHome();
syncToggle();
$('#clear-layers').addEventListener('click', () => {
  setPreset(null);
  allLayers.filter((l) => active.has(layerKey(l))).forEach((l) => { sidebar.setChecked(layerKey(l), false); setLayerVisible(l, false); });
});

function saveHash() {
  const c = map.getCenter();
  writeHash({ zoom: toEsri(map.getZoom()), center: [c.lng, c.lat], layers: [...active], mode, basemap: basemapId === DEFAULT_BASE ? null : basemapId, defaultMode });
  try { sessionStorage.setItem('rh.map', location.hash); } catch { /* אחסון חסום */ }
}
map.on('moveend', saveHash);

// --- מפה מוכנה: מחליפה את השכבות הדולקות בשכבות של הקטגוריה ומתמקדת באזור שלה. לחיצה נוספת מחזירה לברירת המחדל --
let preset = null; // { cat, sub } של המפה שנבחרה
// מדליק בדיוק את הרשימה (מכבה את כל השאר) ומזיז את המצלמה
async function showLayers(list, view) {
  const keys = new Set(list.map(layerKey));
  if (innerWidth <= 760) { shell.classList.remove('sidebar-open'); syncToggle(); } // בטלפון: שרואים את המפה
  moveTo(view);
  allLayers.filter((l) => active.has(layerKey(l)) && !keys.has(layerKey(l))).forEach((l) => { sidebar.setChecked(layerKey(l), false); setLayerVisible(l, false); });
  list.forEach((l) => sidebar.setChecked(layerKey(l), true));
  await Promise.all(list.map((l) => setLayerVisible(l, true)));
}
// בתלת-ממד גובה מרכז המפה לא תמיד מתעדכן אחרי תנועה, ואז המבט שנבחר זז. כשהשטח נטען מתקנים פעם אחת,
// ורק אם המשתמש לא הזיז את המפה בינתיים
function settleView(camera) {
  let touched = false;
  const stop = (e) => { if (e.originalEvent) touched = true; };
  map.on('movestart', stop);
  const apply = () => {
    if (map.isMoving()) { map.once('moveend', () => map.once('idle', apply)); return; }
    map.off('movestart', stop);
    if (touched || !map.terrain) return;
    map.transform.elevation = map.terrain.getElevationForLngLatZoom(map.transform.center, map.transform.tileZoom);
    map.jumpTo(camera);
  };
  map.once('idle', apply);
  map.triggerRepaint();
}
// מזיז את המצלמה אל המבט של מפה מוכנה (בלי view: אל מבט הפתיחה של האתר)
function moveTo(view) {
  // view.screen = גודל המפה (פיקסלים) שבו נבחר המבט: במסך קטן יותר מתרחקים כדי לראות אותו אזור,
  // ומזיזים כך שחלונית השכבות (side) לא תסתיר אותו
  const box = document.querySelector('.map-area').getBoundingClientRect(), panel = document.querySelector('#sidebar').getBoundingClientRect();
  const [w, h] = view?.screen || [];
  const side = panel.width && panel.width < box.width / 2 && panel.left > box.left + box.width / 2 ? box.right - panel.left : 0;
  const across = box.width < 760 ? box.width / (w * 0.75) : (box.width - side) / (w - side); // בטלפון מותר לחתוך מעט את הצדדים
  const scale = w ? Math.max(0.18, Math.min(1.4, across, box.height / h)) : 1;
  const zoom = toGl(view?.zoom || homeZoom()) + Math.log2(scale);
  let center = view?.center || site.map.center;
  if (w) center = [center[0] + (side / 2) * Math.max(0, 1 - scale) * 360 / (512 * 2 ** zoom), center[1]];
  const camera = { center, zoom, bearing: view?.bearing || 0, pitch: mode === '3d' ? view?.pitch ?? PITCH_3D : 0 };
  map.easeTo(camera);
  if (view?.pitch) settleView(camera);
}
const listOf = (cat, sub) => presetLayers(sub ? { ...cat, map: sub.map } : cat, categories).map((l) => allLayers.find((a) => layerKey(a) === layerKey(l))).filter(Boolean);
function setPreset(p) { preset = p; sidebar.markPreset(p?.cat.id, p?.sub?.title); }
async function runPreset(cat, sub) { // sub – מפה נושאית בתוך הקטגוריה (cat.maps)
  // לחיצה על מה שכבר מסומן מכבה: כפתור של קטגוריה מסומן גם כשנבחרה מפה נושאית שלה
  if (preset && preset.cat.id === cat.id && (!sub || preset.sub?.title === sub.title)) {
    setPreset(null);
    await showLayers(allLayers.filter((l) => l.visible && !l.alwaysOn));
    return;
  }
  setPreset({ cat, sub });
  sidebar.showTab('on'); // רואים מיד אילו שכבות המפה הדליקה
  await showLayers(listOf(cat, sub), (sub || cat).view);
}
// קישור מדף הבית או קישור משותף: אם השכבות הן בדיוק של מפה מוכנה, מסמנים אותה
function markFromLayers() {
  const same = (list) => list.length === active.size && list.every((l) => active.has(layerKey(l)));
  for (const cat of categories) for (const sub of [undefined, ...(cat.maps || [])]) if (same(listOf(cat, sub))) return setPreset({ cat, sub });
}

// --- פתיחה: שטח + שכבות התחלתיות ------------------------------------------------------------------
// לא מחכים ל-'load': אריחים ריקים של Esri מדווחים שגיאה ועלולים למנוע אותו. מספיק שהסגנון נטען.
await styleReady();
$('#exag').hidden = mode !== '3d';
$('#mode-2d').classList.toggle('is-on', mode === '2d'); $('#mode-3d').classList.toggle('is-on', mode === '3d');
applyTerrain();
active.forEach((k) => sidebar.setChecked(k, true));
markFromLayers();
// הגעה מקישור למפה מוכנה שיש לה מבט מוגדר (כמו מדף הבית): אותה זווית כמו בלחיצה על הכפתור
const linked = preset && (preset.sub || preset.cat).view;
if (linked?.pitch && state.center && Math.hypot(state.center[0] - linked.center[0], state.center[1] - linked.center[1]) < 1e-4) moveTo(linked);
// נכנסו מקישור עם שכבות, או שהמפה שונה מברירת המחדל: מתחילים ברשימת מה שדולק
if (preset || [...active].sort().join() !== allLayers.filter((l) => l.visible && !l.alwaysOn).map(layerKey).sort().join()) sidebar.openCategoryOf();
await Promise.all([...active].map((k) => { const cfg = allLayers.find((l) => layerKey(l) === k); return cfg && setLayerVisible(cfg, true); }));

// --- איפוס המפה למצב ההתחלתי: שכבות, מפת רקע, תצוגה, מצלמה וכלים ---------------------------------
const initialActive = new Set(allLayers.filter((l) => l.visible && !l.alwaysOn).map(layerKey));
$('#reset-btn').addEventListener('click', async () => {
  closeMenus();
  setPreset(null);
  document.querySelectorAll('.tbl-tab button').forEach((b) => b.click()); // סוגר את כל לשוניות הטבלאות
  document.querySelector('#measure-menu [data-m=off]')?.click();
  for (const l of allLayers) {
    const k = layerKey(l), L = cache.get(k);
    if (L) { L.opts = {}; L.popup = true; }
    const want = initialActive.has(k);
    if (active.has(k) !== want || (want && L)) { sidebar.setChecked(k, want); await setLayerVisible(l, false); if (want) await setLayerVisible(l, true); }
  }
  goHome();
  if (basemapId !== DEFAULT_BASE) { await setBasemap(DEFAULT_BASE); await new Promise((r) => setTimeout(r, 300)); await styleReady(); }
  exag = 1.5; $('#exag-range').value = exag; $('#exag-value').textContent = `×${exag}`;
  demContours = true; $('#contours-btn').classList.add('is-on'); $('#contours-btn').setAttribute('aria-pressed', 'true');
  mode = defaultMode; setMode(mode);
  goHome();
  document.querySelectorAll('.maplibregl-popup').forEach((e) => e.remove());
  saveHash();
});

// --- חיפוש מקום: לפי שכבת "שמות מקומות" (נטענת בפעם הראשונה שמקלידים) -------------------------------
const PLACES = allLayers.find((l) => l.itemId === '5202092f95ba4466ac26e88a54dd196c');
let placesP;
const placeInput = $('#place-search'), placeList = $('#place-results');
placeInput.addEventListener('input', async () => {
  const q = placeInput.value.trim().toLowerCase();
  placeList.innerHTML = '';
  if (q.length < 2 || !PLACES) { placeList.hidden = true; return; }
  placesP ||= loadLayer(PLACES).catch(() => null);
  const L = await placesP; if (!L) return;
  const nf = nameField(L.meta);
  const find = (t) => L.geojson.features.filter((f) => f.geometry && String(f.properties?.[nf.name] ?? '').toLowerCase().includes(t)).slice(0, 8);
  let hits = find(q);
  if (!hits.length && altQuery(q)) hits = find(altQuery(q)); // הוקלד בפריסה הלא נכונה
  hits.forEach((f) => {
    const li = document.createElement('li');
    li.textContent = f.properties[nf.name];
    li.addEventListener('click', () => {
      placeList.hidden = true; placeInput.value = f.properties[nf.name];
      const c = f.geometry.type === 'Point' ? f.geometry.coordinates : f.geometry.coordinates.flat(3).slice(0, 2);
      map.flyTo({ center: c, zoom: Math.max(map.getZoom(), 16.5) });
      new maplibregl.Popup({ closeButton: true }).setLngLat(c).setHTML(`<div class="rh-pop"><h3>${esc(f.properties[nf.name])}</h3></div>`).addTo(map);
    });
    placeList.appendChild(li);
  });
  placeList.hidden = hits.length === 0;
});
document.addEventListener('click', (e) => { if (!e.target.closest('.gl-search')) placeList.hidden = true; });

// שכבות שנוספו בזמן ריצה (חיפוש ב-ArcGIS Online / שכבות הארגון אחרי כניסה)
ctx.sidebar = sidebar;
ctx.addUserLayer = async (catId, item, turnOn) => {
  const cat = USER_CATS[catId] || categories.find((c) => c.id === catId);
  sidebar.addCategory(cat);
  if (catId !== 'webmap' && allLayers.some((l) => l.itemId === item.id && l.category.id !== 'webmap')) return;
  // בקטגוריה קבועה (סקר 2025) שם הקטגוריה כבר אומר את זה, ולכן מורידים את הסיומת מהכותרת
  const title = USER_CATS[catId] ? item.title : item.title.replace(/ – סקר פוטוגרמטרי 2025$/, '');
  const cfg = { title, itemId: item.id, download: false, category: cat, idxInCat: cat.layers.length, user: true, ...(item.ext ? { ext: item.ext, clip: item.clip } : {}), ...item.extra };
  cfg.spec = { cat: catId, item }; // ל"המפה שלי": איך להוסיף את השכבה מחדש
  cat.layers.push(cfg); allLayers.push(cfg); order.set(layerKey(cfg), cfg.rank ?? 1000 + allLayers.length);
  sidebar.addLayer(catId, cfg);
  document.dispatchEvent(new Event('rh:layer-added'));
  if (!turnOn && active.has(layerKey(cfg))) await setLayerVisible(cfg, true); // נשמר בכתובת מקודם: טוענים גם בפועל
  if (turnOn) {
    const key = layerKey(cfg);
    sidebar.setChecked(key, true); sidebar.openCategory(catId); await setLayerVisible(cfg, true);
    if (item.noZoom) return; // למשל שרטוט של המשתמש: נשארים איפה שהוא
    zoomToLayer(key, cfg);
  }
};
// קפיצה לשכבה שהודלקה (היא עלולה להיות מחוץ לתצוגה הנוכחית); שכבה בלי ישויות מסומנת
function zoomToLayer(key, cfg) {
  const L = cache.get(key); if (!L) return;
  // שכבת אריחים נטענת רק מזום מסוים: מתקרבים אליו
  if (L.kind === 'vt') { if (map.getZoom() < (cfg.ext.minzoom || 10)) map.easeTo({ center: [34.945, 32.553], zoom: (cfg.ext.minzoom || 10) + 0.2 }); return; }
  if (cfg.ext?.url.includes('tiles.arcgis.com')) { map.easeTo({ center: [34.945, 32.553], zoom: 12 }); return; } // תשריט ארצי: נשארים באזור הפארק
  // שכבה ארצית או בלי גבולות ידועים: נשארים באזור הפארק, בזום שבו היא נראית
  if (L.kind === 'raster' && (!L.bounds || (cfg.ext && !cfg.clip && cfg.ext.minzoom))) { map.easeTo({ center: [34.945, 32.553], zoom: Math.max((cfg.ext?.minzoom || 12) + 2, 14) }); return; }
  if (L.kind === 'raster') { if (L.bounds) map.fitBounds([[L.bounds[0], L.bounds[1]], [L.bounds[2], L.bounds[3]]], { padding: 40, maxZoom: 17 }); return; }
  if (L.big && !L.loaded) { if (map.getZoom() < 14) map.easeTo({ center: [34.945, 32.553], zoom: 14 }); return; } // שכבה כבדה: מתקרבים לפארק
  const b = new maplibregl.LngLatBounds();
  const walk = (c) => (typeof c[0] === 'number' ? b.extend(c) : c.forEach(walk));
  L.geojson.features.forEach((f) => f.geometry && walk(f.geometry.coordinates));
  if (b.isEmpty()) sidebar.setStatus(key, 'אין ישויות בשכבה', true); else map.fitBounds(b, { padding: 60, maxZoom: 17 });
}
// הפעולות המהירות ברשימת השכבות
function layerAction(cfg, name) {
  const key = layerKey(cfg), L = cache.get(key); if (!L) return; // עדיין בטעינה
  if (name === 'zoom') zoomToLayer(key, cfg);
  else if (name === 'table' && L.kind === 'feature') showTable(ctx, cfg, L);
}
// הדלקה מרשימת השכבות: מתקרבים לשכבה, ואם יש בה כמה צבעים נפתח המקרא (פעם אחת)
async function toggleLayer(cfg, on) {
  const key = layerKey(cfg);
  await setLayerVisible(cfg, on);
  if (!on || !active.has(key)) return;
  // רקע, קווי גובה, שמות מקומות וגבול הפארק לא מזיזים את המפה
  if (cfg.category.id !== 'imagery' && !['contours', 'places'].includes(cfg.style) && cfg.itemId !== BORDER_ID && !cfg.alwaysOn) zoomToLayer(key, cfg);
  if (cache.get(key)?.legend?.length > 1) ctx.autoLegend?.();
}
// מתג קבוצה: כל השכבות יחד, והתקרבות אחת לכולן
async function toggleGroup(list, on) {
  await Promise.all(list.map((cfg) => setLayerVisible(cfg, on)));
  if (!on) return;
  const shown = list.filter((cfg) => active.has(layerKey(cfg)));
  const b = new maplibregl.LngLatBounds();
  const walk = (c) => (typeof c[0] === 'number' ? b.extend(c) : c.forEach(walk));
  shown.forEach((cfg) => { const L = cache.get(layerKey(cfg)); if (L?.kind === 'feature' && !L.big) L.geojson.features.forEach((f) => f.geometry && walk(f.geometry.coordinates)); });
  if (!b.isEmpty()) map.fitBounds(b, { padding: 60, maxZoom: 17 }); else if (shown[0]) zoomToLayer(layerKey(shown[0]), shown[0]);
  if (shown.some((cfg) => cache.get(layerKey(cfg))?.legend?.length > 1)) ctx.autoLegend?.();
}
// שירות עם כמה שכבות: מוסיפים לרשימה (כבויות) גם את שאר שכבות השירות, לפי הסדר בפריט (שכבה 0 ראשונה ומצוירת למעלה)
function addSiblings(cfg, L) {
  const all = L.siblings || []; if (!all.length) return;
  L.siblings = [];
  const itemTitle = cfg.title, base = order.get(layerKey(cfg)) || 1000;
  const keys = all.map((sb, i) => {
    let c = cfg;
    if (sb.id !== L.lid) {
      c = { title: `${itemTitle} – ${sb.name}`, itemId: cfg.itemId, layerId: sb.id, download: false, category: cfg.category, idxInCat: cfg.category.layers.length, user: true };
      if (!allLayers.some((l) => layerKey(l) === layerKey(c))) { cfg.category.layers.push(c); allLayers.push(c); sidebar.addLayer(cfg.category.id, c); }
    } else { c.title = `${itemTitle} – ${sb.name}`; sidebar.setTitle(layerKey(c), c.title); }
    order.set(layerKey(c), base + (all.length - i) / (all.length + 1));
    return layerKey(c);
  });
  sidebar.arrange(keys);
  // כמו ב-Map Viewer: הוספת פריט מדליקה את כל שכבותיו (לפי ברירת המחדל שלהן). מפתח שנשמר בכתובת מקודם נטען גם הוא, כדי שלא יופיע מסומן בלי להופיע במפה
  const parentOn = active.has(layerKey(cfg));
  all.forEach((sb, i) => {
    const key = keys[i], c = allLayers.find((l) => layerKey(l) === key);
    if (key === layerKey(cfg) || !(active.has(key) || (parentOn && sb.visible))) return;
    sidebar.setChecked(key, true); setLayerVisible(c, true);
  });
}
// פתיחת מפה מהאונליין: כל השכבות האחרות נכבות, ונדלקות שכבות המפה כפי שנשמרו בה
ctx.openWebMap = async (item, { layers, groups = [], bounds }) => {
  ctx.removeUserLayers(['webmap']);
  setPreset(null);
  allLayers.filter((l) => active.has(layerKey(l))).forEach((l) => { sidebar.setChecked(layerKey(l), false); setLayerVisible(l, false); });
  USER_CATS.webmap.title = `${t('מפה')}: ${item.title}`;
  sidebar.setGroups(groups);
  ctx.webmapInfo = { title: USER_CATS.webmap.title, groups };
  // ברשימה השכבה העליונה במפה מופיעה ראשונה, כמו באונליין
  const list = layers.map((l, i) => ({ ...l, i })).reverse();
  for (const l of list) {
    await ctx.addUserLayer('webmap', { id: l.itemId || `wm-${item.id}-${l.wmId}`, title: l.title, ext: { ...l.ext, priv: true },
      extra: { id: `wm-${item.id.slice(0, 8)}-${l.wmId}`.replace(/[^\w-]/g, '-'), where: l.where, renderer: l.renderer, fieldNames: l.labels, rank: 1000 + l.i, noPopup: l.noPopup, opacity: l.opacity, group: l.group } }, false);
  }
  sidebar.openCategory('webmap');
  // בראש הרשימה, כדי שיראו מיד את שכבות המפה שנפתחה
  const group = document.querySelector('#sidebar-body details[data-cat="webmap"]');
  if (group) { group.parentNode.prepend(group); setTimeout(() => group.scrollIntoView({ block: 'nearest' }), 100); }
  if (!bounds && item.extent?.length === 2) bounds = item.extent; // אין תצוגה שמורה: לפי תחום המפה
  if (bounds) map.fitBounds(bounds, { padding: 40, maxZoom: 18, duration: 600 });
  await Promise.all(USER_CATS.webmap.layers.map(async (cfg, n) => {
    if (!list[n].visible) return;
    sidebar.setChecked(layerKey(cfg), true);
    if (sidebar.groupsOn(layerKey(cfg))) await setLayerVisible(cfg, true); // שכבה בקבוצה כבויה נשארת מוסתרת
  }));
};
// שכבות שהמשתמש הוסיף (ידנית או ממפה מהאונליין), לשמירה ב"המפה שלי" ולהחזרה שלהן
ctx.userLayers = () => allLayers.filter((l) => l.spec && ['added', 'webmap'].includes(l.spec.cat)).map((l) => ({
  ...l.spec, item: { ...l.spec.item, extra: { ...l.spec.item.extra, rank: order.get(layerKey(l)) } },
  on: active.has(layerKey(l)),
  // שירות עם כמה שכבות: אם אחת האחרות דולקת, צריך לטעון את הראשית כדי שיופיעו
  siblingOn: allLayers.some((s) => s !== l && s.itemId === l.itemId && s.category === l.category && active.has(layerKey(s))),
}));
ctx.restoreUserLayers = async (list, webmap) => {
  if (webmap && list.some((x) => x.cat === 'webmap')) { ctx.webmapInfo = webmap; USER_CATS.webmap.title = webmap.title; sidebar.setGroups(webmap.groups); }
  await Promise.all(list.map(async ({ cat, item, on, siblingOn }) => {
    await ctx.addUserLayer(cat, item, false);
    const cfg = allLayers.find((l) => l.itemId === item.id && l.category.id === cat);
    if (!cfg) return;
    const key = layerKey(cfg);
    if (on) { sidebar.setChecked(key, true); await setLayerVisible(cfg, true); }
    else if (siblingOn) { await setLayerVisible(cfg, true); setLayerVisible(cfg, false); }
  }));
};
ctx.removeUserLayer = (cfg) => {
  const key = layerKey(cfg);
  setLayerVisible(cfg, false); sidebar.removeLayer(key);
  allLayers.splice(allLayers.indexOf(allLayers.find((l) => layerKey(l) === key)), 1);
  cfg.category.layers.splice(cfg.category.layers.indexOf(cfg), 1);
  cache.delete(key); order.delete(key); saveHash();
  document.dispatchEvent(new Event('rh:layer-removed'));
};
// הסרת כל השכבות שנוספו מאותו פריט (שירות עם כמה שכבות)
ctx.removeItem = (itemId) => allLayers.filter((l) => l.itemId === itemId && l.category.id === 'added').forEach((l) => ctx.removeUserLayer(l));
// שינוי סדר שכבות של משתמש בגרירה: העליונה ברשימה מצוירת מעל (כמו ב-ArcGIS Online)
ctx.reorderUserLayers = async (catId, keys) => {
  keys.forEach((k, i) => order.set(k, 1000 + (keys.length - i)));
  const mk = keys.filter((k) => mounted.has(k));
  mk.forEach((k) => { unmount(k); mounted.delete(k); });
  for (const k of mk.sort((a, b) => rank(a) - rank(b))) { await mount(allLayers.find((l) => layerKey(l) === k)); mounted.add(k); await reapplyOptions(ctx, k); }
  syncTrees();
};
ctx.removeUserLayers = (catIds) => catIds.forEach((c) => {
  allLayers.filter((l) => l.category.id === c).forEach((l) => { setLayerVisible(l, false); allLayers.splice(allLayers.indexOf(l), 1); });
  USER_CATS[c].layers.length = 0; sidebar.removeCategory(c);
});
// שכבות שנוספו אחרי כניסה לתוך קטגוריה קבועה (שכבות הארגון של סקר 2025): מוסרות ביציאה
ctx.removeSignedInLayers = (catId) => allLayers.filter((l) => l.category.id === catId && l.user).forEach((l) => ctx.removeUserLayer(l));
ctx.loadLayer = loadLayer;
ctx.rasterSource = rasterSource;
ctx.getPlaces = async () => { if (!PLACES) return []; placesP ||= loadLayer(PLACES).catch(() => null); return (await placesP)?.geojson.features || []; }; ctx.saveHash = saveHash;
initAccount(ctx);
initTools(ctx);
initCompare(ctx);
initToolbox(ctx); // ראשון: כלים אחרים מוסיפים את כפתוריהם אחרי שלו
initAnalysis(ctx);
initRemote(ctx);
initTrailProfile(ctx);
initSight(ctx);
initExplore(ctx);
if (startTool === 'now') ctx.openNature();
initWeather(ctx);
  ctx.mode = () => mode;
  initSky(ctx);
  initWxMap(ctx);
  initCad(ctx);
initReport(ctx);
initTrip(ctx);
initLidar(ctx);
initField(ctx, site);
if (startTool === 'field') ctx.openField();
initHydro(ctx);
initMeasure(ctx);
arrangeToolsMenu(ctx);
initPrint(ctx);
initMyMap(ctx, myMap);
initCoords(ctx);
$('.toolbar').append($('#settings'), $('#reset-btn')); // הגדרות ואיפוס בתחתית סרגל הכלים (אחרי הכפתורים שנוספו ע"י המודולים)
