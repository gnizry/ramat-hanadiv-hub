// כרטיס המידע של שכבה (כפתור i), בשלוש לשוניות:
// מבט על = סיכום כל הישויות והטבלאות המקושרות (layer-overview.js), נתונים = מה יש בכל שדה, על השכבה = המטה-דאטה.
// הכול נקרא בזמן אמת מהפריט ומהשירות.
import { butterflyCredit, BUTTERFLY_ITEM, BUTTERFLY_SOCIETY } from './partner-credit.js';
import { layerKey, loadConfig } from './config.js';
import { lang, t } from './i18n.js';
import { isPrivate, isHidden } from './private-fields.js';
import { relatedApps } from './related-apps.js';
import { acc, textBlock } from './fold.js';
import { layerOverview, profile } from './layer-overview.js';
import { drawOverview } from './overview-view.js';
import { relName } from './mapgl-related.js';
import { findRelated, relatedHtml, bindRelated } from './related-layers.js';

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

const num = (v, d = 1) => v.toLocaleString('he-IL', { maximumFractionDigits: d });
// שורה לכל שדה: שם וסוג, תמצית הערכים, וכמה מהרשומות מלאות
function fieldRow(p) {
  const { f, n, fill } = p, type = TYPES[String(f.type).replace('esriFieldType', '')];
  const val = (v) => (p.date ? day(v) : p.years ? String(v) : num(v));
  if (p.range && !p.date) p.years = p.range.every((v) => Number.isInteger(v) && v > 1850 && v < 2100);
  let body = '';
  if (!n) body = `<span class="lf-dim">${t('אין ערכים')}</span>`;
  else if (p.range) body = `<span class="lf-range"><bdi>${val(p.range[0])}</bdi>${p.range[0] === p.range[1] ? '' : ` – <bdi>${val(p.range[1])}</bdi>`}</span>${p.avg != null && !p.years && p.range[0] !== p.range[1] ? `<small>${t('ממוצע')} ${num(p.avg)}</small>` : ''}`;
  else if (p.top?.[0] && p.kinds > 1 && p.top[0][1] === 1) body = `<small>${num(p.kinds)} ${t('ערכים שונים')}</small>`; // כל ערך מופיע פעם אחת
  else if (p.top) body = `<span class="lf-top" data-i18n-skip>${p.top.map(([v, c]) => `<span style="--w:${Math.round((c / n) * 100)}%" title="${esc(v)}: ${num(c)}"><bdi>${esc(v)}</bdi><b>${num(c)}</b></span>`).join('')}</span>${p.kinds > p.top.length ? `<small>${t('ועוד')} ${num(p.kinds - p.top.length)}</small>` : ''}`;
  else if (p.kinds != null) body = `<small>${num(p.kinds)} ${t('ערכים שונים')}</small>`;
  const pct = fill > 0.99 && fill < 1 ? 99 : fill > 0 && fill < 0.01 ? 1 : Math.round((fill || 0) * 100);
  return `<li><div class="lf-name"><b data-i18n-skip>${esc(t(f.alias || f.name))}</b>${type ? `<small>${t(type)}</small>` : ''}</div><div class="lf-val">${body}</div><div class="lf-fill" title="${t('רשומות עם ערך')}: ${pct}%"><i><u style="width:${pct}%"></u></i><small>${pct}%</small></div></li>`;
}
// השדות המסוכמים, ובסוף שורה אחת עם שמות השדות שלא קוראים את תוכנם
function profileHtml(ps) {
  const read = ps.filter((p) => p.n !== undefined), rest = ps.filter((p) => p.n === undefined);
  return `${read.length ? `<ul class="lf">${read.map(fieldRow).join('')}</ul>` : ''}${rest.length ? `<p class="lf-rest"><b>${t('לא מסוכמים (שמות, הערות ומזהים):')}</b> <span data-i18n-skip>${rest.map((p) => esc(t(p.f.alias || p.f.name))).join(', ')}</span></p>` : ''}` || `<p class="lf-dim">${t('אין שדות להצגה.')}</p>`;
}
// השכבה וכל הטבלאות שמתחתיה לפי הקשרים, לבחירה בלשונית הנתונים
function sources(all, lid) {
  const out = [], seen = new Set();
  const add = (id, name) => {
    const d = all.find((x) => x.id === Number(id));
    if (!d || seen.has(d.id) || HIDDEN.test(d.name)) return;
    seen.add(d.id); out.push({ d, name });
    (d.relationships || []).filter((r) => r.role !== 'esriRelRoleDestination').forEach((r) => { const k = all.find((x) => x.id === r.relatedTableId); if (k) add(k.id, k.name); });
  };
  if (lid != null) add(lid);
  return out;
}

let dialog;
export async function showLayerInfo(ctx, cfg) {
  if (!dialog) {
    dialog = document.createElement('dialog'); dialog.className = 'li-dialog';
    dialog.addEventListener('click', (e) => { if (e.target === dialog || e.target.closest('[data-close]')) dialog.close(); });
    document.body.append(dialog);
  }
  dialog.style.removeProperty('--c');
  const head = `<header><h2 data-i18n-skip>${esc(cfg.title)}</h2><button type="button" data-close aria-label="סגירה">×</button></header>`;
  dialog.innerHTML = `${head}<p>טוען…</p>`;
  if (!dialog.open) dialog.showModal();
  const run = (dialog.run = layerKey(cfg));
  const get = (u) => ctx.j(u).catch(() => ({}));
  let L = ctx.cache.get(layerKey(cfg));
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
      count = (await get(`${base}/${lid}/query?where=${encodeURIComponent(cfg.where || '1=1')}&returnCountOnly=true&f=json`)).count;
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
  // בכותרת, בכל הלשוניות: רק מה שידוע על השכבה הזו
  const facts = [
    ['רשומות', count != null ? count.toLocaleString('en-US') : ''],
    ['שדות', fields.length || ''],
    ['עדכון הנתונים', day(layer.editingInfo?.dataLastEditDate || layer.editingInfo?.lastEditDate)],
  ].filter(([, v]) => v !== '');
  const vector = !!(L?.geojson || layer.geometryType), tables = sources(all, lid);
  const source = !item.id ? '' : item.orgId === RH_ORG ? 'פריט ב-ArcGIS Online של רמת הנדיב' : 'פריט ב-ArcGIS Online';
  // כפתור ההורדה רק לשכבה שמופיעה בדף הנתונים
  const { categories } = await loadConfig();
  if (dialog.run !== run) return;
  const downloadable = categories.some((c) => c.layers.some((l) => l.itemId === cfg.itemId && (l.download !== false || l.sourceItemId)));
  const society = cfg.itemId === BUTTERFLY_ITEM;
  const meta = [['מקור', society ? t(BUTTERFLY_SOCIETY) : source ? t(source) : ''], ['מקור וקרדיט', plain(item.accessInformation || layer.copyrightText || service.copyrightText)], ['נוצר', day(item.created)], ['עדכון הפריט', day(item.modified)], ['צפיות בפריט באונליין', item.numViews ? item.numViews.toLocaleString('en-US') : '']].filter(([, v]) => v);
  const terms = plain(item.licenseInfo);
  const tags = (item.tags || []).slice(0, 12);
  const page = item.id ? item : serviceItem?.id ? serviceItem : null;
  const link = page ? `https://${page.orgId === RH_ORG ? 'ramathanadiv.maps' : 'www'}.arcgis.com/home/item.html?id=${page.id}` : url;
  const apps = related.length ? `<h3 class="li-apps-title">אפשר לראות את הנתונים גם כאן</h3><ul class="li-apps">${related.map((a) => `<li><a href="${esc(a.url)}">${a.cover ? `<img src="${esc(a.cover)}" alt="">` : `<i>${a.icon}</i>`}<span><b data-i18n-skip>${esc(a.title)}</b><small>${a.kind}</small></span></a></li>`).join('')}</ul>` : '';
  const kin = findRelated(cfg, categories, ctx.allLayers), kinHtml = relatedHtml(ctx, kin), known = ctx.allLayers.includes(cfg);
  const tab = (id, title, on) => `<button type="button" role="tab" data-t="${id}" aria-selected="${on}">${title}</button>`;
  dialog.innerHTML = `${head.replace('</h2>', `</h2>${geom ? `<span class="li-chip">${geom}</span>` : ''}`)}
    ${society ? butterflyCredit('is-small') : ''}
    ${facts.length ? `<dl class="li-facts">${facts.map(([k, v]) => `<div><dt>${k}</dt><dd data-i18n-skip>${esc(v)}</dd></div>`).join('')}</dl>` : ''}
    ${vector ? `<div class="rl-tabs" role="tablist">${tab('over', 'מבט על', true)}${tab('data', 'נתונים', false)}${tab('about', 'על השכבה', false)}</div>
    <div class="rl-panel" data-p="over"><div class="li-over"><div class="ov-load" role="status"><i></i><i></i><i></i><span>${t('מסכם את כל השכבה…')}</span></div></div>${kinHtml}${apps}</div>
    <div class="rl-panel" data-p="data" hidden></div>` : ''}
    <div class="rl-panel" data-p="about"${vector ? ' hidden' : ''}>
    ${summary || about ? '' : '<p class="li-none">לשכבה הזו עדיין לא נכתב תיאור.</p>'}
    ${textBlock('תקציר', summary)}${about === summary ? '' : textBlock('תיאור', about)}
    ${vector ? '' : kinHtml + apps}
    ${meta.length ? `<dl class="li-meta">${meta.map(([k, v]) => `<div><dt>${k}</dt><dd data-i18n-skip>${esc(v)}</dd></div>`).join('')}</dl>` : ''}
    ${tags.length ? `<p class="li-tags" data-i18n-skip>${tags.map((x) => `<span>${esc(x)}</span>`).join('')}</p>` : ''}
    ${terms ? acc('תנאי שימוש', `<p data-i18n-skip>${esc(terms)}</p>`) : ''}
    ${fields.length && !vector ? acc('שדות', fieldList(fields), fields.length) : ''}
    ${itemTree(all, lid, item.title || cfg.title)}
    </div>
    <p class="li-source">${known ? `<button type="button" class="is-main" data-show>${t(ctx.isOn(cfg) ? 'התמקדות במפה' : 'הצגה במפה')}</button>` : ''}${downloadable ? `<a href="data.html#q=${encodeURIComponent(cfg.title)}">להורדת הנתונים</a>` : ''}${known && !cfg.user ? `<button type="button" data-copy>${t('העתקת קישור')}</button>` : ''}${/^https?:/.test(link) ? `<a class="ext" href="${esc(link)}" target="_blank" rel="noopener">${page ? 'לדף הפריט באונליין' : 'לדף השירות'}</a>` : ''}</p>`;
  bindRelated(dialog, ctx, cfg, kin, { openCard: (l) => showLayerInfo(ctx, l), close: () => dialog.close() });
  dialog.scrollTop = 0;
  dialog.querySelector('[data-show]')?.addEventListener('click', async () => { dialog.close(); await ctx.turnOn(cfg); ctx.zoomToLayer(cfg); });
  // קישור שפותח את המפה עם השכבה הזו
  dialog.querySelector('[data-copy]')?.addEventListener('click', async (e) => {
    const url = new URL(`map.html#layers=${layerKey(cfg)}`, location.href).href, b = e.currentTarget;
    try { await navigator.clipboard.writeText(url); b.textContent = t('הקישור הועתק'); } catch { prompt(t('העתקת קישור'), url); }
  });
  // מספר הרשומות נטען רק כשפותחים שכבה או טבלה
  dialog.querySelectorAll('.li-tree details').forEach((d) => d.addEventListener('toggle', async () => {
    const out = d.querySelector('[data-count]');
    if (!d.open || !out || out.textContent !== '…') return;
    const r = await get(`${base}/${d.dataset.lid}/query?where=1%3D1&returnCountOnly=true&f=json`);
    out.textContent = r.count != null ? r.count.toLocaleString('en-US') : '—';
  }));
  if (!vector) return;
  const panel = (p) => dialog.querySelector(`[data-p="${p}"]`), tabs = dialog.querySelector('.rl-tabs');
  // נתוני השכבה נטענים גם כשהיא כבויה (לא כשיש בה עשרות אלפי ישויות)
  const ready = L ? Promise.resolve(L) : (count ?? 0) > 30000 ? Promise.resolve(null) : ctx.load(cfg).catch(() => null);

  // לשונית הנתונים: השכבה או אחת הטבלאות, נטען בפתיחה הראשונה
  const done = new Map();
  const openTable = async (i) => {
    const box = panel('data').querySelector('.lf-box'), src = tables[i];
    panel('data').querySelectorAll('[data-s]').forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.s === i)));
    box.dataset.now = i;
    if (!done.has(i)) {
      box.innerHTML = `<p class="lf-dim" role="status">${t('מסכם את השדות…')}</p>`;
      const def = src?.d || layer, list = shownFields(def.fields ? def : L?.meta || {}).filter((f) => !isHidden(f));
      done.set(i, profile(ctx, base, src?.d.id, def, list, i ? null : L).then((ps) => profileHtml(ps)));
    }
    const html = await done.get(i).catch((e) => { console.warn('layer info', e); done.delete(i); return `<p class="lf-dim">${t('הנתונים לא נטענו, אפשר לנסות שוב.')}</p>`; });
    if (dialog.run === run && +box.dataset.now === i) box.innerHTML = html;
  };
  const openTab = async (id) => {
    tabs.querySelectorAll('button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.t === id)));
    dialog.querySelectorAll('.rl-panel').forEach((p) => { p.hidden = p.dataset.p !== id; });
    const box = panel('data');
    if (id !== 'data' || box.innerHTML) return;
    box.innerHTML = `${tables.length > 1 ? `<div class="lf-src" role="group" aria-label="${t('טבלה')}">${tables.map((s, i) => `<button type="button" data-s="${i}">${i ? esc(t(relName({ url: base }, { tableId: s.d.id, name: s.d.name }))) : t('השכבה עצמה')}</button>`).join('')}</div>` : ''}<div class="lf-box"></div>`;
    box.querySelector('.lf-src')?.addEventListener('click', (e) => { const b = e.target.closest('[data-s]'); if (b) openTable(+b.dataset.s); });
    L = await ready; if (dialog.run === run) openTable(0);
  };
  tabs.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) openTab(b.dataset.t); });
  tabs.addEventListener('keydown', (e) => {
    if (!/^Arrow(Left|Right)$/.test(e.key)) return;
    const list = [...tabs.children], back = (e.key === 'ArrowLeft') === (getComputedStyle(dialog).direction !== 'rtl');
    const next = list[(list.indexOf(document.activeElement) + (back ? -1 : 1) + list.length) % list.length];
    e.preventDefault(); next.focus(); openTab(next.dataset.t);
  });

  // לשונית מבט על
  L = await ready;
  if (dialog.run !== run) return;
  const color = L?.base || cfg.color;
  if (color) dialog.style.setProperty('--c', color);
  const sum = L?.geojson ? await layerOverview(ctx, cfg, L, GEOM[L.meta.geometryType] || 'רשומות').catch((e) => { console.warn('layer overview', e); return null; }) : null;
  if (dialog.run !== run) return;
  const box = dialog.querySelector('.li-over');
  if (sum) {
    drawOverview(box, sum, (i) => { dialog.close(); ctx.showFeatures(cfg, i.roots); }, { always: true, goLabel: t('הצגה במפה'), idle: t('לחיצה על נתון מאפשרת להציג אותו במפה') });
    if (sum.partial) box.insertAdjacentHTML('beforeend', `<p class="ov-wait">${t('הסיכום חלקי בגלל כמות הנתונים.')}</p>`);
    return;
  }
  // אין מה לסכם: עוברים ללשונית הנתונים, והקישורים לאפליקציות עוברים ל"על השכבה"
  const was = tabs.querySelector('[data-t="over"]').getAttribute('aria-selected') === 'true';
  panel('about').append(...[...panel('over').children].filter((x) => x !== box));
  panel('over').remove(); tabs.querySelector('[data-t="over"]').remove();
  if (was) openTab('data');
}
