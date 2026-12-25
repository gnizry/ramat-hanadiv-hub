// משותף לעמודי הסיפור והדשבורד
import { lang } from './i18n.js';
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const getJSON = async (url) => {
  const j = await (await fetch(url)).json();
  if (j.error) throw new Error(j.error.message || url);
  return j;
};
// בלי התוסף הזה MapLibre כותב עברית וערבית מהסוף להתחלה
if (window.maplibregl && maplibregl.getRTLTextPluginStatus() === 'unavailable') maplibregl.setRTLTextPlugin(new URL('vendor/maplibre-gl/mapbox-gl-rtl-text.js', location.href).href, false);
// בממשק עברי: שמות במפת הרקע בעברית בלבד (בלי כפילות באנגלית ובערבית), ובלי תווית השטחים
function hebrewLabels(map) {
  map.getStyle().layers.forEach((l) => {
    if (l.type !== 'symbol' || !JSON.stringify(l.layout?.['text-field'] ?? '').includes('name')) return;
    map.setLayoutProperty(l.id, 'text-field', ['coalesce', ['get', 'name:he'], '']);
    if (l['source-layer'] === 'place') map.setFilter(l.id, ['all', map.getFilter(l.id) || true, ['!=', ['coalesce', ['get', 'iso_a2'], ''], 'PS']]);
  });
}
export function miniMap(container, options = {}) {
  const map = new maplibregl.Map({ container, style: 'https://tiles.openfreemap.org/styles/liberty', center: [34.9441, 32.553], zoom: 14, attributionControl: { compact: true }, cooperativeGestures: matchMedia('(pointer: coarse)').matches, ...options });
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-left');
  if (lang === 'he') map.once('style.load', () => hebrewLabels(map));
  return map;
}
// קישור חזרה לדף האפליקציות
export const backLink = () => '<a class="own-back" href="apps.html">כל האפליקציות</a>';
