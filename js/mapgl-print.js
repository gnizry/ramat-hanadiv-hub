// הדפסה וייצוא של המפה (דף MapLibre): כותרת, מקרא, חץ צפון, קנה מידה, גודל דף, כיוון, רזולוציה וסוג קובץ.
// המפה מצולמת ברזולוציה גבוהה (pixelRatio) מתוך אותו אזור שנראה במסגרת, והעמוד מורכב על קנבס.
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
      <label>כותרת<input id="pr-title" value="רמת הנדיב – מפה"></label>
      <label>כותרת משנה<input id="pr-sub" placeholder="לא חובה"></label>
      <div class="pr-grid">
        <label>גודל דף<select id="pr-paper"><option>A4</option><option>A3</option><option>A5</option><option>A2</option></select></label>
        <label>פריסה<select id="pr-orient"><option value="l">לרוחב</option><option value="p">לאורך</option></select></label>
        <label>רזולוציה<select id="pr-dpi"><option value="96">96 (מסך)</option><option value="150" selected>150</option><option value="300">300 (הדפסה)</option></select></label>
        <label>סוג קובץ<select id="pr-fmt"><option value="png">PNG</option><option value="jpg">JPEG</option><option value="pdf">PDF</option><option value="print">הדפסה ישירה</option></select></label>
      </div>
      <div class="pr-checks">
        <label><input type="checkbox" id="pr-legend" checked> מקרא</label>
        <label><input type="checkbox" id="pr-north" checked> חץ צפון</label>
        <label><input type="checkbox" id="pr-scale" checked> קנה מידה</label>
        <label><input type="checkbox" id="pr-date" checked> תאריך ומקור</label>
      </div>
      <p class="pr-note">המסגרת על המפה מראה בדיוק מה ייכלל. הזיזו והגדילו את המפה כדי לבחור את האזור.</p>
      <div class="pr-actions"><button type="button" id="pr-go" class="pr-primary">ייצוא</button><button type="button" id="pr-cancel">סגירה</button></div>
    </div>`;
  document.body.appendChild(dlg);
  const frame = document.createElement('div');
  frame.className = 'pr-frame'; frame.hidden = true;
  $('.map-area').appendChild(frame);
  const busy = document.createElement('div');
  busy.className = 'pr-busy'; busy.hidden = true; busy.textContent = 'מכין קובץ…';
  $('.map-area').appendChild(busy);

  const opts = () => ({
    title: $('#pr-title').value.trim(), sub: $('#pr-sub').value.trim(), paper: $('#pr-paper').value, land: $('#pr-orient').value === 'l',
    dpi: +$('#pr-dpi').value, fmt: $('#pr-fmt').value, legend: $('#pr-legend').checked, north: $('#pr-north').checked, scale: $('#pr-scale').checked, date: $('#pr-date').checked,
  });
  // גאומטריית העמוד במ"מ: דף, אזור המפה (מתחת לכותרת)
  const layout = (o) => {
    const [a, b] = PAPER[o.paper];
    const W = o.land ? b : a, H = o.land ? a : b;
    const m = 8, top = (o.title ? 12 : 0) + (o.sub ? 6 : 0) + m, bottom = o.date ? 9 : m;
    return { W, H, m, mapX: m, mapY: top, mapW: W - 2 * m, mapH: H - top - bottom };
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
  async function captureMap(fw, fh, targetPx) {
    const el = $('#gl');
    const saved = { cssText: el.style.cssText, pr: window.devicePixelRatio };
    const area = $('.map-area').getBoundingClientRect();
    busy.hidden = false;
    try {
      Object.assign(el.style, { inset: 'auto', width: `${fw}px`, height: `${fh}px`, left: `${(area.width - fw) / 2}px`, top: `${(area.height - fh) / 2}px` });
      map.resize();
      const pr = Math.min(targetPx / fw, 6);
      map.setPixelRatio?.(pr);
      map.triggerRepaint();
      await new Promise((r) => { const t = setTimeout(r, 25000); map.once('idle', () => { clearTimeout(t); r(); }); });
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const c = document.createElement('canvas');
      const src = map.getCanvas();
      c.width = src.width; c.height = src.height;
      c.getContext('2d').drawImage(src, 0, 0);
      return c;
    } finally {
      el.style.cssText = saved.cssText;
      map.setPixelRatio?.(saved.pr);
      map.resize();
      busy.hidden = true;
    }
  }

  // --- הרכבת העמוד ---------------------------------------------------------------------------
  function compose(mapCanvas, o, L, fw) {
    const px = o.dpi / 25.4; // פיקסלים למ"מ
    const c = document.createElement('canvas');
    c.width = Math.round(L.W * px); c.height = Math.round(L.H * px);
    const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    g.direction = 'rtl'; g.textBaseline = 'alphabetic';
    const X = (mm) => mm * px;
    const font = (mm, w = 400) => `${w} ${mm * px}px Heebo, "Segoe UI", Arial, sans-serif`;
    // כותרת
    let y = L.m;
    if (o.title) { g.fillStyle = '#0a3a4c'; g.font = font(7, 700); g.textAlign = 'right'; g.fillText(o.title, X(L.W - L.m), X(y + 6.5)); y += 12; }
    if (o.sub) { g.fillStyle = '#5b6b73'; g.font = font(3.8); g.textAlign = 'right'; g.fillText(o.sub, X(L.W - L.m), X(y - 1.5)); }
    // המפה
    g.drawImage(mapCanvas, X(L.mapX), X(L.mapY), X(L.mapW), X(L.mapH));
    g.strokeStyle = '#2b3a40'; g.lineWidth = X(0.3); g.strokeRect(X(L.mapX), X(L.mapY), X(L.mapW), X(L.mapH));
    const R = L.mapX + L.mapW, B = L.mapY + L.mapH;
    // חץ צפון (מסתובב עם כיוון המפה)
    if (o.north) {
      const cx = L.mapX + 10, cy = L.mapY + 14;
      g.save(); g.translate(X(cx), X(cy)); g.rotate((-map.getBearing() * Math.PI) / 180);
      g.fillStyle = 'rgba(255,255,255,.85)'; g.beginPath(); g.arc(0, 0, X(8), 0, 7); g.fill();
      g.fillStyle = '#0a3a4c'; g.beginPath(); g.moveTo(0, -X(6)); g.lineTo(X(3), X(4)); g.lineTo(0, X(2)); g.closePath(); g.fill();
      g.fillStyle = '#8a9aa0'; g.beginPath(); g.moveTo(0, -X(6)); g.lineTo(-X(3), X(4)); g.lineTo(0, X(2)); g.closePath(); g.fill();
      g.restore();
      g.fillStyle = '#0a3a4c'; g.font = font(3.2, 700); g.textAlign = 'center'; g.fillText('צפון', X(cx), X(cy + 11.5));
    }
    // קנה מידה (רק בתצוגה מלמעלה)
    if (o.scale && map.getPitch() < 10) {
      const lat = map.getCenter().lat * Math.PI / 180;
      const mpp = (40075016.686 * Math.cos(lat)) / (512 * 2 ** map.getZoom()); // מטר לפיקסל מסך
      const metersPerMm = (mpp * fw) / L.mapW;
      const target = metersPerMm * 40; // בערך 40 מ"מ
      const nice = [10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000].reduce((a, b) => (Math.abs(b - target) < Math.abs(a - target) ? b : a));
      const len = nice / metersPerMm, x0 = L.mapX + 6, y0 = B - 7;
      g.fillStyle = 'rgba(255,255,255,.85)'; g.fillRect(X(x0 - 3), X(y0 - 6), X(len + 6), X(11));
      g.fillStyle = '#14262e'; g.fillRect(X(x0), X(y0), X(len), X(1.2)); g.fillRect(X(x0), X(y0 - 2), X(0.4), X(3.2)); g.fillRect(X(x0 + len - 0.4), X(y0 - 2), X(0.4), X(3.2));
      g.font = font(3); g.textAlign = 'left'; g.fillText(nice >= 1000 ? `${nice / 1000} ק"מ` : `${nice} מ'`, X(x0), X(y0 - 2.8));
    }
    // מקרא
    if (o.legend) drawLegend(g, px, L, R, B);
    // תחתית: תאריך ומקור
    if (o.date) {
      g.fillStyle = '#5b6b73'; g.font = font(2.8); g.textAlign = 'right';
      const b = ctx.getBasemap();
      const src = b.id.startsWith('google') ? ATTR.google : b.id.startsWith('ofm') ? ATTR.ofm : b.raster ? 'Esri, Maxar' : ATTR.esri;
      g.fillText(`הופק: ${new Date().toLocaleDateString('he-IL')} · רמת הנדיב – מפות ומידע גיאוגרפי`, X(L.W - L.m), X(L.H - 4));
      g.textAlign = 'left'; g.fillText(`${src} · MapLibre`, X(L.m), X(L.H - 4));
    }
    return c;
  }

  function drawLegend(g, px, L, R, B) {
    const X = (mm) => mm * px;
    const items = [...ctx.mounted].map((k) => ctx.cache.get(k)).filter((l) => l?.kind === 'feature' && l.legend?.length && l.cfg?.style !== 'contours' && l.cfg?.itemId !== 'abbaafda33bc457998158d8bf818107f');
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
    g.fillStyle = '#0a3a4c'; g.font = `700 ${X(3.2 * scale)}px Heebo, Arial, sans-serif`; g.textAlign = 'right';
    let y = y1 + pad + 3 * scale;
    g.fillText('מקרא', X(x1 - pad), X(y)); y += lh * scale;
    items.forEach((l) => {
      const geom = { esriGeometryPolygon: 'poly', esriGeometryPolyline: 'line' }[l.meta?.geometryType] || 'pt';
      const sw = (color, yy) => {
        const sx = x1 - pad - 2.5 * scale;
        g.fillStyle = color; g.strokeStyle = color;
        if (geom === 'pt') { g.beginPath(); g.arc(X(sx), X(yy - 1.1 * scale), X(1.5 * scale), 0, 7); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = X(0.3); g.stroke(); }
        else if (geom === 'line') { g.lineWidth = X(0.9 * scale); g.beginPath(); g.moveTo(X(sx - 2.5 * scale), X(yy - 1.1 * scale)); g.lineTo(X(sx + 2.5 * scale), X(yy - 1.1 * scale)); g.stroke(); }
        else { g.globalAlpha = 0.6; g.fillRect(X(sx - 2.2 * scale), X(yy - 2.8 * scale), X(4.4 * scale), X(3.2 * scale)); g.globalAlpha = 1; }
      };
      const labeled = l.legend.some((e) => e.label);
      g.fillStyle = '#14262e'; g.font = `600 ${X(2.9 * scale)}px Heebo, Arial, sans-serif`; g.textAlign = 'right';
      if (!labeled) { sw(l.legend[0].color, y); g.fillText(l.cfg.title, X(x1 - pad - 7 * scale), X(y)); y += lh * scale; return; }
      g.fillText(l.cfg.title, X(x1 - pad), X(y)); y += lh * scale;
      l.legend.filter((e) => e.label).forEach((e) => {
        sw(e.color, y);
        g.fillStyle = '#3a4a50'; g.font = `400 ${X(2.7 * scale)}px Heebo, Arial, sans-serif`; g.textAlign = 'right';
        g.fillText(e.label, X(x1 - pad - 7 * scale), X(y)); y += lh * scale;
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

  $('#pr-go').addEventListener('click', async () => {
    const o = opts(), L = layout(o), f = updateFrame();
    const printWin = o.fmt === 'print' ? window.open('', '_blank') : null; // נפתח מיד, כדי שחוסם החלונות לא יפריע
    $('#pr-go').disabled = true;
    frame.hidden = true; dlg.hidden = true;
    try {
      const px = o.dpi / 25.4;
      const mapC = await captureMap(f.w, f.h, L.mapW * px);
      const page = compose(mapC, o, L, f.w);
      const base = 'ramat-hanadiv-map';
      if (o.fmt === 'png') download(await toBlob(page, 'image/png'), `${base}.png`);
      else if (o.fmt === 'jpg') download(await toBlob(page, 'image/jpeg', 0.92), `${base}.jpg`);
      else if (o.fmt === 'pdf') download(await pdfFromCanvas(page, L.W, L.H), `${base}.pdf`);
      else if (printWin) {
        const url = URL.createObjectURL(await toBlob(page, 'image/jpeg', 0.92));
        printWin.document.write(`<!doctype html><title>${o.title || 'מפה'}</title><style>@page{size:${o.paper} ${o.land ? 'landscape' : 'portrait'};margin:0}html,body{margin:0}img{width:100%;display:block}</style><img src="${url}">`);
        printWin.document.close();
        printWin.onload = () => setTimeout(() => printWin.print(), 300);
        setTimeout(() => printWin.print(), 1500);
      }
    } catch (e) {
      console.warn('print failed', e);
      printWin?.close();
      alert('לא הצלחתי להכין את הקובץ. נסו רזולוציה נמוכה יותר.');
    } finally { $('#pr-go').disabled = false; }
  });
}
