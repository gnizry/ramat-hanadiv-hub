// טבלת נתונים של שכבה בתחתית המפה: חיפוש, מיון, סינון, ייצוא, תמונות, רשומות קשורות.
// הטבלה מקושרת למפה: לחיצה על שורה מדגישה את הישות ופותחת את פרטיה, ולחיצה במפה מסמנת את השורה.
const HIDDEN = /^(objectid|fid|globalid|shape|shape__|created_|last_edited|creationdate|editdate|creator|editor)/i;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
import { relName, getRelations, countRelated, showRelatedTable } from './mapgl-related.js';
import { filterPanel, isFiltered, totalCount } from './layer-filter.js';
import { isPrivate } from './private-fields.js';
import { exportButtons } from './table-export.js';
import { attachmentIndex, openGallery, thumbHtml, loadThumbs, IMAGE_URL } from './table-images.js';
import { t, lang } from './i18n.js';
// כל הטבלאות (טבלת שכבה, רשומות קשורות, טבלאות מקוננות) נפתחות כלשוניות באותו מקום; לשונית קיימת פשוט מופעלת
let shell;
// גרירת הידית (בעכבר או באצבע, וגם בחיצים) משנה את גובה הטבלה על חשבון המפה. הגובה נשמר לטבלה הבאה
let height = 0;
function resizable(dock) {
  const grip = dock.querySelector('.tbl-grip');
  const set = (h) => {
    const max = dock.parentElement.clientHeight - 70;
    height = Math.round(Math.max(110, Math.min(max, h)));
    dock.classList.remove('is-big');
    dock.style.height = `${height}px`;
  };
  if (height) set(height);
  grip.addEventListener('pointerdown', (e) => {
    e.preventDefault(); grip.setPointerCapture(e.pointerId);
    const y = e.clientY, h = dock.offsetHeight;
    const move = (ev) => set(h + y - ev.clientY);
    const up = () => { grip.removeEventListener('pointermove', move); grip.removeEventListener('pointerup', up); grip.removeEventListener('pointercancel', up); };
    grip.addEventListener('pointermove', move); grip.addEventListener('pointerup', up); grip.addEventListener('pointercancel', up);
  });
  grip.addEventListener('keydown', (e) => { if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); set(dock.offsetHeight + (e.key === 'ArrowUp' ? 40 : -40)); } });
}
export function openTab(id, title, panel) {
  if (!shell) {
    shell = document.createElement('div'); shell.className = 'tbl-dock';
    shell.innerHTML = '<div class="tbl-grip" tabindex="0" role="separator" aria-orientation="horizontal" aria-label="גרירה לשינוי גובה הטבלה" title="גרירה לשינוי גובה הטבלה"></div><div class="tbl-tabs" role="tablist"></div><div class="tbl-panels"></div>';
    document.querySelector('.map-area').appendChild(shell);
    resizable(shell);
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
    const next = tab.nextElementSibling || tab.previousElementSibling; tab._panel.dispatchEvent(new Event('rh-close')); tab._panel.remove(); tab.remove();
    if (!next) { shell.remove(); shell = null; } else activate(next);
  });
  activate(tab);
}

const PAGE = 300;
export function showTable(ctx, cfg, L0) {
  const key = ctx.layerKey(cfg);
  const layer = () => ctx.cache.get(key) || L0; // אותו אובייקט לאורך כל חיי השכבה
  const fields = (L0.meta.fields || []).filter((f) => !HIDDEN.test(f.name) && f.type !== 'esriFieldTypeGeometry' && !isPrivate(f));
  // באנגלית עדיף שם השדה מהנתונים (כשהוא באנגלית)
  const lab = (f) => (lang === 'en' && f.alias && !/[\u0590-\u05ff]/.test(f.alias) ? f.alias : null) || ctx.fieldLabel({ name: f.name, alias: f.alias }, cfg) || f.alias || f.name;
  const fmt = (f, v) => {
    if (v == null || v === '') return '';
    const dom = f.domain?.codedValues?.find((c) => c.code === v); if (dom) return dom.name;
    if (f.type === 'esriFieldTypeDate') return new Date(v).toLocaleDateString('he-IL');
    return typeof v === 'number' && !Number.isInteger(v) ? v.toLocaleString('he-IL', { maximumFractionDigits: 2 }) : String(v);
  };
  const oidName = L0.meta.objectIdField || 'OBJECTID';
  const oidOf = (ft) => ft.properties?.[oidName] ?? ft.properties?.OBJECTID;
  const nf = ctx.nameField(L0.meta);
  const nameOf = (ft) => (nf && ft.properties?.[nf.name]) || cfg.title;
  let rels = [], counts = [], images = null; // רשומות קשורות ותמונות נטענות ברקע
  let sortCol = null, asc = true, q = '', inView = false, shown = PAGE, selected = null;
  // שדות קוד שיש להם שדה תיאור מוסתרים מלכתחילה (אפשר להחזיר ב"עמודות")
  const hasText = fields.some((f) => /desc|תיאור/i.test(f.name + f.alias));
  const hidden = new Set(fields.filter((f) => hasText && /code$/i.test(f.name)).map((f) => f.name));

  const panel = document.createElement('div'); panel.className = 'tbl-panel';
  panel.innerHTML = `<div class="tbl-head"><span class="tbl-count" data-i18n-skip></span>
      <input type="search" placeholder="חיפוש בטבלה…" aria-label="חיפוש בטבלה">
      <button type="button" class="tbl-btn" data-a="filter" aria-pressed="false">סינון</button>
      <label class="tbl-view"><input type="checkbox"><span>רק מה שבתצוגה</span></label>
      <details class="tbl-cols"><summary class="tbl-btn">עמודות</summary><div></div></details>
      <span class="tbl-exp"></span>
      <button type="button" class="tbl-btn" data-a="size" aria-pressed="false" title="הגדלת הטבלה" aria-label="הגדלת הטבלה">⤢</button></div>
    <div class="tbl-body"><aside class="tbl-side" hidden></aside><div class="tbl-scroll"><table><thead></thead><tbody></tbody></table><button type="button" class="tbl-more" hidden>הצגת עוד שורות</button></div></div>`;
  openTab('layer:' + key, cfg.title, panel);
  const el = (s) => panel.querySelector(s);
  const thead = el('thead'), tbody = el('tbody'), count = el('.tbl-count'), side = el('.tbl-side');

  // העמודות: תמונה (כשיש), שדות, מספר רשומות קשורות
  const columns = () => [
    ...(images?.size ? [{ id: '_img', label: 'תמונות' }] : []),
    ...fields.filter((f) => !hidden.has(f.name)).map((f) => ({ id: f.name, label: lab(f), f })),
    ...rels.map((r, k) => ({ id: `_rel${k}`, label: relName(layer(), r), rel: r, k })),
  ];
  const raw = (ft, col) => (col.f ? ft.properties?.[col.f.name] : col.rel ? counts[col.k]?.get(oidOf(ft)) ?? (counts[col.k] ? 0 : null) : images?.get(oidOf(ft))?.length || 0);

  function rows() {
    let list = layer().geojson.features;
    if (inView) {
      const b = ctx.map.getBounds();
      const inside = (c) => (typeof c[0] === 'number' ? b.contains(c) : c.some(inside));
      list = list.filter((ft) => ft.geometry && inside(ft.geometry.coordinates));
    }
    if (q) list = list.filter((ft) => fields.some((f) => fmt(f, ft.properties?.[f.name]).toLowerCase().includes(q)));
    const col = sortCol && columns().find((c) => c.id === sortCol);
    if (col) {
      // מספרים ותאריכים לפי הערך עצמו, טקסט לפי א"ב. ריקים תמיד בסוף
      const val = (ft) => { const v = raw(ft, col); return v == null || v === '' ? null : col.f && typeof v !== 'number' ? fmt(col.f, v) : v; };
      list = list.map((ft) => [val(ft), ft]).sort(([a], [b]) => (a == null) - (b == null) || (a == null ? 0 : (typeof a === 'number' && typeof b === 'number' ? a - b : String(a).localeCompare(String(b), 'he', { numeric: true })) * (asc ? 1 : -1))).map((x) => x[1]);
    }
    return list;
  }

  function cell(ft, col) {
    if (col.id === '_img') {
      const list = images.get(oidOf(ft));
      return list ? `<td class="tbl-img">${thumbHtml(list)}</td>` : '<td></td>';
    }
    if (col.rel) {
      const n = counts[col.k] ? counts[col.k].get(oidOf(ft)) ?? 0 : '…';
      return `<td>${n > 0 ? `<a href="#" class="rel-n" data-k="${col.k}" title="הצגת הרשומות הקשורות">${n}</a>` : n}</td>`;
    }
    const v = ft.properties?.[col.f.name];
    if (typeof v === 'string' && /^https?:\/\//i.test(v.trim())) {
      const url = esc(v.trim());
      return IMAGE_URL.test(v) ? `<td class="tbl-img"><button type="button" class="tbl-thumb" data-url="${url}"><img src="${url}" alt="" loading="lazy"></button></td>` : `<td><a href="${url}" target="_blank" rel="noopener">קישור</a></td>`;
    }
    const s = esc(fmt(col.f, v));
    return `<td data-i18n-skip title="${s.length > 40 ? s : ''}">${s}</td>`;
  }

  let list = [];
  function render() {
    const L = layer(), cols = columns();
    list = rows();
    thead.innerHTML = '<tr>' + cols.map((c) => `<th data-c="${esc(c.id)}">${esc(c.label)}${sortCol === c.id ? (asc ? ' ▲' : ' ▼') : ''}</th>`).join('') + '</tr>';
    const total = isFiltered(L) ? totalCount(L) : L.geojson.features.length;
    count.textContent = list.length === total ? `${list.length.toLocaleString()} ${t('ישויות')}` : `${list.length.toLocaleString()} ${t('מתוך')} ${total.toLocaleString()}`;
    count.classList.toggle('is-filtered', isFiltered(L));
    el('[data-a="filter"]').classList.toggle('is-on', isFiltered(L));
    tbody.innerHTML = '';
    // השורה המסומנת חייבת להיות מוצגת גם אם היא רחוקה ברשימה
    const at = selected == null ? -1 : list.findIndex((ft) => oidOf(ft) === selected);
    if (at >= shown) shown = at + 20;
    list.slice(0, shown).forEach((ft, i) => {
      const tr = document.createElement('tr'); tr.dataset.i = i; tr.tabIndex = 0;
      if (i === at) tr.className = 'is-sel';
      tr.innerHTML = cols.map((c) => cell(ft, c)).join('');
      tbody.appendChild(tr);
    });
    el('.tbl-more').hidden = list.length <= shown;
    loadThumbs(tbody);
  }

  // בחירת ישות: התמקדות, הדגשה במפה ופתיחת הפרטים (כולל תמונות ורשומות קשורות)
  function select(tr) {
    const ft = list[+tr.dataset.i]; if (!ft) return;
    const again = tr.classList.contains('is-sel');
    selected = oidOf(ft);
    tbody.querySelector('tr.is-sel')?.classList.remove('is-sel'); tr.classList.add('is-sel');
    const g = ft.geometry; if (!g) return;
    const b = new maplibregl.LngLatBounds();
    const walk = (c) => (typeof c[0] === 'number' ? b.extend(c) : c.forEach(walk));
    walk(g.coordinates);
    const phone = innerWidth <= 760;
    const dockH = panel.closest('.tbl-dock')?.offsetHeight || 0, mapH = ctx.map.getContainer().clientHeight;
    // אם הטבלה תופסת את רוב המסך, מקטינים אותה כדי שהישות תיראה
    const big = dockH > mapH * (phone ? 0.5 : 0.6);
    if (big) toggleSize(false);
    // הגובה שנשאר גלוי מעל הטבלה (כולל המרווח שלה מתחתית המפה)
    const covered = () => { const d = panel.closest('.tbl-dock'); return d ? Math.max(0, ctx.map.getContainer().getBoundingClientRect().bottom - d.getBoundingClientRect().top) : 0; };
    const bottom = Math.min(big ? mapH * 0.4 : covered() + (phone ? 40 : 30), mapH - 140);
    ctx.closePopup?.();
    // גם רשימת השכבות מסתירה חלק מהמפה
    const list0 = !phone && document.querySelector('.map-shell.sidebar-open #sidebar');
    const sideW = list0 ? list0.offsetWidth + 100 : 40; // הרשימה בצד ימין בכל השפות
    // בתצוגת מחשב הישות ממוקמת מעט מעל הטבלה, כדי שהחלון שלה ייפתח מעליה ולא יסתיר את הטבלה
    const top = phone ? 60 : Math.max(20, mapH - bottom - 110);
    ctx.map.fitBounds(b, { padding: { top, bottom, left: 40, right: sideW }, maxZoom: Math.max(17, ctx.map.getZoom()), duration: 600 });
    ctx.highlight?.(g);
    // בטלפון החלון היה מסתיר את המפה: הוא נפתח בלחיצה שנייה על אותה שורה
    if (phone && !again) return;
    const at = g.type === 'Point' ? g.coordinates : b.getCenter().toArray();
    const open = () => {
      if (selected !== oidOf(ft) || !panel.isConnected) return;
      // החלון נפתח מעל הישות, ובגובה שלא יוצא מהמפה
      let y = ctx.map.project(at).y;
      // בגלל פני השטח הישות עלולה לנחות גבוה: מזיזים את המפה כך שהיא תהיה מעט מעל הטבלה
      // הישות חייבת להיות מעל הטבלה: לא נמוך מ-want (מתחתיו הטבלה מסתירה), ולא גבוה מדי
      const want = mapH - covered() - 40;
      if (y > want || (!phone && want - y > 40)) { ctx.map.panBy([0, y - want], { duration: 0 }); y = ctx.map.project(at).y; }
      ctx.showPopup?.(at, [{ key, props: ft.properties, geometry: g }], !phone && y > 190 ? { anchor: 'bottom', offset: 16 } : undefined);
      const box = !phone && ctx.map.getContainer().querySelector('.maplibregl-popup-content');
      if (box) { box.style.maxHeight = `${Math.max(160, y - 30)}px`; box.style.overflow = 'auto'; }
    };
    if (ctx.map.isMoving()) ctx.map.once('moveend', open); else open();
  }

  function toggleSize(on) {
    const dock = panel.closest('.tbl-dock'); if (!dock) return;
    const big = dock.classList.toggle('is-big', on);
    dock.style.height = ''; height = 0;
    el('[data-a="size"]').setAttribute('aria-pressed', String(big));
  }

  tbody.addEventListener('click', (e) => {
    const tr = e.target.closest('tr'); if (!tr) return;
    const ft = list[+tr.dataset.i];
    const rel = e.target.closest('.rel-n'), thumb = e.target.closest('.tbl-thumb');
    if (rel) { e.preventDefault(); showRelatedTable(ctx, layer(), rels[+rel.dataset.k], oidOf(ft), nameOf(ft)); return; }
    if (thumb) { openGallery(thumb.dataset.url ? [{ url: thumb.dataset.url }] : images.get(oidOf(ft)), nameOf(ft)); return; }
    if (e.target.closest('a')) return;
    select(tr);
  });
  tbody.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') select(e.target.closest('tr'));
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const next = e.key === 'ArrowDown' ? e.target.nextElementSibling : e.target.previousElementSibling; if (next) { next.focus(); select(next); } }
  });
  thead.addEventListener('click', (e) => { const c = e.target.closest('th')?.dataset.c; if (!c) return; asc = sortCol === c ? !asc : true; sortCol = c; render(); });
  el('input[type=search]').addEventListener('input', (e) => { q = e.target.value.trim().toLowerCase(); shown = PAGE; render(); });
  el('.tbl-view input').addEventListener('change', (e) => { inView = e.target.checked; shown = PAGE; render(); });
  el('.tbl-more').addEventListener('click', () => { shown += PAGE * 3; render(); });
  el('[data-a="size"]').addEventListener('click', () => toggleSize());
  let built = false;
  el('[data-a="filter"]').addEventListener('click', (e) => {
    side.hidden = !side.hidden;
    e.currentTarget.setAttribute('aria-pressed', String(!side.hidden));
    if (!side.hidden) {
      if (!built) { built = true; filterPanel(ctx, cfg, side); }
      if (panel.closest('.tbl-dock').offsetHeight < 340) toggleSize(true);
    }
  });
  // בחירת העמודות המוצגות
  const cols = el('.tbl-cols div');
  cols.innerHTML = fields.map((f) => `<label><input type="checkbox" value="${esc(f.name)}"${hidden.has(f.name) ? '' : ' checked'}><span>${esc(lab(f))}</span></label>`).join('');
  cols.addEventListener('change', (e) => { if (e.target.checked) hidden.delete(e.target.value); else hidden.add(e.target.value); render(); });

  // ייצוא: כל השורות שברשימה כרגע (אחרי סינון, חיפוש ומיון), בעמודות המוצגות. לנקודות נוספים גם אורך ורוחב
  exportButtons(el('.tbl-exp'), () => {
    const out = columns().filter((c) => c.id !== '_img');
    const points = list.some((ft) => ft.geometry?.type === 'Point');
    return {
      name: cfg.title,
      header: [...out.map((c) => c.label), ...(points ? [t('קו אורך'), t('קו רוחב')] : [])],
      rows: list.map((ft) => [
        ...out.map((c) => (c.rel ? raw(ft, c) ?? '' : typeof ft.properties?.[c.f.name] === 'number' && c.f.type !== 'esriFieldTypeDate' && !c.f.domain ? ft.properties[c.f.name] : fmt(c.f, ft.properties?.[c.f.name]))),
        ...(points ? (ft.geometry?.type === 'Point' ? ft.geometry.coordinates.slice(0, 2).map((v) => +v.toFixed(6)) : ['', '']) : []),
      ]),
      rtl: lang !== 'en',
    };
  });

  // קישור למפה: סינון שהשתנה, ישות שנלחצה במפה, והזזת המפה במצב "רק מה שבתצוגה"
  const onFilter = (e) => { if (e.detail.key === key) { shown = PAGE; render(); if (selected != null && !list.some((ft) => oidOf(ft) === selected)) { selected = null; ctx.highlight?.(null); } } };
  const onPick = (e) => {
    if (e.detail.key !== key || panel.hidden) return;
    selected = e.detail.props[oidName] ?? e.detail.props.OBJECTID;
    render();
    tbody.querySelector('tr.is-sel')?.scrollIntoView({ block: 'nearest' });
  };
  let moveTimer;
  const onMove = () => { if (!inView) return; clearTimeout(moveTimer); moveTimer = setTimeout(() => { const at = el('.tbl-scroll').scrollTop; render(); el('.tbl-scroll').scrollTop = at; }, 200); };
  document.addEventListener('rh-filter', onFilter);
  document.addEventListener('rh-pick', onPick);
  ctx.map.on('moveend', onMove);
  panel.addEventListener('rh-close', () => { document.removeEventListener('rh-filter', onFilter); document.removeEventListener('rh-pick', onPick); ctx.map.off('moveend', onMove); ctx.highlight?.(null); });

  render();
  attachmentIndex(layer(), layer().geojson.features.map(oidOf).filter((x) => x != null)).then((m) => { if (m?.size && panel.isConnected) { images = m; render(); } });
  getRelations(ctx, layer()).then((rs) => {
    if (!rs.length) return;
    rels = rs; render();
    const oids = (layer().full || layer().geojson.features).map(oidOf).filter((x) => x != null);
    rs.forEach(async (rel, k) => {
      counts[k] = await countRelated(ctx, layer(), rel, oids).catch((e) => { console.warn('related', e); return null; });
      if (panel.isConnected) render();
    });
  });
}
