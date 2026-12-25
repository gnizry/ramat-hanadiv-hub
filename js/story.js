// מציג סיפור מפה (ArcGIS StoryMap ציבורי) בעיצוב האתר: טקסט שנגלל, תמונה גדולה ומפה שעוקבת אחרי התחנות.
import { loadConfig } from './config.js';
import { renderLayout } from './layout.js';
import { lang, t } from './i18n.js';
import { esc, getJSON, miniMap, backLink } from './own-common.js';

const { site } = await loadConfig();
renderLayout('apps', site, { footer: false });
const root = document.getElementById('story');
const ITEMS = 'https://www.arcgis.com/sharing/rest/content/items';

// טקסט עשיר מהסיפור: משאירים רק תגיות בסיסיות וקישורי https
function clean(html) {
  const ok = new Set(['B', 'STRONG', 'EM', 'I', 'U', 'BR', 'A', 'UL', 'OL', 'LI', 'SPAN']);
  const walk = (node) => [...node.childNodes].map((n) => {
    if (n.nodeType === 3) return esc(n.nodeValue);
    if (n.nodeType !== 1) return '';
    const inner = walk(n);
    if (!ok.has(n.tagName)) return inner;
    if (n.tagName === 'BR') return '<br>';
    if (n.tagName === 'A') { const href = n.getAttribute('href') || ''; return /^https:\/\//.test(href) ? `<a href="${esc(href)}" target="_blank" rel="noopener">${inner}</a>` : inner; }
    const tag = n.tagName.toLowerCase();
    return `<${tag}>${inner}</${tag}>`;
  }).join('');
  return walk(new DOMParser().parseFromString(String(html || ''), 'text/html').body);
}
const plain = (html) => new DOMParser().parseFromString(String(html || ''), 'text/html').body.textContent.trim();

try {
  const stories = await getJSON('config/stories.json');
  const story = stories[new URLSearchParams(location.search).get('s') || 'tour'] || stories.tour;
  const id = story.items[lang] || story.items.he;
  const data = await getJSON(`${ITEMS}/${id}/data?f=json`);
  const N = data.nodes, kids = (n) => (n.children || []).map((c) => N[c]);
  const image = (n) => {
    const res = data.resources[n.data?.image]?.data?.resourceId;
    return res ? { src: `${ITEMS}/${id}/resources/${res}`, caption: plain(n.data.caption) } : null;
  };
  const cover = kids(N[data.root]).find((n) => n.type === 'storycover');
  const coverImage = kids(cover).map(image).find(Boolean);

  // תחנות: כל שקופית בסיפור היא תחנה
  const slides = Object.values(N).filter((n) => n.type === 'immersive').flatMap(kids).filter((n) => n.type === 'immersive-slide');
  const order = Object.values(N).find((n) => n.type === 'immersive')?.children || [];
  slides.sort((a, b) => order.findIndex((k) => N[k] === a) - order.findIndex((k) => N[k] === b));
  const stops = slides.map((slide) => {
    const parts = kids(slide), panel = parts.find((n) => n.type === 'immersive-narrative-panel');
    const stop = { title: '', body: '', photos: [], main: parts.filter((n) => n.type === 'image').map(image).find(Boolean) };
    for (const n of panel ? kids(panel) : []) {
      if (n.type === 'text' && /^h/.test(n.data.type) && !stop.title) stop.title = plain(n.data.text);
      else if (n.type === 'text' && plain(n.data.text)) stop.body += `<p>${clean(n.data.text)}</p>`;
      else if (n.type === 'image') { const p = image(n); if (p) stop.photos.push(p); }
    }
    return stop;
  });

  // מיקומי התחנות משכבת שמות המקומות
  const places = await getJSON(`https://services1.arcgis.com/8lB32dT1LAPsoSlg/arcgis/rest/services/RamatHanadivPlacesNamesPublicView/FeatureServer/0/query?where=1%3D1&outFields=LabelHeb&outSR=4326&f=geojson`).catch(() => ({ features: [] }));
  stops.forEach((s, i) => { s.at = places.features.find((f) => f.properties.LabelHeb === story.stops?.[i])?.geometry.coordinates; });

  const title = plain(cover.data.title);
  document.title = `${title} – ${t('רמת הנדיב')}`;
  // מרחק בקו אווירי בין תחנות, במטרים
  const meters = (p, q) => Math.hypot((q[0] - p[0]) * 111320 * Math.cos((p[1] * Math.PI) / 180), (q[1] - p[1]) * 110900);
  const speech = 'speechSynthesis' in window ? speechSynthesis : null;
  const tag = { he: 'he', en: 'en', ar: 'ar' }[lang];
  const thumb = (s2) => s2.main || s2.photos[0];
  root.innerHTML = `
    <section class="st-cover"${coverImage ? ` style="background-image:url('${coverImage.src}')"` : ''}>
      <div>${backLink()}<h1 data-i18n-skip>${esc(title)}</h1>${cover.data.summary ? `<p data-i18n-skip>${esc(plain(cover.data.summary))}</p>` : ''}<p class="st-meta"><span>${stops.length} ${t('תחנות')}</span></p>
      <a class="own-btn" href="#stop-1">יוצאים לדרך ↓</a> <button type="button" class="own-btn own-btn--ghost" data-list>כל התחנות</button></div>
    </section>
    <div class="st-bar">
      ${backLink()}
      <button type="button" class="st-arrow" data-step="-1" aria-label="התחנה הקודמת">‹</button>
      <button type="button" class="st-now" data-list title="כל התחנות"><b></b><span data-i18n-skip></span></button>
      <button type="button" class="st-arrow" data-step="1" aria-label="התחנה הבאה">›</button>
      <i class="st-progress"></i>
    </div>
    <div class="st-body">
      <div class="st-steps">${stops.map((s2, i) => {
        const prev = stops[i - 1];
        return `
        <article class="st-step" id="stop-${i + 1}" data-i="${i}">
          <span class="st-num">${i + 1} / ${stops.length}${prev?.at && s2.at ? ` · <span>${Math.round(meters(prev.at, s2.at) / 10) * 10} ${t('מ׳ מהתחנה הקודמת (בקו אווירי)')}</span>` : ''}</span>
          <h2 data-i18n-skip>${esc(s2.title)}</h2>
          ${s2.main ? `<figure class="st-inline"><button type="button" data-src="${s2.main.src}" data-cap="${esc(s2.main.caption)}"><img src="${s2.main.src}?w=900" alt="${esc(s2.main.caption)}" loading="lazy"></button></figure>` : ''}
          <div class="st-text" data-i18n-skip>${s2.body}</div>
          ${s2.photos.length ? `<div class="st-thumbs">${s2.photos.map((p) => `<button type="button" data-src="${p.src}" data-cap="${esc(p.caption)}"><img src="${p.src}?w=400" alt="${esc(p.caption)}" loading="lazy"></button>`).join('')}</div>` : ''}
          <div class="st-actions">
            ${speech ? `<button type="button" data-say="${i}" aria-pressed="false">🔊 השמעה</button>` : ''}
            ${s2.at ? `<a href="map.html#map=18.5/${s2.at[1].toFixed(5)}/${s2.at[0].toFixed(5)}">פתיחת המקום באטלס</a>
            <a href="https://www.google.com/maps/dir/?api=1&travelmode=walking&destination=${s2.at[1].toFixed(5)},${s2.at[0].toFixed(5)}" target="_blank" rel="noopener">ניווט לכאן ↗</a>` : ''}
          </div>
          ${i < stops.length - 1 ? `<a class="st-next" href="#stop-${i + 2}"><span>לתחנה הבאה:</span> <b data-i18n-skip>${esc(stops[i + 1].title)}</b> ↓</a>` : `<div class="st-end"><h3>סיימתם את הסיור</h3><a class="own-btn own-btn--solid" href="#stop-1">מההתחלה</a> <a class="own-btn" href="apps.html">כל האפליקציות</a> <a class="own-btn" href="map.html">לאטלס</a></div>`}
        </article>`;
      }).join('')}
      </div>
      <aside class="st-side">
        <figure class="st-photo"><img alt=""><figcaption data-i18n-skip></figcaption></figure>
        <div class="st-mapbox"><div class="st-map"></div><button type="button" class="st-grow" aria-pressed="false">הגדלת המפה</button></div>
      </aside>
    </div>
    <dialog class="st-light"><img alt=""><p data-i18n-skip></p><button type="button" data-close aria-label="סגירה">×</button></dialog>
    <dialog class="st-list"><header><h2>כל התחנות</h2><button type="button" data-close aria-label="סגירה">×</button></header>
      <ol>${stops.map((s2, i) => `<li><button type="button" data-go="${i}">${thumb(s2) ? `<img src="${thumb(s2).src}?w=300" alt="" loading="lazy">` : '<span></span>'}<b>${i + 1}</b><span data-i18n-skip>${esc(s2.title)}</span></button></li>`).join('')}</ol></dialog>`;

  const map = miniMap(root.querySelector('.st-map'), { zoom: 15.5 });
  // מיקום המשתמש על המפה: שימושי כשמטיילים בגנים עם הטלפון
  map.addControl(new maplibregl.GeolocateControl({ positionOptions: { enableHighAccuracy: true }, trackUserLocation: true }), 'top-left');
  const steps = [...root.querySelectorAll('.st-step')];
  const go = (i) => steps[Math.max(0, Math.min(steps.length - 1, i))].scrollIntoView({ behavior: 'smooth', block: 'start' });
  const markers = stops.map((s2, i) => {
    if (!s2.at) return null;
    const el = document.createElement('button'); el.type = 'button'; el.className = 'st-pin'; el.textContent = i + 1; el.title = s2.title;
    el.addEventListener('click', () => go(i));
    return new maplibregl.Marker({ element: el }).setLngLat(s2.at).addTo(map);
  });
  const located = stops.filter((s2) => s2.at).map((s2) => s2.at);
  map.on('load', () => {
    map.addSource('route', { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: located } } });
    map.addLayer({ id: 'route', type: 'line', source: 'route', paint: { 'line-color': '#0e6b87', 'line-width': 2.5, 'line-dasharray': [2, 1.5], 'line-opacity': 0.7 } });
  });

  const photo = root.querySelector('.st-photo img'), caption = root.querySelector('.st-photo figcaption');
  let active = -1;
  function show(i) {
    if (i === active) return;
    active = i;
    const s2 = stops[i], p = thumb(s2);
    if (p) { photo.src = `${p.src}?w=1400`; photo.alt = p.caption; caption.textContent = p.caption; }
    steps.forEach((e, k) => e.classList.toggle('is-on', k === i));
    markers.forEach((m, k) => m?.getElement().classList.toggle('is-on', k === i));
    root.querySelectorAll('.st-list [data-go]').forEach((e, k) => e.classList.toggle('is-on', k === i));
    root.querySelector('.st-now b').textContent = `${i + 1} / ${stops.length}`;
    root.querySelector('.st-now span').textContent = s2.title;
    root.querySelector('.st-progress').style.width = `${(100 * (i + 1)) / stops.length}%`;
    root.querySelector('[data-step="-1"]').disabled = i === 0;
    root.querySelector('[data-step="1"]').disabled = i === stops.length - 1;
    if (s2.at) map.easeTo({ center: s2.at, zoom: 17, duration: 900 });
  }
  // התחנה הפעילה: האחרונה שראשה עבר מתחת לסרגל ולמפה
  const onScroll = () => {
    const side = root.querySelector('.st-side').getBoundingClientRect();
    const narrow = matchMedia('(max-width: 860px)').matches;
    const line = narrow ? side.bottom + (innerHeight - side.bottom) * 0.35 : innerHeight * 0.45;
    let k = 0; steps.forEach((e, i) => { if (e.getBoundingClientRect().top < line) k = i; });
    show(k);
  };
  addEventListener('scroll', onScroll, { passive: true, capture: true });
  addEventListener('resize', () => { onScroll(); map.resize(); });
  onScroll();

  // השמעת הטקסט של תחנה בקול של המכשיר
  let speaking = null;
  const hush = () => { speech?.cancel(); speaking?.setAttribute('aria-pressed', 'false'); speaking = null; };
  function say(b) {
    const again = speaking === b;
    hush();
    if (again) return;
    const step = steps[+b.dataset.say];
    const u = new SpeechSynthesisUtterance(`${step.querySelector('h2').textContent}. ${step.querySelector('.st-text').textContent}`);
    u.lang = tag; u.voice = speech.getVoices().find((v) => v.lang.toLowerCase().startsWith(tag) || (tag === 'he' && v.lang.toLowerCase().startsWith('iw'))) || null;
    u.onend = u.onerror = () => { if (speaking === b) hush(); };
    speaking = b; b.setAttribute('aria-pressed', 'true'); speech.speak(u);
  }
  addEventListener('pagehide', hush);

  const light = root.querySelector('.st-light'), list = root.querySelector('.st-list');
  root.addEventListener('click', (e) => {
    const on = (a) => e.target.closest(`[data-${a}]`);
    let b;
    if ((b = on('src'))) { light.querySelector('img').src = b.dataset.src; light.querySelector('p').textContent = b.dataset.cap; light.showModal(); }
    else if (on('close') || e.target === light || e.target === list) e.target.closest('dialog')?.close();
    else if (on('list')) list.showModal();
    else if ((b = on('go'))) { list.close(); go(+b.dataset.go); }
    else if ((b = on('step'))) go(active + Number(b.dataset.step));
    else if ((b = on('say'))) say(b);
    else if ((b = e.target.closest('.st-grow'))) {
      const big = root.querySelector('.st-side').classList.toggle('is-big');
      b.setAttribute('aria-pressed', String(big)); b.textContent = t(big ? 'הקטנת המפה' : 'הגדלת המפה');
      setTimeout(() => map.resize(), 60);
    }
  });
  // חצי המקלדת: בעברית ובערבית "הבא" הוא שמאלה
  addEventListener('keydown', (e) => {
    if (light.open || list.open || e.target.closest('input, select, textarea, .st-map')) return;
    const fwd = document.documentElement.dir === 'ltr' ? 'ArrowRight' : 'ArrowLeft', back = fwd === 'ArrowRight' ? 'ArrowLeft' : 'ArrowRight';
    if (e.key === fwd || e.key === back) { e.preventDefault(); go(active + (e.key === fwd ? 1 : -1)); }
  });
} catch (e) {
  console.warn(e);
  root.innerHTML = `<p class="own-loading">לא ניתן לטעון את הסיפור כרגע. נסו לרענן את הדף.</p><p class="own-loading">${backLink()}</p>`;
}
