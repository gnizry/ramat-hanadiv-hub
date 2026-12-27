// טבלת "כל הנתונים" של דשבורד: חיפוש, מיון, הורדה ל-Excel ול-CSV, וקישורים לשכבה באטלס ולדף ההורדות.
import { t, lang } from './i18n.js';
import { esc } from './own-common.js';
import { tableWorkbook } from './xlsx-export.js';
import { linkedData } from './linked-data.js';

const PAGE = 100;
const save = (blob, name) => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
};

// layers: [{ title (שם השכבה באטלס), key (itemId או itemId:layerId) }]
export const layerLinks = (layers) => `<ul class="dp-links">${layers.map((l) => `<li><span data-i18n-skip>${esc(l.title)}</span> <a href="map.html#layers=${l.key}">${t('הצגה באטלס')}</a> · <a href="data.html#q=${encodeURIComponent(l.title)}">${t('הורדת השכבה המלאה')}</a></li>`).join('')}</ul>`;

// columns: שמות העמודות. rows(): שורות לפי הסינון הנוכחי (מערך של מערכים). מחזיר פונקציית רענון
export function dataPanel(host, { columns, rows, name, layers = [] }) {
  host.innerHTML = `${layers.length ? '<section class="db-card ld"></section>' : ''}<section class="db-card" data-all><header><h2>${t('כל הנתונים')}</h2></header>
    <p class="db-note">${t('הטבלה וההורדה כוללות את השורות לפי הסינון הנוכחי. לחיצה על כותרת עמודה ממיינת.')}</p>
    <div class="dp-bar"><input type="search" aria-label="${t('חיפוש בטבלה')}" placeholder="${t('חיפוש בטבלה')}"><button type="button" class="db-btn" data-dp="xlsx">${t('הורדה ל-Excel')}</button><button type="button" class="db-btn" data-dp="csv">${t('הורדת CSV')}</button><output></output></div>
    <div class="db-xscroll"><table class="dp-table"><thead><tr>${columns.map((c, i) => `<th><button type="button" data-col="${i}">${c}</button></th>`).join('')}</tr></thead><tbody></tbody></table></div>
    <button type="button" class="db-btn" data-dp="more">${t('עוד שורות')}</button></section>
    ${layers.length ? `<section class="db-card"><header><h2>${t('השכבות באטלס ובדף הנתונים')}</h2></header>${layerLinks(layers)}</section>` : ''}`;
  if (layers.length) linkedData(host.querySelector('.ld'), layers);
  const state = { q: '', col: null, dir: 1, shown: PAGE };
  const table = host.querySelector('[data-all]');
  const $ = (s) => table.querySelector(s);
  const current = () => {
    let list = rows();
    if (state.q) list = list.filter((r) => r.some((v) => String(v ?? '').toLowerCase().includes(state.q)));
    if (state.col !== null) {
      const i = state.col;
      list = [...list].sort((a, b) => state.dir * (typeof a[i] === 'number' && typeof b[i] === 'number' ? a[i] - b[i] : String(a[i] ?? '').localeCompare(String(b[i] ?? ''), lang)));
    }
    return list;
  };
  function draw() {
    const list = current();
    $('tbody').innerHTML = list.slice(0, state.shown).map((r) => `<tr>${r.map((v) => `<td>${esc(v)}</td>`).join('')}</tr>`).join('');
    $('output').textContent = `${list.length.toLocaleString('en')} ${t('שורות')}`;
    $('[data-dp="more"]').hidden = list.length <= state.shown;
  }
  $('input').addEventListener('input', (e) => { state.q = e.target.value.trim().toLowerCase(); state.shown = PAGE; draw(); });
  table.addEventListener('click', async (e) => {
    const col = e.target.closest('[data-col]'), act = e.target.closest('[data-dp]')?.dataset.dp;
    if (col) { const i = Number(col.dataset.col); state.dir = state.col === i ? -state.dir : 1; state.col = i; draw(); }
    if (act === 'more') { state.shown += PAGE * 3; draw(); }
    if (act === 'csv') {
      const cell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
      save(new Blob(['\ufeff' + [columns, ...current()].map((r) => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv' }), `${name}.csv`);
    }
    if (act === 'xlsx') save(await tableWorkbook(t('נתונים'), columns, current(), lang !== 'en'), `${name}.xlsx`);
  });
  return () => { state.shown = PAGE; draw(); };
}
