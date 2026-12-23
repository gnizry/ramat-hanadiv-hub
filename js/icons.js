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
  gate: '<rect x="3" y="6" width="2.4" height="14"/><rect x="18.6" y="6" width="2.4" height="14"/><rect x="5.4" y="8" width="13.2" height="2"/><rect x="5.4" y="12" width="13.2" height="2"/><rect x="5.4" y="16" width="13.2" height="2"/>',
  hydrant: '<rect x="9" y="3.5" width="6" height="2.5" rx="1"/><path d="M8.5 7h7v11h-7z"/><rect x="5" y="10" width="3.5" height="3.5"/><rect x="15.5" y="10" width="3.5" height="3.5"/><rect x="7" y="18" width="10" height="2.5"/>',
  tap: '<rect x="3" y="6" width="11" height="3"/><rect x="10" y="9" width="4" height="3"/><rect x="5" y="3.5" width="2" height="2.5"/><path d="M12 14c-1.3 1.8-2 2.8-2 3.8a2 2 0 0 0 4 0c0-1-.7-2-2-3.8z"/>',
  bird: '<path d="M3 15c3-.5 4-3 6-5 2-2.5 5-2 6-.5l4-1-2.5 3.2c.3 3-2 6.3-6 6.3-3 0-5-1-7.5-3z"/><circle cx="15.5" cy="9.5" r=".9" fill="#0000" stroke="none"/>',
  ring: '<circle cx="12" cy="12" r="6" fill="none" stroke="#fff" stroke-width="3.2"/>',
  bee: '<ellipse cx="12" cy="13.5" rx="5" ry="4"/><ellipse cx="8.5" cy="8" rx="3" ry="2.2" opacity=".6"/><ellipse cx="15.5" cy="8" rx="3" ry="2.2" opacity=".6"/><rect x="10.3" y="10" width="1.5" height="7" fill="#0000" stroke="none"/><rect x="13.2" y="10" width="1.5" height="7" fill="#0000" stroke="none"/>',
  butterfly: '<path d="M12 12C8 5 3 5 3 9s3 6 9 3zM12 12c4-7 9-7 9-3s-3 6-9 3zM12 12c-5 1-7 4-5.5 6s4 .5 5.5-6zM12 12c5 1 7 4 5.5 6s-4 .5-5.5-6z"/>',
  bat: '<path d="M12 8l1.5 2L17 8l5 3-2 1-1.5 4L15 14l-3 3-3-3-3.5 2L4 12l-2-1 5-3 3.5 2z"/>',
  fish: '<path d="M3 12c3-5 9-6 13-2l5-3v10l-5-3c-4 4-10 3-13-2z"/><circle cx="8" cy="11" r="1" fill="#0000" stroke="none"/>',
  deer: '<path d="M8.5 10L6 4.5M6.7 7.2L4.5 6.7M15.5 10L18 4.5M17.3 7.2l2.2-.5" fill="none" stroke="#fff" stroke-width="1.5" stroke-linecap="round"/><path d="M7.5 10h9l-1.5 6-3 4-3-4z"/>',
  ant: '<circle cx="12" cy="6.5" r="2.6"/><ellipse cx="12" cy="12.5" rx="2.4" ry="2.8"/><ellipse cx="12" cy="18.5" rx="3.2" ry="3.2"/><path d="M9.5 11L5 9M14.5 11L19 9M9.5 13.5L5 15M14.5 13.5L19 15M10 18L6 21M14 18l4 3" fill="none" stroke="#fff" stroke-width="1.3" stroke-linecap="round"/>',
  flask: '<path d="M9.5 3.5h5v2h-1v4.5l5 8.5a1.6 1.6 0 0 1-1.4 2.5H6.9a1.6 1.6 0 0 1-1.4-2.5l5-8.5V5.5h-1z"/>',
  wrench: '<path d="M18.5 4a4.5 4.5 0 0 0-4.2 6L4.5 19.8 6.2 21.5 16 11.7a4.5 4.5 0 0 0 6-4.2l-2.8 2.8-2.5-2.5L19.5 4.8z"/>',
  pump: '<circle cx="12" cy="12" r="6"/><rect x="3" y="10.8" width="5" height="2.4"/><rect x="16" y="6" width="5" height="2.4"/>',
  dam: '<path d="M3 5h18v3l-2.5 11h-13L3 8z"/>',
  fuel: '<rect x="5" y="4" width="9" height="16" rx="1"/><rect x="7" y="6" width="5" height="4" fill="#0000" stroke="none"/><path d="M14 8l3 2v7a1.2 1.2 0 0 0 2.4 0V9l-2-2" fill="none" stroke="#fff" stroke-width="1.5"/>',
  post: '<rect x="7" y="3.5" width="10" height="17" rx="1.5"/><rect x="9.5" y="7" width="5" height="3" fill="#0000" stroke="none"/><rect x="9.5" y="12" width="5" height="3" fill="#0000" stroke="none"/>',
  pin: '<path d="M12 3a6 6 0 0 0-6 6c0 4.5 6 12 6 12s6-7.5 6-12a6 6 0 0 0-6-6z"/><circle cx="12" cy="9" r="2.3" fill="#0000" stroke="none"/>',
  binoculars: '<circle cx="7" cy="15.5" r="4"/><circle cx="17" cy="15.5" r="4"/><rect x="5" y="5" width="4" height="7"/><rect x="15" y="5" width="4" height="7"/><rect x="9.5" y="12" width="5" height="3"/>',
  moon: '<path d="M15 3.5a8.5 8.5 0 1 0 5.5 14.5A7 7 0 0 1 15 3.5z"/>',
  tortoise: '<path d="M3.5 15a8.5 7 0 0 1 17 0z"/><circle cx="21" cy="13" r="1.8"/><rect x="5" y="15" width="3" height="3"/><rect x="15" y="15" width="3" height="3"/>',
  leaf: '<path d="M5 19C4 10 9 4 20 4c0 11-6 16-13 15z"/><path d="M5 19L13 11" fill="none" stroke="#0000" stroke-width="1.2"/>',
  sprout: '<path d="M11 21v-8c0-4-3-6-7-6 0 4 2 7 7 7zM13 17v-5c0-3 2-5 7-5 0 4-2 7-7 7z"/>',
  pine: '<path d="M12 3l5 7h-3l4 5.5h-4.5V21h-3v-5.5H6L10 10H7z"/>',
  acorn: '<path d="M5.5 10.5h13c0-3-3-5-6.5-5s-6.5 2-6.5 5z"/><path d="M7 12h10c0 4-2.5 8-5 8.5C9.5 20 7 16 7 12z"/>',
  olive: '<ellipse cx="12" cy="13.5" rx="4" ry="6" transform="rotate(25 12 13.5)"/><path d="M12 7c0-2 1-3 3-3.5" stroke="#fff" fill="none" stroke-width="1.4"/>',
  clipboard: '<rect x="5.5" y="5" width="13" height="16" rx="1.5"/><rect x="9" y="3" width="6" height="4" rx="1"/><rect x="8" y="10" width="8" height="1.6" fill="#0000" stroke="none"/><rect x="8" y="14" width="8" height="1.6" fill="#0000" stroke="none"/>',
  house: '<path d="M4 20V9l8-5 8 5v11h-5v-6H9v6z"/>',
  column: '<rect x="4" y="4" width="16" height="2.5"/><rect x="6.5" y="6.5" width="2.5" height="11"/><rect x="10.8" y="6.5" width="2.5" height="11"/><rect x="15" y="6.5" width="2.5" height="11"/><rect x="4" y="17.5" width="16" height="2.5"/>',
  pickaxe: '<path d="M3 10C6 5 14 4 21 7c-3 0-5 1-6.5 3L13 9l-1 1 8 9-2 1.5-8-9-1 1C8 10 6 9.5 3 10z"/>',
  image: '<rect x="3.5" y="5" width="17" height="14" rx="1.5"/><path d="M5 17l4.5-5.5 3 3.5 2.5-3 4 5z" fill="#0000" stroke="none"/>',
  warning: '<path d="M12 3.5l9.5 16.5h-19z"/><rect x="11" y="9.5" width="2" height="5.5" fill="#0000" stroke="none"/><circle cx="12" cy="17.5" r="1.1" fill="#0000" stroke="none"/>',
  scenery: '<circle cx="9.5" cy="8.5" r="5"/><rect x="8.6" y="12" width="1.8" height="6"/><path d="M2.5 20.5c4-4 9-4 12.5-1.5 2-2.5 4.5-3 6.5-2v3.5z"/><circle cx="18" cy="6.5" r="2.4"/>',
  quarry: '<path d="M3 20.5V6h5.5v4.8H14v4.8h6.5v4.9z"/><path d="M13 4.5h6.5V10H13z"/>',
  hex: '<path d="M12 4l6.5 3.7v7.6L12 19l-6.5-3.7V7.7z"/>',
};
export const GLYPH_NAMES = Object.keys(GLYPHS);

// הידרנט מצויר בצורתו (כיפה, שני פתחים צדדיים, גוף ובסיס) עם קו לבן סביב, בלי עיגול
function hydrantSvg(color, size) {
  const shape = '<path d="M13.6 2.6h2.8v2.1c3.1.5 5 2.6 5.2 5.3h.9v2.6h-1.1v1.6h1.3v-.8h2.6v6h-2.6v-.8h-1.3v6h1.6v3.2H7v-3.2h1.6v-6H7.3v.8H4.7v-6h2.6v.8h1.3v-1.6H7.5V10h.9c.2-2.7 2.1-4.8 5.2-5.3z"/>';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 30 30">
    <ellipse cx="15" cy="28" rx="10" ry="1.8" fill="#000" opacity=".22"/>
    <g fill="#fff" stroke="#fff" stroke-width="3" stroke-linejoin="round">${shape}</g>
    <g fill="${color}">${shape}</g>
    <circle cx="15" cy="17.6" r="3.3" fill="#fff"/><circle cx="15" cy="17.6" r="1.7" fill="${color}"/>
    <path d="M10.6 9.6c.5-1.9 2-3.1 3.9-3.3" stroke="#fff" stroke-width="1.2" fill="none" stroke-linecap="round" opacity=".75"/>
    <path d="M9 12.6h12" stroke="#000" stroke-opacity=".22" stroke-width="1.1"/></svg>`;
}
const cache = new Map();
// סמל נקודה (PictureMarkerSymbol) מ-SVG בצבע נתון
export function pinSymbol(color, glyph = "dot", size = 26) {
  const key = `${color}|${glyph}|${size}`;
  if (cache.has(key)) return cache.get(key);
  // אייקון בצבע הקטגוריה; "חורים" בצורה (שקופים בהגדרה) נצבעים בלבן
  const g = (GLYPHS[glyph] || GLYPHS.dot).replaceAll('#fff', color).replaceAll('#0000', '#fff');
  const svg = glyph === 'hydrant' ? hydrantSvg(color, size) : `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 30 30">
    <circle cx="15" cy="16.2" r="12.5" fill="#000" opacity=".18"/>
    <circle cx="15" cy="15" r="12.5" fill="#fff" stroke="${color}" stroke-opacity=".85" stroke-width="1.6"/>
    <g transform="translate(15 15) scale(.8) translate(-12 -12)" fill="${color}" stroke="none">${g}</g></svg>`;
  const symbol = { type: 'picture-marker', url: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg), width: size, height: size };
  cache.set(key, symbol);
  return symbol;
}
