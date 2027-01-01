// ארגז כלי הניתוח: רשימת הכלים (an-tools.js), טופס לכל כלי, הרצה, והוספת התוצאה כשכבה למפה.
// תוצאה של כלי היא שכבה רגילה, ולכן אפשר להפעיל עליה כלי נוסף.
import { TOOLS, GROUPS } from './an-tools.js';
import { showTable } from './mapgl-table.js';
import { loadTurf, readable } from './mapgl-analysis.js';
import { t } from './i18n.js';
import { searchableSelect } from './layer-picker.js';
import { inputFilter, clearFilterMarks } from './input-filter.js';
import { drawInput } from './draw-input.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const GEOM = { polygon: 'esriGeometryPolygon', line: 'esriGeometryPolyline' };
const save = (name, text, type) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); };
// תא שמתחיל ב- = + @ עלול להתפרש ב-Excel כנוסחה
const csv = (rows) => '\ufeff' + rows.map((r) => r.map((v) => `"${String(v ?? '').replace(/^([=+@])/, "'$1").replace(/"/g, '""')}"`).join(',')).join('\r\n');
let serial = 0;

export function initToolbox(ctx) {
  const { map } = ctx;
  const area = document.querySelector('.map-area'), menu = document.querySelector('#tools-menu');
  menu.insertAdjacentHTML('afterbegin', '<button data-an="toolbox">ניתוח ושאילתות</button>');
  const panel = document.createElement('div'); panel.className = 'acct-panel tools-panel an-panel tb-panel'; panel.hidden = true; area.appendChild(panel);
  const q = (s) => panel.querySelector(s);
  let run = 0;

  const close = () => { run++; clearFilterMarks(map); panel.hidden = true; };
  menu.querySelector('[data-an="toolbox"]').addEventListener('click', () => {
    menu.hidden = true;
    document.querySelector('.tools-panel:not([hidden]) .tbl-x')?.click();
    list();
  });

  // פתיחה ישירה של כלי ניתוח אחד (מהחיפוש בתפריט הכלים)
  ctx.openTool = (id) => {
    document.querySelector('.tools-panel:not([hidden]) .tbl-x')?.click();
    if (id === 'query') ctx.openQuery(); else form(TOOLS.find((x) => x.id === id));
  };

  const svg = (d) => `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
  const BACK = svg('M5 12h14M13 6l6 6-6 6'), CHEVRON = svg('M15 6l-6 6 6 6'), PLAY = svg('M8 5l11 7-11 7z');
  // כותרת: לכלי יש אייקון בצבע הקבוצה שלו ושם הקבוצה מעל שם הכלי
  const head = (title, tool) => `<div class="acct-head tb-head"${tool ? ` data-group="${tool.group}"` : ''}>
    ${tool ? `<button type="button" class="tb-back" data-back title="חזרה לרשימת הכלים" aria-label="חזרה לרשימת הכלים">${BACK}</button><i class="tb-ico" aria-hidden="true">${tool.icon}</i>` : ''}
    <span class="tb-title">${tool ? `<small>${GROUPS.find(([g]) => g === tool.group)[1]}</small>` : ''}<b>${title}</b></span>
    <button type="button" class="tbl-x" aria-label="סגירה">×</button></div>`;
  const wire = () => { q('.tbl-x').addEventListener('click', close); q('[data-back]')?.addEventListener('click', list); };

  // --- רשימת הכלים ------------------------------------------------------------------------
  function list() {
    run++;
    clearFilterMarks(map);
    panel.innerHTML = `${head('כלי ניתוח')}
      <input type="search" class="tb-search" placeholder="חיפוש כלי…" aria-label="חיפוש כלי">
      ${GROUPS.map(([g, name]) => { const tools = TOOLS.filter((x) => x.group === g); return `<details class="tb-group" data-group="${g}" open><summary><span>${name}</span><em>${tools.length}</em></summary>${tools.map((x) => `<button type="button" class="tb-tool" data-tool="${x.id}"><i class="tb-ico" aria-hidden="true">${x.icon}</i><span><b>${x.name}</b><small>${x.desc}</small></span>${CHEVRON}</button>`).join('')}</details>`; }).join('')}`;
    panel.hidden = false;
    wire();
    q('.tb-search').addEventListener('input', (e) => {
      const s = e.target.value.trim().toLowerCase();
      panel.querySelectorAll('.tb-tool').forEach((b) => { b.hidden = s && !b.textContent.toLowerCase().includes(s); });
      panel.querySelectorAll('.tb-group').forEach((g) => { g.hidden = !g.querySelector('.tb-tool:not([hidden])'); if (s) g.open = true; });
    });
    panel.querySelectorAll('[data-tool]').forEach((b) => b.addEventListener('click', () => {
      if (b.dataset.tool === 'query') { close(); ctx.openQuery(); } else form(TOOLS.find((x) => x.id === b.dataset.tool));
    }));
  }

  // --- שכבות לבחירה ------------------------------------------------------------------------
  const usable = () => ctx.allLayers.filter((l) => l.style !== 'contours' && l.category.id !== 'imagery');
  const byKey = (k) => ctx.allLayers.find((l) => ctx.layerKey(l) === k);
  function layerOptions(input) {
    const fits = (l) => { const L = ctx.cache.get(ctx.layerKey(l)); return !L || (L.kind === 'feature' && (!input.geom || L.meta.geometryType === GEOM[input.geom])); };
    const opt = (l) => `<option value="${esc(ctx.layerKey(l))}">${esc(l.title)}</option>`;
    const on = usable().filter((l) => ctx.mounted.has(ctx.layerKey(l)) && fits(l));
    const cats = new Map();
    usable().filter(fits).forEach((l) => { if (!cats.has(l.category)) cats.set(l.category, []); cats.get(l.category).push(l); });
    return `<option value="">${t(input.optional ? input.none || 'ללא' : 'בחרו שכבה…')}</option>${on.length ? `<optgroup label="${t('שכבות דולקות')}">${on.map(opt).join('')}</optgroup>` : ''}`
      + [...cats].map(([c, ls]) => `<optgroup label="${esc(t(c.title || ''))}">${ls.map(opt).join('')}</optgroup>`).join('');
  }
  const loaded = async (key) => {
    const L = await ctx.load(byKey(key));
    if (L.kind !== 'feature') throw new Error(t('לשכבה הזו אין נתונים לשאילתה (שכבת תמונה)'));
    return L;
  };

  // --- טופס של כלי -------------------------------------------------------------------------
  function form(tool) {
    const id = ++run;
    const control = (i) => {
      if (i.type === 'layer') return `<select data-in="${i.key}"${i.optional ? ' data-optional' : ''}>${layerOptions(i)}</select>`;
      if (i.type === 'field') return `<select data-in="${i.key}"><option value="">${t(i.optional ? 'ללא' : 'בחרו שדה…')}</option></select>`;
      if (i.type === 'select') return `<select data-in="${i.key}">${i.options.map(([v, n]) => `<option value="${v}">${t(n)}</option>`).join('')}</select>`;
      if (i.type === 'number') return `<input data-in="${i.key}" type="number" value="${i.value}" ${i.min != null ? `min="${i.min}"` : ''} ${i.max != null ? `max="${i.max}"` : ''}>`;
      return `<input data-in="${i.key}" type="text" value="${esc(t(i.value))}">`;
    };
    const toggle = (attrs, text, row = '') => `<label class="an-check tb-switch"${row}><span>${text}</span><input type="checkbox" role="switch" ${attrs}></label>`;
    const row = (i) => {
      if (i.type === 'check') return toggle(`data-in="${i.key}"${i.value ? ' checked' : ''}`, i.label, ` data-row="${i.key}"`);
      // בחירת שכבה היא רכיב עם חיפוש, ולכן לא עוטפים אותה ב-label
      const tag = i.type === 'layer' ? 'div' : 'label';
      return `<${tag} class="an-l" data-row="${i.key}"><span>${i.label}</span>${control(i)}</${tag}>`;
    };
    const card = (title, body) => (body ? `<section class="tb-card"><h4>${title}</h4>${body}</section>` : '');
    const layers = tool.inputs.filter((i) => i.type === 'layer' || i.type === 'field'), settings = tool.inputs.filter((i) => !layers.includes(i));
    panel.innerHTML = `${head(tool.name, tool)}
      <p class="tb-desc">${tool.desc}</p>
      ${card('שכבות קלט', `${layers.map(row).join('')}${toggle('data-view', 'לעבד רק את מה שבתצוגה הנוכחית')}`)}
      ${card('הגדרות הכלי', settings.map(row).join(''))}
      ${tool.table ? '' : card('תוצאה', `<label class="an-l"><span>שם שכבת התוצאה</span><input data-name type="text" value="${esc(t(tool.name))}"></label>`)}
      <div class="acct-msg tb-msg" data-msg role="status"></div>
      <div data-out></div>
      <div class="tb-foot"><button type="button" class="an-run" data-run>${PLAY}<span>הפעלת הכלי</span></button></div>`;
    panel.scrollTop = 0;
    clearFilterMarks(map);
    // לכל שכבת קלט: בחירה עם חיפוש וסינון ישויות
    const filters = {};
    tool.inputs.filter((i) => i.type === 'layer').forEach((i) => {
      const select = q(`[data-in="${i.key}"]`);
      searchableSelect(select);
      drawInput(ctx, q(`[data-row="${i.key}"]`), i.geom, (cfg) => {
        if (id !== run || !cfg) return;
        // השכבה החדשה מתווספת לכל הרשימות, ונבחרת בזו שממנה שרטטו
        panel.querySelectorAll('select[data-in]').forEach((other) => {
          const input = tool.inputs.find((x) => x.key === other.dataset.in); if (input.type !== 'layer') return;
          const value = other === select ? ctx.layerKey(cfg) : other.value;
          other.innerHTML = layerOptions(input); other.value = value;
        });
        select.dispatchEvent(new Event('change', { bubbles: true }));
      });
      filters[i.key] = inputFilter(ctx, q(`[data-row="${i.key}"]`), { layerOptions, loaded, byKey });
    });
    wire();
    const msg = q('[data-msg]');
    const value = (i) => { const el = q(`[data-in="${i.key}"]`); return i.type === 'check' ? el.checked : i.type === 'number' ? Number(el.value) : el.value; };
    const values = () => Object.fromEntries(tool.inputs.map((i) => [i.key, value(i)]));
    const sync = () => { const v = values(); tool.inputs.forEach((i) => { if (i.when) q(`[data-row="${i.key}"]`).hidden = !i.when(v); }); };

    // שדות תלויים בשכבה שנבחרה
    async function fillFields(layerInput) {
      const dependents = tool.inputs.filter((i) => i.type === 'field' && i.of === layerInput.key);
      if (!dependents.length) return;
      dependents.forEach((d) => { const el = q(`[data-in="${d.key}"]`); el.length = 1; });
      const key = q(`[data-in="${layerInput.key}"]`).value; if (!key) return;
      msg.textContent = t('טוען…');
      try {
        const L = await loaded(key); if (id !== run || q(`[data-in="${layerInput.key}"]`).value !== key) return;
        const { fields } = readable(ctx, byKey(key), L);
        const size = { esriGeometryPolygon: 'שטח (דונם)', esriGeometryPolyline: 'אורך (מ׳)' }[L.meta.geometryType];
        dependents.forEach((d) => {
          const options = fields.filter((f) => !d.numeric || f.numeric).map((f) => [f.name, f.name]);
          if (d.size && size) options.unshift(['__size', t(size)]);
          q(`[data-in="${d.key}"]`).insertAdjacentHTML('beforeend', options.map(([v, n]) => `<option value="${esc(v)}">${esc(n)}</option>`).join(''));
        });
        msg.textContent = '';
        sync();
      } catch (e) { msg.textContent = e.message; }
    }
    tool.inputs.forEach((i) => q(`[data-in="${i.key}"]`).addEventListener('change', (e) => {
      sync();
      if (i.type === 'layer') { fillFields(i); filters[i.key].layer(e.target.value).catch((err) => { msg.textContent = err.message; }); }
    }));
    sync();

    q('[data-run]').addEventListener('click', async () => {
      const chosen = values(), btn = q('[data-run]'), out = q('[data-out]');
      const missing = tool.inputs.find((i) => (i.type === 'layer' || i.type === 'field') && !i.optional && !chosen[i.key]);
      if (missing) { msg.textContent = `${t('חסר')}: ${t(missing.label)}`; return; }
      btn.disabled = true; btn.classList.add('is-busy'); msg.textContent = t('מחשב…'); out.innerHTML = '';
      try {
        const turf = await loadTurf();
        const b = map.getBounds(), view = [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()];
        const onlyView = q('[data-view]').checked, window_ = turf.bboxPolygon(view), names = {};
        const args = { ...chosen, turf, view, names };
        const notes = [];
        for (const i of tool.inputs.filter((x) => x.type === 'layer')) {
          if (!chosen[i.key]) { args[i.key] = null; continue; }
          const L = await loaded(chosen[i.key]), cfg = byKey(chosen[i.key]);
          let features = readable(ctx, cfg, L).features;
          if (i.geom === 'polygon' && L.meta.geometryType !== GEOM.polygon) throw new Error(t('שכבת האזורים צריכה להיות שכבת פוליגונים.'));
          if (i.geom === 'line' && L.meta.geometryType !== GEOM.line) throw new Error(t('לניתוח לאורך קו צריך לבחור שכבת קווים או לשרטט קו.'));
          features = await filters[i.key].apply(turf, features, L.meta.geometryType);
          if (onlyView && i.key !== 'area' && i.key !== 'line') features = features.filter((f) => turf.booleanIntersects(f, window_));
          if (!features.length) throw new Error(`${t('אין ישויות לניתוח בשכבה')}: ${cfg.title}`);
          if (L.big) notes.push(t('שכבה גדולה: נותחו רק הישויות שנטענו לתצוגה.'));
          names[i.key] = cfg.title; args[i.key] = features;
        }
        await new Promise((r) => setTimeout(r, 30)); // כדי שההודעה "מחשב" תוצג לפני חישוב כבד
        const result = await tool.run(args);
        if (id !== run) return;
        clearFilterMarks(map); // כדי שההדגשה לא תסתיר את התוצאה
        if (result.note) notes.push(result.note);
        if (result.table) showStats(out, tool, result.table);
        else if (!result.features.length) notes.push(t('לא התקבלו תוצאות.'));
        else await addResult(out, tool, result, q('[data-name]').value.trim() || t(tool.name));
        msg.textContent = notes.join(' ');
      } catch (e) { console.warn(e); msg.textContent = e.message; }
      btn.disabled = false; btn.classList.remove('is-busy');
      (out.firstElementChild || msg).scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    });
  }

  function showStats(out, tool, { head: cols, rows }) {
    const titles = cols.map((c) => (c ? t(c) : ''));
    out.innerHTML = `<div class="wx-table tb-stats"><div><table><tr>${titles.map((c) => `<th>${esc(c)}</th>`).join('')}</tr>${rows.map((r) => `<tr>${r.map((c) => `<td dir="auto">${esc(c)}</td>`).join('')}</tr>`).join('')}</table></div></div>
      <div class="acct-row"><button type="button" class="acct-more" data-csv>Excel (CSV)</button></div>`;
    out.querySelector('[data-csv]').addEventListener('click', () => save(`${tool.id}.csv`, csv([titles, ...rows]), 'text/csv;charset=utf-8'));
  }

  // התוצאה נוספת כשכבה (בקטגוריה "שכבות שנוספו") עם אפשרות לטבלה, ייצוא והסרה
  async function addResult(out, tool, { features, renderer }, title) {
    const clean = features.map((f) => { const { OBJECTID, ...p } = f.properties; return { type: 'Feature', geometry: f.geometry, properties: p }; });
    const data = { type: 'FeatureCollection', features: clean, ...(renderer ? { renderer } : {}) };
    const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/geo+json' }));
    const item = { id: `an-${Date.now()}-${++serial}`, title, ext: { type: 'geojson', url } };
    await ctx.addUserLayer('added', item, true);
    const cfg = ctx.allLayers.find((l) => l.itemId === item.id);
    const file = title.replace(/[\\/:*?"<>|]+/g, ' ').trim();
    out.innerHTML = `<div class="an-total"><b>${clean.length.toLocaleString('en')}</b> <span>ישויות בשכבה החדשה</span></div>
      <div class="acct-row"><button type="button" class="acct-more" data-table>טבלה</button><button type="button" class="acct-more" data-csv>Excel (CSV)</button><button type="button" class="acct-more" data-gj>GeoJSON</button><button type="button" class="acct-more" data-remove>הסרת השכבה</button></div>`;
    out.querySelector('[data-table]').addEventListener('click', async () => showTable(ctx, { ...cfg, itemId: undefined }, await ctx.load(cfg)));
    out.querySelector('[data-gj]').addEventListener('click', () => save(`${file}.geojson`, JSON.stringify({ type: 'FeatureCollection', features: clean }), 'application/geo+json'));
    out.querySelector('[data-csv]').addEventListener('click', () => {
      const keys = Object.keys(clean[0].properties);
      save(`${file}.csv`, csv([keys, ...clean.map((f) => keys.map((k) => f.properties[k]))]), 'text/csv;charset=utf-8');
    });
    out.querySelector('[data-remove]').addEventListener('click', () => { ctx.removeUserLayer(cfg); out.innerHTML = ''; });
  }
}
