// כלים לשטח: (1) מצב שטח – המיקום שלי, מה קרוב אליי, הקלטת מסלול ושמירת האזור לשימוש בקליטה חלשה.
// (2) דיווח מהשטח – סוג, תיאור, תמונה ומיקום. נשמר במכשיר, ניתן לייצוא ולשיתוף, ונשלח לשכבת דיווחים אם הוגדרה.
import { toGrid } from './geo-grid.js';
import { getSession } from './auth.js';
import { t, lang } from './i18n.js';
import { around } from './around.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (v, d = 0) => v.toLocaleString(lang === 'en' ? 'en-US' : 'he-IL', { maximumFractionDigits: d });
const meters = (a, b) => Math.hypot((a[0] - b[0]) * 93800, (a[1] - b[1]) * 110940);
const AREA = [34.920, 32.520, 34.972, 32.578]; // האזור שנשמר לשימוש ללא קליטה
const TYPES = ['מפגע בטיחותי', 'שביל או שילוט פגום', 'תצפית בבעל חיים', 'תצפית בצמח', 'שריפה או עשן', 'פסולת', 'אחר'];
const NEAR = /חירום|דיווח|מתקנים|עמודי סימון|שירותים|חניון|תצפית|נקודות/;

function download(name, type, text) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
// --- אחסון דיווחים במכשיר --------------------------------------------------------------------
const store = (mode, run) => new Promise((ok, fail) => {
  const open = indexedDB.open('rh-reports', 1);
  open.onupgradeneeded = () => open.result.createObjectStore('reports', { keyPath: 'id' });
  open.onerror = () => fail(open.error);
  open.onsuccess = () => {
    const tx = open.result.transaction('reports', mode), req = run(tx.objectStore('reports'));
    tx.oncomplete = () => { open.result.close(); ok(req?.result); };
    tx.onerror = () => fail(tx.error);
  };
});
// הקטנת תמונה לפני שמירה
async function shrink(file) {
  const img = await createImageBitmap(file), k = Math.min(1, 1600 / Math.max(img.width, img.height));
  const c = document.createElement('canvas'); c.width = img.width * k; c.height = img.height * k;
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.82));
}

export function initField(ctx, site) {
  const { map } = ctx;
  const area = document.querySelector('.map-area'), menu = document.querySelector('#tools-menu');
  menu.insertAdjacentHTML('beforeend', '<button data-fd="field">מצב שטח</button><button data-fd="report">דיווח מהשטח</button>');
  const panel = document.createElement('div'); panel.className = 'acct-panel tools-panel an-panel'; panel.hidden = true; area.appendChild(panel);
  const q = (s) => panel.querySelector(s);
  let watch = null, me = null, meMarker = null, follow = true, track = null, lock = null, nearLayers = null, pick = false, at = null, atMarker = null;

  const say = (s, sel = '[data-msg]') => { const m = q(sel); if (m) m.textContent = s; };
  function shell(title, html) {
    menu.hidden = true;
    document.querySelector('.tools-panel:not([hidden]) .tbl-x')?.click();
    panel.innerHTML = `<div class="acct-head"><b>${title}</b><button type="button" class="tbl-x" aria-label="סגירה">×</button></div>${html}`;
    panel.hidden = false;
    q('.tbl-x').addEventListener('click', () => { panel.hidden = true; pick = false; window.__drawing = false; atMarker?.remove(); atMarker = null; if (!track) stopGps(); });
  }

  // --- מיקום ----------------------------------------------------------------------------------
  function startGps(onFix) {
    if (!navigator.geolocation) return say(t('אין במכשיר שירותי מיקום.'));
    if (watch != null) navigator.geolocation.clearWatch(watch);
    watch = navigator.geolocation.watchPosition((p) => {
      me = { at: [p.coords.longitude, p.coords.latitude], acc: p.coords.accuracy, alt: p.coords.altitude, time: p.timestamp };
      if (!meMarker) { const el = document.createElement('div'); el.className = 'fd-me'; meMarker = new maplibregl.Marker({ element: el }).setLngLat(me.at).addTo(map); }
      else meMarker.setLngLat(me.at);
      onFix?.();
    }, (e) => say(t(e.code === 1 ? 'לא ניתנה הרשאה למיקום.' : 'לא ניתן לקבוע מיקום כרגע.')), { enableHighAccuracy: true, maximumAge: 2000 });
  }
  function stopGps() { if (watch != null) navigator.geolocation.clearWatch(watch); watch = null; meMarker?.remove(); meMarker = null; lock?.release(); lock = null; }
  map.on('dragstart', () => { follow = false; });

  function paintTrack() {
    const data = { type: 'FeatureCollection', features: track?.points.length > 1 ? [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: track.points.map((p) => p.at) } }] : [] };
    if (!map.getSource('fd-track')) {
      map.addSource('fd-track', { type: 'geojson', data });
      map.addLayer({ id: 'fd-track-l', type: 'line', source: 'fd-track', layout: { 'line-cap': 'round' }, paint: { 'line-color': '#1c7ed6', 'line-width': 4 } });
      ctx.restack?.();
    } else map.getSource('fd-track').setData(data);
  }
  async function loadNear() {
    if (nearLayers) return;
    nearLayers = [];
    for (const cfg of ctx.allLayers.filter((l) => ['visit', 'emergency'].includes(l.category.id) && NEAR.test(l.title))) {
      try { const L = await ctx.load(cfg); if (L.kind === 'feature' && L.meta.geometryType === 'esriGeometryPoint') nearLayers.push({ cfg, L }); } catch { /* ממשיכים */ }
    }
  }
  function onFix() {
    if (follow) map.easeTo({ center: me.at, zoom: Math.max(map.getZoom(), 16) });
    if (track && me.acc < 40) {
      const last = track.points.at(-1);
      if (!last || meters(last.at, me.at) > 4) { if (last) track.length += meters(last.at, me.at); track.points.push(me); paintTrack(); }
    }
    const info = q('[data-pos]'); if (!info) return;
    const [x, y] = toGrid('itm', ...me.at);
    info.innerHTML = `<div class="trip-facts"><div><b>${num(me.acc)}</b><small>דיוק (מ׳)</small></div><div><b>${track ? num(track.length / 1000, 2) : '–'}</b><small>מסלול מוקלט (ק"מ)</small></div></div>
      <div class="acct-msg" data-i18n-skip>ITM ${Math.round(x)} / ${Math.round(y)} · WGS84 ${me.at[1].toFixed(5)}, ${me.at[0].toFixed(5)}</div>`;
    if (!nearLayers) return;
    const near = nearLayers.flatMap(({ cfg, L }) => L.geojson.features.filter((f) => f.geometry?.type === 'Point').map((f) => ({ cfg, f, d: meters(f.geometry.coordinates, me.at) })))
      .sort((a, b) => a.d - b.d).slice(0, 5);
    const name = (n) => { const field = ctx.nameField(n.L?.meta || nearLayers.find((x) => x.cfg === n.cfg).L.meta)?.name; return (field && n.f.properties?.[field]) || ''; };
    q('[data-near]').innerHTML = near.map((n, i) => `<button type="button" class="fd-near" data-i="${i}"><span><b>${esc(n.cfg.title)}</b> <small data-i18n-skip>${esc(name(n))}</small></span><em>${num(n.d)} <span>מ׳</span></em></button>`).join('');
    q('[data-near]').querySelectorAll('[data-i]').forEach((b) => b.addEventListener('click', () => { follow = false; map.easeTo({ center: near[+b.dataset.i].f.geometry.coordinates, zoom: 17 }); }));
  }

  // --- שמירה לשימוש ללא קליטה ------------------------------------------------------------------
  async function saveOffline(button) {
    if (!('serviceWorker' in navigator) || !window.caches) return say(t('הדפדפן אינו תומך בשמירה ללא קליטה.'), '[data-off]');
    button.disabled = true;
    try {
      await navigator.serviceWorker.register('sw.js');
      await navigator.serviceWorker.ready;
      const cache = await caches.open('rh-offline-v1');
      // קבצי האתר שנטענו בדף הזה
      const own = new Set([location.pathname, 'map.html', 'config/layers.json', 'config/site.json', 'config/fields.json',
        // קובצי הניטור, כדי ש"מה נסקר סביבי" יעבוד גם ללא קליטה
        ...['birds', 'bees', 'phenology', 'herb', 'gazelles', 'roadkill', 'oaks', 'olives', 'weather'].map((n) => `data/${n}.json`), ...performance.getEntriesByType('resource').map((r) => r.name)]);
      // אריחי הרקע והגבהים של האזור
      const style = map.getStyle();
      const templates = [];
      for (const s of Object.values(style.sources)) {
        if (!['vector', 'raster', 'raster-dem'].includes(s.type)) continue;
        let tiles = s.tiles, max = s.maxzoom;
        if (!tiles && s.url?.startsWith('http')) { const j = await (await fetch(s.url)).json(); tiles = j.tiles; max = j.maxzoom; own.add(s.url); }
        if (tiles?.[0]?.startsWith('http') && !tiles[0].includes('{bbox')) templates.push({ url: tiles[0], max: max || 14 });
      }
      for (const { url, max } of templates) {
        for (let z = 12; z <= Math.min(16, max); z++) {
          const x = (lon) => Math.floor(((lon + 180) / 360) * 2 ** z), y = (lat) => Math.floor(((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * 2 ** z);
          for (let i = x(AREA[0]); i <= x(AREA[2]); i++) for (let j = y(AREA[3]); j <= y(AREA[1]); j++) own.add(url.replace('{z}', z).replace('{x}', i).replace('{y}', j));
        }
      }
      // נתוני השכבות הדולקות ושל "קרוב אליי"
      await loadNear();
      for (const r of performance.getEntriesByType('resource')) own.add(r.name);
      const list = [...own].filter((u) => /^(https?:|[^:]+$)/.test(u));
      let done = 0, failed = 0;
      const queue = [...list];
      await Promise.all(Array.from({ length: 6 }, async () => {
        for (let u = queue.pop(); u; u = queue.pop()) {
          try { if (!(await cache.match(u))) { const r = await fetch(u); if (r.ok) await cache.put(u, r); else failed++; } } catch { failed++; }
          if (++done % 10 === 0) say(`${t('שומר…')} ${Math.round((done / list.length) * 100)}%`, '[data-off]');
        }
      }));
      say(`${t('האזור נשמר במכשיר.')} ${done - failed} ${t('קבצים')}`, '[data-off]');
    } catch (e) { console.warn(e); say(t('השמירה נכשלה.'), '[data-off]'); }
    button.disabled = false;
  }
  async function dropOffline() {
    await caches.delete('rh-offline-v1');
    for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister();
    say(t('השמירה נמחקה.'), '[data-off]');
  }

  function openField() {
    shell('מצב שטח', `<div class="acct-msg" data-msg>מאתר את המיקום…</div><div data-pos></div>
      <div class="cad-tools"><button type="button" data-follow>מרכוז עליי</button><button type="button" data-rec>${track ? 'עצירת ההקלטה' : 'הקלטת מסלול'}</button><button type="button" data-gpx>הורדת GPX</button><button type="button" data-rep>דיווח כאן</button></div>
      <div class="rs-title">קרוב אליי</div><div data-near></div>
      <div class="cad-tools"><button type="button" data-around>מה נסקר סביבי?</button><button type="button" data-nature>מה פורח עכשיו?</button></div><div data-surveys></div>
      <div class="rs-title">קליטה חלשה</div>
      <div class="acct-msg">שומר במכשיר את המפה והשכבות הדולקות של אזור רמת הנדיב. כדאי לעשות זאת לפני היציאה לשטח.</div>
      <div class="cad-tools"><button type="button" data-save>שמירת האזור</button><button type="button" data-drop>מחיקה</button></div><div class="acct-msg" data-off></div>`);
    follow = true;
    startGps(() => { say(''); onFix(); });
    loadNear().then(() => me && onFix());
    navigator.wakeLock?.request('screen').then((l) => { lock = l; }).catch(() => {});
    q('[data-around]').addEventListener('click', () => {
      if (!me) return say(t('מאתר את המיקום…'));
      const box = q('[data-surveys]');
      around(me.at, 250, (html) => { box.innerHTML = html; });
    });
    q('[data-nature]').addEventListener('click', () => ctx.openNature?.());
    q('[data-follow]').addEventListener('click', () => { follow = true; if (me) onFix(); });
    q('[data-rec]').addEventListener('click', (e) => {
      if (track) { e.target.textContent = t('הקלטת מסלול'); say(t('ההקלטה נעצרה. אפשר להוריד את המסלול.')); track.done = true; lastTrack = track; track = null; }
      else { track = { points: me ? [me] : [], length: 0 }; lastTrack = track; e.target.textContent = t('עצירת ההקלטה'); say(t('מקליט. השאירו את הדף פתוח והמסך דולק.')); paintTrack(); }
    });
    q('[data-gpx]').addEventListener('click', () => {
      const tr = track || lastTrack;
      if (!tr || tr.points.length < 2) return say(t('עדיין אין מסלול מוקלט.'));
      download('ramat-hanadiv-track.gpx', 'application/gpx+xml', `<?xml version="1.0" encoding="UTF-8"?><gpx version="1.1" creator="Ramat Hanadiv Atlas" xmlns="http://www.topografix.com/GPX/1/1"><trk><trkseg>${tr.points.map((p) => `<trkpt lat="${p.at[1].toFixed(6)}" lon="${p.at[0].toFixed(6)}">${p.alt != null ? `<ele>${p.alt.toFixed(1)}</ele>` : ''}<time>${new Date(p.time).toISOString()}</time></trkpt>`).join('')}</trkseg></trk></gpx>`);
    });
    q('[data-rep]').addEventListener('click', () => { if (me) setPoint(me.at); openReport(); });
    q('[data-save]').addEventListener('click', (e) => saveOffline(e.target));
    q('[data-drop]').addEventListener('click', () => dropOffline().catch((e) => console.warn(e)));
  }
  let lastTrack = null;

  // --- דיווח מהשטח -----------------------------------------------------------------------------
  function setPoint(p) {
    at = p;
    atMarker?.remove();
    atMarker = new maplibregl.Marker({ color: '#e8590c', draggable: true }).setLngLat(p).addTo(map);
    atMarker.on('dragend', () => { const l = atMarker.getLngLat(); at = [l.lng, l.lat]; showPoint(); });
    showPoint();
  }
  const showPoint = () => { if (at) { const [x, y] = toGrid('itm', ...at); say(`ITM ${Math.round(x)} / ${Math.round(y)}`, '[data-where]'); } };
  map.on('click', (e) => { if (!pick) return; pick = false; window.__drawing = false; map.getCanvas().style.cursor = ''; setPoint([e.lngLat.lng, e.lngLat.lat]); });

  // שליחה לשכבת הדיווחים (config/site.json ‏reports.url – כתובת שכבת נקודות שניתן להוסיף אליה)
  async function send(r) {
    const url = site.reports?.url;
    if (!url) return false;
    const token = getSession()?.token;
    const f = { geometry: { x: r.lon, y: r.lat, spatialReference: { wkid: 4326 } }, attributes: { report_type: r.type, description: r.text, reporter: r.name, report_date: r.time } };
    const body = new URLSearchParams({ f: 'json', features: JSON.stringify([f]), ...(token ? { token } : {}) });
    const res = await (await fetch(`${url}/addFeatures`, { method: 'POST', body })).json();
    const added = res.addResults?.[0];
    if (!added?.success) throw new Error(res.error?.message || added?.error?.description || 'add');
    if (r.photo) {
      const fd = new FormData(); fd.set('f', 'json'); if (token) fd.set('token', token); fd.set('attachment', r.photo, 'photo.jpg');
      await fetch(`${url}/${added.objectId}/addAttachment`, { method: 'POST', body: fd }).catch(() => {});
    }
    return true;
  }
  const asGeoJson = (list) => JSON.stringify({ type: 'FeatureCollection', features: list.map((r) => ({ type: 'Feature', properties: { type: r.type, description: r.text, reporter: r.name, time: new Date(r.time).toISOString(), sent: r.sent }, geometry: { type: 'Point', coordinates: [r.lon, r.lat] } })) });

  async function listReports() {
    const box = q('[data-reports]'); if (!box) return;
    const list = (await store('readonly', (s) => s.getAll())).sort((a, b) => b.time - a.time);
    q('[data-bar]').hidden = !list.length;
    box.replaceChildren(...list.map((r) => {
      const el = document.createElement('div'); el.className = 'fd-report';
      el.innerHTML = `<div><b>${t(r.type)}</b> <small data-i18n-skip>${new Date(r.time).toLocaleString('he-IL')}</small><div data-i18n-skip>${esc(r.text)}</div><small>${r.sent ? 'נשלח' : 'שמור במכשיר'}</small></div><span></span>`;
      if (r.photo) { const img = document.createElement('img'); img.src = URL.createObjectURL(r.photo); img.alt = ''; el.querySelector('span').append(img); }
      const button = (label, fn) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.addEventListener('click', fn); el.querySelector('span').append(b); };
      button('⌖', () => map.easeTo({ center: [r.lon, r.lat], zoom: 17 }));
      if (navigator.share) button('שיתוף', () => {
        const text = `${t(r.type)}\n${r.text}\nhttps://www.google.com/maps?q=${r.lat.toFixed(6)},${r.lon.toFixed(6)}`;
        const files = r.photo ? [new File([r.photo], 'photo.jpg', { type: 'image/jpeg' })] : [];
        navigator.share(files.length && navigator.canShare?.({ files }) ? { text, files } : { text }).catch(() => {});
      });
      if (!r.sent && site.reports?.url) button('שליחה', async () => { try { await send(r); r.sent = true; await store('readwrite', (s) => s.put(r)); listReports(); } catch (e) { console.warn(e); say(t('השליחה נכשלה. הדיווח שמור במכשיר.')); } });
      button('×', async () => { if (confirm(t('למחוק את הדיווח?'))) { await store('readwrite', (s) => s.delete(r.id)); listReports(); } });
      return el;
    }));
  }
  function openReport() {
    const keepAt = at;
    shell('דיווח מהשטח', `<label class="an-l">סוג הדיווח<select data-type>${TYPES.map((x) => `<option value="${x}">${x}</option>`).join('')}</select></label>
      <label class="an-l">תיאור<textarea data-text rows="3"></textarea></label>
      <label class="an-l">שם המדווח (לא חובה)<input data-name value="${esc((() => { try { return localStorage.getItem('rh.reporter') || ''; } catch { return ''; } })())}"></label>
      <label class="an-l">תמונה (לא חובה)<input type="file" accept="image/*" capture="environment" data-photo></label>
      <div class="cad-tools"><button type="button" data-gps>המיקום שלי</button><button type="button" data-pick>בחירה במפה</button><span data-where>לא נבחר מיקום</span></div>
      <button type="button" class="acct-more an-run" data-save>שמירת הדיווח</button>
      <div class="acct-msg" data-msg>${site.reports?.url ? '' : 'הדיווחים נשמרים במכשיר הזה בלבד. אפשר לשתף או לייצא אותם.'}</div>
      <div class="rs-title">הדיווחים שלי</div><div data-reports></div>
      <div class="cad-tools" data-bar hidden><button type="button" data-geo>ייצוא GeoJSON</button><button type="button" data-csv>ייצוא CSV</button></div>`);
    if (keepAt) setPoint(keepAt);
    q('[data-gps]').addEventListener('click', () => { say(t('מאתר את המיקום…')); startGps(() => { setPoint(me.at); map.easeTo({ center: me.at, zoom: 17 }); say(''); navigator.geolocation.clearWatch(watch); watch = null; }); });
    q('[data-pick]').addEventListener('click', () => { pick = true; window.__drawing = true; map.getCanvas().style.cursor = 'crosshair'; say(t('לחצו על המקום במפה.')); });
    q('[data-save]').addEventListener('click', async () => {
      if (!at) return say(t('בחרו מיקום לדיווח.'));
      const file = q('[data-photo]').files[0];
      const r = { id: Date.now(), time: Date.now(), type: q('[data-type]').value, text: q('[data-text]').value.trim(), name: q('[data-name]').value.trim(), lon: at[0], lat: at[1], sent: false, photo: file ? await shrink(file).catch(() => null) : null };
      try { localStorage.setItem('rh.reporter', r.name); } catch { /* מצב פרטי */ }
      let message = t('הדיווח נשמר במכשיר.');
      try { if (await send(r)) { r.sent = true; message = t('הדיווח נשלח.'); } } catch (e) { console.warn(e); message = t('השליחה נכשלה. הדיווח שמור במכשיר.'); }
      await store('readwrite', (s) => s.put(r));
      at = null; atMarker?.remove(); atMarker = null; q('[data-text]').value = ''; q('[data-photo]').value = ''; say(t('לא נבחר מיקום'), '[data-where]'); say(message); listReports();
    });
    q('[data-geo]').addEventListener('click', async () => download('reports.geojson', 'application/geo+json', asGeoJson(await store('readonly', (s) => s.getAll()))));
    q('[data-csv]').addEventListener('click', async () => {
      const cell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
      const list = await store('readonly', (s) => s.getAll());
      download('reports.csv', 'text/csv', `﻿${[['time', 'type', 'description', 'reporter', 'lat', 'lon', 'itm_x', 'itm_y'], ...list.map((r) => [new Date(r.time).toISOString(), r.type, r.text, r.name, r.lat, r.lon, ...toGrid('itm', r.lon, r.lat).map(Math.round)])].map((row) => row.map(cell).join(',')).join('\n')}`);
    });
    listReports().catch((e) => console.warn(e));
  }

  ctx.openField = openField; // קישור מדף הבית: map.html#tool=field
  menu.querySelector('[data-fd="field"]').addEventListener('click', openField);
  menu.querySelector('[data-fd="report"]').addEventListener('click', openReport);
}
