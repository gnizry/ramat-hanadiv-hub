// פעילויות להדרכה (activities.html): מסלולי משימות (נגינה בשטח ובנייה), ודפי חקר על ניתוחי הנתונים.
// בלי שרת ובלי רישום: מסלול שהמדריכה בונה נשמר בתוך הקישור עצמו, וההתקדמות נשמרת רק בטלפון.
import qrcode from '../vendor/qrcode.mjs';
import { loadConfig } from './config.js';
import { renderLayout, setCrumb } from './layout.js';
import { lang, t } from './i18n.js';
import { esc, getJSON, miniMap, backLink } from './own-common.js';
import { isRH } from './auth.js';

const { site } = await loadConfig();
renderLayout('apps', site);
const root = document.getElementById('activities');
const data = await getJSON('config/activities.json');
const pick = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v[lang] || v.he : v) || '';
const store = {
  get: (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* מצב פרטי */ } },
};
const NEAR = 30; // מטרים: קרוב מספיק כדי לפתוח את התחנה

// --- קידוד מסלול לתוך קישור (דחוס) ---
const b64 = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const pipe = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
const pack = async (r) => b64(await pipe(new TextEncoder().encode(JSON.stringify(r)), new CompressionStream('deflate-raw')));
const unpack = async (s) => JSON.parse(new TextDecoder().decode(await pipe(unb64(s), new DecompressionStream('deflate-raw'))));
// מסלול שהגיע מקישור הוא קלט זר: שומרים רק את השדות המוכרים
const safe = (r) => ({ n: String(r?.n || '').slice(0, 80), s: (Array.isArray(r?.s) ? r.s : []).slice(0, 20).filter((x) => Array.isArray(x.p) && x.p.every(Number.isFinite)).map((x) => ({
  p: x.p.slice(0, 2), t: String(x.t || '').slice(0, 80), x: String(x.x || '').slice(0, 400), ...(x.q && Array.isArray(x.c) && { q: String(x.q).slice(0, 200), c: x.c.slice(0, 4).map((c) => String(c).slice(0, 80)), a: Number(x.a) || 0 }) })) });
// מסלול לדוגמה, בשפה הנוכחית
const sample = (id) => { const r = data.routes.find((x) => x.id === id); return r && { id, n: pick(r.n), s: r.s.map((s) => ({ p: s.p, t: pick(s.t), x: pick(s.x), ...(s.q && { q: pick(s.q), c: s.c.map(pick), a: s.a }) })) }; };

const meters = (a, b) => { const R = 6371000, d = Math.PI / 180, x = (b[0] - a[0]) * d * Math.cos(((a[1] + b[1]) / 2) * d), y = (b[1] - a[1]) * d; return Math.hypot(x, y) * R; };
const WIND = ['צפון', 'צפון־מזרח', 'מזרח', 'דרום־מזרח', 'דרום', 'דרום־מערב', 'מערב', 'צפון־מערב'];
const direction = (a, b) => { const d = Math.PI / 180, ang = Math.atan2((b[0] - a[0]) * Math.cos(a[1] * d), b[1] - a[1]) / d; return t(WIND[Math.round(((ang + 360) % 360) / 45) % 8]); };

let map = null, markers = [], watch = null;
function makeMap(el) {
  map = miniMap(el, { center: [34.9455, 32.5525], zoom: 15, maxZoom: 20 });
  map.once('style.load', () => {
    map.addSource('ortho', { type: 'raster', tiles: ['https://tiles.arcgis.com/tiles/8lB32dT1LAPsoSlg/arcgis/rest/services/RHOrtho2025/MapServer/tile/{z}/{y}/{x}'], tileSize: 256, minzoom: 12, maxzoom: 20 });
    const label = map.getStyle().layers.find((l) => l.type === 'symbol')?.id;
    map.addLayer({ id: 'ortho', type: 'raster', source: 'ortho' }, label);
  });
  return map;
}
function pins(stations, current = -1, onDrag) {
  markers.forEach((m) => m.remove());
  markers = stations.map((s, i) => {
    const el = document.createElement('div');
    el.className = `ac-pin${i === current ? ' is-now' : ''}`; el.textContent = i + 1;
    el.setAttribute('role', 'img'); el.setAttribute('aria-label', `${t('תחנה')} ${i + 1}: ${s.t}`);
    const m = new maplibregl.Marker({ element: el, draggable: !!onDrag }).setLngLat(s.p).addTo(map);
    if (onDrag) m.on('dragend', () => onDrag(i, m.getLngLat().toArray()));
    return m;
  });
}
const fit = (stations) => { if (!stations.length) return; const b = stations.reduce((x, s) => x.extend(s.p), new maplibregl.LngLatBounds(stations[0].p, stations[0].p)); map.fitBounds(b, { padding: 60, maxZoom: 18, duration: 0 }); };
const leave = () => { if (watch !== null) navigator.geolocation.clearWatch(watch); watch = null; map?.remove(); map = null; markers = []; window.speechSynthesis?.cancel(); };
const head = (title, text) => `<section class="page-head ac-head">${backLink()}<h1>${title}</h1>${text ? `<p>${text}</p>` : ''}</section>`;
const link = (hash) => `${location.origin}${location.pathname}#${hash}`;
function qr(url) {
  try { const q = qrcode(0, 'L'); q.addData(url); q.make(); return `<div class="ac-qr" role="img" aria-label="${t('קוד QR לקישור')}">${q.createSvgTag({ cellSize: 4, margin: 2, scalable: true })}</div>`; }
  catch { return `<p class="db-note">${t('המסלול ארוך מדי לקוד QR. קצרו טקסטים או שלחו את הקישור.')}</p>`; }
}

// --- דף הבית של הפעילויות ---
function hub() {
  setCrumb();
  const mine = safe(store.get('rh.route.draft'));
  root.innerHTML = `${head(t('פעילויות להדרכה'), t('מסלולי משימות בשטח ודפי חקר על הנתונים, מבתי ספר ועד מבוגרים. אפשר להשתמש במוכנים או לבנות מסלול משלכם.'))}
    <div class="ac-wrap">
      <h2>${t('מסלולי משימות לדוגמה')}</h2>
      <ul class="ac-cards">${data.routes.map((r) => `<li><i aria-hidden="true">${r.icon}</i><h3 data-i18n-skip>${esc(pick(r.n))}</h3><p data-i18n-skip>${esc(pick(r.d))}</p><p class="ac-meta" data-i18n-skip>${esc(pick(r.age))} · ${esc(pick(r.time))} · ${r.s.length} ${esc(t('תחנות'))}</p>
        <div><a class="ac-btn is-main" href="#play=${r.id}">${t('התחלה')}</a><a class="ac-btn" href="#share=${r.id}">${t('קוד QR והדפסה')}</a><a class="ac-btn" href="#build=${r.id}">${t('התאמה ועריכה')}</a></div></li>`).join('')}
        <li class="ac-new"><i aria-hidden="true">＋</i><h3>${t('מסלול משלכם')}</h3><p>${t('מסמנים תחנות על המפה, כותבים משימות ושאלות ומשתפים בקוד QR.')}</p><div><a class="ac-btn is-main" href="#build">${mine.s.length ? t('המשך בניית המסלול') : t('בניית מסלול')}</a></div></li></ul>
      <h2>${t('דפי חקר על נתונים אמיתיים')}</h2>
      <ul class="ac-cards">${data.sheets.map((s) => `<li><h3 data-i18n-skip>${esc(pick(s.n))}</h3><p class="ac-meta" data-i18n-skip>${esc(pick(s.age))}</p><ol data-i18n-skip>${s.q.map((q) => `<li>${esc(pick(q))}</li>`).join('')}</ol>
        <div><a class="ac-btn is-main" href="${s.url}">${t('לניתוח הנתונים')}</a><button type="button" class="ac-btn" data-print="${s.id}">${t('הדפסת הדף')}</button></div></li>`).join('')}</ul>
    </div>`;
  root.querySelectorAll('[data-print]').forEach((b) => b.addEventListener('click', () => {
    const li = b.closest('li');
    li.classList.add('is-print'); document.body.classList.add('ac-printing-one');
    print();
    li.classList.remove('is-print'); document.body.classList.remove('ac-printing-one');
  }));
}

// --- שיתוף והדפסה ---
async function share(route) {
  setCrumb(route.n || t('מסלול משלכם'));
  const url = route.id ? link(`play=${route.id}`) : link(`r=${await pack(route)}`);
  root.innerHTML = `${head(esc(route.n || t('מסלול משלכם')), t('הקבוצה סורקת את הקוד ומתחילה. אפשר גם להדפיס דף משימות.'))}
    <div class="ac-wrap ac-sheet">
      <div class="ac-share">${qr(url)}<div><label>${t('קישור למסלול')}<input type="text" readonly value="${esc(url)}" dir="ltr"></label>
        <div class="ac-row"><button type="button" class="ac-btn is-main" data-copy>${t('העתקת הקישור')}</button><button type="button" class="ac-btn" data-print-all>${t('הדפסה')}</button><a class="ac-btn" href="#">${t('חזרה לפעילויות')}</a></div><p role="status" data-status></p></div></div>
      <ol class="ac-list" data-i18n-skip>${route.s.map((s) => `<li><h2>${esc(s.t)}</h2><p>${esc(s.x)}</p>${s.q ? `<p><b>${esc(s.q)}</b></p><ul>${s.c.map((c) => `<li>☐ ${esc(c)}</li>`).join('')}</ul>` : '<p class="ac-lines"></p>'}</li>`).join('')}</ol>
    </div>`;
  root.querySelector('[data-copy]').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(url); } catch { root.querySelector('input').select(); document.execCommand('copy'); }
    root.querySelector('[data-status]').textContent = t('הקישור הועתק');
  });
  root.querySelector('[data-print-all]').addEventListener('click', () => print());
}

// --- בניית מסלול ---
function build(start) {
  const route = start || safe(store.get('rh.route.draft'));
  delete route.id;
  setCrumb(t('בניית מסלול'));
  root.innerHTML = `${head(t('בניית מסלול'), t('לחיצה על המפה מוסיפה תחנה. אפשר לגרור תחנה למקום אחר. הטיוטה נשמרת במכשיר הזה.'))}
    <div class="ac-wrap ac-build"><div class="ac-mapbox"><div class="ac-map"></div><button type="button" class="ac-btn" data-add>${t('הוספת תחנה במרכז המפה')}</button></div>
      <div><label class="ac-field">${t('שם המסלול')}<input type="text" data-name maxlength="80" value="${esc(route.n)}"></label><ol class="ac-edit" data-list></ol>
      <div class="ac-row"><button type="button" class="ac-btn is-main" data-share>${t('שיתוף וקוד QR')}</button><button type="button" class="ac-btn" data-try>${t('ניסיון המסלול')}</button><button type="button" class="ac-btn" data-clear>${t('מסלול חדש')}</button></div><p role="status" data-status></p></div></div>`;
  const list = root.querySelector('[data-list]'), status = root.querySelector('[data-status]');
  const save = () => store.set('rh.route.draft', route);
  const drawPins = () => pins(route.s, -1, (i, p) => { route.s[i].p = p; save(); });
  const field = (i, key, label, value, long) => `<label class="ac-field">${label}${long ? `<textarea rows="2" data-i="${i}" data-k="${key}" maxlength="400">${esc(value)}</textarea>` : `<input type="text" data-i="${i}" data-k="${key}" maxlength="200" value="${esc(value)}">`}</label>`;
  const draw = () => {
    list.innerHTML = route.s.map((s, i) => `<li><details class="acc"${i === route.s.length - 1 ? ' open' : ''}><summary><span><b>${i + 1}.</b> <span data-title data-i18n-skip>${esc(s.t)}</span></span></summary><div class="acc-body">
      ${field(i, 't', t('שם התחנה'), s.t)}${field(i, 'x', t('משימה'), s.x, true)}${field(i, 'q', t('שאלה (לא חובה)'), s.q || '')}
      ${[0, 1, 2].map((k) => `<div class="ac-choice"><input type="radio" name="a${i}" data-i="${i}" data-right="${k}"${(s.a || 0) === k ? ' checked' : ''} aria-label="${t('זו התשובה הנכונה')} ${k + 1}">${field(i, `c${k}`, `${t('תשובה')} ${k + 1}`, s.c?.[k] || '')}</div>`).join('')}
      <div class="ac-row"><button type="button" class="ac-btn" data-up="${i}"${i ? '' : ' disabled'}>${t('הזזה למעלה')}</button><button type="button" class="ac-btn" data-del="${i}">${t('מחיקת התחנה')}</button></div></div></details></li>`).join('');
    drawPins();
  };
  const add = (p) => {
    if (route.s.length >= 20) { status.textContent = t('אפשר עד 20 תחנות'); return; }
    route.s.push({ p: p.map((v) => +v.toFixed(5)), t: `${t('תחנה')} ${route.s.length + 1}`, x: '' });
    save(); draw();
  };
  makeMap(root.querySelector('.ac-map'));
  map.on('click', (e) => add(e.lngLat.toArray()));
  draw(); fit(route.s);
  // לפני שיתוף: שאלה נשמרת רק אם יש לה לפחות שתי תשובות
  const clean = () => safe({ n: route.n, s: route.s.map((s) => { const c = (s.c || []).map((x, k) => [x, k]).filter(([x]) => x?.trim()); return { p: s.p, t: s.t, x: s.x, ...(s.q?.trim() && c.length > 1 && { q: s.q, c: c.map(([x]) => x), a: Math.max(0, c.findIndex(([, k]) => k === (s.a || 0))) }) }; }) });
  root.querySelector('.ac-build').addEventListener('input', (e) => {
    const { i, k, right } = e.target.dataset;
    if (e.target.matches('[data-name]')) route.n = e.target.value;
    else if (right !== undefined) route.s[i].a = Number(right);
    else if (k) {
      const s = route.s[i];
      if (k[0] === 'c') { s.c ||= ['', '', '']; s.c[k[1]] = e.target.value; } else s[k] = e.target.value;
      if (k === 't') e.target.closest('li').querySelector('[data-title]').textContent = e.target.value;
    }
    save();
  });
  root.querySelector('.ac-build').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.matches('[data-add]')) return add(map.getCenter().toArray());
    if (b.dataset.del !== undefined) { route.s.splice(b.dataset.del, 1); save(); return draw(); }
    if (b.dataset.up !== undefined) { const i = Number(b.dataset.up); [route.s[i - 1], route.s[i]] = [route.s[i], route.s[i - 1]]; save(); return draw(); }
    if (b.matches('[data-clear]')) {
      // לחיצה שנייה מאשרת, כדי לא למחוק בטעות
      if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = t('לחצו שוב למחיקת הטיוטה'); return; }
      route.n = ''; route.s = []; save(); return build(route);
    }
    if (!route.s.length) { status.textContent = t('קודם מוסיפים תחנה אחת לפחות'); return; }
    if (b.matches('[data-share]')) { leave(); share(clean()); scrollTo(0, 0); }
    else if (b.matches('[data-try]')) pack(clean()).then((p) => { location.hash = `r=${p}`; });
  });
}

// --- משחק בשטח ---
function play(route, key) {
  if (!route.s.length) return hub();
  setCrumb(route.n || t('מסלול משימות'));
  const state = store.get(`rh.route.${key}`) || { i: 0, right: 0, answered: {} };
  let me = null, arrived = false;
  const save = () => store.set(`rh.route.${key}`, state);
  root.innerHTML = `<h1 class="ac-title" data-i18n-skip>${esc(route.n || t('מסלול משימות'))}</h1><div class="ac-play"><div class="ac-map"></div><section class="ac-card" aria-live="polite" data-card></section></div>`;
  const card = root.querySelector('[data-card]');
  makeMap(root.querySelector('.ac-map'));
  map.addControl(new maplibregl.NavigationControl({ showCompass: true, showZoom: false }), 'top-left');
  const away = () => {
    const s = route.s[state.i], el = card.querySelector('[data-away]');
    if (!s || !el) return;
    if (!me) { el.textContent = ''; return; }
    const d = meters(me, s.p);
    el.textContent = `${Math.round(d)} ${t('מטרים')} · ${direction(me, s.p)}`;
    if (d <= NEAR && !arrived) { navigator.vibrate?.(200); open(); }
  };
  const draw = () => {
    pins(route.s, state.i);
    const s = route.s[state.i];
    if (!s) {
      const total = route.s.filter((x) => x.q).length;
      card.innerHTML = `<h2>${t('כל הכבוד, סיימתם את המסלול!')}</h2>${total ? `<p>${t('תשובות נכונות')}: <b>${state.right} / ${total}</b></p>` : ''}<div class="ac-row"><button type="button" class="ac-btn is-main" data-again>${t('להתחיל מחדש')}</button><a class="ac-btn" href="#">${t('חזרה לפעילויות')}</a></div>`;
      return fit(route.s);
    }
    map.flyTo({ center: s.p, zoom: 17.5, duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 900 });
    const head2 = `<p class="ac-step">${t('תחנה')} ${state.i + 1} / ${route.s.length}</p><h2 data-i18n-skip>${esc(s.t)}</h2>`;
    if (!arrived) {
      card.innerHTML = `${head2}<p>${t('לכו אל הנקודה המסומנת על המפה.')}</p><p class="ac-away" data-away></p><div class="ac-row"><button type="button" class="ac-btn is-main" data-here>${t('הגענו')}</button>${me ? '' : `<button type="button" class="ac-btn" data-gps>${t('הפעלת מיקום')}</button>`}</div>`;
      return away();
    }
    const done = state.answered[state.i];
    card.innerHTML = `${head2}<p data-i18n-skip>${esc(s.x)}</p>${s.q ? `<fieldset><legend data-i18n-skip>${esc(s.q)}</legend>${s.c.map((c, k) => `<button type="button" class="ac-answer${done !== undefined && k === s.a ? ' is-right' : done === k ? ' is-wrong' : ''}" data-answer="${k}"${done !== undefined ? ' disabled' : ''}><span data-i18n-skip>${esc(c)}</span>${done !== undefined && k === s.a ? ' ✓' : done === k ? ' ✗' : ''}</button>`).join('')}</fieldset>` : ''}
      <div class="ac-row">${window.speechSynthesis ? `<button type="button" class="ac-btn" data-say>${t('השמעה')}</button>` : ''}<button type="button" class="ac-btn is-main" data-next${s.q && done === undefined ? ' disabled' : ''}>${t(state.i === route.s.length - 1 ? 'סיום' : 'לתחנה הבאה')}</button></div>`;
  };
  const open = () => { arrived = true; draw(); card.querySelector('h2')?.setAttribute('tabindex', '-1'); card.querySelector('h2')?.focus({ preventScroll: true }); };
  const gps = () => {
    if (!navigator.geolocation || watch !== null) return;
    let dot = null;
    watch = navigator.geolocation.watchPosition((pos) => {
      me = [pos.coords.longitude, pos.coords.latitude];
      if (!dot) { const el = document.createElement('div'); el.className = 'ac-me'; dot = new maplibregl.Marker({ element: el }).setLngLat(me).addTo(map); card.querySelector('[data-gps]')?.remove(); }
      dot.setLngLat(me);
      if (!arrived) away();
    }, () => { const el = card.querySelector('[data-away]'); if (el) el.textContent = t('אין גישה למיקום. כשמגיעים לוחצים "הגענו".'); watch = null; }, { enableHighAccuracy: true });
  };
  card.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const s = route.s[state.i];
    if (b.matches('[data-here]')) open();
    else if (b.matches('[data-gps]')) gps();
    else if (b.dataset.answer !== undefined) { const k = Number(b.dataset.answer); state.answered[state.i] = k; if (k === s.a) state.right += 1; save(); draw(); card.querySelector('[data-next]').focus(); }
    else if (b.matches('[data-say]')) { const u = new SpeechSynthesisUtterance([s.t, s.x, s.q, ...(s.q ? s.c : [])].filter(Boolean).join('. ')); u.lang = { he: 'he-IL', en: 'en-US', ar: 'ar' }[lang]; speechSynthesis.cancel(); speechSynthesis.speak(u); }
    else if (b.matches('[data-next]')) { speechSynthesis?.cancel(); state.i += 1; arrived = false; save(); draw(); }
    else if (b.matches('[data-again]')) { Object.assign(state, { i: 0, right: 0, answered: {} }); arrived = false; save(); draw(); }
  });
  draw();
  gps();
}

// בשלב זה הדף פתוח רק למשתמשי רמת הנדיב מחוברים, כולל קישורי מסלול ששותפו
function locked() {
  setCrumb();
  root.innerHTML = `${head(t('פעילויות להדרכה'), t('הדף נמצא בהכנה ופתוח כרגע רק למשתמשי רמת הנדיב.'))}
    <div class="ac-wrap"><button type="button" class="ac-btn is-main">${t('התחברות')}</button></div>`;
  // עוצרים את הלחיצה כדי שלא תסגור מיד את חלונית הכניסה
  root.querySelector('button').addEventListener('click', (e) => { e.stopPropagation(); scrollTo(0, 0); window.dispatchEvent(new CustomEvent('rh-signin-open')); });
}
window.addEventListener('rh-auth', () => go());

// --- ניתוב לפי הקישור ---
async function go() {
  leave();
  const [k, v] = location.hash.slice(1).split('=');
  if (!isRH()) return locked();
  try {
    if (k === 'play' && sample(v)) play(sample(v), v);
    else if (k === 'r' && v) play(safe(await unpack(v)), v.slice(-24));
    else if (k === 'share' && sample(v)) await share(sample(v));
    else if (k === 'build') build(sample(v));
    else hub();
  } catch (e) {
    console.warn(e);
    hub();
  }
  scrollTo(0, 0);
}
addEventListener('hashchange', go);
go();
