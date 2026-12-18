import { loadConfig, layerKey } from './config.js';
import { renderLayout } from './layout.js';
import { buildSidebar } from './sidebar.js';
import { readHash, writeHash } from './urlstate.js';
import { applyDefaultStyle } from './style.js';
import { buildLayerOptions } from './layer-options.js';

const { site, categories } = await loadConfig();
renderLayout('map', site, { footer: false });

const [esriConfig, Layer, FeatureLayer, LayerSearchSource, WebMap, Basemap, VectorTileLayer, TileLayer] = await $arcgis.import([
  '@arcgis/core/config.js',
  '@arcgis/core/layers/Layer.js',
  '@arcgis/core/layers/FeatureLayer.js',
  '@arcgis/core/widgets/Search/LayerSearchSource.js',
  '@arcgis/core/WebMap.js',
  '@arcgis/core/Basemap.js',
  '@arcgis/core/layers/VectorTileLayer.js',
  '@arcgis/core/layers/TileLayer.js',
]);

// מפת רקע: מזהה מובנה של Esri (למשל hybrid) או מזהה פריט (32 תווים) של מפת רקע בארגון
// "relief" (תבליט): אפור בהיר של Esri + צבע שטח (World Terrain Base) + צללית תבליט (World Hillshade) בהכפלה, עם תוויות מעל
function reliefBasemap() {
  const base = new VectorTileLayer({ style: 'https://cdn.arcgis.com/sharing/rest/content/items/29468182830d41d7a2fedf9a39c9ca5f/resources/styles/root.json' });
  const tint = new TileLayer({ url: 'https://services.arcgisonline.com/arcgis/rest/services/World_Terrain_Base/MapServer', blendMode: 'multiply', opacity: 0.55 });
  const shade = new TileLayer({ url: 'https://services.arcgisonline.com/arcgis/rest/services/Elevation/World_Hillshade/MapServer', blendMode: 'multiply', opacity: 0.95 });
  const labels = new VectorTileLayer({ style: 'https://cdn.arcgis.com/sharing/rest/content/items/aaf44bf544304c218ef811ec0f38e0e8/resources/styles/root.json' });
  return new Basemap({ baseLayers: [base, tint, shade], referenceLayers: [labels], title: 'תבליט' });
}
const resolveBasemap = (id) => (id === 'relief' ? reliefBasemap() : /^[0-9a-f]{32}$/i.test(id) ? new Basemap({ portalItem: { id } }) : id);
esriConfig.portalUrl = site.portalUrl;

const $ = (sel) => document.querySelector(sel);
const state = readHash();

// --- תצוגות: דו-ממד תמיד קיים, תלת-ממד נוצר בפעם הראשונה שמבקשים אותו --------
const el2d = $('#view2d');
let el3d = null;
let mode = '2d';
let basemapId = state.basemap || site.map.basemap;
const shell = $('.map-shell');
const currentEl = () => (mode === '3d' ? el3d : el2d);

el2d.basemap = resolveBasemap(basemapId);
el2d.center = state.center || site.map.center;
el2d.zoom = state.zoom ?? site.map.zoom;
await el2d.componentOnReady();
configureSearch(el2d.querySelector('arcgis-search'));
let last2d = { center: el2d.center, scale: el2d.scale };

// --- ניהול שכבות -------------------------------------------------------
// השכבות נוצרות רק כשמדליקים אותן בפעם הראשונה, כדי לטעון מהר.
const allLayers = categories.flatMap((c) => c.layers.map((l) => ({ ...l, category: c })));
// סדר ציור: צילומי אוויר בתחתית, מעליהם קווי הגובה, ומעליהם כל שאר השכבות
const order = new Map(allLayers.map((l, i) => [layerKey(l), l.category.id === 'imagery' ? i - 1000 : l.style === 'contours' ? -500 : i]));
const created = new Map(); // key -> ArcGIS layer
const active = new Set(state.layers);

// שכבות שנלקחות ממפת ווב: טוענים את המפה פעם אחת ושולפים ממנה את השכבה
// עם הסימבולוגיה והחלון הקופץ שהוגדרו שם.
const webMaps = new Map();
async function layerFromWebMap(cfg) {
  if (!webMaps.has(cfg.webMapId)) {
    const wm = new WebMap({ portalItem: { id: cfg.webMapId } });
    webMaps.set(cfg.webMapId, wm.load().then(() => wm));
  }
  const wm = await webMaps.get(cfg.webMapId);
  const layer = wm.allLayers.find((l) => l.title === cfg.webMapLayer);
  if (!layer) throw new Error(`Layer "${cfg.webMapLayer}" not found in web map`);
  layer.parent?.remove(layer);
  return layer;
}

async function createLayer(cfg) {
  if (cfg.webMapId) {
    const layer = await layerFromWebMap(cfg);
    layer.title = cfg.title;
    return layer;
  }
  const portalItem = { id: cfg.itemId };
  const layer =
    cfg.layerId != null
      ? new FeatureLayer({ portalItem, layerId: cfg.layerId })
      : await Layer.fromPortalItem({ portalItem });
  layer.title = cfg.title;
  await layer.load();
  if (cfg.maxScale) layer.maxScale = cfg.maxScale;
  if (cfg.minScale) layer.minScale = cfg.minScale; // מוצגת רק מקנה מידה מסוים ומטה
  // שכבת נקודות צפופה (יותר מ-1,500): נקודות קטנות במקום סיכות
  let eff = cfg;
  if (layer.geometryType === 'point' && typeof layer.queryFeatureCount === 'function') {
    const n = await layer.queryFeatureCount().catch(() => 0);
    if (n > 1500) eff = { ...cfg, dense: true };
  }
  layer.__cfg = eff;
  if (layer.effect) layer.effect = null; // בלי צל/אפקט שהוגדר בפריט המקורי
  applyDefaultStyle(layer, eff, allLayers.find((l) => layerKey(l) === layerKey(cfg))?.category || {});
  if (mode === '3d' && layer.__build) layer.renderer = layer.__build(true);
  if (mode === '3d' && layer.__cluster) layer.featureReduction = null;
  return layer;
}

// שכבות מאוחרות ברשימה מצוירות מעל המוקדמות
function insertIndex(map, key) {
  return [...created.entries()].filter(([k, l]) => k !== key && order.get(k) < order.get(key) && map.layers.includes(l)).length;
}

async function setLayerVisible(cfg, on) {
  const key = layerKey(cfg);
  if (on) active.add(key); else active.delete(key);
  let layer = created.get(key);
  if (!layer && on) {
    sidebar.setStatus(key, 'טוען…');
    try {
      layer = await createLayer(cfg);
      created.set(key, layer);
      const map = currentEl().map;
      map.add(layer, insertIndex(map, key));
      await layer.when();
      sidebar.setStatus(key, '');
    } catch (err) {
      console.error('Layer failed', cfg.title, err);
      sidebar.setStatus(key, 'לא נטענה', true);
      sidebar.setChecked(key, false);
      active.delete(key);
      created.delete(key);
      return;
    }
  }
  if (layer) layer.visible = on;
  if (on) updateContours();
  syncHash();
}

function onToggle(cfg, on, cat) {
  // בקטגוריה "בלעדית" (צילומי אוויר) רק שכבה אחת דולקת בכל פעם
  if (on && cat.exclusive) {
    cat.layers.filter((l) => l !== cfg).forEach((l) => {
      if (active.has(layerKey(l))) { sidebar.setChecked(layerKey(l), false); setLayerVisible(l, false); }
    });
  }
  setLayerVisible(cfg, on);
}

// --- סרגל צד -----------------------------------------------------------------
// תפריט אפשרויות לשכבה (שקיפות, צבע, תוויות, פופאפ, טבלה)
function onOptions(cfg, box) {
  const layer = created.get(layerKey(cfg));
  if (!layer) { box.dataset.built = ''; return; }
  const category = allLayers.find((l) => layerKey(l) === layerKey(cfg))?.category;
  buildLayerOptions(box, layer, cfg, category, { showTable, zoomTo: (l) => currentEl().goTo(l.fullExtent?.expand(1.2) ?? l) });
}

// טבלת נתונים מתחת למפה (רכיב arcgis-feature-table), שכבה אחת בכל פעם
const dock = $('#table-dock');
async function showTable(layer) {
  await customElements.whenDefined('arcgis-feature-table');
  $('#table-title').textContent = layer.title;
  const holder = $('#table-holder');
  holder.replaceChildren();
  const table = document.createElement('arcgis-feature-table');
  table.layer = layer;
  table.referenceElement = currentEl();
  table.hideSelectionColumn = false;
  holder.appendChild(table);
  dock.hidden = false;
  document.body.classList.add('table-open');
  if (window.innerWidth <= 760) shell.classList.remove('sidebar-open');
}
$('#table-close').addEventListener('click', () => {
  dock.hidden = true;
  $('#table-holder').replaceChildren();
  document.body.classList.remove('table-open');
});

const sidebar = buildSidebar($('#sidebar-body'), categories, { onToggle, onOptions, initialOn: active });
if (!active.size) allLayers.filter((l) => l.visible).forEach((l) => active.add(layerKey(l)));
// alwaysOn (למשל קווי גובה): דלוקה בכל פתיחה של המפה, אפשר לכבות רק בזמן השימוש
allLayers.filter((l) => l.alwaysOn).forEach((l) => active.add(layerKey(l)));
allLayers.forEach((l) => sidebar.setChecked(layerKey(l), active.has(layerKey(l))));
allLayers.filter((l) => active.has(layerKey(l))).forEach((l) => setLayerVisible(l, true));
sidebar.openCategoryOf();
if (!active.size) sidebar.openCategory(categories[0].id);

// --- חיפוש מקום: שכבת "שמות מקומות" של רמת הנדיב -----------------------------
function configureSearch(searchEl) {
  const s = site.search;
  if (!searchEl || !s) return;
  const source = new LayerSearchSource({
    layer: new FeatureLayer({ portalItem: { id: s.itemId }, layerId: s.layerId ?? 0 }),
    searchFields: s.fields,
    displayField: s.displayField,
    outFields: ['*'],
    name: s.name,
    placeholder: s.placeholder,
    zoomScale: s.zoomScale,
    minSuggestCharacters: 1,
    maxResults: 8,
    maxSuggestions: 8,
    suggestionsEnabled: true,
    exactMatch: false,
  });
  searchEl.includeDefaultSourcesDisabled = true;
  searchEl.sources = [source];
}

// --- מעבר 2D / 3D -------------------------------------------------------------
// --- הגזמת גובה בתלת-ממד ------------------------------------------------------
// שכבת גובה שמכפילה את ערכי הגובה (לפי הדוגמה הרשמית של Esri, BaseElevationLayer).
// ההגזמה ההתחלתית ב-config/site.json (map.scene.exaggeration), והמשתמש משנה אותה בסליידר.
const WORLD_ELEVATION = 'https://elevation3d.arcgis.com/arcgis/rest/services/WorldElevation3D/Terrain3D/ImageServer';
let exagLayer = null;
async function setupExaggeration(scene) {
  const [BaseElevationLayer, ElevationLayer] = await $arcgis.import([
    '@arcgis/core/layers/BaseElevationLayer.js',
    '@arcgis/core/layers/ElevationLayer.js',
  ]);
  const Exaggerated = BaseElevationLayer.createSubclass({
    exaggeration: 1,
    load() {
      this._base = new ElevationLayer({ url: WORLD_ELEVATION });
      this.addResolvingPromise(this._base.load().then(() => {
        this.tileInfo = this._base.tileInfo;
        this.spatialReference = this._base.tileInfo.spatialReference;
      }));
      return Promise.resolve(this);
    },
    fetchTile(level, row, col, options) {
      return this._base.fetchTile(level, row, col, options).then((data) => {
        const k = this.exaggeration;
        for (let i = 0; i < data.values.length; i++) data.values[i] *= k;
        return data;
      });
    },
  });
  const start = site.map.scene.exaggeration ?? 2;
  exagLayer = new Exaggerated({ exaggeration: start });
  scene.map.ground = { layers: [exagLayer] };
  const slider = $('#exag-range'), label = $('#exag-value');
  slider.value = start;
  label.textContent = `×${start}`;
  slider.addEventListener('input', () => { label.textContent = `×${slider.value}`; });
  // רענון אריחי הגובה רק בסיום הגרירה, כדי לא להעמיס
  slider.addEventListener('change', () => { exagLayer.exaggeration = Number(slider.value); exagLayer.refresh(); });
}

async function ensureScene() {
  if (el3d) return el3d;
  const frag = document.importNode($('#scene-template').content, true);
  const scene = frag.querySelector('arcgis-scene');
  scene.basemap = resolveBasemap(basemapId);
  // מתחילים מיד במיקום ובקנה המידה של ה-2D, כדי שלא יופיע מבט הגלובוס המלא
  if (el2d.center && el2d.scale > 1) { scene.center = el2d.center; scene.scale = el2d.scale; }
  scene.hidden = true;
  el2d.after(frag);
  await customElements.whenDefined('arcgis-scene');
  await scene.componentOnReady();
  configureSearch(scene.querySelector('arcgis-search'));
  scene.addEventListener('arcgisViewChange', scheduleHash);
  scene.addEventListener('arcgisViewChange', updateContours);
  await setupExaggeration(scene);
  el3d = scene;
  return scene;
}

// מצלמה בתלת-ממד: מכוונת צפונה בזווית tilt, מרחוק מספיק כדי שכל הפארק ייכנס.
// המרחק נגזר מקנה המידה של ה-2D כפול openScaleFactor (ב-config/site.json).
function cameraTarget(center, scale) {
  // מצלמה מדרום, מוטה 45°: מרחק דרומה וגובה ב-config/site.json (scene.south, scene.height), מכוילים לקנה מידה refScale
  const sc = site.map.scene;
  const k = scale / (sc.refScale || 18000);
  const [lon, lat] = Array.isArray(center) ? center : [center.longitude, center.latitude];
  return {
    position: { longitude: lon, latitude: lat - (sc.south * k) / 111320, z: sc.height * k },
    tilt: sc.tilt, heading: 0,
  };
}

async function setMode(next) {
  if (next === mode) return;
  closeMeasure();
  const from = currentEl();
  if (next === '3d') await ensureScene();
  const to = next === '3d' ? el3d : el2d;

  if (mode === '2d') last2d = { center: from.center, scale: from.scale };
  // שכבה יכולה להיות שייכת למפה אחת בלבד, לכן מעבירים אותן
  const layers = [...created.entries()].sort((a, b) => order.get(a[0]) - order.get(b[0])).map(([, l]) => l);
  layers.forEach((l) => from.map.remove(l));
  layers.forEach((l) => to.map.add(l));
  // קווים עם מסגרת (CIM) לא נתמכים בתלת-ממד: מחליפים לסמל פשוט ובחזרה
  layers.forEach((l) => {
    if (l.__build) l.renderer = l.__build(next === '3d');
    if (l.__cluster) l.featureReduction = next === '3d' ? null : l.__cluster; // אשכולות רק ב-2D
  });

  from.hidden = true;
  to.hidden = false;
  if (!to.basemap) to.basemap = resolveBasemap(basemapId);
  mode = next;
  // goTo מבוטל אם התצוגה עדיין משנה גודל אחרי שהוצגה, לכן ממתינים וחוזרים על הניסיון
  await to.view.when();
  if (next === '3d') {
    // goTo עם מצלמה נכשל ב-SDK 5.2 כשיש שכבות בסצנה, לכן קובעים את המצלמה ישירות
    const c = cameraTarget(last2d.center, last2d.scale);
    const cam = { position: { type: 'point', ...c.position, spatialReference: { wkid: 4326 } }, tilt: c.tilt, heading: c.heading };
    // הרכיב מאתחל את המצלמה בעצמו (center/scale) גם אחרי שהתצוגה מוכנה, לכן חוזרים על הקביעה עד שהיא נשמרת
    for (let i = 0; i < 8; i++) {
      to.view.camera = cam;
      await new Promise((r) => setTimeout(r, i < 2 ? 300 : 700));
      if (Math.abs((to.view.camera?.tilt ?? 0) - c.tilt) < 1) break;
    }
  }
  const target = next === '3d' ? null : { center: from.center, scale: last2d.scale };
  for (let attempt = 0; attempt < 3 && target; attempt++) {
    await new Promise((r) => setTimeout(r, 250));
    try { await to.goTo(target, { animate: false }); break; }
    catch (err) { if (attempt === 2) console.warn('goTo failed', err?.message || err); }
  }
  document.body.dataset.mode = mode;
  updateContours();
  $('#exag').hidden = mode !== '3d';
  $('#mode-2d').classList.toggle('is-on', mode === '2d');
  $('#mode-3d').classList.toggle('is-on', mode === '3d');
  $('#mode-2d').setAttribute('aria-pressed', mode === '2d');
  $('#mode-3d').setAttribute('aria-pressed', mode === '3d');
  syncHash();
}
$('#mode-2d').addEventListener('click', () => setMode('2d'));
$('#mode-3d').addEventListener('click', () => setMode('3d'));

// --- מפת רקע ------------------------------------------------------------------
const basemapMenu = $('#basemap-menu');
site.map.basemaps.forEach((b) => {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.textContent = b.title;
  btn.dataset.id = b.id;
  btn.addEventListener('click', () => {
    basemapId = b.id;
    el2d.basemap = resolveBasemap(b.id);
    if (el3d) el3d.basemap = resolveBasemap(b.id);
    markBasemap();
    closeMenus();
    syncHash();
  });
  basemapMenu.appendChild(btn);
});
function markBasemap() {
  basemapMenu.querySelectorAll('button').forEach((b) => b.classList.toggle('is-on', b.dataset.id === basemapId));
}
markBasemap();

// --- תפריטים קטנים בסרגל הכלים ---------------------------------------------------
function closeMenus() {
  document.querySelectorAll('.menu').forEach((m) => (m.hidden = true));
  document.querySelectorAll('[aria-haspopup]').forEach((b) => b.setAttribute('aria-expanded', 'false'));
}
function bindMenu(btnSel, menuSel) {
  const btn = $(btnSel), menu = $(menuSel);
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    const open = menu.hidden;
    closeMenus();
    menu.hidden = !open;
    btn.setAttribute('aria-expanded', String(open));
    // תפריט כלים וחלונית השכבות חולקים את אותו מקום: פתיחת תפריט סוגרת את חלונית השכבות
    if (open) { shell.classList.remove('sidebar-open'); syncToggle(); }
  });
}
bindMenu('#basemap-btn', '#basemap-menu');
bindMenu('#measure-btn', '#measure-menu');
bindMenu('#exag-btn', '#exag-menu');
$('#exag-menu').addEventListener('click', (e) => e.stopPropagation()); // הסליידר לא סוגר את התפריט
document.addEventListener('click', closeMenus);

// --- מדידה --------------------------------------------------------------------
const measureEls = () => ({
  distance: [$('#dist2d'), $('#dist3d')],
  area: [$('#area2d'), $('#area3d')],
});
function closeMeasure() {
  Object.values(measureEls()).flat().forEach((e) => {
    if (!e) return;
    e.clear?.();
    e.hidden = true;
  });
}
async function startMeasure(kind) {
  closeMeasure();
  const e = measureEls()[kind][mode === '3d' ? 1 : 0];
  if (!e) return;
  e.hidden = false;
  await e.start?.();
}
$('#measure-menu').addEventListener('click', (ev) => {
  const kind = ev.target.dataset?.measure;
  if (!kind) return;
  closeMenus();
  if (kind === 'off') closeMeasure(); else startMeasure(kind);
});

// --- הדפסה: צילום המפה בגיליון עם כותרת, תאריך ורשימת השכבות ----------------------
$('#print-btn').addEventListener('click', async () => {
  const view = currentEl().view;
  const shot = await view.takeScreenshot({ format: 'png' });
  const sheet = $('#print-sheet');
  const names = [...active].map((k) => allLayers.find((l) => layerKey(l) === k)?.title).filter(Boolean);
  sheet.replaceChildren();
  const h = document.createElement('h1'); h.textContent = site.title;
  const date = document.createElement('p'); date.textContent = new Date().toLocaleDateString('he-IL');
  const img = document.createElement('img'); img.src = shot.dataUrl; img.alt = 'מפה';
  const list = document.createElement('p'); list.textContent = names.length ? `שכבות: ${names.join(' · ')}` : '';
  sheet.append(h, date, img, list);
  sheet.hidden = false;
  document.body.classList.add('printing');
  window.addEventListener('afterprint', () => { sheet.hidden = true; document.body.classList.remove('printing'); }, { once: true });
  img.decode().catch(() => {}).then(() => window.print());
});

// --- מצב המפה בכתובת ------------------------------------------------------------
function syncHash() {
  const el = currentEl();
  const c = el?.center;
  if (!c || !(el.zoom >= 0)) return; // המפה עדיין לא מוכנה
  writeHash({ zoom: el.zoom, center: [c.longitude, c.latitude], layers: [...active], mode, defaultMode: site.map.defaultMode, basemap: basemapId === site.map.basemap ? null : basemapId });
}
function scheduleHash() { clearTimeout(scheduleHash.t); scheduleHash.t = setTimeout(syncHash, 300); }
el2d.addEventListener('arcgisViewChange', scheduleHash);
el2d.addEventListener('arcgisViewChange', updateContours);

// קווי גובה בכל קנה מידה: מרחוק טוענים רק קווים של 50 מ', באמצע של 10 מ', ומקרוב כל 5 מ' (מונע עומס ושכבה ריקה)
function updateContours() {
  const el = currentEl();
  const scale = el?.scale;
  if (!scale || scale < 1) return;
  // בתלת-ממד פחות קווים (בלי 5 מ') כי הציור על השטח צפוף ופחות חלק
  const fine = mode === '3d' ? 'Elevation - 10 * FLOOR(Elevation / 10) = 0' : 'Elevation - 5 * FLOOR(Elevation / 5) = 0';
  const where = scale > 40000 ? 'Elevation - 50 * FLOOR(Elevation / 50) = 0' : scale > 12000 ? 'Elevation - 10 * FLOOR(Elevation / 10) = 0' : fine;
  allLayers.filter((l) => l.style === 'contours').forEach((l) => {
    const layer = created.get(layerKey(l));
    if (layer && layer.definitionExpression !== where) layer.definitionExpression = where;
  });
}

// --- סרגל צד בטלפון: פתיחה וסגירה --------------------------------------------
// הסרגל סגור בפתיחה כדי שהמפה תופיע במלוא הדרה; נפתח בכפתור "שכבות"
const syncToggle = () => $('#sidebar-toggle').classList.toggle('is-on', shell.classList.contains('sidebar-open'));
$('#sidebar-toggle').addEventListener('click', () => { shell.classList.toggle('sidebar-open'); syncToggle(); });
syncToggle();
// כיבוי כל השכבות בלחיצה אחת
$('#clear-layers').addEventListener('click', () => {
  allLayers.filter((l) => active.has(layerKey(l))).forEach((l) => {
    sidebar.setChecked(layerKey(l), false);
    setLayerVisible(l, false);
  });
});
$('#sidebar-close').addEventListener('click', () => { shell.classList.remove('sidebar-open'); syncToggle(); });

// פתיחה בתלת-ממד (מבט 45°) כברירת מחדל, אלא אם הקישור מבקש 2D
if ((state.mode || site.map.defaultMode) === '3d') { await el2d.view.when(); setMode('3d'); }
