import { loadConfig, layerKey } from './config.js';
import { renderLayout } from './layout.js';
import { appCard } from './appcard.js';

const { site, categories } = await loadConfig();
renderLayout('home', site);

// הטקסטים של דף הנחיתה נערכים ב-config/site.json
document.getElementById('hero-title').textContent = site.home.heroTitle;
document.getElementById('hero-text').textContent = site.home.heroText;
document.getElementById('hero-cta').textContent = site.home.ctaLabel;
document.getElementById('hero').style.setProperty('--hero-image', `url("${new URL(site.home.heroImage, location.href).href}")`);

// כרטיס לכל קטגוריה. הקישור פותח את המפה כשהקטגוריה כבר דולקת.
const cards = document.getElementById('cards');
// שכבות הבסיס (שמות מקומות, גבול) שדולקות תמיד בפתיחה רגילה – מצרפים אותן לכל קישור קטגוריה
const baseLayers = categories.flatMap((c) => c.layers).filter((l) => l.visible && !l.alwaysOn).map(layerKey);
categories.forEach((cat) => {
  const a = document.createElement('a');
  a.className = 'card';
  // תצלומי אוויר הם בלעדיים, לכן רק הראשון
  // קטגוריה עם preset (חירום): כל השכבות שלה ועוד שכבות נלוות; אחרת שלוש הראשונות
  const first = cat.preset
    ? [...cat.layers, ...categories.flatMap((c) => c.layers).filter((l) => cat.preset.layers.includes(l.itemId))].map(layerKey)
    : cat.layers.slice(0, cat.id === 'imagery' ? 1 : 3).map(layerKey);
  a.href = `map.html#layers=${[...new Set([...baseLayers, ...first])].join(',')}`;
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
apps.filter((a) => a.featured).forEach((app) => featured.appendChild(appCard(app, types)));
