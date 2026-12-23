// הדפסה וייצוא של המפה (דף MapLibre): כותרת, מקרא, חץ צפון, קנה מידה, גודל דף, כיוון, רזולוציה וסוג קובץ.
// המפה מצולמת ברזולוציה גבוהה (pixelRatio) מתוך אותו אזור שנראה במסגרת, והעמוד מורכב על קנבס.
import { CRS, toGrid, fromGrid } from './geo-grid.js';
import { t, lang } from './i18n.js';

const RTL = lang !== 'en'; // כיוון העמוד: עברית וערבית מימין לשמאל, אנגלית משמאל לימין
const LOCALE = { he: 'he-IL', en: 'en-GB', ar: 'ar-u-nu-latn' }[lang];

const PAPER = { A5: [148, 210], A4: [210, 297], A3: [297, 420], A2: [420, 594] }; // מ"מ (לאורך)
const ATTR = {
  esri: 'Esri, HERE, Garmin, © OpenStreetMap contributors',
  ofm: '© OpenMapTiles, © OpenStreetMap contributors (OpenFreeMap)',
  google: 'Map data © Google',
};
const $ = (s, r = document) => r.querySelector(s);

export function initPrint(ctx) {
  const { map } = ctx;
  // כפתור בסרגל
  const btn = document.createElement('button');
  btn.type = 'button'; btn.className = 'tool__btn'; btn.id = 'print-btn'; btn.title = 'הדפסה וייצוא'; btn.innerHTML = '<span>הדפסה</span>';
  $('.toolbar').appendChild(btn);

  const dlg = document.createElement('div');
  dlg.className = 'pr-dialog'; dlg.hidden = true;
  dlg.innerHTML = `
    <div class="pr-card" role="dialog" aria-label="הדפסה וייצוא">
      <h3>הדפסה וייצוא מפה</h3>
      <label>כותרת<input id="pr-title" value="${t('רמת הנדיב – מפה')}"></label>
      <label>כותרת משנה<input id="pr-sub" placeholder="לא חובה"></label>
      <div class="pr-grid">
        <label>גודל דף<select id="pr-paper"><option>A4</option><option>A3</option><option>A5</option><option>A2</option></select></label>
        <label>פריסה<select id="pr-orient"><option value="p">לאורך</option><option value="l">לרוחב</option></select></label>
        <label>רזולוציה<select id="pr-dpi"><option value="96">96 (מסך)</option><option value="150">150</option><option value="300" selected>300 (הדפסה)</option></select></label>
        <label>סוג קובץ<select id="pr-fmt"><option value="pdf" selected>PDF</option><option value="png">PNG</option><option value="jpg">JPEG</option><option value="print">הדפסה ישירה</option></select></label>
      </div>
      <div class="pr-grid">
        <label>קנה מידה<select id="pr-scale-n"><option value="0">לפי המסך</option>${[500, 1000, 2000, 2500, 5000, 10000, 25000, 50000].map((n) => `<option value="${n}">1:${n.toLocaleString('en')}</option>`).join('')}<option value="custom">מותאם אישית…</option></select></label>
        <label id="pr-scale-box" hidden>קנה מידה 1:<input type="number" id="pr-scale-custom" min="100" max="2000000" step="100" inputmode="numeric" placeholder="למשל 7500"></label>
        <label>גריד קואורדינטות<select id="pr-grid"><option value="">ללא</option><option value="itm">ישראל החדשה (ITM)</option><option value="utm">UTM 36N</option><option value="geo">גיאוגרפי (WGS84)</option></select></label>
        <label>מרווח גריד<select id="pr-grid-i"></select></label>
      </div>
      <div class="pr-checks">
        <label><input type="checkbox" id="pr-logo" checked> לוגו רמת הנדיב</label>
        <label><input type="checkbox" id="pr-legend" checked> מקרא</label>
        <label><input type="checkbox" id="pr-north" checked> חץ צפון</label>
        <label><input type="checkbox" id="pr-scale" checked> קנה מידה</label>
        <label><input type="checkbox" id="pr-date" checked> תאריך ומקור</label>
      </div>
      <p class="pr-note">המסגרת על המפה מראה בדיוק מה ייכלל. הזיזו והגדילו את המפה כדי לבחור את האזור.</p>
      <div class="pr-actions"><button type="button" id="pr-view" class="pr-primary">תצוגה מקדימה</button><button type="button" id="pr-go">ייצוא</button><button type="button" id="pr-cancel">סגירה</button></div>
    </div>`;
  document.body.appendChild(dlg);
  // חלון התצוגה המקדימה: העמוד המוכן, בדיוק כפי שייוצא או יודפס
  const pv = document.createElement('div');
  pv.className = 'pr-preview'; pv.hidden = true;
  pv.innerHTML = `
    <div class="pr-preview__box" role="dialog" aria-label="תצוגה מקדימה">
      <div class="pr-preview__page"></div>
      <div class="pr-actions"><button type="button" id="pr-pv-go" class="pr-primary"></button><button type="button" id="pr-pv-back">חזרה לעריכה</button></div>
    </div>`;
  document.body.appendChild(pv);
  const frame = document.createElement('div');
  frame.className = 'pr-frame'; frame.hidden = true;
  $('.map-area').appendChild(frame);
  const busy = document.createElement('div');
  busy.className = 'pr-busy'; busy.hidden = true; busy.textContent = 'מכין קובץ…';
  $('.map-area').appendChild(busy);

  const fillSteps = () => {
    const k = $('#pr-grid').value, sel = $('#pr-grid-i');
    sel.disabled = !k;
    sel.innerHTML = '<option value="0">אוטומטי</option>' + (k ? CRS[k].steps.map((v) => `<option value="${v}">${k === 'geo' ? v + '°' : v >= 1000 ? v / 1000 + ' ק"מ' : v + ' מ\''}</option>`).join('') : '');
  };
  $('#pr-grid').addEventListener('change', fillSteps); fillSteps();
  // קנה מידה מותאם: שדה המספר מוצג רק כשבוחרים "מותאם אישית"
  $('#pr-scale-n').addEventListener('change', () => {
    const custom = $('#pr-scale-n').value === 'custom';
    $('#pr-scale-box').hidden = !custom;
    if (custom) $('#pr-scale-custom').focus();
  });
  const scaleValue = () => {
    const v = $('#pr-scale-n').value;
    if (v !== 'custom') return +v;
    const n = Math.round(+$('#pr-scale-custom').value);
    return n > 0 ? Math.min(2000000, Math.max(100, n)) : 0; // ריק: לפי המסך
  };
  const logoImg = new Image(); logoImg.src = 'assets/logo-ramat-hanadiv.png';
  const opts = () => ({
    scaleN: scaleValue(), grid: $('#pr-grid').value, gridStep: +$('#pr-grid-i').value, logo: $('#pr-logo').checked,
    title: $('#pr-title').value.trim(), sub: $('#pr-sub').value.trim(), paper: $('#pr-paper').value, land: $('#pr-orient').value === 'l',
    dpi: +$('#pr-dpi').value, fmt: $('#pr-fmt').value, legend: $('#pr-legend').checked, north: $('#pr-north').checked, scale: $('#pr-scale').checked, date: $('#pr-date').checked,
  });
  // גאומטריית העמוד במ"מ: דף, אזור המפה (מתחת לכותרת)
  const layout = (o) => {
    const [a, b] = PAPER[o.paper];
    const W = o.land ? b : a, H = o.land ? a : b;
    const m = 8, g = o.grid ? 4.5 : 0; // עם גריד: שוליים לתוויות הקואורדינטות סביב המסגרת
    const top = (o.title || o.logo ? 12 : 0) + (o.sub ? 6 : 0) + m + (g ? 3 : 0), bottom = (o.date ? 13 : m) + (g ? 3 : 0); // מקום לשורת המקור בתוך המסגרת החיצונית
    return { W, H, m, mapX: m + g, mapY: top, mapW: W - 2 * (m + g), mapH: H - top - bottom };
  };
  const updateFrame = () => {
    if (dlg.hidden) return;
    const o = opts(), L = layout(o), area = $('.map-area').getBoundingClientRect();
    const k = Math.min((area.width * 0.9) / L.mapW, (area.height * 0.9) / L.mapH);
    const w = L.mapW * k, h = L.mapH * k;
    Object.assign(frame.style, { width: `${w}px`, height: `${h}px`, left: `${(area.width - w) / 2}px`, top: `${(area.height - h) / 2}px` });
    return { w, h };
  };
  ['#pr-paper', '#pr-orient', '#pr-title', '#pr-sub', '#pr-date'].forEach((s) => $(s).addEventListener('input', updateFrame));
  addEventListener('resize', updateFrame);
  const open = () => { dlg.hidden = false; frame.hidden = false; updateFrame(); };
  const close = () => { dlg.hidden = true; frame.hidden = true; };
  btn.addEventListener('click', open);
  $('#pr-cancel').addEventListener('click', close);

  // --- צילום המפה ברזולוציה גבוהה מהאזור שבמסגרת -------------------------------------------
  async function captureMap(fw, fh, targetPx, o, L) {
    const el = $('#gl');
    const saved = { cssText: el.style.cssText, pr: window.devicePixelRatio };
    const area = $('.map-area').getBoundingClientRect();
    busy.hidden = false;
    try {
      const cam = { center: map.getCenter(), zoom: map.getZoom(), pitch: map.getPitch(), bearing: map.getBearing() };
      saved.cam = cam;
      Object.assign(el.style, { inset: 'auto', width: `${fw}px`, height: `${fh}px`, left: `${(area.width - fw) / 2}px`, top: `${(area.height - fh) / 2}px` });
      map.resize();
      if (o.scaleN) { // קנה מידה קבוע 1:N: זום מחושב לפי רוחב המפה בדף, מבט מלמעלה
        const groundW = (L.mapW / 1000) * o.scaleN, mpp = groundW / fw;
        map.jumpTo({ zoom: Math.log2((40075016.686 * Math.cos(cam.center.lat * Math.PI / 180)) / (512 * mpp)), pitch: 0 });
      }
      const pr = Math.min(targetPx / fw, 6);
      map.setPixelRatio?.(pr);
      map.triggerRepaint();
      await new Promise((r) => { const t = setTimeout(r, 25000); map.once('idle', () => { clearTimeout(t); r(); }); });
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const c = document.createElement('canvas');
      const src = map.getCanvas();
      c.width = src.width; c.height = src.height;
      c.getContext('2d').drawImage(src, 0, 0);
      c.view = { zoom: map.getZoom(), pitch: map.getPitch(), lat: map.getCenter().lat, bearing: map.getBearing(), dark: ctx.isDarkBackground() };
      if (o.grid) c.grid = buildGrid(o.grid, o.gridStep, fw, fh);
      return c;
    } finally {
      el.style.cssText = saved.cssText;
      map.setPixelRatio?.(saved.pr);
      if (saved.cam) map.jumpTo(saved.cam);
      map.resize();
      busy.hidden = true;
    }
  }

  // --- גריד קואורדינטות: קווים בפיקסלי מסך של המפה (ברגע הצילום), לפי הרשת שנבחרה ---
  function buildGrid(key, step, fw, fh) {
    const edge = [];
    for (let i = 0; i <= 12; i++) { const t = i / 12; edge.push([t * fw, 0], [t * fw, fh], [0, t * fh], [fw, t * fh]); }
    const ll = edge.map(([x, y]) => map.unproject([x, y]));
    const geo = key === 'geo';
    const xy = ll.map((p) => (geo ? [p.lng, p.lat] : toGrid(key, p.lng, p.lat)));
    const minX = Math.min(...xy.map((p) => p[0])), maxX = Math.max(...xy.map((p) => p[0]));
    const minY = Math.min(...xy.map((p) => p[1])), maxY = Math.max(...xy.map((p) => p[1]));
    const auto = (span) => CRS[key].steps.find((v) => span / v <= 7) || CRS[key].steps.at(-1);
    const st = step || auto(Math.max(maxX - minX, maxY - minY));
    const proj = (x, y) => { const [lo, la] = geo ? [x, y] : fromGrid(key, x, y); const p = map.project([lo, la]); return [p.x, p.y]; };
    const lines = [];
    const N = 16;
    for (let x = Math.ceil(minX / st) * st; x <= maxX; x += st) {
      const pts = Array.from({ length: N + 1 }, (_, i) => proj(x, minY - (maxY - minY) * 0.1 + ((maxY - minY) * 1.2 * i) / N));
      lines.push({ kind: 'v', val: x, pts });
    }
    for (let y = Math.ceil(minY / st) * st; y <= maxY; y += st) {
      const pts = Array.from({ length: N + 1 }, (_, i) => proj(minX - (maxX - minX) * 0.1 + ((maxX - minX) * 1.2 * i) / N, y));
      lines.push({ kind: 'h', val: y, pts });
    }
    return { lines, geo, step: st, key };
  }

  // --- הרכבת העמוד ---------------------------------------------------------------------------
  function compose(mapCanvas, o, L, fw) {
    const px = o.dpi / 25.4; // פיקסלים למ"מ
    const c = document.createElement('canvas');
    c.width = Math.round(L.W * px); c.height = Math.round(L.H * px);
    const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    g.direction = RTL ? 'rtl' : 'ltr';
    const startX = RTL ? L.W - L.m : L.m, startAlign = RTL ? 'right' : 'left'; g.textBaseline = 'alphabetic';
    const X = (mm) => mm * px;
    const font = (mm, w = 400) => `${w} ${mm * px}px Heebo, "Segoe UI", Arial, sans-serif`;
    // כותרת
    let y = L.m;
    if (o.title) { g.fillStyle = '#0a3a4c'; g.font = font(7, 700); g.textAlign = startAlign; g.fillText(o.title, X(startX), X(y + 6.5)); y += 12; }
    if (o.sub) { g.fillStyle = '#5b6b73'; g.font = font(3.8); g.textAlign = startAlign; g.fillText(o.sub, X(startX), X(y - 1.5)); }
    if (o.logo && logoImg.complete && logoImg.naturalWidth) { const h = 10, w = (h * logoImg.naturalWidth) / logoImg.naturalHeight; g.drawImage(logoImg, X(RTL ? L.m : L.W - L.m - w), X(L.m), X(w), X(h)); }
    // המפה
    g.drawImage(mapCanvas, X(L.mapX), X(L.mapY), X(L.mapW), X(L.mapH));
    g.strokeStyle = '#2b3a40'; g.lineWidth = X(0.3); g.strokeRect(X(L.mapX), X(L.mapY), X(L.mapW), X(L.mapH));
    // מסגרת סביב מספרי הגריד, ומסגרת חיצונית סביב כל הדף (כולל כותרת, לוגו ומקור)
    g.strokeStyle = '#2b3a40';
    if (mapCanvas.grid) { g.lineWidth = X(0.25); g.strokeRect(X(L.mapX - 4), X(L.mapY - 4), X(L.mapW + 8), X(L.mapH + 8)); }
    g.lineWidth = X(0.5); g.strokeRect(X(5), X(5), X(L.W - 10), X(L.H - 10));
    const R = L.mapX + L.mapW, B = L.mapY + L.mapH;
    if (mapCanvas.grid) drawGrid(g, mapCanvas.grid, X, L, fw, mapCanvas.height / (mapCanvas.width / fw), font, mapCanvas.view.dark);
    // חץ צפון (מסתובב עם כיוון המפה)
    if (o.north) {
      const cx = L.mapX + 10, cy = L.mapY + 14;
      g.save(); g.translate(X(cx), X(cy)); g.rotate((-map.getBearing() * Math.PI) / 180);
      g.fillStyle = 'rgba(255,255,255,.85)'; g.beginPath(); g.arc(0, 0, X(8), 0, 7); g.fill();
      g.fillStyle = '#0a3a4c'; g.beginPath(); g.moveTo(0, -X(6)); g.lineTo(X(3), X(4)); g.lineTo(0, X(2)); g.closePath(); g.fill();
      g.fillStyle = '#8a9aa0'; g.beginPath(); g.moveTo(0, -X(6)); g.lineTo(-X(3), X(4)); g.lineTo(0, X(2)); g.closePath(); g.fill();
      g.restore();
      g.fillStyle = '#0a3a4c'; g.font = font(3.2, 700); g.textAlign = 'center';
      g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = X(0.8); g.lineJoin = 'round'; g.strokeText(t('צפון'), X(cx), X(cy + 11.5)); g.fillText(t('צפון'), X(cx), X(cy + 11.5));
    }
    // קנה מידה (רק בתצוגה מלמעלה)
    if (o.scale && mapCanvas.view.pitch < 10) {
      const lat = mapCanvas.view.lat * Math.PI / 180;
      const mpp = (40075016.686 * Math.cos(lat)) / (512 * 2 ** mapCanvas.view.zoom); // מטר לפיקסל מסך
      const metersPerMm = (mpp * fw) / L.mapW;
      const target = metersPerMm * 40; // בערך 40 מ"מ
      const nice = [10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000].reduce((a, b) => (Math.abs(b - target) < Math.abs(a - target) ? b : a));
      const len = nice / metersPerMm, x0 = L.mapX + 6, y0 = B - 7;
      g.fillStyle = 'rgba(255,255,255,.85)'; g.fillRect(X(x0 - 3), X(y0 - 6), X(Math.max(len, 38) + 6), X(13));
      g.fillStyle = '#14262e'; g.fillRect(X(x0), X(y0), X(len), X(1.2)); g.fillRect(X(x0), X(y0 - 2), X(0.4), X(3.2)); g.fillRect(X(x0 + len - 0.4), X(y0 - 2), X(0.4), X(3.2));
      g.font = font(3); g.direction = 'ltr'; g.textAlign = 'left'; g.fillText(nice >= 1000 ? `${nice / 1000} ${t('ק"מ')}` : `${nice} ${t('מ׳')}`, X(x0), X(y0 - 2.8));
      const ratio = o.scaleN || Math.round((metersPerMm * 1000) / 100) * 100 || Math.round(metersPerMm * 1000);
      g.direction = RTL ? 'rtl' : 'ltr'; g.textAlign = 'left'; g.fillText(`${t('קנ"מ')} ${o.scaleN ? '' : '≈ '}\u2066${'1:'}${ratio.toLocaleString('en')}\u2069`, X(x0), X(y0 + 4.2));
    }
    // מקרא
    if (o.legend) drawLegend(g, px, L, R, B);
    // תחתית: תאריך ומקור
    if (o.date) {
      g.fillStyle = '#5b6b73'; g.font = font(2.8);
      const b = ctx.getBasemap();
      const src = b.id.startsWith('google') ? ATTR.google : b.id.startsWith('ofm') ? ATTR.ofm : b.raster ? 'Esri, Maxar' : ATTR.esri;
      g.textAlign = startAlign; g.fillText(`${t('הופק:')} ${new Date().toLocaleDateString(LOCALE)} · ${t('רמת הנדיב – מפות ומידע גיאוגרפי')}`, X(startX), X(L.H - 7), X((L.W - 2 * L.m) * 0.48));
      g.direction = 'ltr'; g.textAlign = RTL ? 'left' : 'right'; g.fillText(`${src} · MapLibre`, X(RTL ? L.m : L.W - L.m), X(L.H - 7), X((L.W - 2 * L.m) * 0.5));
      g.direction = RTL ? 'rtl' : 'ltr';
    }
    return c;
  }

  function drawGrid(g, G, X, L, fw, fh, font, dark) {
    const sc = X(L.mapW) / fw, ox = X(L.mapX), oy = X(L.mapY);
    const P = (p) => [ox + p[0] * sc, oy + p[1] * sc];
    // צבע הקווים לפי הרקע: על תצלום לוויין (או רקע כהה) צהוב בהיר עם הילה כהה, על רקע בהיר כחול עם הילה לבנה
    const [halo, line] = dark ? ['rgba(0,0,0,.45)', '#fff36b'] : ['rgba(255,255,255,.75)', '#1d4ed8'];
    g.save();
    g.beginPath(); g.rect(ox, oy, X(L.mapW), X(L.mapH)); g.clip();
    const path = (ln) => { g.beginPath(); ln.pts.forEach((p, i) => { const [x, y] = P(p); i ? g.lineTo(x, y) : g.moveTo(x, y); }); };
    g.lineJoin = 'round';
    g.strokeStyle = halo; g.lineWidth = X(0.6); G.lines.forEach((ln) => { path(ln); g.stroke(); });
    g.strokeStyle = line; g.lineWidth = X(0.24); G.lines.forEach((ln) => { path(ln); g.stroke(); });
    g.restore();
    // תוויות בהיקף המסגרת (מחוץ למפה): למעלה ולמטה אופקיות, בצדדים מסובבות
    const txt = (v) => (G.geo ? `${v.toFixed(G.step < 0.01 ? 4 : 3)}°` : String(Math.round(v)));
    g.font = font(2.4, 600); g.fillStyle = '#0a1e26'; g.textBaseline = 'middle';
    const cross = (a, b, edge) => { // נקודת חיתוך של קטע עם קצה המסגרת
      const [x1, y1] = a, [x2, y2] = b;
      if (edge === 'top' && (y1 - 0) * (y2 - 0) <= 0 && y1 !== y2) return [x1 + ((x2 - x1) * (0 - y1)) / (y2 - y1), 0];
      if (edge === 'bottom' && (y1 - fh) * (y2 - fh) <= 0 && y1 !== y2) return [x1 + ((x2 - x1) * (fh - y1)) / (y2 - y1), fh];
      if (edge === 'left' && (x1 - 0) * (x2 - 0) <= 0 && x1 !== x2) return [0, y1 + ((y2 - y1) * (0 - x1)) / (x2 - x1)];
      if (edge === 'right' && (x1 - fw) * (x2 - fw) <= 0 && x1 !== x2) return [fw, y1 + ((y2 - y1) * (fw - x1)) / (x2 - x1)];
      return null;
    };
    G.lines.forEach((ln) => {
      const edges = ln.kind === 'v' ? ['top', 'bottom'] : ['left', 'right'];
      edges.forEach((edge) => {
        let hit = null;
        for (let i = 0; i < ln.pts.length - 1 && !hit; i++) hit = cross(ln.pts[i], ln.pts[i + 1], edge);
        if (!hit) return;
        const [x, y] = P(hit), t = txt(ln.val), gap = X(1.6);
        g.save(); g.translate(x, y);
        if (edge === 'top') { g.textAlign = 'center'; g.fillText(t, 0, -gap); }
        else if (edge === 'bottom') { g.textAlign = 'center'; g.fillText(t, 0, gap); }
        else if (edge === 'left') { g.rotate(-Math.PI / 2); g.textAlign = 'center'; g.fillText(t, 0, -gap); }
        else { g.rotate(Math.PI / 2); g.textAlign = 'center'; g.fillText(t, 0, -gap); }
        g.restore();
      });
    });
    g.textBaseline = 'alphabetic';
  }

  function drawLegend(g, px, L, R, B) {
    const X = (mm) => mm * px;
    const items = [...ctx.mounted].map((k) => ctx.cache.get(k)).filter((l) => ['feature', 'vt'].includes(l?.kind) && l.legend?.length && !['contours', 'places'].includes(l.cfg?.style) && l.cfg?.itemId !== 'abbaafda33bc457998158d8bf818107f');
    if (!items.length) return;
    const lh = 4.4, boxW = 56, pad = 2.5;
    // גובה: לכל שכבה כותרת ושורה לכל ערך
    const rows = items.reduce((n, l) => n + 1 + l.legend.filter((e) => e.label).length + (l.legend.some((e) => e.label) ? 0 : 0), 0);
    let hmm = rows * lh + pad * 2 + 5;
    const maxH = L.mapH - 6;
    const scale = hmm > maxH ? maxH / hmm : 1; // מצמצם אם הרבה שכבות
    hmm *= scale;
    const x1 = R - 3, y1 = B - 3 - hmm;
    g.fillStyle = 'rgba(255,255,255,.93)'; g.strokeStyle = '#9aa7ab'; g.lineWidth = X(0.25);
    g.beginPath(); g.roundRect(X(x1 - boxW), X(y1), X(boxW), X(hmm), X(1.5)); g.fill(); g.stroke();
    // צד ההתחלה של התיבה (ימין בעברית ובערבית, שמאל באנגלית); inset = מרחק ממנו במ"מ
    const at = (inset) => (RTL ? x1 - inset : x1 - boxW + inset);
    g.direction = RTL ? 'rtl' : 'ltr';
    const align = RTL ? 'right' : 'left';
    const text = (s, inset, yy) => { g.textAlign = align; g.fillText(s, X(at(inset)), X(yy), X(boxW - inset - pad)); };
    g.fillStyle = '#0a3a4c'; g.font = `700 ${X(3.2 * scale)}px Heebo, Arial, sans-serif`;
    let y = y1 + pad + 3 * scale;
    text(t('מקרא'), pad, y); y += lh * scale;
    items.forEach((l) => {
      const geom = { esriGeometryPolygon: 'poly', esriGeometryPolyline: 'line' }[l.meta?.geometryType] || 'pt';
      const sw = (color, yy) => {
        const sx = at(pad + 2.5 * scale);
        g.fillStyle = color; g.strokeStyle = color;
        if (geom === 'pt') { g.beginPath(); g.arc(X(sx), X(yy - 1.1 * scale), X(1.5 * scale), 0, 7); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = X(0.3); g.stroke(); }
        else if (geom === 'line') { g.lineWidth = X(0.9 * scale); g.beginPath(); g.moveTo(X(sx - 2.5 * scale), X(yy - 1.1 * scale)); g.lineTo(X(sx + 2.5 * scale), X(yy - 1.1 * scale)); g.stroke(); }
        else { g.globalAlpha = 0.6; g.fillRect(X(sx - 2.2 * scale), X(yy - 2.8 * scale), X(4.4 * scale), X(3.2 * scale)); g.globalAlpha = 1; }
      };
      const labeled = l.legend.some((e) => e.label);
      g.fillStyle = '#14262e'; g.font = `600 ${X(2.9 * scale)}px Heebo, Arial, sans-serif`;
      if (!labeled) { sw(l.legend[0].color, y); g.fillStyle = '#14262e'; text(t(l.cfg.title), pad + 7 * scale, y); y += lh * scale; return; }
      text(t(l.cfg.title), pad, y); y += lh * scale;
      l.legend.filter((e) => e.label).forEach((e) => {
        sw(e.color, y);
        g.fillStyle = '#3a4a50'; g.font = `400 ${X(2.7 * scale)}px Heebo, Arial, sans-serif`;
        text(t(String(e.label)), pad + 7 * scale, y); y += lh * scale;
      });
    });
  }

  // --- קבצי פלט -------------------------------------------------------------------------------------
  const download = (blob, name) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };
  const toBlob = (c, type, q) => new Promise((r) => c.toBlob(r, type, q));

  // PDF מינימלי: עמוד אחד עם תמונת JPEG
  async function pdfFromCanvas(c, Wmm, Hmm) {
    const jpg = new Uint8Array(await (await toBlob(c, 'image/jpeg', 0.92)).arrayBuffer());
    const pw = (Wmm * 72) / 25.4, ph = (Hmm * 72) / 25.4;
    const enc = new TextEncoder(), parts = [], offsets = [];
    let len = 0;
    const push = (d) => { const u = typeof d === 'string' ? enc.encode(d) : d; parts.push(u); len += u.length; };
    const obj = (n, body) => { offsets[n] = len; push(`${n} 0 obj\n${body}\nendobj\n`); };
    push('%PDF-1.4\n');
    obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
    obj(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
    obj(3, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw.toFixed(2)} ${ph.toFixed(2)}] /Resources << /XObject << /Im0 5 0 R >> >> /Contents 4 0 R >>`);
    const content = `q ${pw.toFixed(2)} 0 0 ${ph.toFixed(2)} 0 0 cm /Im0 Do Q`;
    obj(4, `<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
    offsets[5] = len;
    push(`5 0 obj\n<< /Type /XObject /Subtype /Image /Width ${c.width} /Height ${c.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.length} >>\nstream\n`);
    push(jpg); push('\nendstream\nendobj\n');
    const xref = len;
    push(`xref\n0 6\n0000000000 65535 f \n${[1, 2, 3, 4, 5].map((n) => String(offsets[n]).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);
    return new Blob(parts, { type: 'application/pdf' });
  }

  // מצלם את המפה ומרכיב את העמוד לפי ההגדרות שבחלון
  async function renderPage() {
    const o = opts(), L = layout(o), f = updateFrame();
    frame.hidden = true; dlg.hidden = true;
    const mapC = await captureMap(f.w, f.h, L.mapW * (o.dpi / 25.4), o, L);
    await logoImg.decode?.().catch(() => {});
    return { page: compose(mapC, o, L, f.w), o, L };
  }
  // חלון ההדפסה נפתח מיד עם הלחיצה, כדי שחוסם החלונות לא יפריע
  const openPrintWin = (o) => (o.fmt === 'print' ? window.open('', '_blank') : null);
  async function output({ page, o, L }, printWin) {
    const base = 'ramat-hanadiv-map';
    if (o.fmt === 'png') download(await toBlob(page, 'image/png'), `${base}.png`);
    else if (o.fmt === 'jpg') download(await toBlob(page, 'image/jpeg', 0.92), `${base}.jpg`);
    else if (o.fmt === 'pdf') download(await pdfFromCanvas(page, L.W, L.H), `${base}.pdf`);
    else if (printWin) {
      const url = URL.createObjectURL(await toBlob(page, 'image/jpeg', 0.92));
      printWin.document.write(`<!doctype html><title>${o.title || t('מפה')}</title><style>@page{size:${o.paper} ${o.land ? 'landscape' : 'portrait'};margin:0}html,body{margin:0}img{width:100%;display:block}</style><img src="${url}">`);
      printWin.document.close();
      printWin.onload = () => setTimeout(() => printWin.print(), 300);
      setTimeout(() => printWin.print(), 1500);
    }
  }
  const fail = (e, printWin) => {
    console.warn('print failed', e);
    printWin?.close();
    alert(t('לא הצלחתי להכין את הקובץ. נסו רזולוציה נמוכה יותר.'));
  };
  const setBusy = (v) => { $('#pr-go').disabled = v; $('#pr-view').disabled = v; };

  $('#pr-go').addEventListener('click', async () => {
    const printWin = openPrintWin(opts());
    setBusy(true);
    try { await output(await renderPage(), printWin); }
    catch (e) { fail(e, printWin); }
    finally { setBusy(false); }
  });

  // --- תצוגה מקדימה ---
  let ready = null; // העמוד שמוצג בתצוגה המקדימה
  const closePreview = (back) => {
    pv.hidden = true; ready = null; $('.pr-preview__page', pv).replaceChildren();
    if (back) open(); else close();
  };
  $('#pr-view').addEventListener('click', async () => {
    setBusy(true);
    try {
      ready = await renderPage();
      $('.pr-preview__page', pv).replaceChildren(ready.page);
      $('#pr-pv-go').textContent = ready.o.fmt === 'print' ? 'הדפסה' : `הורדת ${{ pdf: 'PDF', png: 'PNG', jpg: 'JPEG' }[ready.o.fmt]}`;
      pv.hidden = false;
    } catch (e) { fail(e); open(); }
    finally { setBusy(false); }
  });
  $('#pr-pv-back').addEventListener('click', () => closePreview(true));
  $('#pr-pv-go').addEventListener('click', async () => {
    const r = ready, printWin = openPrintWin(r.o);
    try { await output(r, printWin); } catch (e) { fail(e, printWin); }
  });
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && !pv.hidden) closePreview(true); });
}
