// חלון "תצוגה מקדימה" של שכבה בדף הנתונים: מפה, טבלת ישויות ומידע על השכבה (בדומה לרכיב Open Data של ArcGIS).
// ה-SDK נטען רק בפעם הראשונה שפותחים תצוגה, כדי שדף הנתונים עצמו יישאר קל.
import { applyDefaultStyle, fieldLabel } from './style.js';
import { downloadUrl, resolveLayerId, adaptButtons, FORMATS } from './download.js';

const SDK = 'https://js.arcgis.com/5.2/';
let sdkReady;
function loadSdk() {
  if (sdkReady) return sdkReady;
  sdkReady = new Promise((resolve, reject) => {
    const css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = SDK + 'esri/themes/light/main.css';
    document.head.appendChild(css);
    const core = document.createElement('script');
    core.type = 'module';
    core.src = SDK;
    core.onload = async () => {
      const comp = document.createElement('script');
      comp.type = 'module';
      comp.src = SDK + 'map-components/';
      document.head.appendChild(comp);
      // $arcgis נוצר אחרי טעינת הסקריפט הראשי
      for (let i = 0; i < 100 && !window.$arcgis; i++) await new Promise((r) => setTimeout(r, 100));
      window.$arcgis ? resolve() : reject(new Error('ArcGIS SDK did not load'));
    };
    core.onerror = reject;
    document.head.appendChild(core);
  });
  return sdkReady;
}

const GEOM = { point: 'נקודות', multipoint: 'נקודות', polyline: 'קווים', polygon: 'שטחים (פוליגונים)' };
const FTYPE = { string: 'טקסט', integer: 'מספר שלם', 'small-integer': 'מספר שלם', double: 'מספר עשרוני', single: 'מספר עשרוני', date: 'תאריך', oid: 'מזהה', guid: 'מזהה', 'global-id': 'מזהה' };
const plain = (html) => new DOMParser().parseFromString(html || '', 'text/html').body.textContent.trim();
const fmtDate = (ms) => (ms ? new Date(ms).toLocaleDateString('he-IL') : '');

let dialog;
function buildDialog() {
  dialog = document.createElement('dialog');
  dialog.className = 'preview';
  dialog.innerHTML = `
    <div class="preview__head">
      <h2 class="preview__title"></h2>
      <button type="button" class="preview__close" aria-label="סגירה">✕</button>
    </div>
    <div class="preview__tabs" role="tablist">
      <button type="button" class="chip is-on" data-tab="map">מפה</button>
      <button type="button" class="chip" data-tab="table">טבלה</button>
      <button type="button" class="chip" data-tab="info">מידע על השכבה</button>
    </div>
    <div class="preview__body">
      <div class="preview__pane" data-pane="map"></div>
      <div class="preview__pane" data-pane="table" hidden></div>
      <div class="preview__pane preview__info" data-pane="info" hidden></div>
    </div>
    <div class="preview__foot"></div>`;
  document.body.appendChild(dialog);
  dialog.querySelector('.preview__close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
  dialog.addEventListener('close', () => dialog.querySelectorAll('.preview__pane').forEach((p) => p.replaceChildren()));
  return dialog;
}

export async function openPreview(cfg, category, site) {
  const d = dialog || buildDialog();
  const pane = (n) => d.querySelector(`[data-pane="${n}"]`);
  d.querySelector('.preview__title').textContent = cfg.title;
  const status = (el, text) => { el.innerHTML = ''; const p = document.createElement('p'); p.className = 'preview__msg'; p.textContent = text; el.appendChild(p); };
  ['map', 'table', 'info'].forEach((n) => status(pane(n), 'טוען…'));
  let tableBuilt = false;
  let mapEl, layer;

  const showTab = (name) => {
    d.querySelectorAll('.preview__tabs .chip').forEach((c) => c.classList.toggle('is-on', c.dataset.tab === name));
    ['map', 'table', 'info'].forEach((n) => { pane(n).hidden = n !== name; });
    if (name === 'table' && layer && !tableBuilt) {
      tableBuilt = true;
      pane('table').replaceChildren();
      const t = document.createElement('arcgis-feature-table');
      t.layer = layer;
      t.referenceElement = mapEl;
      t.hideSelectionColumn = true;
      pane('table').appendChild(t);
    }
  };
  d.querySelectorAll('.preview__tabs .chip').forEach((c) => { c.onclick = () => showTab(c.dataset.tab); });
  showTab('map');

  // כפתורי הורדה בתחתית החלון
  const foot = d.querySelector('.preview__foot');
  foot.replaceChildren();
  const lead = document.createElement('span');
  lead.textContent = 'הורדה:';
  foot.appendChild(lead);
  resolveLayerId(cfg, site.portalUrl).then((id) => {
    if (id == null) return;
    FORMATS.forEach((f) => {
      const a = document.createElement('a');
      a.className = 'btn-dl';
      a.href = downloadUrl({ ...cfg, layerId: id }, f.id);
      a.target = '_blank'; a.rel = 'noopener';
      a.textContent = f.label;
      a.dataset.format = f.id;
      foot.appendChild(a);
    });
    adaptButtons(foot, cfg, site.portalUrl);
  });
  if (!d.open) d.showModal();

  try {
    await loadSdk();
    const [esriConfig, Layer, FeatureLayer] = await $arcgis.import(['@arcgis/core/config.js', '@arcgis/core/layers/Layer.js', '@arcgis/core/layers/FeatureLayer.js']);
    esriConfig.portalUrl = site.portalUrl;
    await customElements.whenDefined('arcgis-map');
    const portalItem = { id: cfg.itemId };
    layer = cfg.layerId != null ? new FeatureLayer({ portalItem, layerId: cfg.layerId }) : await Layer.fromPortalItem({ portalItem });
    layer.title = cfg.title;
    await layer.load();
    applyDefaultStyle(layer, cfg, category);

    // מפה
    pane('map').replaceChildren();
    mapEl = document.createElement('arcgis-map');
    mapEl.setAttribute('basemap', 'gray-vector');
    mapEl.setAttribute('center', `${site.map.center[0]},${site.map.center[1]}`);
    mapEl.setAttribute('zoom', '13');
    pane('map').appendChild(mapEl);
    await mapEl.componentOnReady();
    mapEl.map.add(layer);
    layer.when(() => layer.fullExtent && mapEl.goTo(layer.fullExtent.expand(1.2))).catch(() => {});

    // מידע
    await fillInfo(pane('info'), cfg, layer, site);
    if (!pane('table').hidden && !tableBuilt) showTab('table');
  } catch (err) {
    console.error(err);
    ['map', 'table', 'info'].forEach((n) => status(pane(n), 'לא הצלחנו לטעון את התצוגה המקדימה של השכבה הזו.'));
  }
}

async function fillInfo(box, cfg, layer, site) {
  const item = await (await fetch(`${site.portalUrl}/sharing/rest/content/items/${cfg.itemId}?f=json`)).json().catch(() => ({}));
  let count = null;
  try { count = await layer.queryFeatureCount(); } catch { /* שכבה בלי ספירה */ }
  box.replaceChildren();
  const h = (tag, text, cls) => { const e = document.createElement(tag); e.textContent = text; if (cls) e.className = cls; return e; };
  const desc = plain(item.description) || plain(item.snippet);
  if (desc) box.appendChild(h('p', desc, 'preview__desc'));

  const dl = document.createElement('dl');
  dl.className = 'preview__facts';
  const fact = (k, v) => { if (v == null || v === '') return; dl.append(h('dt', k), h('dd', v)); };
  fact('סוג הנתונים', GEOM[layer.geometryType]);
  fact('מספר ישויות', count != null ? count.toLocaleString('he-IL') : null);
  fact('עודכן לאחרונה', fmtDate(item.modified));
  fact('נוצר על ידי', plain(item.accessInformation));
  fact('תגיות', (item.tags || []).join(', '));
  box.appendChild(dl);
  const lic = plain(item.licenseInfo);
  if (lic) { box.appendChild(h('h3', 'תנאי שימוש')); box.appendChild(h('p', lic, 'preview__desc')); }

  const fields = (layer.fields || []).filter((f) => !/^(objectid|globalid|shape)/i.test(f.name));
  if (fields.length) {
    box.appendChild(h('h3', 'שדות בשכבה'));
    const table = document.createElement('table');
    table.className = 'preview__fields';
    table.innerHTML = '<thead><tr><th>שדה</th><th>סוג</th></tr></thead>';
    const tb = document.createElement('tbody');
    fields.forEach((f) => {
      const tr = document.createElement('tr');
      tr.append(h('td', fieldLabel(f, cfg) || f.alias || f.name), h('td', FTYPE[f.type] || f.type));
      tb.appendChild(tr);
    });
    table.appendChild(tb);
    box.appendChild(table);
  }
  const a = document.createElement('a');
  a.href = `${site.portalUrl}/home/item.html?id=${cfg.itemId}`;
  a.target = '_blank'; a.rel = 'noopener';
  a.textContent = 'לדף הפריט המלא ב-ArcGIS';
  a.classList.add('ext');
  box.appendChild(a);
}
