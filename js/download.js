// קישורי הורדה דרך ArcGIS Hub Downloads API v1 (השכבה חייבת להיות ציבורית עם ייצוא מופעל).
// redirect=true: הדפדפן ממתין לקובץ ומתחיל הורדה. layers = מספר השכבה בתוך השירות.
export const FORMATS = [
  { id: 'csv', label: 'CSV' },
  { id: 'geojson', label: 'GeoJSON' },
  { id: 'shapefile', label: 'Shapefile' },
  { id: 'kml', label: 'KML' },
  { id: 'excel', label: 'Excel' },
  { id: 'filegdb', label: 'File Geodatabase' },
];

export function downloadUrl(layer, format) {
  const id = layer.itemId;
  const layers = layer.layerId != null ? `&layers=${layer.layerId}` : '';
  return `https://hub.arcgis.com/api/download/v1/items/${id}/${format}?redirect=true${layers}`;
}

// Hub דורש מספר שכבה. כשבקונפיג אין layerId, מוצאים את השכבה הראשונה של השירות (ושומרים בזיכרון).
const cache = new Map();
export function resolveLayerId(layer, portalUrl) {
  if (layer.layerId != null) return Promise.resolve(layer.layerId);
  if (!cache.has(layer.itemId)) {
    cache.set(layer.itemId, (async () => {
      try {
        const item = await (await fetch(`${portalUrl}/sharing/rest/content/items/${layer.itemId}?f=json`)).json();
        const svc = await (await fetch(`${item.url}?f=json`)).json();
        return (svc.layers && svc.layers[0] ? svc.layers[0].id : 0);
      } catch { return null; }
    })());
  }
  return cache.get(layer.itemId);
}

// כתובות ה-REST למפתחים. לשכבת ישויות: כתובת השכבה ודוגמת שאילתה ב-GeoJSON; לשירות מפה/אריחים: כתובת השירות בלבד
export async function serviceLinks(layer, portalUrl) {
  const item = await (await fetch(`${portalUrl}/sharing/rest/content/items/${layer.itemId}?f=json`)).json();
  if (!item.url) return [];
  let url = item.url.replace(/\/+$/, '');
  if (!/FeatureServer/i.test(url)) return [['כתובת השירות', url]];
  const tail = url.match(/\/(\d+)$/);
  if (tail) url = url.slice(0, -tail[0].length);
  const id = layer.layerId ?? (tail ? +tail[1] : await resolveLayerId(layer, portalUrl));
  return [['שכבה ב-REST', `${url}/${id}`], ['שאילתת GeoJSON', `${url}/${id}/query?where=1%3D1&outFields=*&f=geojson`]];
}
