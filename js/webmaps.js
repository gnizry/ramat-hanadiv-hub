// פתיחת מפות מהאונליין (Web Map) למשתמש מחובר: המפות שלי, של הקבוצות שלי ושל הארגון.
// נטענות אותן שכבות, באותו סדר, עם הסימול, הסינון, השקיפות והנראות שנשמרו במפה.
import { acc, textBlock } from './fold.js';
import { t } from './i18n.js';

const SEARCH = 'https://www.arcgis.com/sharing/rest/search';
const PORTAL = 'https://www.arcgis.com/sharing/rest/content/items';
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const merc = (x, y) => [(x * 180) / 20037508.34, (Math.atan(Math.exp((y * Math.PI) / 20037508.34)) * 360) / Math.PI - 90];

// הופך את שכבות המפה לתיאור שהאטלס יודע לטעון. מחזיר גם את שמות השכבות שאין להן תמיכה
export function readWebMap(data) {
  const layers = [], skipped = [], groups = [];
  const walk = (list, parentOpacity, group) => (list || []).forEach((l) => {
    const visible = l.visibility !== false, opacity = parentOpacity * (l.opacity ?? 1);
    if (l.layerType === 'GroupLayer') { // קבוצת שכבות: נשמרת כקבוצה ברשימה, עם הנראות שלה
      const id = `g${groups.length}`;
      groups.push({ id, parent: group, title: l.title || id, visible, exclusive: l.visibilityMode === 'exclusive' });
      return walk(l.layers, opacity, id);
    }
    const url = l.url?.replace(/^http:/, 'https:').replace(/\/$/, '');
    let ext = null;
    if (l.layerType === 'ArcGISFeatureLayer' && url) ext = { url, type: 'arcgis' };
    else if (/ArcGIS(MapService|TiledMapService)Layer/.test(l.layerType) && url) ext = { url, type: 'arcgis' };
    else if (/GeoJSON/i.test(l.layerType || l.type || '') && url) ext = { url, type: 'geojson' };
    else if (/WMS/i.test(l.layerType || l.type || '') && url) ext = { url, type: 'wms', layer: (l.visibleLayers || (l.layers || []).map((x) => x.name)).join() };
    if (!ext) { skipped.push(l.title || l.id); return; }
    const def = l.layerDefinition || {};
    layers.push({
      title: l.title || url.split('/').slice(-3, -2)[0], wmId: l.id || String(layers.length), itemId: l.itemId, ext, visible, group,
      opacity: opacity * (def.drawingInfo?.transparency != null ? 1 - def.drawingInfo.transparency / 100 : 1),
      where: def.definitionExpression, renderer: def.drawingInfo?.renderer, noPopup: l.disablePopup === true,
      labels: Object.fromEntries((l.popupInfo?.fieldInfos || []).filter((f) => f.label).map((f) => [f.fieldName, f.label])),
    });
  });
  walk(data.operationalLayers, 1, null);
  const g = data.initialState?.viewpoint?.targetGeometry;
  const metric = g && [102100, 3857].includes(g.spatialReference?.latestWkid || g.spatialReference?.wkid);
  const bounds = g?.xmin != null ? (metric ? [merc(g.xmin, g.ymin), merc(g.xmax, g.ymax)] : g.spatialReference?.wkid === 4326 ? [[g.xmin, g.ymin], [g.xmax, g.ymax]] : null) : null;
  return { layers, skipped, groups, bounds };
}

// כל השכבות (כולל קבוצות, לפי הסדר שבמפה) והטבלאות, לספירה ולרשימה
export function contents(data) {
  const layers = [];
  const walk = (list, depth) => [...(list || [])].reverse().forEach((l) => {
    const group = l.layerType === 'GroupLayer';
    layers.push({ title: l.title || l.id, group, depth });
    if (group) walk(l.layers, depth + 1);
  });
  walk(data.operationalLayers, 0);
  return { layers, tables: (data.tables || []).map((x) => ({ title: x.title || x.id, depth: 0 })) };
}

// רמת השיתוף של מפה, להצגה ברשימה
const ACCESS = { public: 'ציבורי', org: 'ארגוני', shared: 'משותף לקבוצות', private: 'פרטי' };

// לשונית "מפות" בחלונית הוספת השכבות. ברירת המחדל: כל מפות הארגון שהמשתמש רשאי לראות
export function renderWebMaps(ctx, host, { session, groups, onDone }) {
  host.innerHTML = `<div class="acct-row">
      <select data-wm-scope aria-label="אילו מפות להציג">${session.orgId ? '<option value="org">כל מפות הארגון</option>' : ''}<option value="mine">המפות שלי</option>
        ${groups.length ? `<option value="groups">כל הקבוצות שלי</option><optgroup label="קבוצה מסוימת">${groups.map((g) => `<option value="g:${esc(g.id)}" data-i18n-skip>${esc(g.title)}</option>`).join('')}</optgroup>` : ''}</select>
      <input type="search" data-wm-q placeholder="חיפוש מפה…" aria-label="חיפוש מפה"></div>
    <div class="acct-msg" data-wm-msg></div><ul class="acct-list" data-wm-list></ul>
    <button type="button" class="acct-more" data-wm-more hidden>עוד תוצאות</button>`;
  const q = (s) => host.querySelector(s);
  const msg = q('[data-wm-msg]'), list = q('[data-wm-list]');
  let next = 1, run = 0;
  async function search(fresh) {
    const id = ++run;
    if (fresh) { next = 1; list.innerHTML = ''; }
    const scope = q('[data-wm-scope]').value, text = q('[data-wm-q]').value.trim();
    const where = scope === 'mine' ? `owner:"${session.username}"` : scope === 'org' ? `orgid:${session.orgId}`
      : scope === 'groups' ? `(${groups.slice(0, 50).map((g) => `group:${g.id}`).join(' OR ')})` : `group:${scope.slice(2)}`;
    const p = new URLSearchParams({ q: [text ? `(${text})` : '', 'type:"Web Map"', 'NOT type:"Web Mapping Application"', where].filter(Boolean).join(' AND '), num: '30', start: String(next), sortField: 'title', sortOrder: 'asc', f: 'json', token: session.token });
    msg.textContent = 'מחפש…';
    try {
      const r = await (await fetch(`${SEARCH}?${p}`)).json();
      if (id !== run) return;
      if (r.error) throw new Error(r.error.message);
      r.results.forEach((it) => {
        const li = document.createElement('li');
        li.className = 'wm-item';
        li.innerHTML = `<div data-i18n-skip><strong>${esc(it.title)}</strong><small>${esc(it.owner)} · ${new Date(it.modified).toLocaleDateString('he-IL')} · ${t(ACCESS[it.access] || 'לא ציבורי')}</small><small class="wm-count"></small></div><button type="button" class="wm-info" aria-label="פרטים על המפה" title="פרטים על המפה" aria-expanded="false">i</button><button type="button" data-open>פתיחה</button>`;
        li.querySelector('[data-open]').addEventListener('click', (e) => open(it, e.target));
        li.querySelector('.wm-info').addEventListener('click', (e) => details(it, li, e.currentTarget));
        list.append(li);
        count(it, li.querySelector('.wm-count'));
      });
      next = r.nextStart;
      q('[data-wm-more]').hidden = !(next > 0);
      msg.textContent = r.total ? `${t('מפות')}: ${r.total}` : t('לא נמצאו מפות');
    } catch (e) { msg.textContent = e.message; }
  }
  // נתוני המפה נקראים פעם אחת לכל מפה, לספירה ולחלון הפרטים
  const cache = new Map();
  const dataOf = (id) => cache.get(id) || cache.set(id, ctx.j(`${PORTAL}/${id}/data?f=json`).then((d) => { if (d.error) throw new Error(d.error.message); return d; })).get(id);
  async function count(item, el) {
    try {
      const { layers, tables } = contents(await dataOf(item.id));
      el.textContent = `${layers.filter((l) => !l.group).length} ${t('שכבות')}${tables.length ? ` · ${tables.length} ${t('טבלאות')}` : ''}`;
    } catch { el.textContent = ''; }
  }
  async function details(item, li, button) {
    const old = li.querySelector('.wm-details');
    button.setAttribute('aria-expanded', String(!old));
    if (old) return old.remove();
    const box = document.createElement('div');
    box.className = 'wm-details';
    box.innerHTML = '<p>טוען…</p>';
    li.append(box);
    let c = { layers: [], tables: [] };
    try { c = contents(await dataOf(item.id)); } catch { /* מציגים את פרטי הפריט גם בלי רשימה */ }
    const plain = (html) => new DOMParser().parseFromString(String(html || '').replace(/<(br|\/p|\/div|\/li)[^>]*>/gi, '$&\n'), 'text/html').body.textContent.replace(/\n{3,}/g, '\n\n').trim();
    const day = (v) => (v ? new Date(v).toLocaleDateString('he-IL') : '');
    const rows = [['בעלים', item.owner], ['נוצר', day(item.created)], ['עדכון הפריט', day(item.modified)],
      ['תגיות', (item.tags || []).join(', ')], ['מקור וקרדיט', plain(item.accessInformation)], ['תנאי שימוש', plain(item.licenseInfo)], ['צפיות', item.numViews?.toLocaleString('en-US')]].filter(([, v]) => v);
    const names = (title, list) => (list.length ? acc(title, `<ul data-i18n-skip>${list.map((x) => `<li style="margin-inline-start:${x.depth * 14}px"${x.group ? ' class="wm-group"' : ''}>${esc(x.title)}</li>`).join('')}</ul>`, list.filter((x) => !x.group).length) : '');
    box.innerHTML = `${textBlock('תקציר', plain(item.snippet))}${textBlock('תיאור', plain(item.description))}<dl>${rows.map(([k, v]) => `<dt>${k}</dt><dd data-i18n-skip>${esc(v)}</dd>`).join('')}</dl>${names('שכבות', c.layers)}${names('טבלאות', c.tables)}
      <p><a class="ext" href="https://www.arcgis.com/home/item.html?id=${encodeURIComponent(item.id)}" target="_blank" rel="noopener">לדף המקור</a></p>`;
  }
  async function open(item, button) {
    button.disabled = true; msg.textContent = 'טוען את המפה…';
    try {
      const data = await dataOf(item.id);
      const map = readWebMap(data);
      if (!map.layers.length) throw new Error(t('אין במפה שכבות שאפשר להציג כאן'));
      await ctx.openWebMap(item, map);
      msg.textContent = map.skipped.length ? `${t('שכבות שלא נטענו כאן')}: ${map.skipped.join(', ')}` : t('המפה נפתחה');
      onDone(!map.skipped.length);
    } catch (e) { msg.textContent = e.message; }
    button.disabled = false;
  }
  q('[data-wm-scope]').addEventListener('change', () => search(true));
  let timer; q('[data-wm-q]').addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => search(true), 350); });
  q('[data-wm-more]').addEventListener('click', () => search(false));
  search(true);
}
