// צביעת אזורי הגנים לפי סוג השטח (שדה AreaType): צבעים טבעיים ומרקם עדין לכל סוג (דשא, חורשה, חניה וכו').
// base – צבע הרקע; kind – המרקם; inks – צבעי הסימנים שבמרקם.
export const GARDEN_FIELD = 'AreaType';
export const GARDEN = {
  'מדשאות': { base: '#a9d171', kind: 'grass', inks: ['#8fbd55', '#c0e08a'] },
  'שיחים': { base: '#6fa35c', kind: 'bush', inks: ['#5a8c4a', '#85b86c'] },
  'שיחים חסכנים': { base: '#b3bd87', kind: 'bush', inks: ['#99a670', '#c9cfa0'] },
  'עונתיים': { base: '#cfd99a', kind: 'flower', inks: ['#e0709a', '#f2b23a', '#8d6fc4', '#ffffff'] },
  'חורשה מושקת': { base: '#8db46b', kind: 'grove', inks: ['#739c55', '#a3c680'] },
  'חורשה': { base: '#a9b376', kind: 'grove', inks: ['#8f9a5e', '#bdc58c'] },
  'ללא צמחיה': { base: '#e3d3b2', kind: 'sand', inks: ['#d0bd96', '#efe3c8'] },
  'לא מושקה': { base: '#d9cf9f', kind: 'dry', inks: ['#bfb37c', '#e9e1b9'] },
  'שביל הליכה': { base: '#f4e9d0', kind: 'sand', inks: ['#e3d4b1', '#fbf4e4'] },
  'מדרכה': { base: '#dedbd4', kind: 'pave', inks: ['#cbc7be', '#e9e7e1'] },
  'מגרש חניה': { base: '#b7babd', kind: 'sand', inks: ['#a9acb0', '#c6c9cc'] },
};
const OTHER = { base: '#e6e3d6', kind: 'sand', inks: ['#d9d5c6', '#efece2'] };

const SIZE = 96; // פיקסלים; ב-pixelRatio 2 זה אריח של 48 פיקסלי מסך
function draw({ base, kind, inks }) {
  const cv = document.createElement('canvas'); cv.width = cv.height = SIZE;
  const g = cv.getContext('2d', { willReadFrequently: true });
  g.fillStyle = base; g.fillRect(0, 0, SIZE, SIZE);
  let seed = kind.length * 97 + base.charCodeAt(2);
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  // כל סימן מצויר גם מעבר לקצוות, כדי שהאריחים יתחברו ללא תפר
  const scatter = (n, paint) => {
    for (let i = 0; i < n; i++) {
      const x = rnd() * SIZE, y = rnd() * SIZE, ink = inks[Math.floor(rnd() * inks.length)], r = rnd();
      for (const dx of [-SIZE, 0, SIZE]) for (const dy of [-SIZE, 0, SIZE]) { g.fillStyle = g.strokeStyle = ink; paint(x + dx, y + dy, r); }
    }
  };
  const dot = (x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); };
  if (kind === 'grass') scatter(110, (x, y, r) => { g.lineWidth = 1.5; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r - 0.5) * 3, y - 4 - r * 3); g.stroke(); });
  else if (kind === 'bush') scatter(46, (x, y, r) => { dot(x, y, 3 + r * 3); dot(x + 4, y + 2, 2 + r * 2); });
  else if (kind === 'grove') scatter(20, (x, y, r) => dot(x, y, 6 + r * 6));
  else if (kind === 'flower') { scatter(40, (x, y, r) => { dot(x, y, 2 + r * 1.6); }); }
  else if (kind === 'dry') scatter(60, (x, y, r) => { g.lineWidth = 1.4; g.beginPath(); g.moveTo(x - 3, y - 2 - r * 2); g.lineTo(x, y); g.lineTo(x + 3, y - 3); g.stroke(); });
  else if (kind === 'pave') { g.strokeStyle = inks[0]; g.lineWidth = 1; for (let i = 0; i <= SIZE; i += 16) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, SIZE); g.moveTo(0, i); g.lineTo(SIZE, i); g.stroke(); } }
  else scatter(150, (x, y, r) => dot(x, y, 0.7 + r));
  return g.getImageData(0, 0, SIZE, SIZE);
}

// מוסיף למפה את המרקמים ומחזיר את ביטוי fill-pattern
export function gardenPattern(map) {
  const add = (id, style) => { if (!map.hasImage(id)) map.addImage(id, draw(style), { pixelRatio: 2 }); return id; };
  return ['match', ['to-string', ['get', GARDEN_FIELD]], ...Object.entries(GARDEN).flatMap(([name, s], i) => [name, add(`garden-${i}`, s)]), add('garden-other', OTHER)];
}
export function gardenSpec() {
  const uv = Object.keys(GARDEN);
  return { color: ['match', ['to-string', ['get', GARDEN_FIELD]], ...uv.flatMap((v) => [v, GARDEN[v].base]), OTHER.base], field: GARDEN_FIELD, uv, uvLabels: uv, uvColors: uv.map((v) => GARDEN[v].base) };
}
