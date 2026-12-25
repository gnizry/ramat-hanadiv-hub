// שמות במפת הרקע (OpenStreetMap) בשפת הממשק בלבד, בלי כפילות בשפות אחרות.
import { lang } from './i18n.js';

// ביישובים ומדינות אין נפילה לשם המקומי (כדי שלא תופיע שפה אחרת). ברחובות ובאתרים כן, כי רבים מהם בלי תרגום
function field(layer) {
  const place = layer === 'place';
  const names = { he: ['name:he'], en: ['name:en', 'name_en', 'name:latin'], ar: ['name:ar'] }[lang] || ['name'];
  const expr = ['coalesce', ...names.map((n) => ['get', n]), ...(place ? [] : [['get', 'name']]), ''];
  // בממשק עברי בלי תווית השטחים
  return place && lang === 'he' ? ['case', ['==', ['coalesce', ['get', 'iso_a2'], ''], 'PS'], '', expr] : expr;
}
const isName = (l) => l.type === 'symbol' && l.source === 'openmaptiles' && JSON.stringify(l.layout?.['text-field'] ?? '').includes('name');

// משנה סגנון (JSON) לפני שהמפה טוענת אותו
export function localizeStyle(style) {
  style.layers.filter(isName).forEach((l) => { l.layout['text-field'] = field(l['source-layer']); });
  return style;
}
// אותו דבר על מפה שהסגנון שלה כבר נטען
export function localizeMap(map) {
  map.getStyle().layers.filter(isName).forEach((l) => map.setLayoutProperty(l.id, 'text-field', field(l['source-layer'])));
}
