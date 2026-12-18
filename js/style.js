// סימבולוגיה ברירת מחדל נעימה לשכבות. נקבעת לפי צבע הקטגוריה בקובץ ההגדרות.
// שכבה עם כמה סמלים (renderer שאינו simple) נשארת כמו שהיא, וגם שכבה עם style: "keep".

function hexToRgb(hex) {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function applyDefaultStyle(layer, cfg, category) {
  if (layer.type !== 'feature' || cfg.style === 'keep') return;
  if (layer.renderer && layer.renderer.type !== 'simple') return;
  const [r, g, b] = hexToRgb(cfg.color || category.color || '#2a8a4a');
  const outline = { color: [255, 255, 255, 0.95], width: 1 };
  let symbol;
  switch (layer.geometryType) {
    case 'point':
    case 'multipoint':
      symbol = { type: 'simple-marker', style: 'circle', size: 9, color: [r, g, b, 0.95], outline };
      break;
    case 'polyline':
      symbol = { type: 'simple-line', color: [r, g, b, 0.95], width: 2.5, cap: 'round', join: 'round' };
      break;
    case 'polygon':
      symbol = { type: 'simple-fill', color: [r, g, b, 0.28], outline: { color: [r, g, b, 0.95], width: 1.5 } };
      break;
    default:
      return;
  }
  layer.renderer = { type: 'simple', symbol };
}
