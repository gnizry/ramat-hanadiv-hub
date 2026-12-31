// הדגשת שטח רמת הנדיב מול הסביבה: כמה אפשרויות עיצוב לאזור שמחוץ לגבול.
// הבחירה נשמרת בדפדפן, ואפשר לפתוח את האטלס באפשרות מסוימת עם ?around=<מפתח> (לא נשמר).
export const EDGES = [
  ['lift', 'הצללה עדינה בשוליים'], ['dark', 'החשכה'], ['haze', 'הבהרה'], ['band', 'מסגרת צבע'], ['none', 'ללא (קו הגבול בלבד)'],
];
const KEYS = EDGES.map(([k]) => k), STORE = 'rh.shade';
let shared = new URLSearchParams(location.search).get('around'); // נבחר בקישור
export function edgeMode() {
  if (KEYS.includes(shared)) return shared;
  try { const v = localStorage.getItem(STORE); return KEYS.includes(v) ? v : v === '0' ? 'none' : 'lift'; } catch { return 'lift'; }
}
export function saveEdge(mode) {
  shared = null;
  try { localStorage.setItem(STORE, mode); } catch { /* אחסון חסום */ }
  document.dispatchEvent(new CustomEvent('rh-edge'));
}

// הבחירה בתפריט "הגדרות" של המפה. מתעדכנת גם כשמשנים בהגדרות של שכבת הגבול
export function edgeMenu(box, onPick) {
  box.innerHTML = `<summary>הסביבה שמחוץ לגבול הפארק</summary><div class="edge-list" role="radiogroup" aria-label="הסביבה שמחוץ לגבול הפארק">${EDGES.map(([k, label]) => `<label><input type="radio" name="edge" value="${k}"><i class="edge-sw edge-sw--${k}" aria-hidden="true"></i><span>${label}</span></label>`).join('')}</div>`;
  const sync = () => box.querySelectorAll('input').forEach((r) => { r.checked = r.value === edgeMode(); });
  box.addEventListener('change', (e) => onPick(e.target.value));
  document.addEventListener('rh-edge', sync);
  sync();
}

// מילוי אחיד מחוץ לגבול. על תצלום אוויר, שכהה מטבעו, צריך מילוי חזק יותר
const FILL = {
  dark: (img) => (img ? ['#000d12', 0.5] : ['#0a2a33', 0.22]),
  haze: (img) => (img ? ['#eef3f2', 0.5] : ['#fbfbf8', 0.62]),
  lift: (img) => (img ? ['#eef3f2', 0.34] : ['#fbfbf8', 0.42]),
};
const fillPaint = (mode, img) => { const [c, o] = FILL[mode]?.(img) || ['#fff', 0]; return { 'fill-color': c, 'fill-opacity': o }; };

// יוצר את השכבות. holes: טבעות הגבול; before: השכבה שמתחתיה הן נכנסות
export function addEdge({ map, add, sid, holes, before, imagery }) {
  const zoom = (...v) => ['interpolate', ['linear'], ['zoom'], ...v];
  const world = [[-180, -85], [180, -85], [180, 85], [-180, 85], [-180, -85]];
  const outside = { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [world, ...holes] } };
  map.addSource(`${sid}-mask`, { type: 'geojson', data: outside });
  map.addLayer({ id: `${sid}-mask`, type: 'fill', source: `${sid}-mask`, paint: { 'fill-antialias': false } }, before);
  // צל רך בצד החיצוני של הגבול: כמה קווים מטושטשים זה על זה, כאילו הפארק מונח מעל המפה.
  // הטבעות מסובבות נגד כיוון השעון, כדי שההיסט יהיה תמיד כלפי חוץ
  const area = (r) => r.reduce((n, [x, y], i) => { const [u, v] = r[(i + 1) % r.length]; return n + x * v - u * y; }, 0);
  const rings = holes.map((r) => (area(r) < 0 ? [...r].reverse() : r));
  map.addSource(`${sid}-around`, { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'MultiLineString', coordinates: rings } } });
  const SHADOW = [[7, 0.36], [15, 0.24], [28, 0.17]]; // רוחב בפיקסלים (בזום 14), אטימות
  SHADOW.forEach(([w], i) => map.addLayer({ id: `${sid}-around${i}`, type: 'line', source: `${sid}-around`, layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': '#0b262e', 'line-width': zoom(10, w * 0.4, 14, w, 17, w * 1.6), 'line-offset': zoom(10, w * 0.13, 14, w * 0.33, 17, w * 0.53), 'line-blur': zoom(10, w * 0.3, 14, w * 0.75, 17, w * 1.2) } }, before));
  // מסגרת צבע רחבה בצד הפנימי של הגבול, כמו במפות של שמורות ופארקים
  add({ id: `${sid}-band`, type: 'line', layout: { 'line-join': 'round' }, paint: { 'line-color': '#1f8a70', 'line-opacity': 0.42, 'line-width': zoom(10, 3, 13, 8, 16, 16), 'line-offset': zoom(10, 1.5, 13, 4, 16, 8) } });
  let drawn = '';
  const update = () => {
    if (!map.getLayer(`${sid}-mask`)) return;
    const mode = edgeMode(), img = imagery(), show = (id, on) => map.getLayer(id) && map.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none');
    show(`${sid}-mask`, !!FILL[mode]); SHADOW.forEach(([, o], i) => { show(`${sid}-around${i}`, mode === 'lift'); map.setPaintProperty(`${sid}-around${i}`, 'line-opacity', img ? Math.min(1, o * 1.6) : o); }); show(`${sid}-band`, mode === 'band');
    Object.entries(fillPaint(mode, img)).forEach(([p, v]) => map.setPaintProperty(`${sid}-mask`, p, v));
    if (drawn === mode + img) return;
    drawn = mode + img;
    // כשהסביבה בהירה קו הגבול עצמו נושא את ההבחנה, ולכן הוא חזק יותר
    const strong = mode !== 'dark', line = `${sid}-line`;
    if (map.getLayer(line)) { map.setPaintProperty(line, 'line-color', strong ? (img ? '#eafff8' : '#17666c') : '#3d7f83'); map.setPaintProperty(line, 'line-width', strong ? zoom(10, 1.4, 14, 2.2, 17, 3) : zoom(10, 0.9, 16, 1.6)); }
  };
  return { ids: [`${sid}-mask`, ...SHADOW.map((_, i) => `${sid}-around${i}`)], update };
}
