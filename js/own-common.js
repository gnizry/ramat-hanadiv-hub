// משותף לעמודי הסיפור והדשבורד
import { t } from './i18n.js'; // הכיתוב של כפתור ההגדלה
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
// כפתור על המפה שמגדיל אותה לכל החלון, יחד עם מה שלצידה (הכרטיס, או רשימת החלקות בסקר העשבוניים). Esc או לחיצה נוספת מחזירים
function bigButton(container) {
  const e = document.createElement('div'); e.className = 'maplibregl-ctrl maplibregl-ctrl-group';
  const b = document.createElement('button'); b.type = 'button'; b.className = 'big-btn'; b.innerHTML = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/></svg>';
  let box = null;
  const name = () => { b.title = t(box ? 'חזרה לגודל הרגיל' : 'הגדלת המפה לכל החלון'); b.setAttribute('aria-label', b.title); b.setAttribute('aria-pressed', String(!!box)); };
  const esc2 = (x) => { if (x.key === 'Escape' && box) { x.stopPropagation(); flip(); } };
  function flip() {
    if (box) { box.classList.remove('is-big'); document.documentElement.classList.remove('has-big'); removeEventListener('keydown', esc2, true); box = null; container.scrollIntoView({ block: 'center' }); }
    else { box = container.closest('.hb-main') || container.closest('.db-card') || container; box.classList.add('is-big'); document.documentElement.classList.add('has-big'); addEventListener('keydown', esc2, true); }
    name();
  }
  b.addEventListener('click', flip); name(); e.append(b);
  return { onAdd: () => e, onRemove: () => e.remove() };
}
export function miniMap(container, options = {}) {
  if (!canDraw()) return silentMap(container);
  const map = new maplibregl.Map({ container, style: 'https://tiles.openfreemap.org/styles/liberty', center: [34.9441, 32.553], zoom: 14, attributionControl: { compact: true }, cooperativeGestures: matchMedia('(pointer: coarse)').matches, ...options });
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-left');
  map.addControl(bigButton(container), 'top-left');
  map.once('style.load', () => localizeMap(map));
  return map;
}
// קישור חזרה לדף האפליקציות
export const backLink = () => '<a class="own-back" href="apps.html">כל האפליקציות</a>';
