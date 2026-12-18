import { loadConfig, layerKey } from './config.js';
import { renderLayout } from './layout.js';
import { buildSidebar } from './sidebar.js';
import { readHash, writeHash } from './urlstate.js';

const { site, categories } = await loadConfig();
renderLayout('map', site, { footer: false });

// ממשק בעברית. חייב להיקבע לפני יצירת רכיבי המפה.
const [esriConfig, Layer, FeatureLayer] = await $arcgis.import([
  '@arcgis/core/config.js',
  '@arcgis/core/layers/Layer.js',
  '@arcgis/core/layers/FeatureLayer.js',
]);
esriConfig.portalUrl = site.portalUrl;

const viewEl = document.getElementById('view2d');
const state = readHash();
viewEl.basemap = site.map.basemap;
viewEl.center = state.center || site.map.center;
viewEl.zoom = state.zoom ?? site.map.zoom;
await viewEl.componentOnReady();

// --- ניהול שכבות -------------------------------------------------------
// השכבות נוצרות רק כשמדליקים אותן בפעם הראשונה, כדי לטעון מהר.
const allLayers = categories.flatMap((c) => c.layers.map((l) => ({ ...l, category: c })));
const order = new Map(allLayers.map((l, i) => [layerKey(l), i]));
const created = new Map(); // key -> ArcGIS layer
const active = new Set(state.layers);

async function createLayer(cfg) {
  const portalItem = { id: cfg.itemId };
  const layer =
    cfg.layerId != null
      ? new FeatureLayer({ portalItem, layerId: cfg.layerId })
      : await Layer.fromPortalItem({ portalItem });
  layer.title = cfg.title;
  return layer;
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
      // שכבות מאוחרות ברשימה מצוירות מעל המוקדמות
      const below = [...created.keys()].filter((k) => k !== key && order.get(k) < order.get(key) && viewEl.map.layers.includes(created.get(k))).length;
      viewEl.map.add(layer, below);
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
const sidebar = buildSidebar(document.getElementById('sidebar-body'), categories, {
  onToggle,
  initialOn: active,
});
sidebar.openCategoryOf();
if (!active.size) sidebar.openCategory(categories[0].id);

// שכבות שהגיעו מהכתובת, או ברירות מחדל (visible: true בקובץ ההגדרות)
if (!active.size) allLayers.filter((l) => l.visible).forEach((l) => { sidebar.setChecked(layerKey(l), true); active.add(layerKey(l)); });
allLayers.filter((l) => active.has(layerKey(l))).forEach((l) => setLayerVisible(l, true));
sidebar.openCategoryOf();

// --- מצב המפה בכתובת --------------------------------------------------------
function syncHash() {
  const c = viewEl.center;
  if (!c || !(viewEl.zoom >= 0)) return; // המפה עדיין לא מוכנה
  writeHash({ zoom: viewEl.zoom, center: [c.longitude, c.latitude], layers: [...active] });
}
viewEl.addEventListener('arcgisViewChange', () => { clearTimeout(syncHash.t); syncHash.t = setTimeout(syncHash, 300); });

// --- סרגל צד בטלפון: פתיחה וסגירה --------------------------------------------
const shell = document.querySelector('.map-shell');
document.getElementById('sidebar-toggle').addEventListener('click', () => shell.classList.toggle('sidebar-open'));
document.getElementById('sidebar-close').addEventListener('click', () => shell.classList.remove('sidebar-open'));
