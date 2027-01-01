// כותרת ותחתית משותפות לכל הדפים. כדי להוסיף דף לתפריט, מוסיפים שורה ל-PAGES.
import { initStats } from './stats.js';
import { APP_HELP, appKey } from './app-help.js';
import { languageSwitcher, t } from './i18n.js';
import { guideBody, goPage } from './app-guide.js';
import { aboutPanel } from './app-about.js';
import { signinControl } from './signin.js';
import { accessibility } from './a11y.js';
const PAGES = [
  { id: 'home', label: 'דף הבית', href: 'index.html' },
  { id: 'map', label: 'מפה', href: 'map.html' },
  { id: 'apps', label: 'אפליקציות', href: 'apps.html' },
  { id: 'data', label: 'נתונים', href: 'data.html' },
  { id: 'about', label: 'אודות', href: 'about.html' },
];

// שורת "איפה אנחנו" בכל אפליקציה: כל האפליקציות ← שם האפליקציה (← עמוד פנימי)
let crumbList = null, inner = '', about = null;
// כפתור "איך משתמשים?" בקצה שורת הניווט, עם חלונית הסבר לאפליקציה הנוכחית
function howTo(nav) {
  const help = APP_HELP[appKey()];
  if (!help) return;
  const b = document.createElement('button'); b.type = 'button'; b.className = 'how-btn'; b.textContent = t('איך משתמשים');
  const d = document.createElement('dialog'); d.className = 'how-dialog';
  d.innerHTML = `<header><h2>${t('איך משתמשים')}</h2><button type="button" data-close aria-label="${t('סגירה')}">×</button></header><p>${t(help.what)}</p><div data-i18n-skip>${guideBody()}</div><h3>${t('כדאי לדעת')}</h3><ul>${help.how.map((x) => `<li>${t(x)}</li>`).join('')}</ul>`;
  b.addEventListener('click', () => d.showModal());
  d.addEventListener('click', (e) => {
    const go = e.target.closest('[data-go-page]');
    if (go) goPage(go.dataset.goPage);
    if (go || e.target === d || e.target.closest('[data-close]')) d.close();
  });
  nav.append(b); document.body.append(d);
}
// בסייר הגן ובניתוחי הנתונים ההסבר נפתח מכפתור, כדי שהתוכן יתחיל מיד
const FULL_SCREEN = ['garden', 'irrigation'], DASH = ['monitor', 'birds', 'herb', 'oaks', 'olives', 'dashboard'];
const isDash = () => DASH.includes(location.pathname.split('/').pop().replace('.html', ''));
function aboutButton(nav, panel) {
  const b = document.createElement('button'); b.type = 'button'; b.className = 'about-btn'; b.setAttribute('data-i18n-skip', '');
  b.textContent = panel.querySelector('h2').textContent;
  const d = document.createElement('dialog'); d.className = 'how-dialog about-dialog';
  const close = document.createElement('button'); close.type = 'button'; close.className = 'about-close'; close.textContent = '×'; close.setAttribute('aria-label', t('סגירה'));
  d.append(close, panel);
  b.addEventListener('click', () => d.showModal());
  d.addEventListener('click', (e) => { if (e.target === d || e.target === close) d.close(); });
  nav.append(b); document.body.append(d);
}
function breadcrumbs(header) {
  const nav = document.createElement('nav');
  nav.className = 'crumbs'; nav.setAttribute('aria-label', 'איפה אנחנו באתר');
  nav.innerHTML = '<ol><li><a href="apps.html">כל האפליקציות</a></li><li></li></ol>';
  header.append(nav);
  howTo(nav);
  about = aboutPanel();
  // באפליקציה שתופסת את כל המסך ההסבר נפתח מכפתור, ולא תופס מקום בדף
  if (isDash()) document.body.classList.add('is-dash'); // הניווט עובר לתפריט הצד (dash-shell.js)
  if (about && (isDash() || FULL_SCREEN.includes(appKey()))) { aboutButton(nav, about); about = null; }
  if (about) document.querySelector('main')?.before(about);
  document.body.classList.add('has-crumbs');
  crumbList = nav.querySelector('ol');
  const main = document.querySelector('main');
  // הכותרת הראשית של הדף נטענת לעיתים אחרי הנתונים
  new MutationObserver(drawCrumbs).observe(main || document.body, { childList: true, subtree: true });
  drawCrumbs();
}
let drawn = '';
function drawCrumbs() {
  // ההסבר על המחקר יושב מתחת לכותרת הדף, גם כשהכותרת נטענת מאוחר
  const head = document.querySelector('main .page-head');
  if (head && about && head.nextElementSibling !== about) head.after(about);
  if (!crumbList) return;
  const name = document.querySelector('main h1:not(.ac-title)')?.textContent.trim() || document.title.split(/\s+[–-]\s+/)[0];
  const home = location.pathname.split('/').pop();
  const key = `${name}|${inner}`;
  if (key === drawn) return;
  drawn = key;
  while (crumbList.children.length > 1) crumbList.lastElementChild.remove();
  const add = (text, href) => {
    const li = document.createElement('li'), el = document.createElement(href ? 'a' : 'span');
    el.textContent = text;
    if (href) el.href = href; else el.setAttribute('aria-current', 'page');
    li.append(el); crumbList.append(li);
  };
  if (inner) { add(document.title.split(/\s+[–-]\s+/)[0], `${home}#`); add(inner); } else add(name);
}
export function setCrumb(text = '') { inner = text; drawCrumbs(); }

export function renderLayout(current, site, { footer = true } = {}) {
  initStats(site);
  const header = document.getElementById('site-header');
  if (header) {
    header.className = 'site-header';
    header.innerHTML = `
      <a class="brand" href="index.html">
        <img class="brand__logo" src="assets/logo-ramat-hanadiv.png" alt="רמת הנדיב" width="212" height="38">
        <span class="brand__name">${(site.title.split(/\s*[–-]\s*/)[1] || site.title)}</span>
      </a>
      <nav class="nav" aria-label="ראשי">
        ${PAGES.map((p) => `<a href="${p.href}" ${p.id === current ? 'aria-current="page"' : ''}>${p.label}</a>`).join('')}
      </nav>`;
    // אייקון עזרה: פותח את המדריך למשתמש (לא בתפריט הראשי)
    const help = document.createElement('a');
    help.className = 'help-link'; help.href = 'guide.html'; help.textContent = '?';
    help.title = 'מדריך למשתמש'; help.setAttribute('aria-label', 'מדריך למשתמש');
    if (current === 'guide') help.setAttribute('aria-current', 'page');
    const end = document.createElement('div'); end.className = 'header-end';
    end.append(signinControl(site.auth?.clientId), help, languageSwitcher());
    header.appendChild(end);
    accessibility(header);
    if (current === 'apps' && !/\/apps\.html$/.test(location.pathname)) breadcrumbs(header);
  }
  const foot = document.getElementById('site-footer');
  if (foot && footer) {
    foot.className = 'site-footer';
    foot.innerHTML = `
      <p>רמת הנדיב · מפות ומידע גיאוגרפי</p>
      <p><a href="${site.links.ramatHanadivSite}" target="_blank" rel="noopener">לאתר רמת הנדיב</a> · <a href="accessibility.html">הצהרת נגישות</a></p>`;
  }
}
