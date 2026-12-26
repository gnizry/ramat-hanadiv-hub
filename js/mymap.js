// "המפה שלי": שמירת המבט, השכבות הדולקות, הרקע ועיצוב השכבות, לפעם הבאה.
// תמיד נשמר בדפדפן. משתמש מחובר שומר גם בתוכן שלו ב-ArcGIS Online (פריט פרטי), וכך המפה זמינה בכל מחשב.
import { getSession } from './auth.js';
import { t } from './i18n.js';

const MAX_INLINE = 1500000; // תוכן שכבה גדול מזה לא נכנס לאחסון הדפדפן
const KEY = 'rh.mymap', PENDING = 'rh.mymap.apply', TAG = 'rh-atlas-mymap';
const REST = 'https://www.arcgis.com/sharing/rest';
const read = (store, key) => { try { return JSON.parse(store.getItem(key) || 'null'); } catch { return null; } };
const write = (store, key, v) => { try { if (v) store.setItem(key, JSON.stringify(v)); else store.removeItem(key); return true; } catch { return false; } };

// נקרא לפני שהמפה נבנית: מחזיר את המפה שיש להחיל, ואם צריך מעדכן את הכתובת
// lastVisit: המצב מהביקור הקודם באותה לשונית, שגובר על המפה השמורה
export function bootMyMap(lastVisit) {
  const pending = read(sessionStorage, PENDING), saved = pending || read(localStorage, KEY);
  write(sessionStorage, PENDING, null);
  // קישור עם פרטים בכתובת גובר על המפה השמורה
  if (!saved?.hash || (!pending && (!saved.auto || location.hash || lastVisit))) return null;
  history.replaceState(null, '', `${location.pathname}${location.search}${saved.hash}`);
  return saved;
}

async function call(path, params) {
  const s = getSession();
  const body = new URLSearchParams({ f: 'json', token: s.token, ...params });
  const r = await (await fetch(`${REST}/${path}`, { method: 'POST', body })).json();
  if (r.error) throw new Error(r.error.message);
  return r;
}
const userPath = () => `content/users/${encodeURIComponent(getSession().username)}`;
// חיפוש ולא רשימת התוכן, כדי למצוא את הפריט גם אם יש הרבה פריטים או שהוא הועבר לתיקייה
async function findItem() {
  const r = await call('search', { q: `owner:"${getSession().username}" AND typekeywords:"${TAG}"`, num: 1, sortField: 'modified', sortOrder: 'desc' });
  return r.results[0] || null;
}
async function saveOnline(map) {
  const item = await findItem();
  const params = {
    title: 'אטלס רמת הנדיב – המפה שלי', type: 'Web Mapping Application', typeKeywords: TAG,
    tags: 'אטלס רמת הנדיב', snippet: 'המפה שנשמרה באטלס רמת הנדיב',
    url: `${location.origin}${location.pathname}${map.hash}`, text: JSON.stringify(map),
  };
  await call(item ? `${userPath()}/items/${item.id}/update` : `${userPath()}/addItem`, params);
}
async function loadOnline() {
  const item = await findItem();
  if (!item) return null;
  const s = getSession();
  const data = await (await fetch(`${REST}/content/items/${item.id}/data?token=${encodeURIComponent(s.token)}`)).json();
  return data?.hash ? data : null;
}
async function removeOnline() {
  const item = await findItem();
  if (item) await call(`${userPath()}/items/${item.id}/delete`, {});
}

export function initMyMap(ctx, boot) {
  // עיצוב השכבות מוחל אחרי שהשכבה נטענה
  if (boot?.styles) {
    const left = new Map(Object.entries(boot.styles));
    let tries = 60;
    const timer = setInterval(async () => {
      for (const [key, style] of left) {
        const L = ctx.cache.get(key);
        if (!ctx.mounted.has(key) || !L) continue;
        left.delete(key);
        L.opts = style.opts || {};
        if (style.popup === false) L.popup = false;
        try { await ctx.remount(key); } catch (e) { console.warn('mymap', e); }
      }
      if (!left.size || --tries <= 0) clearInterval(timer);
    }, 500);
  }

  // שכבות שנוצרו בדפדפן (שרטוט, תוצאת ניתוח) קיימות רק בזיכרון: שומרים את התוכן שלהן
  async function userLayers() {
    const out = [];
    let skipped = 0;
    for (const x of ctx.userLayers()) {
      let url = x.item.ext?.url;
      if (url?.startsWith('blob:')) {
        try { const text = await (await fetch(url)).text(); url = text.length < MAX_INLINE ? `data:application/json,${encodeURIComponent(text)}` : null; } catch { url = null; }
        if (!url) { skipped++; continue; }
      }
      // אסימון כניסה לא נשמר לעולם
      out.push(url ? { ...x, item: { ...x.item, ext: { ...x.item.ext, url: url.startsWith('data:') ? url : url.replace(/([?&])token=[^&]*&?/, '$1').replace(/[?&]$/, '') } } } : x);
    }
    return { list: out, skipped };
  }
  const restore = () => { if (boot?.layers?.length) ctx.restoreUserLayers(boot.layers, boot.webmap).catch((e) => console.warn('mymap', e)); };
  restore();
  // כניסה או יציאה מסירות את שכבות המפה מהאונליין: מחזירים אותן
  window.addEventListener('rh-auth', () => setTimeout(restore, 0));

  const current = async (auto) => {
    ctx.saveHash();
    const styles = {};
    ctx.mounted.forEach((key) => {
      const L = ctx.cache.get(key);
      if (L && (Object.keys(L.opts || {}).length || L.popup === false)) styles[key] = { opts: L.opts, popup: L.popup !== false };
    });
    const { list, skipped } = await userLayers();
    return [{ v: 1, saved: new Date().toISOString(), auto, hash: location.hash, styles, layers: list, webmap: ctx.webmapInfo }, skipped];
  };
  const open = (map) => {
    write(sessionStorage, PENDING, map);
    history.replaceState(null, '', `${location.pathname}${location.search}${map.hash}`);
    location.reload();
  };
  const when = (m) => new Date(m.saved).toLocaleString('he-IL', { dateStyle: 'short', timeStyle: 'short' });

  const button = Object.assign(document.createElement('button'), { type: 'button', className: 'mymap-btn', textContent: t('המפה שלי') });
  const clear = document.querySelector('#clear-layers');
  clear.before(button);
  const dialog = document.createElement('dialog'); dialog.className = 'how-dialog mymap';
  document.body.append(dialog);
  dialog.addEventListener('click', (e) => { if (e.target === dialog || e.target.closest('[data-close]')) dialog.close(); });

  async function draw(message = '') {
    const local = read(localStorage, KEY), signed = !!getSession();
    dialog.innerHTML = `<header><h2>${t('המפה שלי')}</h2><button type="button" data-close aria-label="${t('סגירה')}">×</button></header>
      <p>${t('נשמרים: המבט, השכבות הדולקות, שכבות שהוספתם, מפת הרקע, והצבעים, הסמלים והתוויות שבחרתם.')}</p>
      <label class="mymap-auto"><input type="checkbox" data-auto ${local?.auto === false ? '' : 'checked'}> ${t('לפתוח את המפה שלי בפעם הבאה')}</label>
      <div class="mymap-actions"><button type="button" data-save>${t('שמירת המפה הנוכחית')}</button>
        ${local ? `<button type="button" data-open>${t('פתיחת המפה השמורה')}</button><button type="button" data-drop>${t('מחיקה')}</button>` : ''}
        ${signed ? `<button type="button" data-cloud>${t('פתיחה מהחשבון שלי')}</button>` : ''}</div>
      <p class="mymap-note">${local ? `<span>${t('נשמרה בדפדפן הזה')}:</span> <bdi>${when(local)}</bdi>` : ''}</p>
      <p class="mymap-note">${signed ? t('אתם מחוברים, ולכן המפה נשמרת גם בתוכן שלכם ב-ArcGIS Online, כפריט פרטי.') : t('כדי שהמפה תהיה זמינה גם במחשבים אחרים, התחברו לפני השמירה.')}</p>
      <p class="mymap-note" role="status">${message}</p>`;
    const q = (s) => dialog.querySelector(s);
    q('[data-auto]').addEventListener('change', (e) => { const m = read(localStorage, KEY); if (m) write(localStorage, KEY, { ...m, auto: e.target.checked }); });
    q('[data-save]').addEventListener('click', async (e) => {
      e.target.disabled = true;
      const [map, skipped] = await current(q('[data-auto]').checked);
      let note = write(localStorage, KEY, map) ? t('המפה נשמרה.') : t('הדפדפן חוסם שמירה.');
      if (getSession()) {
        try { await saveOnline(map); note = t('המפה נשמרה בדפדפן ובחשבון שלכם.'); }
        catch (err) { console.warn('mymap', err); note = t('המפה נשמרה בדפדפן. השמירה בחשבון לא הצליחה (ייתכן שאין הרשאה ליצור תוכן).'); }
      }
      draw(skipped ? `${note} ${t('שכבות גדולות מדי שלא נשמרו')}: ${skipped}` : note);
    });
    q('[data-open]')?.addEventListener('click', () => open(read(localStorage, KEY)));
    q('[data-drop]')?.addEventListener('click', async () => {
      write(localStorage, KEY, null);
      // המחיקה היא רק של הפריט שהאטלס עצמו יצר
      if (getSession()) await removeOnline().catch((err) => console.warn('mymap', err));
      draw(t('המפה השמורה נמחקה.'));
    });
    q('[data-cloud]')?.addEventListener('click', async () => {
      try {
        const map = await loadOnline();
        if (!map) { draw(t('אין עדיין מפה שמורה בחשבון.')); return; }
        write(localStorage, KEY, map);
        open(map);
      } catch (err) { console.warn('mymap', err); draw(t('לא הצלחנו לקרוא מהחשבון.')); }
    });
  }
  button.addEventListener('click', () => { draw(); dialog.showModal(); });
  // כניסה במחשב שאין בו עדיין מפה שמורה: מציעים את המפה מהחשבון
  window.addEventListener('rh-auth', async () => {
    if (!getSession() || read(localStorage, KEY)) return;
    try { if (await loadOnline()) { draw(t('נמצאה מפה שמורה בחשבון שלכם.')); dialog.showModal(); } } catch (e) { console.warn('mymap', e); }
  });
}
