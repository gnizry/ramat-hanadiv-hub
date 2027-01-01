// משותף לעמודי הסיפור והדשבורד
import { localizeMap } from './basemap-labels.js';
import { canDraw, silentMap } from './no-map.js';
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const getJSON = async (url) => {
  const j = await (await fetch(url)).json();
  if (j.error) throw new Error(j.error.message || url);
  return j;
};
// בלי התוסף הזה MapLibre כותב עברית וערבית מהסוף להתחלה
if (window.maplibregl && maplibregl.getRTLTextPluginStatus() === 'unavailable') maplibregl.setRTLTextPlugin(new URL('vendor/maplibre-gl/mapbox-gl-rtl-text.js', location.href).href, false);
export function miniMap(container, options = {}) {
  if (!canDraw()) return silentMap(container);
  const map = new maplibregl.Map({ container, style: 'https://tiles.openfreemap.org/styles/liberty', center: [34.9441, 32.553], zoom: 14, attributionControl: { compact: true }, cooperativeGestures: matchMedia('(pointer: coarse)').matches, ...options });
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-left');
  map.once('style.load', () => localizeMap(map));
  return map;
}
// קישור חזרה לדף האפליקציות
export const backLink = () => '<a class="own-back" href="apps.html">כל האפליקציות</a>';
