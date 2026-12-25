// אוסף כלי הניתוח (בסגנון Map Viewer). כל כלי מגדיר שדות קלט ופונקציה שמחשבת תוצאה מתוך שכבות.
// הנתונים מגיעים כבר "קריאים": שם השדה הוא הכינוי בעברית, וערכי קוד מפוענחים.
// run מחזירה { features, renderer?, note?, table? } – features הופכות לשכבה חדשה, table מוצגת בחלונית בלבד.
import { elev, terrainAt } from './mapgl-profile.js';
import { t } from './i18n.js';

const M_LAT = 110540;
const mLon = (lat) => 111320 * Math.cos((lat * Math.PI) / 180);
export const toXY = ([lon, lat]) => [lon * mLon(32.55), lat * M_LAT];
const dist = (a, b) => { const p = toXY(a), q = toXY(b); return Math.hypot(p[0] - q[0], p[1] - q[1]); };
const round = (v, d = 2) => Math.round(v * 10 ** d) / 10 ** d;
const feature = (geometry, properties = {}) => ({ type: 'Feature', geometry, properties });
const fail = (msg) => { throw new Error(t(msg)); };
const limit = (n, max, msg) => { if (n > max) fail(msg); };
const isPoly = (f) => /Polygon/.test(f.geometry.type);
const isLine = (f) => /Line/.test(f.geometry.type);

// נקודה מייצגת לכל ישות
const pointOf = (turf, f) => (f.geometry.type === 'Point' ? f.geometry.coordinates : turf.pointOnFeature(f).geometry.coordinates);
const sizeProps = (turf, f) => (isPoly(f) ? { 'שטח (דונם)': round(turf.area(f) / 1000) } : isLine(f) ? { 'אורך (מ׳)': round(turf.length(f, { units: 'meters' }), 1) } : {});
const bboxHit = (a, b) => a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1];
// אינדקס קל: כל ישות עם המלבן החוסם שלה
const indexed = (turf, list) => list.map((f) => ({ f, bb: turf.bbox(f) }));
const hits = (turf, idx, f) => { const bb = turf.bbox(f); return idx.filter((x) => bboxHit(bb, x.bb) && turf.booleanIntersects(f, x.f)).map((x) => x.f); };

// אורך של קו בתוך פוליגון: חותכים בגבול ובודקים את אמצע כל קטע
function lengthInside(turf, line, poly) {
  let total = 0;
  turf.flatten(line).features.forEach((l) => {
    const parts = turf.lineSplit(l, turf.polygonToLine(turf.flatten(poly).features[0])).features;
    (parts.length ? parts : [l]).forEach((p) => {
      const len = turf.length(p, { units: 'meters' });
      if (len && turf.booleanPointInPolygon(turf.along(p, len / 2, { units: 'meters' }), poly)) total += len;
    });
  });
  return total;
}

// צביעה לפי דרגות
const RAMPS = {
  heat: ['#ffffb2', '#fecc5c', '#fd8d3c', '#f03b20', '#bd0026'],
  blue: ['#eff3ff', '#bdd7e7', '#6baed6', '#3182bd', '#08519c'],
  green: ['#edf8e9', '#bae4b3', '#74c476', '#31a354', '#006d2c'],
};
const MANY = ['#1f77b4', '#ff7f0e', '#2ca02c', '#d62728', '#9467bd', '#8c564b', '#e377c2', '#17becf', '#bcbd22', '#7f7f7f', '#393b79', '#e6550d'];
const byClass = (field, list) => ({ type: 'uniqueValue', field1: field, uniqueValueInfos: list.map(([value, color]) => ({ value, label: value, color })) });
const byValues = (field, features) => byClass(field, [...new Set(features.map((f) => String(f.properties[field])))].slice(0, 40).map((v, i) => [v, MANY[i % MANY.length]]));
// מחלק מספרים ל-5 דרגות ("טבעיות" לפי אחוזונים) ומוסיף לכל ישות שדה "דרגה"
function graduate(features, field, ramp = 'heat') {
  const v = features.map((f) => f.properties[field]).filter((x) => x != null).sort((a, b) => a - b);
  if (!v.length) return undefined;
  const breaks = [...new Set([0.2, 0.4, 0.6, 0.8, 1].map((q) => v[Math.min(v.length - 1, Math.ceil(q * v.length) - 1)]))];
  const fmt = (x) => String(round(x, Math.abs(x) < 10 ? 2 : 0));
  const labels = breaks.map((b, i) => (i ? `${fmt(breaks[i - 1])} – ${fmt(b)}` : `${fmt(v[0])} – ${fmt(b)}`));
  features.forEach((f) => { const x = f.properties[field]; f.properties['דרגה'] = labels[breaks.findIndex((b) => x <= b)] ?? labels.at(-1); });
  const colors = RAMPS[ramp];
  return byClass('דרגה', labels.map((l, i) => [l, colors[breaks.length === 1 ? 2 : Math.round((i * 4) / (breaks.length - 1))]]));
}

const stat = (values, how) => {
  const v = values.filter((x) => typeof x === 'number' && isFinite(x)).sort((a, b) => a - b);
  if (!v.length) return null;
  const sum = v.reduce((a, b) => a + b, 0), n = v.length;
  if (how === 'sum') return round(sum);
  if (how === 'mean') return round(sum / n);
  if (how === 'min') return v[0];
  if (how === 'max') return v[n - 1];
  if (how === 'median') return round(n % 2 ? v[(n - 1) / 2] : (v[n / 2 - 1] + v[n / 2]) / 2);
  return round(Math.sqrt(v.reduce((a, b) => a + (b - sum / n) ** 2, 0) / n));
};
const HOW = [['sum', 'סכום'], ['mean', 'ממוצע'], ['median', 'חציון'], ['min', 'מינימום'], ['max', 'מקסימום'], ['std', 'סטיית תקן']];
const groupBy = (list, field) => { const g = new Map(); list.forEach((f) => { const k = field ? String(f.properties[field] ?? '—') : ''; if (!g.has(k)) g.set(k, []); g.get(k).push(f); }); return g; };

// שטח לרשת: התצוגה, תחום הנתונים או שכבת פוליגונים
function gridCells(turf, { shape, size, area, data, view }) {
  const source = area?.filter(isPoly);
  if (area && !source.length) fail('שכבת האזורים צריכה להיות שכבת פוליגונים.');
  const box = source ? turf.bbox(turf.featureCollection(source)) : data ? turf.bbox(turf.featureCollection(data)) : view;
  const w = dist([box[0], box[1]], [box[2], box[1]]), h = dist([box[0], box[1]], [box[0], box[3]]);
  limit((w * h) / (size * size * (shape === 'hex' ? 2.6 : 1)), 30000, 'התאים קטנים מדי לשטח הזה. הגדילו את גודל התא.');
  const pad = size / M_LAT, bb = [box[0] - pad, box[1] - pad, box[2] + pad, box[3] + pad];
  let cells = (shape === 'hex' ? turf.hexGrid(bb, size, { units: 'meters' }) : turf.squareGrid(bb, size, { units: 'meters' })).features;
  if (source) { const idx = indexed(turf, source); cells = cells.filter((c) => hits(turf, idx, turf.centroid(c)).length); }
  return cells;
}

// רצועה ברוחב אחיד סביב קו: כל נקודה מוזזת בניצב לכיוון הקו לשני הצדדים
function ribbon(coords, half) {
  const left = [], right = [];
  coords.forEach((c, i) => {
    const a = toXY(coords[Math.max(0, i - 1)]), b = toXY(coords[Math.min(coords.length - 1, i + 1)]);
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const dx = (-(b[1] - a[1]) / len) * half / mLon(32.55), dy = ((b[0] - a[0]) / len) * half / M_LAT;
    left.push([c[0] + dx, c[1] + dy]); right.push([c[0] - dx, c[1] - dy]);
  });
  return { type: 'Polygon', coordinates: [[...left, ...right.reverse(), left[0]]] };
}

// --- ניתוח לאורך קו: הקווים מחולקים למקטעים, וכל נקודה משויכת למקטע הקרוב אליה (עד מרחק נתון) ---
function alongLines(turf, lines, size, width, data) {
  const pieces = lines.filter(isLine).flatMap((l) => turf.flatten(l).features);
  if (!pieces.length) fail('לניתוח לאורך קו צריך לבחור שכבת קווים או לשרטט קו.');
  const total = pieces.reduce((s, l) => s + turf.length(l, { units: 'meters' }), 0);
  limit(total / size, 3000, 'המקטעים קצרים מדי לאורך הקו הזה. הגדילו את אורך המקטע.');
  const segments = pieces.flatMap((l) => turf.lineChunk(l, size, { units: 'meters' }).features)
    .map((line) => ({ line, length: turf.length(line, { units: 'meters' }), in: [] }))
    .filter((s) => s.length > 1);
  const xy = segments.map((s) => s.line.geometry.coordinates.map(toXY));
  limit(data.length * xy.reduce((n, c) => n + c.length, 0), 3e7, 'החישוב כבד מדי. הגדילו את אורך המקטע או סננו.');
  data.forEach((f) => {
    const p = toXY(pointOf(turf, f));
    let best = null, near = width;
    xy.forEach((c, i) => {
      for (let k = 1; k < c.length; k++) {
        const [ax, ay] = c[k - 1], dx = c[k][0] - ax, dy = c[k][1] - ay;
        const u = Math.max(0, Math.min(1, ((p[0] - ax) * dx + (p[1] - ay) * dy) / (dx * dx + dy * dy || 1)));
        const d = Math.hypot(p[0] - ax - u * dx, p[1] - ay - u * dy);
        if (d <= near) { near = d; best = segments[i]; }
      }
    });
    best?.in.push(f);
  });
  // כל מקטע מוצג כרצועה צרה לאורך הקו, עם קצוות ישרים כדי שמקטעים סמוכים לא יכסו זה את זה
  segments.forEach((s, i) => { s.n = i + 1; s.zone = ribbon(s.line.geometry.coordinates, Math.min(width, 25)); s.at = toXY(turf.along(s.line, s.length / 2, { units: 'meters' }).geometry.coordinates); });
  return segments;
}
// --- שדות קלט חוזרים ---
const layer = (key, label, geom, extra = {}) => ({ key, label, type: 'layer', geom, ...extra });
const number = (key, label, value, extra = {}) => ({ key, label, type: 'number', value, ...extra });
const select = (key, label, options, extra = {}) => ({ key, label, type: 'select', options, ...extra });
const field = (key, label, of, extra = {}) => ({ key, label, type: 'field', of, ...extra });
const check = (key, label, value = false) => ({ key, label, type: 'check', value });
const SHAPES = [['hex', 'משושים'], ['square', 'ריבועים']];
const AREA = layer('area', 'בתוך איזה שטח? (לא חובה)', 'polygon', { optional: true, none: 'תחום הנתונים' });
const LINE = layer('line', 'לאורך קו (לא חובה, למשל כביש)', 'line', { optional: true, none: 'בלי, על פני השטח' });
const WIDTH = number('width', 'מרחק מרבי מהקו (מטרים)', 50, { min: 5, when: (v) => !!v.line });

// --- הכלים ---
export const GROUPS = [['summarize', 'סיכום נתונים'], ['find', 'איתור'], ['pattern', 'ניתוח דפוסים'], ['near', 'קרבה'], ['manage', 'שכבות וגאומטריה'], ['terrain', 'שטח וגובה']];

export const TOOLS = [
  {
    id: 'within', group: 'summarize', icon: '▦', name: 'סיכום בתוך אזורים', desc: 'כמה ישויות, שטח או אורך יש בכל פוליגון, וסיכום של שדה מספרי.',
    inputs: [layer('zones', 'שכבת האזורים (פוליגונים)', 'polygon'), layer('data', 'מה לסכם?'), field('value', 'שדה מספרי (לא חובה)', 'data', { numeric: true, optional: true }), select('how', 'איך לסכם את השדה', HOW)],
    run({ turf, zones, data, value, how }) {
      limit(zones.length * data.length, 4e6, 'יש יותר מדי ישויות לחישוב הזה. סננו קודם.');
      const idx = indexed(turf, data);
      const out = zones.filter(isPoly).map((z) => {
        const inside = hits(turf, idx, z);
        const p = { ...z.properties, 'כמות': inside.length };
        const lines = inside.filter(isLine), polys = inside.filter(isPoly);
        if (lines.length) p['אורך בתוך האזור (מ׳)'] = round(lines.reduce((s, l) => s + lengthInside(turf, l, z), 0), 0);
        if (polys.length) p['שטח בתוך האזור (דונם)'] = round(polys.reduce((s, g) => { const x = turf.intersect(turf.featureCollection([g, z])); return s + (x ? turf.area(x) / 1000 : 0); }, 0));
        if (value) p[`${value} (${t(HOW.find((h) => h[0] === how)[1])})`] = stat(inside.map((f) => f.properties[value]), how);
        return feature(z.geometry, p);
      });
      return { features: out, renderer: graduate(out, 'כמות', 'blue') };
    },
  },
  {
    id: 'aggregate', group: 'summarize', icon: '⬢', name: 'צבירת נקודות לתאים', desc: 'מחלק את השטח למשושים או ריבועים וסופר כמה נקודות בכל תא.',
    inputs: [layer('data', 'שכבת נקודות'), select('shape', 'צורת התא', SHAPES, { when: (v) => !v.line }), number('size', 'גודל תא (מטרים)', 100, { min: 10 }), field('value', 'שדה מספרי (לא חובה)', 'data', { numeric: true, optional: true }), select('how', 'איך לסכם את השדה', HOW), AREA, LINE, WIDTH],
    run({ turf, data, shape, size, value, how, area, line, width }) {
      if (line) {
        const out = alongLines(turf, line, size, width, data).map((s) => {
          const p = { 'מקטע': s.n, 'כמות': s.in.length, 'ל-100 מ׳': round((s.in.length * 100) / s.length, 2) };
          if (value) p[`${value} (${t(HOW.find((h) => h[0] === how)[1])})`] = stat(s.in.map((f) => f.properties[value]), how);
          return feature(s.zone, p);
        });
        return { features: out, renderer: graduate(out, 'כמות') };
      }
      const cells = gridCells(turf, { shape, size, area, data });
      const idx = indexed(turf, data.map((f) => feature({ type: 'Point', coordinates: pointOf(turf, f) }, f.properties)));
      const out = [];
      cells.forEach((c) => {
        const inside = hits(turf, idx, c); if (!inside.length) return;
        const p = { 'כמות': inside.length };
        if (value) p[`${value} (${t(HOW.find((h) => h[0] === how)[1])})`] = stat(inside.map((f) => f.properties[value]), how);
        out.push(feature(c.geometry, p));
      });
      return { features: out, renderer: graduate(out, 'כמות') };
    },
  },
  {
    id: 'nearby', group: 'summarize', icon: '◎', name: 'סיכום בסביבה', desc: 'כמה ישויות נמצאות במרחק שתבחרו מכל ישות בשכבה.',
    inputs: [layer('centers', 'סביב מה?'), number('distance', 'מרחק (מטרים)', 100, { min: 1 }), layer('data', 'מה לספור?')],
    run({ turf, centers, distance, data }) {
      limit(centers.length, 1500, 'יש יותר מדי ישויות לחישוב הזה. סננו קודם.');
      const idx = indexed(turf, data);
      const out = centers.map((c) => { const zone = turf.buffer(c, distance, { units: 'meters' }); return feature(zone.geometry, { ...c.properties, 'כמות בסביבה': hits(turf, idx, zone).length }); });
      return { features: out, renderer: graduate(out, 'כמות בסביבה', 'blue') };
    },
  },
  {
    id: 'stats', group: 'summarize', icon: '∑', name: 'סטטיסטיקה לשדה', desc: 'סכום, ממוצע, חציון, קיצון וסטיית תקן, גם לפי קבוצות. התוצאה היא טבלה.', table: true,
    inputs: [layer('data', 'שכבה'), field('value', 'שדה מספרי', 'data', { numeric: true, size: true }), field('group', 'לקבץ לפי (לא חובה)', 'data', { optional: true })],
    run({ turf, data, value, group }) {
      const read = (f) => (value === '__size' ? Object.values(sizeProps(turf, f))[0] : f.properties[value]);
      const rows = [...groupBy(data, group)].sort((a, b) => b[1].length - a[1].length).map(([k, list]) => [k || t('הכול'), list.length, ...HOW.map(([h]) => stat(list.map(read), h) ?? '')]);
      return { table: { head: [group || '', 'כמות', ...HOW.map((h) => h[1])], rows } };
    },
  },
  {
    id: 'centers', group: 'summarize', icon: '✛', name: 'מרכז ופיזור', desc: 'המרכז הממוצע והחציוני, מרחק התקן ואליפסת הכיוון של התפוצה.',
    inputs: [layer('data', 'שכבה'), select('what', 'מה לחשב', [['mean', 'מרכז ממוצע'], ['median', 'מרכז חציוני'], ['circle', 'מעגל מרחק תקן'], ['ellipse', 'אליפסת כיוון']]), field('group', 'בנפרד לכל (לא חובה)', 'data', { optional: true })],
    run({ turf, data, what, group }) {
      const groups = [...groupBy(data, group)].filter(([, l]) => l.length >= (what === 'ellipse' || what === 'circle' ? 3 : 1)).slice(0, 40);
      const out = groups.map(([k, list]) => {
        const pts = turf.featureCollection(list.map((f) => turf.point(pointOf(turf, f))));
        const c = what === 'median' ? turf.centerMedian(pts) : turf.centerMean(pts);
        const centre = c.geometry.coordinates;
        const p = { 'קבוצה': k || t('הכול'), 'כמות': list.length };
        if (what === 'mean' || what === 'median') return feature(c.geometry, p);
        const sd = Math.sqrt(pts.features.reduce((s, x) => s + dist(x.geometry.coordinates, centre) ** 2, 0) / list.length);
        if (what === 'circle') return feature(turf.circle(centre, Math.max(sd, 1), { units: 'meters', steps: 72 }).geometry, { ...p, 'מרחק תקן (מ׳)': round(sd, 0) });
        // אליפסה לפי השונות המשותפת של הקואורדינטות
        const o = toXY(centre), xy = pts.features.map((x) => { const q = toXY(x.geometry.coordinates); return [q[0] - o[0], q[1] - o[1]]; });
        const [a, b, d] = [[0, 0], [0, 1], [1, 1]].map(([i, j]) => xy.reduce((s, q) => s + q[i] * q[j], 0) / xy.length);
        const th = 0.5 * Math.atan2(2 * b, a - d), mid = (a + d) / 2, r = Math.hypot((a - d) / 2, b);
        const major = Math.sqrt(2 * (mid + r)), minor = Math.sqrt(2 * Math.max(0, mid - r));
        const ring = Array.from({ length: 73 }, (_, i) => { const u = (i / 72) * 2 * Math.PI, x = major * Math.cos(u), y = minor * Math.sin(u); return [centre[0] + (x * Math.cos(th) - y * Math.sin(th)) / mLon(32.55), centre[1] + (x * Math.sin(th) + y * Math.cos(th)) / M_LAT]; });
        ring[72] = ring[0];
        return feature({ type: 'Polygon', coordinates: [ring] }, { ...p, 'ציר ארוך (מ׳)': round(major, 0), 'ציר קצר (מ׳)': round(minor, 0), 'כיוון (מעלות מצפון)': round((90 - (th * 180) / Math.PI + 180) % 180, 0) });
      });
      return { features: out, renderer: group ? byValues('קבוצה', out) : undefined };
    },
  },
  {
    id: 'join', group: 'summarize', icon: '⨝', name: 'צירוף לפי מיקום', desc: 'מוסיף לכל ישות את הנתונים של ישות משכבה אחרת שחופפת לה או קרובה אליה.',
    inputs: [layer('target', 'לאיזו שכבה להוסיף?'), layer('other', 'מאיזו שכבה לקחת?'), select('rel', 'קשר', [['intersects', 'חופפות או נוגעות'], ['near', 'במרחק עד...'], ['nearest', 'הקרובה ביותר']]), number('distance', 'מרחק (מטרים)', 50, { min: 0, when: (v) => v.rel === 'near' }), check('keep', 'להשאיר גם ישויות בלי התאמה', true)],
    run({ turf, target, other, rel, distance, keep }) {
      limit(target.length * other.length, 4e6, 'יש יותר מדי ישויות לחישוב הזה. סננו קודם.');
      const idx = indexed(turf, other), pts = rel === 'nearest' ? other.map((f) => pointOf(turf, f)) : null;
      const out = [];
      target.forEach((f) => {
        let found = [];
        if (rel === 'nearest') { const at = pointOf(turf, f); let best = 0; pts.forEach((p, i) => { if (dist(at, p) < dist(at, pts[best])) best = i; }); found = [other[best]]; }
        else found = hits(turf, idx, rel === 'near' ? turf.buffer(f, Math.max(distance, 0.5), { units: 'meters' }) : f);
        if (!found.length && !keep) return;
        const extra = {};
        Object.keys(other[0].properties).forEach((k) => { extra[k in f.properties ? `${k} (2)` : k] = found[0]?.properties[k] ?? ''; });
        out.push(feature(f.geometry, { ...f.properties, ...extra, 'מספר התאמות': found.length }));
      });
      return { features: out };
    },
  },
  {
    id: 'attrjoin', group: 'summarize', icon: '🔗', name: 'צירוף לפי שדה', desc: 'מחבר שתי שכבות לפי ערך משותף, למשל שם או קוד.',
    inputs: [layer('target', 'לאיזו שכבה להוסיף?'), field('a', 'השדה בשכבה הזו', 'target'), layer('other', 'מאיזו שכבה לקחת?'), field('b', 'השדה בשכבה השנייה', 'other')],
    run({ target, other, a, b }) {
      const map = new Map(); other.forEach((f) => { const k = String(f.properties[b]).trim().toLowerCase(); if (!map.has(k)) map.set(k, f); });
      let matched = 0;
      const out = target.map((f) => {
        const m = map.get(String(f.properties[a]).trim().toLowerCase()); if (m) matched++;
        const extra = {}; Object.keys(other[0].properties).forEach((k) => { extra[k in f.properties ? `${k} (2)` : k] = m?.properties[k] ?? ''; });
        return feature(f.geometry, { ...f.properties, ...extra });
      });
      return { features: out, note: `${t('נמצאה התאמה')}: ${matched} / ${target.length}` };
    },
  },
  { id: 'query', group: 'find', icon: '🔎', name: 'שאילתה וסינון', desc: 'סינון לפי ערכים, מיקום ומרחק, עם סיכום, טבלה וייצוא.' },
  {
    id: 'nearest', group: 'find', icon: '↔', name: 'איתור הקרוב ביותר', desc: 'לכל ישות מוצא את הישויות הקרובות אליה בשכבה אחרת, עם קו ומרחק.',
    inputs: [layer('from', 'מאיפה?'), layer('to', 'מה מחפשים?'), number('k', 'כמה קרובים לכל אחד', 1, { min: 1, max: 10 }), number('max', 'מרחק מרבי (מטרים, 0 = בלי הגבלה)', 0, { min: 0 })],
    run({ turf, from, to, k, max }) {
      limit(from.length * to.length, 4e6, 'יש יותר מדי ישויות לחישוב הזה. סננו קודם.');
      const targets = to.map((f) => [pointOf(turf, f), f]);
      const out = [];
      from.forEach((f) => {
        const a = pointOf(turf, f);
        targets.map(([b, g]) => [dist(a, b), b, g]).filter(([d]) => !max || d <= max).sort((x, y) => x[0] - y[0]).slice(0, k)
          .forEach(([d, b, g], i) => {
            const p = { ...f.properties, 'דירוג': i + 1, 'מרחק (מ׳)': round(d, 0) };
            Object.entries(g.properties).forEach(([key, v]) => { p[key in p ? `${key} (2)` : key] = v; });
            out.push(feature({ type: 'LineString', coordinates: [a, b] }, p));
          });
      });
      return { features: out };
    },
  },
  {
    id: 'centroids', group: 'find', icon: '•', name: 'נקודות מרכז', desc: 'נקודה אחת בתוך כל פוליגון או על כל קו.',
    inputs: [layer('data', 'שכבה')],
    run({ turf, data }) { return { features: data.map((f) => feature({ type: 'Point', coordinates: pointOf(turf, f) }, { ...f.properties, ...sizeProps(turf, f) })) }; },
  },
  {
    id: 'random', group: 'find', icon: '⁘', name: 'נקודות דגימה אקראיות', desc: 'מפזר נקודות אקראיות בתוך פוליגונים, לתכנון סקר או דגימה.',
    inputs: [layer('zones', 'שכבת פוליגונים', 'polygon'), number('count', 'נקודות בכל פוליגון', 10, { min: 1, max: 500 }), number('gap', 'מרווח מזערי בין נקודות (מטרים)', 10, { min: 0 })],
    run({ turf, zones, count, gap }) {
      limit(zones.length * count, 5000, 'יותר מדי נקודות. הקטינו את המספר או סננו את השכבה.');
      const out = [];
      zones.filter(isPoly).forEach((z, zi) => {
        const bb = turf.bbox(z), here = [];
        for (let tries = 0; here.length < count && tries < count * 200; tries++) {
          const p = [bb[0] + Math.random() * (bb[2] - bb[0]), bb[1] + Math.random() * (bb[3] - bb[1])];
          if (turf.booleanPointInPolygon(p, z) && !here.some((q) => dist(p, q) < gap)) here.push(p);
        }
        here.forEach((p, i) => out.push(feature({ type: 'Point', coordinates: p }, { 'אזור': zi + 1, 'מספר': i + 1, 'קו אורך': round(p[0], 6), 'קו רוחב': round(p[1], 6) })));
      });
      return { features: out };
    },
  },
  {
    id: 'density', group: 'pattern', icon: '🔥', name: 'מפת צפיפות', desc: 'איפה מרוכזות הישויות: צפיפות לדונם לפי רדיוס חיפוש (Kernel).',
    inputs: [layer('data', 'שכבה'), number('radius', 'רדיוס חיפוש (מטרים)', 150, { min: 10 }), select('shape', 'צורת התא', [...SHAPES].reverse()), number('size', 'גודל תא (מטרים)', 30, { min: 5 }), field('weight', 'שדה משקל (לא חובה)', 'data', { numeric: true, optional: true }), AREA],
    run({ turf, data, shape, radius, size, weight, area }) {
      const pts = data.map((f) => [toXY(pointOf(turf, f)), weight ? Number(f.properties[weight]) || 0 : 1]);
      const cells = gridCells(turf, { shape, size, area, data });
      limit(cells.length * pts.length, 6e7, 'החישוב כבד מדי. הגדילו את גודל התא.');
      const out = [];
      cells.forEach((c) => {
        const at = toXY(turf.centroid(c).geometry.coordinates);
        let sum = 0;
        for (const [p, w] of pts) { const d2 = (p[0] - at[0]) ** 2 + (p[1] - at[1]) ** 2; if (d2 < radius * radius) sum += w * (1 - d2 / (radius * radius)) ** 2; }
        if (sum > 0) out.push(feature(c.geometry, { 'צפיפות לדונם': round((sum * 3 * 1000) / (Math.PI * radius * radius), 3) }));
      });
      return { features: out, renderer: graduate(out, 'צפיפות לדונם') };
    },
  },
  {
    id: 'hotspot', group: 'pattern', icon: '♨', name: 'אזורים חמים וקרים', desc: 'איפה הריכוז גבוה או נמוך באופן מובהק סטטיסטית (Getis-Ord Gi*).',
    inputs: [layer('data', 'שכבה'), select('shape', 'צורת התא', SHAPES, { when: (v) => !v.line }), number('size', 'גודל תא או אורך מקטע (מטרים)', 100, { min: 20 }), field('value', 'שדה מספרי (ריק = ספירה)', 'data', { numeric: true, optional: true }), AREA, LINE, WIDTH],
    run({ turf, data, shape, size, value, area, line, width }) {
      let list;
      if (line) list = alongLines(turf, line, size, width, data).map((s) => ({ c: { geometry: s.zone }, at: s.at, in: s.in }));
      else {
        const cells = gridCells(turf, { shape, size, area, data });
        limit(cells.length, 4000, 'התאים קטנים מדי לשטח הזה. הגדילו את גודל התא.');
        const hull = area ? null : turf.convex(turf.featureCollection(data.map((f) => turf.point(pointOf(turf, f)))));
        const pts = indexed(turf, data.map((f) => feature({ type: 'Point', coordinates: pointOf(turf, f) }, f.properties)));
        list = cells.map((c) => ({ c, at: toXY(turf.centroid(c).geometry.coordinates), in: hits(turf, pts, c) }))
          .filter((x) => x.in.length || !hull || turf.booleanIntersects(x.c, hull));
      }
      if (list.length < 10) fail(line ? 'אין מספיק מקטעים לניתוח. קצרו את אורך המקטע.' : 'אין מספיק תאים לניתוח. הקטינו את גודל התא.');
      list.forEach((x) => { x.v = value ? stat(x.in.map((f) => f.properties[value]), 'mean') ?? 0 : x.in.length; });
      const n = list.length, mean = list.reduce((s, x) => s + x.v, 0) / n, sd = Math.sqrt(list.reduce((s, x) => s + x.v * x.v, 0) / n - mean * mean) || 1;
      const reach = size * (line ? 2.2 : shape === 'hex' ? 3.2 : 2.3); // בערך שתי טבעות של שכנים (לאורך קו: שני מקטעים לכל צד)
      const CLASSES = [['חם, ביטחון 99%', '#b2182b'], ['חם, ביטחון 95%', '#ef8a62'], ['חם, ביטחון 90%', '#fddbc7'], ['לא מובהק', '#eeeeee'], ['קר, ביטחון 90%', '#d1e5f0'], ['קר, ביטחון 95%', '#67a9cf'], ['קר, ביטחון 99%', '#2166ac']];
      const out = list.map((x) => {
        let w = 0, wx = 0;
        list.forEach((y) => { if (Math.hypot(x.at[0] - y.at[0], x.at[1] - y.at[1]) <= reach) { w += 1; wx += y.v; } });
        const den = sd * Math.sqrt((n * w - w * w) / (n - 1)) || 1;
        const z = (wx - mean * w) / den, a = Math.abs(z);
        const level = a >= 2.58 ? 0 : a >= 1.96 ? 1 : a >= 1.65 ? 2 : 3;
        return feature(x.c.geometry, { 'ערך בתא': x.v, 'ציון Z': round(z), 'דרגה': CLASSES[level === 3 ? 3 : z > 0 ? level : 6 - level][0] });
      });
      return { features: out, renderer: byClass('דרגה', CLASSES) };
    },
  },
  {
    id: 'clusters', group: 'pattern', icon: '✱', name: 'איתור אשכולות', desc: 'מקבץ נקודות קרובות לאשכולות (DBSCAN) ומסמן בודדות.',
    inputs: [layer('data', 'שכבה'), number('distance', 'מרחק מרבי בין שכנים (מטרים)', 50, { min: 1 }), number('min', 'מספר מזערי באשכול', 5, { min: 2 })],
    run({ turf, data, distance, min }) {
      limit(data.length, 8000, 'יש יותר מדי ישויות לחישוב הזה. סננו קודם.');
      const fc = turf.featureCollection(data.map((f) => turf.point(pointOf(turf, f), f.properties)));
      const done = turf.clustersDbscan(fc, distance / 1000, { minPoints: min, units: 'kilometers' });
      const out = done.features.map((f) => { const { cluster, dbscan, ...p } = f.properties; return feature(f.geometry, { ...p, 'אשכול': dbscan === 'noise' ? t('בודדת') : `${t('אשכול')} ${cluster + 1}` }); });
      const count = new Set(out.map((f) => f.properties['אשכול'])).size;
      return { features: out, renderer: byValues('אשכול', out), note: `${t('אשכולות')}: ${count - (done.features.some((f) => f.properties.dbscan === 'noise') ? 1 : 0)}` };
    },
  },
  {
    id: 'idw', group: 'pattern', icon: '≈', name: 'אינטרפולציה', desc: 'משטח רציף מערכים שנמדדו בנקודות (IDW).',
    inputs: [layer('data', 'שכבת נקודות'), field('value', 'שדה מספרי', 'data', { numeric: true }), select('shape', 'צורת התא', [...SHAPES].reverse()), number('size', 'גודל תא (מטרים)', 40, { min: 5 }), number('power', 'משקל המרחק', 2, { min: 1, max: 5 }), AREA],
    run({ turf, data, value, shape, size, power, area }) {
      const pts = data.filter((f) => typeof f.properties[value] === 'number').map((f) => [toXY(pointOf(turf, f)), f.properties[value]]);
      if (pts.length < 3) fail('אין מספיק ערכים מספריים בשדה.');
      const hull = area ? null : turf.convex(turf.featureCollection(data.map((f) => turf.point(pointOf(turf, f)))));
      let cells = gridCells(turf, { shape, size, area, data });
      if (hull) cells = cells.filter((c) => turf.booleanIntersects(c, hull));
      limit(cells.length * pts.length, 6e7, 'החישוב כבד מדי. הגדילו את גודל התא.');
      const out = cells.map((c) => {
        const at = toXY(turf.centroid(c).geometry.coordinates);
        let top = 0, bottom = 0;
        for (const [p, v] of pts) { const w = 1 / Math.max(1, Math.hypot(p[0] - at[0], p[1] - at[1])) ** power; top += w * v; bottom += w; }
        return feature(c.geometry, { 'ערך משוער': round(top / bottom, 3) });
      });
      return { features: out, renderer: graduate(out, 'ערך משוער', 'green') };
    },
  },
  {
    id: 'buffer', group: 'near', icon: '⭕', name: 'אזורי חיץ', desc: 'תחום במרחק נתון סביב ישויות. כמה מרחקים יוצרים טבעות.',
    inputs: [layer('data', 'שכבה'), { key: 'distances', label: 'מרחקים במטרים (מופרדים בפסיק)', type: 'text', value: '50' }, check('dissolve', 'איחוד חיצים חופפים', true)],
    run({ turf, data, distances, dissolve }) {
      const list = String(distances).split(',').map(Number).filter((d) => d > 0).sort((a, b) => a - b).slice(0, 8);
      if (!list.length) fail('כתבו לפחות מרחק אחד.');
      limit(data.length * list.length, dissolve ? 2500 : 8000, 'יש יותר מדי ישויות לחישוב הזה. סננו קודם.');
      const out = [];
      let inner = null;
      for (const d of list) {
        const zones = data.map((f) => { const b = turf.buffer(f, d, { units: 'meters' }); return b && feature(b.geometry, { ...f.properties, 'מרחק (מ׳)': d }); }).filter(Boolean);
        if (!dissolve) { out.push(...zones); continue; }
        const all = zones.length > 1 ? turf.union(turf.featureCollection(zones)) : zones[0];
        const ring = inner ? turf.difference(turf.featureCollection([all, inner])) : all;
        inner = all;
        if (ring) out.push(feature(ring.geometry, { 'מרחק (מ׳)': d, 'שטח (דונם)': round(turf.area(ring) / 1000) }));
      }
      if (!dissolve) out.sort((a, b) => b.properties['מרחק (מ׳)'] - a.properties['מרחק (מ׳)']);
      const colors = RAMPS.heat.slice().reverse();
      return { features: out, renderer: list.length > 1 ? byClass('מרחק (מ׳)', list.map((d, i) => [d, colors[i % colors.length]])) : undefined };
    },
  },
  {
    id: 'voronoi', group: 'near', icon: '⬡', name: 'תחומי השפעה', desc: 'לכל נקודה השטח שקרוב אליה יותר מאשר לאחרות (Voronoi / Thiessen).',
    inputs: [layer('data', 'שכבת נקודות'), AREA],
    run({ turf, data, area }) {
      limit(data.length, 3000, 'יש יותר מדי ישויות לחישוב הזה. סננו קודם.');
      const pts = data.map((f) => turf.point(pointOf(turf, f), f.properties));
      const bb = turf.bbox(turf.featureCollection(area || pts)), pad = 100 / M_LAT;
      const cells = turf.voronoi(turf.featureCollection(pts), { bbox: [bb[0] - pad, bb[1] - pad, bb[2] + pad, bb[3] + pad] }).features;
      const clip = area ? (area.length > 1 ? turf.union(turf.featureCollection(area)) : area[0]) : null;
      const out = [];
      cells.forEach((c, i) => {
        if (!c) return;
        const g = clip ? turf.intersect(turf.featureCollection([c, clip])) : c;
        if (g) out.push(feature(g.geometry, { ...pts[i].properties, 'שטח (דונם)': round(turf.area(g) / 1000) }));
      });
      return { features: out };
    },
  },
  {
    id: 'hull', group: 'near', icon: '⬠', name: 'תחום תפוצה', desc: 'הפוליגון הקטן ביותר שעוטף את הנקודות, גם בנפרד לכל קבוצה (למשל לכל מין).',
    inputs: [layer('data', 'שכבה'), field('group', 'בנפרד לכל (לא חובה)', 'data', { optional: true })],
    run({ turf, data, group }) {
      const out = [];
      [...groupBy(data, group)].forEach(([k, list]) => {
        const hull = turf.convex(turf.featureCollection(list.flatMap((f) => turf.explode(f).features)));
        if (hull) out.push(feature(hull.geometry, { 'קבוצה': k || t('הכול'), 'כמות': list.length, 'שטח (דונם)': round(turf.area(hull) / 1000) }));
      });
      return { features: out.sort((a, b) => b.properties['שטח (דונם)'] - a.properties['שטח (דונם)']), renderer: group ? byValues('קבוצה', out) : undefined };
    },
  },
  {
    id: 'overlay', group: 'manage', icon: '⧉', name: 'חפיפת שכבות', desc: 'חיתוך, מחיקה או איחוד בין שתי שכבות פוליגונים.',
    inputs: [layer('a', 'שכבה ראשונה (פוליגונים)', 'polygon'), layer('b', 'שכבה שנייה (פוליגונים)', 'polygon'), select('mode', 'פעולה', [['intersect', 'רק החלק המשותף'], ['erase', 'הראשונה פחות השנייה'], ['union', 'איחוד: כל החלקים']])],
    run({ turf, a, b, mode }) {
      const A = a.filter(isPoly), B = b.filter(isPoly);
      limit(A.length * B.length, 2e5, 'יש יותר מדי ישויות לחישוב הזה. סננו קודם.');
      const idx = indexed(turf, B), idxA = indexed(turf, A), out = [];
      const add = (g, p) => { if (g && turf.area(g) > 1) out.push(feature(g.geometry, { ...p, 'שטח (דונם)': round(turf.area(g) / 1000) })); };
      const minus = (f, others) => (others.length ? turf.difference(turf.featureCollection([f, ...others])) : f);
      if (mode !== 'erase') A.forEach((f) => hits(turf, idx, f).forEach((g) => {
        const p = { ...f.properties }; Object.entries(g.properties).forEach(([k, v]) => { p[k in p ? `${k} (2)` : k] = v; });
        add(turf.intersect(turf.featureCollection([f, g])), { ...p, 'מקור': t('משותף') });
      }));
      if (mode !== 'intersect') A.forEach((f) => add(minus(f, hits(turf, idx, f)), { ...f.properties, 'מקור': t('ראשונה') }));
      if (mode === 'union') B.forEach((f) => add(minus(f, hits(turf, idxA, f)), { ...f.properties, 'מקור': t('שנייה') }));
      const keys = [...new Set(out.flatMap((f) => Object.keys(f.properties)))];
      out.forEach((f) => { f.properties = Object.fromEntries(keys.map((k) => [k, f.properties[k] ?? ''])); });
      return { features: out, renderer: mode === 'union' ? byValues('מקור', out) : undefined };
    },
  },
  {
    id: 'clip', group: 'manage', icon: '✂', name: 'גזירה לפי תחום', desc: 'משאיר מהשכבה רק את מה שבתוך הפוליגונים שתבחרו, וחותך קווים ושטחים בגבול.',
    inputs: [layer('data', 'מה לגזור?'), layer('zones', 'לפי איזה תחום?', 'polygon')],
    run({ turf, data, zones }) {
      const polys = zones.filter(isPoly);
      if (!polys.length) fail('שכבת האזורים צריכה להיות שכבת פוליגונים.');
      limit(data.length * polys.length, 2e5, 'יש יותר מדי ישויות לחישוב הזה. סננו קודם.');
      const clip = polys.length > 1 ? turf.union(turf.featureCollection(polys)) : polys[0];
      const out = [];
      data.forEach((f) => {
        if (!turf.booleanIntersects(f, clip)) return;
        if (isPoly(f)) { const g = turf.intersect(turf.featureCollection([f, clip])); if (g) out.push(feature(g.geometry, { ...f.properties, 'שטח (דונם)': round(turf.area(g) / 1000) })); return; }
        if (!isLine(f)) { out.push(f); return; }
        const edges = turf.flatten(turf.polygonToLine(clip)).features;
        turf.flatten(f).features.forEach((line) => {
          let parts = [line];
          edges.forEach((e) => { parts = parts.flatMap((p) => { const s = turf.lineSplit(p, e).features; return s.length ? s : [p]; }); });
          parts.forEach((p) => { const len = turf.length(p, { units: 'meters' }); if (len > 0.5 && turf.booleanPointInPolygon(turf.along(p, len / 2, { units: 'meters' }), clip)) out.push(feature(p.geometry, { ...f.properties, 'אורך (מ׳)': round(len, 1) })); });
        });
      });
      return { features: out };
    },
  },
  {
    id: 'dissolve', group: 'manage', icon: '⬤', name: 'איחוד לפי שדה', desc: 'ממזג ישויות עם אותו ערך לישות אחת, עם סיכום.',
    inputs: [layer('data', 'שכבה'), field('group', 'איחוד לפי (ריק = הכול)', 'data', { optional: true })],
    run({ turf, data, group }) {
      limit(data.length, 4000, 'יש יותר מדי ישויות לחישוב הזה. סננו קודם.');
      const out = [...groupBy(data, group)].map(([k, list]) => {
        const parts = list.flatMap((f) => turf.flatten(f).features);
        let geometry;
        if (isPoly(list[0])) geometry = (list.length > 1 ? turf.union(turf.featureCollection(list.filter(isPoly))) : list[0]).geometry;
        else geometry = { type: isLine(list[0]) ? 'MultiLineString' : 'MultiPoint', coordinates: parts.map((p) => p.geometry.coordinates) };
        const f = feature(geometry, { 'קבוצה': k || t('הכול'), 'כמות': list.length });
        Object.assign(f.properties, sizeProps(turf, f));
        return f;
      });
      return { features: out, renderer: group ? byValues('קבוצה', out) : undefined };
    },
  },
  {
    id: 'merge', group: 'manage', icon: '⊕', name: 'מיזוג שכבות', desc: 'מחבר שתי שכבות מאותו סוג (נקודות, קווים או שטחים) לשכבה אחת.',
    inputs: [layer('a', 'שכבה ראשונה'), layer('b', 'שכבה שנייה')],
    run({ a, b, names }) {
      const kind = (f) => (isPoly(f) ? 1 : isLine(f) ? 2 : 3);
      if (kind(a[0]) !== kind(b[0])) fail('אפשר למזג רק שכבות מאותו סוג.');
      const keys = [...new Set([...Object.keys(a[0].properties), ...Object.keys(b[0].properties)])];
      const take = (list, name) => list.map((f) => feature(f.geometry, { ...Object.fromEntries(keys.map((k) => [k, f.properties[k] ?? ''])), 'שכבת מקור': name }));
      const out = [...take(a, names.a), ...take(b, names.b)];
      return { features: out, renderer: byValues('שכבת מקור', out) };
    },
  },
  {
    id: 'grid', group: 'manage', icon: '▥', name: 'יצירת רשת', desc: 'רשת משושים או ריבועים ממוספרים, לסקרים ולדיגום.',
    inputs: [select('shape', 'צורת התא', SHAPES), number('size', 'גודל תא (מטרים)', 100, { min: 10 }), layer('area', 'בתוך איזה שטח? (לא חובה)', 'polygon', { optional: true, none: 'התצוגה הנוכחית' })],
    run({ turf, shape, size, area, view }) {
      const cells = gridCells(turf, { shape, size, area, view });
      return { features: cells.map((c, i) => feature(c.geometry, { 'תא': i + 1, 'שטח (דונם)': round(turf.area(c) / 1000) })) };
    },
  },
  {
    id: 'calc', group: 'manage', icon: 'ƒ', name: 'חישוב שדה', desc: 'מוסיף שדה מחושב: פעולה בין שדות, או בין שדה למספר.',
    inputs: [layer('data', 'שכבה'), field('a', 'שדה ראשון', 'data', { numeric: true, size: true }), select('op', 'פעולה', [['+', '+'], ['-', '−'], ['*', '×'], ['/', '÷']]), field('b', 'שדה שני (ריק = מספר קבוע)', 'data', { numeric: true, size: true, optional: true }), number('n', 'מספר קבוע', 1, { when: (v) => !v.b }), { key: 'name', label: 'שם השדה החדש', type: 'text', value: 'תוצאה' }],
    run({ turf, data, a, op, b, n, name }) {
      const read = (f, key) => (key === '__size' ? Object.values(sizeProps(turf, f))[0] : f.properties[key]);
      const out = data.map((f) => {
        const x = Number(read(f, a)), y = b ? Number(read(f, b)) : n;
        const v = op === '+' ? x + y : op === '-' ? x - y : op === '*' ? x * y : y ? x / y : NaN;
        return feature(f.geometry, { ...f.properties, [name || 'תוצאה']: isFinite(v) ? round(v, 4) : null });
      });
      return { features: out, renderer: graduate(out, name || 'תוצאה', 'blue') };
    },
  },
  {
    id: 'elevation', group: 'terrain', icon: '⛰', name: 'הוספת גובה ושיפוע', desc: 'מוסיף לכל ישות גובה מעל פני הים, שיפוע ומפנה, לפי מודל הגבהים.',
    inputs: [layer('data', 'שכבה')],
    async run({ turf, data }) {
      limit(data.length, 2000, 'יש יותר מדי ישויות לחישוב הזה. סננו קודם.');
      const out = [];
      for (let i = 0; i < data.length; i += 40) {
        out.push(...await Promise.all(data.slice(i, i + 40).map(async (f) => {
          const [lon, lat] = pointOf(turf, f);
          const [h, ter] = await Promise.all([elev(lon, lat), terrainAt(lon, lat)]);
          return feature(f.geometry, { ...f.properties, 'גובה (מ׳)': round(h, 1), 'שיפוע (מעלות)': round(ter.slope, 1), 'מפנה': t(ter.aspectName) });
        })));
      }
      return { features: out, renderer: graduate(out, 'גובה (מ׳)', 'green') };
    },
  },
];
