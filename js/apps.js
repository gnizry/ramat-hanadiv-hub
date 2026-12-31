import { loadConfig } from './config.js';
import { renderLayout } from './layout.js';
import { appCard } from './appcard.js';
import { altQuery } from './keyboard.js';
import { isRH } from './auth.js';

const { site } = await loadConfig();
renderLayout('apps', site);

const { types, apps } = await (await fetch('config/apps.json', { cache: 'no-cache' })).json();
const grid = document.getElementById('apps-grid');
const chips = document.getElementById('apps-chips');
const search = document.getElementById('apps-search');
const empty = document.getElementById('apps-empty');
let filter = 'all';
const GROUPS = [['analysis', 'ניתוחי נתונים'], ['app', 'אפליקציות'], ['story', 'מפות סיפור'], ['map', 'מפות']];

function render() {
  const q = search.value.trim().toLowerCase();
  grid.replaceChildren();
  const find = (s) => apps.filter((a) =>
    (!a.orgOnly || isRH()) &&
    (filter === 'all' || a.type === filter) &&
    (!s || `${a.title} ${a.description}`.toLowerCase().includes(s)));
  // אין תוצאות? אולי הוקלד בפריסת מקלדת לא נכונה
  let shown = find(q);
  if (!shown.length && altQuery(q)) shown = find(altQuery(q));
  // החדשות (שנבנו באתר) ראשונות, ואחריהן היישומים הקודמים מ-ArcGIS תחת כותרת נפרדת
  const fresh = shown.filter((a) => a.new), older = shown.filter((a) => !a.new);
  if (filter === 'all' && !q) { // בלי סינון: כותרת לכל סוג, כדי שקל יהיה להתמצא
    GROUPS.forEach(([type, title]) => {
      const list = fresh.filter((a) => a.type === type);
      if (list.length) grid.insertAdjacentHTML('beforeend', `<h2 class="cards__type">${title}</h2>`);
      list.forEach((a) => grid.appendChild(appCard(a, types)));
    });
  } else fresh.forEach((a) => grid.appendChild(appCard(a, types)));
  if (fresh.length && older.length) grid.insertAdjacentHTML('beforeend', '<h2 class="cards__split">אפליקציות קודמות</h2>');
  older.forEach((a) => grid.appendChild(appCard(a, types)));
  empty.hidden = shown.length > 0;
}

[['all', 'הכול'], ...Object.entries(types)].forEach(([id, label]) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'chip' + (id === 'all' ? ' is-on' : '');
  b.textContent = label;
  b.addEventListener('click', () => {
    filter = id;
    chips.querySelectorAll('.chip').forEach((c) => c.classList.toggle('is-on', c === b));
    render();
  });
  chips.appendChild(b);
});
search.addEventListener('input', render);
window.addEventListener('rh-auth', render);
render();
