import { loadConfig, layerKey, presetLayers } from './config.js';
import { renderLayout } from './layout.js';
import { appCard } from './appcard.js';
import { isRH } from './auth.js';
import { nowData, nowCards } from './now.js';

const { site, categories } = await loadConfig();
renderLayout('home', site);

// הטקסטים של דף הנחיתה נערכים ב-config/site.json
document.getElementById('hero-title').textContent = site.home.heroTitle;
document.getElementById('hero-text').textContent = site.home.heroText;
document.getElementById('hero-cta').textContent = site.home.ctaLabel;
document.getElementById('hero').style.setProperty('--hero-image', `url("${new URL(site.home.heroImage, location.href).href}")`);

// כרטיס לכל קטגוריה. הקישור פותח את המפה כשהקטגוריה כבר דולקת.
const cards = document.getElementById('cards');
categories.forEach((cat) => {
  const a = document.createElement('a');
  a.className = 'card';
  const v = cat.view ? `map=${cat.view.zoom}/${cat.view.center[1]}/${cat.view.center[0]}&` : '';
  a.href = `map.html#${v}layers=${presetLayers(cat, categories).map(layerKey).join(',')}`;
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
const drawFeatured = () => featured.replaceChildren(...apps.filter((a) => a.featured && (!a.orgOnly || isRH())).map((app) => appCard(app, types)));
drawFeatured();
window.addEventListener('rh-auth', drawFeatured);

// "מה קורה עכשיו בטבע": אם הנתונים לא נטענו, החלק פשוט לא מוצג
nowData().then((d) => {
  document.getElementById('now').innerHTML = nowCards(d);
  document.getElementById('now-section').hidden = false;
}).catch((e) => console.warn('now', e));
