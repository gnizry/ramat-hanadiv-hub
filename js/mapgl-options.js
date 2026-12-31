// אפשרויות לכל שכבה בדף MapLibre: שקיפות, סימבולוגיה (צבע / לפי שדה / מספרי), גודל, אייקון,
// הצגת פופאפ, ותוויות לפי שדה לבחירה. ההגדרות נשמרות על השכבה ומוחלות מחדש אחרי החלפת מפת רקע.
import { isPrivate } from './private-fields.js';
import { PALETTES, tint, shade, mix } from './style.js';
import { EDGES, edgeMode } from './park-edge.js';
import { iconSize, dotRadius, clusterRadius, lineWidth } from './carto.js';
import { GLYPH_NAMES, MARKERS, pinSymbol, glyphWords } from './icons.js';
import { altQuery } from './keyboard.js';
import { shapeThumbs, SHAPES_HE, PLANT_SHAPES, symbolOf } from './mapgl-trees.js';

const NEUTRAL = '#9aa7ab';
const FONT = ['Noto Sans Regular'];
const GLYPH_HE = { dot: 'נקודה', allium: 'שום הגלגל', tree: 'עץ', flower: 'פרח', paw: 'עקבות', landmark: 'אתר', drop: 'טיפה', camera: 'מצלמה', eye: 'עין', info: 'מידע', star: 'כוכב', bench: 'ספסל', trash: 'פח', picnic: 'שולחן', playground: 'משחקים', shed: 'מבנה', sign: 'שלט', toilet: 'שירותים', hex: 'משושה', gate: 'שער', hydrant: 'הידרנט', tap: 'ברז', bird: 'ציפור', ring: 'טבעת', bee: 'דבורה', butterfly: 'פרפר', bat: 'עטלף', fish: 'דג', deer: 'צבי', ant: 'נמלה', flask: 'מבחנה', wrench: 'מפתח ברגים', pump: 'משאבה', dam: 'סכר', fuel: 'דלק', post: 'עמוד', pin: 'סיכה', binoculars: 'משקפת', moon: 'ירח', tortoise: 'צב', leaf: 'עלה', sprout: 'נבט', pine: 'אורן', acorn: 'בלוט', olive: 'זית', clipboard: 'לוח', house: 'בית', column: 'עמוד עתיק', pickaxe: 'מעדר', scenery: 'נוף', quarry: 'מחצבה', image: 'תמונה', warning: 'אזהרה' };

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
// צבע ואייקון משתנים רק כשהמשתמש בחר בהם; אחרת נשארת הסימבולוגיה המקורית של השכבה. גודל ועובי חלים תמיד.
async function applyStyle(ctx, key) {
  const L = ctx.cache.get(key), o = L.opts || {}, map = ctx.map;
  if (L.ids && L.kind !== 'feature') return applyOther(ctx, key);
  if (!L.ids || L.cfg?.style === 'contours') return;
  const sid = `src-${key}`;
  const g = geomOf(L);
  const own = o.mode === 'single' || o.mode === 'field'; // המשתמש בחר צביעה משלו
  const plan = own ? colorPlan(L, o) : null;
  const expr = own ? colorExpr(plan) : null;
  if (own) L.legend = plan.legend;
  const has = (id) => map.getLayer(id);
  if (g === 'polygon') {
    if (own && has(`${sid}-fill`) && L.cfg?.style !== 'garden') map.setPaintProperty(`${sid}-fill`, 'fill-color', expr);
    if (own && has(`${sid}-line`)) map.setPaintProperty(`${sid}-line`, 'line-color', plan.kind === 'single' ? shade(plan.cols[0], 0.25) : expr);
    if (own && has(`${sid}-band`)) map.setPaintProperty(`${sid}-band`, 'line-color', expr);
    // דוגמת המילוי שייכת לסימבולוגיה המקורית, ולא מתאימה לצביעה לפי שדה אחר
    if (own && has(`${sid}-pattern`)) map.setLayoutProperty(`${sid}-pattern`, 'visibility', plan.kind === 'single' && typeof L.cfg?.pattern === 'string' ? 'visible' : 'none');
    if (has(`${sid}-fill`) && o.fillAlpha != null) map.setPaintProperty(`${sid}-fill`, 'fill-opacity', o.fillAlpha * (o.opacity ?? 1));
    if (has(`${sid}-line`) && o.outlineWidth != null) map.setPaintProperty(`${sid}-line`, 'line-width', o.outlineWidth);
  } else if (g === 'line') {
    if (has(`${sid}-line`)) {
      if (own) {
        [`${sid}-line`, `${sid}-line2`].filter(has).forEach((id) => map.setPaintProperty(id, 'line-color', expr));
        if (has(`${sid}-mark`)) map.setPaintProperty(`${sid}-mark`, 'icon-color', expr);
      }
      if (o.dash != null) map.setPaintProperty(`${sid}-line`, 'line-dasharray', o.dash ? [2, 1.5] : undefined);
      if (o.width) {
        [`${sid}-line`, `${sid}-line2`].filter(has).forEach((id) => map.setPaintProperty(id, 'line-width', lineWidth(o.width)));
        if (has(`${sid}-case`)) map.setPaintProperty(`${sid}-case`, 'line-width', lineWidth(o.width, 1, L.cfg?.casingExtra ?? 2.6));
        if (has(`${sid}-shadow`)) map.setPaintProperty(`${sid}-shadow`, 'line-width', lineWidth(o.width, 1, 5.6));
      }
    }
  } else if (has(`${sid}-pt`)) {
    const k = o.size;
    if (has(`${sid}-dot`)) {
      if (own) map.setPaintProperty(`${sid}-dot`, 'circle-color', expr);
      if (k) map.setPaintProperty(`${sid}-dot`, 'circle-radius', dotRadius(k));
    }
    if (map.getLayer(`${sid}-pt`).type === 'circle') {
      if (own) map.setPaintProperty(`${sid}-pt`, 'circle-color', expr);
      if (k) map.setPaintProperty(`${sid}-pt`, 'circle-radius', L.dense ? 3.2 * k : ['interpolate', ['linear'], ['zoom'], 11, 3.5 * k, 17, 7 * k]);
    } else {
      if (own) {
        // סיכות עם אייקון: תמונה לכל צבע
        const g0 = o.icon || L.cfg?.icon || 'dot';
        const pin = (c) => ctx.ensurePin(c, g0, o.marker || L.cfg?.marker);
        let img;
        if (plan.kind === 'single') img = await pin(plan.cols[0]);
        else if (plan.kind === 'cat') img = ['match', ['to-string', ['get', plan.field]], ...(await Promise.all(plan.values.map(async (v, i) => [v, await pin(plan.cols[i])]))).flat(), await pin(plan.other)];
        else { img = ['step', ['to-number', ['get', plan.field], 0], await pin(plan.cols[0])]; for (let i = 0; i < plan.breaks.length; i++) img.push(plan.breaks[i], await pin(plan.cols[i + 1])); }
        map.setLayoutProperty(`${sid}-pt`, 'icon-image', img);
      }
      if (k) map.setLayoutProperty(`${sid}-pt`, 'icon-size', iconSize(k * (L.cfg?.iconScale || 1)));
    }
    // שכבה צפופה: גם עיגולי האיגוד משתנים, כדי שהשינוי ייראה גם בזום רחוק
    if (k && has(`${sid}-cl`)) {
      const c = 0.6 + 0.4 * k;
      map.setPaintProperty(`${sid}-cl`, 'circle-radius', clusterRadius(c));
      if (has(`${sid}-cd`) && c !== 1) map.setLayoutProperty(`${sid}-cd`, 'visibility', 'none'); // טבעת ההרכב בגודל קבוע
      if (own && plan.kind === 'single') map.setPaintProperty(`${sid}-cl`, 'circle-stroke-color', plan.cols[0]);
    }
  }
  applyOpacity(ctx, key);
  ctx.syncTrees?.();
}

// שכבות שאינן ישויות: אריחים וקטוריים (צבע, מילוי, עובי וגודל) ותמונה (בהירות, ניגודיות ורוויה)
function applyOther(ctx, key) {
  const L = ctx.cache.get(key), o = L.opts || {}, map = ctx.map, sid = `src-${key}`;
  const set = (id, prop, v) => { if (v != null && map.getLayer(id)) map.setPaintProperty(id, prop, v); };
  if (L.kind === 'raster') {
    ['brightness-max', 'brightness-min', 'contrast', 'saturation'].forEach((k) => set(`${sid}-r`, `raster-${k}`, o[k]));
  } else {
    if (o.mode === 'single') {
      set(`${sid}-f`, 'fill-color', o.color); set(`${sid}-pt`, 'circle-color', o.color);
      set(`${sid}-ln`, 'line-color', o.color); set(`${sid}-o`, 'line-color', shade(o.color, 0.25));
      L.legend0 ||= L.legend; L.legend = [{ color: o.color, label: '' }];
    } else if (L.legend0) L.legend = L.legend0;
    set(`${sid}-f`, 'fill-opacity', o.fillAlpha != null ? o.fillAlpha * (o.opacity ?? 1) : null);
    set(`${sid}-o`, 'line-width', o.outlineWidth); set(`${sid}-ln`, 'line-width', o.width);
    set(`${sid}-pt`, 'circle-radius', o.size ? 6 * o.size : null);
  }
  applyOpacity(ctx, key);
}

function applyOpacity(ctx, key) {
  const L = ctx.cache.get(key), map = ctx.map, op = L.opts?.opacity ?? 1;
  (L.ids || []).forEach((id) => {
    const l = map.getLayer(id); if (!l) return;
    const p = { fill: 'fill-opacity', line: 'line-opacity', circle: 'circle-opacity', raster: 'raster-opacity', symbol: 'icon-opacity' }[l.type];
    if (!p) return;
    if (l.type === 'fill' && L.opts?.fillAlpha != null) return;
    // שקיפות הבסיס כפי שצוירה, כדי שלא תלך ותוכפל
    L.base0 ||= {};
    const now = map.getPaintProperty(id, p);
    const base = (L.base0[id] ??= now ?? (l.type === 'fill' ? (L.cfg?.fillAlpha ?? (L.kind === 'vt' ? 0.55 : 0.4)) : 1));
    if (typeof base !== 'number') { if (l.type === 'fill') map.setPaintProperty(id, p, base.map((v, i) => (i > 3 && i % 2 === 0 ? v * op : v))); return; } // דוגמת מילוי: שקיפות לפי זום
    if (l.type === 'line' && /-(glow|band|around\d)$/.test(id)) return;
    if (l.type === 'circle') { const sp = 'circle-stroke-opacity'; map.setPaintProperty(id, sp, (L.base0[id + sp] ??= map.getPaintProperty(id, sp) ?? 1) * op); }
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
  const val = (name) => ['to-string', ['coalesce', ['get', name], '']];
  const text = o.labelField2 ? ['concat', val(o.labelField), '\n', val(o.labelField2)] : val(o.labelField);
  const layout = { 'text-field': text, 'text-font': o.labelBold ? ['Noto Sans Bold'] : FONT, 'text-size': o.labelSize || 12, 'text-optional': true };
  if (o.labelAll) Object.assign(layout, { 'text-allow-overlap': true, 'text-ignore-placement': true });
  if (g === 'point') Object.assign(layout, { above: { 'text-offset': [0, -1.3], 'text-anchor': 'bottom' }, center: { 'text-anchor': 'center' } }[o.labelPos] || { 'text-offset': [0, 1.3], 'text-anchor': 'top' });
  if (g === 'line') layout['symbol-placement'] = 'line';
  // הילה כהה סביב טקסט בהיר, כדי שיישאר קריא
  const color = o.labelColor || '#14262e', light = parseInt(color.slice(1, 3), 16) * 0.3 + parseInt(color.slice(3, 5), 16) * 0.6 + parseInt(color.slice(5, 7), 16) * 0.1 > 160;
  map.addLayer({ id, type: 'symbol', source: `src-${key}`, ...(L.kind === 'vt' ? { 'source-layer': 'f' } : {}), ...(o.labelMin ? { minzoom: o.labelMin } : {}), layout, paint: { 'text-color': color, 'text-halo-color': light ? 'rgba(20,38,46,.9)' : 'rgba(255,255,255,.92)', 'text-halo-width': 1.5 } });
  L.ids.push(id);
  ctx.restack?.();
}

export async function reapplyOptions(ctx, key) {
  const L = ctx.cache.get(key);
  if (!L?.opts) return;
  await applyStyle(ctx, key);
  applyLabels(ctx, key);
  ctx.restack?.();
}

// --- ממשק התפריט -----------------------------------------------------------------------------
const SWATCHES = ['#0e6b87', '#2f8f4e', '#8aa83a', '#e8a33d', '#e8590c', '#c0392b', '#8e44ad', '#5b6fb5', '#8d5a35', '#33474f'];
const pct = (v) => `${Math.round(v * 100)}%`;

// הבחירה הנוכחית בכל קבוצת הגדרות, לתצוגה בכותרת כשהיא מקופלת. נקרא מהפקדים עצמם
function summaryOf(card) {
  const parts = [];
  const text = (t) => { if (t) parts.push(Object.assign(document.createElement('span'), { textContent: t })); };
  const pressed = card.querySelectorAll(':scope button[aria-pressed="true"]');
  if (card.dataset.kind === 'popup') {
    const show = card.querySelector('.so-check input');
    if (!show?.checked) text('כבוי');
    else { text('מוצג'); const all = card.querySelectorAll('.so-fields input'); if (all.length) text(`${[...all].filter((i) => i.checked).length}/${all.length}`); }
    return parts;
  }
  if (card.dataset.kind === 'labels') {
    const sel = card.querySelector('select');
    text(sel?.selectedOptions[0]?.textContent);
    return parts;
  }
  pressed.forEach((b) => {
    if (b.closest('.so-3d') && (b.dataset.v === 'off' || !b.querySelector('img')?.getAttribute('src'))) return;
    const img = b.querySelector('img'), colour = b.style.background;
    if (img) parts.push(img.cloneNode());
    else if (colour) parts.push(Object.assign(document.createElement('i'), { style: `background:${colour}` }));
    else text(b.querySelector('span')?.textContent || b.textContent.trim());
  });
  const custom = card.querySelector(':scope input[type="color"]');
  if (custom && !card.querySelector(':scope .so-sw button[aria-pressed="true"]')) parts.push(Object.assign(document.createElement('i'), { style: `background:${custom.value}` }));
  if (!pressed.length || card.querySelector(':scope > .so-row')) card.querySelectorAll(':scope > .so-row select').forEach((sel) => { if (sel.value !== 'off') text(sel.selectedOptions[0]?.textContent); });
  card.querySelectorAll(':scope > .so-range').forEach((r) => {
    const one = document.createElement('span');
    one.append(Object.assign(document.createElement('span'), { textContent: r.firstElementChild.textContent }), ' ', Object.assign(document.createElement('bdi'), { textContent: r.querySelector('output').textContent }));
    parts.push(one);
  });
  return parts;
}

export function buildOptions(ctx, cfg, root) {
  const key = ctx.layerKey(cfg);
  const get = () => ctx.cache.get(key);
  const opened = new Set(); // אילו קבוצות הגדרות פתוחות, כדי שבנייה מחדש לא תסגור אותן
  const need = () => { const L = get(); if (!L) return null; L.opts = L.opts || {}; return L; };
  const h = (html) => { const d = document.createElement('div'); d.innerHTML = html; return d.firstElementChild; };
  root.innerHTML = '';
  const note = h('<p class="opts-note">הפעילו את השכבה כדי לשנות הגדרות.</p>');
  const box = h('<div class="opts-box"></div>');
  root.append(note, box);
  if (cfg.sourceItemId) root.append(h(`<div><a class="opts-dl" href="data.html#q=${encodeURIComponent(cfg.title)}" target="_blank" rel="noopener">הורדת קובץ המקור (דף ההורדות)</a></div>`)); // תצלום אוויר: קובץ מקור להורדה

  const range = (name, label, min, max, step, value, fmt) => {
    const row = h(`<label class="so-range"><span>${label}</span><input type="range" data-${name} min="${min}" max="${max}" step="${step}" value="${value}"><output></output></label>`);
    const inp = row.querySelector('input'), out = row.querySelector('output');
    out.textContent = fmt(+inp.value);
    inp.addEventListener('input', () => { out.textContent = fmt(+inp.value); });
    return row;
  };
  // שורת כפתורים שרק אחד מהם לחוץ
  const seg = (cls, items, value, onPick) => {
    const wrap = h(`<div class="${cls}"></div>`);
    items.forEach(([v, html]) => {
      const b = h('<button type="button"></button>'); b.innerHTML = html; b.dataset.v = v;
      b.setAttribute('aria-pressed', String(v === value));
      b.addEventListener('click', () => { wrap.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); onPick(v); });
      wrap.append(b);
    });
    return wrap;
  };

  // פס גרירה שקובע אפשרות אחת ומחיל אותה מיד
  const slider = (prop, label, min, max, step, value, fmt, apply) => {
    const row = range(prop, label, min, max, step, value, fmt);
    row.querySelector('input').addEventListener('input', (e) => { need().opts[prop] = +e.target.value; apply(); });
    return row;
  };

  // אפשרויות לשכבת תמונה (WMS / MapServer) ולשכבת אריחים וקטוריים
  const otherOptions = (L, o, card, opacity) => {
    const apply = () => applyOther(ctx, key);
    const remount = async () => { await ctx.remount(key); build(); };
    const reset = () => {
      const b = h('<div class="so-foot"><button type="button"><calcite-icon icon="reset" scale="s" preload></calcite-icon><span>איפוס</span></button></div>');
      b.firstElementChild.addEventListener('click', async () => { const L2 = get(); L2.opts = {}; L2.popup = true; if (L2.legend0) L2.legend = L2.legend0; await remount(); });
      box.append(b);
    };
    if (L.kind === 'raster') {
      const c = card('מראה');
      const signed = (v) => `${v > 0 ? '+' : ''}${Math.round(v * 100)}`;
      c.append(opacity(),
        slider('brightness-max', 'בהירות', 0.3, 1, 0.05, o['brightness-max'] ?? 1, pct, apply),
        slider('contrast', 'ניגודיות', -0.6, 0.6, 0.05, o.contrast ?? 0, signed, apply),
        slider('saturation', 'רוויה', -1, 1, 0.05, o.saturation ?? 0, signed, apply));
      c.append(h('<p class="opts-note">שכבה זו מגיעה מהשרת כתמונה, ולכן אי אפשר לשנות את צבעי הסמלים שבה.</p>'));
      reset();
      return;
    }
    const v = L.vt, g = geomOf(L);
    const colour = card('צבע');
    colour.append(seg('so-seg', [['default', 'מקורי'], ['single', 'צבע אחד']], o.mode === 'single' ? 'single' : 'default', async (m) => {
      const L2 = need();
      if (m === 'default') { delete L2.opts.mode; delete L2.opts.color; if (L2.legend0) L2.legend = L2.legend0; await remount(); return; }
      L2.opts.mode = 'single'; L2.opts.color ||= SWATCHES[0]; apply(); build();
    }));
    if (o.mode === 'single') {
      const inp = h(`<input type="color" title="צבע מותאם" aria-label="צבע מותאם" value="${o.color}">`);
      const sw = seg('so-sw', SWATCHES.map((col) => [col, '']), o.color, (col) => { need().opts.color = col; inp.value = col; apply(); });
      sw.querySelectorAll('button').forEach((b) => { b.style.background = b.dataset.v; b.setAttribute('aria-label', b.dataset.v); });
      inp.addEventListener('input', () => { sw.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', 'false')); need().opts.color = inp.value; apply(); });
      sw.append(inp); colour.append(sw);
    }
    const look = card('מראה');
    if (g === 'point') look.append(slider('size', 'גודל', 0.5, 2.5, 0.1, o.size ?? 1, pct, apply));
    else if (g === 'line') look.append(slider('width', 'עובי', 1, 10, 0.5, o.width ?? 2.5, (x) => `${x} px`, apply));
    else {
      look.append(slider('fillAlpha', 'מילוי', 0, 1, 0.05, o.fillAlpha ?? 0.55, pct, apply));
      if (v.gt) look.append(slider('outlineWidth', 'עובי קו מתאר', 0, 6, 0.5, o.outlineWidth ?? 1, (x) => `${x} px`, apply));
    }
    look.append(opacity());
    const text = card('תוויות ופופאפ');
    const lbl = h(`<label class="so-row"><span>תווית</span><select><option value="">ללא</option>${(L.meta.fields || []).map((f) => `<option value="${f.name}">${f.alias || f.name}</option>`).join('')}</select></label>`);
    lbl.querySelector('select').value = o.labelField || '';
    lbl.querySelector('select').addEventListener('change', (e) => { need().opts.labelField = e.target.value; applyLabels(ctx, key); });
    const pop = h(`<label class="so-check"><input type="checkbox" ${L.popup !== false ? 'checked' : ''}><span>הצג פופאפ בלחיצה</span></label>`);
    pop.querySelector('input').addEventListener('change', (e) => { get().popup = e.target.checked; });
    text.append(lbl, pop);
    reset();
  };

  // --- תוויות: שדה, שדה נוסף, צבע, גודל, הדגשה, מיקום ומאיזה זום ---
  function labelCard(text, o, g, fopts) {
    const set = (prop, v) => { need().opts[prop] = v; applyLabels(ctx, key); };
    const select = (prop, label, options, value = o[prop] || '') => {
      const row = h(`<label class="so-row"><span>${label}</span><select>${options}</select></label>`);
      const sel = row.querySelector('select'); sel.value = value;
      sel.addEventListener('change', () => { set(prop, sel.value); if (prop === 'labelField') more.hidden = !sel.value; });
      return row;
    };
    const check = (prop, label) => {
      const row = h(`<label class="so-check"><input type="checkbox" ${o[prop] ? 'checked' : ''}><span>${label}</span></label>`);
      row.querySelector('input').addEventListener('change', (e) => set(prop, e.target.checked));
      return row;
    };
    const slide = (prop, label, min, max, value, fmt) => {
      const row = range(prop, label, min, max, 1, value, fmt);
      row.querySelector('input').addEventListener('input', (e) => set(prop, +e.target.value));
      return row;
    };
    const more = h('<div class="so-more"></div>'); more.hidden = !o.labelField;
    const color = h(`<label class="so-row"><span>צבע</span><input type="color" value="${o.labelColor || '#14262e'}"></label>`);
    color.querySelector('input').addEventListener('input', (e) => set('labelColor', e.target.value));
    more.append(select('labelField2', 'שורה שנייה', `<option value="">ללא</option>${fopts}`), color,
      slide('labelSize', 'גודל טקסט', 9, 22, o.labelSize || 12, (v) => `${v} px`),
      slide('labelMin', 'מזום', 0, 19, o.labelMin || 0, (v) => (v ? String(v) : '–')));
    if (g === 'point') more.append(select('labelPos', 'מיקום', '<option value="">מתחת</option><option value="above">מעל</option><option value="center">במרכז</option>'));
    more.append(check('labelBold', 'טקסט מודגש'), check('labelAll', 'להציג את כל התוויות, גם כשהן חופפות'));
    text.append(select('labelField', 'שדה', `<option value="">ללא תוויות</option>${fopts}`), more);
  }

  // --- פופאפ: הצגה, שדה כותרת, ואילו שדות ובאיזה סדר ---
  function popupCard(text, L, o, flds) {
    const pop = h(`<label class="so-check"><input type="checkbox" ${L.popup !== false ? 'checked' : ''}><span>הצג פופאפ בלחיצה</span></label>`);
    pop.querySelector('input').addEventListener('change', (e) => { get().popup = e.target.checked; });
    const usable = flds.filter((f) => !isPrivate(f));
    const title = h(`<label class="so-row"><span>כותרת</span><select><option value="">ברירת מחדל</option>${usable.map((f) => `<option value="${f.name}">${f.label}</option>`).join('')}</select></label>`);
    title.querySelector('select').value = o.popupTitle || '';
    title.querySelector('select').addEventListener('change', (e) => { need().opts.popupTitle = e.target.value; });
    // הרשימה: קודם השדות שנבחרו לפי הסדר שלהם, ואחריהם השאר
    const picked = o.popupFields || usable.map((f) => f.name);
    let order = [...picked.filter((n) => usable.some((f) => f.name === n)), ...usable.map((f) => f.name).filter((n) => !picked.includes(n))];
    const on = new Set(picked);
    const list = h('<div class="so-fields"></div>');
    const save = () => { need().opts.popupFields = order.filter((n) => on.has(n)); };
    const draw = () => {
      list.replaceChildren(...order.map((n, i) => {
        const row = h(`<div><label><input type="checkbox" ${on.has(n) ? 'checked' : ''}><span></span></label><button type="button" title="העלאה" aria-label="העלאה" ${i ? '' : 'disabled'}>▲</button><button type="button" title="הורדה למטה" aria-label="הורדה למטה" ${i < order.length - 1 ? '' : 'disabled'}>▼</button></div>`);
        row.querySelector('span').textContent = usable.find((f) => f.name === n).label;
        row.querySelector('input').addEventListener('change', (e) => { on[e.target.checked ? 'add' : 'delete'](n); save(); });
        row.querySelectorAll('button').forEach((b, k) => b.addEventListener('click', () => { const j = i + (k ? 1 : -1); [order[i], order[j]] = [order[j], order[i]]; save(); draw(); }));
        return row;
      }));
    };
    draw();
    const bulk = h('<div class="so-bulk"><button type="button">כל השדות</button><button type="button">ניקוי</button></div>');
    bulk.firstElementChild.addEventListener('click', () => { delete need().opts.popupFields; order = usable.map((f) => f.name); order.forEach((n) => on.add(n)); draw(); });
    bulk.lastElementChild.addEventListener('click', () => { on.clear(); save(); draw(); });
    text.append(pop, title, h('<div class="so-sub">שדות להצגה וסדרם</div>'), bulk, list);
  }

  const build = () => {
    const L = get();
    if (!L) { note.hidden = false; box.hidden = true; return; }
    note.hidden = true; box.hidden = false; box.replaceChildren();
    const o = L.opts || {};
    // כל קבוצת הגדרות מקופלת, ונפתחת בלחיצה על שמה
    const card = (title) => {
      const c = h(`<details class="so" ${opened.has(title) ? 'open' : ''}><summary><b>${title}</b><em class="so-now"></em></summary></details>`);
      if (title === 'פופאפ') c.dataset.kind = 'popup';
      if (title === 'תוויות') c.dataset.kind = 'labels';
      const tell = () => c.querySelector('.so-now').replaceChildren(...summaryOf(c));
      c.addEventListener('toggle', () => { opened[c.open ? 'add' : 'delete'](title); tell(); });
      ['change', 'input', 'click'].forEach((type) => c.addEventListener(type, () => setTimeout(tell)));
      setTimeout(tell); // אחרי שהפקדים נוספו לכרטיס
      box.append(c); return c;
    };
    const opacity = () => {
      const row = range('op', 'אטימות', 0.1, 1, 0.05, o.opacity ?? 1, pct);
      row.querySelector('input').addEventListener('input', (e) => { const L2 = need(); L2.opts.opacity = +e.target.value; applyOpacity(ctx, key); ctx.syncTrees(); });
      return row;
    };
    if (cfg.itemId === 'abbaafda33bc457998158d8bf818107f') {
      card('הסביבה שמחוץ לגבול הפארק').append(seg('so-seg', EDGES, edgeMode(), (v) => { ctx.setEdge(v); build(); }));
    }
    if (L.kind !== 'feature') { otherOptions(L, o, card, opacity); return; }

    const g = geomOf(L), flds = fieldsOf(L, ctx, cfg);
    const fopts = flds.map((f) => `<option value="${f.name}">${f.label}</option>`).join('');
    const apply = () => applyStyle(ctx, key);
    // טעינה מחדש: חזרה לסימבולוגיה המקורית או החלפת אייקון
    const remount = async () => { await ctx.remount(key); build(); };

    // --- צבע ---
    if (cfg.style !== 'contours' && cfg.style !== 'garden' && cfg.style !== 'places') {
      const c = card('צבע');
      const mode = o.mode || 'default';
      c.append(seg('so-seg', [['default', 'מקורי'], ['single', 'צבע אחד'], ['field', 'לפי שדה']], mode, async (v) => {
        const L2 = need(); delete L2.opts.catColors;
        if (v === 'default') { delete L2.opts.mode; delete L2.opts.color; await remount(); return; }
        L2.opts.mode = v;
        if (v === 'field') { L2.opts.field ||= flds[0]?.name; L2.opts.palette ||= Object.keys(PALETTES)[0]; } else L2.opts.color ||= L2.base;
        await apply(); build();
      }));
      if (mode === 'single') {
        const pick = async (col) => { need().opts.color = col; await apply(); };
        const sw = seg('so-sw', SWATCHES.map((col) => [col, '']), o.color, pick);
        sw.querySelectorAll('button').forEach((b) => { b.style.background = b.dataset.v; b.setAttribute('aria-label', b.dataset.v); });
        const inp = h(`<input type="color" title="צבע מותאם" aria-label="צבע מותאם" value="${o.color || L.base}">`);
        inp.addEventListener('input', () => { sw.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', 'false')); pick(inp.value); });
        sw.append(inp);
        c.append(sw);
      }
      if (mode === 'field' && flds.length) {
        const fieldRow = h(`<label class="so-row"><span>שדה</span><select>${fopts}</select></label>`);
        const sel = fieldRow.querySelector('select'); sel.value = o.field || flds[0].name;
        sel.addEventListener('change', async () => { const L2 = need(); L2.opts.field = sel.value; delete L2.opts.catColors; await apply(); build(); });
        c.append(fieldRow);
        const fld = flds.find((x) => x.name === sel.value);
        const numeric = !!(o.numeric && fld && isNum(fld));
        if (fld && isNum(fld)) c.append(seg('so-seg', [['', 'קטגוריות'], ['1', 'טווחים']], numeric ? '1' : '', async (v) => { const L2 = need(); L2.opts.numeric = !!v; delete L2.opts.catColors; await apply(); build(); }));
        if (!numeric) {
          c.append(seg('so-pals', Object.entries(PALETTES).map(([n, cols]) => [n, `<i>${cols.slice(0, 7).map((x) => `<s style="background:${x}"></s>`).join('')}</i><span>${n}</span>`]), o.palette || Object.keys(PALETTES)[0], async (v) => { const L2 = need(); L2.opts.palette = v; delete L2.opts.catColors; await apply(); build(); }));
        }
        // שורה לכל קטגוריה (או טווח): לחיצה על הריבוע משנה את הצבע שלה בלבד
        const plan = colorPlan(L, o);
        const cats = h('<div class="so-cats"></div>');
        (plan.keys || []).forEach((k, i) => {
          const row = h('<label><input type="color"><span></span></label>');
          const inp = row.querySelector('input'); inp.value = plan.legend[i].color;
          inp.addEventListener('change', async () => { const L2 = need(); L2.opts.catColors = { ...L2.opts.catColors, [k]: inp.value }; await apply(); });
          row.querySelector('span').textContent = plan.legend[i].label;
          cats.append(row);
        });
        c.append(cats);
      }
    }

    // --- סמל (נקודות) ---
    if (g === 'point' && cfg.style !== 'places') {
      const c = card('סמל');
      const colour = o.color || cfg.color || L.base;
      // צורת הרקע של הסמל
      const shapes = seg('so-icons so-markers', Object.entries(MARKERS).map(([v, m]) => [v === 'circle' ? '' : v, `<img alt="" src="${pinSymbol(colour, o.icon || cfg.icon || 'dot', 30, v).url}">`]), o.marker || '', async (v) => {
        const L2 = need();
        if (v) L2.opts.marker = v; else delete L2.opts.marker;
        await remount();
      });
      shapes.querySelectorAll('button').forEach((b) => { b.title = b.ariaLabel = MARKERS[b.dataset.v || 'circle'].he; });
      const icons = seg('so-icons', [['', 'ברירת מחדל']].concat(GLYPH_NAMES.map((n) => [n, `<img alt="" loading="lazy" src="${pinSymbol(colour, n, 30).url}">`])), o.icon || '', async (v) => {
        const L2 = need();
        if (v) { L2.opts.icon = v; if (ctx.getMode() === '3d' && symbolOf(cfg, L2) !== 'off') L2.opts.symbol3d = 'icon'; } else delete L2.opts.icon;
        await remount();
      });
      icons.querySelectorAll('button').forEach((b) => {
        const n = b.dataset.v;
        if (!n) { b.className = 'so-def'; return; }
        const words = glyphWords(n); // "מילים בעברית  english"
        b.title = b.ariaLabel = GLYPH_HE[n] || words.replace(/[a-z].*$/i, '').trim() || n;
        b.dataset.k = `${GLYPH_HE[n] || ''} ${words} ${n}`.toLowerCase();
      });
      // חיפוש בעברית או באנגלית, גם בהקלדה בפריסת מקלדת לא נכונה וגם ברבים ("ציפורים")
      const search = h('<input type="search" class="so-search" placeholder="חיפוש סמל: עץ, ציפור..." aria-label="חיפוש סמל">');
      const none = h('<p class="opts-note" hidden>לא נמצא סמל מתאים.</p>');
      search.addEventListener('input', () => {
        const q = search.value.trim().toLowerCase();
        const stem = q.replace(/(ים|ות)$/, '');
        const tries = [q, stem.length >= 3 ? stem : '', altQuery(q)].filter(Boolean);
        const buttons = [...icons.querySelectorAll('button')];
        // התאמה לתחילת מילה; רק אם אין, התאמה בכל מקום
        let hit = (b) => !q || tries.some((t) => ` ${b.dataset.k || ''}`.includes(` ${t}`));
        if (!buttons.some((b) => b.dataset.v && hit(b))) hit = (b) => tries.some((t) => (b.dataset.k || '').includes(t));
        let found = 0;
        buttons.forEach((b) => { b.hidden = b.dataset.v ? !hit(b) : !!q; if (!b.hidden) found++; });
        none.hidden = found > 0;
      });
      c.append(h('<div class="so-sub">צורה</div>'), shapes, h('<div class="so-sub">אייקון</div>'), search, icons, none);
      // דגמי התלת-ממד: בוחרים מתוך תמונות, כמו הסמלים הדו-ממדיים
      const marks = Object.keys(SHAPES_HE).filter((k) => !['off', 'auto', 'icon', ...PLANT_SHAPES].includes(k));
      const groups = [['off', 'auto', 'icon'], PLANT_SHAPES, marks];
      const now3 = symbolOf(cfg, L), flat = pinSymbol(colour, o.icon || cfg.icon || 'dot', 30, o.marker || '').url;
      const all = seg('so-icons so-3d', groups.flat().map((v) => [v, v === 'off' ? `<img alt="" src="${flat}">` : v === 'auto' ? '<span>לפי מין</span>' : '<img alt="">']), now3, (v) => {
        need().opts.symbol3d = v; ctx.syncTrees();
        if (v !== 'off' && ctx.getMode() !== '3d') document.querySelector('#mode-3d').click();
      });
      all.querySelectorAll('button').forEach((b) => { b.title = b.ariaLabel = SHAPES_HE[b.dataset.v]; if (b.dataset.v === 'auto') b.className = 'so-def'; });
      const find3 = h('<input type="search" class="so-search" placeholder="חיפוש דגם: עץ, צבי..." aria-label="חיפוש דגם">');
      find3.addEventListener('input', () => { const q = find3.value.trim(); all.querySelectorAll('button').forEach((b) => { b.hidden = !!q && !b.title.includes(q); }); });
      c.append(h('<div class="so-sub">דגם בתלת-ממד</div>'), find3, all);
      // מציירים את התמונות רק כשהקבוצה נפתחת
      let drawn = false;
      const fill = async () => {
        if (drawn || !c.open) return;
        drawn = true;
        const pics = await shapeThumbs(groups.flat().filter((v) => v !== 'off' && v !== 'auto'), colour, o.icon || cfg.icon || 'dot');
        all.querySelectorAll('button').forEach((b) => { const url = pics.get(b.dataset.v); if (url) b.querySelector('img').src = url; });
        if (need().opts.symbol3d || now3 !== 'off') ctx.syncTrees();
      };
      c.addEventListener('toggle', () => fill().catch((e) => console.warn('thumbs', e)));
      fill().catch((e) => console.warn('thumbs', e));
      if (ctx.getMode() === '3d' && symbolOf(cfg, L) !== 'off') c.append(h('<p class="opts-note">בחירת אייקון מציגה אותו על עמוד בתלת-ממד.</p>'));
    }

    // --- גודל, עובי ושקיפות ---
    const look = card('מראה');
    const size = g === 'point' ? range('size', 'גודל', 0.5, 2.5, 0.1, o.size ?? 1, pct)
      : g === 'line' ? range('size', 'עובי', 1, 10, 0.5, o.width ?? cfg.lineWidth ?? 2.5, (v) => `${v} px`)
        : range('size', 'מילוי', 0, 1, 0.05, o.fillAlpha ?? cfg.fillAlpha ?? 0.4, pct);
    size.querySelector('input').addEventListener('input', (e) => { need().opts[g === 'point' ? 'size' : g === 'line' ? 'width' : 'fillAlpha'] = +e.target.value; apply(); });
    if (cfg.style !== 'contours' && cfg.style !== 'places') look.append(size);
    if (g === 'polygon') look.append(slider('outlineWidth', 'עובי קו מתאר', 0, 6, 0.5, o.outlineWidth ?? cfg.outlineWidth ?? 1.2, (v) => `${v} px`, apply));
    if (g === 'line') {
      const dash = h(`<label class="so-check"><input type="checkbox" ${(o.dash ?? cfg.lineStyle === 'dash') ? 'checked' : ''}><span>קו מקווקו</span></label>`);
      dash.querySelector('input').addEventListener('change', (e) => { need().opts.dash = e.target.checked; apply(); });
      look.append(dash);
    }
    look.append(opacity());

    // --- תוויות ופופאפ ---
    labelCard(card('תוויות'), o, g, fopts);
    popupCard(card('פופאפ'), L, o, flds);

    // --- פעולות ---
    const foot = h('<div class="so-foot"></div>');
    const action = (icon, label, fn) => { const b = h(`<button type="button"><calcite-icon icon="${icon}" scale="s" preload></calcite-icon><span>${label}</span></button>`); foot.append(b); b.addEventListener('click', fn); };
    action('reset', 'איפוס', async () => { const L2 = get(); L2.opts = {}; L2.popup = true; await remount(); applyLabels(ctx, key); });
    box.append(foot);
  };
  // התפריט נבנה כשהשכבה נטענה; אם עוד לא, מנסים שוב בכל פתיחה/שינוי מתג
  build();
  const li = root.closest('li');
  li?.querySelector('input[type=checkbox]')?.addEventListener('change', () => setTimeout(build, 1500));
  li?.querySelector('.opts-btn')?.addEventListener('click', () => setTimeout(build, 50));
}
