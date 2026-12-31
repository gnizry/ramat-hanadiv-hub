// דגמי עצים תלת-ממדיים (דגמים פשוטים משלנו, מצוירים ב-three.js כשכבה מותאמת בתוך MapLibre).
// פעיל רק במצב 3D. לכל שכבת נקודות אפשר לבחור "סמל" (ctx.cache.get(key).opts.symbol3d):
//   off – סמל דו-ממדי רגיל, auto – דגם לפי מין העץ, או צורה אחת לכל הנקודות.
import { pinSymbol } from './icons.js';

export const SHAPES_HE = { off: 'סמל דו-ממדי', auto: 'דגם לפי מין', broad: 'עץ רחב', oak: 'אלון', pine: 'אורן', cypress: 'ברוש', palm: 'דקל קנרי', datepalm: 'תמר', fanpalm: 'דקל מניפה', dwarfpalm: 'דקל ננסי', olive: 'זית', shrub: 'שיח', ball: 'כדור על עמוד', column: 'עמודה',
  bench: 'ספסל', picnic: 'שולחן פיקניק', trash: 'פח אשפה', hydrant: 'הידרנט', tap: 'ברז מים', watertank: 'מגדל מים', tower: 'מגדל תצפית', gate: 'שער', ruins: 'עמודים עתיקים', cairn: 'גלעד אבנים', beehive: 'כוורת', trailcam: 'מצלמת שביל',
  flower: 'פרח', mushroom: 'פטריה', cactus: 'צבר', grass: 'עשב',
  deer: 'צבי', cow: 'פרה', bird: 'ציפור', butterfly: 'פרפר', bee: 'דבורה', person: 'אדם', car: 'רכב', bus: 'אוטובוס', bike: 'אופניים', tractor: 'טרקטור', lamp: 'פנס', fence: 'גדר', bridge: 'גשר', well: 'באר', fountain: 'מזרקה', windmill: 'טחנת רוח', antenna: 'אנטנה', campfire: 'מדורה', pergola: 'פרגולה', kiosk: 'קיוסק', statue: 'פסל', obelisk: 'אובליסק', barrel: 'חבית', logs: 'בולי עץ', stump: 'גדם', ladder: 'סולם', umbrella: 'שמשייה', solar: 'לוח סולרי', weather: 'תחנה מטאורולוגית', board: 'לוח הסבר', cone3: 'קונוס תנועה', lookout: 'מצפה', hay: 'חבילת קש', snag: 'עץ מת',
  icon: 'סמל השכבה על עמוד', pin: 'סיכת מפה', flag: 'דגל', sign: 'שלט', cone: 'קונוס', pyramid: 'פירמידה', cube: 'קובייה', diamond: 'יהלום', drop: 'טיפה', rock: 'סלע', house: 'בית', tent: 'אוהל' };
export const PLANT_SHAPES = ['broad', 'oak', 'pine', 'cypress', 'palm', 'datepalm', 'fanpalm', 'dwarfpalm', 'olive', 'shrub', 'cactus', 'grass'];
const PALMS = ['palm', 'datepalm', 'fanpalm', 'dwarfpalm'];
// דגמים שאינם צמחים: צבועים בצבע השכבה, בגודל אחיד. FACING – פונים תמיד אל הצופה
// חפצים ודגמים נוספים, בנויים מגופים פשוטים (OBJECTS – כולל צמחים שאינם מכרטיסי עלים)
const OBJECTS = ['bench', 'picnic', 'trash', 'hydrant', 'tap', 'watertank', 'tower', 'gate', 'ruins', 'cairn', 'beehive', 'trailcam', 'flower', 'mushroom', 'cactus', 'grass',
  'deer', 'cow', 'bird', 'butterfly', 'bee', 'person', 'car', 'bus', 'bike', 'tractor', 'lamp', 'fence', 'bridge', 'well', 'fountain', 'windmill', 'antenna', 'campfire', 'pergola', 'kiosk', 'statue', 'obelisk', 'barrel', 'logs', 'stump', 'ladder', 'umbrella', 'solar', 'weather', 'board', 'cone3', 'lookout', 'hay', 'snag'];
// צבע החלק הקבוע בדגם (רגליים, גזע, עמוד)
const BASE_COLOR = { bench: '#4a5a60', picnic: '#5b4632', flower: '#4f7d3a', mushroom: '#e9dfc8', cactus: '#b7486a', grass: '#8a7a4a', cairn: '#8d877c', ruins: '#b8ab8e', beehive: '#5b4632', tower: '#7a5a3c',
  deer: '#7a5a3c', cow: '#4a3b30', bird: '#6b4f36', butterfly: '#3a3a3a', bee: '#33302a', person: '#3f4a52', car: '#33363a', bus: '#33363a', bike: '#33363a', tractor: '#2b2b2b', lamp: '#4a5a60', fence: '#6b4f36', bridge: '#8d877c', well: '#6b4f36', fountain: '#b3ab9d', windmill: '#8d877c', antenna: '#9aa6ad', campfire: '#6b4f36', pergola: '#6b4f36', kiosk: '#d8cba9', statue: '#d8cba9', obelisk: '#8d877c', barrel: '#3f3a36', logs: '#6b4f36', stump: '#6b4f36', ladder: '#6b4f36', umbrella: '#8d877c', solar: '#9aa6ad', weather: '#8d877c', board: '#6b4f36', cone3: '#33363a', lookout: '#8d877c', hay: '#a9713d', snag: '#6b5a48' };
const MARKS = ['deer', 'cow', 'bird', 'butterfly', 'bee', 'person', 'car', 'bus', 'bike', 'tractor', 'lamp', 'fence', 'bridge', 'well', 'fountain', 'windmill', 'antenna', 'campfire', 'pergola', 'kiosk', 'statue', 'obelisk', 'barrel', 'logs', 'stump', 'ladder', 'umbrella', 'solar', 'weather', 'board', 'cone3', 'lookout', 'hay', 'snag', 'bench', 'picnic', 'trash', 'hydrant', 'tap', 'watertank', 'tower', 'gate', 'ruins', 'cairn', 'beehive', 'trailcam', 'flower', 'mushroom', 'ball', 'column', 'icon', 'pin', 'flag', 'sign', 'cone', 'pyramid', 'cube', 'diamond', 'drop', 'rock', 'house', 'tent'];
const FACING = ['icon', 'flag', 'sign'];

// גובה וקוטר צמרת במטרים, צבע צמרת
const SHAPE = {
  broad: { h: 6, d: 4.2, c: '#5f9a45' }, oak: { h: 6, d: 5.5, c: '#4c7a37' }, pine: { h: 9, d: 5, c: '#3d7d55' },
  cypress: { h: 10, d: 1.8, c: '#4b7d55' },
  palm: { h: 9, d: 6, c: '#5c8a3a' }, datepalm: { h: 11, d: 4.8, c: '#86996c' }, fanpalm: { h: 10, d: 3.4, c: '#86a544' }, dwarfpalm: { h: 2.6, d: 2.8, c: '#739457' }, olive: { h: 4, d: 4, c: '#93a577' },
  shrub: { h: 1.8, d: 2.1, c: '#72a356' }, ball: { h: 8, d: 4, c: '#0e7c86' }, column: { h: 10, d: 2.5, c: '#0e7c86' },
  bench: { h: 1.6, d: 3, c: '#a9713d' }, picnic: { h: 1.5, d: 3.2, c: '#a9713d' }, trash: { h: 2, d: 1.3, c: '#3f7d4a' }, hydrant: { h: 2.2, d: 1.5, c: '#d2392f' }, tap: { h: 2.2, d: 1.6, c: '#2f7fc1' },
  watertank: { h: 9, d: 5, c: '#9fb4c0' }, tower: { h: 12, d: 5, c: '#a9713d' }, gate: { h: 3.5, d: 5, c: '#6b4f36' }, ruins: { h: 6, d: 5, c: '#d8cba9' }, cairn: { h: 2.4, d: 2.2, c: '#b3ab9d' }, beehive: { h: 2.2, d: 2, c: '#e0b23c' }, trailcam: { h: 3, d: 1.4, c: '#56663f' },
  flower: { h: 2.6, d: 2, c: '#d0508f' }, mushroom: { h: 2.2, d: 2.4, c: '#c4452f' }, cactus: { h: 3, d: 2.6, c: '#5f8f4e' }, grass: { h: 1.4, d: 1.8, c: '#93a94f' },
  deer: { h: 4, d: 3.2, c: '#b98a57' }, cow: { h: 3.6, d: 3.6, c: '#8d6a4f' }, bird: { h: 3.2, d: 2.8, c: '#3f7fc1' }, butterfly: { h: 3.6, d: 3.4, c: '#e8702a' }, bee: { h: 3.2, d: 2.8, c: '#f2b51d' }, person: { h: 4, d: 1.8, c: '#2f7fc1' }, car: { h: 2.4, d: 4.6, c: '#c0392b' }, bus: { h: 3.4, d: 6, c: '#e8a33d' }, bike: { h: 2.4, d: 3.4, c: '#2f8f4e' }, tractor: { h: 3.4, d: 4.4, c: '#2f8f4e' }, lamp: { h: 7, d: 1.8, c: '#ffd867' }, fence: { h: 2, d: 4, c: '#a9713d' }, bridge: { h: 2.6, d: 6, c: '#a9713d' }, well: { h: 3.6, d: 3, c: '#b3ab9d' }, fountain: { h: 3, d: 4, c: '#5fb0e0' }, windmill: { h: 12, d: 6, c: '#e9e4d8' }, antenna: { h: 14, d: 3, c: '#d2392f' }, campfire: { h: 2.2, d: 2.6, c: '#f08c00' }, pergola: { h: 4, d: 5, c: '#a9713d' }, kiosk: { h: 4.2, d: 4, c: '#2f9a9a' }, statue: { h: 6, d: 2.6, c: '#9aa6ad' }, obelisk: { h: 9, d: 2.2, c: '#d8cba9' }, barrel: { h: 2.2, d: 2, c: '#8d5a35' }, logs: { h: 1.6, d: 3.4, c: '#9a6b3f' }, stump: { h: 1.4, d: 2, c: '#b08456' }, ladder: { h: 4.5, d: 1.6, c: '#a9713d' }, umbrella: { h: 3.6, d: 4, c: '#d0508f' }, solar: { h: 2.6, d: 4, c: '#2b4d8f' }, weather: { h: 8, d: 2.6, c: '#e9e4d8' }, board: { h: 3, d: 3, c: '#2f6f8f' }, cone3: { h: 2.4, d: 1.8, c: '#e8590c' }, lookout: { h: 4, d: 5, c: '#b3ab9d' }, hay: { h: 2, d: 2.6, c: '#d9b44a' }, snag: { h: 6, d: 4, c: '#8d7a66' },
  icon: { h: 9, d: 4.5 }, pin: { h: 7, d: 3.6 }, flag: { h: 8, d: 4.5 }, sign: { h: 5, d: 4 }, cone: { h: 5, d: 3.5 }, pyramid: { h: 5, d: 4.5 },
  cube: { h: 3.5, d: 3.5 }, diamond: { h: 7, d: 3 }, drop: { h: 6, d: 3.4 }, rock: { h: 2.2, d: 4 }, house: { h: 5.5, d: 5 }, tent: { h: 3.5, d: 5 },
};
// זיהוי צורה לפי שם המין (עברית / לטינית). הסדר חשוב
const RULES = [
  ['datepalm', /תמר מצוי|phoenix dactylifera/i],
  ['dwarfpalm', /כמרופס|chamaerops/i],
  ['fanpalm', /ושינגטוניה|וושינגטוניה|דרקונית|washingtonia|dracaena|brahea|sabal|livistona|trachycarpus/i],
  ['palm', /דקל|(^|\s)תמר(\s|$)|phoenix|butia|palm/i],
  ['cypress', /ברוש|תוי?ה|ערער|cupressus|juniperus|thuja|calocedrus/i],
  ['pine', /אורן|ארז|ארוקריה|pinus|cedrus|araucaria|podocarpus|מחטני/i],
  ['olive', /(^|[\s,])זית|olea/i],
  ['oak', /אלון|חרוב|(^|[\s,])אלה(?=[\s,]|$)|פיקוס|שקמה|quercus|pistacia|ceratonia|ficus/i],
];
const SPECIES_FIELDS = /^(TreeSpeciesHeb|TreeNameHeb|TaxonName|TaxonName_Heb|Genus|Species|TreeTypeHeb|TreeOtherSpecies)$/i;
export const hasSpecies = (meta) => (meta?.fields || []).some((f) => /^(TreeSpeciesHeb|TreeNameHeb|TaxonName)$/i.test(f.name));

// ברירת מחדל: שכבות עצים (לפי שדה מין, אייקון עץ, או model3d ב-config)
export function defaultSymbol(cfg, L) {
  if (cfg.model3d === false || L.meta?.geometryType !== 'esriGeometryPoint') return 'off';
  if (typeof cfg.model3d === 'string') return cfg.model3d;
  return cfg.model3d || hasSpecies(L.meta) || cfg.icon === 'tree' || cfg.icon === 'pine' ? 'auto' : 'off';
}
export const symbolOf = (cfg, L) => L.opts?.symbol3d || defaultSymbol(cfg, L);

const num = (v) => { const n = parseFloat(v); return Number.isFinite(n) && n > 0 ? n : null; };
// מאפיינים של עץ בודד: צורה, גובה, קוטר וצבע
function treeOf(props, mode, cfg, measured) {
  let text = '';
  for (const k in props) if (SPECIES_FIELDS.test(k) && props[k]) text += ` ${props[k]}`;
  let shape = mode;
  const life = String(props.Life_Form || '');
  if (mode === 'auto') {
    shape = RULES.find(([, re]) => re.test(text))?.[0];
    // במרכז הצמחים יש גם שיחים ועשבוניים
    if (/shrub|herb|perennial|annual|climber|succulent|bulb|grass|ground/i.test(life) && !/tree|palm/i.test(life)) shape = 'shrub';
    shape ||= cfg.icon === 'pine' ? 'pine' : 'broad';
  }
  const s = SHAPE[shape] || SHAPE.broad;
  let { h, d } = s;
  if (shape === 'shrub' && !/shrub/i.test(life) && life) { h = 0.7; d = 0.9; }
  if (/shrub\s*-\s*tree/i.test(life)) { h *= 0.6; d *= 0.6; }
  // גובה וקוטר מהנתונים, אם יש
  const th = String(props.TreeHeight ?? props.Height ?? '');
  if (/לא ידוע/.test(th) || !th) { /* ברירת מחדל */ } else if (/מאוד/.test(th)) h = 18; else if (/גבוה/.test(th)) h = 14; else if (/בינוני/.test(th)) h = 9.5; else if (/נמוך/.test(th)) h = 5;
  else if (num(th)) h = Math.min(30, num(th) > 40 ? num(th) / 100 : num(th)); // בניטור אלונים הגובה בס"מ
  if (measured) { // גובה מדוד (cfg.heights): גם רוחב הצמרת משתנה איתו, במתינות
    d *= Math.min(1.4, Math.max(0.7, Math.sqrt(measured / h)));
    h = Math.min(30, measured);
  }
  const cd = String(props.TreeCanopyDiameter ?? '');
  if (/רחב מאוד/.test(cd)) d = 14; else if (/רחב/.test(cd)) d = 10; else if (/בינוני/.test(cd)) d = 6.5; else if (/צר/.test(cd)) d = shape === 'cypress' ? 2 : 4;
  let color = s.c;
  // זנים של ברוש: אריזוני רחב וכחלחל, ברוש הבכות בהיר, והברוש האופקי רחב
  if (shape === 'cypress' && mode === 'auto') {
    if (/arizonica|אריזוני/i.test(text)) { d = 3.6; h = 8; color = '#64817a'; }
    else if (/funebris|בכות/i.test(text)) { d = 3.6; h = 8; color = '#557a48'; }
    else if (/horizontalis|אופקי/i.test(text)) { d = 4.5; }
  }
  if (MARKS.includes(shape)) return { shape, h: s.h, d: s.d, color: s.c };
  return { shape, h, d, color };
}

// דגמים נוספים: [חלק בצבע קבוע, חלק בצבע השכבה], בקופסה של קוטר 1 וגובה 1
const legs = (box, xs, ys, h) => xs.flatMap((x) => ys.map((y) => box(0.06, 0.06, h, x, y, h / 2)));
const wheel = (cyl, r, x, y, z) => cyl(r, r, 0.06, 0, 0, -0.03, 14).rotateX(Math.PI / 2).translate(x, y, z);
const MODELS = {
  deer: ({ box, ball, cyl }) => [[...legs(box, [-0.22, 0.2], [-0.08, 0.08], 0.42), box(0.03, 0.03, 0.2, 0.36, -0.07, 0.9), box(0.03, 0.03, 0.2, 0.36, 0.07, 0.9)], [ball(0.3, 0, 0, 0.53, 0.55).scale(1.1, 0.6, 1), box(0.12, 0.12, 0.3, 0.3, 0, 0.66), ball(0.11, 0.38, 0, 0.8, 0.9)]],
  cow: ({ box, ball }) => [[...legs(box, [-0.26, 0.24], [-0.12, 0.12], 0.36), box(0.04, 0.04, 0.12, 0.42, -0.1, 0.86), box(0.04, 0.04, 0.12, 0.42, 0.1, 0.86)], [box(0.72, 0.34, 0.36, -0.02, 0, 0.54), box(0.22, 0.22, 0.24, 0.42, 0, 0.7)]],
  bird: ({ box, ball, cyl }) => [[cyl(0.03, 0.03, 0.45, 0, 0, 0, 6), box(0.16, 0.06, 0.05, 0.46, 0, 0.72)], [ball(0.24, 0, 0, 0.64, 0.8).scale(1.2, 0.7, 1), ball(0.14, 0.26, 0, 0.78, 1), box(0.34, 0.08, 0.05, -0.36, 0, 0.6), box(0.3, 0.5, 0.04, -0.04, 0, 0.72)]],
  butterfly: ({ box, ball, cyl }) => [[cyl(0.03, 0.03, 0.4, 0, 0, 0, 6), box(0.09, 0.09, 0.5, 0, 0, 0.65)], [[-0.27, 0.78, 0.24], [0.27, 0.78, 0.24], [-0.2, 0.52, 0.17], [0.2, 0.52, 0.17]].map(([x, z, r]) => ball(r, x, 0, z, 1).scale(1, 0.18, 1))],
  bee: ({ box, ball, cyl }) => [[cyl(0.03, 0.03, 0.4, 0, 0, 0, 6), box(0.07, 0.35, 0.28, -0.06, 0, 0.62), box(0.07, 0.35, 0.28, 0.12, 0, 0.62)], [ball(0.26, 0, 0, 0.62, 0.7).scale(1.3, 0.7, 1), ball(0.14, 0.38, 0, 0.66, 1), ball(0.18, -0.08, -0.16, 0.9, 0.4), ball(0.18, -0.08, 0.16, 0.9, 0.4)]],
  person: ({ box, ball }) => [[box(0.2, 0.2, 0.4, -0.13, 0, 0.2), box(0.2, 0.2, 0.4, 0.13, 0, 0.2)], [box(0.5, 0.26, 0.36, 0, 0, 0.58), box(0.12, 0.14, 0.34, -0.34, 0, 0.58), box(0.12, 0.14, 0.34, 0.34, 0, 0.58), ball(0.22, 0, 0, 0.89, 0.55)]],
  car: ({ box, cyl }) => [[...[-0.3, 0.3].flatMap((x) => [-0.22, 0.22].map((y) => wheel(cyl, 0.11, x, y, 0.2)))], [box(0.96, 0.44, 0.34, 0, 0, 0.42), box(0.52, 0.42, 0.34, -0.05, 0, 0.76)]],
  bus: ({ box, cyl }) => [[...[-0.32, 0.32].flatMap((x) => [-0.17, 0.17].map((y) => wheel(cyl, 0.09, x, y, 0.15))), box(0.86, 0.35, 0.24, 0, 0, 0.68)], [box(1, 0.33, 0.36, 0, 0, 0.36), box(1, 0.33, 0.14, 0, 0, 0.9)]],
  bike: ({ box, cyl }) => [[wheel(cyl, 0.24, -0.28, 0, 0.3), wheel(cyl, 0.24, 0.28, 0, 0.3)], [box(0.56, 0.05, 0.08, 0, 0, 0.42), box(0.06, 0.05, 0.42, -0.14, 0, 0.6), box(0.06, 0.05, 0.5, 0.24, 0, 0.62), box(0.16, 0.08, 0.07, -0.14, 0, 0.84), box(0.06, 0.34, 0.06, 0.24, 0, 0.9)]],
  tractor: ({ box, cyl }) => [[...[-0.24, 0.24].map((y) => wheel(cyl, 0.22, -0.24, y, 0.26)), ...[-0.2, 0.2].map((y) => wheel(cyl, 0.12, 0.3, y, 0.16)), box(0.05, 0.05, 0.26, 0.28, 0, 0.82)], [box(0.66, 0.3, 0.26, 0.12, 0, 0.45), box(0.34, 0.34, 0.34, -0.2, 0, 0.74), box(0.42, 0.42, 0.06, -0.2, 0, 0.95)]],
  lamp: ({ cyl, ball, box }) => [[cyl(0.2, 0.12, 0.05, 0, 0, 0), cyl(0.06, 0.04, 0.82, 0, 0, 0.04, 8), cyl(0.3, 0.05, 0.05, 0, 0, 0.95)], [ball(0.24, 0, 0, 0.89, 0.3)]],
  fence: ({ box }) => [[box(1, 0.04, 0.09, 0, 0, 0.4), box(1, 0.04, 0.09, 0, 0, 0.72)], [-0.46, -0.23, 0, 0.23, 0.46].map((x) => box(0.07, 0.07, 1, x, 0, 0.5))],
  bridge: ({ box }) => [[box(0.12, 0.34, 0.5, -0.38, 0, 0.25), box(0.12, 0.34, 0.5, 0.38, 0, 0.25)], [box(1, 0.36, 0.14, 0, 0, 0.57), ...[-0.16, 0.16].flatMap((y) => [box(1, 0.02, 0.06, 0, y, 0.95), ...[-0.45, -0.15, 0.15, 0.45].map((x) => box(0.03, 0.02, 0.3, x, y, 0.78))])]],
  well: ({ cyl, box, up }) => [[box(0.06, 0.06, 0.5, -0.36, 0, 0.6), box(0.06, 0.06, 0.5, 0.36, 0, 0.6), cyl(0.56, 0.02, 0.2, 0, 0, 0.8, 4)], [cyl(0.42, 0.42, 0.38, 0, 0, 0, 14)]],
  fountain: ({ cyl, ball }) => [[cyl(0.5, 0.46, 0.2, 0, 0, 0, 18), cyl(0.08, 0.08, 0.5, 0, 0, 0.2, 8), cyl(0.14, 0.26, 0.08, 0, 0, 0.62, 14)], [cyl(0.44, 0.44, 0.03, 0, 0, 0.2, 18), ball(0.1, 0, 0, 0.86, 1.4), ...[0, 1, 2, 3, 4, 5].map((i) => ball(0.05, Math.cos(i * 1.047) * 0.28, Math.sin(i * 1.047) * 0.28, 0.5, 2.4))]],
  windmill: ({ cyl, box }) => [[cyl(0.22, 0.12, 0.66, 0, 0, 0, 10), box(0.1, 0.12, 0.08, 0, -0.14, 0.68)], [0, 1, 2, 3].map((i) => box(0.09, 0.03, 0.34, 0, 0, 0.17).rotateY(i * Math.PI / 2 + 0.5).translate(0, -0.2, 0.68))],
  antenna: ({ box, cyl, ball }) => [[...[-1, 1].flatMap((i) => [-1, 1].map((j) => cyl(0.03, 0.02, 0.8, i * 0.18, j * 0.18, 0, 5))), ...[0.2, 0.45, 0.7].flatMap((z) => [box(0.4, 0.02, 0.015, 0, -0.18, z), box(0.4, 0.02, 0.015, 0, 0.18, z), box(0.02, 0.4, 0.015, -0.18, 0, z), box(0.02, 0.4, 0.015, 0.18, 0, z)])], [cyl(0.05, 0.02, 0.2, 0, 0, 0.8, 8), ball(0.1, 0, 0, 0.99, 0.3), box(0.34, 0.34, 0.03, 0, 0, 0.8)]],
  campfire: ({ box, cyl }) => [[0, 1, 2].map((i) => box(0.9, 0.11, 0.12, 0, 0, 0.07 + i * 0.03).rotateZ(i * 1.047)), [cyl(0.28, 0.01, 0.8, 0, 0, 0.14, 8), cyl(0.15, 0.01, 0.6, 0.18, 0.08, 0.12, 6), cyl(0.14, 0.01, 0.5, -0.16, -0.1, 0.12, 6)]],
  pergola: ({ box }) => [[...[-0.42, 0.42].flatMap((x) => [-0.3, 0.3].map((y) => box(0.07, 0.07, 0.86, x, y, 0.43))), box(1, 0.06, 0.07, 0, -0.3, 0.9), box(1, 0.06, 0.07, 0, 0.3, 0.9)], [-0.42, -0.21, 0, 0.21, 0.42].map((x) => box(0.08, 0.78, 0.07, x, 0, 0.965))],
  kiosk: ({ box, cyl }) => [[box(0.7, 0.6, 0.66, 0, 0, 0.33), box(0.5, 0.06, 0.04, 0, -0.33, 0.4)], [cyl(0.62, 0.05, 0.3, 0, 0, 0.7, 4).rotateZ(Math.PI / 4)]],
  statue: ({ box, ball }) => [[box(0.72, 0.72, 0.08, 0, 0, 0.04), box(0.46, 0.46, 0.34, 0, 0, 0.25)], [box(0.28, 0.2, 0.32, 0, 0, 0.6), ball(0.16, 0, 0, 0.87, 0.6), box(0.08, 0.08, 0.3, 0.2, 0, 0.74)]],
  obelisk: ({ box, cyl }) => [[box(0.9, 0.9, 0.06, 0, 0, 0.03), box(0.6, 0.6, 0.08, 0, 0, 0.1)], [cyl(0.3, 0.17, 0.74, 0, 0, 0.14, 4).rotateZ(Math.PI / 4), cyl(0.17, 0.001, 0.12, 0, 0, 0.88, 4).rotateZ(Math.PI / 4)]],
  barrel: ({ cyl }) => [[cyl(0.46, 0.46, 0.06, 0, 0, 0.16, 16), cyl(0.46, 0.46, 0.06, 0, 0, 0.78, 16)], [cyl(0.36, 0.46, 0.5, 0, 0, 0, 16), cyl(0.46, 0.36, 0.5, 0, 0, 0.5, 16)]],
  logs: ({ cyl }) => { const log = (y, z) => cyl(0.16, 0.16, 0.96, 0, 0, -0.48, 10).rotateY(Math.PI / 2).scale(1, 1, 2).translate(0, y, z); return [[log(0, 0.72)], [log(-0.18, 0.3), log(0.18, 0.3)]]; },
  stump: ({ cyl }) => [[cyl(0.48, 0.34, 0.3, 0, 0, 0, 9), cyl(0.33, 0.3, 0.6, 0, 0, 0.26, 9)], [cyl(0.29, 0.29, 0.08, 0, 0, 0.86, 12)]],
  ladder: ({ box }) => [[box(0.07, 0.07, 1, -0.26, 0, 0.5), box(0.07, 0.07, 1, 0.26, 0, 0.5)], [1, 2, 3, 4, 5, 6].map((i) => box(0.52, 0.09, 0.035, 0, 0, i * 0.145))],
  umbrella: ({ cyl, box }) => [[cyl(0.22, 0.2, 0.05, 0, 0, 0), cyl(0.03, 0.03, 0.82, 0, 0, 0.04, 6)], [cyl(0.5, 0.02, 0.24, 0, 0, 0.74, 14)]],
  solar: ({ box, cyl }) => [[cyl(0.04, 0.04, 0.55, -0.25, 0, 0, 6), cyl(0.04, 0.04, 0.55, 0.25, 0, 0, 6)], [box(0.92, 0.62, 0.05, 0, 0, 0).rotateX(0.55).translate(0, 0, 0.66)]],
  weather: ({ cyl, box, ball }) => [[cyl(0.05, 0.04, 0.95, 0, 0, 0, 8), box(0.8, 0.04, 0.012, 0, 0, 0.92), box(0.3, 0.2, 0.14, 0.14, 0, 0.45)], [...[-0.38, 0.38].map((x) => ball(0.11, x, 0, 0.94, 0.4)), box(0.26, 0.05, 0.08, 0, 0.14, 0.99), cyl(0.2, 0.2, 0.1, 0, 0, 0.66, 12)]],
  board: ({ box }) => [[box(0.07, 0.07, 0.6, -0.36, 0, 0.3), box(0.07, 0.07, 0.6, 0.36, 0, 0.3), box(0.96, 0.1, 0.05, 0, 0, 0.99)], [box(0.9, 0.06, 0.46, 0, 0, 0.73)]],
  cone3: ({ cyl, box }) => [[box(0.92, 0.92, 0.08, 0, 0, 0.04), cyl(0.21, 0.16, 0.16, 0, 0, 0.42, 14)], [cyl(0.34, 0.21, 0.34, 0, 0, 0.08, 14), cyl(0.16, 0.04, 0.42, 0, 0, 0.58, 14)]],
  lookout: ({ cyl, box }) => [[cyl(0.34, 0.3, 0.55, 0, 0, 0, 10)], [cyl(0.5, 0.5, 0.1, 0, 0, 0.55, 14), ...Array.from({ length: 10 }, (_, i) => box(0.035, 0.035, 0.3, Math.cos(i * 0.628) * 0.46, Math.sin(i * 0.628) * 0.46, 0.8)), cyl(0.03, 0.03, 0.34, 0, 0, 0.65, 6), box(0.3, 0.1, 0.08, 0.08, 0, 0.99)]],
  hay: ({ cyl, box }) => [[box(0.05, 0.64, 0.98, -0.22, 0, 0.5), box(0.05, 0.64, 0.98, 0.22, 0, 0.5)], [box(0.96, 0.6, 0.92, 0, 0, 0.48)]],
  snag: ({ cyl, box }) => [[cyl(0.11, 0.06, 0.6, 0, 0, 0, 8)], [cyl(0.06, 0.02, 0.45, 0, 0, 0.55, 6), cyl(0.04, 0.012, 0.42, 0, 0, 0, 5).rotateY(0.9).translate(0, 0, 0.42), cyl(0.04, 0.012, 0.36, 0, 0, 0, 5).rotateY(-0.8).translate(0, 0, 0.55), cyl(0.03, 0.01, 0.28, 0, 0, 0, 5).rotateX(0.8).translate(0, 0, 0.36)]],
};

// --- ציור ------------------------------------------------------------------------------------
let THREE, ctx, layer, sets = [], gen = 0, last = null, origin = null;
const LAYER_ID = 'rh-trees';

// צורות בגודל יחידה: גובה 1, קוטר צמרת 1, ציר Z למעלה.
// כל עץ: גזע עם ענפים, "ליבה" כהה ועלווה של כרטיסי עלים (תמונה שקופה), וצל רך על הקרקע.
const geoCache = new Map();
function geometries(shape) {
  if (!geoCache.has(shape)) geoCache.set(shape, buildShape(shape));
  const g = geoCache.get(shape);
  return { trunk: g.trunk.clone(), core: g.core?.clone(), leaves: g.leaves?.clone() };
}
function buildShape(shape) {
  let seed = [...shape].reduce((n, c) => n * 31 + c.charCodeAt(0), 7) % 2147483646 || 1;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const aspect = SHAPE[shape].h / SHAPE[shape].d; // הצורה נמתחת לגובה: מקטינים את ציר Z של הכרטיסים בהתאם
  const up = (g) => g.rotateX(Math.PI / 2);
  const merge = (list, names = ['position', 'normal']) => {
    const parts = list.map((g) => (g.index ? g.toNonIndexed() : g));
    const out = new THREE.BufferGeometry();
    for (const a of names) {
      const arr = new Float32Array(parts.reduce((n, g) => n + g.attributes[a].array.length, 0));
      let o = 0; parts.forEach((g) => { arr.set(g.attributes[a].array, o); o += g.attributes[a].array.length; });
      out.setAttribute(a, new THREE.BufferAttribute(arr, 3));
    }
    return out;
  };
  // ענף/גזע בין שתי נקודות, מתחדד
  const limb = (from, to, r0, r1) => {
    const d = new THREE.Vector3(...to).sub(new THREE.Vector3(...from)), len = d.length();
    const g = new THREE.CylinderGeometry(r1, r0, len, 6, 1, true).translate(0, len / 2, 0);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
    return g.translate(...from);
  };
  // צבע לקודקודים: בהיר למעלה ובחוץ, כהה למטה ובפנים
  const shade = (geo, z0, z1, lo, hi) => {
    const pos = geo.attributes.position, col = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) { const k = lo + (hi - lo) * Math.max(0, Math.min(1, (pos.getZ(i) - z0) / (z1 - z0 || 1))); col.set([k, k, k], i * 3); }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return geo;
  };

  // גושי עלווה: [x, y, z, חצי-רוחב, חצי-גובה, מספר כרטיסים, גודל כרטיס]
  let clumps = [], trunk = [];
  const spread = (n, r, z, rr, hr, cards, size) => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2 + rnd() * 0.7, k = r * (0.75 + rnd() * 0.4); return [Math.cos(a) * k, Math.sin(a) * k, z + (rnd() - 0.5) * 0.12, rr * (0.8 + rnd() * 0.4), hr * (0.8 + rnd() * 0.4), cards, size]; });
  // רדיוס הברוש לפי הגובה: מתרחב מהבסיס ומתחדד לחוד
  const spindle = (z) => 0.48 * Math.min(1, 0.55 + z * 3) * (1 - z ** 2.4) ** 0.85 + 0.015;
  if (shape === 'cypress') {
    trunk = [limb([0, 0, 0], [0, 0, 0.1], 0.08, 0.06)];
  } else if (PALMS.includes(shape)) {
    // גזע מטבעות-מטבעות: טבעות שמתרחבות כלפי מעלה (צלקות העלים), בסיבוב לסירוגין
    const rings = (x, y, z0, z1, n, r0, r1, flare) => Array.from({ length: n }, (_, i) => {
      const k = i / n, r = r0 + (r1 - r0) * k, hh = (z1 - z0) / n;
      return up(new THREE.CylinderGeometry(r * (1 + flare), r * 0.9, hh * 1.08, 8, 1, true)).rotateZ((i % 2) * Math.PI / 8).translate(x, y, z0 + hh * (i + 0.5));
    }).concat(limb([x, y, z0], [x, y, z1], r0 * 0.9, r1 * 0.9));
    if (shape === 'palm') { // קנרי: גזע עבה ומתחתיו לצמרת "אננס" של בסיסי עלים
      trunk = [...rings(0, 0, 0, 0.6, 18, 0.062, 0.052, 0.16), ...rings(0, 0, 0.6, 0.66, 2, 0.065, 0.1, 0.3), ...rings(0, 0, 0.66, 0.74, 3, 0.105, 0.062, 0.3)];
    } else if (shape === 'datepalm') {
      trunk = rings(0, 0, 0, 0.77, 24, 0.052, 0.045, 0.35);
    } else if (shape === 'fanpalm') {
      trunk = rings(0, 0, 0, 0.83, 22, 0.055, 0.042, 0.08);
    } else {
      trunk = [...rings(0, 0, 0, 0.5, 6, 0.07, 0.055, 0.25), ...rings(0.2, 0.08, 0, 0.28, 4, 0.06, 0.05, 0.25), ...rings(-0.16, -0.12, 0, 0.34, 4, 0.06, 0.05, 0.25)];
    }
  } else if (shape === 'pine') {
    trunk = [limb([0, 0, 0], [0.03, 0, 0.55], 0.06, 0.04), limb([0.03, 0, 0.55], [0.2, 0.1, 0.77], 0.035, 0.015), limb([0.03, 0, 0.5], [-0.22, -0.1, 0.7], 0.035, 0.015), limb([0.03, 0, 0.55], [0, 0, 0.84], 0.035, 0.015)];
    clumps = [[0, 0, 0.86, 0.34, 0.1, 30, 0.26], ...spread(5, 0.3, 0.76, 0.22, 0.08, 18, 0.24), ...spread(3, 0.22, 0.65, 0.16, 0.06, 10, 0.2)];
  } else if (shape === 'palm') {
    trunk = [limb([0, 0, 0], [0.02, 0, 0.45], 0.06, 0.045), limb([0.02, 0, 0.45], [0, 0, 0.9], 0.045, 0.035)];
  } else if (shape === 'oak') {
    trunk = [limb([0, 0, 0], [0, 0, 0.3], 0.11, 0.075), limb([0, 0, 0.26], [0.22, 0.08, 0.55], 0.06, 0.025), limb([0, 0, 0.26], [-0.2, -0.12, 0.56], 0.06, 0.025), limb([0, 0, 0.28], [-0.03, 0.18, 0.66], 0.055, 0.02)];
    clumps = [[0, 0, 0.72, 0.3, 0.2, 40, 0.28], ...spread(6, 0.28, 0.58, 0.22, 0.15, 22, 0.25)];
  } else if (shape === 'olive') {
    trunk = [limb([0, 0, 0], [0.05, 0.02, 0.24], 0.14, 0.09), limb([0.04, 0, 0.2], [0.2, 0, 0.55], 0.07, 0.025), limb([0.03, 0, 0.2], [-0.18, 0.06, 0.55], 0.07, 0.025), limb([0.03, 0, 0.2], [0, -0.18, 0.62], 0.06, 0.02)];
    clumps = [[0, 0, 0.72, 0.26, 0.18, 26, 0.24], ...spread(5, 0.26, 0.6, 0.2, 0.15, 18, 0.22)];
  } else if (shape === 'shrub') {
    trunk = [limb([0, 0, 0], [0.1, 0, 0.3], 0.04, 0.015), limb([0, 0, 0], [-0.08, 0.06, 0.3], 0.04, 0.015)];
    clumps = [[0, 0, 0.52, 0.32, 0.42, 26, 0.34], ...spread(4, 0.24, 0.34, 0.22, 0.26, 10, 0.3)];
  } else if (OBJECTS.includes(shape)) {
    // בקופסה של יחידה אחת: רוחב ועומק 1 = קוטר, גובה 1 = גובה
    const box = (w, dp, h, x, y, z) => new THREE.BoxGeometry(w, dp, h).translate(x, y, z);
    const cyl = (r0, r1, h, x, y, z, n = 10) => up(new THREE.CylinderGeometry(r1, r0, h, n)).translate(x, y, z + h / 2);
    const ball = (r, x, y, z, sz = 1) => new THREE.IcosahedronGeometry(r, 1).scale(1, 1, sz).translate(x, y, z);
    const rock = (r, x, y, z, sz) => new THREE.DodecahedronGeometry(r, 0).rotateZ(x * 9 + z * 5).scale(1, 0.9, sz).translate(x, y, z);
    const corners = (f) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => f(i, j));
    let base, body;
    if (shape === 'bench') {
      base = corners((i, j) => box(0.06, 0.06, 0.42, i * 0.42, j * 0.14, 0.21));
      body = [box(1, 0.36, 0.1, 0, 0, 0.46), box(1, 0.07, 0.3, 0, 0.19, 0.83), box(0.05, 0.05, 0.4, -0.42, 0.19, 0.65), box(0.05, 0.05, 0.4, 0.42, 0.19, 0.65)];
    } else if (shape === 'picnic') {
      base = corners((i, j) => box(0.06, 0.07, 0.75, i * 0.34, j * 0.2, 0.37));
      body = [box(0.86, 0.5, 0.11, 0, 0, 0.8), box(0.86, 0.18, 0.09, 0, -0.41, 0.45), box(0.86, 0.18, 0.09, 0, 0.41, 0.45)];
    } else if (shape === 'trash') {
      base = [cyl(0.36, 0.36, 0.06, 0, 0, 0, 14), cyl(0.47, 0.47, 0.08, 0, 0, 0.8, 14), box(0.2, 0.07, 0.07, 0, 0, 0.97)];
      body = [cyl(0.36, 0.44, 0.74, 0, 0, 0.06, 14), cyl(0.44, 0.16, 0.07, 0, 0, 0.88, 14)];
    } else if (shape === 'hydrant') {
      base = [cyl(0.4, 0.4, 0.09, 0, 0, 0, 12), box(0.96, 0.2, 0.13, 0, 0, 0.5)];
      body = [cyl(0.27, 0.27, 0.6, 0, 0, 0.09, 12), cyl(0.34, 0.34, 0.07, 0, 0, 0.67, 12), ball(0.28, 0, 0, 0.75, 0.7), cyl(0.07, 0.07, 0.08, 0, 0, 0.92, 8)];
    } else if (shape === 'tap') {
      base = [cyl(0.3, 0.3, 0.07, 0, 0, 0), cyl(0.08, 0.08, 0.72, 0, 0, 0.07)];
      body = [box(0.55, 0.16, 0.13, 0.2, 0, 0.78), box(0.14, 0.14, 0.16, 0.42, 0, 0.67), box(0.34, 0.1, 0.06, 0, 0, 0.93), cyl(0.05, 0.05, 0.1, 0, 0, 0.82), ball(0.09, 0.42, 0, 0.45, 1.5)];
    } else if (shape === 'watertank') {
      base = [...corners((i, j) => cyl(0.04, 0.04, 0.55, i * 0.24, j * 0.24, 0, 6)), box(0.56, 0.04, 0.02, 0, -0.24, 0.28), box(0.56, 0.04, 0.02, 0, 0.24, 0.28), cyl(0.44, 0.44, 0.03, 0, 0, 0.53, 14)];
      body = [cyl(0.4, 0.4, 0.33, 0, 0, 0.56, 14), cyl(0.43, 0.03, 0.11, 0, 0, 0.89, 14)];
    } else if (shape === 'tower') {
      base = [...corners((i, j) => cyl(0.045, 0.04, 0.68, i * 0.28, j * 0.28, 0, 6)), ...[0.22, 0.45].flatMap((z) => [box(0.58, 0.03, 0.025, 0, -0.28, z), box(0.58, 0.03, 0.025, 0, 0.28, z), box(0.03, 0.58, 0.025, -0.28, 0, z), box(0.03, 0.58, 0.025, 0.28, 0, z)]), ...corners((i, j) => box(0.04, 0.04, 0.18, i * 0.32, j * 0.32, 0.81))];
      body = [box(0.78, 0.78, 0.04, 0, 0, 0.68), box(0.74, 0.03, 0.07, 0, -0.36, 0.76), box(0.74, 0.03, 0.07, 0, 0.36, 0.76), box(0.03, 0.74, 0.07, -0.36, 0, 0.76), box(0.03, 0.74, 0.07, 0.36, 0, 0.76), up(new THREE.ConeGeometry(0.6, 0.14, 4)).rotateZ(Math.PI / 4).translate(0, 0, 0.95)];
    } else if (shape === 'gate') {
      base = [box(0.09, 0.12, 0.95, -0.46, 0, 0.475), box(0.09, 0.12, 0.95, 0.46, 0, 0.475), box(1.04, 0.14, 0.06, 0, 0, 0.98)];
      body = [...[-0.3, -0.15, 0, 0.15, 0.3].map((x) => box(0.06, 0.04, 0.66, x, 0, 0.41)), box(0.82, 0.05, 0.07, 0, 0, 0.22), box(0.82, 0.05, 0.07, 0, 0, 0.64)];
    } else if (shape === 'ruins') {
      base = [box(0.96, 0.5, 0.07, 0, 0, 0.035), cyl(0.12, 0.12, 0.1, 0.02, 0.3, 0.02, 8).rotateZ(0.5)];
      body = [-0.3, 0.3].flatMap((x, i) => { const top = i ? 0.62 : 0.92; return [box(0.26, 0.26, 0.05, x, 0, 0.095), cyl(0.1, 0.085, top - 0.12, x, 0, 0.12, 10), box(0.25, 0.25, 0.06, x, 0, top + 0.03)]; }).concat(box(0.5, 0.2, 0.08, -0.13, 0, 1.0));
    } else if (shape === 'cairn') {
      base = [rock(0.48, 0, 0, 0.16, 0.45)];
      body = [rock(0.36, 0.04, 0, 0.42, 0.5), rock(0.27, -0.03, 0.02, 0.65, 0.55), rock(0.18, 0.02, 0, 0.84, 0.7)];
    } else if (shape === 'beehive') {
      base = [...corners((i, j) => box(0.08, 0.08, 0.2, i * 0.34, j * 0.3, 0.1)), box(0.34, 0.03, 0.05, 0, -0.38, 0.27), box(0.94, 0.86, 0.09, 0, 0, 0.92)];
      body = [box(0.82, 0.74, 0.3, 0, 0, 0.36), box(0.82, 0.74, 0.3, 0, 0, 0.69)];
    } else if (shape === 'trailcam') {
      base = [cyl(0.13, 0.11, 0.72, 0, 0.12, 0, 8), cyl(0.17, 0.17, 0.06, 0, -0.22, 0.75, 14).translate(0, 0, 0)];
      body = [box(0.62, 0.32, 0.34, 0, -0.04, 0.78), box(0.7, 0.42, 0.05, 0, -0.06, 0.975), ball(0.09, 0, -0.22, 0.68, 0.5)];
    } else if (shape === 'flower') {
      base = [cyl(0.04, 0.035, 0.7, 0, 0, 0, 6), rock(0.2, 0.18, 0, 0.28, 0.12), rock(0.18, -0.17, 0.05, 0.42, 0.12)];
      body = [...[0, 1, 2, 3, 4, 5].map((i) => ball(0.19, Math.cos(i * 1.047) * 0.27, Math.sin(i * 1.047) * 0.27, 0.8, 0.4)), ball(0.17, 0, 0, 0.86, 0.75)];
    } else if (shape === 'mushroom') {
      base = [cyl(0.19, 0.14, 0.6, 0, 0, 0, 10), ...[[0.2, 0.1, 0.9], [-0.18, 0.18, 0.87], [-0.05, -0.24, 0.89], [0.02, 0.02, 0.985]].map(([x, y, z]) => ball(0.055, x, y, z, 0.6))];
      body = [cyl(0.5, 0.46, 0.08, 0, 0, 0.56, 16), up(new THREE.SphereGeometry(0.46, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2)).scale(1, 1, 0.78).translate(0, 0, 0.63)];
    } else if (shape === 'cactus') {
      const pad = (x, z, r, tilt) => new THREE.IcosahedronGeometry(r, 1).scale(1, 0.3, 1.15).rotateY(tilt).translate(x, 0, z);
      base = [[-0.36, 0.83], [0.02, 0.99], [0.36, 0.72]].map(([x, z]) => ball(0.07, x, 0, z, 1.2));
      body = [pad(0, 0.24, 0.24, 0), pad(-0.22, 0.54, 0.2, -0.5), pad(0.2, 0.55, 0.17, 0.55), pad(0.02, 0.77, 0.18, 0.1), pad(-0.36, 0.7, 0.11, -0.3)];
    } else if (MODELS[shape]) {
      [base, body] = MODELS[shape]({ box, cyl, ball, rock, up });
    } else { // grass
      base = [cyl(0.2, 0.16, 0.1, 0, 0, 0, 8)];
      body = Array.from({ length: 26 }, (_, i) => { const a = i * 2.39996, lean = 0.1 + rnd() * 0.45, h = 0.55 + rnd() * 0.45; return up(new THREE.ConeGeometry(0.045, h, 4)).translate(0, 0, h / 2).rotateY(lean).rotateZ(a).translate(Math.cos(a) * 0.08, Math.sin(a) * 0.08, 0); });
    }
    return { trunk: merge(base), core: shade(merge(body), 0, 1, 0.82, 1.08) };
  } else if (shape === 'ball' || shape === 'column') {
    const trunkG = shape === 'ball' ? up(new THREE.CylinderGeometry(0.03, 0.03, 0.72, 6)).translate(0, 0, 0.36) : up(new THREE.CylinderGeometry(0.5, 0.5, 0.02, 12)).translate(0, 0, 0.01);
    const core = shape === 'ball' ? new THREE.IcosahedronGeometry(0.5, 2).scale(1, 1, 0.62).translate(0, 0, 0.78) : up(new THREE.CylinderGeometry(0.4, 0.4, 1, 12)).translate(0, 0, 0.5);
    return { trunk: merge([trunkG]), core: shade(merge([core]), 0, 1, 0.95, 1.05) };
  } else if (MARKS.includes(shape)) {
    const box = (w, dp, h, x, y, z) => new THREE.BoxGeometry(w, dp, h).translate(x, y, z);
    const pole = (r, h) => up(new THREE.CylinderGeometry(r, r, h, 8)).translate(0, 0, h / 2);
    const cone = (r, h, n, z) => up(new THREE.ConeGeometry(r, h, n)).translate(0, 0, z + h / 2);
    const none = () => pole(0.001, 0.001); // דגם בלי עמוד
    const a = SHAPE[shape].d / SHAPE[shape].h; // יחס להפיכת עיגול לעיגול ולא לאליפסה
    let base, body, face;
    if (shape === 'icon') {
      base = pole(0.035, 0.62);
      body = new THREE.CircleGeometry(0.5, 28).rotateX(Math.PI / 2).scale(1, 1, a).translate(0, 0, 1 - 0.5 * a);
      face = new THREE.PlaneGeometry(1.08, 1.08).rotateX(Math.PI / 2).scale(1, 1, a).translate(0, 0.03, 1 - 0.5 * a);
    } else if (shape === 'pin') {
      base = none();
      body = merge([up(new THREE.ConeGeometry(0.34, 0.6, 16)).rotateX(Math.PI).translate(0, 0, 0.3), new THREE.IcosahedronGeometry(0.42, 2).scale(1, 1, a).translate(0, 0, 0.72)]);
    } else if (shape === 'flag') {
      base = pole(0.035, 1);
      body = box(0.62, 0.04, 0.3, 0.33, 0, 0.83);
    } else if (shape === 'sign') {
      base = merge([box(0.07, 0.07, 0.55, -0.3, 0, 0.27), box(0.07, 0.07, 0.55, 0.3, 0, 0.27)]);
      body = box(1, 0.08, 0.48, 0, 0, 0.76);
    } else if (shape === 'house') {
      base = box(0.8, 0.62, 0.58, 0, 0, 0.29);
      body = cone(0.66, 0.42, 4, 0.58).rotateZ(Math.PI / 4);
    } else {
      base = none();
      body = shape === 'cone' ? cone(0.5, 1, 20, 0)
        : shape === 'pyramid' ? cone(0.7, 1, 4, 0).rotateZ(Math.PI / 4)
        : shape === 'tent' ? cone(0.6, 1, 6, 0)
        : shape === 'cube' ? box(0.8, 0.8, 0.9, 0, 0, 0.45)
        : shape === 'diamond' ? new THREE.OctahedronGeometry(0.5, 0).scale(1, 1, 1.2).translate(0, 0, 0.6)
        : shape === 'drop' ? merge([new THREE.IcosahedronGeometry(0.45, 2).scale(1, 1, a).translate(0, 0, 0.3), cone(0.4, 0.55, 20, 0.42)])
        : new THREE.DodecahedronGeometry(0.5, 0).scale(1.05, 0.85, 0.9).translate(0, 0, 0.34);
    }
    return { trunk: merge([base]), core: shade(merge([body]), 0, 1, 0.9, 1.08), leaves: face || null };
  } else {
    trunk = [limb([0, 0, 0], [0, 0, 0.36], 0.075, 0.05), limb([0, 0, 0.3], [0.2, 0.06, 0.6], 0.04, 0.015), limb([0, 0, 0.3], [-0.18, -0.1, 0.6], 0.04, 0.015), limb([0, 0, 0.32], [0, 0.1, 0.72], 0.04, 0.012)];
    clumps = [[0, 0, 0.78, 0.28, 0.2, 36, 0.27], [0, 0, 0.6, 0.3, 0.2, 20, 0.27], ...spread(5, 0.25, 0.62, 0.22, 0.17, 20, 0.25)];
  }

  // כרטיסי עלים: ריבועים בזוויות אקראיות, עם נורמל שיוצא ממרכז העלווה (תאורה רכה כמו של צמרת)
  const P = [], N = [], U = [], C = [];
  const zs = clumps.map((c) => c[2]), zMin = Math.min(...zs) - 0.2, zMax = Math.max(...zs) + 0.2;
  const quad = (corners, normals, shades) => { for (const i of [0, 1, 2, 0, 2, 3]) { P.push(...corners[i]); N.push(...normals[i]); U.push(...[[0, 0], [1, 0], [1, 1], [0, 1]][i]); C.push(shades[i], shades[i], shades[i]); } };
  const mid = clumps.length ? (zMin + zMax) / 2 : 0;
  for (const [cx, cy, cz, rx, rz, cards, size] of clumps) {
    for (let i = 0; i < cards; i++) {
      const u = rnd() * 2 - 1, a = rnd() * Math.PI * 2, r = 0.55 + rnd() * 0.45, f = Math.sqrt(1 - u * u);
      const dir = new THREE.Vector3(f * Math.cos(a), f * Math.sin(a), u);
      const at = [cx + dir.x * rx * r, cy + dir.y * rx * r, cz + dir.z * rz * r];
      const t1 = new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).cross(dir).normalize(), t2 = new THREE.Vector3().crossVectors(dir, t1).add(dir.clone().multiplyScalar(rnd() - 0.5)).normalize();
      const s = size * (0.75 + rnd() * 0.5) / 2;
      const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i1, i2]) => [at[0] + (t1.x * i1 + t2.x * i2) * s, at[1] + (t1.y * i1 + t2.y * i2) * s, at[2] + ((t1.z * i1 + t2.z * i2) * s) / aspect]);
      const nrm = new THREE.Vector3(at[0], at[1], (at[2] - mid) * aspect * 0.8).normalize().add(dir).add(new THREE.Vector3(0, 0, 0.5)).normalize().toArray();
      const k = 0.62 + 0.55 * Math.max(0, Math.min(1, (at[2] - zMin) / (zMax - zMin))) + (rnd() - 0.5) * 0.25;
      quad(corners, [nrm, nrm, nrm, nrm], [k, k, k, k]);
    }
  }
  if (shape === 'cypress') { // ענפונים זקופים וצמודים, כמה שכבות מהבסיס ועד החוד
    for (let i = 0; i < 330; i++) {
      const z = 0.02 + 0.93 * ((i + rnd()) / 330), a = i * 2.39996 + rnd() * 0.5, c = Math.cos(a), sn = Math.sin(a);
      const r = spindle(z) * (0.72 + rnd() * 0.36), w = 0.09 + spindle(z) * 0.22, hh = 0.05 + rnd() * 0.05, lean = r * (0.12 + rnd() * 0.2);
      const at = (side, t) => [c * (r - lean * t) - sn * w * side, sn * (r - lean * t) + c * w * side, Math.max(0, z + hh * (t - 0.4))];
      const k = 0.85 + 0.35 * z + (rnd() - 0.5) * 0.45;
      quad([at(-1, 0), at(1, 0), at(1, 1.3), at(-1, 1.3)], Array(4).fill([c * 0.8, sn * 0.8, 0.6]), [k * 0.85, k * 0.85, k * 1.1, k * 1.1]);
    }
    clumps = [0.1, 0.24, 0.38, 0.52, 0.66, 0.78, 0.87].map((z) => [0, 0, z, spindle(z) * 1.1, 0.11]);
  }
  // כפות דקלים נבנות ביחידות שוות בכל הכיוונים (קוטר הצמרת), ולכן הגובה מחולק ביחס הצורה
  const P3 = (x, y, z, z0) => [x, y, z0 + z / aspect];
  const tri = (a, b, c, n, k) => quad([a, b, c, c], Array(4).fill(n), Array(4).fill(k));
  // כף נוצתית: שדרה מקושתת ועליה שני טורים של עלעלים צרים
  const feather = (z0, az, el, len, droop, leaflet, k) => {
    const c = Math.cos(az), sn = Math.sin(az);
    const spine = (t) => { const r = len * t * Math.cos(el); return [c * r, sn * r, len * t * Math.sin(el) - droop * t * t]; };
    for (let j = 1; j <= 15; j++) {
      const t = j / 15.5, m = spine(t), prev = spine(t - 0.075), f = [m[0] - prev[0], m[1] - prev[1], m[2] - prev[2]], fl = Math.hypot(...f) || 1;
      const l = leaflet * (0.45 + Math.sin(Math.PI * Math.min(0.95, t)) * 0.75), n = [c * 0.35, sn * 0.35, 0.95];
      for (const side of [-1, 1]) {
        const tip = [m[0] - sn * side * l * 0.8 + (f[0] / fl) * l * 0.65, m[1] + c * side * l * 0.8 + (f[1] / fl) * l * 0.65, m[2] + (f[2] / fl) * l * 0.65 - l * 0.22];
        tri(P3(...prev, z0), P3(...m, z0), P3(...tip, z0), n, k * (side > 0 ? 1.08 : 0.9) * (0.75 + t * 0.35));
      }
      // השדרה עצמה
      quad([P3(prev[0] + sn * 0.006, prev[1] - c * 0.006, prev[2], z0), P3(m[0] + sn * 0.004, m[1] - c * 0.004, m[2], z0), P3(m[0] - sn * 0.004, m[1] + c * 0.004, m[2], z0), P3(prev[0] - sn * 0.006, prev[1] + c * 0.006, prev[2], z0)], Array(4).fill(n), Array(4).fill(k * 1.25));
    }
  };
  // כף מניפה: פטוטרת ובקצה עיגול חלקי של אונות מחודדות שקצותיהן נשמטים
  const fan = (x, y, z0, az, el, stem, radius, k) => {
    const c = Math.cos(az), sn = Math.sin(az), dir = [c * Math.cos(el), sn * Math.cos(el), Math.sin(el)], side = [-sn, c, 0], upv = [-c * Math.sin(el), -sn * Math.sin(el), Math.cos(el)];
    const hub = [x + dir[0] * stem, y + dir[1] * stem, dir[2] * stem];
    quad([P3(x - sn * 0.008, y + c * 0.008, 0, z0), P3(x + sn * 0.008, y - c * 0.008, 0, z0), P3(hub[0] + sn * 0.006, hub[1] - c * 0.006, hub[2], z0), P3(hub[0] - sn * 0.006, hub[1] + c * 0.006, hub[2], z0)], Array(4).fill(upv), Array(4).fill(k * 1.2));
    const at = (a, r) => P3(...[0, 1, 2].map((i) => hub[i] + (dir[i] * Math.cos(a) + side[i] * Math.sin(a)) * r - (i === 2 ? r * r * 0.9 : 0) + upv[i] * r * 0.12), z0);
    for (let j = 0; j < 16; j++) {
      const a = -2.3 + (4.6 * j) / 15, r = radius * (0.85 + rnd() * 0.25);
      tri(P3(...hub, z0), at(a - 0.17, r * 0.6), at(a, r), upv, k * (j % 2 ? 1.12 : 0.88));
      tri(P3(...hub, z0), at(a, r), at(a + 0.17, r * 0.6), upv, k * (j % 2 ? 0.95 : 0.8));
    }
  };
  const around = (n, make) => { for (let i = 0; i < n; i++) make(i * 2.39996 + rnd() * 0.3, i / (n - 1), 0.85 + rnd() * 0.3); };
  if (shape === 'palm') { // צמרת קנרית: כדור צפוף של כפות ארוכות
    around(46, (a, t, k) => feather(0.77, a, -0.3 + t * 1.65, 0.54 - t * 0.14, 0.26 - t * 0.14, 0.1, k * (0.8 + t * 0.35)));
  } else if (shape === 'datepalm') { // תמר: פחות כפות, זקופות יותר
    around(26, (a, t, k) => feather(0.79, a, -0.15 + t * 1.55, 0.55 - t * 0.1, 0.2 - t * 0.08, 0.085, k * (0.85 + t * 0.3)));
  } else if (shape === 'fanpalm') {
    around(30, (a, t, k) => fan(0, 0, 0.85, a, -0.75 + t * 2.05, 0.2, 0.3, k * (0.75 + t * 0.4)));
  } else if (shape === 'dwarfpalm') {
    for (const [x, y, z, n] of [[0, 0, 0.55, 18], [0.2, 0.08, 0.33, 11], [-0.16, -0.12, 0.39, 11]]) around(n, (a, t, k) => fan(x, y, z, a, -0.3 + t * 1.6, 0.14, 0.22, k * (0.8 + t * 0.35)));
  }
  const leaves = new THREE.BufferGeometry();
  leaves.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  leaves.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  leaves.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  leaves.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  // ליבה: גושים קטנים בתוך העלווה, שלא תיראה שקופה מרחוק
  const core = merge(clumps.map(([x, y, z, rx, rz]) => new THREE.IcosahedronGeometry(1, 1).scale(rx * 0.62, rx * 0.62, rz * 0.62).translate(x, y, z)));
  const [lo, hi] = PALMS.includes(shape) || shape === 'cypress' ? [0.85, 1.05] : [0.55, 0.85];
  return { trunk: merge(trunk), core: shade(core, zMin, zMax, lo, hi), leaves };
}

// תמונת צביר עלים (גווני אפור, הצבע מגיע מהעץ) וצל עגול רך
function leafTexture(narrow) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128;
  const g = cv.getContext('2d');
  let seed = 11; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 120; i++) {
    const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * 50, v = Math.round(185 + rnd() * 70);
    g.save(); g.translate(64 + Math.cos(a) * r, 64 + Math.sin(a) * r); g.rotate(a + rnd() - 0.5);
    g.fillStyle = `rgb(${v},${v},${v})`; g.beginPath(); g.ellipse(0, 0, 12, narrow ? 3.5 : 6.5, 0, 0, Math.PI * 2); g.fill(); g.restore();
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
async function iconTexture(glyph) {
  const img = new Image();
  img.src = pinSymbol('none', glyph, 128).url;
  await img.decode();
  const cv = document.createElement('canvas'); cv.width = cv.height = 128;
  cv.getContext('2d').drawImage(img, 0, 0, 128, 128);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
function shadowTexture() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const g = cv.getContext('2d'), r = g.createRadialGradient(32, 32, 4, 32, 32, 32);
  r.addColorStop(0, 'rgba(20,30,10,.42)'); r.addColorStop(0.6, 'rgba(20,30,10,.25)'); r.addColorStop(1, 'rgba(20,30,10,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(cv);
}
let textures;
const tex = () => (textures ||= { leaf: leafTexture(false), needle: leafTexture(true), shadow: shadowTexture() });

function makeLayer() {
  let renderer, scene, camera;
  return {
    id: LAYER_ID, type: 'custom', renderingMode: '3d',
    onAdd(map, gl) {
      renderer = new THREE.WebGLRenderer({ canvas: map.getCanvas(), context: gl, antialias: true });
      renderer.autoClear = false;
      camera = new THREE.Camera();
      scene = new THREE.Scene();
      scene.add(new THREE.HemisphereLight('#ffffff', '#8a7d62', 2.8));
      const sun = new THREE.DirectionalLight('#fff4dc', 1.6); sun.position.set(-0.5, 0.7, 1); scene.add(sun);
      this.scene = scene;
    },
    render(gl, matrix) {
      if (!sets.length || !origin) return;
      const z = (ctx.map.queryTerrainElevation(origin.lngLat) || 0) * origin.unit;
      last = { m: new THREE.Matrix4().fromArray(matrix), z };
      camera.projectionMatrix = last.m.clone().multiply(new THREE.Matrix4().makeTranslation(origin.x, origin.y, z));
      renderer.resetState();
      renderer.render(scene, camera);
    },
  };
}

// הגדלה קלה בזום רחוק כדי שהעצים ייראו
const boost = () => Math.min(2.5, Math.max(1, 2 ** ((15.5 - ctx.map.getZoom()) * 0.6)));

function place() {
  if (!origin) return;
  const map = ctx.map, k = boost(), u = origin.unit;
  const base = map.queryTerrainElevation(origin.lngLat) || 0;
  const mpp = (40075016 * Math.cos((origin.lngLat[1] * Math.PI) / 180)) / (512 * 2 ** map.getZoom()); // מטרים לפיקסל
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 0, 1), p = new THREE.Vector3(), s = new THREE.Vector3();
  for (const set of sets) {
    set.trees.forEach((t, i) => {
      t.z = ((map.queryTerrainElevation(t.lngLat) || 0) - base) * u;
      const mark = MARKS.includes(t.shape);
      const v = mark ? 1 : 0.86 + ((i * 7919) % 29) / 100; // גיוון קל בגודל (בצמחים בלבד)
      // סימנים (לא צמחים) נשארים קריאים גם מרחוק: גובה מינימלי בפיקסלים
      const km = mark ? Math.min(14, Math.max(1, ((t.shape === 'icon' ? 52 : 36) * mpp) / t.h)) : k;
      t.sh = t.h * km * set.size * v; t.sd = t.d * km * set.size * (mark ? 1 : 0.86 + ((i * 3571) % 31) / 100);
      q.setFromAxisAngle(up, FACING.includes(t.shape) ? (map.getBearing() * Math.PI) / 180 : mark ? 0 : (i * 2.4) % (Math.PI * 2));
      M.compose(p.set(t.x, t.y, t.z), q, s.set(t.sd * u, t.sd * u, t.sh * u));
      set.meshes.forEach((m) => m.setMatrixAt(i, M));
      M.compose(p.set(t.x + t.sd * u * 0.12, t.y + t.sd * u * 0.1, t.z + 0.25 * u), q.identity(), s.set(t.sd * u * 1.25, t.sd * u * 1.25, 1));
      set.shadow.setMatrixAt(i, M);
    });
    for (const m of [...set.meshes, set.shadow]) m.instanceMatrix.needsUpdate = true;
  }
  placedAt = k;
  map.triggerRepaint();
}
let placedAt = 1;

function clear() {
  for (const set of sets) for (const m of [...set.meshes, set.shadow]) { m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); m.dispose(); }
  sets = [];
}
// שכבות הדו-ממד של שכבה שמוצגת כדגמים מוסתרות (תוויות נשארות)
function hide2d(key, on) {
  const L = ctx.cache.get(key);
  (L?.ids || []).filter((id) => /-(pt|dot|cl|cd|cn)$/.test(id)).forEach((id) => ctx.map.getLayer(id) && ctx.map.setLayoutProperty(id, 'visibility', on ? 'none' : 'visible'));
}

const wanted = () => (ctx.getMode() !== '3d' ? [] : [...ctx.mounted].map((key) => ({ key, L: ctx.cache.get(key), cfg: ctx.allLayers.find((l) => ctx.layerKey(l) === key) }))
  .filter((w) => w.cfg && w.L?.ids && w.L.geojson && symbolOf(w.cfg, w.L) !== 'off'));

async function rebuild() {
  const my = ++gen;
  const want = wanted();
  [...ctx.mounted].forEach((key) => hide2d(key, false));
  if (!want.length) { clear(); origin = null; if (ctx.map.getLayer(LAYER_ID)) ctx.map.removeLayer(LAYER_ID); return; }
  THREE ||= await import('../vendor/three.module.min.js');
  if (my !== gen) return;
  clear();
  if (!ctx.map.getLayer(LAYER_ID)) ctx.map.addLayer((layer = makeLayer()));
  const c = ctx.map.getCenter();
  const o = maplibregl.MercatorCoordinate.fromLngLat(c);
  origin = { x: o.x, y: o.y, lngLat: [c.lng, c.lat], unit: o.meterInMercatorCoordinateUnits() };
  for (const { key, L, cfg } of want) {
    const mode = symbolOf(cfg, L), o2 = L.opts || {};
    const byShape = new Map();
    for (const f of L.geojson.features) {
      const g = f.geometry; if (!g) continue;
      const [lng, lat] = g.type === 'MultiPoint' ? g.coordinates[0] : g.coordinates;
      const m = maplibregl.MercatorCoordinate.fromLngLat([lng, lat]);
      const t = treeOf(f.properties || {}, mode, cfg, f.height);
      Object.assign(t, { x: m.x - origin.x, y: m.y - origin.y, lngLat: [lng, lat], f });
      // צביעה לפי שדה (מתפריט השכבה) גוברת על צבע המין
      if (o2.mode === 'field' && o2.field) t.color = ctx.colorFor(key, f.properties) || t.color;
      else if (o2.color && o2.color !== L.base) t.color = o2.color;
      else if (MARKS.includes(mode) && !OBJECTS.includes(mode)) t.color = L.base;
      if (!byShape.has(t.shape)) byShape.set(t.shape, []);
      byShape.get(t.shape).push(t);
    }
    for (const [shape, trees] of byShape) {
      const g = geometries(shape);
      const faded = (o2.opacity ?? 1) < 1;
      const mk = (geo, material) => { const m = new THREE.InstancedMesh(geo, material, trees.length); m.frustumCulled = false; return m; };
      const lambert = (extra) => new THREE.MeshLambertMaterial({ transparent: faded, opacity: o2.opacity ?? 1, ...extra });
      const solid = MARKS.includes(shape) || OBJECTS.includes(shape);
      const trunk = mk(g.trunk, lambert({ flatShading: true }));
      const core = mk(g.core, lambert({ vertexColors: true, flatShading: !solid }));
      const meshes = [trunk, core];
      if (shape === 'icon') {
        // פני הסמל: ציור לבן של האייקון על דיסקה בצבע השכבה
        const face = new THREE.MeshBasicMaterial({ map: await iconTexture(o2.icon || cfg.icon || 'dot'), transparent: true, depthWrite: false, side: THREE.DoubleSide, opacity: o2.opacity ?? 1 });
        meshes.push(mk(g.leaves, face));
      } else if (g.leaves) {
        const material = lambert({ vertexColors: true, map: shape === 'pine' || shape === 'olive' || shape === 'cypress' ? tex().needle : tex().leaf, alphaTest: PALMS.includes(shape) ? 0 : 0.4, side: THREE.DoubleSide });
        if (PALMS.includes(shape)) material.map = null;
        // גם הצד האחורי של עלה מואר לפי הנורמל של הצמרת (בלי להפוך אותו)
        material.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0')); };
        meshes.push(mk(g.leaves, material));
      }
      const col = new THREE.Color();
      trees.forEach((t, i) => {
        trunk.setColorAt(i, col.set(BASE_COLOR[shape] || (solid ? '#4a5a60' : shape === 'olive' ? '#8a7a68' : '#7a5a3c')));
        col.set(t.color).offsetHSL((((i * 53) % 13) - 6) * 0.003, 0, (((i * 37) % 11) - 5) * 0.012); // גיוון קל בין עצים
        meshes.slice(1, shape === 'icon' ? 2 : undefined).forEach((m) => m.setColorAt(i, col));
      });
      const shadow = mk(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: tex().shadow, transparent: true, depthWrite: false, opacity: o2.opacity ?? 1 }));
      shadow.renderOrder = -1;
      layer.scene.add(shadow, ...meshes);
      sets.push({ key, trees, meshes, shadow, size: o2.size || 1 });
    }
    hide2d(key, true);
  }
  place();
}

// העצים שמוצגים כרגע כדגמים: מיקום, גובה וקוטר במטרים (לחישוב צל)
export const treeList = () => sets.flatMap((s) => s.trees.map((t) => ({ lngLat: t.lngLat, h: t.h * s.size, d: t.d * s.size })));

let timer;
export function syncTrees() { clearTimeout(timer); timer = setTimeout(() => rebuild().catch((e) => console.warn('trees', e)), 60); }

// תמונה קטנה של כל דגם, לבחירה בהגדרות השכבה. מחזירה מפה: צורה ← כתובת תמונה
const thumbs = new Map();
export async function shapeThumbs(shapes, color, glyph = 'dot') {
  THREE ||= await import('../vendor/three.module.min.js');
  const out = new Map(), need = shapes.filter((s) => !thumbs.has(`${s}|${color}|${glyph}`));
  if (need.length) {
    const size = 88, renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setSize(size, size, false);
    const face = need.includes('icon') ? await iconTexture(glyph) : null;
    for (const shape of need) {
      const spec = SHAPE[shape], g = geometries(shape), solid = MARKS.includes(shape) || OBJECTS.includes(shape);
      const scene = new THREE.Scene(), group = new THREE.Group();
      scene.add(new THREE.HemisphereLight('#ffffff', '#8a7d62', 2.8));
      const sun = new THREE.DirectionalLight('#fff4dc', 1.6); sun.position.set(-0.5, -0.7, 1); scene.add(sun);
      const lambert = (extra) => new THREE.MeshLambertMaterial(extra);
      group.add(new THREE.Mesh(g.trunk, lambert({ color: BASE_COLOR[shape] || (solid ? '#4a5a60' : shape === 'olive' ? '#8a7a68' : '#7a5a3c'), flatShading: true })));
      group.add(new THREE.Mesh(g.core, lambert({ color: solid && !spec.c ? color : spec.c || color, vertexColors: true, flatShading: !solid })));
      if (shape === 'icon') group.add(new THREE.Mesh(g.leaves, new THREE.MeshBasicMaterial({ map: face, transparent: true, side: THREE.DoubleSide })));
      else if (g.leaves) {
        const needle = shape === 'pine' || shape === 'olive' || shape === 'cypress';
        group.add(new THREE.Mesh(g.leaves, lambert({ color: spec.c, vertexColors: true, map: PALMS.includes(shape) ? null : needle ? tex().needle : tex().leaf, alphaTest: PALMS.includes(shape) ? 0 : 0.4, side: THREE.DoubleSide })));
      }
      group.scale.set(spec.d, spec.d, spec.h);
      group.rotation.z = OBJECTS.includes(shape) ? 0.55 : 0;
      scene.add(group);
      const r = Math.max(spec.h, spec.d * 1.15) * 0.62, cam = new THREE.OrthographicCamera(-r, r, r, -r, 0.1, 500);
      cam.up.set(0, 0, 1); cam.position.set(0, -100, spec.h / 2 + 34); cam.lookAt(0, 0, spec.h / 2);
      renderer.render(scene, cam);
      thumbs.set(`${shape}|${color}|${glyph}`, renderer.domElement.toDataURL());
      group.children.forEach((m) => { m.geometry.dispose(); m.material.dispose(); });
    }
    renderer.dispose(); renderer.forceContextLoss();
    textures = null; // תמונות העלים נטענו להקשר הזה, ושכבת המפה תיצור אותן מחדש
  }
  shapes.forEach((s) => out.set(s, thumbs.get(`${s}|${color}|${glyph}`)));
  return out;
}

// איתור עץ בלחיצה: מטילים את הגזע-צמרת של כל עץ למסך
export function pickTree(point) {
  if (!sets.length || !last) return null;
  const { clientWidth: W, clientHeight: H } = ctx.map.getCanvas();
  const v = new THREE.Vector4();
  const proj = (x, y, z) => { v.set(x, y, z, 1).applyMatrix4(last.m); return v.w > 0 ? [(v.x / v.w + 1) / 2 * W, (1 - v.y / v.w) / 2 * H, v.w] : null; };
  let best = null;
  for (const set of sets) {
    if (ctx.cache.get(set.key)?.popup === false) continue;
    for (const t of set.trees) {
      const x = origin.x + t.x, y = origin.y + t.y, z = last.z + t.z, u = origin.unit;
      const a = proj(x, y, z), b = proj(x, y, z + t.sh * u * 0.75);
      if (!a || !b) continue;
      const r = Math.max(6, Math.hypot(...(proj(x + t.sd * u / 2, y, z) || a).slice(0, 2).map((n, i) => n - a[i])));
      // מרחק מהקטע בסיס–צמרת
      const dx = b[0] - a[0], dy = b[1] - a[1], k = Math.max(0, Math.min(1, ((point.x - a[0]) * dx + (point.y - a[1]) * dy) / (dx * dx + dy * dy || 1)));
      const d = Math.hypot(point.x - a[0] - k * dx, point.y - a[1] - k * dy);
      if (d <= r && (!best || a[2] < best.depth)) best = { key: set.key, feature: t.f, depth: a[2] };
    }
  }
  return best;
}
// למבחנים: מיקום המסך של בסיס העץ הראשון
export function debugTree(i = 0) {
  const t = sets[0]?.trees[i]; if (!t || !last) return null;
  const v = new THREE.Vector4(origin.x + t.x, origin.y + t.y, last.z + t.z, 1).applyMatrix4(last.m);
  const c = ctx.map.getCanvas(), p = ctx.map.project(t.lngLat);
  return { mine: [(v.x / v.w + 1) / 2 * c.clientWidth, (1 - v.y / v.w) / 2 * c.clientHeight], map: [p.x, p.y], count: sets.reduce((n, s) => n + s.trees.length, 0), shapes: sets.map((s) => `${s.meshes.at(-1).geometry.attributes.position.count}:${s.trees.length}`) };
}

export function initTrees(c) {
  c.map.on('rotate', () => { if (sets.some((set) => set.trees.some((t) => FACING.includes(t.shape)))) place(); });
  ctx = c;
  // הגבהים מגיעים בהדרגה עם אריחי השטח: מציבים מחדש כשהמפה נרגעת
  let at = '';
  ctx.map.on('idle', () => {
    if (!sets.length) return;
    const sig = `${ctx.map.getZoom().toFixed(1)}|${ctx.map.getCenter().toArray().map((v) => v.toFixed(3))}|${ctx.map.getTerrain()?.exaggeration}`;
    if (sig !== at) { at = sig; place(); }
  });
}
