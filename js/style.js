import { pinSymbol } from './icons.js';

// סימבולוגיה ברירת מחדל נעימה לשכבות. נקבעת לפי צבע הקטגוריה בקובץ ההגדרות.
// שכבה עם כמה סמלים (renderer שאינו simple) נשארת כמו שהיא, וגם שכבה עם style: "keep".

function hexToRgb(hex) {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function applyDefaultStyle(layer, cfg, category) {
  applyPopup(layer, cfg, category);
  if (layer.type !== 'feature' || cfg.style === 'keep') return;
  const opts = { width: cfg.lineWidth, casing: cfg.casing };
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
export function makeSymbol(geometryType, hex, { width, casing, flat } = {}) {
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
      symbol = { type: 'simple-fill', color: [r, g, b, 0.22], outline: { color: [r, g, b, 1], width: 1.8 } };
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

function applyPopup(layer, cfg, category) {
  if (layer.type !== 'feature' || cfg.popup === 'keep') return;
  if (layer.popupTemplate) return;
  const fields = (layer.fields || []).filter((f) => !HIDDEN.test(f.name) && f.type !== 'geometry' && f.type !== 'blob' && f.type !== 'raster');
  if (!fields.length) { layer.popupEnabled = false; return; }
  const nameField = layer.displayField && fields.find((f) => f.name === layer.displayField)
    || fields.find((f) => f.type === 'string' && /name|title|label|שם|heb/i.test(f.name + f.alias))
    || fields.find((f) => f.type === 'string');
  layer.popupTemplate = {
    title: nameField ? `{${nameField.name}}` : cfg.title,
    outFields: ['*'],
    content: [{
      type: 'fields',
      fieldInfos: fields.filter((f) => f !== nameField).map((f) => ({ fieldName: f.name, label: f.alias || f.name })),
    }],
    overwriteActions: false,
  };
}
