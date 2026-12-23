// דף קטלוג והורדה. נבנה מאותו config/layers.json של המפה (שכבה עם download:false לא מופיעה).
import { loadConfig } from './config.js';
import { renderLayout } from './layout.js';
import { downloadUrl, resolveLayerId, serviceLinks, adaptButtons, FORMATS } from './download.js';
import { openPreview } from './preview.js';
import { altQuery } from './keyboard.js';

const { site, categories } = await loadConfig();
renderLayout('data', site);

const list = document.getElementById('data-list');
const chips = document.getElementById('data-chips');
const search = document.getElementById('data-search');
const empty = document.getElementById('data-empty');
let filter = 'all';

function row(layer, cat) {
  const li = document.createElement('div');
  li.className = 'data-row';
  li.innerHTML = `<div class="data-row__main"><strong></strong><small></small></div><div class="data-row__btns"></div>`;
  li.querySelector('strong').textContent = layer.title;
  li.querySelector('small').textContent = cat.title;
  const btns = li.querySelector('.data-row__btns');
  const pv = document.createElement('button');
  pv.type = 'button';
  pv.className = 'btn-dl btn-dl--preview';
  pv.textContent = 'תצוגה מקדימה';
  pv.addEventListener('click', () => openPreview(layer, cat, site));
  if (layer.download !== false) btns.appendChild(pv);
  if (layer.sourceItemId) { // תצלום אוויר: הורדת קובץ המקור (פריט ציבורי באונליין, בדרך כלל zip)
    const a = document.createElement('a');
    a.className = 'btn-dl';
    a.href = `${site.portalUrl}/sharing/rest/content/items/${layer.sourceItemId}/data`;
    a.target = '_blank'; a.rel = 'noopener';
    a.textContent = layer.sourceFormat ? `הורדת אורתופוטו ${layer.sourceFormat} (zip, ${layer.sourceSize})` : 'הורדת קובץ המקור (zip)';
    btns.appendChild(a);
  }
  (layer.download === false ? [] : FORMATS).forEach((f) => {
    const a = document.createElement('a');
    a.className = 'btn-dl';
    a.classList.add('is-wait');
    resolveLayerId(layer, site.portalUrl).then((id) => {
      if (id == null) { a.remove(); return; }
      a.href = downloadUrl({ ...layer, layerId: id }, f.id);
      a.classList.remove('is-wait');
    });
    a.target = '_blank';
    a.rel = 'noopener';
    a.textContent = f.label;
    a.dataset.format = f.id;
    btns.appendChild(a);
  });
  if (layer.download !== false) adaptButtons(btns, layer, site.portalUrl);
  const dev = document.createElement('button');
  dev.type = 'button';
  dev.className = 'btn-dl btn-dl--ghost';
  dev.textContent = 'קישור למפתחים';
  dev.setAttribute('aria-expanded', 'false');
  dev.addEventListener('click', () => toggleDev(li, dev, layer));
  btns.appendChild(dev);
  const info = document.createElement('a');
  info.className = 'btn-dl btn-dl--ghost';
  info.href = `${site.portalUrl}/home/item.html?id=${layer.sourceItemId || layer.itemId}`;
  info.target = '_blank';
  info.rel = 'noopener';
  info.textContent = 'פרטים';
  btns.appendChild(info);
  return li;
}

// חלונית מתחת לשורה עם כתובות השירות וכפתור העתקה (נבנית בפתיחה הראשונה)
async function toggleDev(li, btn, layer) {
  let box = li.querySelector('.dev');
  const open = !box || box.hidden;
  btn.setAttribute('aria-expanded', String(open));
  if (box) { box.hidden = !open; return; }
  box = document.createElement('div'); box.className = 'dev'; box.textContent = 'טוען…';
  li.appendChild(box);
  const links = await serviceLinks(layer, site.portalUrl).catch(() => []);
  box.textContent = links.length ? '' : 'לא נמצאה כתובת שירות לשכבה זו.';
  links.forEach(([label, url]) => {
    const r = document.createElement('div'); r.className = 'dev__row';
    r.innerHTML = '<span></span><a target="_blank" rel="noopener" dir="ltr"></a><button type="button" class="btn-dl btn-dl--ghost">העתקה</button>';
    r.children[0].textContent = label;
    r.children[1].textContent = url; r.children[1].href = /\?/.test(url) ? url : `${url}?f=html`;
    r.children[2].addEventListener('click', async (e) => {
      try { await navigator.clipboard.writeText(url); e.target.textContent = 'הועתק ✓'; }
      catch { getSelection().selectAllChildren(r.children[1]); e.target.textContent = 'סומן להעתקה'; }
      setTimeout(() => { e.target.textContent = 'העתקה'; }, 2000);
    });
    box.appendChild(r);
  });
}

function render() {
  const q = search.value.trim().toLowerCase();
  const find = (s) => categories.filter((c) => filter === 'all' || c.id === filter).flatMap((cat) =>
    cat.layers.filter((l) => (l.download !== false || l.sourceItemId) && (!s || l.title.toLowerCase().includes(s))).map((l) => [l, cat]));
  // אין תוצאות? אולי הוקלד בפריסת מקלדת לא נכונה (אנגלית במקום עברית או להפך)
  let shown = find(q);
  if (!shown.length && altQuery(q)) shown = find(altQuery(q));
  list.replaceChildren(...shown.map(([l, cat]) => row(l, cat)));
  empty.hidden = shown.length > 0;
}

[['all', 'הכול'], ...categories.filter((c) => c.layers.some((l) => l.download !== false || l.sourceItemId)).map((c) => [c.id, c.title])]
  .forEach(([id, label]) => {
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
// קישור עמוק מהמפה: data.html#q=שם שכבה מסנן את הרשימה לשכבה הזו
const hq = new URLSearchParams(location.hash.slice(1)).get('q');
if (hq) search.value = hq;
search.addEventListener('input', render);
render();
