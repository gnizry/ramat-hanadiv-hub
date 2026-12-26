import { pinSymbol } from './icons.js';

// סימבולוגיה ברירת מחדל נעימה לשכבות. נקבעת לפי צבע הקטגוריה בקובץ ההגדרות.
// שכבה עם כמה סמלים (renderer שאינו simple) נשארת כמו שהיא, וגם שכבה עם style: "keep".

function hexToRgb(hex) {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

// --- פלטת צבעים הרמונית -------------------------------------------------------
// צבעי מחלקות (ערכים שונים בתוך שכבה): גוונים מעט עמומים, שמתאימים זה לזה ולרקע הטבעי.
export const PALETTE = ['#2f8f83', '#e0a030', '#cf5c4a', '#4a7fb8', '#8a6bb0', '#7fa03a', '#e07b39', '#3aa7c0', '#b0587a', '#9a8458', '#5e9ad8', '#b8a83a'];
const NEUTRAL = '#9aa7ab';
// פלטות לבחירה בעורך הסימבולוגיה
export const PALETTES = {
  'הרמוני': PALETTE,
  'קר': ['#1d4e89', '#2a7f9e', '#3ba99c', '#6cc3a3', '#8fb8de', '#5b6fb5', '#7a9bb0', '#a2d9a5', '#3d8fa0', '#9fb6d6', '#2f6c8f', '#76c7c0'],
  'חם': ['#a63d2f', '#d9822b', '#e0a030', '#c75b4a', '#b0587a', '#e6b86a', '#9a5a3c', '#d4743f', '#c98f5a', '#bb4d63', '#e89a58', '#8f4a36'],
  'ניגודי': ['#e6194b', '#3cb44b', '#4363d8', '#f58231', '#911eb4', '#42d4f4', '#bfa600', '#f032e6', '#469990', '#9a6324', '#800000', '#808000'],
};

function rgbToHex([r, g, b]) { return '#' + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join(''); }
export function mix(hexA, hexB, t) {
  const a = hexToRgb(hexA), b = hexToRgb(hexB);
  return rgbToHex(a.map((v, i) => v + (b[i] - v) * t));
}
export const tint = (hex, t) => mix(hex, '#ffffff', t);
export const shade = (hex, t) => mix(hex, '#000000', t);
// גוון קרוב לצבע הקטגוריה (הזזת גוון ובהירות), כדי ששכבות באותה קטגוריה יובחנו זו מזו אך יישארו משפחה אחת
export function variant(hex, i) {
  const [r, g, b] = hexToRgb(hex).map((v) => v / 255);
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let h = d === 0 ? 0 : mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h = (h * 60 + 360) % 360;
  let l = (mx + mn) / 2;
  const sat = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  const shifts = [0, 38, -38, 76, -76, 18, -18];
  h = (h + shifts[i % shifts.length] + 360) % 360;
  l = Math.min(0.62, Math.max(0.38, l + (i % 2 ? 0.05 : -0.02)));
  const c = (1 - Math.abs(2 * l - 1)) * Math.min(sat, 0.62), x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2;
  const [rr, gg, bb] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return rgbToHex([(rr + m) * 255, (gg + m) * 255, (bb + m) * 255]);
}

// סמל לפי גאומטריית השכבה: נקודה = סיכה עגולה עם אייקון (או נקודה קטנה בשכבה צפופה), קו = קו עם מסגרת, שטח = מילוי שקוף
export function symbolFor(layer, cfg, hex, { flat, size, width, fillAlpha, glyph } = {}) {
  const g = layer.geometryType;
  if (g === 'point' || g === 'multipoint') {
    if (cfg.dense) return { type: 'simple-marker', style: 'circle', size: size || 5, color: hex, outline: { color: [255, 255, 255, 0.9], width: 0.5 } };
    // בלי אייקון: עיגול צבעוני נקי עם מסגרת לבנה; עם אייקון: סיכה לבנה עם אייקון בצבע
    if (!(glyph || cfg.icon)) return { type: 'simple-marker', style: 'circle', size: size ? size / 2.6 : 10, color: hex, outline: { color: [255, 255, 255, 1], width: 1.5 } };
    return pinSymbol(hex, glyph || cfg.icon, size || 24);
  }
  return makeSymbol(g, hex, { width: width ?? cfg.lineWidth, casing: cfg.casing, fillAlpha: fillAlpha ?? cfg.fillAlpha, lineStyle: cfg.lineStyle, flat });
}

export function applyDefaultStyle(layer, cfg, category) {
  applyPopup(layer, cfg, category);
  // קווים ושטחים נצמדים לקרקע בתלת-ממד (גם כשיש הגזמת גובה ולשכבה יש ערכי Z), אחרת הם נעלמים מתחת לשטח
  if (layer.type === 'feature' && (layer.geometryType === 'polyline' || layer.geometryType === 'polygon')) layer.elevationInfo = { mode: 'on-the-ground' };
  if (cfg.style === 'contours') return applyContours(layer, cfg);
  if (layer.type !== 'feature' || cfg.style === 'keep') return;
  const geom = layer.geometryType;
  const isPoint = geom === 'point' || geom === 'multipoint';
  const opts = { width: cfg.lineWidth, casing: cfg.casing, fillAlpha: cfg.fillAlpha, lineStyle: cfg.lineStyle };
  // צבע בסיס: מפורש ב-config, או גוון קרוב לצבע הקטגוריה לפי מיקום השכבה בקטגוריה
  const idx = Math.max(0, (category.layers || []).findIndex((l) => l.itemId === cfg.itemId && l.layerId === cfg.layerId));
  const baseColor = cfg.color || (category.color ? variant(category.color, idx) : '#0e6b87');
  // סמל אחד לפי גאומטריה: נקודה = סיכה עגולה עם אייקון, קו = קו עם מסגרת, שטח = מילוי שקוף עם קו מתאר
  const sym = (hex, flat, glyph) => symbolFor(layer, cfg, hex, { flat, glyph });
  const r0 = layer.renderer;
  const build = (flat) => {
    if (!r0 || r0.type === 'simple') return { type: 'simple', symbol: sym(baseColor, flat) };
    if (r0.type === 'unique-value' && r0.uniqueValueInfos?.length && !(cfg.dense && r0.uniqueValueInfos.length > 12)) {
      const r = r0.clone();
      r.uniqueValueInfos.forEach((u, i) => {
        const hex = cfg.colors?.[u.value] || PALETTE[i % PALETTE.length];
        u.symbol = sym(hex, flat, cfg.icons?.[u.value]);
      });
      r.defaultSymbol = sym(NEUTRAL, flat);
      r.visualVariables = (r.visualVariables || []).filter((v) => v.type === 'size');
      return r;
    }
    if (r0.type === 'class-breaks' && r0.classBreakInfos?.length) {
      // סולם רציף מבהיר לכהה בגוון הבסיס
      const r = r0.clone();
      const n = r.classBreakInfos.length;
      r.classBreakInfos.forEach((c, i) => { c.symbol = sym(mix(tint(baseColor, 0.7), shade(baseColor, 0.25), n < 2 ? 1 : i / (n - 1)), flat); });
      r.defaultSymbol = sym(NEUTRAL, flat);
      r.visualVariables = (r.visualVariables || []).filter((v) => v.type === 'size');
      return r;
    }
    if (r0.type === 'unique-value' || r0.type === 'class-breaks') return { type: 'simple', symbol: sym(baseColor, flat) }; // צפוף מדי לצבע לכל ערך
    return null; // סוג תצוגה אחר (למשל מפת חום): נשאר כמו שהוא
  };
  if (!build(false)) return;
  if (geom === 'polyline') { layer.__build = build; }
  layer.renderer = build(false);
  // תוויות של נקודות כבויות כברירת מחדל (בשכבות צפופות הן מכסות את המפה); המשתמש מדליק בתפריט השכבה
  if (isPoint && !cfg.labels) layer.labelsVisible = false;
  // שכבת נקודות צפופה: אשכולות עם מספר הישויות בזום החוצה, ונקודות בודדות כשמקרבים (2D בלבד; בתלת-ממד אין אשכולות)
  if (cfg.dense && isPoint) {
    const col = shade(baseColor, 0.15);
    layer.__cluster = {
      type: 'cluster', clusterRadius: '55px', maxScale: 2500,
      popupEnabled: false,
      symbol: { type: 'simple-marker', style: 'circle', color: col, outline: { color: [255, 255, 255, 0.95], width: 2 }, size: 22 },
      visualVariables: [{ type: 'size', field: 'cluster_count', stops: [{ value: 2, size: 22 }, { value: 100, size: 32 }, { value: 1000, size: 44 }, { value: 10000, size: 56 }] }],
      labelingInfo: [{ deconflictionStrategy: 'none', labelExpressionInfo: { expression: 'Text($feature.cluster_count, "#,###")' }, labelPlacement: 'center-center',
        symbol: { type: 'text', color: '#fff', haloColor: [0, 0, 0, 0.25], haloSize: 0.6, font: { family: 'Noto Sans', size: 11, weight: 'bold' } } }],
    };
    layer.featureReduction = layer.__cluster;
  }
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
      // מילוי שקוף למחצה וקו מתאר כהה במעט מהמילוי: נראה נקי על כל מפת רקע
      { const [dr, dg, db] = hexToRgb(shade(hex, 0.2));
        symbol = { type: 'simple-fill', color: [r, g, b, fillAlpha ?? 0.4], outline: { color: [dr, dg, db, 0.95], width: width || 1.2, style: lineStyle || 'solid' } }; }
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
export function fieldLabel(f, cfg) {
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
        a.href = text; a.target = '_blank'; a.rel = 'noopener'; a.textContent = 'פתיחת הקישור'; a.className = 'ext';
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
  // בתלת-ממד: קו עם מסגרת בהירה (line-3d); בדו-ממד: CIM עם הילה בהירה כדי שיראו גם על אורתופוטו
  if (flat) return { type: 'line-3d', symbolLayers: [
    { type: 'line', size: width + 2.2, material: { color: [255, 255, 255, 0.55] }, cap: 'round', join: 'round' },
    { type: 'line', size: width, material: { color: [r, g, b, Math.min(1, alpha + 0.1)] }, cap: 'round', join: 'round' },
  ] };
  return { type: 'cim', data: { type: 'CIMSymbolReference', symbol: { type: 'CIMLineSymbol', symbolLayers: [
    { type: 'CIMSolidStroke', enable: true, width, color: [r, g, b, Math.round(alpha * 255)] },
    { type: 'CIMSolidStroke', enable: true, width: width + 2.2, color: [255, 255, 255, 150] },
  ] } } };
}
// קווי גובה בסגנון מפה לעם: קו כל 5 מ', עבה יותר בכל 10, 50 ו-100 מ'. מרחוק (מעל 1:12,000) רק קווי 10 מ' ומעלה.
// "hide" = לא מצויר. תוויות גובה בקווי 50/100 תמיד, ובקווי 10 מ' כשמקרבים.
function applyContours(layer, cfg) {
  const hex = cfg.color || '#8d5a35';
  const levels = [['c100', 1.7, 0.95], ['c50', 1.25, 0.9], ['c10', 0.85, 0.8], ['c5', 0.45, 0.6]];
  layer.__build = (flat) => ({
    type: 'unique-value',
    // הרמה לפי גובה בלבד (בלי $view.scale, שלא נתמך בתלת-ממד); רמת הפירוט לפי הזום נקבעת ב-definitionExpression ב-map.js
    valueExpression: 'var e = $feature.Elevation; if (e % 100 == 0) { return "c100"; } if (e % 50 == 0) { return "c50"; } if (e % 10 == 0) { return "c10"; } return "c5";',
    uniqueValueInfos: levels.map(([value, w, a]) => ({ value, symbol: contourSymbol(hex, w, a, flat) })),
  });
  layer.renderer = layer.__build(false);
  layer.labelsVisible = true;
  const lab = (where, extra) => ({
    where, labelPlacement: 'above-along',
    labelExpressionInfo: { expression: 'Text($feature.Elevation, "#,###")' },
    symbol: { type: 'text', color: hex, haloColor: [255, 255, 255, 0.9], haloSize: 1.5, font: { family: 'Noto Sans', size: 9, weight: 'bold' } },
    ...extra,
  });
  // תוויות: קווי 50/100 תמיד, קווי 10 מ' רק כשמקרבים (קנה מידה מתחת ל-1:6,000)
  layer.labelingInfo = [lab('Elevation - 50 * FLOOR(Elevation / 50) = 0'), lab('Elevation - 10 * FLOOR(Elevation / 10) = 0 AND Elevation - 50 * FLOOR(Elevation / 50) <> 0', { maxScale: 0, minScale: 6000 })];
  layer.popupEnabled = false;
}
