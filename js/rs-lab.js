// חישה מרחוק מתקדמת: זיהוי שינויים, סיווג והפקת שכבות וקטוריות, תובנות על הפארק ועזרה.
// מקבל מ-mapgl-remote.js ממשק (api) לקריאת הלוויין, לאזור הנבחר ולציור על המפה.
import { t } from './i18n.js';
import { regions, kmeans } from './rs-classify.js';

const PIXEL_DUNAM = 0.1; // פיקסל של 10×10 מטר
const hex = (c) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const fmtD = (n) => n.toLocaleString(undefined, { maximumFractionDigits: n < 10 ? 1 : 0 });
const median = (a) => { a.sort((x, y) => x - y); const m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; };

// --- קבוצות קבועות --------------------------------------------------------------------------
// שינוי במדד: 1..5 (0 = אין נתון). 3 = ללא שינוי
const CHANGE = [['ירידה חזקה', '#b2182b'], ['ירידה', '#ef8a62'], ['ללא שינוי', '#f2f2f2'], ['עלייה', '#a6d96a'], ['עלייה חזקה', '#1a7837']];
const changeClass = (d, th) => (d <= -2 * th ? 1 : d <= -th ? 2 : d < th ? 3 : d < 2 * th ? 4 : 5);
// חומרת שריפה לפי dNBR (לפני פחות אחרי), ספי USGS
const BURN = [['התאוששות או צמיחה', '#1a7837'], ['לא נשרף', '#f2f2f2'], ['שריפה קלה', '#fee08b'], ['שריפה בינונית-קלה', '#fdae61'], ['שריפה בינונית-חמורה', '#f46d43'], ['שריפה חמורה', '#a50026']];
const burnClass = (d) => (d < -0.1 ? 1 : d < 0.1 ? 2 : d < 0.27 ? 3 : d < 0.44 ? 4 : d < 0.66 ? 5 : 6);
const KINDS = [['צמיחה והתחדשות', '#1a9850'], ['חשיפת קרקע או פגיעה בצומח', '#b2182b'], ['התייבשות', '#fdae61'], ['שינוי אחר', '#7b3294']];
const COVER = [['מים', '#2b7bbf'], ['קרקע חשופה ובינוי', '#d6b278'], ['צמחייה דלילה ועשבונית', '#c9d96a'], ['צמחייה צפופה (חורש ומטעים)', '#2e7d32']];
const coverClass = (ndvi, ndwi, a, b) => (ndwi > 0.05 ? 1 : ndvi < a ? 2 : ndvi < b ? 3 : 4);

const METHODS = {
  veg: ['שינוי בצמחייה (NDVI)', 'ההפרש בצמחייה הירוקה בין שני התאריכים, בחמש דרגות. מומלץ להשוות אותה עונה בשנים שונות.'],
  index: ['שינוי במדד לבחירה', 'ההפרש במדד שנבחר (לחות, קרקע חשופה, בינוי ועוד) בחמש דרגות.'],
  burn: ['חומרת שריפה (dNBR)', 'מדד NBR לפני פחות אחרי, לפי דרגות החומרה המקובלות של USGS. בחרו תאריך לפני השריפה ותאריך אחריה.'],
  cva: ['סוג השינוי (ניתוח וקטור שינוי)', 'משלב צמחייה, לחות וקרקע חשופה: איפה השתנה הכי הרבה, ומה סוג השינוי.'],
  cover: ['מעברים בין כיסויי שטח', 'מסווג כל תאריך לסוגי כיסוי, ומראה מה הפך למה.'],
  anomaly: ['חריגה מהרגיל לעונה', 'משווה את התאריך לחציון של אותו חודש בשנים קודמות. מבדיל בין שינוי עונתי רגיל לשינוי חריג.'],
};

// --- עזר משותף ------------------------------------------------------------------------------
const save = (name, text, type) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); };
const minPixelsOptions = [0.2, 0.5, 1, 2, 5, 10].map((v) => `<option value="${v}"${v === 0.5 ? ' selected' : ''}>${v}</option>`).join('');
let serial = 0;

export function initLab(api, panes) {
  const { map, W, H } = api;
  const inRoi = (px) => { const m = new Uint8Array(W * H); px.forEach((i) => { m[i] = 1; }); return m; };

  // --- מקבוצות לפוליגונים ---
  function features(classes, list, minPixels, extra) {
    return regions(classes, W, H, minPixels).map((g) => ({
      type: 'Feature',
      properties: { 'סוג': t(list[g.value - 1][0]), 'שטח (דונם)': +(g.pixels * PIXEL_DUNAM).toFixed(1), ...extra },
      geometry: { type: 'Polygon', coordinates: g.rings.map((ring) => ring.map(([c, r]) => api.toLonLat(c, r))) },
    }));
  }
  async function addVector(title, feats, list) {
    const renderer = { type: 'uniqueValue', field1: 'סוג', uniqueValueInfos: list.map(([name, color]) => ({ value: t(name), label: t(name), color })) };
    const url = URL.createObjectURL(new Blob([JSON.stringify({ type: 'FeatureCollection', features: feats, renderer })], { type: 'application/geo+json' }));
    api.clearRaster();
    await api.ctx.addUserLayer('added', { id: `rs-${Date.now()}-${++serial}`, title, ext: { type: 'geojson', url } }, true);
  }

  // תוצאה מסווגת: תמונה על המפה, טבלת שטחים עם צבעים לעריכה, והפקת שכבה. skip = קבוצות שלא נכנסות לשכבה
  function present(box, { classes, list, px, title, date, method, skip = [] }) {
    const minPixels = Math.max(1, Math.round(+box.dataset.min / PIXEL_DUNAM));
    // מסננים כתמים קטנים מהשטח המינימלי
    const clean = new Uint8Array(W * H);
    const sizes = sizeByPixel(classes);
    for (const i of px) if (classes[i] && sizes[i] >= minPixels) clean[i] = classes[i];
    const colors = list.map(([, c]) => c);
    const draw = () => api.showCanvas(api.paint((i) => (clean[i] ? rgb(colors[clean[i] - 1]) : null)));
    draw();
    const count = new Array(list.length).fill(0);
    let total = 0;
    for (const i of px) { if (clean[i]) { count[clean[i] - 1]++; total++; } }
    box.innerHTML = `<div class="rs-title">${title}</div>
      <div class="an-groups">${list.map(([name], k) => (count[k] ? `<label class="rs-class"><input type="color" data-k="${k}" value="${colors[k]}"><span>${t(name)}</span><b>${fmtD(count[k] * PIXEL_DUNAM)} ${t('דונם')} · ${Math.round((count[k] / total) * 100)}%</b></label>` : '')).join('')}</div>
      <div class="acct-row rs-btns"><button type="button" class="acct-more" data-layer>${t('הפקת שכבה וקטורית')}</button><button type="button" class="acct-more" data-gj>GeoJSON</button><button type="button" class="acct-more" data-csv>CSV</button></div>`;
    box.querySelectorAll('[data-k]').forEach((i) => i.addEventListener('input', () => { colors[+i.dataset.k] = i.value; draw(); }));
    const vector = () => {
      const v = clean.slice(); v.forEach((c, i) => { if (skip.includes(c)) v[i] = 0; });
      return features(v, list, minPixels, { 'תאריך': date, 'שיטה': method });
    };
    const colored = () => list.map(([n], k) => [n, colors[k]]);
    box.querySelector('[data-layer]').addEventListener('click', async (e) => {
      const b = e.currentTarget, feats = vector();
      if (!feats.length) { b.textContent = t('אין פוליגונים להפקה'); return; }
      b.disabled = true; await addVector(`${title} · ${date}`, feats, colored()); b.disabled = false;
    });
    box.querySelector('[data-gj]').addEventListener('click', () => save('classes.geojson', JSON.stringify({ type: 'FeatureCollection', features: vector() }), 'application/geo+json'));
    box.querySelector('[data-csv]').addEventListener('click', () => save('classes.csv', '\ufeff' + [['class', 'dunam', 'percent'], ...list.map(([n], k) => [`"${t(n)}"`, (count[k] * PIXEL_DUNAM).toFixed(1), total ? ((count[k] / total) * 100).toFixed(1) : 0])].map((r) => r.join(',')).join('\r\n'), 'text/csv;charset=utf-8'));
  }
  function sizeByPixel(classes) {
    const size = new Int32Array(W * H), seen = new Uint8Array(W * H);
    for (let s = 0; s < W * H; s++) {
      if (!classes[s] || seen[s]) continue;
      const stack = [s], cells = []; seen[s] = 1;
      while (stack.length) {
        const i = stack.pop(), c = i % W; cells.push(i);
        for (const j of [c > 0 ? i - 1 : -1, c < W - 1 ? i + 1 : -1, i - W, i + W]) if (j >= 0 && j < W * H && !seen[j] && classes[j] === classes[s]) { seen[j] = 1; stack.push(j); }
      }
      cells.forEach((i) => { size[i] = cells.length; });
    }
    return size;
  }

  // תמונות אותו חודש בשנים קודמות (אחת לשנה, הבהירה ביותר), וחציון לכל פיקסל
  async function baseline(scene, key, years, say) {
    const [y, m] = scene.date.split('-').map(Number), stack = [], used = [];
    for (let k = 1; k <= years; k++) {
      say(`${t('קורא שנים קודמות…')} ${k}/${years}`);
      const list = await api.scenesOf(y - k, m).catch(() => []);
      const best = [...list].sort((a, b) => a.cloud - b.cloud)[0];
      if (!best || best.cloud > 40) continue;
      stack.push(await api.grid(best, key)); used.push(best.date);
    }
    if (!stack.length) return null;
    const out = new Float32Array(W * H), v = [];
    for (let i = 0; i < out.length; i++) {
      v.length = 0;
      for (const g of stack) if (!Number.isNaN(g[i])) v.push(g[i]);
      out[i] = v.length ? median(v) : NaN;
    }
    return { grid: out, used };
  }

  // --- לשונית שינויים --------------------------------------------------------------------------
  const change = panes.change;
  const numericKeys = Object.entries(api.INDICES).filter(([, v]) => v.range && !v.topo);
  change.innerHTML = `<label class="an-l">${t('שיטת הניתוח')}<select data-method>${Object.entries(METHODS).map(([k, [n]]) => `<option value="${k}">${t(n)}</option>`).join('')}</select></label>
    <div class="acct-msg" data-about></div>
    <label class="an-l" data-key-row>${t('מדד')}<select data-key>${numericKeys.map(([k, v]) => `<option value="${k}">${t(v.name)}</option>`).join('')}</select></label>
    <label class="an-l" data-th-row>${t('סף לשינוי משמעותי')} <output data-th-out>0.10</output><input type="range" data-th min="0.04" max="0.3" step="0.01" value="0.1"></label>
    <label class="an-l" data-years-row>${t('כמה שנים אחורה')}<select data-years><option>3</option><option selected>4</option><option>5</option></select></label>
    <label class="an-l">${t('שטח מינימלי לכתם (דונם)')}<select data-min>${minPixelsOptions}</select></label>
    <button type="button" class="acct-more an-run" data-run>${t('זיהוי שינויים')}</button>
    <div data-res></div>`;
  const c = (s) => change.querySelector(s);
  const syncMethod = () => {
    const m = c('[data-method]').value;
    c('[data-about]').textContent = t(METHODS[m][1]);
    c('[data-key-row]').hidden = !['index', 'anomaly'].includes(m);
    c('[data-th-row]').hidden = m === 'burn' || m === 'cover';
    c('[data-years-row]').hidden = m !== 'anomaly';
    c('[data-res]').innerHTML = '';
    api.needsSecondDate(m !== 'anomaly');
  };
  c('[data-method]').addEventListener('change', () => { api.clearRaster(); syncMethod(); });
  c('[data-th]').addEventListener('input', (e) => { c('[data-th-out]').textContent = (+e.target.value).toFixed(2); });
  let job = 0;
  c('[data-run]').addEventListener('click', async () => {
    const id = ++job, box = c('[data-res]'), m = c('[data-method]').value, th = +c('[data-th]').value;
    const say = (s) => { if (id === job) box.innerHTML = `<div class="acct-msg">${s}</div>`; };
    const a = api.sceneA(), b = api.sceneB();
    if (!a || (m !== 'anomaly' && !b)) return say(t('בחרו תאריכים.'));
    if (m !== 'anomaly' && a.date === b.date) return say(t('בחרו שני תאריכים שונים.'));
    say(t('מחשב…'));
    try {
      const px = await api.roiPixels();
      if (!px.length) return say(t('בחרו קודם את האזור.'));
      const [now, then] = m !== 'anomaly' && a.date < b.date ? [b, a] : [a, b]; // תמיד מאוחר פחות מוקדם
      const classes = new Uint8Array(W * H), mask = inRoi(px);
      let list = CHANGE, skip = [3], note = '';
      if (m === 'veg' || m === 'index' || m === 'anomaly') {
        const key = m === 'veg' ? 'ndvi' : c('[data-key]').value;
        const after = await api.grid(now, key);
        let before;
        if (m === 'anomaly') {
          const base = await baseline(now, key, +c('[data-years]').value, say);
          if (!base) return say(t('אין תצלומים בהירים בשנים קודמות.'));
          before = base.grid; note = `${t('הבסיס: חציון של')} ${base.used.map(api.fmtDate).join(', ')}`;
        } else before = await api.grid(then, key);
        for (const i of px) { const d = after[i] - before[i]; if (!Number.isNaN(d)) classes[i] = changeClass(d, th); }
      } else if (m === 'burn') {
        const [after, before] = await Promise.all([api.grid(now, 'nbr'), api.grid(then, 'nbr')]);
        list = BURN; skip = [2];
        for (const i of px) { const d = before[i] - after[i]; if (!Number.isNaN(d)) classes[i] = burnClass(d); }
      } else if (m === 'cva') {
        const g = await Promise.all(['ndvi', 'ndmi', 'bsi'].flatMap((k) => [api.grid(now, k), api.grid(then, k)]));
        list = KINDS; skip = [];
        for (const i of px) {
          const dv = g[0][i] - g[1][i], dm = g[2][i] - g[3][i], ds = g[4][i] - g[5][i];
          if (!(Math.hypot(dv, dm, ds) >= th * 1.5)) continue;
          classes[i] = dv > th / 2 ? 1 : dv < -th / 2 && ds > 0.04 ? 2 : dm < -th / 2 ? 3 : 4;
        }
        note = t('שטחים ללא שינוי משמעותי אינם צבועים.');
      } else {
        const g = await Promise.all([api.grid(then, 'ndvi'), api.grid(then, 'ndwi'), api.grid(now, 'ndvi'), api.grid(now, 'ndwi')]);
        const trans = new Map();
        for (const i of px) {
          if (!mask[i] || Number.isNaN(g[0][i]) || Number.isNaN(g[2][i])) continue;
          const from = coverClass(g[0][i], g[1][i], 0.25, 0.5), to = coverClass(g[2][i], g[3][i], 0.25, 0.5);
          if (from !== to) { const k = `${from}>${to}`; if (!trans.has(k)) trans.set(k, []); trans.get(k).push(i); }
        }
        const top = [...trans].sort((x, y) => y[1].length - x[1].length).slice(0, 7);
        const palette = ['#d73027', '#1a9850', '#fdae61', '#4575b4', '#7b3294', '#a6611a', '#e7298a'];
        list = top.map(([k], n) => { const [from, to] = k.split('>'); return [`${t(COVER[from - 1][0])} ← ${t(COVER[to - 1][0])}`, palette[n]]; });
        top.forEach(([, cells], n) => cells.forEach((i) => { classes[i] = n + 1; }));
        skip = [];
        note = t('מוצגים רק שטחים ששינו כיסוי.');
        if (!top.length) return say(t('לא נמצאו מעברים בין כיסויי שטח.'));
      }
      if (id !== job) return;
      box.dataset.min = c('[data-min]').value;
      const date = m === 'anomaly' ? now.date : `${then.date} → ${now.date}`;
      present(box, { classes, list, px, title: t(METHODS[m][0]), date, method: t(METHODS[m][0]), skip });
      if (note) box.insertAdjacentHTML('beforeend', `<div class="acct-msg">${note}</div>`);
    } catch (e) { console.warn(e); say(t('לא ניתן לטעון את התצלום. בדקו את החיבור ונסו שוב.')); }
  });
  syncMethod();

  // --- לשונית סיווג ---------------------------------------------------------------------------
  const classify = panes.classify;
  classify.innerHTML = `<div class="acct-msg">${t('הופך את נתוני הלוויין של התאריך שנבחר לקבוצות, ומהן אפשר להפיק שכבה וקטורית.')}</div>
    <label class="an-l">${t('שיטת הסיווג')}<select data-method><option value="cover">${t('כיסוי קרקע לפי ספים')}</option><option value="breaks">${t('דרגות של מדד לבחירה')}</option><option value="kmeans">${t('קיבוץ אוטומטי (k-means)')}</option></select></label>
    <div data-cover-row class="rs-custom"><label class="an-l">${t('NDVI: גבול קרקע חשופה')}<input type="number" data-a step="0.05" value="0.25"></label><label class="an-l">${t('NDVI: גבול צמחייה צפופה')}<input type="number" data-b step="0.05" value="0.5"></label></div>
    <div data-breaks-row><label class="an-l">${t('מדד')}<select data-key>${numericKeys.map(([k, v]) => `<option value="${k}">${t(v.name)}</option>`).join('')}</select></label>
      <label class="an-l">${t('גבולות הדרגות, מופרדים בפסיק')}<input data-breaks dir="ltr" value="0.2, 0.35, 0.5"></label></div>
    <label class="an-l" data-k-row>${t('מספר קבוצות')}<select data-k>${[3, 4, 5, 6, 7, 8].map((n) => `<option${n === 5 ? ' selected' : ''}>${n}</option>`).join('')}</select></label>
    <label class="an-l">${t('שטח מינימלי לכתם (דונם)')}<select data-min>${minPixelsOptions}</select></label>
    <button type="button" class="acct-more an-run" data-run>${t('סיווג')}</button>
    <div data-res></div>`;
  const k = (s) => classify.querySelector(s);
  const syncClass = () => {
    const m = k('[data-method]').value;
    k('[data-cover-row]').hidden = m !== 'cover'; k('[data-breaks-row]').hidden = m !== 'breaks'; k('[data-k-row]').hidden = m !== 'kmeans';
    k('[data-res]').innerHTML = '';
  };
  k('[data-method]').addEventListener('change', () => { api.clearRaster(); syncClass(); });
  k('[data-run]').addEventListener('click', async () => {
    const id = ++job, box = k('[data-res]'), m = k('[data-method]').value, scene = api.sceneA();
    const say = (s) => { if (id === job) box.innerHTML = `<div class="acct-msg">${s}</div>`; };
    if (!scene) return say(t('בחרו תאריכים.'));
    say(t('מחשב…'));
    try {
      const px = await api.roiPixels();
      if (!px.length) return say(t('בחרו קודם את האזור.'));
      const classes = new Uint8Array(W * H);
      let list, title, note = '';
      if (m === 'cover') {
        const [v, w] = await Promise.all([api.grid(scene, 'ndvi'), api.grid(scene, 'ndwi')]);
        const a = +k('[data-a]').value, b = +k('[data-b]').value;
        for (const i of px) if (!Number.isNaN(v[i])) classes[i] = coverClass(v[i], w[i], a, b);
        list = COVER; title = t('כיסוי קרקע');
      } else if (m === 'breaks') {
        const key = k('[data-key]').value, idx = api.INDICES[key], g = await api.grid(scene, key);
        const breaks = k('[data-breaks]').value.split(',').map(Number).filter((x) => !Number.isNaN(x)).sort((x, y) => x - y).slice(0, 8);
        if (!breaks.length) return say(t('הזינו לפחות גבול אחד.'));
        const color = api.colorOf(idx, idx.range), [lo, hi] = idx.range;
        list = Array.from({ length: breaks.length + 1 }, (_, n) => [n === 0 ? `< ${breaks[0]}` : n === breaks.length ? `> ${breaks[n - 1]}` : `${breaks[n - 1]} – ${breaks[n]}`, hex(color(lo + ((n + 0.5) / (breaks.length + 1)) * (hi - lo)))]);
        for (const i of px) { if (Number.isNaN(g[i])) continue; let n = 0; while (n < breaks.length && g[i] >= breaks[n]) n++; classes[i] = n + 1; }
        title = t(idx.name);
      } else {
        const layers = await Promise.all(['ndvi', 'ndmi', 'bsi'].map((key) => api.grid(scene, key)));
        const res = kmeans(layers, px, +k('[data-k]').value);
        if (!res) return say(t('האזור קטן מדי לקיבוץ.'));
        px.forEach((i) => { classes[i] = res.labels[i]; });
        const color = api.colorOf(api.INDICES.ndvi, api.INDICES.ndvi.range);
        list = res.centres.map(([ndvi], n) => [`${t('קבוצה')} ${n + 1} (NDVI ${ndvi.toFixed(2)})`, hex(color(ndvi))]);
        title = t('קיבוץ אוטומטי (k-means)');
        note = t('הקבוצות נוצרות לפי דמיון בצמחייה, לחות וקרקע חשופה. את המשמעות שלהן בודקים בשטח או בתצלום אוויר.');
      }
      if (id !== job) return;
      box.dataset.min = k('[data-min]').value;
      present(box, { classes, list, px, title, date: scene.date, method: title });
      if (note) box.insertAdjacentHTML('beforeend', `<div class="acct-msg">${note}</div>`);
    } catch (e) { console.warn(e); say(t('לא ניתן לטעון את התצלום. בדקו את החיבור ונסו שוב.')); }
  });
  syncClass();

  // --- לשונית תובנות: סריקת הפארק ------------------------------------------------------------
  const insights = panes.insights;
  const SEASON = [
    'חורף: התחדשות עשבונית, שלוליות ומים בנחלים. כדאי להשוות לאותו חודש בשנה שעברה ולבדוק NDWI ו-NDVI.',
    'אביב: שיא הצמחייה. כדאי לחפש כתמים שנשארו חלשים (פגיעה, רעייה או קרקע רדודה).',
    'קיץ: ייבוש. כדאי לעקוב אחרי NDMI (חומר דליק) ואחרי צלקות שריפה.',
    'סתיו: סוף העונה היבשה. כדאי לבדוק עקת יובש בחורש ובמטעים ופגיעות משריפות הקיץ.',
  ];
  insights.innerHTML = `<div class="acct-msg">${t('סורק את שטח הפארק: משווה את התצלום הבהיר האחרון לאותה עונה בשנים קודמות, ומצביע על מקומות שכדאי לבדוק.')}</div>
    <div class="rs-tip">${t(SEASON[[0, 0, 1, 1, 1, 2, 2, 2, 3, 3, 3, 0][new Date().getMonth()]])}</div>
    <button type="button" class="acct-more an-run" data-scan>${t('סריקת הפארק')}</button>
    <div data-res></div>`;
  async function placeOf(lonlat) {
    try {
      let best = null, d = Infinity;
      ((await api.ctx.getPlaces?.()) || []).forEach((f) => {
        const p = f.geometry?.coordinates, name = f.properties?.LabelHeb;
        if (!p || !name || /ענק/.test(f.properties.LabelSize || '')) return;
        const dd = Math.hypot((p[0] - lonlat[0]) * 93800, (p[1] - lonlat[1]) * 110940);
        if (dd < d) { d = dd; best = name; }
      });
      return d < 600 ? best : null;
    } catch { return null; }
  }
  insights.querySelector('[data-scan]').addEventListener('click', async (e) => {
    const b = e.currentTarget, box = insights.querySelector('[data-res]'), id = ++job;
    const say = (s) => { if (id === job) box.innerHTML = `<div class="acct-msg">${s}</div>`; };
    b.disabled = true;
    try {
      say(t('מחפש תצלומים…'));
      const now = new Date();
      let scene = null;
      for (let i = 0; i < 6 && !scene; i++) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        scene = (await api.scenesOf(d.getFullYear(), d.getMonth() + 1)).find((s) => s.cloud < 20) || null;
      }
      if (!scene) return say(t('לא נמצא תצלום בהיר בחצי השנה האחרונה.'));
      const px = await api.parkPixels();
      say(t('קורא את התצלום…'));
      const [ndvi, ndmi, ndwi, nbr] = await Promise.all(['ndvi', 'ndmi', 'ndwi', 'nbr'].map((key) => api.grid(scene, key)));
      const baseV = await baseline(scene, 'ndvi', 4, say), baseM = await baseline(scene, 'ndmi', 4, say);
      // תצלום מלפני כשלושה חודשים, לאיתור שריפה או כריתה מאז
      const past = new Date(`${scene.date}T12:00:00`); past.setMonth(past.getMonth() - 3);
      const earlier = (await api.scenesOf(past.getFullYear(), past.getMonth() + 1).catch(() => [])).filter((s) => s.cloud < 30)[0];
      const oldNbr = earlier ? await api.grid(earlier, 'nbr') : null;
      if (id !== job) return;
      const mean = (g) => { let s = 0, n = 0; for (const i of px) if (!Number.isNaN(g[i])) { s += g[i]; n++; } return s / n; };
      const found = [];
      const scan = async (test, { title, text, color, min = 10, max = 3 }) => {
        const m = new Uint8Array(W * H);
        for (const i of px) if (test(i)) m[i] = 1;
        for (const g of regions(m, W, H, min).sort((x, y) => y.pixels - x.pixels).slice(0, max)) {
          const ring = g.rings[0].map(([col, row]) => api.toLonLat(col, row));
          const lon = ring.map((p) => p[0]), lat = ring.map((p) => p[1]);
          const bounds = [[Math.min(...lon), Math.min(...lat)], [Math.max(...lon), Math.max(...lat)]];
          const centre = [(bounds[0][0] + bounds[1][0]) / 2, (bounds[0][1] + bounds[1][1]) / 2];
          found.push({ title, text, color, bounds, rings: g.rings.map((r) => r.map(([col, row]) => api.toLonLat(col, row))), dunam: g.pixels * PIXEL_DUNAM, place: await placeOf(centre) });
        }
      };
      if (baseV) {
        await scan((i) => ndvi[i] - baseV.grid[i] < -0.12, { title: 'צמחייה חלשה מהרגיל', text: 'ירידה ביחס לאותה עונה. אפשרויות: כריתה או דילול, רעייה, עבודות, שריפה או מחלה.', color: '#b2182b', max: 4 });
        await scan((i) => ndvi[i] - baseV.grid[i] > 0.15, { title: 'צמחייה חזקה מהרגיל', text: 'יותר ירוק מהרגיל לעונה. אפשרויות: השקיה, נביטה מוקדמת או התאוששות.', color: '#1a7837', max: 2 });
      }
      if (baseM) await scan((i) => ndmi[i] - baseM.grid[i] < -0.1, { title: 'יובש חריג בעלווה', text: 'תכולת מים נמוכה מהרגיל. כדאי לבדוק עקת יובש וחומר דליק.', color: '#e08214' });
      if (oldNbr) await scan((i) => oldNbr[i] - nbr[i] > 0.27, { title: 'חשד לשריפה או חשיפה', text: 'ירידה חדה במדד NBR בשלושת החודשים האחרונים.', color: '#7f0000' });
      await scan((i) => ndwi[i] > 0.05, { title: 'מים פתוחים', text: 'בריכה, מאגר או שלולית.', color: '#2b7bbf', min: 3 });
      if (id !== job) return;
      const typical = baseV ? mean(baseV.grid) : null, current = mean(ndvi), diff = typical == null ? null : current - typical;
      const verdict = diff == null ? '' : Math.abs(diff) < 0.03 ? t('דומה לרגיל לעונה') : diff > 0 ? t('ירוק מהרגיל לעונה') : t('פחות ירוק מהרגיל לעונה');
      box.innerHTML = `<div class="rs-title">${t('תצלום מתאריך')} ${api.fmtDate(scene.date)}</div>
        <div class="rs-mini"><span>${t('NDVI ממוצע בפארק')} <b dir="ltr">${current.toFixed(2)}</b></span>${typical == null ? '' : `<span>${t('רגיל לעונה')} <b dir="ltr">${typical.toFixed(2)}</b></span><span><b>${verdict}</b></span>`}</div>
        ${found.length ? '' : `<div class="acct-msg">${t('לא נמצאו כתמים חריגים בולטים.')}</div>`}
        ${found.map((f, n) => `<button type="button" class="rs-finding" data-n="${n}"><i style="background:${f.color}"></i><span><b>${t(f.title)}</b><small>${f.place ? `${t('ליד')} ${f.place} · ` : ''}${fmtD(f.dunam)} ${t('דונם')}</small><small>${t(f.text)}</small></span></button>`).join('')}
        ${found.length ? `<button type="button" class="acct-more" data-layer>${t('הפקת שכבה וקטורית')}</button><div class="acct-msg">${t('לחיצה על ממצא מציגה אותו במפה. אלה סימנים לבדיקה, לא קביעה: מאמתים בשטח או בתצלום אוויר.')}</div>` : ''}`;
      box.querySelectorAll('[data-n]').forEach((el) => el.addEventListener('click', () => {
        const f = found[+el.dataset.n];
        box.querySelectorAll('[data-n]').forEach((x) => x.classList.toggle('is-on', x === el));
        api.outline(f.rings, f.color);
        map.fitBounds(f.bounds, { padding: { left: 440, right: 140, top: 80, bottom: 80 }, maxZoom: 16.5, duration: 700 });
      }));
      box.querySelector('[data-layer]')?.addEventListener('click', () => {
        const names = [...new Map(found.map((f) => [f.title, f.color]))];
        const feats = found.map((f) => ({ type: 'Feature', properties: { 'סוג': t(f.title), 'שטח (דונם)': +f.dunam.toFixed(1), 'מקום': f.place || '', 'תאריך': scene.date }, geometry: { type: 'Polygon', coordinates: f.rings } }));
        addVector(`${t('ממצאי סריקה')} · ${scene.date}`, feats, names);
      });
    } catch (err) { console.warn(err); say(t('לא ניתן לטעון את התצלום. בדקו את החיבור ונסו שוב.')); } finally { b.disabled = false; }
  });

  // --- לשונית עזרה -----------------------------------------------------------------------------
  const HELP = [
    ['מאיפה הנתונים', ['לווייני Sentinel-2 של תוכנית Copernicus (סוכנות החלל האירופית): כיום בעיקר Sentinel-2B ו-Sentinel-2C.', 'מצלמה רב-ערוצית עם 13 ערוצים, ברזולוציה של 10 עד 60 מטר. מעל אותו מקום עוברים בערך כל 5 ימים.', 'התצלומים אחרי תיקון אטמוספרי (רמה L2A), מהמאגר הציבורי Earth Search של AWS. גבהים: מודל גבהים פתוח (Terrain Tiles).']],
    ['איך משתמשים', ['תצוגה: בוחרים מדד ותאריך, ולוחצים "השוואה" כדי לראות הפרש.', 'איפה לנתח: כל הפארק, שטח, קו או נקודה ששרטטתם, או ישות משכבה קיימת בלחיצה עליה במפה.', 'שינויים: בוחרים שני תאריכים ושיטה, ומקבלים שטחים לפי דרגות.', 'סיווג: הופך את התצלום לקבוצות. מכל תוצאה אפשר להפיק שכבה וקטורית או להוריד GeoJSON.', 'תובנות: סריקה של הפארק שמצביעה על מקומות שכדאי לבדוק.']],
    ['המדדים בקצרה', ['NDVI, EVI, SAVI: כמות הצמחייה הירוקה.', 'NDMI: מים בעלווה. NDWI: מים פתוחים.', 'NBR: שריפות. NDBI, BSI: בינוי וקרקע חשופה.']],
    ['מה חשוב לזכור', ['פיקסל הוא 10 על 10 מטר (בחלק מהערוצים 20). עצם קטן מזה לא נראה בנפרד.', 'עננים וצללים מסוננים אוטומטית, אבל לא בצורה מושלמת. בדקו את אחוז העננות.', 'משווים אותה עונה: הפרש בין אביב לקיץ הוא ברובו טבעי.']],
  ];
  panes.help.innerHTML = `${HELP.map(([title, items], n) => `<details class="an-d"${n < 2 ? ' open' : ''}><summary>${t(title)}</summary><ul class="rs-help">${items.map((x) => `<li>${t(x)}</li>`).join('')}</ul></details>`).join('')}`;

  return { syncMethod, stop: () => { job++; } };
}
