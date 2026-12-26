// מפה מוקטנת של מקומות הסקר, לשילוב בתוך עמודי הדשבורד. אותו אלמנט נשמר בין ציורים כדי שהמפה לא תיטען מחדש
import { esc, miniMap } from './own-common.js';
import { pinSymbol } from './icons.js';

// תחנות: סמל (למשל פרח) עם תווית של מספר התחנה. מחזיר את הסמנים כדי שאפשר יהיה להסיר אותם
export function stationMarkers(map, list) {
  return list.map((p) => {
    const e = document.createElement('div');
    e.className = 'pm-station';
    e.innerHTML = `<img src="${pinSymbol(p.color || '#2e9150', p.icon, 30).url}" width="30" height="30" alt=""><b>${esc(p.number)}</b>`;
    e.title = p.text || '';
    return new maplibregl.Marker({ element: e, anchor: 'center' }).setLngLat(p.at).addTo(map);
  });
}

const fc = (features) => ({ type: 'FeatureCollection', features });
const feature = (type, coordinates, properties) => ({ type: 'Feature', geometry: { type, coordinates }, properties });

export function placeMap(onPick) {
  const el = document.createElement('section');
  el.className = 'db-card pm';
  el.innerHTML = '<header><h2></h2><div class="pm-tools"></div></header><p class="db-note"></p><div class="db-map pm-map"></div><ul class="pm-key"></ul>';
  let map = null, data = {}, ready = false, fitted = false, marks = [];
  const stations = () => { marks.forEach((m) => m.remove()); marks = stationMarkers(map, (data.points || []).filter((p) => p.icon)); };
  const geo = () => ({
    areas: fc((data.areas || []).map((a) => feature(a.geometry?.type || 'Polygon', a.geometry?.coordinates || a.rings, { color: a.color || '#8a9a5b', text: a.text || '', pick: a.pick || '', label: a.label || '' }))),
    lines: fc((data.lines || []).map((l) => feature('LineString', l.path, { color: l.color || '#c2500a', width: l.width || 3, text: l.text || '', pick: l.pick || '', label: l.label || '' }))),
    points: fc((data.points || []).filter((p) => !p.icon).map((p) => feature('Point', p.at, { color: p.color || '#0e6b87', r: p.r || 5, text: p.text || '', pick: p.pick || '' }))),
  });
  function fit() {
    const pts = [...(data.fit === 'points' ? [] : (data.areas || []).flatMap((a) => a.rings?.flat() || [])), ...(data.lines || []).flatMap((l) => l.path), ...(data.fit === 'areas' ? [] : (data.points || []).map((p) => p.at))];
    if (!pts.length || !el.clientWidth) return;
    map.fitBounds(pts.reduce((b, c) => b.extend(c), new maplibregl.LngLatBounds(pts[0], pts[0])), { padding: 36, maxZoom: 17, duration: 0 });
    fitted = true;
  }
  function create() {
    map = miniMap(el.querySelector('.db-map'), { center: [34.945, 32.553], zoom: 13 });
    map.on('load', () => {
      const g = geo();
      for (const k of ['areas', 'lines', 'points']) map.addSource(k, { type: 'geojson', data: g[k] });
      map.addLayer({ id: 'areas-fill', type: 'fill', source: 'areas', paint: { 'fill-color': ['get', 'color'], 'fill-opacity': 0.28 } });
      map.addLayer({ id: 'areas', type: 'line', source: 'areas', paint: { 'line-color': ['get', 'color'], 'line-width': 2 } });
      map.addLayer({ id: 'lines-case', type: 'line', source: 'lines', layout: { 'line-cap': 'round' }, paint: { 'line-color': '#fff', 'line-width': ['+', ['get', 'width'], 3] } });
      map.addLayer({ id: 'lines', type: 'line', source: 'lines', layout: { 'line-cap': 'round' }, paint: { 'line-color': ['get', 'color'], 'line-width': ['get', 'width'] } });
      map.addLayer({ id: 'points', type: 'circle', source: 'points', paint: { 'circle-color': ['get', 'color'], 'circle-radius': ['get', 'r'], 'circle-opacity': 0.8, 'circle-stroke-color': '#fff', 'circle-stroke-width': 1 } });
      for (const [k, type] of [['areas', 'Polygon'], ['lines', 'LineString']]) {
        map.addLayer({ id: `${k}-label`, type: 'symbol', source: k, minzoom: type === 'Polygon' ? 13 : 15, filter: ['!=', ['get', 'label'], ''], layout: { 'text-field': ['get', 'label'], 'text-font': ['Noto Sans Bold'], 'text-size': 12, 'symbol-placement': type === 'LineString' ? 'line-center' : 'point' }, paint: { 'text-color': '#12323c', 'text-halo-color': '#fff', 'text-halo-width': 1.6 } });
      }
      const popup = new maplibregl.Popup({ closeButton: false });
      const hit = (e) => map.queryRenderedFeatures([[e.point.x - 5, e.point.y - 5], [e.point.x + 5, e.point.y + 5]], { layers: ['points', 'lines', 'areas-fill'] })[0];
      map.on('mousemove', (e) => { const f = hit(e); map.getCanvas().style.cursor = f?.properties.pick ? 'pointer' : ''; if (f?.properties.text) popup.setLngLat(e.lngLat).setHTML(esc(f.properties.text)).addTo(map); else popup.remove(); });
      map.on('click', (e) => { const f = hit(e); if (!f) return; if (f.properties.pick) { popup.remove(); onPick?.(f.properties.pick); } else if (f.properties.text) popup.setLngLat(e.lngLat).setHTML(esc(f.properties.text)).addTo(map); });
      ready = true;
      stations();
      fit();
    });
  }
  // אם המפה נבנתה בלשונית מוסתרת, היא מתאימה את עצמה כשהלשונית נפתחת
  new ResizeObserver(() => { if (map && el.clientWidth) { map.resize(); if (ready && !fitted) fit(); } }).observe(el);
  // קוראים אחרי שהאלמנט כבר בתוך הדף
  function update(next) {
    data = next;
    el.querySelector('h2').textContent = data.title || '';
    el.querySelector('.db-note').textContent = data.note || '';
    el.querySelector('.pm-key').innerHTML = (data.key || []).map((k) => `<li><i style="background:${k.color}"></i><span data-i18n-skip>${esc(k.label)}</span></li>`).join('');
    if (!map) { create(); return; }
    map.resize();
    if (!ready) return;
    const g = geo();
    for (const k of ['areas', 'lines', 'points']) map.getSource(k).setData(g[k]);
    stations();
    if (!fitted) fit();
  }
  return { el, update };
}
