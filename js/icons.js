// סמלי נקודה בסגנון גוגל מפות: עיגול לבן עם אייקון בצבע.
// כל אייקון הוא צורה פשוטה ב-24x24. כדי להוסיף אייקון: שורה חדשה ב-GLYPHS (קוד SVG פנימי).
const GLYPHS = {
  dot: '<circle cx="12" cy="12" r="3.2"/>',
  tree: '<circle cx="12" cy="9" r="5.5"/><rect x="11" y="13" width="2" height="7"/>',
  flower: '<circle cx="12" cy="6.5" r="3"/><circle cx="12" cy="17.5" r="3"/><circle cx="6.5" cy="12" r="3"/><circle cx="17.5" cy="12" r="3"/><circle cx="12" cy="12" r="2.2" fill="#0000" stroke="none"/>',
  paw: '<ellipse cx="12" cy="15.5" rx="4.5" ry="3.8"/><circle cx="6" cy="10.5" r="1.9"/><circle cx="10" cy="6.8" r="1.9"/><circle cx="14" cy="6.8" r="1.9"/><circle cx="18" cy="10.5" r="1.9"/>',
  landmark: '<path d="M3 19L9.5 7l3.5 6 2-3 6 9z"/>',
  drop: '<path d="M12 3.5C9 8 6.5 10.8 6.5 14a5.5 5.5 0 0 0 11 0c0-3.2-2.5-6-5.5-10.5z"/>',
  camera: '<path d="M4 8h3l1.5-2h7L17 8h3v11H4z"/><circle cx="12" cy="13" r="3.2" fill="#0000" stroke="#fff" stroke-width="1.6"/>',
  eye: '<path d="M2.5 12S6 6 12 6s9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6z"/><circle cx="12" cy="12" r="2.6" fill="#0000" stroke="#fff" stroke-width="0" /><circle cx="12" cy="12" r="1.3" fill="#0000"/>',
  info: '<rect x="10.8" y="10" width="2.4" height="8" rx="1"/><circle cx="12" cy="6.8" r="1.6"/>',
  star: '<path d="M12 3.5l2.6 5.5 6 .8-4.4 4.2 1.1 6-5.3-2.9-5.3 2.9 1.1-6-4.4-4.2 6-.8z"/>',
  bench: '<rect x="4" y="7" width="16" height="2.2"/><rect x="4" y="11" width="16" height="3"/><rect x="6" y="14" width="2" height="5"/><rect x="16" y="14" width="2" height="5"/>',
  trash: '<rect x="5.5" y="5.5" width="13" height="2"/><rect x="10" y="3.5" width="4" height="2"/><path d="M7 9h10l-1 11H8z"/>',
  picnic: '<rect x="3" y="8.5" width="18" height="2.4"/><rect x="5" y="14" width="14" height="1.8"/><path d="M7 11l-2.5 8h2l2.5-8zM17 11l2.5 8h-2L15 11z"/>',
  playground: '<rect x="4" y="4" width="16" height="2"/><rect x="7.2" y="6" width="1.4" height="8"/><rect x="15.4" y="6" width="1.4" height="8"/><rect x="5.5" y="14" width="5" height="2"/><rect x="13.5" y="14" width="5" height="2"/>',
  shed: '<path d="M12 3.5l9 8h-3V20H6v-8.5H3z"/>',
  sign: '<rect x="11" y="10" width="2" height="10"/><rect x="5" y="4" width="14" height="7" rx="1"/>',
  toilet: '<circle cx="8" cy="5.5" r="2"/><path d="M5 9h6v6.5H9.6V21H6.4v-5.5H5zM16 5.3a1.8 1.8 0 1 1 0 3.6 1.8 1.8 0 0 1 0-3.6zM13.5 10h5l2 6h-2.3V21h-4.4v-5h-2.3z"/>',
  hex: '<path d="M12 4l6.5 3.7v7.6L12 19l-6.5-3.7V7.7z"/>',
};
export const GLYPH_NAMES = Object.keys(GLYPHS);

const cache = new Map();
// סמל נקודה (PictureMarkerSymbol) מ-SVG בצבע נתון
export function pinSymbol(color, glyph = "dot", size = 26) {
  const key = `${color}|${glyph}|${size}`;
  if (cache.has(key)) return cache.get(key);
  // אייקון בצבע הקטגוריה; "חורים" בצורה (שקופים בהגדרה) נצבעים בלבן
  const g = (GLYPHS[glyph] || GLYPHS.dot).replaceAll('#fff', color).replaceAll('#0000', '#fff');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 30 30">
    <circle cx="15" cy="16" r="12.5" fill="#000" opacity=".25"/>
    <circle cx="15" cy="15" r="12.5" fill="#fff" stroke="${color}" stroke-opacity=".35" stroke-width="1"/>
    <g transform="translate(15 15) scale(.66) translate(-12 -12)" fill="${color}" stroke="none">${g}</g></svg>`;
  const symbol = { type: 'picture-marker', url: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg), width: size, height: size };
  cache.set(key, symbol);
  return symbol;
}
