import { loadConfig } from './config.js';
import { renderLayout } from './layout.js';

const { site, categories } = await loadConfig();
renderLayout('home', site);

// הטקסטים של דף הנחיתה נערכים ב-config/site.json
document.getElementById('hero-title').textContent = site.home.heroTitle;
document.getElementById('hero-text').textContent = site.home.heroText;
document.getElementById('hero-cta').textContent = site.home.ctaLabel;
document.getElementById('hero').style.setProperty('--hero-image', `url("${site.home.heroImage}")`);

// כרטיס לכל קטגוריה. הקישור פותח את המפה כשהקטגוריה כבר דולקת.
const cards = document.getElementById('cards');
categories.forEach((cat) => {
  const a = document.createElement('a');
  a.className = 'card';
  const first = cat.layers.slice(0, 3).map((l) => `${l.itemId}`).join(',');
  a.href = `map.html#layers=${first}`;
  a.innerHTML = `
    <span class="card__icon"><calcite-icon icon="${cat.icon}" scale="m"></calcite-icon></span>
    <h3></h3><p></p><span class="card__count"></span>`;
  a.querySelector('h3').textContent = cat.title;
  a.querySelector('p').textContent = cat.description || '';
  a.querySelector('.card__count').textContent = `${cat.layers.length} שכבות`;
  cards.appendChild(a);
});

const total = categories.reduce((n, c) => n + c.layers.length, 0);
document.getElementById('stats').innerHTML = `
  <div class="stat"><b>${total}</b>שכבות מידע</div>
  <div class="stat"><b>${categories.length}</b>קטגוריות</div>`;

// אפליקציות מומלצות (featured:true ב-config/apps.json), באותו כרטיס כמו בדף האפליקציות
const { types, apps } = await (await fetch('config/apps.json', { cache: 'no-cache' })).json();
const featured = document.getElementById('featured-apps');
apps.filter((a) => a.featured).forEach((app) => {
  const a = document.createElement('a');
  a.className = 'card card--app';
  a.href = app.url; a.target = '_blank'; a.rel = 'noopener';
  a.innerHTML = `<span class="card__thumb"><img loading="lazy" alt=""><span class="card__type"></span></span>
    <span class="card__body"><h3></h3><p></p><span class="card__open">פתיחה ↗</span></span>`;
  const img = a.querySelector('img');
  if (app.image) { img.src = app.image; img.onerror = () => img.remove(); } else img.remove();
  a.querySelector('.card__type').textContent = types[app.type] || app.type;
  a.querySelector('h3').textContent = app.title;
  a.querySelector('p').textContent = app.description || '';
  featured.appendChild(a);
});
