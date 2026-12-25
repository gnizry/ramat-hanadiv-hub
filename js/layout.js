// כותרת ותחתית משותפות לכל הדפים. כדי להוסיף דף לתפריט, מוסיפים שורה ל-PAGES.
import { languageSwitcher } from './i18n.js';
import { signinControl } from './signin.js';
const PAGES = [
  { id: 'home', label: 'דף הבית', href: 'index.html' },
  { id: 'map', label: 'אטלס<span class="nav-long"> רמת הנדיב</span>', href: 'map.html' },
  { id: 'apps', label: 'אפליקציות', href: 'apps.html' },
  { id: 'data', label: 'נתונים', href: 'data.html' },
  { id: 'about', label: 'אודות', href: 'about.html' },
];

export function renderLayout(current, site, { footer = true } = {}) {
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
  }
  const foot = document.getElementById('site-footer');
  if (foot && footer) {
    foot.className = 'site-footer';
    foot.innerHTML = `
      <p>רמת הנדיב · מפות ומידע גיאוגרפי</p>
      <p><a href="${site.links.ramatHanadivSite}" target="_blank" rel="noopener">לאתר רמת הנדיב</a></p>`;
  }
}
