// מצב המפה נשמר בכתובת, כמו ב-omap: #map=זום/קו-רוחב/קו-אורך&layers=id1,id2&view=3d
// כך כל קישור שמשתפים פותח בדיוק את אותה תצוגה.
export function readHash() {
  const p = new URLSearchParams(location.hash.slice(1));
  const out = {
    layers: (p.get('layers') || '').split(',').filter(Boolean),
    mode: p.get('view') || null, // '2d' / '3d' / null (ברירת המחדל מ-config/site.json)
    basemap: p.get('basemap') || null,
  };
  const m = (p.get('map') || '').split('/').map(Number);
  if (m.length >= 3 && m.slice(0, 3).every(Number.isFinite)) {
    out.zoom = m[0];
    out.center = [m[2], m[1]]; // [lon, lat]
  }
  return out;
}

export function writeHash({ zoom, center, layers, mode, basemap, defaultMode }) {
  const p = new URLSearchParams();
  if (center) p.set('map', `${zoom.toFixed(1)}/${center[1].toFixed(5)}/${center[0].toFixed(5)}`);
  if (layers && layers.length) p.set('layers', layers.join(','));
  if (mode && mode !== defaultMode) p.set('view', mode);
  if (basemap) p.set('basemap', basemap);
  history.replaceState(null, '', `#${p.toString().replace(/%2C/g, ',').replace(/%2F/g, '/')}`);
}
