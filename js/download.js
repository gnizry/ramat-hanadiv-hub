// קישורי הורדה דרך ArcGIS Hub Downloads API v1 (השכבה חייבת להיות ציבורית עם ייצוא מופעל).
// redirect=true: הדפדפן ממתין לקובץ ומתחיל הורדה. layers = מספר השכבה בתוך השירות.
export const FORMATS = [
  { id: 'csv', label: 'CSV' },
  { id: 'geojson', label: 'GeoJSON' },
  { id: 'shapefile', label: 'Shapefile' },
  { id: 'kml', label: 'KML' },
];

export function downloadUrl(layer, format) {
  const id = layer.itemId;
  const layers = layer.layerId != null ? `&layers=${layer.layerId}` : '';
  return `https://hub.arcgis.com/api/download/v1/items/${id}/${format}?redirect=true${layers}`;
}
