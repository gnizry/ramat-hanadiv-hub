// דוח אזור: מסמנים שטח (או לוקחים את גבול הפארק) ומקבלים דף להדפסה / PDF: שטח, גבהים ושיפועים,
// מה יש בשטח לפי שכבות האטלס, מדד הצמחייה מתצלום לוויין וגשם בשנה האחרונה. הכל מחושב בדפדפן.
import { elev, terrainAt } from './mapgl-profile.js';
import { areaIndex } from './mapgl-remote.js';
import { t, lang } from './i18n.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (v, d = 0) => v.toLocaleString(lang === 'en' ? 'en-US' : 'he-IL', { maximumFractionDigits: d });
const BOUNDARY = 'abbaafda33bc457998158d8bf818107f';
const HIDDEN = /^(objectid|fid|globalid|shape|shape__area|shape__length|creationdate|creator|editdate|editor)$/i;

// --- גאומטריה (קירוב מישורי מקומי, מספיק לשטחים בגודל הפארק) ----------------------------------
const M = (lat) => [111320 * Math.cos((lat * Math.PI) / 180), 110940];
const inRing = ([x, y], r) => { let odd = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > y) !== (r[j][1] > y) && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) odd = !odd; return odd; };
const inPoly = (p, rings) => rings.reduce((odd, r) => (inRing(p, r) ? !odd : odd), false);
const polysOf = (g) => (g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : []);
const linesOf = (g) => (g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : []);
const pointsOf = (g) => (g.type === 'Point' ? [g.coordinates] : g.type === 'MultiPoint' ? g.coordinates : []);
function ringArea(r) { const [kx, ky] = M(r[0][1]); let s = 0; for (let i = 1; i < r.length; i++) s += (r[i - 1][0] - r[0][0]) * (r[i][1] - r[0][1]) - (r[i][0] - r[0][0]) * (r[i - 1][1] - r[0][1]); return Math.abs((s * kx * ky) / 2); }
const meters = (a, b) => { const [kx, ky] = M(a[1]); return Math.hypot((b[0] - a[0]) * kx, (b[1] - a[1]) * ky); };
// אורך הקו שנמצא בתוך השטח: חלוקה לקטעים של כ-10 מ'
function lengthInside(line, rings) {
  let sum = 0;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], b = line[i], len = meters(a, b), n = Math.max(1, Math.ceil(len / 10));
    for (let k = 0; k < n; k++) { const m = (k + 0.5) / n; if (inPoly([a[0] + (b[0] - a[0]) * m, a[1] + (b[1] - a[1]) * m], rings)) sum += len / n; }
  }
  return sum;
}
// רשת נקודות אחידה בתוך השטח
function grid(rings, want = 2500) {
  const xs = rings[0].map((p) => p[0]), ys = rings[0].map((p) => p[1]), [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const [kx, ky] = M((y0 + y1) / 2), step = Math.max(5, Math.sqrt(ringArea(rings[0]) / want));
  const out = [];
  for (let y = y0 + step / ky / 2; y < y1; y += step / ky) for (let x = x0 + step / kx / 2; x < x1; x += step / kx) if (inPoly([x, y], rings)) out.push([x, y]);
  return out;
}
const top = (map, k = 6) => [...map].sort((a, b) => b[1] - a[1]).slice(0, k);

// שדה קטגוריה מתאים לפירוט: של הסימול, ואחרת שדה טקסט עם מעט ערכים
function categoryField(L, features) {
  const r = L.meta?.drawingInfo?.renderer;
  const tried = [L.cfg?.lineLabels, L.cfg?.unitField, r?.field1, ...(L.meta?.fields || []).filter((f) => f.type === 'esriFieldTypeString' && !HIDDEN.test(f.name)).map((f) => f.name)].filter(Boolean);
  return tried.find((name) => { const n = new Set(features.map((f) => f.properties?.[name]).filter((v) => v != null && v !== '')).size; return n > 1 && n <= Math.max(12, features.length / 3) && n <= 60; });
}

// מה יש בתוך השטח משכבה אחת; מחזיר null אם אין כלום
function summarize(title, L, features, rings, cells, areaDunam) {
  const field = categoryField(L, features);
  const key = (f) => (field ? String(f.properties?.[field] ?? '—') : '');
  const counts = new Map(), add = (k, v) => counts.set(k, (counts.get(k) || 0) + v);
  const kind = features[0]?.geometry?.type || '';
  if (/Point/.test(kind)) {
    features.forEach((f) => pointsOf(f.geometry || {}).forEach((p) => { if (inPoly(p, rings)) add(key(f), 1); }));
    const total = [...counts.values()].reduce((s, v) => s + v, 0);
    return total ? { title, total: `${num(total)} ${t('נקודות')}`, rows: field ? top(counts).map(([k, v]) => [k, num(v)]) : [] } : null;
  }
  if (/Line/.test(kind)) {
    features.forEach((f) => linesOf(f.geometry || {}).forEach((l) => { const m = lengthInside(l, rings); if (m) add(key(f), m); }));
    const total = [...counts.values()].reduce((s, v) => s + v, 0);
    return total > 1 ? { title, total: `${num(total / 1000, 2)} ${t('ק"מ')}`, rows: field ? top(counts).map(([k, v]) => [k, `${num(v / 1000, 2)} ${t('ק"מ')}`]) : [] } : null;
  }
  // פוליגונים: שיעור הכיסוי לפי נקודות הרשת
  const polys = features.flatMap((f) => polysOf(f.geometry || {}).map((r) => {
    const xs = r[0].map((p) => p[0]), ys = r[0].map((p) => p[1]);
    return { r, f, box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] };
  }));
  let covered = 0;
  for (const c of cells) {
    const hit = polys.find((p) => c[0] >= p.box[0] && c[0] <= p.box[2] && c[1] >= p.box[1] && c[1] <= p.box[3] && inPoly(c, p.r));
    if (hit) { covered++; add(key(hit.f), 1); }
  }
  const dunam = (n) => `${num((n / cells.length) * areaDunam, areaDunam < 100 ? 1 : 0)} ${t('דונם')} (${num((n / cells.length) * 100)}%)`;
  return covered ? { title, total: dunam(covered), rows: field ? top(counts).map(([k, v]) => [k, dunam(v)]) : [] } : null;
}

export function initReport(ctx) {
  const { map } = ctx;
  const area = document.querySelector('.map-area'), menu = document.querySelector('#tools-menu');
  menu.insertAdjacentHTML('beforeend', '<button data-rep="open">דוח אזור</button>');
  const panel = document.createElement('div'); panel.className = 'acct-panel tools-panel an-panel'; panel.hidden = true; area.appendChild(panel);
  const q = (s) => panel.querySelector(s);
  let pts = [], drawing = false;
  const layers = () => ctx.allLayers.filter((l) => l.style !== 'contours' && l.style !== 'places' && l.category.id !== 'imagery' && l.itemId !== BOUNDARY);

  function show(ring, open) {
    const data = { type: 'FeatureCollection', features: ring.length > 1 ? [{ type: 'Feature', properties: {}, geometry: ring.length > 2 && !open ? { type: 'Polygon', coordinates: [[...ring, ring[0]]] } : { type: 'LineString', coordinates: ring } }] : [] };
    if (!map.getSource('rep-area')) {
      map.addSource('rep-area', { type: 'geojson', data });
      map.addLayer({ id: 'rep-area-f', type: 'fill', source: 'rep-area', filter: ['==', ['geometry-type'], 'Polygon'], paint: { 'fill-color': '#d9480f', 'fill-opacity': 0.08 } });
      map.addLayer({ id: 'rep-area-l', type: 'line', source: 'rep-area', paint: { 'line-color': '#d9480f', 'line-width': 2.5, 'line-dasharray': [2, 1.5] } });
    } else map.getSource('rep-area').setData(data);
    ['rep-area-f', 'rep-area-l'].forEach((l) => map.moveLayer(l));
  }
  const stop = () => { drawing = false; window.__drawing = false; map.getCanvas().style.cursor = ''; setTimeout(() => map.doubleClickZoom.enable(), 300); };
  map.on('click', (e) => { if (!drawing) return; pts.push([e.lngLat.lng, e.lngLat.lat]); show(pts); if (pts.length >= 3) q('[data-finish]').hidden = false; });
  function finish() {
    if (!drawing || pts.length < 3) return;
    pts = pts.filter((p, i) => !i || meters(p, pts[i - 1]) > 1); // לחיצה כפולה מוסיפה נקודה כפולה
    stop(); show(pts); build([[[...pts, pts[0]]]]);
  }
  map.on('dblclick', (e) => { if (drawing) { e.preventDefault(); finish(); } });

  const say = (text) => { const m = q('[data-msg]'); if (m) m.textContent = text; };
  function open() {
    menu.hidden = true;
    document.querySelector('.tools-panel:not([hidden]) .tbl-x')?.click();
    const on = new Set([...ctx.mounted]);
    panel.innerHTML = `<div class="acct-head"><b>דוח אזור</b><button type="button" class="tbl-x" aria-label="סגירה">×</button></div>
      <div class="acct-msg">בוחרים שכבות לדוח ומסמנים שטח. שכבות דולקות כבר מסומנות.</div>
      <details class="src-group"><summary>שכבות בדוח <small data-count></small></summary><input type="search" data-f placeholder="חיפוש שכבה…"><div class="cad-layers" data-layers></div></details>
      <button type="button" class="acct-more an-run" data-draw>שרטוט שטח במפה</button>
      <button type="button" class="acct-more" data-finish hidden>סיום השטח</button>
      <button type="button" class="acct-more" data-park>דוח לכל תחום הפארק</button>
      <div class="acct-msg" data-msg></div>`;
    const box = q('[data-layers]');
    const count = () => { q('[data-count]').textContent = box.querySelectorAll('input:checked').length; };
    layers().forEach((l) => {
      const row = document.createElement('label'); row.className = 'an-check';
      row.innerHTML = `<input type="checkbox" value="${esc(ctx.layerKey(l))}" ${on.has(ctx.layerKey(l)) ? 'checked' : ''}> <span>${esc(l.title)}</span>`;
      row.dataset.name = l.title; box.append(row);
    });
    box.addEventListener('change', count); count();
    q('[data-f]').addEventListener('input', (e) => box.querySelectorAll('label').forEach((r) => { r.hidden = !r.dataset.name.includes(e.target.value.trim()); }));
    panel.hidden = false;
    q('.tbl-x').addEventListener('click', () => { stop(); panel.hidden = true; if (map.getSource('rep-area')) show([]); });
    q('[data-draw]').addEventListener('click', () => { pts = []; show(pts); drawing = true; window.__drawing = true; map.doubleClickZoom.disable(); map.getCanvas().style.cursor = 'crosshair'; say(t('לוחצים על המפה להוספת נקודות, ולחיצה כפולה לסיום.')); });
    q('[data-finish]').addEventListener('click', finish);
    q('[data-park]').addEventListener('click', async () => {
      stop(); say(t('טוען…'));
      try {
        const L = await ctx.load(ctx.allLayers.find((l) => l.itemId === BOUNDARY));
        // שכבת הגבול היא פוליגון או קו סגור
        const g = L.geojson.features.map((f) => f.geometry);
        let rings = g.flatMap(polysOf);
        if (!rings.length) rings = g.flatMap(linesOf).sort((a, b) => b.length - a.length).slice(0, 1).map((l) => [[...l, l[0]]]);
        const main = rings.sort((a, b) => ringArea(b[0]) - ringArea(a[0]))[0];
        show(main[0].slice(0, -1)); build([main]);
      } catch (e) { console.warn(e); say(t('לא ניתן לטעון את הנתונים.')); }
    });
  }
  menu.querySelector('[data-rep="open"]').addEventListener('click', open);

  async function snapshot(ring) {
    const xs = ring.map((p) => p[0]), ys = ring.map((p) => p[1]);
    map.fitBounds([[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]], { padding: 60, animate: false, maxZoom: 17 });
    await Promise.race([new Promise((ok) => map.once('idle', ok)), new Promise((ok) => setTimeout(ok, 8000))]);
    return map.getCanvas().toDataURL('image/jpeg', 0.85);
  }

  async function build(polys) {
    const rings = polys[0];
    const size = ringArea(rings[0]), dunam = size / 1000;
    const perimeter = rings[0].reduce((s, p, i) => (i ? s + meters(rings[0][i - 1], p) : 0), 0);
    say(t('מכין את הדוח…'));
    const cells = grid(rings);
    if (!cells.length) return say(t('השטח קטן מדי.'));
    const image = await snapshot(rings[0]);

    // גבהים ושיפועים
    const sample = cells.filter((_, i) => i % Math.max(1, Math.floor(cells.length / 400)) === 0);
    const terrain = await (async () => {
      try {
        const h = await Promise.all(sample.map((p) => elev(...p)));
        const s = await Promise.all(sample.filter((_, i) => i % 3 === 0).map((p) => terrainAt(...p)));
        const slopes = s.map((x) => x.slope).filter(Number.isFinite);
        return { min: Math.min(...h), max: Math.max(...h), avg: h.reduce((a, b) => a + b, 0) / h.length, slope: slopes.reduce((a, b) => a + b, 0) / slopes.length, steep: slopes.filter((v) => v > 15).length / slopes.length };
      } catch (e) { console.warn(e); return null; }
    })();

    // שכבות
    const chosen = [...panel.querySelectorAll('[data-layers] input:checked')].map((i) => ctx.allLayers.find((l) => ctx.layerKey(l) === i.value)).filter(Boolean);
    const sections = [], failed = [];
    for (const cfg of chosen) {
      say(`${t('בודק את השכבה')} ${cfg.title}`);
      try {
        const L = await ctx.load(cfg);
        if (L.kind !== 'feature') continue;
        L.cfg ||= cfg;
        const s = summarize(cfg.title, L, L.geojson.features.filter((f) => f.geometry), rings, cells, dunam);
        if (s) sections.push(s);
      } catch (e) { console.warn(e); failed.push(cfg.title); }
    }
    say(t('בודק צמחייה וגשם…'));
    const [ndvi, rain] = await Promise.all([
      areaIndex(rings[0], 'ndvi').catch((e) => { console.warn(e); return null; }),
      (async () => {
        const end = new Date(Date.now() - 6 * 864e5), start = new Date(end - 365 * 864e5), day = (d) => d.toISOString().slice(0, 10);
        const c = rings[0][0];
        const r = await (await fetch(`https://archive-api.open-meteo.com/v1/archive?latitude=${c[1].toFixed(3)}&longitude=${c[0].toFixed(3)}&start_date=${day(start)}&end_date=${day(end)}&daily=precipitation_sum&timezone=auto`)).json();
        const v = r.daily.precipitation_sum.filter((x) => x != null);
        return { total: v.reduce((a, b) => a + b, 0), days: v.filter((x) => x >= 1).length, from: day(start), to: day(end) };
      })().catch(() => null),
    ]);
    say('');
    render({ image, dunam, perimeter, center: rings[0][0], terrain, sections, failed, ndvi, rain, checked: chosen.length });
  }

  function render(d) {
    document.querySelector('.rep-overlay')?.remove();
    const o = document.createElement('div'); o.className = 'rep-overlay';
    const fact = (k, v) => `<div class="rep-fact"><small>${k}</small><b>${v}</b></div>`;
    const date = new Date().toLocaleDateString(lang === 'en' ? 'en-GB' : 'he-IL');
    o.innerHTML = `<div class="rep-bar"><button type="button" data-print>הדפסה / שמירה כ-PDF</button><button type="button" data-csv>הורדה כ-CSV</button><button type="button" data-close>סגירה</button></div>
      <article class="rep-page">
        <header><img src="assets/logo-ramat-hanadiv.png" alt=""><div><h1><span>דוח אזור</span> <input data-title placeholder="שם האזור (לא חובה)"></h1><small>אטלס רמת הנדיב · ${date}</small></div></header>
        <img class="rep-map" src="${d.image}" alt="מפת האזור">
        <div class="rep-facts">
          ${fact('שטח', `${num(d.dunam, 1)} <span>דונם</span>`)}${fact('היקף', `${num(d.perimeter)} <span>מ׳</span>`)}
          ${d.terrain ? fact('גובה (מינ׳–מקס׳)', `${num(d.terrain.min)}–${num(d.terrain.max)} <span>מ׳</span>`) + fact('גובה ממוצע', `${num(d.terrain.avg)} <span>מ׳</span>`) + fact('שיפוע ממוצע', `${num(d.terrain.slope, 1)}°`) + fact('שטח תלול (מעל 15°)', `${num(d.terrain.steep * 100)}%`) : ''}
          ${d.ndvi ? fact('צמחייה (NDVI ממוצע)', `${num(d.ndvi.mean, 2)} <small data-i18n-skip>${d.ndvi.date}</small>`) : ''}
          ${d.rain ? fact('גשם בשנה האחרונה', `${num(d.rain.total)} <span>מ"מ</span> · ${d.rain.days} <span>ימי גשם</span>`) : ''}
        </div>
        <h2>מה יש בשטח</h2>
        ${d.sections.length ? d.sections.map((s) => `<section><h3><span>${esc(s.title)}</span><b>${s.total}</b></h3>${s.rows.length ? `<table>${s.rows.map(([k, v]) => `<tr><td data-i18n-skip>${esc(k)}</td><td>${v}</td></tr>`).join('')}</table>` : ''}</section>`).join('') : `<p>${d.checked ? 'לא נמצאו בשטח ישויות מהשכבות שנבחרו.' : 'לא נבחרו שכבות לדוח.'}</p>`}
        ${d.failed.length ? `<p class="rep-note"><span>שכבות שלא נטענו:</span> ${esc(d.failed.join(', '))}</p>` : ''}
        <p class="rep-note">החישובים מקורבים ומבוססים על שכבות האטלס, מודל גבהים פתוח (כ-10 מ׳), תצלום Sentinel-2 ונתוני Open-Meteo. אינם תחליף למדידה.</p>
      </article>`;
    document.body.append(o);
    document.body.classList.add('rep-open');
    const close = () => { o.remove(); document.body.classList.remove('rep-open'); };
    o.querySelector('[data-close]').addEventListener('click', close);
    o.querySelector('[data-print]').addEventListener('click', () => window.print());
    o.querySelector('[data-csv]').addEventListener('click', () => {
      const cell = (v) => `"${String(v).replace(/"/g, '""')}"`;
      const rows = [[t('שכבה'), t('פירוט'), t('ערך')], [t('שטח'), t('דונם'), d.dunam.toFixed(1)], [t('היקף'), t('מ׳'), Math.round(d.perimeter)], ...d.sections.flatMap((s) => [[s.title, t('סה"כ'), s.total], ...s.rows.map(([k, v]) => [s.title, k, v])])];
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([`﻿${rows.map((r) => r.map(cell).join(',')).join('\n')}`], { type: 'text/csv' }));
      a.download = 'area-report.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    });
  }
}
