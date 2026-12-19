// תפריט אפשרויות לשכבה: שקיפות, צבע, תוויות, פופאפ, זום לשכבה והצגה כטבלה.
// נבנה בפעם הראשונה שפותחים את התפריט של שכבה דולקת.
import { symbolFor, nameFieldOf, fieldLabel, PALETTES } from './style.js';

function row(label, control) {
  const r = document.createElement('div');
  r.className = 'opt-row';
  const l = document.createElement('label');
  l.textContent = label;
  r.append(l, control);
  return r;
}

export function buildLayerOptions(box, layer, cfg0, category, { showTable, zoomTo }) {
  const cfg = layer.__cfg || cfg0;
  const isFeature = layer.type === 'feature';

  // שקיפות (0 = שקוף לגמרי, 100 = אטום)
  const op = document.createElement('input');
  op.type = 'range'; op.min = 0; op.max = 100; op.value = Math.round((layer.opacity ?? 1) * 100);
  op.addEventListener('input', () => { layer.opacity = op.value / 100; });
  box.appendChild(row('שקיפות', op));

  if (isFeature) {
    if (cfg.style !== 'keep' && layer.geometryType) box.appendChild(symbologyEditor(layer, cfg, category));

    // תוויות: אם אין לשכבה הגדרת תוויות, מציגים את שדה השם
    const lab = document.createElement('input');
    lab.type = 'checkbox';
    lab.checked = !!layer.labelsVisible && !!layer.labelingInfo?.length;
    lab.addEventListener('change', () => {
      if (lab.checked && !layer.labelingInfo?.length) {
        const f = nameFieldOf(layer);
        if (f) layer.labelingInfo = [{
          labelExpressionInfo: { expression: `$feature["${f.name}"]` },
          symbol: { type: 'text', color: '#14262e', haloColor: [255, 255, 255, 0.95], haloSize: 1.6, font: { family: 'Noto Sans', size: 11, weight: 'bold' } },
        }];
      }
      layer.labelsVisible = lab.checked;
    });
    box.appendChild(row('תוויות', lab));

    const pop = document.createElement('input');
    pop.type = 'checkbox';
    pop.checked = layer.popupEnabled !== false;
    pop.addEventListener('change', () => { layer.popupEnabled = pop.checked; });
    box.appendChild(row('חלונית מידע', pop));
  }

  const btns = document.createElement('div');
  btns.className = 'opt-btns';
  const mk = (text, fn) => {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = text;
    b.addEventListener('click', fn);
    return b;
  };
  btns.appendChild(mk('התמקד בשכבה', () => zoomTo(layer)));
  if (isFeature) btns.appendChild(mk('הצג כטבלה', () => showTable(layer)));
  box.appendChild(btns);
  if (cfg0.download !== false) {
    const dl = document.createElement('a');
    dl.className = 'opts-dl'; dl.target = '_blank'; dl.rel = 'noopener';
    dl.href = `data.html#q=${encodeURIComponent(cfg0.title)}`;
    dl.textContent = 'הורדת הנתונים (דף ההורדות)';
    box.appendChild(dl);
  }
}

// --- עורך סימבולוגיה ------------------------------------------------------------
// שלושה מצבים: סמל אחד (צבע וגודל), לפי שדה (צבע לכל ערך, אפשר לשנות כל צבע), לפי שדה מספרי (סולם צבעים).
// "איפוס" מחזיר את ברירת המחדל של האתר.
const NUM_TYPES = ['integer', 'small-integer', 'double', 'single'];
const CAT_TYPES = ['string', 'integer', 'small-integer'];
const SKIP = /^(objectid|globalid|shape|fid)/i;
const hexMix = (a, b, t) => {
  const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [x, y] = [p(a), p(b)];
  return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('');
};

function symbologyEditor(layer, cfg, category) {
  const geom = layer.geometryType;
  const isPoint = geom === 'point' || geom === 'multipoint';
  const isLine = geom === 'polyline';
  const isPoly = geom === 'polygon';
  const flatNow = () => document.body.dataset.mode === '3d';
  if (!layer.__defaultRenderer) layer.__defaultRenderer = { r: layer.renderer?.clone?.() ?? layer.renderer, build: layer.__build };
  const st = layer.__sym || (layer.__sym = {
    mode: 'single', color: cfg.color || category?.color || '#0e6b87', size: isPoint ? (cfg.dense ? 5 : 26) : isLine ? (cfg.lineWidth || 3) : 1.2,
    fillAlpha: cfg.fillAlpha ?? 0.4, field: null, palette: 'הרמוני', colors: {}, classes: 5, base: cfg.color || category?.color || '#0e6b87',
  });

  const wrap = document.createElement('div');
  wrap.className = 'sym';
  const head = document.createElement('div');
  head.className = 'sym__head';
  head.textContent = 'סימבולוגיה';
  wrap.appendChild(head);

  const mkRow = (label, ctl) => { const r = document.createElement('div'); r.className = 'opt-row'; const l = document.createElement('label'); l.textContent = label; r.append(l, ctl); return r; };
  const sel = (options, value, onChange) => {
    const e = document.createElement('select');
    options.forEach(([v, t]) => { const o = document.createElement('option'); o.value = v; o.textContent = t; e.appendChild(o); });
    e.value = value ?? '';
    e.addEventListener('change', () => onChange(e.value));
    return e;
  };
  const range = (min, max, step, value, onInput) => {
    const e = document.createElement('input');
    e.type = 'range'; e.min = min; e.max = max; e.step = step; e.value = value;
    e.addEventListener('input', () => onInput(parseFloat(e.value)));
    return e;
  };
  const colorIn = (value, onInput) => { const e = document.createElement('input'); e.type = 'color'; e.value = value; e.addEventListener('input', () => onInput(e.value)); return e; };

  const body = document.createElement('div');
  body.className = 'sym__body';

  const fields = (layer.fields || []).filter((f) => !SKIP.test(f.name) && f.type !== 'geometry');
  const fname = (f) => fieldLabel(f, cfg) || f.alias || f.name;
  const setRenderer = (make) => {
    layer.__build = isLine ? make : null;
    layer.renderer = make(flatNow());
  };
  const sizeOpt = (flat) => (isPoint ? { size: st.size } : isLine ? { width: st.size, flat } : { fillAlpha: st.fillAlpha, flat });
  const symOf = (hex, flat) => symbolFor(layer, cfg, hex, sizeOpt(flat));

  async function applyCategories() {
    const f = fields.find((x) => x.name === st.field);
    if (!f) return;
    const res = await layer.queryFeatures({ where: '1=1', outFields: [f.name], returnDistinctValues: true, returnGeometry: false });
    const coded = f.domain?.codedValues || [];
    let vals = res.features.map((g) => g.attributes[f.name]).filter((v) => v != null && v !== '');
    vals = [...new Set(vals)].sort((a, b) => (typeof a === 'number' ? a - b : String(a).localeCompare(String(b), 'he')));
    const total = vals.length;
    vals = vals.slice(0, 24);
    const pal = PALETTES[st.palette] || PALETTES['הרמוני'];
    vals.forEach((v, i) => { if (!st.colors[v]) st.colors[v] = pal[i % pal.length]; });
    const label = (v) => coded.find((c) => c.code === v)?.name ?? String(v);
    setRenderer((flat) => ({
      type: 'unique-value', field: f.name,
      defaultSymbol: symOf('#9aa7ab', flat),
      uniqueValueInfos: vals.map((v) => ({ value: v, label: label(v), symbol: symOf(st.colors[v], flat) })),
    }));
    legend.replaceChildren();
    if (total > vals.length) { const n = document.createElement('p'); n.className = 'sym__note'; n.textContent = `יש ${total} ערכים שונים. מוצגים ${vals.length} הראשונים והשאר באפור.`; legend.appendChild(n); }
    vals.forEach((v) => {
      const r = document.createElement('div');
      r.className = 'sym__legend-row';
      const c = colorIn(st.colors[v], (hex) => { st.colors[v] = hex; applyCategories(); });
      const t = document.createElement('span'); t.textContent = label(v);
      r.append(c, t);
      legend.appendChild(r);
    });
  }

  async function applyNumeric() {
    const f = fields.find((x) => x.name === st.field);
    if (!f) return;
    const q = await layer.queryFeatures({ where: '1=1', outStatistics: [
      { statisticType: 'min', onStatisticField: f.name, outStatisticFieldName: 'mn' },
      { statisticType: 'max', onStatisticField: f.name, outStatisticFieldName: 'mx' }], returnGeometry: false });
    const { mn, mx } = q.features[0]?.attributes || {};
    legend.replaceChildren();
    if (mn == null || mx == null || mn === mx) { const n = document.createElement('p'); n.className = 'sym__note'; n.textContent = 'אין טווח ערכים בשדה הזה.'; legend.appendChild(n); return; }
    const n = st.classes, step = (mx - mn) / n;
    const fmt = (v) => (Math.abs(v) >= 100 ? Math.round(v) : Math.round(v * 100) / 100).toLocaleString('he-IL');
    const infos = Array.from({ length: n }, (_, i) => {
      const lo = mn + step * i, hi = i === n - 1 ? mx : mn + step * (i + 1);
      return { lo, hi, hex: hexMix(hexMix(st.base, '#ffffff', 0.72), hexMix(st.base, '#000000', 0.3), n < 2 ? 1 : i / (n - 1)) };
    });
    setRenderer((flat) => ({
      type: 'class-breaks', field: f.name, defaultSymbol: symOf('#9aa7ab', flat),
      classBreakInfos: infos.map((c) => ({ minValue: c.lo, maxValue: c.hi, label: `${fmt(c.lo)} – ${fmt(c.hi)}`, symbol: symOf(c.hex, flat) })),
    }));
    infos.forEach((c) => {
      const r = document.createElement('div');
      r.className = 'sym__legend-row';
      const sw = document.createElement('i'); sw.className = 'sym__swatch'; sw.style.background = c.hex;
      const t = document.createElement('span'); t.textContent = `${fmt(c.lo)} – ${fmt(c.hi)}`;
      r.append(sw, t);
      legend.appendChild(r);
    });
  }

  const legend = document.createElement('div');
  legend.className = 'sym__legend';

  function applySingle() {
    legend.replaceChildren();
    setRenderer((flat) => ({ type: 'simple', symbol: symOf(st.color, flat) }));
  }
  const refresh = () => (st.mode === 'single' ? applySingle() : st.mode === 'cat' ? applyCategories() : applyNumeric());

  function draw() {
    body.replaceChildren();
    body.appendChild(mkRow('סוג', sel([['single', 'סמל אחד'], ['cat', 'לפי שדה (קטגוריות)'], ['num', 'לפי שדה מספרי (סולם)']], st.mode, (v) => {
      st.mode = v;
      if (v !== 'single') {
        const list = fields.filter((f) => (v === 'cat' ? CAT_TYPES : NUM_TYPES).includes(f.type));
        if (!list.some((f) => f.name === st.field)) st.field = list[0]?.name ?? null;
      }
      draw(); refresh();
    })));
    if (st.mode === 'single') {
      body.appendChild(mkRow('צבע', colorIn(st.color, (hex) => { st.color = hex; applySingle(); })));
    } else {
      const list = fields.filter((f) => (st.mode === 'cat' ? CAT_TYPES : NUM_TYPES).includes(f.type));
      if (!list.length) { const n = document.createElement('p'); n.className = 'sym__note'; n.textContent = 'אין בשכבה שדות מתאימים.'; body.appendChild(n); }
      else {
        body.appendChild(mkRow('שדה', sel(list.map((f) => [f.name, fname(f)]), st.field, (v) => { st.field = v; refresh(); })));
        if (st.mode === 'cat') body.appendChild(mkRow('פלטה', sel(Object.keys(PALETTES).map((k) => [k, k]), st.palette, (v) => { st.palette = v; st.colors = {}; refresh(); })));
        else {
          body.appendChild(mkRow('צבע בסיס', colorIn(st.base, (hex) => { st.base = hex; applyNumeric(); })));
          body.appendChild(mkRow('מספר מחלקות', range(3, 8, 1, st.classes, (v) => { st.classes = v; applyNumeric(); })));
        }
      }
    }
    if (isPoint) body.appendChild(mkRow('גודל', range(cfg.dense ? 3 : 16, cfg.dense ? 16 : 44, 1, st.size, (v) => { st.size = v; refresh(); })));
    if (isLine) body.appendChild(mkRow('עובי', range(1, 9, 0.5, st.size, (v) => { st.size = v; refresh(); })));
    if (isPoly) body.appendChild(mkRow('שקיפות מילוי', range(0, 1, 0.05, st.fillAlpha, (v) => { st.fillAlpha = v; refresh(); })));
    body.appendChild(legend);
    const reset = document.createElement('button');
    reset.type = 'button'; reset.className = 'sym__reset'; reset.textContent = 'איפוס לברירת המחדל';
    reset.addEventListener('click', () => {
      layer.renderer = layer.__defaultRenderer.r;
      layer.__build = layer.__defaultRenderer.build;
      if (layer.__build) layer.renderer = layer.__build(flatNow());
      layer.__sym = null; Object.assign(st, { mode: 'single', field: null, colors: {} });
      legend.replaceChildren();
      draw();
    });
    body.appendChild(reset);
  }
  draw();
  wrap.appendChild(body);
  return wrap;
}
