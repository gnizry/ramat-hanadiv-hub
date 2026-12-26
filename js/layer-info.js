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

// שכבות שאסור להציג באתר, גם כשהן יושבות באותו שירות עם שכבה מוצגת
const HIDDEN = /התראות על ריסוסים/;
const shownFields = (def) => (def.fields || []).filter((f) => !isPrivate(f) && !/^(objectid|fid|globalid|shape)/i.test(f.name));
const fieldList = (fields) => `<ul class="li-fields" data-i18n-skip>${fields.map((f) => { const type = TYPES[String(f.type).replace('esriFieldType', '')]; return `<li><span>${esc(f.alias || f.name)}</span>${type ? `<small>${t(type)}</small>` : ''}</li>`; }).join('')}</ul>`;

// השכבות והטבלאות של הפריט לפי ההיררכיה שלו. הנוכחית מסומנת, ומקושרות אליה (relationship) מסומנות
function itemTree(all, lid, title) {
  const list = all.filter((d) => !HIDDEN.test(d.name));
  if (list.length < 2) return '';
  const current = list.find((d) => d.id === Number(lid));
  const linked = new Set((current?.relationships || []).map((r) => r.relatedTableId));
  const node = (d) => {
    const kids = list.filter((k) => (k.parentLayer?.id ?? -1) === d.id);
    const kind = d.type === 'Table' ? 'טבלה' : d.type === 'Group Layer' ? 'קבוצת שכבות' : 'שכבה';
    const links = (d.relationships || []).map((r) => list.find((x) => x.id === r.relatedTableId)?.name).filter(Boolean);
    const fields = shownFields(d), about = plain(d.description);
    const badge = d === current ? '<em class="li-here">השכבה הזו</em>' : linked.has(d.id) ? '<em>מקושרת</em>' : '';
    return `<li><details data-lid="${d.id}"><summary><b data-i18n-skip>${esc(d.name)}</b><small>${t(kind)}${GEOM[d.geometryType] ? ` · ${t(GEOM[d.geometryType])}` : ''}</small>${badge}</summary>
      <div class="li-node">${about ? `<p data-i18n-skip>${esc(about)}</p>` : ''}
      ${d.type === 'Group Layer' ? '' : '<p><span>רשומות</span>: <bdi data-count>…</bdi></p>'}
      ${links.length ? `<p><span>מקושרת אל</span>: <bdi data-i18n-skip>${esc(links.join(', '))}</bdi></p>` : ''}
      ${fields.length ? fieldList(fields) : ''}</div></details>${kids.length ? `<ul>${kids.map(node).join('')}</ul>` : ''}</li>`;
  };
  const roots = list.filter((d) => !d.parentLayer || !list.some((x) => x.id === d.parentLayer.id));
  return acc('שכבות וטבלאות בפריט', `<div class="li-tree"><p class="li-root" data-i18n-skip>${esc(title)}</p><ul>${roots.map(node).join('')}</ul></div>`, list.length);
}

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
  let service = {}, layer = {}, count, all = [], lid;
  const base = url.replace(/\/\d+$/, '');
  if (arcgis) {
    service = await get(`${base}?f=json`);
    if (/(FeatureServer|MapServer)$/i.test(base)) { const r = await get(`${base}/layers?f=json`); all = [...(r.layers || []), ...(r.tables || [])]; }
    lid = L?.lid ?? cfg.layerId ?? url.match(/\/(\d+)$/)?.[1] ?? (/FeatureServer$/i.test(base) ? service.layers?.[0]?.id : undefined);
    if (lid != null) {
      layer = await get(`${base}/${lid}?f=json`);
      count = (await get(`${base}/${lid}/query?where=1%3D1&returnCountOnly=true&f=json`)).count;
    }
  }
  const related = await relatedApps(cfg, url);
  // שכבה בלי פריט משלה: הפריט שממנו פורסם השירות
  const serviceItem = !item.id && service.serviceItemId ? await get(`${ITEMS}/${service.serviceItemId}?f=json`) : null;
  if (dialog.run !== run) return;
  const about = [item.description, layer.description, service.serviceDescription, service.description].map(plain).find(Boolean) || '';
  const summary = plain(item.snippet);
  const fields = shownFields(layer);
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
  const page = item.id ? item : serviceItem?.id ? serviceItem : null;
  const link = page ? `https://${page.orgId === RH_ORG ? 'ramathanadiv.maps' : 'www'}.arcgis.com/home/item.html?id=${page.id}` : url;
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
    ${fields.length ? acc('שדות', fieldList(fields), fields.length) : ''}
    ${itemTree(all, lid, item.title || cfg.title)}
    <p class="li-source">${downloadable ? `<a class="is-main" href="data.html#q=${encodeURIComponent(cfg.title)}">להורדת הנתונים</a>` : ''}${/^https?:/.test(link) ? `<a class="ext" href="${esc(link)}" target="_blank" rel="noopener">${page ? 'לדף הפריט באונליין' : 'לדף השירות'}</a>` : ''}</p>`;
  // מספר הרשומות נטען רק כשפותחים שכבה או טבלה
  dialog.querySelectorAll('.li-tree details').forEach((d) => d.addEventListener('toggle', async () => {
    const out = d.querySelector('[data-count]');
    if (!d.open || !out || out.textContent !== '…') return;
    const r = await get(`${base}/${d.dataset.lid}/query?where=1%3D1&returnCountOnly=true&f=json`);
    out.textContent = r.count != null ? r.count.toLocaleString('en-US') : '—';
  }));
}
