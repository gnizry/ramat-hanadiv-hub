// משותף לעמודי הסיפור והדשבורד
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const getJSON = async (url) => {
  const j = await (await fetch(url)).json();
  if (j.error) throw new Error(j.error.message || url);
  return j;
};
export function miniMap(container, options = {}) {
  const map = new maplibregl.Map({ container, style: 'https://tiles.openfreemap.org/styles/liberty', center: [34.9441, 32.553], zoom: 14, attributionControl: { compact: true }, cooperativeGestures: matchMedia('(pointer: coarse)').matches, ...options });
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-left');
  return map;
}
// קישור חזרה לדף האפליקציות
export const backLink = () => '<a class="own-back" href="apps.html">כל האפליקציות</a>';
