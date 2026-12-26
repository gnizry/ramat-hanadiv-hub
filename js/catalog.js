// דף קטלוג והורדה. נבנה מאותו config/layers.json של המפה (שכבה עם download:false לא מופיעה).
// שלוש תצוגות (כרטיסים, רשימה, טבלה), חיפוש, סינון לפי קטגוריה וסוג, ומיון. פרטי הפריטים (תמונה, תיאור, עדכון) מ-ArcGIS Online.
import { BUTTERFLY_ITEM, BUTTERFLY_SOCIETY } from './partner-credit.js';
import { loadConfig, layerKey } from './config.js';
import { renderLayout } from './layout.js';
import { downloadUrl, resolveLayerId, serviceLinks, adaptButtons, serviceInfo, FORMATS } from './download.js';
import { openPreview } from './preview.js';
import { altQuery } from './keyboard.js';
import { t, lang } from './i18n.js';

const { site, categories } = await loadConfig();
renderLayout('data', site);

const $ = (id) => document.getElementById(id);
const list = $('data-list'), search = $('data-search'), empty = $('data-empty');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const BORDER = 'abbaafda33bc457998158d8bf818107f';
const TYPES = { point: ['נקודות', '●'], line: ['קווים', '〰'], polygon: ['שטחים', '⬟'], image: ['תצלומים ואריחים', '▦'], other: ['טבלאות ואחר', '≡'] };
const load = (k, d) => { try { return localStorage.getItem(k) || d; } catch { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, v); } catch { /* מצב פרטי */ } };

const state = { view: load('rh.data.view', 'grid'), sort: load('rh.data.sort', 'cat'), rev: false, cat: 'all', types: new Set() };
const entries = categories.flatMap((cat, ci) => cat.layers.filter((l) => l.download !== false || l.sourceItemId)
  .map((l, li) => ({ l, cat, order: ci * 1000 + li, title: l.title, type: null, item: null })));

// --- כפתורים -----------------------------------------------------------------------------
const el = (tag, cls, text) => { const x = document.createElement(tag); if (cls) x.className = cls; if (text != null) x.textContent = text; return x; };
const link = (cls, text, href) => { const a = el('a', cls, text); a.href = href; a.target = '_blank'; a.rel = 'noopener'; return a; };
const remembered = () => { try { return new URLSearchParams(sessionStorage.getItem('rh.map')?.slice(1)).get('layers')?.split(',').filter(Boolean) || []; } catch { return []; } };
const mapHref = (l) => `map.html#layers=${[...new Set([BORDER, ...remembered(), layerKey(l)])].join(',')}`;

// תפריט ההורדה נבנה רק בפתיחה (כדי לא לשלוח עשרות בקשות בטעינת הדף)
function downloadMenu(e) {
  const { l } = e, box = el('div', 'data-row__btns');
  if (l.sourceItemId) box.append(link('btn-dl', l.sourceFormat ? `הורדת אורתופוטו ${l.sourceFormat} (zip, ${l.sourceSize})` : 'הורדת קובץ המקור (zip)', `${site.portalUrl}/sharing/rest/content/items/${l.sourceItemId}/data`));
  if (l.download !== false) {
    FORMATS.forEach((f) => {
      const a = link('btn-dl is-wait', f.label, '#'); a.dataset.format = f.id; box.append(a);
      resolveLayerId(l, site.portalUrl).then((id) => { if (id == null) return a.remove(); a.href = downloadUrl({ ...l, layerId: id }, f.id); a.classList.remove('is-wait'); });
    });
  }
  const dev = el('button', 'btn-dl btn-dl--ghost', 'קישור למפתחים'); dev.type = 'button';
  dev.addEventListener('click', async () => {
    dev.disabled = true;
    const links = await serviceLinks(l, site.portalUrl).catch(() => []);
    const d = el('div', 'dev', links.length ? '' : 'לא נמצאה כתובת שירות לשכבה זו.');
    links.forEach(([label, url]) => {
      const r = el('div', 'dev__row'), a = link('', url, /\?/.test(url) ? url : `${url}?f=html`), copy = el('button', 'btn-dl btn-dl--ghost', 'העתקה');
      a.dir = 'ltr'; copy.type = 'button';
      copy.addEventListener('click', async () => {
        try { await navigator.clipboard.writeText(url); copy.textContent = 'הועתק ✓'; } catch { getSelection().selectAllChildren(a); copy.textContent = 'סומן להעתקה'; }
        setTimeout(() => { copy.textContent = 'העתקה'; }, 2000);
      });
      r.append(el('span', '', label), a, copy); d.append(r);
    });
    box.after(d);
  });
  box.append(dev, link('btn-dl btn-dl--ghost', 'פרטים', `${site.portalUrl}/home/item.html?id=${l.sourceItemId || l.itemId}`));
  if (l.download !== false) adaptButtons(box, l, site.portalUrl);
  return box;
}

const dialog = document.createElement('dialog'); dialog.className = 'dl-dialog'; document.body.append(dialog);
dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
function openDownload(e) {
  const head = el('div', 'dl-head'), close = el('button', 'dl-x', '×'); close.type = 'button'; close.setAttribute('aria-label', 'סגירה'); close.addEventListener('click', () => dialog.close());
  head.append(el('h3', '', e.title), owner(e), close);
  const wrap = el('div', 'dl-body'); wrap.append(downloadMenu(e), el('p', 'dl-note', 'ההורדה מופקת על ידי ArcGIS Hub ועשויה לקחת כמה שניות.'));
  dialog.replaceChildren(head, wrap); dialog.showModal();
}
function actions(e, compact) {
  const box = el('div', 'data-actions');
  const dl = el('button', 'btn-dl', 'הורדה'); dl.type = 'button'; dl.addEventListener('click', () => openDownload(e)); box.append(dl);
  if (e.l.download !== false) { const pv = el('button', 'btn-dl btn-dl--ghost', compact ? 'תצוגה' : 'תצוגה מקדימה'); pv.type = 'button'; pv.addEventListener('click', () => openPreview(e.l, e.cat, site)); box.append(pv); }
  const m = el('a', 'btn-dl btn-dl--ghost', 'במפה'); m.href = mapHref(e.l); box.append(m);
  return box;
}

// --- תצוגות ------------------------------------------------------------------------------
const date = (e) => (e.item?.modified ? new Date(e.item.modified).toLocaleDateString(lang === 'en' ? 'en-GB' : 'he-IL') : '');
const views = (e) => (e.item?.numViews != null ? e.item.numViews.toLocaleString('en') : '');
const catChip = (e) => { const s = el('span', 'data-cat', e.cat.title); s.style.setProperty('--c', e.cat.color || '#0b566f'); return s; };
const typeText = (e) => (e.type ? `${TYPES[e.type][1]} ${TYPES[e.type][0]}` : '');
// שכבה שהנתונים שלה שייכים לגוף אחר: מציינים אותו ליד השם
const owner = (e) => (e.l.itemId === BUTTERFLY_ITEM ? el('small', 'data-owner', `© ${t(BUTTERFLY_SOCIETY)}`) : '');
const typeTag = (e) => { const s = el('span', 'data-type', typeText(e)); s.dataset.key = layerKey(e.l); return s; };
function thumb(e) {
  const box = el('div', 'data-thumb'); box.style.setProperty('--c', e.cat.color || '#0b566f');
  // תמונה אחידה שצוירה מנתוני השכבה (tools/make-thumbs.py); לשכבה חדשה שעדיין אין לה – תמונת הפריט
  const img = el('img'); img.loading = 'lazy'; img.alt = '';
  img.src = `assets/thumbs/${layerKey(e.l).replace(/[^A-Za-z0-9_-]/g, '_')}.svg`;
  img.onerror = () => {
    img.onerror = () => img.remove();
    if (e.item?.thumbnail) img.src = `${site.portalUrl}/sharing/rest/content/items/${e.item.id}/info/${e.item.thumbnail}`; else img.remove();
  };
  box.append(img);
  return box;
}
function card(e) {
  const c = el('article', 'data-card'); c.style.setProperty('--c', e.cat.color || '#0b566f');
  const body = el('div', 'data-card__body'), meta = el('div', 'data-meta');
  meta.append(catChip(e), typeTag(e));
  body.append(meta, el('h3', '', e.title), owner(e));
  if (e.item?.snippet) { const p = el('p', '', e.item.snippet); p.dataset.i18nSkip = ''; body.append(p); }
  if (date(e)) { const s = el('small'); s.append(el('span', '', 'עודכן'), ` ${date(e)}`); body.append(s); }
  c.append(thumb(e), body, actions(e, true));
  return c;
}
function row(e) {
  const r = el('div', 'data-row'), main = el('div', 'data-row__main'), meta = el('div', 'data-meta');
  meta.append(catChip(e), typeTag(e));
  if (date(e)) { const s = el('small'); s.append(el('span', '', 'עודכן'), ` ${date(e)}`); meta.append(s); }
  main.append(el('strong', '', e.title), owner(e), meta);
  r.append(thumb(e), main, actions(e));
  return r;
}
function table(items) {
  const wrap = el('div', 'data-table-wrap'), tb = el('table', 'data-table');
  const cols = [['name', 'שם השכבה'], ['category', 'קטגוריה'], ['type', 'סוג'], ['new', 'עדכון אחרון'], ['views', 'צפיות'], [null, '']];
  const head = tb.createTHead().insertRow();
  cols.forEach(([key, label]) => {
    const th = document.createElement('th'); head.append(th);
    if (!key) return;
    // לחיצה ממיינת לפי העמודה, לחיצה נוספת הופכת את הכיוון
    const on = state.sort === key, down = (key === 'new' || key === 'views') !== state.rev;
    const b = el('button', on ? 'is-on' : '', label); b.type = 'button'; b.addEventListener('click', () => setSort(key, on && !state.rev)); th.append(b);
    b.append(el('i', 'sort-mark', on ? (down ? '▼' : '▲') : '↕'));
    if (on) th.setAttribute('aria-sort', down ? 'descending' : 'ascending');
  });
  const body = tb.createTBody();
  items.forEach((e) => {
    const r = body.insertRow();
    const cells = [el('strong', '', e.title), catChip(e), typeTag(e), document.createTextNode(date(e)), document.createTextNode(views(e)), actions(e, true)];
    cells.forEach((x) => r.insertCell().append(x));
  });
  wrap.append(tb);
  return wrap;
}

// --- סינון, מיון וציור --------------------------------------------------------------------
const byName = (a, b) => a.title.localeCompare(b.title, 'he', { numeric: true });
const SORTS = {
  cat: (a, b) => a.order - b.order, name: byName,
  new: (a, b) => (b.item?.modified || 0) - (a.item?.modified || 0), views: (a, b) => (b.item?.numViews || 0) - (a.item?.numViews || 0),
  type: (a, b) => (a.type || 'z').localeCompare(b.type || 'z') || byName(a, b),
  category: (a, b) => a.cat.title.localeCompare(b.cat.title, 'he') || byName(a, b),
};
function matches(q) {
  const text = (e) => `${e.title} ${e.cat.title} ${e.item?.snippet || ''} ${(e.item?.tags || []).join(' ')}`.toLowerCase();
  const find = (s) => entries.filter((e) => !s || s.split(/\s+/).every((w) => text(e).includes(w)));
  // אין תוצאות? אולי הוקלד בפריסת מקלדת לא נכונה (אנגלית במקום עברית או להפך)
  const found = find(q);
  return !found.length && altQuery(q) ? find(altQuery(q)) : found;
}
function chip(label, count, on, click, colour) {
  const b = el('button', `chip${on ? ' is-on' : ''}`); b.type = 'button'; b.setAttribute('aria-pressed', on);
  if (colour) { const d = el('i', 'chip-dot'); d.style.background = colour; b.append(d); }
  b.append(el('span', '', label), el('em', '', count));
  b.addEventListener('click', click);
  return b;
}
function render() {
  const found = matches(search.value.trim().toLowerCase());
  const inType = (e) => !state.types.size || state.types.has(e.type);
  const inCat = (e) => state.cat === 'all' || e.cat.id === state.cat;
  // המונים בכל סינון מתחשבים בסינונים האחרים
  const forCat = found.filter(inType);
  $('data-chips').replaceChildren(chip('הכול', forCat.length, state.cat === 'all', () => { state.cat = 'all'; render(); }),
    ...categories.filter((c) => entries.some((e) => e.cat === c)).map((c) => chip(c.title, forCat.filter((e) => e.cat === c).length, state.cat === c.id, () => { state.cat = state.cat === c.id ? 'all' : c.id; render(); }, c.color)));
  const forType = found.filter(inCat);
  $('data-types').replaceChildren(...Object.entries(TYPES).filter(([k]) => entries.some((e) => e.type === k)).map(([k, [label]]) =>
    chip(label, forType.filter((e) => e.type === k).length, state.types.has(k), () => { if (!state.types.delete(k)) state.types.add(k); render(); })));
  const shown = found.filter((e) => inCat(e) && inType(e)).sort(SORTS[state.sort] || SORTS.cat);
  if (state.rev) shown.reverse();
  list.className = `data-list data-list--${state.view}`;
  // כותרות הטבלה נצמדות מתחת לסרגל הסינון גם בגלילה
  const bar = document.querySelector('.data-bar');
  const head = document.querySelector('.site-header'), sticky = head && getComputedStyle(head).position === 'sticky' ? head.offsetHeight : 0;
  bar.style.top = `${sticky}px`; // סרגל הסינון נצמד מתחת לכותרת האתר
  list.style.setProperty('--bar-h', `${getComputedStyle(bar).position === 'sticky' ? sticky + bar.offsetHeight : sticky}px`);
  if (state.view === 'table') list.replaceChildren(table(shown));
  else list.replaceChildren(...shown.map(state.view === 'grid' ? card : row));
  empty.hidden = shown.length > 0;
  $('data-count').textContent = shown.length;
  $('data-reset').hidden = !(search.value || state.cat !== 'all' || state.types.size);
}
function setSort(key, rev = false) { state.sort = key; state.rev = rev; save('rh.data.sort', key); $('data-sort').value = key === 'category' ? 'cat' : key; render(); }

$('data-sort').value = state.sort === 'category' ? 'cat' : state.sort;
$('data-sort').addEventListener('change', (e) => setSort(e.target.value));
document.querySelectorAll('[data-view]').forEach((b) => {
  b.setAttribute('aria-pressed', b.dataset.view === state.view);
  b.addEventListener('click', () => {
    state.view = b.dataset.view; save('rh.data.view', state.view);
    document.querySelectorAll('[data-view]').forEach((x) => x.setAttribute('aria-pressed', x === b)); render();
  });
});
$('data-reset').addEventListener('click', () => { search.value = ''; state.cat = 'all'; state.types.clear(); render(); });
$('stat-layers').textContent = entries.length;
$('stat-cats').textContent = new Set(entries.map((e) => e.cat)).size;
// קישור עמוק מהמפה: data.html#q=שם שכבה מסנן את הרשימה לשכבה הזו
const hq = new URLSearchParams(location.hash.slice(1)).get('q');
if (hq) search.value = hq;
search.addEventListener('input', render);
window.addEventListener('resize', render);
render();

// --- פרטים מ-ArcGIS Online (נטענים אחרי שהדף כבר מוצג) ------------------------------------
async function loadItems() {
  const ids = [...new Set(entries.map((e) => e.l.itemId))], items = new Map();
  for (let i = 0; i < ids.length; i += 50) {
    const p = new URLSearchParams({ q: ids.slice(i, i + 50).map((x) => `id:${x}`).join(' OR '), num: '100', f: 'json' });
    const r = await (await fetch(`${site.portalUrl}/sharing/rest/search?${p}`)).json();
    (r.results || []).forEach((it) => items.set(it.id, it));
  }
  entries.forEach((e) => { e.item = items.get(e.l.itemId) || null; });
  const newest = Math.max(...[...items.values()].map((i) => i.modified));
  if (Number.isFinite(newest)) $('stat-date').textContent = new Date(newest).toLocaleDateString(lang === 'en' ? 'en-GB' : 'he-IL');
  render();
}
// סוג הגאומטריה נבדק מול השירות ונשמר בדפדפן
async function loadTypes() {
  let cache = {}; try { cache = JSON.parse(load('rh.data.types', '{}')); } catch { /* מתעלמים */ }
  const queue = entries.filter((e) => { e.type = e.l.sourceItemId ? 'image' : cache[layerKey(e.l)] || null; return !e.type; });
  if (entries.some((e) => e.type)) render();
  if (!queue.length) return;
  let done = 0;
  await Promise.all(Array.from({ length: 8 }, async () => {
    for (let e = queue.shift(); e; e = queue.shift()) {
      try {
        const s = await serviceInfo(e.l, site.portalUrl);
        if (!s) e.type = e.item && /Feature/.test(e.item.type) ? 'other' : 'image';
        else {
          const id = await resolveLayerId(e.l, site.portalUrl);
          const g = (await (await fetch(`${s.url}/${id}?f=json`)).json()).geometryType || '';
          e.type = /Point|Multipoint/.test(g) ? 'point' : /Polyline/.test(g) ? 'line' : /Polygon/.test(g) ? 'polygon' : 'other';
        }
        cache[layerKey(e.l)] = e.type;
        if (++done % 16 === 0) render();
        list.querySelectorAll(`.data-type[data-key="${CSS.escape(layerKey(e.l))}"]`).forEach((x) => { x.textContent = typeText(e); });
      } catch (err) { console.warn(err); }
    }
  }));
  save('rh.data.types', JSON.stringify(cache));
  render();
}
loadItems().catch((e) => console.warn(e)).finally(loadTypes);
