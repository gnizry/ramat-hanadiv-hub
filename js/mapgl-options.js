// אפשרויות לכל שכבה בדף MapLibre: שקיפות, סימבולוגיה (צבע / לפי שדה / מספרי), גודל, אייקון,
// הצגת פופאפ, ותוויות לפי שדה לבחירה. ההגדרות נשמרות על השכבה ומוחלות מחדש אחרי החלפת מפת רקע.
import { PALETTES, tint, shade, mix } from './style.js';
import { GLYPH_NAMES } from './icons.js';
import { showTable } from './mapgl-table.js';
import { SHAPES_HE, symbolOf } from './mapgl-trees.js';

const NEUTRAL = '#9aa7ab';
const FONT = ['Noto Sans Regular'];
const GLYPH_HE = { dot: 'נקודה', tree: 'עץ', flower: 'פרח', paw: 'עקבות', landmark: 'אתר', drop: 'טיפה', camera: 'מצלמה', eye: 'עין', info: 'מידע', star: 'כוכב', bench: 'ספסל', trash: 'פח', picnic: 'שולחן', playground: 'משחקים', shed: 'מבנה', sign: 'שלט', toilet: 'שירותים', hex: 'משושה', gate: 'שער', hydrant: 'הידרנט', tap: 'ברז', bird: 'ציפור', ring: 'טבעת', bee: 'דבורה', butterfly: 'פרפר', bat: 'עטלף', fish: 'דג', deer: 'צבי', ant: 'נמלה', flask: 'מבחנה', wrench: 'מפתח ברגים', pump: 'משאבה', dam: 'סכר', fuel: 'דלק', post: 'עמוד', pin: 'סיכה', binoculars: 'משקפת', moon: 'ירח', tortoise: 'צב', leaf: 'עלה', sprout: 'נבט', pine: 'אורן', acorn: 'בלוט', olive: 'זית', clipboard: 'לוח', house: 'בית', column: 'עמוד עתיק', pickaxe: 'מעדר', scenery: 'נוף', quarry: 'מחצבה', image: 'תמונה', warning: 'אזהרה' };

const geomOf = (L) => ({ esriGeometryPolygon: 'polygon', esriGeometryPolyline: 'line' }[L.meta?.geometryType] || 'point');
const isNum = (f) => /Integer|Double|Single|SmallInteger/.test(f.type);
const fieldsOf = (L, ctx, cfg) => (L.meta.fields || []).filter((f) => !/^(objectid|fid|globalid|shape)/i.test(f.name) && f.type !== 'esriFieldTypeGeometry').map((f) => ({ ...f, label: ctx.fieldLabel({ name: f.name, alias: f.alias }, cfg) || f.alias || f.name }));

// --- חישוב צבעים לפי מצב סימבולוגיה ---------------------------------------------------------
// מחזיר { expr (צבע או ביטוי), legend, classes } כש-classes משמש גם לבניית תמונות סיכה
function colorPlan(L, o) {
  const feats = L.geojson.features;
  if (o.mode === 'field' && o.field) {
    const pal = PALETTES[o.palette] || PALETTES['הרמוני'];
    const f = L.meta.fields.find((x) => x.name === o.field);
    if (f && isNum(f) && o.numeric) {
      const vals = feats.map((x) => +x.properties?.[o.field]).filter(Number.isFinite);
      if (vals.length) {
        const mn = Math.min(...vals), mx = Math.max(...vals), k = 5, step = (mx - mn) / k || 1;
        const base = o.color || L.base;
        const cols = Array.from({ length: k }, (_, i) => mix(tint(base, 0.7), shade(base, 0.25), i / (k - 1)));
        (o.catColors ? cols : []).forEach((c, i) => { cols[i] = o.catColors[`#${i}`] || c; }); // צבע שנבחר ידנית לטווח
        const breaks = Array.from({ length: k - 1 }, (_, i) => mn + step * (i + 1));
        const fmt = (v) => (Number.isInteger(v) ? String(v) : v.toFixed(1));
        return { kind: 'num', field: o.field, cols, breaks, keys: cols.map((_, i) => `#${i}`), legend: cols.map((c, i) => ({ color: c, label: `${fmt(mn + step * i)} – ${fmt(mn + step * (i + 1))}` })) };
      }
    }
    const counts = new Map();
    feats.forEach((x) => { const v = x.properties?.[o.field]; if (v != null && v !== '') counts.set(String(v), (counts.get(String(v)) || 0) + 1); });
    const top = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12).map((e) => e[0]);
    const dom = f?.domain?.codedValues || [];
    const nm = (v) => dom.find((c) => String(c.code) === v)?.name || v;
    const cols = top.map((v, i) => o.catColors?.[v] || pal[i % pal.length]);
    const other = o.catColors?.__other || NEUTRAL;
    const hasOther = counts.size > 12;
    return { kind: 'cat', field: o.field, values: top, cols, other, keys: top.concat(hasOther ? ['__other'] : []), legend: top.map((v, i) => ({ color: cols[i], label: nm(v) })).concat(hasOther ? [{ color: other, label: 'אחר' }] : []) };
  }
  return { kind: 'single', cols: [o.color || L.base], legend: [{ color: o.color || L.base, label: '' }] };
}
const colorExpr = (plan) => {
  if (plan.kind === 'single') return plan.cols[0];
  if (plan.kind === 'cat') return ['match', ['to-string', ['get', plan.field]], ...plan.values.flatMap((v, i) => [v, plan.cols[i]]), plan.other];
  const e = ['step', ['to-number', ['get', plan.field], 0], plan.cols[0]];
  plan.breaks.forEach((b, i) => e.push(b, plan.cols[i + 1]));
  return e;
};

// צבע של רשומה בודדת לפי הסימבולוגיה שנבחרה (לדגמים התלת-ממדיים)
export function colorFor(L, props) {
  const plan = colorPlan(L, L.opts || {}), v = props?.[plan.field];
  if (plan.kind === 'cat') return plan.cols[plan.values.indexOf(String(v))] || plan.other;
  if (plan.kind === 'num') return plan.cols[plan.breaks.filter((b) => +v >= b).length];
  return plan.cols[0];
}

// --- הפעלת ההגדרות על שכבות המפה ----------------------------------------------------------------
async function applyStyle(ctx, key) {
  const L = ctx.cache.get(key), o = L.opts || {}, map = ctx.map;
  if (!L.ids || L.kind !== 'feature' || L.cfg?.style === 'contours') return;
  const sid = `src-${key}`;
  const g = geomOf(L);
  const plan = colorPlan(L, o);
  const expr = colorExpr(plan);
  L.legend = plan.legend;
  const has = (id) => map.getLayer(id);
  if (g === 'polygon') {
    if (has(`${sid}-fill`)) map.setPaintProperty(`${sid}-fill`, 'fill-color', expr);
    if (has(`${sid}-line`)) map.setPaintProperty(`${sid}-line`, 'line-color', plan.kind === 'single' ? shade(plan.cols[0], 0.25) : expr);
    if (has(`${sid}-fill`) && o.fillAlpha != null) map.setPaintProperty(`${sid}-fill`, 'fill-opacity', o.fillAlpha * (o.opacity ?? 1));
  } else if (g === 'line') {
    if (has(`${sid}-line`)) {
      map.setPaintProperty(`${sid}-line`, 'line-color', expr);
      if (o.width) {
        const w = ['interpolate', ['linear'], ['zoom'], 10, o.width * 0.5, 16, o.width * 1.1, 19, o.width * 1.8];
        map.setPaintProperty(`${sid}-line`, 'line-width', w);
        if (has(`${sid}-case`)) map.setPaintProperty(`${sid}-case`, 'line-width', ['interpolate', ['linear'], ['zoom'], 10, o.width * 0.5 + (L.cfg?.casingExtra ?? 3), 16, o.width * 1.1 + (L.cfg?.casingExtra ?? 3), 19, o.width * 1.8 + (L.cfg?.casingExtra ?? 3)]);
      }
    }
  } else if (has(`${sid}-pt`)) {
    const pt = map.getLayer(`${sid}-pt`);
    const glyph = o.icon || L.cfg?.icon;
    if (pt.type === 'circle') {
      map.setPaintProperty(`${sid}-pt`, 'circle-color', expr);
      if (o.size) map.setPaintProperty(`${sid}-pt`, 'circle-radius', ['interpolate', ['linear'], ['zoom'], 11, o.size * 0.5, 17, o.size]);
      if (glyph && !L.dense && o.icon) { /* אייקון נבחר על שכבת עיגולים: מתחלף ל-סיכה בהמשך */ }
    } else {
      // סיכות עם אייקון: תמונה לכל צבע
      const g0 = glyph || 'dot';
      let img;
      if (plan.kind === 'single') img = await ctx.ensurePin(plan.cols[0], g0);
      else if (plan.kind === 'cat') img = ['match', ['to-string', ['get', plan.field]], ...(await Promise.all(plan.values.map(async (v, i) => [v, await ctx.ensurePin(plan.cols[i], g0)]))).flat(), await ctx.ensurePin(plan.other, g0)];
      else { img = ['step', ['to-number', ['get', plan.field], 0], await ctx.ensurePin(plan.cols[0], g0)]; for (let i = 0; i < plan.breaks.length; i++) img.push(plan.breaks[i], await ctx.ensurePin(plan.cols[i + 1], g0)); }
      map.setLayoutProperty(`${sid}-pt`, 'icon-image', img);
      if (o.size) map.setLayoutProperty(`${sid}-pt`, 'icon-size', ['interpolate', ['linear'], ['zoom'], 11, 0.7 * o.size, 16, 1.2 * o.size, 19, 1.5 * o.size]);
    }
  }
  applyOpacity(ctx, key);
  ctx.syncTrees?.();
}

function applyOpacity(ctx, key) {
  const L = ctx.cache.get(key), map = ctx.map, op = L.opts?.opacity ?? 1;
  (L.ids || []).forEach((id) => {
    const l = map.getLayer(id); if (!l) return;
    const p = { fill: 'fill-opacity', line: 'line-opacity', circle: 'circle-opacity', raster: 'raster-opacity', symbol: 'icon-opacity' }[l.type];
    if (!p) return;
    if (l.type === 'fill' && L.opts?.fillAlpha != null) return;
    const base = /-case$/.test(id) ? 0.9 : l.type === 'fill' ? (L.cfg?.fillAlpha ?? 0.4) : 1;
    if (l.type === 'line' && /-glow$/.test(id)) return;
    map.setPaintProperty(id, p, base * op);
  });
}

// תוויות לפי שדה: שכבת טקסט נפרדת, מתווספת/מוסרת לפי הבחירה
function applyLabels(ctx, key) {
  const L = ctx.cache.get(key), map = ctx.map, o = L.opts || {};
  if (!L.ids) return;
  const id = `src-${key}-lbl`;
  if (map.getLayer(id)) { map.removeLayer(id); L.ids = L.ids.filter((x) => x !== id); }
  if (!o.labelField) return;
  const g = geomOf(L);
  const layout = { 'text-field': ['to-string', ['coalesce', ['get', o.labelField], '']], 'text-font': FONT, 'text-size': o.labelSize || 12, 'text-optional': true };
  if (g === 'point') Object.assign(layout, { 'text-offset': [0, 1.3], 'text-anchor': 'top' });
  if (g === 'line') layout['symbol-placement'] = 'line';
  map.addLayer({ id, type: 'symbol', source: `src-${key}`, layout, paint: { 'text-color': '#14262e', 'text-halo-color': 'rgba(255,255,255,.92)', 'text-halo-width': 1.5 } });
  L.ids.push(id);
}

export async function reapplyOptions(ctx, key) {
  const L = ctx.cache.get(key);
  if (!L?.opts) return;
  await applyStyle(ctx, key);
  applyLabels(ctx, key);
}

// --- ממשק התפריט -----------------------------------------------------------------------------
export function buildOptions(ctx, cfg, root) {
  const key = ctx.layerKey(cfg);
  const get = () => ctx.cache.get(key);
  const need = () => { const L = get(); if (!L) return null; L.opts = L.opts || {}; return L; };
  const loaded = () => { const L = get(); return L && L.kind === 'feature' && L.ids; };
  const h = (html) => { const d = document.createElement('div'); d.innerHTML = html; return d.firstElementChild; };
  root.innerHTML = '';
  const note = h('<p class="opts-note">הפעילו את השכבה כדי לשנות הגדרות.</p>');
  const box = h('<div class="opts-box"></div>');
  root.append(note, box);
  if (!cfg.sourceItemId && cfg.download !== false) root.append(h(`<div class="opts-row"><a class="opts-dl" href="data.html#q=${encodeURIComponent(cfg.title)}" target="_blank" rel="noopener">הורדת הנתונים (דף ההורדות)</a></div>`));
  if (cfg.sourceItemId) root.append(h(`<div class="opts-row"><a class="opts-dl" href="data.html#q=${encodeURIComponent(cfg.title)}" target="_blank" rel="noopener">הורדת קובץ המקור (דף ההורדות)</a></div>`)); // תצלום אוויר: קובץ מקור להורדה

  const build = () => {
    const L = get();
    if (!L) { note.hidden = false; box.hidden = true; return; }
    if (L.kind !== 'feature') { box.innerHTML = '<div class="opts-row"><label>שקיפות</label><input type="range" min="0.1" max="1" step="0.05" value="1" data-op></div>'; note.hidden = true; box.hidden = false; box.querySelector('[data-op]').addEventListener('input', (e) => { L.opts = { ...(L.opts || {}), opacity: +e.target.value }; applyOpacity(ctx, key); }); return; }
    note.hidden = true; box.hidden = false;
    const g = geomOf(L), flds = fieldsOf(L, ctx, cfg), o = L.opts || {};
    const fopts = flds.map((f) => `<option value="${f.name}">${f.label}</option>`).join('');
    const glyphOpts = GLYPH_NAMES.map((n) => `<option value="${n}">${GLYPH_HE[n] || n}</option>`).join('');
    box.innerHTML = `
      <div class="opts-row"><label>שקיפות</label><input type="range" min="0.1" max="1" step="0.05" value="${o.opacity ?? 1}" data-op></div>
      <div class="opts-sec">סימבולוגיה</div>
      <div class="opts-row"><label>צבע לפי</label><select data-mode><option value="single">צבע אחד</option><option value="field">שדה</option></select></div>
      <div class="opts-row" data-r-field hidden><label>שדה</label><select data-field>${fopts}</select></div>
      <div class="opts-row" data-r-num hidden><label>סוג</label><select data-numeric><option value="">קטגוריות</option><option value="1">טווחים מספריים</option></select></div>
      <div class="opts-row" data-r-pal hidden><label>פלטה</label><select data-pal>${Object.keys(PALETTES).map((p) => `<option>${p}</option>`).join('')}</select></div>
      <div class="opts-cats" data-cats hidden></div>
      <div class="opts-row" data-r-col><label>צבע</label><input type="color" data-col value="${o.color || L.base}"></div>
      ${g === 'point' ? `<div class="opts-row"><label>בתלת-ממד</label><select data-3d>${Object.entries(SHAPES_HE).map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select></div>
      <div class="opts-row" data-r-icon><label>אייקון</label><select data-icon>${glyphOpts}</select></div>` : ''}
      <div class="opts-row"><label>${g === 'line' ? 'עובי' : g === 'point' ? 'גודל' : 'שקיפות מילוי'}</label><input type="range" data-size ${g === 'line' ? 'min="1" max="10" step="0.5"' : g === 'point' ? 'min="0.6" max="2" step="0.1"' : 'min="0" max="1" step="0.05"'} value="${g === 'line' ? (o.width ?? cfg.lineWidth ?? 2.5) : g === 'point' ? (o.size ?? 1) : (o.fillAlpha ?? cfg.fillAlpha ?? 0.4)}"></div>
      <div class="opts-sec">תוויות ופופאפ</div>
      <div class="opts-row"><label>תווית</label><select data-lbl><option value="">ללא</option>${fopts}</select></div>
      <div class="opts-row"><label>גודל טקסט</label><input type="range" data-lsize min="9" max="20" step="1" value="${o.labelSize || 12}"></div>
      <div class="opts-row"><label><input type="checkbox" data-popup ${L.popup !== false ? 'checked' : ''}> הצג פופאפ בלחיצה</label></div>
      <div class="opts-row"><button type="button" data-reset>איפוס</button><button type="button" data-zoom>התמקד בשכבה</button><button type="button" data-table>הצג כטבלה</button></div>
`;
    const q = (s) => box.querySelector(s);
    if (o.mode) q('[data-mode]').value = o.mode;
    if (o.field) q('[data-field]').value = o.field;
    if (o.palette) q('[data-pal]').value = o.palette;
    if (o.numeric) q('[data-numeric]').value = '1';
    if (o.labelField) q('[data-lbl]').value = o.labelField;
    if (q('[data-icon]')) q('[data-icon]').value = o.icon || L.cfg?.icon || 'dot';
    const d3 = q('[data-3d]');
    if (d3) {
      d3.value = symbolOf(cfg, L);
      d3.addEventListener('change', () => { const L2 = need(); L2.opts.symbol3d = d3.value; ctx.syncTrees(); if (d3.value !== 'off' && ctx.getMode() !== '3d') document.querySelector('#mode-3d').click(); });
    }
    const sync = () => {
      const f = q('[data-mode]').value === 'field';
      q('[data-r-field]').hidden = q('[data-r-pal]').hidden = !f;
      const fld = flds.find((x) => x.name === q('[data-field]').value);
      q('[data-r-num]').hidden = !(f && fld && isNum(fld));
      q('[data-r-col]').hidden = f && !q('[data-r-num]').hidden && q('[data-numeric]').value ? false : f;
    };
    // שורה לכל קטגוריה (או טווח): לחיצה על הריבוע משנה את הצבע שלה בלבד
    const renderCats = () => {
      const L2 = get(), wrap = q('[data-cats]'), plan = colorPlan(L2, L2.opts || {});
      wrap.hidden = plan.kind === 'single';
      wrap.replaceChildren(...(plan.keys || []).map((k, i) => {
        const row = document.createElement('label'); row.className = 'opts-cat';
        const inp = document.createElement('input'); inp.type = 'color'; inp.value = plan.legend[i].color;
        inp.addEventListener('change', async () => { L2.opts.catColors = { ...L2.opts.catColors, [k]: inp.value }; await applyStyle(ctx, key); renderCats(); });
        const name = document.createElement('span'); name.textContent = plan.legend[i].label;
        row.append(inp, name);
        return row;
      }));
    };
    const collect = async () => {
      const L2 = need(); if (!L2) return;
      const f = q('[data-mode]').value === 'field';
      const sz = +q('[data-size]').value;
      L2.opts = { ...L2.opts, mode: f ? 'field' : 'single', field: q('[data-field]').value, palette: q('[data-pal]').value, numeric: !!q('[data-numeric]').value && !q('[data-r-num]').hidden, color: q('[data-col]').value,
        ...(q('[data-icon]') ? { icon: q('[data-icon]').value } : {}),
        ...(g === 'line' ? { width: sz } : g === 'point' ? { size: sz } : { fillAlpha: sz }) };
      sync();
      await applyStyle(ctx, key);
      renderCats();
    };
    // החלפת שדה, סוג או פלטה מאפסת את הצבעים שנבחרו ידנית
    ['[data-mode]', '[data-field]', '[data-numeric]', '[data-pal]'].forEach((s) => q(s).addEventListener('change', () => { const L2 = need(); if (L2) delete L2.opts.catColors; collect(); }));
    ['[data-col]', '[data-size]'].forEach((s) => q(s).addEventListener('input', () => { if (q('[data-col]') === document.activeElement) q('[data-mode]').value = q('[data-mode]').value; collect(); }));
    q('[data-icon]')?.addEventListener('change', async () => {
      // שכבה שמוצגת כעיגולים (ללא אייקון) מקבלת סיכות: הטעינה מחדש של השכבה
      const L2 = need(); L2.opts.icon = q('[data-icon]').value;
      if (L2.cfg && !L2.cfg.icon) L2.cfg.icon = L2.opts.icon;
      ctx.remount?.(key);
    });
    q('[data-op]').addEventListener('input', (e) => { const L2 = need(); L2.opts.opacity = +e.target.value; applyOpacity(ctx, key); ctx.syncTrees(); });
    q('[data-lbl]').addEventListener('change', (e) => { const L2 = need(); L2.opts.labelField = e.target.value; applyLabels(ctx, key); });
    q('[data-lsize]').addEventListener('input', (e) => { const L2 = need(); L2.opts.labelSize = +e.target.value; applyLabels(ctx, key); });
    q('[data-popup]').addEventListener('change', (e) => { get().popup = e.target.checked; });
    q('[data-reset]').addEventListener('click', async () => { const L2 = get(); L2.opts = {}; L2.popup = true; await applyStyle(ctx, key); applyLabels(ctx, key); build(); });
    q('[data-table]').addEventListener('click', () => showTable(ctx, cfg, get()));
    q('[data-zoom]').addEventListener('click', () => {
      const b = new maplibregl.LngLatBounds();
      const walk = (c) => (typeof c[0] === 'number' ? b.extend(c) : c.forEach(walk));
      get().geojson.features.forEach((f) => f.geometry && walk(f.geometry.coordinates));
      if (!b.isEmpty()) ctx.map.fitBounds(b, { padding: 60, maxZoom: 17 });
    });
    sync();
    renderCats();
  };
  // התפריט נבנה כשהשכבה נטענה; אם עוד לא, מנסים שוב בכל פתיחה/שינוי מתג
  build();
  const li = root.closest('li');
  li?.querySelector('input[type=checkbox]')?.addEventListener('change', () => setTimeout(build, 1500));
  li?.querySelector('.opts-btn')?.addEventListener('click', () => setTimeout(build, 50));
}
