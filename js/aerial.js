// הרקע "לוויין וצילום אוויר": תצלום הלוויין של Esri, ומקרוב אורתופוטו רמת הנדיב 2025.
// מרחוק אריחי האורתופוטו גרעיניים, ולכן הוא נכנס בהדרגה רק בהתקרבות. בתצלום הלוויין יש עננים
// בדרום הרמה, ומכסה אותם טלאי שהוכן מהאורתופוטו בצבעי הלוויין (tools/build-satellite-patch.py).
export const SATELLITE = 'https://services.arcgisonline.com/arcgis/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
const ORTHO = 'https://tiles.arcgis.com/tiles/8lB32dT1LAPsoSlg/arcgis/rest/services/RHOrtho2025/MapServer/tile/{z}/{y}/{x}';
const FROM = 16.4, TO = 17.2; // טווח הזום שבו הלוויין מתחלף באורתופוטו
const W = 34.935687, N = 32.551606, E = 34.947864, S = 32.535336; // פינות הטלאי

export const aerialSources = () => ({
  satpatch: { type: 'image', url: new URL('../assets/satellite-patch.webp', import.meta.url).href, coordinates: [[W, N], [E, N], [E, S], [W, S]] },
  ortho25: { type: 'raster', tiles: [ORTHO], tileSize: 256, minzoom: 12, maxzoom: 21, bounds: [34.9333, 32.535, 34.9573, 32.5624], attribution: 'אורתופוטו 2025: רמת הנדיב' },
});
export const aerialLayers = () => [
  { id: 'satpatch', type: 'raster', source: 'satpatch', paint: { 'raster-fade-duration': 0 } },
  { id: 'ortho25', type: 'raster', source: 'ortho25', minzoom: FROM, paint: { 'raster-opacity': ['interpolate', ['linear'], ['zoom'], FROM, 0, TO, 1] } },
];
