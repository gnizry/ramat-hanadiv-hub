// סינון מהיר של שכבה: ישירות מרשימת השכבות ומהטבלה, בלי כלי הניתוח.
// הסינון חל על מה שמוצג במפה, וגם על הטבלה, הייצוא וכלי הניתוח (כמו "סינון שכבה" ב-ArcGIS).
import { t, lang } from './i18n.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const SKIP = /objectid|^fid$|globalid|guid|^shape|^created|^last_edited|creationdate|editdate|creator|editor|remark|comment|observer|surveyor|reporter|botanist|technician|url|photo|^x$|^y$|coord|latitude|longitude|_?code$|הערות|הערה|סוקר|צופה|מדווח|בוטנאי/i;
const NAMEY = /species|sp_?(heb|latin|name)|taxon|genus|(^|_)name|שם|מין|סוג/i;
const COLORS = ['#1f77b4', '#e8590c', '#2f9e44', '#9c36b5', '#c92a2a', '#0c8599'];
const EMPTY = '∅';

const allFeatures = (L) => L.full || L.geojson.features;
export const isFiltered = (L) => !!L?.filter && Object.values(L.filter).some((s) => s.size);
export const totalCount = (L) => allFeatures(L).length;

// אילו שדות כדאי להציע לסינון: מין/שם, שנה, וקטגוריות עם מעט ערכים
export function facetsOf(ctx, cfg, L) {
  const feats = allFeatures(L);
  if (L.facets && L.facetsFor === feats) return L.facets;
  const n = feats.length, main = ctx.nameField(L.meta)?.name, out = [];
  const label = (f) => (lang === 'en' && f.alias && !/[\u0590-\u05ff]/.test(f.alias) ? f.alias : null) || ctx.fieldLabel({ name: f.name, alias: f.alias }, cfg) || f.alias || f.name;
  const yearField = (L.meta.fields || []).find((f) => /^(year|shana|שנה|שנת)/i.test(f.name) && /Integer|String|Double/.test(f.type));
  const add = (facet) => {
    const counts = new Map();
    const keys = feats.map((ft) => facet.get(ft.properties || {}));
    keys.forEach((k) => counts.set(k, (counts.get(k) || 0) + 1));
    const real = counts.size - (counts.has(EMPTY) ? 1 : 0);
    if (real < 2) return;
    out.push({ ...facet, keys, size: counts.size });
  };
  for (const f of L.meta.fields || []) {
    if (SKIP.test(f.name) || /OID|GlobalID|GUID|Geometry|Blob|Raster|XML/i.test(f.type)) continue;
    const domain = f.domain?.codedValues && new Map(f.domain.codedValues.map((c) => [String(c.code), c.name]));
    const raw = (p) => { const v = p[f.name]; return v == null || String(v).trim() === '' ? EMPTY : String(v); };
    if (f === yearField) { add({ id: f.name, field: f.name, label: label(f), kind: 'year', get: raw, text: (k) => k, order: 1 }); continue; }
    if (f.type === 'esriFieldTypeDate') {
      if (yearField || out.some((x) => x.kind === 'year')) continue;
      add({ id: `${f.name}:year`, label: `${t('שנה')} (${label(f)})`, kind: 'year', get: (p) => (p[f.name] == null ? EMPTY : String(new Date(p[f.name]).getFullYear())), text: (k) => k, order: 1 });
      continue;
    }
    const isText = f.type === 'esriFieldTypeString';
    if (!isText && !domain) continue;
    const d = new Set(feats.map((ft) => raw(ft.properties || {}))).size;
    const namey = f.name === main || NAMEY.test(f.name) || NAMEY.test(f.alias || '');
    // שדה טקסט חופשי (כמעט כל ערך שונה) לא מתאים לסינון
    if (d > (namey ? 1500 : 150) || (!namey && d > 12 && d > n / 3) || (namey && n > 30 && d > n * 0.9)) continue;
    add({ id: f.name, field: f.name, label: label(f), kind: 'value', get: raw, text: (k) => domain?.get(k) ?? k, order: namey ? 0 : 2 });
  }
  // שדות שמתארים אותו דבר (שם עברי ושם מדעי, קוד ותיאור) מאוחדים לרשימה אחת שאפשר לחפש בה בשניהם
  const merged = [];
  const LATIN = /latin|scientific|sci_?name|מדעי|לטיני/i;
  for (const f of out.sort((a, b) => a.order - b.order || LATIN.test(a.id + a.label) - LATIN.test(b.id + b.label))) {
    // שם מדעי מצטרף לרשימת השמות (גם כשיש בו כמה איותים לאותו מין)
    const common = LATIN.test(f.id + f.label) && merged.find((m) => m.order === 0);
    if (common) {
      const tally = new Map();
      common.keys.forEach((k, i) => { if (f.keys[i] === EMPTY) return; const c = tally.get(k) || tally.set(k, new Map()).get(k); c.set(f.keys[i], (c.get(f.keys[i]) || 0) + 1); });
      common.alt = new Map([...tally].map(([k, c]) => [k, [...c].sort((a, b) => b[1] - a[1])[0][0]]));
      continue;
    }
    const twin = f.kind === 'value' && merged.find((m) => {
      if (m.kind !== 'value' || Math.abs(m.size - f.size) > Math.max(2, m.size * 0.05)) return false;
      const map = new Map();
      let bad = 0;
      m.keys.forEach((k, i) => { if (!map.has(k)) map.set(k, f.keys[i]); else if (map.get(k) !== f.keys[i]) bad++; });
      if (bad > n * 0.01) return false;
      m.alt = map;
      return true;
    });
    if (!twin) merged.push(f);
  }
  L.facets = merged; L.facetsFor = feats;
  return merged;
}

const passes = (L, ft, facets, skip) => facets.every((f) => {
  const sel = f.id !== skip && L.filter?.[f.id];
  return !sel?.size || sel.has(f.get(ft.properties || {}));
});

// בוחר את הישויות לפי הסינון הנוכחי (משמש גם שכבות כבדות שנטענות מחדש בכל הזזה)
export function filterGeojson(ctx, cfg, L) {
  const feats = allFeatures(L);
  if (!isFiltered(L)) { L.geojson = { type: 'FeatureCollection', features: feats }; delete L.full; return; }
  L.full = feats;
  const facets = facetsOf(ctx, cfg, L);
  L.geojson = { type: 'FeatureCollection', features: feats.filter((ft) => passes(L, ft, facets)) };
}

// כשנבחרו 2 עד 6 ערכים בשכבת נקודות, כל ערך מקבל צבע משלו (כדי להבדיל ביניהם על המפה)
function colorChoice(ctx, cfg, L) {
  if (!/Point/i.test(L.meta.geometryType) || !isFiltered(L)) return null;
  const f = facetsOf(ctx, cfg, L).find((x) => x.field && L.filter[x.id]?.size > 1 && L.filter[x.id].size <= COLORS.length);
  if (!f) return null;
  const values = [...L.filter[f.id]].filter((v) => v !== EMPTY);
  return { field: f.field, values, labels: values.map((v) => f.text(v)), colors: values.map((_, i) => COLORS[i]) };
}

const queue = new Map();
// מחיל את הסינון: מחליף את נתוני השכבה ומצייר אותה מחדש (כך האיגוד והסמלים מתאימים לכמות החדשה)
export function applyFilter(ctx, cfg) {
  const key = ctx.layerKey(cfg);
  const run = (queue.get(key) || Promise.resolve()).then(async () => {
    const L = ctx.cache.get(key);
    if (!L) return;
    filterGeojson(ctx, cfg, L);
    L.colorBy = colorChoice(ctx, cfg, L);
    ctx.closePopup?.();
    await ctx.remount(key);
    document.dispatchEvent(new CustomEvent('rh-filter', { detail: { key } }));
  }).catch((e) => console.warn('filter', e));
  queue.set(key, run);
  return run;
}

export function clearFilter(ctx, cfg) {
  const L = ctx.cache.get(ctx.layerKey(cfg));
  if (L) L.filter = {};
  return applyFilter(ctx, cfg);
}

// --- ממשק הסינון (אותו רכיב ברשימת השכבות ובטבלה) ------------------------------------------------
export function filterPanel(ctx, cfg, root) {
  const key = ctx.layerKey(cfg);
  root.classList.add('flt-panel');
  const open = new Set(), search = {};
  let more = false, timer;
  const apply = () => { clearTimeout(timer); timer = setTimeout(() => applyFilter(ctx, cfg), 250); };

  function render() {
    const L = ctx.cache.get(key);
    if (!L) return;
    const facets = facetsOf(ctx, cfg, L);
    if (!facets.length) { root.innerHTML = '<p class="flt-note">אין בשכבה הזו שדות שמתאימים לסינון מהיר.</p>'; return; }
    if (!open.size) open.add(facets[0].id);
    L.filter ||= {};
    const feats = allFeatures(L);
    const shown = feats.filter((ft) => passes(L, ft, facets)).length;
    const top = root.scrollTop;
    const focus = document.activeElement?.closest?.('.flt-f') && root.contains(document.activeElement) ? document.activeElement.closest('.flt-f').dataset.id : null;
    const typing = focus && document.activeElement.type === 'search';
    root.innerHTML = `<div class="flt-sum"><span data-i18n-skip>${esc(t('מוצגים'))} <b>${shown.toLocaleString()}</b> ${esc(t('מתוך'))} ${feats.length.toLocaleString()}</span>${isFiltered(L) ? '<button type="button" class="flt-clear">ניקוי הסינון</button>' : ''}</div>`;
    const list = more ? facets : facets.slice(0, 5);
    for (const f of list) {
      const sel = L.filter[f.id] || new Set();
      // הספירה ליד כל ערך מתחשבת בסינונים בשדות האחרים
      const counts = new Map();
      feats.forEach((ft, i) => { if (passes(L, ft, facets, f.id)) counts.set(f.keys[i], (counts.get(f.keys[i]) || 0) + 1); });
      let values = [...new Set([...counts.keys(), ...sel])];
      values.sort(f.kind === 'year' ? (a, b) => String(a).localeCompare(String(b), 'en', { numeric: true }) : (a, b) => (a === EMPTY) - (b === EMPTY) || (counts.get(b) || 0) - (counts.get(a) || 0));
      const box = document.createElement('div'); box.className = `flt-f${open.has(f.id) ? ' is-open' : ''}`; box.dataset.id = f.id;
      box.innerHTML = `<button type="button" class="flt-head" aria-expanded="${open.has(f.id)}"><span data-i18n-skip>${esc(t(f.label))}</span>${sel.size ? `<b class="flt-n">${sel.size}</b>` : ''}</button>`;
      box.firstChild.addEventListener('click', () => { if (open.has(f.id)) open.delete(f.id); else open.add(f.id); render(); });
      root.append(box);
      if (!open.has(f.id)) continue;
      const body = document.createElement('div'); body.className = 'flt-body'; box.append(body);
      const colorBy = L.colorBy?.field === f.field ? L.colorBy : null;
      const text = (v) => (v === EMPTY ? t('(ריק)') : f.text(v));
      const alt = (v) => { const a = f.alt?.get(v); return a && a !== EMPTY && a !== v ? a : ''; };
      const toggle = (v, on) => { const s = (L.filter[f.id] ||= new Set()); if (on) s.add(v); else s.delete(v); render(); apply(); };
      if (f.kind === 'year') {
        const chips = document.createElement('div'); chips.className = 'flt-chips'; chips.dataset.i18nSkip = '';
        values.filter((v) => v !== EMPTY).forEach((v) => {
          const b = document.createElement('button'); b.type = 'button'; b.setAttribute('aria-pressed', String(sel.has(v)));
          b.innerHTML = `${esc(v)}<small>${(counts.get(v) || 0).toLocaleString()}</small>`;
          const c = colorBy?.values.indexOf(v);
          if (c >= 0) b.style.background = colorBy.colors[c];
          b.addEventListener('click', () => toggle(v, !sel.has(v)));
          chips.append(b);
        });
        body.append(chips);
        continue;
      }
      const items = document.createElement('div'); items.className = 'flt-list'; items.dataset.i18nSkip = '';
      const fill = () => {
        const q = (search[f.id] || '').trim().toLowerCase();
        const hit = q ? values.filter((v) => `${text(v)} ${alt(v)}`.toLowerCase().includes(q)) : values;
        const view = [...hit.filter((v) => sel.has(v)), ...hit.filter((v) => !sel.has(v))].slice(0, 100);
        items.innerHTML = view.map((v, i) => {
          const c = colorBy ? colorBy.values.indexOf(v) : -1;
          return `<label><input type="checkbox" data-i="${i}" ${sel.has(v) ? 'checked' : ''}>${c >= 0 ? `<i class="flt-sw" style="background:${colorBy.colors[c]}"></i>` : ''}<span title="${esc(alt(v))}">${esc(text(v))}${alt(v) ? `<em>${esc(alt(v))}</em>` : ''}</span><small>${(counts.get(v) || 0).toLocaleString()}</small></label>`;
        }).join('') + (hit.length > view.length ? `<p class="flt-note">${esc(t('עוד ערכים: כתבו בחיפוש'))} (${hit.length - view.length})</p>` : '') + (hit.length ? '' : `<p class="flt-note">${esc(t('לא נמצאו ערכים'))}</p>`);
        items.querySelectorAll('input').forEach((c) => c.addEventListener('change', () => toggle(view[+c.dataset.i], c.checked)));
      };
      if (values.length > 8) {
        const s = document.createElement('input'); s.type = 'search'; s.className = 'flt-q'; s.placeholder = 'חיפוש ערך…'; s.setAttribute('aria-label', 'חיפוש ערך'); s.value = search[f.id] || '';
        s.addEventListener('input', () => { search[f.id] = s.value; fill(); });
        body.append(s);
        if (typing && focus === f.id) queueMicrotask(() => s.focus());
      }
      fill(); body.append(items);
    }
    if (facets.length > 5) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'flt-more'; b.textContent = more ? 'פחות שדות' : 'עוד שדות לסינון';
      b.addEventListener('click', () => { more = !more; render(); });
      root.append(b);
    }
    root.querySelector('.flt-clear')?.addEventListener('click', () => { L.filter = {}; render(); apply(); });
    root.scrollTop = top;
  }
  const onFilter = (e) => { if (!root.isConnected) return document.removeEventListener('rh-filter', onFilter); if (e.detail.key === key) render(); };
  document.addEventListener('rh-filter', onFilter);
  render();
  return render;
}
