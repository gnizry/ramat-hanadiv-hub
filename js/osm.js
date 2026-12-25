// שכבות OpenStreetMap באזור רמת הנדיב, בקריאה ישירה מ-Overpass API (נתונים ברישיון ODbL).
const BOX = '32.52,34.89,32.61,35.00'; // דרום, מערב, צפון, מזרח
const URL_ = 'https://overpass-api.de/api/interpreter';

// לכל שכבה: מה מבקשים, ואיזו גאומטריה (כל שכבה היא מסוג אחד)
const KINDS = {
  roads: ['line', ['way["highway"~"^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|service|motorway_link|trunk_link|primary_link|secondary_link|tertiary_link)$"]']],
  paths: ['line', ['way["highway"~"^(path|footway|track|bridleway|cycleway|steps|pedestrian)$"]']],
  water: ['line', ['way["waterway"]']],
  power: ['line', ['way["power"~"^(line|minor_line)$"]']],
  buildings: ['polygon', ['way["building"]']],
  landuse: ['polygon', ['way["landuse"]', 'way["natural"~"^(wood|scrub|grassland|water|heath|sand|bare_rock)$"]', 'way["leisure"~"^(park|garden|nature_reserve|pitch|playground)$"]']],
  poi: ['point', ['nwr["amenity"]', 'nwr["tourism"]', 'nwr["shop"]']],
  historic: ['point', ['nwr["historic"]', 'nwr["natural"~"^(spring|cave_entrance|peak)$"]']],
  stops: ['point', ['node["highway"="bus_stop"]', 'nwr["railway"~"^(station|halt)$"]']],
};
const TAGS = ['highway', 'waterway', 'power', 'building', 'landuse', 'natural', 'leisure', 'amenity', 'tourism', 'shop', 'historic', 'railway'];

export async function osmFeatures(kind) {
  const [shape, selectors] = KINDS[kind] || [];
  if (!shape) throw new Error(`osm: ${kind}`);
  const query = `[out:json][timeout:60];(${selectors.map((s) => `${s}(${BOX});`).join('')});out ${shape === 'point' ? 'center' : 'geom'} 20000;`;
  const r = await fetch(URL_, { method: 'POST', body: new URLSearchParams({ data: query }), signal: AbortSignal.timeout(70000) });
  if (!r.ok) throw new Error(`Overpass ${r.status}`);
  return { type: 'FeatureCollection', features: toFeatures((await r.json()).elements || [], shape) };
}

export function toFeatures(elements, shape) {
  const out = [];
  for (const e of elements) {
    const tags = e.tags || {};
    let geometry;
    if (shape === 'point') {
      const p = e.type === 'node' ? e : e.center;
      if (p) geometry = { type: 'Point', coordinates: [p.lon, p.lat] };
    } else if (e.geometry?.length > 1) {
      const line = e.geometry.map((p) => [p.lon, p.lat]);
      if (shape === 'line') geometry = { type: 'LineString', coordinates: line };
      else if (line.length > 3 && String(line[0]) === String(line[line.length - 1])) geometry = { type: 'Polygon', coordinates: [line] };
    }
    if (!geometry) continue;
    const tag = TAGS.find((k) => tags[k]);
    out.push({ type: 'Feature', geometry, properties: { 'שם': tags['name:he'] || tags.name || '', 'שם באנגלית': tags['name:en'] || '', 'סוג': tag ? `${tag}: ${tags[tag]}` : '', 'מספר דרך': tags.ref || '', 'קישור ל-OSM': `https://www.openstreetmap.org/${e.type}/${e.id}` } });
  }
  return out;
}
