// הדפסה וייצוא של המפה (דף MapLibre): כותרת, מקרא, חץ צפון, קנה מידה, גודל דף, כיוון, רזולוציה וסוג קובץ.
// המפה מצולמת ברזולוציה גבוהה (pixelRatio) מתוך אותו אזור שנראה במסגרת, והעמוד מורכב על קנבס.
import { BUTTERFLY_ITEM, BUTTERFLY_SOCIETY } from './partner-credit.js';
import { CRS, toGrid, fromGrid } from './geo-grid.js';
import { t, lang } from './i18n.js';

const RTL = lang !== 'en'; // כיוון העמוד: עברית וערבית מימין לשמאל, אנגלית משמאל לימין
const LOCALE = { he: 'he-IL', en: 'en-GB', ar: 'ar-u-nu-latn' }[lang];

const PAPER = { A5: [148, 210], A4: [210, 297], A3: [297, 420], A2: [420, 594] }; // מ"מ (לאורך)
const ATTR = {
  esri: 'Esri, HERE, Garmin, © OpenStreetMap contributors',
  ofm: '© OpenMapTiles, © OpenStreetMap contributors (OpenFreeMap)',
};
const $ = (s, r = document) => r.querySelector(s);
const SCALES = [500, 1000, 2000, 2500, 5000, 10000, 15000, 20000, 25000, 30000, 50000];
// תחום גבול רמת הנדיב (אורך, רוחב): ברירת המחדל להדפסה היא כל הפארק בעמוד אחד
const PARK = [[34.93354, 32.53516], [34.95708, 32.56221]];

export function initPrint(ctx) {
  const { map } = ctx;
  // כפתור בסרגל
  const btn = document.createElement('button');
  btn.type = 'button'; btn.className = 'tool__btn'; btn.id = 'print-btn'; btn.title = 'הדפסה וייצוא'; btn.innerHTML = '<calcite-icon icon="print" scale="s"></calcite-icon><span>הדפסה</span>';
  $('.toolbar').appendChild(btn);

  const dlg = document.createElement('div');
  dlg.className = 'pr-dialog'; dlg.hidden = true;
  dlg.innerHTML = `
    <div class="pr-card" role="dialog" aria-label="הדפסה וייצוא">
      <h3>הדפסה וייצוא מפה</h3>
      <button type="button" id="pr-peek" class="pr-peek">הצגת המפה</button>
      <label>כותרת<input id="pr-title" value="${t('מפת רמת הנדיב')}"></label>
      <label>כותרת משנה<input id="pr-sub" placeholder="לא חובה"></label>
      <div class="pr-grid">
        <label>גודל דף<select id="pr-paper"><option>A4</option><option>A3</option><option>A5</option><option>A2</option></select></label>
        <label>פריסה<select id="pr-orient"><option value="p">לאורך</option><option value="l">לרוחב</option></select></label>
        <label>רזולוציה<select id="pr-dpi"><option value="96">96 (מסך)</option><option value="150">150</option><option value="300" selected>300 (הדפסה)</option></select></label>
        <label>סוג קובץ<select id="pr-fmt"><option value="pdf" selected>PDF</option><option value="png">PNG</option><option value="jpg">JPEG</option><option value="print">הדפסה ישירה</option></select></label>
      </div>
      <div class="pr-grid">
        <label>קנה מידה<select id="pr-scale-n"><option value="0">לפי המסך</option>${SCALES.map((n) => `<option value="${n}">1:${n.toLocaleString('en')}</option>`).join('')}<option value="custom">מותאם אישית…</option></select></label>
        <label id="pr-scale-box" hidden>קנה מידה 1:<input type="number" id="pr-scale-custom" min="100" max="2000000" step="100" inputmode="numeric" placeholder="למשל 7500"></label>
        <label>גריד קואורדינטות<select id="pr-grid"><option value="">ללא</option><option value="itm" selected>ישראל החדשה (ITM)</option><option value="utm">UTM 36N</option><option value="geo">גיאוגרפי (WGS84)</option></select></label>
        <label>מרווח גריד<select id="pr-grid-i"></select></label>
      </div>
      <div class="pr-checks">
        <label><input type="checkbox" id="pr-logo" checked> לוגו רמת הנדיב</label>
        <label><input type="checkbox" id="pr-legend" checked> מקרא</label>
        <label><input type="checkbox" id="pr-north" checked> חץ צפון</label>
        <label><input type="checkbox" id="pr-scale" checked> קנה מידה</label>
        <label><input type="checkbox" id="pr-date" checked> תאריך ומקור</label>
      </div>
      <div class="pr-grid">
        <label>מיקום המקרא<select id="pr-lg-pos"><option value="auto">אוטומטי</option><option value="inside">בתוך המפה</option><option value="below">מתחת למפה</option><option value="side">לצד המפה</option></select></label>
        <label>גודל המקרא<select id="pr-lg-size"><option value="0.8">קטן</option><option value="1" selected>רגיל</option><option value="1.25">גדול</option></select></label>
      </div>
      <p class="pr-note">המסגרת על המפה מראה בדיוק מה ייכלל. הזיזו והגדילו את המפה כדי לבחור את האזור.</p>
      <div class="pr-actions"><button type="button" id="pr-view" class="pr-primary">תצוגה מקדימה</button><button type="button" id="pr-go">ייצוא</button><button type="button" id="pr-cancel">סגירה</button></div>
    </div>`;
  document.body.appendChild(dlg);
  // בטלפון: כיווץ החלונית לכפתורים בלבד, כדי לראות ולהזיז את המסגרת על המפה
  dlg.querySelector('#pr-peek').addEventListener('click', (e) => { e.target.textContent = dlg.classList.toggle('is-mini') ? 'חזרה להגדרות' : 'הצגת המפה'; });
  // חלון התצוגה המקדימה: העמוד המוכן, בדיוק כפי שייוצא או יודפס
  const pv = document.createElement('div');
  pv.className = 'pr-preview'; pv.hidden = true;
  pv.innerHTML = `
    <div class="pr-preview__box" role="dialog" aria-label="תצוגה מקדימה">
      <div class="pr-preview__page"></div>
      <div class="pr-pv-opts">
        <label>מקרא<select data-to="#pr-lg-pos"><option value="auto">אוטומטי</option><option value="inside">בתוך המפה</option><option value="below">מתחת למפה</option><option value="side">לצד המפה</option></select></label>
        <label>גודל המקרא<select data-to="#pr-lg-size"><option value="0.8">קטן</option><option value="1">רגיל</option><option value="1.25">גדול</option></select></label>
        <label>גודל דף<select data-to="#pr-paper"><option>A4</option><option>A3</option><option>A5</option><option>A2</option></select></label>
        <label>פריסה<select data-to="#pr-orient"><option value="p">לאורך</option><option value="l">לרוחב</option></select></label>
        <details><summary>שכבות במקרא</summary><div class="pr-pv-layers"></div></details>
        <small class="pr-pv-hint">מקרא שבתוך המפה אפשר לגרור בעכבר או באצבע.</small>
      </div>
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
  const legendOff = new Set(); // שכבות שהמשתמש הסיר מהמקרא
  let legendAt = null; // מיקום מקרא שנגרר (חלק מגודל המפה)
  const opts = () => ({
    lgPos: $('#pr-lg-pos').value, lgSize: +$('#pr-lg-size').value,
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
    const L = { W, H, m, mapX: m + g, mapY: top, mapW: W - 2 * (m + g), mapH: H - top - bottom };
    const items = o.legend ? legendItems().filter((x) => !legendOff.has(x.key)) : [];
    if (!items.length) return L;
    let pos = o.lgPos;
    if (pos === 'auto') { // מקרא קצר בתוך המפה; ארוך עובר אל מחוץ לה, כדי שלא יכסה אותה
      const one = legendPlan(items, 'inside', L, o.lgSize);
      pos = one.cols.length === 1 && one.h <= L.mapH * 0.4 ? 'inside' : o.land ? 'side' : 'below';
    }
    const plan = legendPlan(items, pos, L, o.lgSize);
    if (pos === 'below') L.mapH -= plan.h + 3 + g;
    else if (pos === 'side') { L.mapW -= plan.w + 3 + g; if (RTL) L.mapX += plan.w + 3 + g; }
    L.legend = { ...plan, pos };
    return L;
  };
  const legendItems = () => [...ctx.mounted].map((key) => ({ key, l: ctx.cache.get(key) })).filter(({ l }) => ['feature', 'vt'].includes(l?.kind) && l.legend?.length && !['contours', 'places'].includes(l.cfg?.style) && l.cfg?.itemId !== 'abbaafda33bc457998158d8bf818107f');
  // חלוקת המקרא לעמודות לפי המקום הפנוי; אם הוא גדול מדי מקטינים את הכתב
  function legendPlan(items, pos, L, size) {
    const rows = items.flatMap(({ l }) => {
      const labeled = l.legend.filter((e) => e.label);
      const items = labeled.length ? [{ title: l.cfg.title }, ...labeled.map((e) => ({ l, color: e.color, value: e.value, label: String(e.label) }))] : [{ l, color: l.legend[0].color, single: l.cfg.title }];
      if (l.cfg.itemId === BUTTERFLY_ITEM) items.push({ title: `© ${t(BUTTERFLY_SOCIETY)}` }); // גם בהדפסה: של מי הנתונים
      return items;
    });
    for (let s = size; ; s *= 0.92) {
      const lh = 4.8 * s, colW = 46 * s, pad = 2.5, head = 5 * s;
      const fit = (h) => Math.max(3, Math.floor((h - 2 * pad - head) / lh));
      let per;
      if (pos === 'below') per = Math.ceil((rows.length + 2) / Math.max(1, Math.floor((L.mapW - 2 * pad) / colW)));
      else per = fit(pos === 'side' ? L.mapH : L.mapH * 0.92);
      const cols = [[]];
      rows.forEach((r, i) => {
        let col = cols.at(-1);
        // כותרת שכבה לא נשארת לבד בתחתית עמודה
        if (col.length >= per || (r.title && col.length >= per - 1 && i < rows.length - 1)) cols.push((col = []));
        col.push(r);
      });
      const w = pos === 'below' ? L.mapW : cols.length * colW + 2 * pad;
      const h = pos === 'side' ? L.mapH : Math.max(...cols.map((c) => c.length)) * lh + 2 * pad + head;
      const tooBig = (pos === 'below' && h > L.mapH * 0.4) || (pos === 'side' && w > L.mapW * 0.42) || (pos === 'inside' && w > L.mapW * 0.6);
      if (!tooBig || s < 0.55) return { cols, w, h, s, lh, colW, pad, head };
    }
  }
  const updateFrame = () => {
    if (dlg.hidden) return;
    const o = opts(), L = layout(o), area = $('.map-area').getBoundingClientRect();
    const k = Math.min((area.width * 0.9) / L.mapW, (area.height * 0.9) / L.mapH);
    const w = L.mapW * k, h = L.mapH * k;
    Object.assign(frame.style, { width: `${w}px`, height: `${h}px`, left: `${(area.width - w) / 2}px`, top: `${(area.height - h) / 2}px` });
    return { w, h };
  };
  ['#pr-paper', '#pr-orient', '#pr-title', '#pr-sub', '#pr-date', '#pr-lg-pos', '#pr-lg-size', '#pr-legend', '#pr-grid'].forEach((s) => $(s).addEventListener('input', updateFrame));
  addEventListener('resize', updateFrame);
  const open = () => { dlg.hidden = false; frame.hidden = false; updateFrame(); };
  const close = () => { dlg.hidden = true; frame.hidden = true; };
  // ברירת המחדל בפתיחת הכלי: מפה דו-ממדית עם צפון למעלה, כל הפארק ב-A4 לאורך, בקנה המידה העגול הקטן ביותר שמכיל אותו
  let before = null; // המבט שלפני ההדפסה, להחזרה בסגירה
  function fitPark() {
    before = { mode: ctx.getMode(), center: map.getCenter(), zoom: map.getZoom(), pitch: map.getPitch(), bearing: map.getBearing() };
    ctx.setMode('2d');
    // רשימת השכבות נסגרת כדי שלא תסתיר את המסגרת, ונפתחת שוב בסגירה
    before.sidebar = $('#sidebar-toggle').classList.contains('is-on');
    if (before.sidebar) $('#sidebar-toggle').click();
    $('#pr-paper').value = 'A4'; $('#pr-orient').value = 'p';
    const [[w, s], [e, n]] = PARK, lat = ((s + n) / 2) * Math.PI / 180;
    const wm = (e - w) * 111320 * Math.cos(lat), hm = (n - s) * 110900; // מטרים
    dlg.hidden = false;
    const L = layout(opts());
    const need = Math.max(wm / (L.mapW / 1000), hm / (L.mapH / 1000)) * 1.03; // שוליים קטנים
    const scale = SCALES.find((v) => v >= need) || SCALES.at(-1);
    $('#pr-scale-n').value = String(scale); $('#pr-scale-box').hidden = true;
    frame.hidden = false;
    const f = updateFrame(), mpp = ((L.mapW / 1000) * scale) / f.w; // כך שהמסגרת על המסך מראה בדיוק את תחום ההדפסה
    map.stop();
    map.jumpTo({ center: [(w + e) / 2, (s + n) / 2], zoom: Math.log2((40075016.686 * Math.cos(lat)) / (512 * mpp)), pitch: 0, bearing: 0 });
  }
  const restore = () => {
    if (!before) return;
    const { mode, sidebar, ...camera } = before; before = null;
    if (sidebar && !$('#sidebar-toggle').classList.contains('is-on')) $('#sidebar-toggle').click();
    ctx.setMode(mode); map.stop(); map.jumpTo(camera);
  };
  btn.addEventListener('click', () => { if (dlg.hidden) fitPark(); open(); });
  $('#pr-cancel').addEventListener('click', () => { close(); restore(); });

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
    if (L.legend) c.legendRect = drawLegend(g, px, L);
    // תחתית: תאריך ומקור
    if (o.date) {
      g.fillStyle = '#5b6b73'; g.font = font(2.8);
      const b = ctx.getBasemap();
      const src = b.hybrid ? 'Esri, Maxar · © OpenStreetMap' : b.id.startsWith('ofm') ? ATTR.ofm : b.raster ? 'Esri, Maxar' : ATTR.esri;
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

  // הדוגמיות מהמקרא שבמפה, כתמונות. נטענות לפני הרכבת העמוד
  const swatches = new Map();
  const swatchHtml = (r) => ctx.legendSwatch(r.l, r.l.cfg, r.color, r.value);
  const loadSwatches = (L) => Promise.all((L.legend?.cols.flat() || []).filter((r) => !r.title).map(async (r) => {
    const html = swatchHtml(r); if (swatches.has(html)) return;
    const img = new Image(), src = html.match(/^<img[^>]* src="([^"]+)"/)?.[1];
    // תמונת SVG לקנבס צריכה מידות מפורשות, גדולות כדי שתהיה חדה בהדפסה
    img.src = src || `data:image/svg+xml,${encodeURIComponent(html.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="260" height="180" '))}`;
    await img.decode().then(() => swatches.set(html, img), () => {});
  }));
  function drawLegend(g, px, L) {
    const X = (mm) => mm * px;
    const { cols, w, h, s, lh, colW, pad, head, pos } = L.legend;
    const gap = L.mapX > L.m + 1 ? 4.5 : 0; // מקום לתוויות הגריד
    let x, y;
    if (pos === 'below') { x = L.mapX; y = L.mapY + L.mapH + 3 + gap; }
    else if (pos === 'side') { x = RTL ? L.m : L.mapX + L.mapW + 3; y = L.mapY; }
    else {
      // בתוך המפה: ברירת מחדל בפינה התחתונה, או היכן שהמשתמש גרר
      const at = legendAt || [1, 1], free = [Math.max(0, L.mapW - w - 6), Math.max(0, L.mapH - h - 6)];
      x = L.mapX + 3 + free[0] * at[0]; y = L.mapY + 3 + free[1] * at[1];
    }
    g.fillStyle = 'rgba(255,255,255,.93)'; g.strokeStyle = '#9aa7ab'; g.lineWidth = X(0.25);
    g.beginPath(); g.roundRect(X(x), X(y), X(w), X(h), X(1.5)); g.fill(); g.stroke();
    g.direction = RTL ? 'rtl' : 'ltr';
    g.textAlign = RTL ? 'right' : 'left';
    const font = (mm, weight) => `${weight} ${X(mm * s)}px Heebo, Arial, sans-serif`;
    g.fillStyle = '#0a3a4c'; g.font = font(3.2, 700);
    g.fillText(t('מקרא'), X(RTL ? x + w - pad : x + pad), X(y + pad + 3 * s));
    cols.forEach((col, ci) => {
      const step = pos === 'below' ? (w - 2 * pad) / cols.length : colW;
      const start = RTL ? x + w - pad - ci * step : x + pad + ci * step; // צד ההתחלה של העמודה
      const at = (inset) => (RTL ? start - inset : start + inset);
      const text = (str, inset, yy) => g.fillText(str, X(at(inset)), X(yy), X(Math.min(step, colW * 1.3) - inset - 1));
      col.forEach((r, ri) => {
        const yy = y + pad + head + 3 * s + ri * lh - s;
        if (r.title) { g.fillStyle = '#14262e'; g.font = font(2.9, 600); text(t(r.title), 0, yy); return; }
        const geom = { esriGeometryPolygon: 'poly', esriGeometryPolyline: 'line' }[r.l.meta?.geometryType] || 'pt', sx = at(2.5 * s);
        g.fillStyle = r.color; g.strokeStyle = r.color;
        const img = swatches.get(swatchHtml(r));
        if (img) { // אותו סמל כמו במפה: גובה מלא לסמל נקודתי, מלבן לקו ולשטח
          const ih = (geom === 'pt' && img.height !== 180 ? 4.6 : 3.6) * s, iw = ih * img.width / img.height;
          g.drawImage(img, X(sx - iw / 2), X(yy - 1.1 * s - ih / 2), X(iw), X(ih));
        } else if (geom === 'pt') { g.beginPath(); g.arc(X(sx), X(yy - 1.1 * s), X(1.5 * s), 0, 7); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = X(0.3); g.stroke(); }
        else if (geom === 'line') { g.lineWidth = X(0.9 * s); g.beginPath(); g.moveTo(X(sx - 2.5 * s), X(yy - 1.1 * s)); g.lineTo(X(sx + 2.5 * s), X(yy - 1.1 * s)); g.stroke(); }
        else { g.globalAlpha = 0.6; g.fillRect(X(sx - 2.2 * s), X(yy - 2.8 * s), X(4.4 * s), X(3.2 * s)); g.globalAlpha = 1; }
        g.fillStyle = r.single ? '#14262e' : '#3a4a50'; g.font = font(r.single ? 2.9 : 2.7, r.single ? 600 : 400);
        text(t(r.single || r.label), 7 * s, yy);
      });
    });
    return { x, y, w, h };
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
    await loadSwatches(L);
    await logoImg.decode?.().catch(() => {});
    return { page: compose(mapC, o, L, f.w), o, L, mapC, fw: f.w };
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
  function show() {
    $('.pr-preview__page', pv).replaceChildren(ready.page);
    $('#pr-pv-go').textContent = ready.o.fmt === 'print' ? 'הדפסה' : `הורדת ${{ pdf: 'PDF', png: 'PNG', jpg: 'JPEG' }[ready.o.fmt]}`;
    pv.querySelectorAll('[data-to]').forEach((sel) => { sel.value = $(sel.dataset.to).value; });
    const items = legendItems(), box = $('.pr-pv-layers', pv);
    box.replaceChildren(...items.map(({ key, l }) => {
      const label = document.createElement('label'); label.innerHTML = '<input type="checkbox"> <span></span>';
      label.querySelector('span').textContent = t(l.cfg.title);
      const c = label.querySelector('input'); c.checked = !legendOff.has(key);
      c.addEventListener('change', () => { if (c.checked) legendOff.delete(key); else legendOff.add(key); refresh(); });
      return label;
    }));
    $('details', pv).hidden = !items.length;
    $('.pr-pv-hint', pv).hidden = ready.L.legend?.pos !== 'inside';
    ready.page.style.touchAction = ready.L.legend?.pos === 'inside' ? 'none' : '';
    drag(ready);
  }
  async function refresh() {
    setBusy(true);
    pv.classList.add('is-busy');
    try {
      dlg.hidden = false; // המסגרת מחושבת לפי ההגדרות שבחלון
      ready = await renderPage(); show(); pv.hidden = false;
    } catch (e) { fail(e); closePreview(true); }
    finally { setBusy(false); pv.classList.remove('is-busy'); }
  }
  // גרירת המקרא בתוך המפה: מסגרת מקווקוות עוקבת אחרי הגרירה, ובסיום העמוד מורכב מחדש
  function drag(r) {
    const page = r.page, rect = page.legendRect;
    if (!rect || r.L.legend.pos !== 'inside') return;
    page.addEventListener('pointerdown', (e) => {
      const box = page.getBoundingClientRect(), k = box.width / r.L.W;
      const mmX = (e.clientX - box.left) / k, mmY = (e.clientY - box.top) / k;
      if (mmX < rect.x || mmX > rect.x + rect.w || mmY < rect.y || mmY > rect.y + rect.h) return;
      e.preventDefault(); page.setPointerCapture(e.pointerId);
      const ghost = document.createElement('div'); ghost.className = 'pr-ghost'; document.body.append(ghost);
      const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
      let nx = rect.x, ny = rect.y;
      const move = (ev) => {
        nx = clamp(rect.x + (ev.clientX - e.clientX) / k, r.L.mapX + 3, r.L.mapX + r.L.mapW - rect.w - 3);
        ny = clamp(rect.y + (ev.clientY - e.clientY) / k, r.L.mapY + 3, r.L.mapY + r.L.mapH - rect.h - 3);
        Object.assign(ghost.style, { left: `${box.left + nx * k}px`, top: `${box.top + ny * k}px`, width: `${rect.w * k}px`, height: `${rect.h * k}px` });
      };
      move(e);
      const up = () => {
        page.removeEventListener('pointermove', move); page.removeEventListener('pointerup', up); page.removeEventListener('pointercancel', up);
        ghost.remove();
        legendAt = [clamp((nx - r.L.mapX - 3) / Math.max(1, r.L.mapW - rect.w - 6), 0, 1), clamp((ny - r.L.mapY - 3) / Math.max(1, r.L.mapH - rect.h - 6), 0, 1)];
        ready = { ...r, page: compose(r.mapC, r.o, r.L, r.fw) }; show();
      };
      page.addEventListener('pointermove', move); page.addEventListener('pointerup', up); page.addEventListener('pointercancel', up);
    });
  }
  pv.querySelectorAll('[data-to]').forEach((sel) => sel.addEventListener('change', () => { $(sel.dataset.to).value = sel.value; refresh(); }));
  $('#pr-view').addEventListener('click', () => refresh());
  $('#pr-pv-back').addEventListener('click', () => closePreview(true));
  $('#pr-pv-go').addEventListener('click', async () => {
    const r = ready, printWin = openPrintWin(r.o);
    try { await output(r, printWin); } catch (e) { fail(e, printWin); }
  });
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && !pv.hidden) closePreview(true); });
}
