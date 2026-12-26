// תלת-ממד בסייר הגן: תבליט קרקע, הטיה, ואותם דגמי עצים שבאטלס (mapgl-trees.js) לכל צמחי הגן.
import { initTrees, syncTrees, pickTree } from './mapgl-trees.js';

const DEM = { type: 'raster-dem', tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'], tileSize: 256, maxzoom: 15, encoding: 'terrarium', attribution: 'Terrain: Mapzen / AWS' };
const fc = (features) => ({ type: 'FeatureCollection', features });

export function createTrees3d(map, species) {
  // לכל צמח: שם וצורת חיים, שמהם נקבעים צורת הדגם וגודלו
  const LIFE = { bulb: 'bulb herb', herb: 'herb', climber: 'climber', succulent: 'succulent', shrub: 'shrub', palm: 'palm', tree: 'tree' };
  const features = species.flatMap((s) => s.spots.map((c) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: c },
    properties: { k: s.k, TaxonName: s.latin, TaxonName_Heb: s.a.TaxonName_Heb || '', Life_Form: LIFE[s.form] || s.a.Life_Form || '' } })));
  const layer = { geojson: fc(features), meta: { geometryType: 'esriGeometryPoint' }, ids: ['plants-pt'], opts: {}, base: '#2f7d4a' };
  let on = false;
  // mapgl-trees נכתב לאטלס; כאן נותנים לו "אטלס קטן" עם שכבה אחת
  initTrees({ map, getMode: () => (on ? '3d' : '2d'), mounted: new Set(['plants']), cache: new Map([['plants', layer]]), allLayers: [{ key: 'plants', model3d: 'auto' }], layerKey: (l) => l.key, colorFor: () => null });

  return {
    set(value) {
      on = value;
      if (on && !map.getSource('dem')) map.addSource('dem', DEM);
      map.setTerrain(on ? { source: 'dem', exaggeration: 1.2 } : null);
      syncTrees();
      map.easeTo({ pitch: on ? 58 : 0, bearing: on ? -20 : 0, zoom: on ? Math.max(map.getZoom(), 17.2) : map.getZoom(), duration: 900 });
    },
    // כשמסמנים צמחים (חיפוש, כרטיס, רשימה) מוצגים בתלת-ממד רק הדגמים שלהם
    only(list) {
      const keys = new Set(list.map((s) => s.k));
      layer.geojson = fc(keys.size ? features.filter((f) => keys.has(f.properties.k)) : features);
      if (on) syncTrees();
    },
    pick: (point) => (on ? pickTree(point)?.feature.properties.k : null),
  };
}
