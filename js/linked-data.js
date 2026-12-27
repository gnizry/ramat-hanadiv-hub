// "כל השכבות והטבלאות": בלשונית הנתונים של כל מחקר מוצגות כל השכבות והטבלאות של המקור, עם הקשרים ביניהן,
// צפייה בשורות והורדה ל-CSV ול-Excel. ההורדה כאן היא של הטבלה המלאה, בלי הסינון של הדף.
import { t, lang } from './i18n.js';
import { esc, getJSON } from './own-common.js';
import { isHidden } from './private-fields.js';
import { HEB_NAMES } from './table-names.js';
import { buildWorkbook, tableWorkbook } from './xlsx-export.js';

const ITEMS = 'https://www.arcgis.com/sharing/rest/content/items';
const nameOf = (d) => HEB_NAMES[d.name] || d.name;
const num = (v) => (v == null ? '–' : v.toLocaleString('en-US'));
const save = (blob, name) => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
};
const columnsOf = (def) => (def.fields || []).filter((f) => f.type !== 'esriFieldTypeGeometry' && !/^shape__/i.test(f.name) && !isHidden(f));
const value = (f, v) => {
  if (v == null) return '';
  const code = f.domain?.codedValues?.find((c) => c.code === v);
  if (code) return code.name;
  if (f.type === 'esriFieldTypeDate') return new Date(v).toLocaleString('sv-SE').slice(0, 16);
  return v;
};
const isPoint = (def) => def.geometryType === 'esriGeometryPoint';
const header = (def) => [...columnsOf(def).map((f) => f.alias || f.name), ...(isPoint(def) ? [t('קו אורך'), t('קו רוחב')] : [])];
// עמוד שורות אחד (רק השדות המותרים נקראים מהשרת)
async function page(url, def, offset, size) {
  const oid = def.objectIdField || def.fields.find((f) => f.type === 'esriFieldTypeOID')?.name;
  const q = new URLSearchParams({ f: 'json', where: '1=1', outFields: columnsOf(def).map((f) => f.name).join(','), returnGeometry: String(isPoint(def)), outSR: '4326', resultOffset: offset, resultRecordCount: size, ...(oid ? { orderByFields: oid } : {}) });
  const d = await getJSON(`${url}/${def.id}/query?${q}`);
  if (d.error) throw new Error(d.error.message);
  const rows = d.features.map((x) => [...columnsOf(def).map((f) => value(f, x.attributes[f.name])), ...(isPoint(def) ? [x.geometry?.x ?? '', x.geometry?.y ?? ''] : [])]);
  return { rows, more: !!d.exceededTransferLimit };
}
async function allRows(url, def, progress) {
  const out = [], size = Math.min(def.maxRecordCount || 1000, 2000);
  for (;;) {
    const r = await page(url, def, out.length, size);
    out.push(...r.rows);
    progress(out.length);
    if (!r.rows.length || (!r.more && r.rows.length < size)) return out;
  }
}
const csv = (def, rows) => new Blob(['\ufeff' + [header(def), ...rows].map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\r\n')], { type: 'text/csv' });

async function source(itemId) {
  const item = await getJSON(`${ITEMS}/${itemId}?f=json`);
  const url = String(item.url || '').replace(/\/\d+$/, '').replace(/\/$/, '');
  if (!/FeatureServer$/i.test(url)) return null;
  const meta = await getJSON(`${url}/layers?f=json`);
  const defs = [...(meta.layers || []), ...(meta.tables || [])].filter((d) => d.type !== 'Group Layer');
  return { id: itemId, title: item.title, url, defs };
}

// layers: כמו ב-dataPanel, [{ title, key }]
export function linkedData(host, layers) {
  const ids = [...new Set(layers.map((l) => l.key.split(':')[0]))];
  host.innerHTML = `<header><h2>${t('כל השכבות והטבלאות של המחקר')}</h2></header>
    <p class="db-note">${t('כאן הטבלאות המלאות של המקור, בלי הסינון של הדף. טלפון, דוא״ל וכתובת אינם נכללים.')}</p><div class="ld-body"><p class="db-note">${t('טוען…')}</p></div>`;
  let sources = [];
  const load = async () => {
    sources = (await Promise.all(ids.map((id) => source(id).catch(() => null)))).filter(Boolean);
    const body = host.querySelector('.ld-body');
    if (!sources.length) { body.innerHTML = `<p class="db-note">${t('לא ניתן לטעון את הנתונים כרגע.')}</p>`; return; }
    body.innerHTML = sources.map((s, si) => `<div class="ld-src"><div class="ld-title"><b data-i18n-skip>${esc(s.title)}</b>
      ${s.defs.length > 1 ? `<button type="button" class="db-btn" data-ld="book" data-s="${si}">${t('הכול בקובץ Excel אחד')}</button>` : ''}<output></output></div>
      <ul>${s.defs.map((d, di) => {
        const linked = (d.relationships || []).map((r) => s.defs.find((x) => x.id === r.relatedTableId)).filter(Boolean).map(nameOf);
        return `<li data-s="${si}" data-d="${di}"><div class="ld-row"><span class="ld-name"><b>${esc(nameOf(d))}</b><small>${t(d.type === 'Table' ? 'טבלה' : 'שכבה')} · <bdi data-count>…</bdi> <span>${t('רשומות')}</span></small>${linked.length ? `<small><span>${t('מקושרת אל')}</span>: <bdi data-i18n-skip>${esc(linked.join(', '))}</bdi></small>` : ''}</span>
          <span class="ld-acts"><button type="button" class="db-btn" data-ld="view">${t('צפייה')}</button><button type="button" class="db-btn" data-ld="xlsx">Excel</button><button type="button" class="db-btn" data-ld="csv">CSV</button></span></div><div class="ld-view" hidden></div></li>`;
      }).join('')}</ul></div>`).join('');
    body.querySelectorAll('li[data-d]').forEach(async (li) => {
      const s = sources[li.dataset.s], d = s.defs[li.dataset.d];
      const r = await getJSON(`${s.url}/${d.id}/query?where=1%3D1&returnCountOnly=true&f=json`).catch(() => ({}));
      li.querySelector('[data-count]').textContent = num(r.count);
    });
  };
  // נטען רק כשמגיעים ללשונית
  new IntersectionObserver((entries, io) => { if (entries.some((e) => e.isIntersecting)) { io.disconnect(); load(); } }).observe(host);

  async function show(li, s, d) {
    const view = li.querySelector('.ld-view');
    view.hidden = !view.hidden;
    if (view.hidden || view.dataset.ready) return;
    view.dataset.ready = '1';
    view.innerHTML = `<div class="db-xscroll"><table class="dp-table"><thead><tr>${header(d).map((h) => `<th data-i18n-skip>${esc(h)}</th>`).join('')}</tr></thead><tbody></tbody></table></div><button type="button" class="db-btn" data-ld="more">${t('עוד שורות')}</button>`;
    await more(li, s, d);
  }
  async function more(li, s, d) {
    const tbody = li.querySelector('tbody'), btn = li.querySelector('[data-ld="more"]');
    btn.disabled = true;
    try {
      const r = await page(s.url, d, tbody.rows.length, 50);
      tbody.insertAdjacentHTML('beforeend', r.rows.map((row) => `<tr>${row.map((v) => `<td data-i18n-skip>${esc(v)}</td>`).join('')}</tr>`).join(''));
      btn.hidden = !r.more && r.rows.length < 50;
    } catch { delete li.querySelector('.ld-view').dataset.ready; }
    btn.disabled = false;
  }

  host.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-ld]');
    if (!b) return;
    const act = b.dataset.ld, li = b.closest('li[data-d]'), s = sources[(li || b).dataset.s], d = li && s.defs[li.dataset.d];
    if (act === 'view') return show(li, s, d);
    if (act === 'more') return more(li, s, d);
    const label = b.textContent;
    b.disabled = true;
    try {
      if (act === 'book') {
        const out = b.parentElement.querySelector('output');
        save(await buildWorkbook(s.url, (msg) => { out.textContent = msg; }, isHidden), `${s.title}.xlsx`);
        out.textContent = '';
      } else {
        const rows = await allRows(s.url, d, (n) => { b.textContent = num(n); });
        save(act === 'csv' ? csv(d, rows) : await tableWorkbook(nameOf(d), header(d), rows, lang !== 'en'), `${nameOf(d)}.${act}`);
      }
      b.textContent = label;
    } catch (err) { console.warn('linked', err); b.textContent = t('שגיאה'); }
    b.disabled = false;
  });
}
