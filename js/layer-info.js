// "מידע על השכבה": המטה-דאטה של כל שכבה, נקרא בזמן אמת מהפריט ומהשירות.
import { butterflyCredit, BUTTERFLY_ITEM, BUTTERFLY_SOCIETY } from './partner-credit.js';
import { layerKey, loadConfig } from './config.js';
import { lang, t } from './i18n.js';
import { isPrivate } from './private-fields.js';
import { relatedApps } from './related-apps.js';
import { acc, textBlock } from './fold.js';

const ITEMS = 'https://www.arcgis.com/sharing/rest/content/items';
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// תיאורים ב-ArcGIS הם HTML: מציגים טקסט בלבד
const plain = (html) => new DOMParser().parseFromString(String(html || '').replace(/<(br|\/p|\/div|\/li)[^>]*>/gi, '$&\n'), 'text/html').body.textContent.replace(/\n{3,}/g, '\n\n').trim();
const day = (v) => (v ? new Date(v).toLocaleDateString(lang === 'en' ? 'en-GB' : 'he-IL') : '');
// סוג השדה בשפה פשוטה
const TYPES = { String: 'טקסט', Integer: 'מספר שלם', SmallInteger: 'מספר שלם', BigInteger: 'מספר שלם', Double: 'מספר עשרוני', Single: 'מספר עשרוני', Date: 'תאריך ושעה', DateOnly: 'תאריך', TimeOnly: 'שעה', TimestampOffset: 'תאריך ושעה', GUID: 'מזהה ייחודי', Blob: 'קובץ', XML: 'XML' };
const RH_ORG = '8lB32dT1LAPsoSlg';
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
  const about = [item.description, layer.description, service.serviceDescription, service.description].map(plain).find(Boolean) || '';
  const summary = plain(item.snippet);
  const fields = (layer.fields || []).filter((f) => !isPrivate(f) && !/^(objectid|fid|globalid|shape)/i.test(f.name));
  const geom = GEOM[layer.geometryType] ? t(GEOM[layer.geometryType]) : '';
  // מדדים: רק מה שידוע על השכבה הזו
  const kpis = [
    ['רשומות', count != null ? count.toLocaleString('en-US') : ''],
    ['שדות', fields.length || ''],
    ['עדכון הנתונים', day(layer.editingInfo?.dataLastEditDate || layer.editingInfo?.lastEditDate)],
    ['צפיות בפריט באונליין', item.numViews ? item.numViews.toLocaleString('en-US') : ''],
  ].filter(([, v]) => v !== '');
  const source = !item.id ? '' : item.orgId === RH_ORG ? 'פריט ב-ArcGIS Online של רמת הנדיב' : 'פריט ב-ArcGIS Online';
  // כפתור ההורדה רק לשכבה שמופיעה בדף הנתונים
  const { categories } = await loadConfig();
  if (dialog.run !== run) return;
  const downloadable = categories.some((c) => c.layers.some((l) => l.itemId === cfg.itemId && (l.download !== false || l.sourceItemId)));
  const society = cfg.itemId === BUTTERFLY_ITEM;
  const meta = [['מקור', society ? t(BUTTERFLY_SOCIETY) : source ? t(source) : ''], ['מקור וקרדיט', plain(item.accessInformation || layer.copyrightText || service.copyrightText)], ['נוצר', day(item.created)], ['עדכון הפריט', day(item.modified)]].filter(([, v]) => v);
  const terms = plain(item.licenseInfo);
  const tags = (item.tags || []).slice(0, 12);
  const link = cfg.itemId && !cfg.ext ? `https://www.arcgis.com/home/item.html?id=${cfg.itemId}` : url;
  const apps = related.length ? `<h3 class="li-apps-title">אפשר לראות את הנתונים גם כאן</h3><ul class="li-apps">${related.map((a) => `<li><a href="${esc(a.url)}">${a.cover ? `<img src="${esc(a.cover)}" alt="">` : `<i>${a.icon}</i>`}<span><b data-i18n-skip>${esc(a.title)}</b><small>${a.kind}</small></span></a></li>`).join('')}</ul>` : '';
  dialog.innerHTML = `${head.replace('</h2>', `</h2>${geom ? `<span class="li-chip">${geom}</span>` : ''}`)}
    ${society ? butterflyCredit('is-small') : ''}
    ${kpis.length ? `<dl class="li-kpis">${kpis.map(([k, v]) => `<div><dt>${k}</dt><dd data-i18n-skip>${esc(v)}</dd></div>`).join('')}</dl>` : ''}
    ${summary || about ? '' : '<p class="li-none">לשכבה הזו עדיין לא נכתב תיאור.</p>'}
    ${textBlock('תקציר', summary)}${about === summary ? '' : textBlock('תיאור', about)}
    ${apps}
    ${meta.length ? `<dl class="li-meta">${meta.map(([k, v]) => `<div><dt>${k}</dt><dd data-i18n-skip>${esc(v)}</dd></div>`).join('')}</dl>` : ''}
    ${tags.length ? `<p class="li-tags" data-i18n-skip>${tags.map((x) => `<span>${esc(x)}</span>`).join('')}</p>` : ''}
    ${terms ? acc('תנאי שימוש', `<p data-i18n-skip>${esc(terms)}</p>`) : ''}
    ${fields.length ? acc('שדות', `<ul class="li-fields" data-i18n-skip>${fields.map((f) => { const type = TYPES[String(f.type).replace('esriFieldType', '')]; return `<li><span>${esc(f.alias || f.name)}</span>${type ? `<small>${t(type)}</small>` : ''}</li>`; }).join('')}</ul>`, fields.length) : ''}
    <p class="li-source">${downloadable ? `<a class="is-main" href="data.html#q=${encodeURIComponent(cfg.title)}">להורדת הנתונים</a>` : ''}${/^https?:/.test(link) ? `<a class="ext" href="${esc(link)}" target="_blank" rel="noopener">לדף המקור</a>` : ''}</p>`;
}
