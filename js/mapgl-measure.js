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

// חיבור מקטעים לקו רציף: בכל שלב מצרפים את המקטע שקצהו הקרוב ביותר לאחד מקצות הקו
function chain(parts) {
  const rest = parts.filter((p) => p.length > 1).sort((a, b) => length(b) - length(a));
  const line = [...(rest.shift() || [])];
  while (rest.length) {
    let best = null;
    rest.forEach((p, i) => {
      [[dist(line.at(-1), p[0]), false, false], [dist(line.at(-1), p.at(-1)), false, true], [dist(line[0], p.at(-1)), true, false], [dist(line[0], p[0]), true, true]]
        .forEach(([d, front, flip]) => { if (!best || d < best.d) best = { d, i, front, flip }; });
    });
    const [p] = rest.splice(best.i, 1), seg = best.flip ? [...p].reverse() : p;
    if (best.front) line.unshift(...seg); else line.push(...seg);
  }
  return line;
}
const linesOf = (g) => (g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : []);

// מידות לישות שנבחרה בפופאפ: אורך וחתך גבהים לקו (גם לכל מקטעי השביל יחד), שטח והיקף לפוליגון
export function featureTools(ctx, popup, host, geometry, name, siblings, original) {
  if (!host || !geometry) return;
  const box = document.createElement('div'); box.className = 'rh-geo';
  const parts = linesOf(geometry);
  if (parts.length) {
    const sum = (list) => list.reduce((s, p) => s + length(p), 0);
    const all = siblings.flatMap(linesOf);
    const profile = (label, list) => {
      const b = Object.assign(document.createElement('button'), { type: 'button', textContent: label });
      b.addEventListener('click', () => { popup.remove(); showProfile(ctx, chain(list), name, original); });
      box.append(b);
    };
    box.innerHTML = `<div>אורך: <b>${fmtLen(sum(parts))}</b></div>`;
    profile('חתך גבהים', parts);
    if (all.length > parts.length) { box.insertAdjacentHTML('beforeend', `<div>כל "${name.replace(/[<>&]/g, '')}": <b>${fmtLen(sum(all))}</b></div>`); profile('חתך לכל השביל', all); }
  } else if (/Polygon/.test(geometry.type)) {
    const rings = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
    const m2 = rings.reduce((s, r) => s + area(r[0].slice(0, -1)) - r.slice(1).reduce((h, x) => h + area(x.slice(0, -1)), 0), 0);
    box.innerHTML = `<div>שטח: <b>${fmtArea(m2)}</b> · היקף: <b>${fmtLen(rings.reduce((s, r) => s + length(r[0]), 0))}</b></div>`;
  } else return;
  host.append(box);
}

export function initMeasure(ctx) {
  const { map } = ctx;
  // כפתורי המדידה יושבים בתפריט "כלים" (arrangeToolsMenu מקבץ אותם)
  const menu = document.querySelector('#tools-menu');
  menu.insertAdjacentHTML('beforeend', '<button data-ms="line">מדידת מרחק</button><button data-ms="area">מדידת שטח</button><button data-ms="profile">חתך גבהים</button>');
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
    requestAnimationFrame(() => {
      if (!kind || box.querySelector('[data-stop]')) return;
      box.insertAdjacentHTML('afterbegin', '<button type="button" class="tbl-x" data-stop aria-label="סגירה">×</button>');
      box.querySelector('[data-stop]').addEventListener('click', stop);
    });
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
  function stop() { kind = null; pts = []; done = false; window.__measuring = false; map.getCanvas().style.cursor = ''; closeProfile(); refresh(); }
  map.on('click', (e) => {
    if (!kind || done) return;
    pts.push([e.lngLat.lng, e.lngLat.lat]); refresh();
  });
  map.on('dblclick', (e) => { if (!kind) return; e.preventDefault(); done = true; refresh(); if (kind === 'profile' && pts.length > 1) showProfile(ctx, pts); });
  menu.querySelectorAll('[data-ms]').forEach((b) => b.addEventListener('click', () => {
    menu.hidden = true; document.querySelector('.tools-panel:not([hidden]) .tbl-x')?.click();
    pts = []; done = false; closeProfile();
    kind = b.dataset.ms; window.__measuring = true; map.getCanvas().style.cursor = 'crosshair'; refresh();
  }));
  // אחרי החלפת מפת רקע (setStyle) מוסיפים שוב את שכבות המדידה
  map.on('style.load', () => { if (kind || pts.length) { ensure(); } });
}
