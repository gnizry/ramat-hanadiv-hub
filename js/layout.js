// כותרת ותחתית משותפות לכל הדפים. כדי להוסיף דף לתפריט, מוסיפים שורה ל-PAGES.
const PAGES = [
  { id: 'home', label: 'דף הבית', href: 'index.html' },
  { id: 'map', label: 'המפה', href: 'map.html' },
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
        <span class="brand__mark" aria-hidden="true">🌿</span>
        <span class="brand__name">${site.title}</span>
      </a>
      <nav class="nav" aria-label="ראשי">
        ${PAGES.map((p) => `<a href="${p.href}" ${p.id === current ? 'aria-current="page"' : ''}>${p.label}</a>`).join('')}
      </nav>`;
  }
  const foot = document.getElementById('site-footer');
  if (foot && footer) {
    foot.className = 'site-footer';
    foot.innerHTML = `
      <p>רמת הנדיב · מפות ונתונים ציבוריים</p>
      <p><a href="${site.links.ramatHanadivSite}" target="_blank" rel="noopener">לאתר רמת הנדיב</a></p>`;
  }
}
