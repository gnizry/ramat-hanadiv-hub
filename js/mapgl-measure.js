// כלי מדידה במפת MapLibre: מרחק ושטח (חישוב גאודזי על כדור הארץ), נקודות בלחיצה, סיום בלחיצה כפולה
const R = 6371008.8;
const rad = (d) => (d * Math.PI) / 180;
function dist(a, b) {
  const dLat = rad(b[1] - a[1]), dLon = rad(b[0] - a[0]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
const length = (pts) => pts.reduce((s, p, i) => (i ? s + dist(pts[i - 1], p) : 0), 0);
function area(pts) { // שטח פוליגון על כדור (נוסחת "קו אורך-רוחב" מרובעת)
  if (pts.length < 3) return 0;
  let s = 0;
  pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; s += rad(q[0] - p[0]) * (2 + Math.sin(rad(p[1])) + Math.sin(rad(q[1]))); });
  return Math.abs((s * R * R) / 2);
}
const fmtLen = (m) => (m >= 1000 ? `${(m / 1000).toFixed(2)} ק"מ` : `${Math.round(m)} מ'`);
const fmtArea = (m2) => (m2 >= 1e6 ? `${(m2 / 1e6).toFixed(2)} קמ"ר` : m2 >= 1e3 ? `${(m2 / 1e3).toFixed(1)} דונם` : `${Math.round(m2)} מ"ר`);

import { showProfile, closeProfile } from './mapgl-profile.js';

export function initMeasure(ctx) {
  const { map } = ctx;
  const bar = document.querySelector('.toolbar');
  const wrap = document.createElement('div');
  wrap.className = 'tool';
  wrap.innerHTML = `<button type="button" class="tool__btn" id="measure-btn" aria-haspopup="true" title="מדידה"><span>מדידה</span></button>
    <div class="menu" id="measure-menu" hidden><button data-m="line">מרחק</button><button data-m="area">שטח</button><button data-m="profile">חתך גובה</button><button data-m="off">נקה</button></div>`;
  bar.appendChild(wrap);
  const btn = wrap.querySelector('#measure-btn'), menu = wrap.querySelector('#measure-menu');
  const box = document.createElement('div'); box.className = 'ms-box'; box.hidden = true;
  document.querySelector('.map-area').appendChild(box);

  let kind = null, pts = [], done = false;
  const fc = () => {
    const live = pts;
    const feats = [];
    if (live.length > 1) feats.push({ type: 'Feature', properties: {}, geometry: kind === 'area' && live.length > 2 ? { type: 'Polygon', coordinates: [[...live, live[0]]] } : { type: 'LineString', coordinates: live } });
    live.forEach((p) => feats.push({ type: 'Feature', properties: { pt: 1 }, geometry: { type: 'Point', coordinates: p } }));
    return { type: 'FeatureCollection', features: feats };
  };
  function ensure() {
    if (map.getSource('ms')) return;
    map.addSource('ms', { type: 'geojson', data: fc() });
    map.addLayer({ id: 'ms-fill', type: 'fill', source: 'ms', filter: ['==', '$type', 'Polygon'], paint: { 'fill-color': '#e8590c', 'fill-opacity': 0.18 } });
    map.addLayer({ id: 'ms-case', type: 'line', source: 'ms', filter: ['!=', '$type', 'Point'], paint: { 'line-color': '#fff', 'line-width': 5 } });
    map.addLayer({ id: 'ms-line', type: 'line', source: 'ms', filter: ['!=', '$type', 'Point'], paint: { 'line-color': '#e8590c', 'line-width': 2.5, 'line-dasharray': [2, 1.2] } });
    map.addLayer({ id: 'ms-pt', type: 'circle', source: 'ms', filter: ['==', '$type', 'Point'], paint: { 'circle-radius': 5, 'circle-color': '#fff', 'circle-stroke-color': '#e8590c', 'circle-stroke-width': 2.5 } });
  }
  function refresh() {
    ensure(); map.getSource('ms').setData(fc());
    const n = pts.length;
    box.hidden = !kind;
    if (!kind) return;
    const L = length(pts);
    if (kind === 'profile') {
      box.innerHTML = `<b>חתך גובה</b><small>${done ? 'החתך מוצג למטה' : n > 1 ? 'לחיצה כפולה או הכפתור מציגים את החתך' : 'לחיצות מוסיפות נקודות לאורך הקו'}</small>${!done && n > 1 ? '<button type="button" class="acct-more" data-show>הצג חתך</button>' : ''}`;
      box.querySelector('[data-show]')?.addEventListener('click', () => { done = true; refresh(); showProfile(ctx, pts); });
      return;
    }
    box.innerHTML = kind === 'area'
      ? `<b>מדידת שטח</b><div>שטח: ${n > 2 ? fmtArea(area(pts)) : '—'}</div><div>היקף: ${n > 1 ? fmtLen(L + (n > 2 ? dist(pts[n - 1], pts[0]) : 0)) : '—'}</div>`
      : `<b>מדידת מרחק</b><div>אורך: ${n > 1 ? fmtLen(L) : '—'}</div>`;
    box.innerHTML += `<small>${done ? 'המדידה הסתיימה' : 'לחיצה מוסיפה נקודה, לחיצה כפולה מסיימת'}</small>`;
  }
  function stop() { kind = null; pts = []; done = false; window.__measuring = false; map.getCanvas().style.cursor = ''; refresh(); btn.classList.remove('is-on'); }
  map.on('click', (e) => {
    if (!kind || done) return;
    pts.push([e.lngLat.lng, e.lngLat.lat]); refresh();
  });
  map.on('dblclick', (e) => { if (!kind) return; e.preventDefault(); done = true; refresh(); if (kind === 'profile' && pts.length > 1) showProfile(ctx, pts); });
  btn.addEventListener('click', (e) => { e.stopPropagation(); const o = menu.hidden; if (o) document.querySelector('.map-shell')?.classList.contains('sidebar-open') && document.querySelector('#sidebar-toggle').click(); // סוגרים את רשימת השכבות כדי שהתפריט לא יוסתר
     document.querySelectorAll('.menu').forEach((m) => { m.hidden = true; }); menu.hidden = !o; });
  menu.addEventListener('click', (e) => e.stopPropagation());
  menu.addEventListener('click', (e) => {
    const m = e.target.dataset?.m; if (!m) return;
    menu.hidden = true; pts = []; done = false; closeProfile();
    if (m === 'off') { stop(); return; }
    kind = m; window.__measuring = true; map.getCanvas().style.cursor = 'crosshair'; btn.classList.add('is-on'); refresh();
  });
  // אחרי החלפת מפת רקע (setStyle) מוסיפים שוב את שכבות המדידה
  map.on('style.load', () => { if (kind || pts.length) { ensure(); } });
}
