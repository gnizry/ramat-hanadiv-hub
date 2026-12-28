// סטטיסטיקת שימוש ב-Google Analytics 4. פועלת רק כשהוגדר מזהה (G-...) ב-config/site.json ורק אחרי הסכמה.
// ‎?stats=off: הדפדפן הזה לא נספר (‎?stats=on מחזיר). ‎?from=קוד: קישור אישי לבודקים, בקוד ולא בשם (GA אוסרת פרטים מזהים).
// שמות שכבות של משתמש (שהוסיף או מהחשבון שלו), טקסט שהוקלד ומיקום במפה לא נשלחים.
import { t } from './i18n.js';
import { getSession } from './auth.js';

const USER_CATS = ['added', 'webmap', 'my-content', 'org-private'];
const store = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* אחסון חסום */ } return null; };

export function initStats(site) {
  const url = new URL(location.href), p = url.searchParams;
  if (p.has('stats')) { const off = p.get('stats') === 'off'; store('rh.nostats', off ? '1' : null); alert(t(off ? 'הכניסות מהדפדפן הזה לא ייספרו בסטטיסטיקה.' : 'הכניסות מהדפדפן הזה ייספרו שוב.')); }
  if (p.has('from')) store('rh.from', p.get('from').replace(/[^\w-]/g, '').slice(0, 20));
  if (p.has('stats') || p.has('from')) { p.delete('stats'); p.delete('from'); history.replaceState(null, '', url); }
  const id = site.stats?.ga4;
  if (id) document.querySelector('[data-stats]')?.removeAttribute('hidden'); // ההסבר בדף אודות
  if (!id || store('rh.nostats')) return;
  if (store('rh.consent') === 'yes') start(id);
  else if (store('rh.consent') !== 'no') ask(id);
}

function ask(id) {
  const bar = document.createElement('div');
  bar.className = 'stats-ask'; bar.setAttribute('role', 'dialog');
  bar.innerHTML = `<p>${t('האתר משתמש ב-Google Analytics, עם עוגיות, כדי להבין איך משתמשים בו.')}</p>
    <button type="button" data-a="yes">${t('אישור')}</button><button type="button" data-a="no">${t('לא תודה')}</button>`;
  bar.addEventListener('click', (e) => {
    const a = e.target.dataset.a;
    if (!a) return;
    store('rh.consent', a); bar.remove();
    if (a === 'yes') start(id);
  });
  document.body.append(bar);
}

function start(id) {
  const page = location.pathname.split('/').pop().replace('.html', '') || 'index';
  const m = new URLSearchParams(location.search).get('m');
  const name = m ? `${page}-${m}` : page;
  window.dataLayer = window.dataLayer || [];
  function gtag() { window.dataLayer.push(arguments); }
  document.head.append(Object.assign(document.createElement('script'), { src: `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`, async: true }));
  gtag('js', new Date());
  // מי נכנס: צוות רמת הנדיב (מחוברים) או ציבור, וקוד הבודק אם נכנס מקישור אישי. בלי שמות
  const user = getSession();
  gtag('set', 'user_properties', { audience: user ? (user.orgId === '8lB32dT1LAPsoSlg' ? 'rh' : 'signed-in') : 'public', tester: store('rh.from') || '' });
  // בלי החלק שאחרי # (מיקום ושכבות במפה) ובלי פרמטרים אחרים
  const clean = `${location.origin}${location.pathname}${m ? `?m=${m}` : ''}`;
  gtag('config', id, { send_page_view: false, page_location: clean });
  gtag('event', 'page_view', { page_location: clean, page_title: name });

  const send = (event, item) => gtag('event', event, { item, page_name: name });
  const text = (el) => (el.title || el.querySelector('b, span')?.textContent || el.textContent || '').trim().slice(0, 60);
  document.addEventListener('click', (e) => {
    const hit = (s) => e.target.closest?.(s);
    let b;
    if ((b = hit('#tools-menu button, .tool__btn'))) send('tool_use', text(b));
    else if ((b = hit('.dsh-nav [data-page]'))) send('tab_view', `${name}/${b.dataset.page}`);
    else if ((b = hit('[data-base]'))) send('basemap', b.dataset.base);
    else if (hit('[data-dp="xlsx"], [data-dp="csv"], [data-ld="xlsx"], [data-ld="csv"], [data-ld="book"]')) send('download', name);
    else if (hit('.mymap [data-save]')) send('tool_use', 'my-map-save');
  }, true);
  document.addEventListener('change', (e) => {
    const box = e.target;
    if (!box.matches?.('#sidebar-body input[type="checkbox"]') || !box.checked) return;
    if (USER_CATS.includes(box.closest('details[data-cat]')?.dataset.cat)) return;
    const title = box.closest('li')?.querySelector('.switch__label')?.textContent.trim();
    if (title) send('layer_on', title.slice(0, 60));
  }, true);
}
