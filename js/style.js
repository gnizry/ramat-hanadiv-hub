import { pinSymbol } from './icons.js';

// סימבולוגיה ברירת מחדל נעימה לשכבות. נקבעת לפי צבע הקטגוריה בקובץ ההגדרות.
// שכבה עם כמה סמלים (renderer שאינו simple) נשארת כמו שהיא, וגם שכבה עם style: "keep".

function hexToRgb(hex) {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function applyDefaultStyle(layer, cfg, category) {
  applyPopup(layer, cfg, category);
  if (cfg.style === 'contours') return applyContours(layer, cfg);
  if (layer.type !== 'feature' || cfg.style === 'keep') return;
  const opts = { width: cfg.lineWidth, casing: cfg.casing, fillAlpha: cfg.fillAlpha, lineStyle: cfg.lineStyle };
  const baseColor = cfg.color || category.color || '#0e6b87';
  // נקודות: סמל "סיכה" עגול עם אייקון. אייקון לפי ערך (icons) או אחד לכל השכבה (icon).
  if (layer.geometryType === 'point' && (cfg.icon || cfg.icons)) {
    if (layer.renderer?.type === 'unique-value') {
      const r = layer.renderer.clone();
      r.uniqueValueInfos.forEach((u) => {
        const glyph = cfg.icons?.[u.value] || cfg.icon || 'dot';
        u.symbol = pinSymbol(cfg.colors?.[u.value] || baseColor, glyph);
      });
      r.defaultSymbol = pinSymbol(baseColor, cfg.icon || 'dot');
      layer.renderer = r;
    } else {
      layer.renderer = { type: 'simple', symbol: pinSymbol(baseColor, cfg.icon || 'dot') };
    }
    return;
  }
  // סימבולוגיה לפי ערך (למשל צבע שביל): colors ב-config מחליף כל ערך בצבע נקי, בלי קו מקווקו
  if (cfg.colors && layer.renderer?.type === 'unique-value' && layer.geometryType === 'polyline') {
    const base = layer.renderer.clone();
    layer.__build = (flat) => {
      const r = base.clone();
      r.uniqueValueInfos.forEach((u) => {
        const hex = cfg.colors[u.value];
        if (hex) u.symbol = makeSymbol('polyline', hex, { ...opts, flat });
      });
      return r;
    };
    layer.renderer = layer.__build(false);
    return;
  }
  if (layer.renderer && layer.renderer.type !== 'simple') return;
  const color = cfg.color || category.color || '#2a8a4a';
  if (layer.geometryType === 'polyline') {
    layer.__build = (flat) => ({ type: 'simple', symbol: makeSymbol('polyline', color, { ...opts, flat }) });
    layer.renderer = layer.__build(false);
    return;
  }
  const sym = makeSymbol(layer.geometryType, color, opts);
  if (sym) layer.renderer = { type: 'simple', symbol: sym };
}

// סמל ברירת מחדל לפי סוג גאומטריה וצבע (משמש גם את תפריט השכבה כשמשנים צבע)
export function makeSymbol(geometryType, hex, { width, casing, flat, fillAlpha, lineStyle } = {}) {
  const [r, g, b] = hexToRgb(hex);
  let symbol;
  switch (geometryType) {
    case 'point':
    case 'multipoint':
      // עיגול עם טבעת לבנה רחבה, קריא גם על צילום אוויר וגם על רקע אפור
      symbol = { type: 'simple-marker', style: 'circle', size: 10, color: [r, g, b, 1], outline: { color: [255, 255, 255, 1], width: 2 } };
      break;
    case 'polyline':
      // קו עם מסגרת לבנה (casing) כדי שיבלוט מעל האורתופוטו. casing:false = קו דק פשוט (קווי גובה)
      // בתלת-ממד אין תמיכה בסמל CIM של קו, לכן שם (flat) משתמשים בקו פשוט
      // בתלת-ממד (flat) אפשר קו עם מסגרת לבנה דרך line-3d: השכבה הראשונה למטה
      if (flat && casing !== false) {
        const w = width || 3.5;
        symbol = { type: 'line-3d', symbolLayers: [
          { type: 'line', size: w + 2.4, material: { color: [255, 255, 255, 0.9] }, cap: 'round', join: 'round' },
          { type: 'line', size: w, material: { color: [r, g, b, 1] }, cap: 'round', join: 'round' },
        ] };
        break;
      }
      if (casing === false || flat) {
        symbol = { type: 'simple-line', color: [r, g, b, 0.85], width: width || (flat ? 3 : 0.8), cap: 'round', join: 'round' };
        break;
      }
      symbol = {
        type: 'cim',
        data: { type: 'CIMSymbolReference', symbol: { type: 'CIMLineSymbol', symbolLayers: [
          // ב-CIM השכבה הראשונה ברשימה מצוירת למעלה: הצבע ראשון, המסגרת הלבנה מתחתיו
          { type: 'CIMSolidStroke', enable: true, width: width || 3, color: [r, g, b, 255], capStyle: 'Round', joinStyle: 'Round' },
          { type: 'CIMSolidStroke', enable: true, width: (width || 3) + 2.6, color: [255, 255, 255, 215], capStyle: 'Round', joinStyle: 'Round' },
        ] } },
      };
      break;
    case 'polygon':
      symbol = { type: 'simple-fill', color: [r, g, b, fillAlpha ?? 0.22], outline: { color: [r, g, b, 1], width: width || 1.8, style: lineStyle || 'solid' } };
      break;
    default:
      return null;
  }
  return symbol;
}

// חלונית מידע (popup) אחידה ונקייה: כותרת לפי שדה השם, ורק שדות שימושיים.
// שכבה שכבר יש לה popup מוגדר בפריט (או במפת הרשת) נשארת כמו שהיא.
const HIDDEN = /^(objectid|fid|globalid|shape|shape__|created_|last_edited|creationdate|editdate|creator|editor|x|y)/i;
export function nameFieldOf(layer) {
  const fields = layer.fields || [];
  return (layer.displayField && fields.find((f) => f.name === layer.displayField))
    || fields.find((f) => f.type === 'string' && /name|title|label|שם|heb/i.test(f.name + f.alias))
    || fields.find((f) => f.type === 'string');
}

// כותרות שדות לפי שפת המפה (config/fields.json). שדה בלי כותרת בשפה הנבחרת מוסתר.
const FIELDS = await fetch('config/fields.json').then((r) => r.json()).catch(() => ({ language: 'he', labels: {} }));
const HEB = /[\u0590-\u05ff]/;
const OTHER_LANG = /(_eng|^eng|_arb|_en$)/i; // שדות תרגום באנגלית/ערבית מוסתרים במפה בעברית
function fieldLabel(f, cfg) {
  const lang = FIELDS.language || 'he';
  const key = f.name.toLowerCase();
  const own = cfg?.fieldLabels?.[f.name] ?? FIELDS.labels?.[lang]?.[key];
  if (own) return own;
  const alias = (f.alias || '').trim();
  if (lang === 'he') return !OTHER_LANG.test(f.name) && HEB.test(alias) ? alias : null;
  return !/_heb$/i.test(f.name) && alias && !HEB.test(alias) ? alias : null;
}

// חלונית מידע מעוצבת (HTML משלנו במקום רשימת השדות של Esri): תג קטגוריה צבעוני, שורות שם/ערך,
// שדות ריקים מוסתרים, תאריכים ומספרים בעברית, קישורים לחיצים ותמונות מצורפות.
// popup:"keep" ב-config משאיר את החלונית המקורית של הפריט.
const POPUP_CSS = `
.rh-pop{font-family:"Heebo","Segoe UI",sans-serif;direction:rtl;text-align:right;color:#14262e;line-height:1.45}
.rh-chip{display:inline-block;color:#fff;font-size:.74rem;font-weight:700;padding:2px 10px;border-radius:999px;margin:0 0 8px}
.rh-rows{display:grid;grid-template-columns:auto 1fr;gap:6px 14px;margin:0}
.rh-rows dt{color:#5b6b73;font-size:.82rem;font-weight:600;white-space:nowrap}
.rh-rows dd{margin:0;font-size:.92rem;word-break:break-word}
.rh-rows a{color:#0e6b87;font-weight:600}
.rh-empty{color:#5b6b73;font-size:.9rem;margin:0}`;

function fmtValue(field, value, layer, feature) {
  if (value == null || value === '') return null;
  // ערך מתוך רשימת ערכים מוגדרת (coded value domain) מוצג בשמו
  const dom = field.domain?.type === 'coded-value' ? field.domain : layer.getFieldDomain?.(field.name, { feature });
  if (dom?.type === 'coded-value') {
    const hit = dom.codedValues?.find((c) => c.code === value);
    if (hit) return hit.name;
  }
  if (field.type === 'date') return new Date(value).toLocaleDateString('he-IL');
  if (typeof value === 'number') return Number.isInteger(value) ? String(value) : value.toLocaleString('he-IL', { maximumFractionDigits: 2 });
  return String(value);
}

function popupContent(layer, fields, category, cfg) {
  return (event) => {
    const attrs = event.graphic.attributes || {};
    const root = document.createElement('div');
    root.className = 'rh-pop';
    const style = document.createElement('style');
    style.textContent = POPUP_CSS;
    root.appendChild(style);
    if (category?.title) {
      const chip = document.createElement('span');
      chip.className = 'rh-chip';
      chip.style.background = category.color || '#0e6b87';
      chip.textContent = category.title;
      root.appendChild(chip);
    }
    const dl = document.createElement('dl');
    dl.className = 'rh-rows';
    let n = 0;
    fields.forEach((f) => {
      const label = fieldLabel(f, cfg);
      if (!label) return;
      const text = fmtValue(f, attrs[f.name], layer, event.graphic);
      if (text == null) return;
      const dt = document.createElement('dt');
      dt.textContent = label;
      const dd = document.createElement('dd');
      if (/^https?:\/\/\S+$/.test(text)) {
        const a = document.createElement('a');
        a.href = text; a.target = '_blank'; a.rel = 'noopener'; a.textContent = 'פתיחת הקישור ↗';
        dd.appendChild(a);
      } else {
        dd.textContent = text;
      }
      dl.append(dt, dd);
      n++;
    });
    if (n) root.appendChild(dl);
    else {
      const p = document.createElement('p');
      p.className = 'rh-empty';
      p.textContent = 'אין מידע נוסף על האלמנט הזה.';
      root.appendChild(p);
    }
    return root;
  };
}

function applyPopup(layer, cfg, category) {
  if (layer.type !== 'feature' || cfg.popup === 'keep') return;
  const fields = (layer.fields || []).filter((f) => !HIDDEN.test(f.name) && f.type !== 'geometry' && f.type !== 'blob' && f.type !== 'raster');
  if (!fields.length) { layer.popupEnabled = false; return; }
  const nameField = nameFieldOf(layer);
  const content = [{ type: 'custom', creator: popupContent(layer, fields.filter((f) => f !== nameField), category, cfg) }];
  if (layer.capabilities?.data?.supportsAttachment) content.push({ type: 'attachments' });
  layer.popupTemplate = {
    // כותרת: ערך שדה השם, ואם ריק אז שם השכבה
    title: (event) => (nameField && event.graphic.attributes?.[nameField.name]) || cfg.title,
    outFields: ['*'],
    lastEditInfoEnabled: false,
    content,
    overwriteActions: false,
  };
}

// קווי גובה: שלוש רמות (כל 0.5 מ', כל מטר, כל 5 מטר), חום חם עם הילה בהירה כדי שייראו גם על רקע
// אפור בהיר וגם על צילום אוויר. תוויות גובה רק בקווים של כל 5 מטר.
function contourSymbol(hex, width, alpha, flat) {
  const [r, g, b] = hexToRgb(hex);
  if (flat) return { type: 'simple-line', color: [r, g, b, alpha], width: width + 0.3 };
  return { type: 'cim', data: { type: 'CIMSymbolReference', symbol: { type: 'CIMLineSymbol', symbolLayers: [
    { type: 'CIMSolidStroke', enable: true, width, color: [r, g, b, Math.round(alpha * 255)] },
    { type: 'CIMSolidStroke', enable: true, width: width + 1.6, color: [255, 255, 255, 80] },
  ] } } };
}
function applyContours(layer, cfg) {
  const hex = cfg.color || '#8d5a35';
  layer.__build = (flat) => ({
    type: 'unique-value',
    // רמת הפירוט לפי הזום: מרחוק רק קווי 5 מ', מקרוב גם מטר, ומקרוב מאוד גם חצי מטר ("hide" = לא מצויר)
    valueExpression: 'var e = $feature.Elevation; var s = $view.scale; if (e % 5 == 0) { return "major"; } if (e % 1 == 0 && s < 6000) { return "mid"; } if (s < 2500) { return "minor"; } return "hide";',
    uniqueValueInfos: [
      { value: 'major', symbol: contourSymbol(hex, 1, 0.8, flat) },
      { value: 'mid', symbol: contourSymbol(hex, 0.8, 0.8, flat) },
      { value: 'minor', symbol: contourSymbol(hex, 0.5, 0.6, flat) },
    ],
  });
  layer.renderer = layer.__build(false);
  layer.labelsVisible = true;
  layer.labelingInfo = [{
    labelExpressionInfo: { expression: 'IIf($feature.Elevation % 5 == 0 && $view.scale < 7000, Text($feature.Elevation, "#,###.#"), "")' },
    labelPlacement: 'above-along',
    symbol: { type: 'text', color: hex, haloColor: [255, 255, 255, 0.9], haloSize: 1.5, font: { family: 'Noto Sans', size: 9, weight: 'bold' } },
  }];
  layer.popupEnabled = false;
}
