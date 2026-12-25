// עיצוב קרטוגרפי לשכבות הסקר הפוטוגרמטרי 2025, לפי שם שכבת השירות (RH2025_...).
// קווים דקים בלי הילה לבנה, עובי שגדל עם הזום, ופרטים קטנים שמופיעים רק מקרוב.
// line: [צבע, עובי בזום 14, עובי בזום 19, מקווקו]  fill: [מילוי, קו מתאר, שקיפות]  dot: [צבע, רדיוס בזום 16, רדיוס בזום 19, שקיפות]
// min: הזום שממנו השכבה מוצגת
const STYLE = {
  PathAreas: { fill: ['#e3d2ae', '#b59d74', 0.9], colors: { 'דרך עפר': '#e6d3a8', 'שביל מרוצף': '#dcbd9f', 'מדרכה': '#d6d2ca', 'שביל הליכה': '#eabc9a' } },
  Buildings: { fill: ['#d9cbb8', '#8f7b66', 0.95] },
  LightBuildings: { fill: ['#e8ddca', '#a8957c', 0.85], min: 15 },
  Construction: { fill: ['#f2d9ae', '#c08a3e', 0.7], min: 15 },
  TechStructures: { fill: ['#cfd3d6', '#737d85', 0.85], min: 15.5 },
  Groves: { fill: ['#8fb574', '#6f9a58', 0.45] },
  Footbridge: { line: ['#7d6a52', 1, 3], min: 15 },
  Planters: { line: ['#5f8f55', 0.8, 2], min: 16 },

  DirtRoads: { line: ['#a8825a', 1.1, 2.6] },
  PavedPaths: { line: ['#8a6446', 0.8, 1.9], min: 14 },
  WalkingPaths: { line: ['#bf7045', 0.9, 2, [3, 2]] },
  RoadEdges: { line: ['#7b8288', 0.8, 1.8] },
  Sidewalks: { line: ['#827b72', 0.7, 1.5], min: 15 },
  Curbstones: { line: ['#b3aea6', 0.3, 0.9], min: 17 },
  Stairs: { line: ['#6f5b88', 0.9, 1.8], min: 16 },
  RetainingWalls: { line: ['#8a7563', 0.5, 2], min: 14.5 },
  StoneFences: { line: ['#8f877b', 0.5, 1.8], min: 15 },
  Fences: { line: ['#6f7a83', 0.6, 1.3, [4, 2]], min: 14 },
  LiveFence: { line: ['#5f9a4c', 1, 4], min: 15 },
  Slopes: { line: ['#bd9a6e', 0.3, 0.9, [2, 2]], min: 16 },
  Ditches: { line: ['#5b97c9', 0.6, 1.8], min: 15 },
  Gates: { line: ['#c0504a', 1.2, 3], min: 14.5 },
  OverheadLines: { line: ['#8d77ad', 0.6, 1.2, [6, 3]], min: 14.5 },
  HighVoltage: { line: ['#c4453f', 1, 2, [8, 3]] },
  LowVoltage: { line: ['#d9913f', 0.8, 1.5, [6, 3]], min: 15 },

  TreeGroups: { dot: ['#5e9150', 3.5, 14, 0.55], min: 14.5, colors: { 'קבוצת עצים/ חורש': '#4a7d40', 'צמחיה נמוכה / גינה / שיחים': '#93bb6e', 'שטח חקלאי מעובד': '#c2a65a' } },
  SpotHeights: { dot: ['#6b6b6b', 1.3, 2.5, 0.9], min: 17 },
  Fountains: { dot: ['#3f9fc4', 3.5, 8, 1], min: 15 },
  Monuments: { dot: ['#9a5483', 3.5, 7, 1], min: 15 },
  StreetFurniture: { dot: ['#a07a4a', 2, 4.5, 1], min: 17 },
  LampPosts: { dot: ['#d3a31c', 2, 4.5, 1], min: 16.5 },
  PowerPoles: { dot: ['#a8473b', 2.5, 5, 1], min: 15 },
  Poles: { dot: ['#7a7a7a', 2, 4, 1], min: 16.5 },
  Hydrants: { dot: ['#cf4236', 3.5, 7, 1], min: 15 },
  Valves: { dot: ['#2d74ad', 2.5, 5, 1], min: 16 },
  DrainInlets: { dot: ['#3b8791', 2.5, 5, 1], min: 16.5 },
  GasTanks: { dot: ['#c46a2c', 3.5, 7, 1], min: 15 },
};

export const surveyStyle = (meta) => STYLE[/^RH2025_(\w+)$/.exec(meta?.name || '')?.[1]];

const zoomed = (z1, a, z2, b) => ['interpolate', ['linear'], ['zoom'], z1, a, z2, b];

// מוסיף את שכבות הציור של שכבת סקר, ומחזיר את המקרא שלה
export function addSurveyLayers(st, { add, sid, gt, field }) {
  const zr = st.min ? { minzoom: Math.max(12.5, st.min - 2) } : {};
  if (gt === 'esriGeometryPolygon') {
    const [fill, outline, opacity] = st.fill;
    const byType = st.colors && field ? ['match', ['to-string', ['get', field]], ...Object.entries(st.colors).flat(), fill] : fill;
    add({ id: `${sid}-fill`, type: 'fill', ...zr, paint: { 'fill-color': byType, 'fill-opacity': opacity } });
    add({ id: `${sid}-line`, type: 'line', ...zr, paint: { 'line-color': outline, 'line-width': zoomed(14, 0.5, 19, 1.4) } });
    return st.colors && field ? Object.entries(st.colors).map(([label, c]) => ({ label, color: c })) : [{ label: '', color: fill }];
  }
  if (gt === 'esriGeometryPolyline') {
    const [color, w14, w19, dash] = st.line;
    add({ id: `${sid}-line`, type: 'line', ...zr, layout: { 'line-cap': dash ? 'butt' : 'round', 'line-join': 'round' }, paint: { 'line-color': color, 'line-width': ['interpolate', ['linear'], ['zoom'], 12.5, Math.max(0.9, w14 * 0.9), 15, Math.max(1.1, w14 * 1.1), 19, w19], ...(dash ? { 'line-dasharray': dash } : {}) } });
    return [{ label: '', color }];
  }
  const [color, r16, r19, opacity] = st.dot;
  const byType = st.colors && field ? ['match', ['to-string', ['get', field]], ...Object.entries(st.colors).flat(), color] : color;
  add({ id: `${sid}-pt`, type: 'circle', ...zr, paint: { 'circle-color': byType, 'circle-opacity': opacity, 'circle-radius': zoomed(16, r16, 19, r19), 'circle-stroke-color': '#fff', 'circle-stroke-width': opacity < 1 || r16 < 2 ? 0 : 1 } });
  return st.colors && field ? Object.entries(st.colors).map(([label, c]) => ({ label, color: c })) : [{ label: '', color }];
}
