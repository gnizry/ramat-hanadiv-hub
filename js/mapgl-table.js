// טבלת נתונים של שכבה: פאנל בתחתית המפה, חיפוש בטקסט, מיון בלחיצה על כותרת, לחיצה על שורה ממקדת בישות
const HIDDEN = /^(objectid|fid|globalid|shape|shape__|created_|last_edited|creationdate|editdate|creator|editor)/i;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
import { relName, getRelations, countRelated, showRelatedTable } from './mapgl-related.js';
// כל הטבלאות (טבלת שכבה, רשומות קשורות, טבלאות מקוננות) נפתחות כלשוניות באותו מקום; לשונית קיימת פשוט מופעלת
let shell;
export function openTab(id, title, panel) {
  if (!shell) {
    shell = document.createElement('div'); shell.className = 'tbl-dock';
    shell.innerHTML = '<div class="tbl-tabs" role="tablist"></div><div class="tbl-panels"></div>';
    document.querySelector('.map-area').appendChild(shell);
  }
  const tabs = shell.querySelector('.tbl-tabs'), panels = shell.querySelector('.tbl-panels');
  const activate = (t) => { tabs.querySelectorAll('.tbl-tab').forEach((x) => { x.classList.toggle('on', x === t); x._panel.hidden = x !== t; }); };
  const old = [...tabs.children].find((t) => t.dataset.id === id);
  if (old) { old._panel.remove(); old._panel = panel; panels.appendChild(panel); activate(old); return; }
  const tab = document.createElement('div'); tab.className = 'tbl-tab'; tab.dataset.id = id; tab.setAttribute('role', 'tab');
  tab.innerHTML = '<span class="tbl-tt"></span><button type="button" aria-label="סגירת לשונית">×</button>';
  tab.querySelector('.tbl-tt').textContent = title; tab.title = title;
  tab._panel = panel; panels.appendChild(panel); tabs.appendChild(tab);
  tab.addEventListener('click', (e) => {
    if (!e.target.closest('button')) { activate(tab); return; }
    const next = tab.nextElementSibling || tab.previousElementSibling; tab._panel.remove(); tab.remove();
    if (!next) { shell.remove(); shell = null; } else activate(next);
  });
  activate(tab);
}

export function showTable(ctx, cfg, L) {
  const fields = (L.meta.fields || []).filter((f) => !HIDDEN.test(f.name) && f.type !== 'esriFieldTypeGeometry');
  const lab = (f) => ctx.fieldLabel({ name: f.name, alias: f.alias }, cfg) || f.alias || f.name;
  const fmt = (f, v) => {
    if (v == null || v === '') return '';
    const dom = f.domain?.codedValues?.find((c) => c.code === v); if (dom) return dom.name;
    if (f.type === 'esriFieldTypeDate') return new Date(v).toLocaleDateString('he-IL');
    return typeof v === 'number' && !Number.isInteger(v) ? v.toLocaleString('he-IL', { maximumFractionDigits: 2 }) : String(v);
  };
  const rows = L.geojson.features.map((ft) => ({ ft, cells: fields.map((f) => fmt(f, ft.properties?.[f.name])) }));
  const oidOf = (ft) => ft.properties?.[L.meta.objectIdField || 'OBJECTID'] ?? ft.properties?.OBJECTID;
  let rels = []; // קשרים לטבלאות מקושרות: עמודה לכל קשר, המספרים נטענים ברקע
  const nf = ctx.nameField(L.meta);
  let sortCol = -1, asc = true, q = '';
  const dock = document.createElement('div'); dock.className = 'tbl-panel';
  dock.innerHTML = `<div class="tbl-head"><span class="tbl-count"></span><input type="search" placeholder="חיפוש בטבלה…" aria-label="חיפוש בטבלה"></div><div class="tbl-scroll"><table><thead></thead><tbody></tbody></table></div>`;
  openTab('layer:' + (cfg.itemId || cfg.title), cfg.title, dock);
  const thead = dock.querySelector('thead'), tbody = dock.querySelector('tbody'), count = dock.querySelector('.tbl-count');
  function render() {
    thead.innerHTML = '<tr>' + fields.map((f, i) => `<th data-i="${i}">${esc(lab(f))}${sortCol === i ? (asc ? ' ▲' : ' ▼') : ''}</th>`).join('') + rels.map((r, k) => { const i = fields.length + k; return `<th data-i="${i}">${esc(relName(L, r))} (רשומות)${sortCol === i ? (asc ? ' ▲' : ' ▼') : ''}</th>`; }).join('') + '</tr>';
    let list = q ? rows.filter((r) => r.cells.some((c) => c.toLowerCase().includes(q))) : rows.slice();
    if (sortCol >= 0) list.sort((a, b) => a.cells[sortCol].localeCompare(b.cells[sortCol], 'he', { numeric: true }) * (asc ? 1 : -1));
    count.textContent = `${list.length} ישויות`;
    tbody.innerHTML = '';
    list.slice(0, 500).forEach((r) => {
      const tr = document.createElement('tr');
      tr.innerHTML = r.cells.map((c, i) => (i >= fields.length ? `<td><a href="#" class="rel-n" data-k="${i - fields.length}">${esc(c)}</a></td>` : `<td>${esc(c)}</td>`)).join('');
      tr.querySelectorAll('.rel-n').forEach((a) => a.addEventListener('click', (e) => {
        e.preventDefault(); e.stopPropagation();
        if (Number(a.textContent) > 0) showRelatedTable(ctx, L, rels[+a.dataset.k], oidOf(r.ft), nf ? r.ft.properties?.[nf.name] || cfg.title : cfg.title);
      }));
      tr.addEventListener('click', () => {
        const g = r.ft.geometry; if (!g) return;
        const b = new maplibregl.LngLatBounds();
        const walk = (c) => (typeof c[0] === 'number' ? b.extend(c) : c.forEach(walk));
        walk(g.coordinates);
        ctx.map.fitBounds(b, { padding: 80, maxZoom: 18, duration: 600 });
      });
      tbody.appendChild(tr);
    });
  }
  thead.addEventListener('click', (e) => { const i = e.target.closest('th')?.dataset.i; if (i == null) return; asc = sortCol === +i ? !asc : true; sortCol = +i; render(); });
  dock.querySelector('input').addEventListener('input', (e) => { q = e.target.value.trim().toLowerCase(); render(); });
  render();
  getRelations(ctx, L).then((rs) => {
    if (!rs.length) return;
    rels = rs; rows.forEach((r) => rs.forEach(() => r.cells.push('…'))); render();
    const oids = rows.map((r) => oidOf(r.ft)).filter((x) => x != null);
    rs.forEach(async (rel, k) => {
      const m = await countRelated(ctx, L, rel, oids).catch((e) => { console.warn('related', e); return null; });
      rows.forEach((r) => { r.cells[fields.length + k] = m ? String(m.get(oidOf(r.ft)) ?? 0) : '?'; });
      if (dock.isConnected) render();
    });
  });
}
