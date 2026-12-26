// חתך גובה לאורך קו: דגימת גובה ממודל הגובה (אריחי Terrarium, כמו ב-3D), גרף SVG, עלייה/ירידה, וסמן על המפה בזמן מעבר על הגרף
import { t } from './i18n.js';
const TILE = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png';
export const Z = 14; // רזולוציה של כ-10 מ' לפיקסל בקו הרוחב של רמת הנדיב
const tiles = new Map();
export function tile(x, y) {
  const k = `${x}/${y}`;
  if (!tiles.has(k)) tiles.set(k, new Promise((res, rej) => {
    const im = new Image(); im.crossOrigin = 'anonymous';
    im.onload = () => { const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.drawImage(im, 0, 0); res(g.getImageData(0, 0, 256, 256).data); };
    im.onerror = rej; im.src = TILE.replace('{z}', Z).replace('{x}', x).replace('{y}', y);
  }));
  return tiles.get(k);
}
const rad = (d) => (d * Math.PI) / 180;
const dist = (a, b) => { const h = Math.sin(rad(b[1] - a[1]) / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(rad(b[0] - a[0]) / 2) ** 2; return 2 * 6371008.8 * Math.asin(Math.sqrt(h)); };
export function px(lon, lat) { const n = 2 ** Z, s = Math.sin(rad(lat)); return [((lon + 180) / 360) * n * 256, (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n * 256]; }
export async function elev(lon, lat) { // גובה בינארי-ליניארי משני פיקסלים סמוכים
  const [X, Y] = px(lon, lat);
  const f = (xx, yy) => tile(Math.floor(xx / 256), Math.floor(yy / 256)).then((d) => { const i = ((Math.floor(yy) % 256) * 256 + (Math.floor(xx) % 256)) * 4; return d[i] * 256 + d[i + 1] + d[i + 2] / 256 - 32768; });
  const x0 = Math.floor(X - 0.5), y0 = Math.floor(Y - 0.5), fx = X - 0.5 - x0, fy = Y - 0.5 - y0;
  const [a, b, c, d] = await Promise.all([f(x0, y0), f(x0 + 1, y0), f(x0, y0 + 1), f(x0 + 1, y0 + 1)]);
  return a * (1 - fx) * (1 - fy) + b * fx * (1 - fy) + c * (1 - fx) * fy + d * fx * fy;
}

// מחזיר [{d: מרחק במטרים, h: גובה, p: [lon,lat]}] בדגימה אחידה לאורך הקו
export async function sampleProfile(pts, n = 120) {
  const cum = [0]; pts.forEach((p, i) => i && cum.push(cum[i - 1] + dist(pts[i - 1], p)));
  const total = cum[cum.length - 1];
  const out = [];
  for (let k = 0; k <= n; k++) {
    const d = (total * k) / n; let i = 1; while (i < cum.length - 1 && cum[i] < d) i++;
    const t = cum[i] === cum[i - 1] ? 0 : (d - cum[i - 1]) / (cum[i] - cum[i - 1]);
    out.push({ d, p: [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t] });
  }
  await Promise.all(out.map(async (o) => { o.h = await elev(o.p[0], o.p[1]); }));
  return out;
}

let dock, marker, unhighlight, resizer;
export function closeProfile() { dock?.remove(); dock = null; marker?.remove(); marker = null; unhighlight?.(); unhighlight = null; resizer?.disconnect(); resizer = null; }

// שמות של אזורים שלמים: לא מוצגים על החתך, כי הם לא מציינים נקודה לאורך הדרך
const AREA_NAMES = /^(רמת הנדיב|פארק הטבע|גני הזיכרון|בקעת הנדיב|רצועת החיץ|אזור תעשייה|בנימינה|קיסריה|בית חנניה|זכרון יעקב.*)$/;

// נקודות ליד המסלול שאינן מוצגות על חתכים
const SKIP_NAMES = /מרכז המבקרים מעל/;

// שמות מקומות קרובים לקו (עד 250 מ'): לכל שם המרחק לאורך הקו. S = דגימות {d, p}; ממוין לפי חשיבות
export async function placeMarks(ctx, S) {
  const marks = [];
  try {
    const PR = { 'הכי ענק': 0, 'ענק': 1, 'גדול': 2, 'בינוני': 3, 'נחל': 3 };
    ((await ctx.getPlaces?.()) || []).forEach((f) => {
      const c = f.geometry?.coordinates; const nm = f.properties?.LabelHeb?.trim(); if (!c || !nm) return;
      let best = 1e9, bi = 0; S.forEach((o, i) => { const dd = dist(o.p, c); if (dd < best) { best = dd; bi = i; } });
      if (best <= 250 && !/ענק/.test(f.properties.LabelSize || '') && !AREA_NAMES.test(nm) && !SKIP_NAMES.test(nm)) marks.push({ nm, d: S[bi].d, pr: PR[f.properties.LabelSize] ?? 4, dist: best });
    });
    marks.sort((a, b) => a.pr - b.pr || a.dist - b.dist);
  } catch { /* בלי שמות */ }
  return marks;
}

// פריסת השמות בשורות בלי חפיפה, לפי הרוחב המשוער של כל שם; שם בקצה הגרף מוזז פנימה
export function placeRows(marks, x, W, count = 2) {
  const rows = Array.from({ length: count }, () => []), shown = [];
  marks.forEach((m) => {
    const w = m.nm.length * 7 + 14, f = x(m) / W, a = x(m) - w * f, b = a + w;
    const row = rows.findIndex((r) => r.every(([c, e]) => b < c - 6 || a > e + 6));
    if (row >= 0) { rows[row].push([a, b]); shown.push({ ...m, row }); }
  });
  return shown;
}

// הבלטת הקו שעליו נבנה החתך: הילה לבנה וקו עבה בצבע המקורי של הקו (קו ששורטט ידנית: כתום), מתחת לשמות.
// original = { color: ביטוי הצבע של שכבת המקור, properties: נתוני הישות }. נשמרת גם אחרי החלפת מפת רקע
function highlight(map, pts, original) {
  const draw = () => {
    if (!map.getSource('prof-line')) map.addSource('prof-line', { type: 'geojson', data: { type: 'Feature', properties: original?.properties || {}, geometry: { type: 'LineString', coordinates: pts } } });
    const L = map.getStyle().layers, last = L.map((l) => l.type === 'line' && !l.id.startsWith('prof-')).lastIndexOf(true);
    // מתחת לסמלי הנקודות; אם אין שכבת נקודות, מעל קווי השכבות ומתחת לשמות
    const points = L.find((l) => (l.type === 'circle' || l.type === 'symbol') && /^src-.*-(pt|dot|cl)$/.test(l.id))?.id;
    const before = points || L.slice(last + 1).find((l) => l.type === 'symbol')?.id;
    [['prof-line-glow', '#ffffff', 11, 0.9], ['prof-line-core', original?.color || '#e8590c', 5, 1]].forEach(([id, color, width, opacity]) => {
      if (!map.getLayer(id)) map.addLayer({ id, type: 'line', source: 'prof-line', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': color, 'line-width': width, 'line-opacity': opacity } }, before);
    });
  };
  const again = () => { if (!map.getLayer('prof-line-core')) draw(); };
  draw(); map.on('styledata', again);
  return () => { map.off('styledata', again); ['prof-line-glow', 'prof-line-core'].forEach((id) => map.getLayer(id) && map.removeLayer(id)); if (map.getSource('prof-line')) map.removeSource('prof-line'); };
}

export async function showProfile(ctx, pts, name = '', original) {
  closeProfile();
  dock = document.createElement('div'); dock.className = 'tbl-dock prof-dock';
  dock.innerHTML = '<div class="tbl-head"><b class="prof-title">חתך גובה</b><span class="tbl-count">מחשב…</span><button type="button" class="tbl-x" aria-label="סגירה">×</button></div><div class="prof-body"></div>';
  document.querySelector('.map-area').appendChild(dock);
  dock.querySelector('.tbl-x').addEventListener('click', closeProfile);
  if (name) { // שם השביל שנבחר בכותרת, והבלטה שלו על המפה
    const title = dock.querySelector('.prof-title'); title.dataset.i18nSkip = ''; title.textContent = `${t('חתך גובה')}${name.startsWith('שביל') ? ' ' : ' – '}${name}`;
  }
  unhighlight = highlight(ctx.map, pts, original);
  const body = dock.querySelector('.prof-body'), info = dock.querySelector('.tbl-count');
  let S;
  try { S = await sampleProfile(pts); } catch { info.textContent = 'שגיאה בטעינת נתוני גובה'; return; }
  if (!dock) return;
  // החלקה קלה (ממוצע נע) כדי שרעש הדגימה לא ייחשב כעלייה/ירידה
  const hs = S.map((_, i) => { const a = S.slice(Math.max(0, i - 2), i + 3); return a.reduce((s, o) => s + o.h, 0) / a.length; });
  let up = 0, down = 0; hs.forEach((h, i) => { if (i) { const dh = h - hs[i - 1]; dh > 0 ? (up += dh) : (down -= dh); } });
  const total = S[S.length - 1].d, mn = Math.min(...hs), mx = Math.max(...hs);
  info.textContent = `אורך ${total >= 1000 ? (total / 1000).toFixed(2) + ' ק"מ' : Math.round(total) + " מ'"} · גובה ${Math.round(mn)}–${Math.round(mx)} מ' · עלייה ${Math.round(up)} מ' · ירידה ${Math.round(down)} מ'`;
  const H = 190, L = 44, R = 10, T = 12, B = 26;
  let W = 800; // רוחב הגרף בפיקסלים של המסך, כדי שהכתוביות לא יימתחו
  const x = (d) => L + (total ? d / total : 0) * (W - L - R);
  const pad = Math.max(5, (mx - mn) * 0.1), lo = mn - pad, hi = mx + pad;
  const y = (h) => T + (1 - (h - lo) / (hi - lo)) * (H - T - B);
  const ticks = [0, 1, 2, 3].map((i) => lo + ((hi - lo) * i) / 3);
  const marks = await placeMarks(ctx, S);
  const draw = () => {
  W = Math.max(280, body.clientWidth - 24);
  // הנתיב מחושב בכל ציור, לפי רוחב הגרף הנוכחי
  const path = hs.map((h, i) => `${i ? 'L' : 'M'}${x(S[i].d).toFixed(1)},${y(h).toFixed(1)}`).join('');
  const shown = placeRows(marks, (m) => x(m.d), W);
  body.innerHTML = `<div class="prof-places">${shown.map((m) => `<span style="left:${(x(m.d) / W) * 100}%;transform:translateX(-${(x(m.d) / W) * 100}%);top:${m.row * 16}px" title="${Math.round(m.dist)} מ' מהקו">${m.nm}</span>`).join('')}</div><svg viewBox="0 0 ${W} ${H}" class="prof-svg" direction="ltr">
    ${shown.map((m) => `<line x1="${x(m.d)}" x2="${x(m.d)}" y1="${T}" y2="${H - B}" stroke="#8aa3ad" stroke-dasharray="2 3"/>`).join('')}${ticks.map((v) => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#e3ebee"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end" font-size="11" fill="#5b6b73">${Math.round(v)}</text>`).join('')}
    <path d="${path}L${x(total)},${H - B}L${L},${H - B}Z" fill="#0e6b87" fill-opacity=".18"/><path d="${path}" fill="none" stroke="#0e6b87" stroke-width="2"/>
    <line class="prof-cur" y1="${T}" y2="${H - B}" stroke="#e8590c" stroke-width="1.5" visibility="hidden"/>
    <text x="${L}" y="${H - 8}" font-size="11" fill="#5b6b73">0</text><text x="${W - R}" y="${H - 8}" text-anchor="end" font-size="11" fill="#5b6b73">${total >= 1000 ? (total / 1000).toFixed(1) + ' ק"מ' : Math.round(total) + " מ'"}</text></svg><div class="prof-tip" hidden></div>`;
  const svg = body.querySelector('svg'), cur = svg.querySelector('.prof-cur'), tip = body.querySelector('.prof-tip');
  svg.addEventListener('pointermove', (e) => {
    const r = svg.getBoundingClientRect(); const vx = ((e.clientX - r.left) / r.width) * W;
    const t = Math.min(1, Math.max(0, (vx - L) / (W - L - R))); const i = Math.round(t * (S.length - 1));
    cur.setAttribute('x1', x(S[i].d)); cur.setAttribute('x2', x(S[i].d)); cur.setAttribute('visibility', 'visible');
    tip.hidden = false; tip.textContent = `${Math.round(hs[i])} מ' · ${Math.round(S[i].d)} מ' מההתחלה`;
    if (!marker) { const el = document.createElement('div'); el.className = 'prof-marker'; marker = new maplibregl.Marker({ element: el }).setLngLat(S[i].p).addTo(ctx.map); }
    marker.setLngLat(S[i].p);
  });
  svg.addEventListener('pointerleave', () => { cur.setAttribute('visibility', 'hidden'); tip.hidden = true; marker?.remove(); marker = null; });
  };
  draw();
  let width = body.clientWidth;
  resizer = new ResizeObserver(() => { if (dock && body.clientWidth !== width) { width = body.clientWidth; draw(); } });
  resizer.observe(body);
}

// שיפוע ומפנה בנקודה (שיטת Horn על 8 שכנים במרחק 30 מ', כמו רזולוציית מודל הגובה)
const DIRS = ['צפון', 'צפון-מזרח', 'מזרח', 'דרום-מזרח', 'דרום', 'דרום-מערב', 'מערב', 'צפון-מערב'];
export async function terrainAt(lon, lat, h = 30) {
  const dLat = h / 111320, dLon = h / (111320 * Math.cos(rad(lat)));
  const g = await Promise.all([[-1, 1], [0, 1], [1, 1], [-1, 0], [0, 0], [1, 0], [-1, -1], [0, -1], [1, -1]].map(([i, j]) => elev(lon + i * dLon, lat + j * dLat)));
  const [a, b, c, d, e, f, g1, h1, i1] = g; // שורה עליונה = צפון
  const dzdx = ((c + 2 * f + i1) - (a + 2 * d + g1)) / (8 * h), dzdy = ((a + 2 * b + c) - (g1 + 2 * h1 + i1)) / (8 * h);
  const slope = Math.atan(Math.hypot(dzdx, dzdy)) * 180 / Math.PI;
  let aspect = null, name = 'מישורי';
  if (slope >= 1) { aspect = (Math.atan2(-dzdx, -dzdy) * 180 / Math.PI + 360) % 360; name = DIRS[Math.round(aspect / 45) % 8]; }
  return { elev: e, slope, percent: Math.tan(slope * Math.PI / 180) * 100, aspect, aspectName: name };
}
