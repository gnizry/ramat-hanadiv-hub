import { loadConfig } from './config.js';
import { renderLayout } from './layout.js';

const { site } = await loadConfig();
renderLayout('apps', site);

const { types, apps } = await (await fetch('config/apps.json', { cache: 'no-cache' })).json();
const grid = document.getElementById('apps-grid');
const chips = document.getElementById('apps-chips');
const search = document.getElementById('apps-search');
const empty = document.getElementById('apps-empty');
let filter = 'all';

// כרטיס לאפליקציה. הטקסטים נכנסים דרך textContent, לא כ-HTML.
function card(app) {
  const a = document.createElement('a');
  a.className = 'card card--app';
  a.href = app.url;
  a.target = '_blank';
  a.rel = 'noopener';
  a.innerHTML = `
    <span class="card__thumb"><img loading="lazy" alt=""><span class="card__type"></span></span>
    <span class="card__body"><h3></h3><p></p><span class="card__open">פתיחה ↗</span></span>`;
  const img = a.querySelector('img');
  if (app.image) { img.src = app.image; img.onerror = () => img.remove(); } else { img.remove(); }
  a.querySelector('.card__type').textContent = types[app.type] || app.type;
  a.querySelector('h3').textContent = app.title;
  a.querySelector('p').textContent = app.description || '';
  if (app.lang && app.lang !== 'he') a.querySelector('h3').setAttribute('dir', 'auto');
  return a;
}

function render() {
  const q = search.value.trim().toLowerCase();
  grid.replaceChildren();
  const shown = apps.filter((a) =>
    (filter === 'all' || a.type === filter) &&
    (!q || `${a.title} ${a.description}`.toLowerCase().includes(q)));
  shown.forEach((a) => grid.appendChild(card(a)));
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
render();
