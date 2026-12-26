// "מידע על השכבה": המטה-דאטה של כל שכבה, נקרא בזמן אמת מהפריט ומהשירות.
import { layerKey } from './config.js';
import { lang, t } from './i18n.js';
import { isPrivate } from './private-fields.js';
import { relatedApps } from './related-apps.js';

const ITEMS = 'https://www.arcgis.com/sharing/rest/content/items';
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// תיאורים ב-ArcGIS הם HTML: מציגים טקסט בלבד
const plain = (html) => new DOMParser().parseFromString(String(html || '').replace(/<(br|\/p|\/div|\/li)[^>]*>/gi, '$&\n'), 'text/html').body.textContent.replace(/\n{3,}/g, '\n\n').trim();
const day = (v) => (v ? new Date(v).toLocaleDateString(lang === 'en' ? 'en-GB' : 'he-IL') : '');
const GEOM = { esriGeometryPoint: 'נקודות', esriGeometryMultipoint: 'נקודות', esriGeometryPolyline: 'קווים', esriGeometryPolygon: 'פוליגונים' };

let dialog;
export async function showLayerInfo(ctx, cfg) {
  if (!dialog) {
    dialog = document.createElement('dialog'); dialog.className = 'li-dialog';
    dialog.addEventListener('click', (e) => { if (e.target === dialog || e.target.closest('[data-close]')) dialog.close(); });
    document.body.append(dialog);
  }
  const head = `<header><h2 data-i18n-skip>${esc(cfg.title)}</h2><button type="button" data-close aria-label="סגירה">×</button></header>`;
  dialog.innerHTML = `${head}<p>טוען…</p>`;
  if (!dialog.open) dialog.showModal();
  const run = (dialog.run = layerKey(cfg));
  const get = (u) => ctx.j(u).catch(() => ({}));
  const L = ctx.cache.get(layerKey(cfg));
  const item = cfg.itemId && !cfg.ext ? await get(`${ITEMS}/${cfg.itemId}?f=json`) : {};
  const url = String(L?.url || cfg.ext?.url || item.url || '').replace(/\/$/, '');
  const arcgis = /\/(FeatureServer|MapServer|ImageServer)(\/\d+)?$/i.test(url);
  let service = {}, layer = {}, count;
  if (arcgis) {
    const base = url.replace(/\/\d+$/, '');
    service = await get(`${base}?f=json`);
    const lid = L?.lid ?? cfg.layerId ?? url.match(/\/(\d+)$/)?.[1] ?? (/FeatureServer$/i.test(base) ? service.layers?.[0]?.id : undefined);
    if (lid != null) {
      layer = await get(`${base}/${lid}?f=json`);
      count = (await get(`${base}/${lid}/query?where=1%3D1&returnCountOnly=true&f=json`)).count;
    }
  }
  const related = await relatedApps(cfg, url);
  if (dialog.run !== run) return;
  const about = [item.description, layer.description, service.serviceDescription, service.description].map(plain).find(Boolean);
  const fields = (layer.fields || []).filter((f) => !isPrivate(f) && !/^(objectid|fid|globalid|shape)/i.test(f.name));
  const rows = [
    ['תקציר', plain(item.snippet)],
    ['תיאור', about],
    ['סוג', GEOM[layer.geometryType] ? t(GEOM[layer.geometryType]) : ''],
    ['מספר רשומות', count != null ? count.toLocaleString('en-US') : ''],
    ['עדכון הנתונים', day(layer.editingInfo?.dataLastEditDate || layer.editingInfo?.lastEditDate)],
    ['עדכון הפריט', day(item.modified)],
    ['מקור וקרדיט', plain(item.accessInformation || layer.copyrightText || service.copyrightText)],
    ['תנאי שימוש', plain(item.licenseInfo)],
  ].filter(([, v]) => v);
  const link = cfg.itemId && !cfg.ext ? `https://www.arcgis.com/home/item.html?id=${cfg.itemId}` : url;
  const apps = related.length ? `<h3 class="li-apps-title">אפשר לראות את הנתונים גם כאן</h3><ul class="li-apps">${related.map((a) => `<li><a href="${esc(a.url)}">${a.cover ? `<img src="${esc(a.cover)}" alt="">` : `<i>${a.icon}</i>`}<span><b data-i18n-skip>${esc(a.title)}</b><small>${a.kind}</small></span></a></li>`).join('')}</ul>` : '';
  dialog.innerHTML = `${head}${apps}
    ${about || item.snippet ? '' : '<p class="li-none">לשכבה הזו עדיין לא נכתב תיאור.</p>'}
    <dl>${rows.map(([k, v]) => `<dt>${k}</dt><dd data-i18n-skip>${esc(v)}</dd>`).join('')}</dl>
    ${fields.length ? `<details><summary>שדות (${fields.length})</summary><ul data-i18n-skip>${fields.map((f) => `<li>${esc(f.alias || f.name)}</li>`).join('')}</ul></details>` : ''}
    ${/^https?:/.test(link) ? `<p><a href="${esc(link)}" target="_blank" rel="noopener">לדף המקור ↗</a></p>` : ''}`;
}
