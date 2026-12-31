// השפה הקרטוגרפית של האטלס: איך נראים נקודה, קו ושטח בכל זום. mapgl.js בונה את השכבות, וכאן הגדלים, הדגמים וסוגי הקו.
// העיקרון: רחוק רואים תבנית (נקודות, קיבוצים, שטחים שקטים), וככל שמתקרבים נחשפים אייקונים, מרקמים ופרטים.
import { shade, tint, mix } from './style.js';

const zoom = (...stops) => ['interpolate', ['linear'], ['zoom'], ...stops];
const times = (f, n) => (f === 1 ? n : ['*', f, n]);

// --- נקודות -----------------------------------------------------------------------------------
// k: מקדם גודל (מספר, או ביטוי לפי שדה כמות)
export const iconSize = (k = 1) => zoom(11, times(k, 0.62), 14, times(k, 0.84), 16, times(k, 1.02), 19, times(k, 1.34));
export const dotRadius = (k = 1) => zoom(11, times(k, 2.4), 14, times(k, 3.7), 17, times(k, 5.6));
export const clusterRadius = (k = 1) => ['step', ['get', 'point_count'], 11 * k, 20, 13 * k, 100, 16 * k, 1000, 20 * k, 10000, 25 * k];

// מקדם גודל לפי שדה כמות: שטח הסמל יחסי לערך, כמקובל בסמלים פרופורציונליים
export function sizeFactor(features, field, lo = 0.7, hi = 1.8) {
  const max = Math.max(...features.map((f) => Number(f.properties?.[field]) || 0), 0);
  return max ? ['interpolate', ['linear'], ['sqrt', ['max', 0, ['to-number', ['get', field], 0]]], 0, lo, Math.sqrt(max), hi] : 1;
}

// שכבת נקודות עם אייקון: נקודה קטנה תמיד, והאייקון מעליה רק היכן שיש לו מקום. מזום from מוצגים כל האייקונים
export function addIconPoints({ add, sid, zr, single, from, image, dotColor, scale = 1, shape, first, badge, dotScale = 1 }) {
  if (from) {
    const max = { maxzoom: Math.min(from + 0.5, zr.maxzoom ?? 24) };
    add({ id: `${sid}-halo-dot`, type: 'circle', ...zr, ...single, ...max, paint: { 'circle-color': '#0b1f28', 'circle-opacity': 0.28, 'circle-blur': 0.7, 'circle-radius': zoom(11, 4, 14, 6, 17, 9), 'circle-translate': [0, 1] } });
    add({ id: `${sid}-dot`, type: 'circle', ...zr, ...single, ...max, paint: { 'circle-color': dotColor, 'circle-radius': dotRadius(dotScale), 'circle-stroke-color': '#fff', 'circle-stroke-width': zoom(11, 0.8, 15, 1.6) } });
  }
  add({
    id: `${sid}-pt`, type: 'symbol', ...zr, ...single,
    ...(from ? { minzoom: Math.max(12.5, zr.minzoom ?? 0) } : {}),
    layout: {
      'icon-image': image, 'icon-anchor': shape === 'pin' ? 'bottom' : 'center', 'icon-size': iconSize(scale),
      'icon-allow-overlap': from ? ['step', ['zoom'], false, from, true] : true,
      // כשאין מקום לכולם, הערכים החשובים (iconsFirst ב-config) מקבלים אייקון קודם
      ...(first ? { 'symbol-sort-key': ['match', ['to-string', ['get', first.field]], ...first.values.flatMap((v, i) => [v, i]), 99] } : {}),
      // מרווח גדול מרחוק: מעט אייקונים מפוזרים, ועוד ועוד ככל שמתקרבים
      'icon-padding': from ? zoom(12, 26, 15, 9, 17, 2) : 0,
      // מספר בתוך הסמל (badge ב-config). באותה שכבה, כדי שמספר לא יופיע בלי הסמל שלו
      ...(badge ? { 'text-field': ['to-string', ['get', badge.field]], 'text-font': badge.font, 'text-size': zoom(11, 7.5, 14, 10, 16, 12, 19, 15), 'text-padding': 0, 'text-allow-overlap': from ? ['step', ['zoom'], false, from, true] : true } : {}),
    },
    ...(badge ? { paint: { 'text-color': badge.color } } : {}),
  });
}

// קיבוץ: עיגול לבן עם טבעת בצבע השכבה ומספר. כשיש סוגים (cs.uv) הטבעת מחולקת לפי ההרכב
export function clusterProps(cs) {
  if (!cs.uv || cs.legend || cs.uv.length > 8) return null;
  return Object.fromEntries(cs.uv.map((v, i) => [`c${i}`, ['+', ['case', ['==', ['to-string', ['get', cs.field]], v], 1, 0]]]));
}
export function addClusters({ add, map, sid, zr, base, cs, font }) {
  const filter = ['has', 'point_count'], parts = clusterProps(cs) ? cs.uv.length : 0;
  add({ id: `${sid}-halo-cl`, type: 'circle', ...zr, filter, paint: { 'circle-color': '#0b1f28', 'circle-opacity': 0.26, 'circle-blur': 0.45, 'circle-radius': ['+', 6, clusterRadius()], 'circle-translate': [0, 1.5] } });
  add({ id: `${sid}-cl`, type: 'circle', ...zr, filter, paint: { 'circle-color': '#fff', 'circle-stroke-color': base, 'circle-stroke-width': 3, 'circle-radius': clusterRadius() } });
  if (parts) {
    // הרכב הקיבוץ בשתים-עשריות, כדי שמספר התמונות השונות יישאר קטן
    const share = (i) => ['to-string', ['round', ['*', 12, ['/', ['get', `c${i}`], ['get', 'point_count']]]]];
    const name = ['concat', `ring|${cs.uvColors.join(',')}|`, ['to-string', clusterRadius()], '|', ...cs.uv.flatMap((_, i) => (i ? [',', share(i)] : [share(i)]))];
    add({ id: `${sid}-cd`, type: 'symbol', ...zr, filter, layout: { 'icon-image': name, 'icon-allow-overlap': true, 'icon-ignore-placement': true } });
    ringImages(map);
  }
  add({ id: `${sid}-cn`, type: 'symbol', ...zr, filter, layout: { 'text-field': ['get', 'point_count_abbreviated'], 'text-font': font, 'text-size': ['step', ['get', 'point_count'], 11, 100, 12, 1000, 13], 'text-allow-overlap': true }, paint: { 'text-color': parts ? '#20343d' : shade(base, 0.25) } });
}
// תמונות הטבעת נוצרות כשהמפה מבקשת אותן
function ringImages(map) {
  if (map._rhRings) return;
  map._rhRings = true;
  map.on('styleimagemissing', ({ id }) => {
    if (!id.startsWith('ring|') || map.hasImage(id)) return;
    const [, colours, r, shares] = id.split('|'), R = Number(r) + 1.5, size = Math.ceil((R + 2) * 2), S = 3;
    const cv = document.createElement('canvas'); cv.width = cv.height = size * S;
    const g = cv.getContext('2d'); g.scale(S, S); g.lineWidth = 4;
    const list = shares.split(',').map(Number), sum = list.reduce((a, b) => a + b, 0) || 1;
    let at = -Math.PI / 2;
    colours.split(',').forEach((c, i) => {
      if (!list[i]) return;
      const to = at + (list[i] / sum) * Math.PI * 2;
      g.strokeStyle = c; g.beginPath(); g.arc(size / 2, size / 2, R, at, to); g.stroke();
      at = to;
    });
    map.addImage(id, g.getImageData(0, 0, size * S, size * S), { pixelRatio: S });
  });
}

// --- קווים -------------------------------------------------------------------------------------
export const lineWidth = (w, k = 1, extra = 0) => {
  const at = (n) => (k === 1 ? n + extra : ['+', extra, ['*', k, n]]);
  return zoom(10, at(Math.max(1.1, w * 0.5)), 13, at(Math.max(1.6, w * 0.75)), 16, at(w * 1.15), 19, at(w * 1.9));
};
// סימן לאורך הקו (חץ זרימה, צלב של גדר): תמונת SDF, כדי שתיצבע בצבע הקו
function lineMark(map, kind) {
  const id = `mark-${kind}`;
  if (map.hasImage(id)) return id;
  const cv = document.createElement('canvas'); cv.width = cv.height = 48;
  const g = cv.getContext('2d'); g.lineWidth = 7; g.lineCap = g.lineJoin = 'round';
  g.beginPath();
  if (kind === 'flow') { g.moveTo(17, 12); g.lineTo(31, 24); g.lineTo(17, 36); } else { g.moveTo(14, 14); g.lineTo(34, 34); g.moveTo(34, 14); g.lineTo(14, 34); }
  g.stroke();
  map.addImage(id, g.getImageData(0, 0, 48, 48), { sdf: true, pixelRatio: 3 });
  return id;
}
// lineStyle: trail (ברירת מחדל), dash, pipe (צינור), stream (זרימה עם חיצים), fence (גדר), road (דרך), israel (סימון שביל ישראל)
// dashed: ערכים של שדה הסמל שמצוירים מקווקו (למשל "בתכנון")
export function addLines({ add, map, sid, zr, cfg, cs, features }) {
  const kind = cfg.lineStyle || 'trail', w = cfg.lineWidth || (kind === 'fence' ? 1.5 : 2.6), k = cfg.widthBy ? sizeFactor(features, cfg.widthBy, 0.55, 2.3) : 1;
  const round = { 'line-cap': 'round', 'line-join': 'round' }, col = cs.color;
  const line = (id, paint, more = {}) => add({ id: `${sid}-${id}`, type: 'line', ...zr, layout: round, ...more, paint });
  if (kind === 'israel') {
    // סימון השביל הרשמי: שלושה פסים צמודים, לבן, כחול וכתום
    const third = zoom(10, 1.1, 14, 1.9, 19, 4), off = (s) => zoom(10, 1.1 * s, 14, 1.9 * s, 19, 4 * s);
    line('shadow', { 'line-color': '#0b1f28', 'line-opacity': 0.3, 'line-width': zoom(10, 5, 14, 9, 19, 17), 'line-blur': 3, 'line-translate': [0, 1] });
    line('case', { 'line-color': '#5b6b73', 'line-width': zoom(10, 4.2, 14, 7, 19, 13.4), 'line-opacity': 0.9 });
    line('line', { 'line-color': '#1f5fae', 'line-width': third });
    line('sideA', { 'line-color': '#ffffff', 'line-width': third, 'line-offset': off(-1) });
    line('sideB', { 'line-color': '#f07f1a', 'line-width': third, 'line-offset': off(1) });
    return;
  }
  const edge = cfg.casingExtra ?? (kind === 'fence' ? 0.8 : kind === 'road' ? 1.8 : 2.6);
  line('shadow', { 'line-color': '#0b1f28', 'line-opacity': 0.2, 'line-width': lineWidth(w, k, edge + 3), 'line-blur': 3, 'line-translate': [0, 1.2] });
  if (cfg.casing !== false) line('case', { 'line-color': kind === 'road' ? '#3c4a50' : kind === 'pipe' ? (typeof col === 'string' ? shade(col, 0.35) : '#33474f') : '#fff', 'line-opacity': kind === 'pipe' ? 0.95 : 0.92, 'line-width': lineWidth(w, k, kind === 'pipe' ? 1.6 : edge) });
  const dash = kind === 'dash' ? [2.2, 1.6] : null;
  const planned = cfg.dashed?.length && cs.field ? ['in', ['to-string', ['get', cs.field]], ['literal', cfg.dashed]] : null;
  const style = { 'line-color': col, 'line-width': lineWidth(w, k) };
  line('line', { ...style, ...(dash ? { 'line-dasharray': dash } : {}) }, { ...(planned ? { filter: ['!', planned] } : {}), ...(dash ? { layout: { 'line-cap': 'butt', 'line-join': 'round' } } : {}) });
  if (planned) line('line2', { ...style, 'line-dasharray': [1.7, 1.5] }, { filter: planned, layout: { 'line-cap': 'butt', 'line-join': 'round' } });
  if (kind === 'pipe') line('shine', { 'line-color': '#fff', 'line-opacity': 0.55, 'line-width': zoom(13, 0.4, 16, w * 0.3, 19, w * 0.55) });
  if (kind === 'stream' || kind === 'fence') {
    const flow = kind === 'stream';
    add({ id: `${sid}-mark`, type: 'symbol', ...zr, minzoom: Math.max(zr.minzoom ?? 0, flow ? 13 : 13.5), layout: { 'symbol-placement': 'line', 'symbol-spacing': flow ? 70 : 26, 'icon-image': lineMark(map, flow ? 'flow' : 'fence'), 'icon-size': zoom(13, flow ? 0.6 : 0.42, 18, flow ? 1.05 : 0.8), 'icon-allow-overlap': true, 'icon-ignore-placement': true, 'icon-padding': 0 }, paint: { 'icon-color': flow ? (typeof col === 'string' ? shade(col, 0.3) : col) : col, 'icon-halo-color': '#fff', 'icon-halo-width': 1.2 } });
  }
}

// --- שטחים -------------------------------------------------------------------------------------
// דוגמאות מילוי: אריח שקוף עם סימנים, מעל צבע השטח. הסימנים מצוירים גם מעבר לקצוות כדי שהאריחים יתחברו
const TILE = 96; // 32 פיקסלי מסך ב-pixelRatio 3
const DRAW = {
  hatch: (g) => { g.lineWidth = 3; for (let i = -TILE; i <= TILE * 2; i += 32) { g.beginPath(); g.moveTo(i, TILE + 4); g.lineTo(i + TILE + 8, -4); g.stroke(); } },
  cross: (g) => { DRAW.hatch(g); for (let i = -TILE; i <= TILE * 2; i += 32) { g.beginPath(); g.moveTo(i, -4); g.lineTo(i + TILE + 8, TILE + 4); g.stroke(); } },
  dots: (g) => { [[24, 24], [72, 24], [0, 72], [48, 72], [96, 72]].forEach(([x, y]) => { g.beginPath(); g.arc(x, y, 4.2, 0, 7); g.fill(); }); },
  tree: (g) => { [[24, 28], [72, 76]].forEach(([x, y]) => { g.beginPath(); g.arc(x, y - 6, 9.5, 0, 7); g.fill(); g.fillRect(x - 1.8, y, 3.6, 13); }); },
  pine: (g) => { [[24, 26], [72, 74]].forEach(([x, y]) => { g.beginPath(); g.moveTo(x, y - 17); g.lineTo(x + 10, y + 5); g.lineTo(x - 10, y + 5); g.fill(); g.fillRect(x - 1.8, y + 4, 3.6, 9); }); },
  grass: (g) => { g.lineWidth = 3; [[22, 30], [70, 78]].forEach(([x, y]) => { for (const d of [-8, 0, 8]) { g.beginPath(); g.moveTo(x + d * 0.4, y); g.lineTo(x + d, y - (d ? 11 : 15)); g.stroke(); } }); },
  brick: (g) => { g.lineWidth = 2.4; for (let y = 0; y <= TILE; y += 24) { g.beginPath(); g.moveTo(0, y); g.lineTo(TILE, y); g.stroke(); for (let x = (y / 24) % 2 ? 24 : 0; x <= TILE; x += 48) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 24); g.stroke(); } } },
  sand: (g) => { let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 34; i++) { g.beginPath(); g.arc(5 + r() * (TILE - 10), 5 + r() * (TILE - 10), 1.9, 0, 7); g.fill(); } },
  gravel: (g) => { g.lineWidth = 2.4; [[20, 20, 8, 5], [66, 32, 10, 6], [36, 62, 9, 6], [78, 78, 7, 5]].forEach(([x, y, a, b]) => { g.beginPath(); g.ellipse(x, y, a, b, 0.3, 0, 7); g.stroke(); }); },
  tuff: (g) => { g.lineWidth = 2.8; [[24, 24], [72, 24], [48, 72], [0, 72], [96, 72]].forEach(([x, y]) => { g.beginPath(); g.moveTo(x - 7, y - 6); g.lineTo(x, y + 6); g.lineTo(x + 7, y - 6); g.stroke(); }); },
  wave: (g) => { g.lineWidth = 2.8; [24, 72].forEach((y) => { g.beginPath(); for (let x = 0; x <= TILE; x += 2) g.lineTo(x, y + Math.sin((x / TILE) * Math.PI * 4) * 5); g.stroke(); }); },
};
export const PATTERNS = Object.keys(DRAW);
function drawTile(kind, ink) {
  const cv = document.createElement('canvas'); cv.width = cv.height = TILE;
  const g = cv.getContext('2d'); g.strokeStyle = g.fillStyle = ink;
  DRAW[kind]?.(g);
  return cv;
}
function patternImage(map, kind, ink) {
  const id = `pat|${kind}|${ink}`;
  if (!map.hasImage(id)) map.addImage(id, drawTile(kind, ink).getContext('2d').getImageData(0, 0, TILE, TILE), { pixelRatio: 3 });
  return id;
}
// לדוגמית במקרא ובהדפסה
const urls = new Map();
export function patternUrl(kind, ink) { const k = `${kind}|${ink}`; if (!urls.has(k)) urls.set(k, drawTile(kind, ink).toDataURL()); return urls.get(k); }
// הדוגמה של ערך מסוים בשכבה, או null. cfg.pattern: שם דוגמה אחת לכולם, או {ערך: דוגמה}
export const patternOf = (cfg, value) => (typeof cfg?.pattern === 'string' ? cfg.pattern : cfg?.pattern?.[value]) || null;
export const patternInk = (color) => mix(color, '#101c14', 0.45);

// צבע קו המתאר של כל סוג: גוון כהה של המילוי
const edgeColor = (cs, by) => (cs.uv && cs.field ? ['match', ['to-string', ['get', cs.field]], ...cs.uv.flatMap((v, i) => [v, shade(cs.uvColors[i], by)]), '#5c6a70'] : typeof cs.color === 'string' ? shade(cs.color, by) : cs.color);

export function addPolygons({ add, map, sid, zr, cfg, cs, n, alpha, outlineWidth }) {
  const width = outlineWidth ?? zoom(10, 0.7, 14, 1.2, 18, 2.2);
  const none = alpha === 0;
  add({ id: `${sid}-fill`, type: 'fill', ...zr, paint: { 'fill-color': cs.color, 'fill-opacity': alpha } });
  if (cfg.pattern && !none) {
    const p = typeof cfg.pattern === 'string'
      ? (cs.uv ? ['match', ['to-string', ['get', cs.field]], ...cs.uv.flatMap((v, i) => [v, patternImage(map, cfg.pattern, patternInk(cs.uvColors[i]))]), patternImage(map, cfg.pattern, '#5c6a70')] : patternImage(map, cfg.pattern, patternInk(typeof cs.color === 'string' ? cs.color : '#7a8a90')))
      : ['match', ['to-string', ['get', cs.field]], ...Object.entries(cfg.pattern).flatMap(([v, k]) => [v, patternImage(map, k, patternInk(cs.uvColors?.[cs.uv.indexOf(v)] || '#7a8a90'))]), patternImage(map, 'none', '#000')];
    add({ id: `${sid}-pattern`, type: 'fill', ...zr, minzoom: Math.max(zr.minzoom ?? 0, 11.5), paint: { 'fill-pattern': p, 'fill-opacity': zoom(11.5, 0, 13, 0.55, 17, 0.75) } });
  }
  // פס צבע פנימי לאורך הגבול (כמו באטלסים מודפסים): מבליט את הצורה בלי לכסות את הרקע
  if (cfg.band ?? n <= 60) add({ id: `${sid}-band`, type: 'line', ...zr, layout: { 'line-join': 'round' }, paint: { 'line-color': cs.outline ?? cs.color, 'line-opacity': 0.38, 'line-width': zoom(10, 2.5, 14, 6, 18, 12), 'line-offset': zoom(10, 1.2, 14, 3, 18, 6), 'line-blur': zoom(10, 1, 14, 2.5, 18, 5) } });
  add({ id: `${sid}-case`, type: 'line', ...zr, layout: { 'line-join': 'round' }, paint: { 'line-color': '#fff', 'line-opacity': 0.7, 'line-width': typeof width === 'number' ? width + 1.6 : zoom(10, 1.6, 14, 2.8, 18, 4.4) } });
  add({ id: `${sid}-line`, type: 'line', ...zr, layout: { 'line-join': 'round' }, paint: { 'line-color': cs.outline ?? edgeColor(cs, 0.34), 'line-width': width, 'line-opacity': 0.95, ...(cfg.lineStyle === 'dash' ? { 'line-dasharray': [3, 2] } : {}) } });
}
// הצבע שבו מצוירת ישות מסוימת (לכותרת חלון המידע)
export const colorOfFeature = (cs, props, fallback) => { const i = cs?.uv?.indexOf(String(props?.[cs.field])); return i >= 0 ? cs.uvColors[i] : typeof cs?.color === 'string' ? cs.color : fallback; };
export { tint };
