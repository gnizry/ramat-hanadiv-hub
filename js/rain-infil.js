// חידור דיפרנציאלי לסימולטור הגשם, לפי שכבות המי-נגר של רמת הנדיב (מורן פיתוח וייעוץ, 2022).
// אין בשכבות קצב חידור לשעה, ולכן הקצבים כאן הם הערכה: בתתי האגנים לפי היחס השנתי חידור/(חידור+נגר),
// ומעליהם שטחים שידוע שמחדירים יותר (כיסי אדמה) או פחות (טוף, דרכי עפר, סלילה וגגות).
const BASINS = ['rn-park-infil', 'rn-gardens-infil'];
const basinRate = (p) => Math.max(2, Math.min(30, 2 + 25 * p ** 4)); // מ"מ לשעה
export const RULES = [['rn-pockets', () => 25], ['rn-tuff', () => 3], ['rn-landcover', (p) => ({ roof: 0, paved: 1, dirt: 3 }[p.Landuse] ?? null)]];
const SCALE = 8; // קידוד הקצב בערוץ צבע

// מחזיר קצב חידור (מ"מ לשעה) לכל תא ברשת; toPixel ממיר [אורך, רוחב] לקואורדינטות תא; fallback לשטח לא ממופה
export async function infilGrid(load, { W, H, toPixel, fallback }) {
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
  const g = canvas.getContext('2d', { willReadFrequently: true });
  const gray = (rate) => { const v = Math.round(rate * SCALE); return `rgb(${v},${v},${v})`; };
  g.fillStyle = gray(fallback); g.fillRect(0, 0, W, H);
  const draw = (geometry, rate) => {
    const polys = geometry?.type === 'Polygon' ? [geometry.coordinates] : geometry?.type === 'MultiPolygon' ? geometry.coordinates : [];
    g.fillStyle = gray(rate);
    polys.forEach((rings) => {
      g.beginPath();
      rings.forEach((ring) => ring.forEach((c, i) => g[i ? 'lineTo' : 'moveTo'](...toPixel(c))));
      g.fill('evenodd');
    });
  };
  const rules = [...BASINS.map((id) => [id, (p) => {
    const i = Number(p.TOTALINFIL), r = Number(p.TOTRUNOFFD);
    return i + r > 0 ? basinRate(i / (i + r)) : null;
  }]), ...RULES];
  const layers = await Promise.all(rules.map(([id]) => load(id)));
  layers.forEach((L, k) => L.geojson.features.forEach((f) => {
    const rate = rules[k][1](f.properties || {});
    if (rate != null) draw(f.geometry, rate);
  }));
  const px = g.getImageData(0, 0, W, H).data, out = new Float32Array(W * H);
  for (let i = 0; i < out.length; i++) out[i] = px[i * 4] / SCALE;
  return out;
}
