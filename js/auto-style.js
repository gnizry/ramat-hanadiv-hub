// סימבולוגיה ברירת מחדל לשכבה שהמשתמש הוסיף: צבע ואייקון לפי הנושא (שם השכבה), מילוי עדין לשטחים ותוויות לשכבה קטנה.
// סימול של כמה ערכים (unique value / טווחים) שהגיע מהשכבה עצמה נשמר. הכל ניתן לשינוי באפשרויות השכבה.
import { PALETTE } from './style.js';

// [ביטוי על שם השכבה, צבע, אייקון לנקודות]. הסדר חשוב: ההתאמה הראשונה קובעת
const THEMES = [
  [/הידרנט|hydrant/i, '#d1432b', 'hydrant'],
  [/שריפ|כבאות|חירום|מקלט|סכנ|fire|emergency/i, '#d1432b', 'warning'],
  [/הצפ|נחל|ניקוז|מעיין|מעיינות|בריכ|קידוח|מאגר|(^|\s)מים|water|stream|river|flood|spring/i, '#2b7bbf', 'drop'],
  [/עתיק|מורשת|ארכ[אי]?אולוג|היסטור|antiquit|heritage|archae/i, '#8d5a35', 'column'],
  [/עופות|ציפור|קינון|bird|aves/i, '#4a7fb8', 'bird'],
  [/יונק|mammal/i, '#9a6a3c', 'paw'],
  [/פרפר|חרק|דבור|butterfl|insect|bee/i, '#c98a1b', 'butterfly'],
  [/פרח|צמח|צומח|flora|plant/i, '#b0587a', 'flower'],
  [/עצים|(^|\s)עץ|יער|חורש|tree|forest/i, '#2f8f4e', 'tree'],
  [/טבע|שמור|גן לאומי|אקולוג|nature|reserve|park/i, '#3f8f45', 'leaf'],
  [/שביל|מסלול|trail|path|route/i, '#e8590c', 'sign'],
  [/דרך|דרכים|כביש|רחוב|road|street/i, '#6b6f76', 'sign'],
  [/מבנ|בניין|building/i, '#8a6d5a', 'house'],
  [/חשמל|אנטנ|סלולר|תשתי|קו מתח|antenna|power|utility/i, '#b9770e', 'post'],
  [/תכנית|תוכנית|תמ.?א|תמ.?מ|ייעוד|יעוד|מגבל|plan|zoning/i, '#8a6bb0', 'clipboard'],
  [/גבול|תחום|boundar|limit/i, '#33474f', 'pin'],
];

export function autoStyle(cfg, L) {
  if (L.kind !== 'feature' || L.styled) return;
  L.styled = true;
  const r = L.meta.drawingInfo?.renderer;
  if (cfg.ext?.style || (r && r.type !== 'simple')) return;
  const hit = THEMES.find(([re]) => re.test(cfg.title));
  const color = hit ? hit[1] : PALETTE[cfg.idxInCat % PALETTE.length];
  delete L.meta.drawingInfo; // במקום סמל ברירת המחדל האחיד של ArcGIS
  cfg.color = color;
  const gt = L.meta.geometryType;
  if (gt === 'esriGeometryPoint') cfg.icon = hit ? hit[2] : 'dot';
  if (gt === 'esriGeometryPolyline') cfg.lineWidth = 3;
  if (gt === 'esriGeometryPolygon') { cfg.fillAlpha = 0.22; cfg.outlineWidth = 2; }
  // תוויות שם: רק כשיש שדה שם ברור ומעט ישויות, כדי לא להעמיס
  const n = L.geojson.features.length;
  const name = (L.meta.fields || []).find((f) => f.type === 'esriFieldTypeString' && /(^|_)(name|title|label)|^(name|title|label)|שם|LabelHeb/i.test(`${f.name}|${f.alias || ''}`));
  if (name && n && n <= 120) L.opts = { labelField: name.name, ...L.opts };
}
