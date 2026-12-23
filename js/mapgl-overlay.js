// שכבת תמונה מחושבת (canvas) מעל המפה. מוגשת כאריחים ולא כמקור תמונה בודד, שנחתך בתצוגת תלת-ממד.
// corners: [צפון-מערב, צפון-מזרח, דרום-מזרח, דרום-מערב] ב-[lon, lat].
const overlays = new Map(); // id -> { canvas, merc, version }
let registered = false;

function register() {
  if (registered) return;
  registered = true;
  maplibregl.addProtocol('rhimg', async ({ url }) => {
    const [id, , z, x, y] = url.slice('rhimg://'.length).split('/');
    const tile = new OffscreenCanvas(256, 256), g = tile.getContext('2d'), o = overlays.get(id);
    if (o) {
      const n = 256 * 2 ** +z, [tl, tr, , bl] = o.merc, { width: W, height: H } = o.canvas; // המרה אפינית מפיקסל בתמונה לפיקסל באריח
      g.imageSmoothingEnabled = false;
      g.setTransform(((tr.x - tl.x) * n) / W, ((tr.y - tl.y) * n) / W, ((bl.x - tl.x) * n) / H, ((bl.y - tl.y) * n) / H, tl.x * n - x * 256, tl.y * n - y * 256);
      g.drawImage(o.canvas, 0, 0);
    }
    return { data: await createImageBitmap(tile) };
  });
}

export function setOverlay(map, id, canvas, corners, opacity = 0.85) {
  register();
  const version = (overlays.get(id)?.version || 0) + 1;
  overlays.set(id, { canvas, version, merc: corners.map((c) => maplibregl.MercatorCoordinate.fromLngLat(c)) });
  const tiles = [`rhimg://${id}/${version}/{z}/{x}/{y}`];
  const lngs = corners.map((c) => c[0]), lats = corners.map((c) => c[1]);
  const bounds = [Math.min(...lngs), Math.min(...lats), Math.max(...lngs), Math.max(...lats)];
  if (map.getSource(id) && map.getSource(id).bounds?.join() === bounds.join()) map.getSource(id).setTiles(tiles);
  else {
    removeLayerOnly(map, id);
    map.addSource(id, { type: 'raster', tiles, tileSize: 256, maxzoom: 16, bounds });
    // מתחת לשכבות האטלס (קווים, נקודות ושמות) ומעל מפת הרקע
    const layers = map.getStyle().layers;
    const before = layers.find((l) => l.source && /^(src|an-|draw|rs-|sight)/i.test(l.source))?.id || layers.find((l) => l.type === 'symbol')?.id;
    map.addLayer({ id, type: 'raster', source: id, paint: { 'raster-opacity': opacity, 'raster-resampling': 'nearest', 'raster-fade-duration': 0 } }, before);
  }
  map.setPaintProperty(id, 'raster-opacity', opacity);
}
function removeLayerOnly(map, id) {
  if (map.getLayer(id)) map.removeLayer(id);
  if (map.getSource(id)) map.removeSource(id);
}
export function removeOverlay(map, id) { removeLayerOnly(map, id); overlays.delete(id); }
