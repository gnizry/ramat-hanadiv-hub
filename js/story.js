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
// פסקה, או רשימה: ברשימות הטקסט מגיע כשורות <li> ולכן צריך לעטוף אותן
const textTag = (n) => { const tag = { 'bullet-list': 'ul', 'numbered-list': 'ol' }[n.data.type] || 'p'; return `<${tag}>${clean(n.data.text)}</${tag}>`; };
const plain = (html) => new DOMParser().parseFromString(String(html || ''), 'text/html').body.textContent.trim();

try {
  const stories = await getJSON('config/stories.json');
  const story = stories[new URLSearchParams(location.search).get('s') || 'tour'] || stories.tour;
  const id = story.items[lang] || story.items.he;
  // הגרסה שפורסמה. בסיפורים שהוסבו מהפורמט הישן היא נמצאת רק בקובץ הזה
  const data = await getJSON(`${ITEMS}/${id}/resources/published_data.json`).catch(() => getJSON(`${ITEMS}/${id}/data?f=json`));
  const N = data.nodes, kids = (n) => (n.children || []).map((c) => N[c]);
  const fileOf = (key) => {
    const d = data.resources[key]?.data;
    if (d?.resourceId) return `${ITEMS}/${id}/resources/${d.resourceId}`;
    return /^https:\/\//.test(d?.src || '') ? d.src : null;
  };
  const image = (n) => {
    const src = n?.type === 'image' && fileOf(n.data?.image);
    return src ? { src, caption: plain(n.data.caption) } : null;
  };
  const top = kids(N[data.root]);
  const cover = top.find((n) => n.type === 'storycover');
  const coverImage = kids(cover).map(image).find(Boolean);
  const newStop = () => ({ title: '', body: '', photos: [], links: [], main: null, video: null, webmap: null, at: null });
  // טקסט, תמונה, סרטון, מפה או קישור שנמצאים בתוך תחנה
  function fill(stop, n) {
    if (!n) return;
    if (n.type === 'text' && /^h/.test(n.data.type) && !stop.title) stop.title = plain(n.data.text);
    else if (n.type === 'text' && plain(n.data.text)) stop.body += textTag(n);
    else if (n.type === 'image') { const p = image(n); if (p) stop.photos.push(p); }
    else if (n.type === 'video') stop.video = fileOf(n.data.video) || stop.video;
    else if (n.type === 'webmap') stop.webmap = data.resources[n.data.map]?.data?.itemId || stop.webmap;
    else if (n.type === 'embed' && /^https:\/\//.test(n.data.url || '')) { if (!stop.links.some((l) => l.title === (n.data.title || n.data.url))) stop.links.push({ url: n.data.url, title: n.data.title || n.data.url }); }
    else if (n.children) kids(n).forEach((c) => fill(stop, c));
  }

  // תחנות: בסיפור שקופיות כל שקופית היא תחנה, ובסיפור סיור כל מקום הוא תחנה
  const stops = [];
  for (const block of top) {
    if (block.type === 'immersive') {
      for (const slide of kids(block).filter((n) => n.type === 'immersive-slide')) {
        const stop = newStop(), parts = kids(slide), panel = parts.find((n) => n.type === 'immersive-narrative-panel');
        for (const n of panel ? kids(panel) : []) fill(stop, n);
        for (const n of parts.filter((n) => n !== panel)) { if (n.type === 'image') stop.main = image(n); else fill(stop, n); }
        stops.push(stop);
      }
    }
    if (block.type === 'tour') {
      const geometries = N[block.data.map]?.data?.geometries || {};
      for (const place of block.data.places) {
        const stop = newStop(), g = geometries[place.featureId]?.nodes?.[0];
        stop.title = plain(N[place.title]?.data?.text);
        (place.contents || []).forEach((k) => fill(stop, N[k]));
        const media = N[place.media];
        const photos = (media?.type === 'carousel' ? kids(media) : [media]).map(image).filter(Boolean);
        stop.main = photos.shift() || null;
        stop.photos = photos;
        fill(stop, media?.type === 'video' ? media : null);
        if (g) stop.at = [g.long, g.lat];
        stops.push(stop);
      }
    }
  }
  // טקסט שמחוץ לתחנות: פתיחה וסיום
  const intro = top.filter((n) => n.type === 'text' && plain(n.data.text)).map(textTag).join('');
  stops.forEach((s, i) => { if (!s.title) s.title = stops[i - 1]?.title || plain(cover.data.title); });

  // מיקומי התחנות משכבת שמות המקומות
  const places = !story.stops ? { features: [] } : await getJSON(`https://services1.arcgis.com/8lB32dT1LAPsoSlg/arcgis/rest/services/RamatHanadivPlacesNamesPublicView/FeatureServer/0/query?where=1%3D1&outFields=LabelHeb&outSR=4326&f=geojson`).catch(() => ({ features: [] }));
  stops.forEach((s, i) => { s.at = places.features.find((f) => f.properties.LabelHeb === story.stops?.[i])?.geometry.coordinates || s.at; });
  const hasMap = stops.some((s) => s.at || s.webmap);
  const hasPhotos = stops.some((s) => s.main || s.photos.length);

  const title = plain(cover.data.title);
  document.title = `${title} – ${t('רמת הנדיב')}`;
  const speech = 'speechSynthesis' in window ? speechSynthesis : null;
  const tag = { he: 'he', en: 'en', ar: 'ar' }[lang];
  const thumb = (s2) => s2.main || s2.photos[0];
  const bigVideo = (s2) => !s2.main && !!s2.video;
  // מסמך PDF מאתר רמת הנדיב שהטקסט מפנה אליו מוצג בצד (אתרים אחרים לא תמיד מרשים הטמעה)
  const bigDoc = (s2) => (!thumb(s2) && !s2.video ? s2.links.find((l) => /^https:\/\/www\.ramat-hanadiv\.org\.il\/.+\.pdf$/i.test(l.url))?.url : null);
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
    <div class="st-body${hasMap || hasPhotos ? '' : ' is-single'}">
      <div class="st-steps">${intro ? `<div class="st-intro" data-i18n-skip>${intro}</div>` : ''}${stops.map((s2, i) => {
        return `
        <article class="st-step" id="stop-${i + 1}" data-i="${i}">
          <span class="st-num">${i + 1} / ${stops.length}</span>
          <h2 data-i18n-skip>${esc(s2.title)}</h2>
          ${s2.main ? `<figure class="st-inline"><button type="button" data-src="${s2.main.src}" data-cap="${esc(s2.main.caption)}"><img src="${s2.main.src}?w=900" alt="${esc(s2.main.caption)}" loading="lazy"></button></figure>` : ''}
          ${s2.video ? `<video class="st-video${bigVideo(s2) ? ' st-video--big' : ''}" src="${s2.video}" controls preload="metadata" playsinline></video>` : ''}
          <div class="st-text" data-i18n-skip>${s2.body}</div>
          ${s2.links.map((l) => `<a class="st-link ext" href="${esc(l.url)}" target="_blank" rel="noopener" data-i18n-skip>${esc(l.title)}</a>`).join('')}
          ${s2.photos.length ? `<div class="st-thumbs">${s2.photos.map((p, n) => `<button type="button" data-src="${p.src}" data-cap="${esc(p.caption)}" aria-label="${esc(p.caption || `${t('הגדלת תמונה')} ${n + 1}`)}"><img src="${p.src}?w=400" alt="${esc(p.caption)}" loading="lazy"></button>`).join('')}</div>` : ''}
          <div class="st-actions">
            ${speech ? `<button type="button" data-say="${i}" aria-pressed="false">🔊 השמעה</button>` : ''}
            ${s2.at ? `<a href="map.html#map=18.5/${s2.at[1].toFixed(5)}/${s2.at[0].toFixed(5)}">פתיחת המקום באטלס</a>
            <a href="https://www.google.com/maps/dir/?api=1&travelmode=walking&destination=${s2.at[1].toFixed(5)},${s2.at[0].toFixed(5)}" target="_blank" rel="noopener" class="ext">ניווט לכאן</a>` : ''}
          </div>
          ${i < stops.length - 1 ? `<a class="st-next" href="#stop-${i + 2}"><span>לתחנה הבאה:</span> <b data-i18n-skip>${esc(stops[i + 1].title)}</b> ↓</a>` : `<div class="st-end"><h3>סיימתם את הסיור</h3><a class="own-btn own-btn--solid" href="#stop-1">מההתחלה</a> <a class="own-btn" href="apps.html">כל האפליקציות</a> <a class="own-btn" href="map.html">לאטלס</a></div>`}
        </article>`;
      }).join('')}
      </div>
      <aside class="st-side${hasMap ? '' : ' no-map'}"${hasMap || hasPhotos ? '' : ' hidden'}>
        <figure class="st-photo"><img alt=""><video controls preload="metadata" playsinline hidden></video><iframe title="PDF" hidden></iframe><figcaption data-i18n-skip></figcaption></figure>
        <div class="st-mapbox"><div class="st-map"></div><button type="button" class="st-grow" aria-pressed="false">הגדלת המפה</button></div>
      </aside>
    </div>
    <dialog class="st-light"><img alt=""><p data-i18n-skip></p><button type="button" data-close aria-label="סגירה">×</button></dialog>
    <dialog class="st-list"><header><h2>כל התחנות</h2><button type="button" data-close aria-label="סגירה">×</button></header>
      <ol>${stops.map((s2, i) => `<li><button type="button" data-go="${i}">${thumb(s2) ? `<img src="${thumb(s2).src}?w=300" alt="" loading="lazy">` : '<span></span>'}<b>${i + 1}</b><span data-i18n-skip>${esc(s2.title)}</span></button></li>`).join('')}</ol></dialog>`;

  const map = miniMap(root.querySelector('.st-map'), { zoom: 14, ...(stops.find((s2) => s2.at) ? { center: stops.find((s2) => s2.at).at } : {}) });
  // מיקום המשתמש על המפה: שימושי כשמטיילים בגנים עם הטלפון
  map.addControl(new maplibregl.GeolocateControl({ positionOptions: { enableHighAccuracy: true }, trackUserLocation: true }), 'top-left');
  const steps = [...root.querySelectorAll('.st-step')];
  const go = (i) => steps[Math.max(0, Math.min(steps.length - 1, i))].scrollIntoView({ behavior: 'smooth', block: 'start' });
  const markers = stops.map((s2, i) => {
    if (!s2.at) return null;
    const el = document.createElement('button'); el.type = 'button'; el.className = 'st-pin'; el.textContent = i + 1; el.title = s2.title;
    el.addEventListener('click', () => go(i));
    const marker = new maplibregl.Marker({ element: el }).setLngLat(s2.at).addTo(map);
    el.setAttribute('aria-label', `${i + 1}. ${s2.title}`); // אחרי ההוספה: MapLibre מחליף את השם ב-"Map marker"
    return marker;
  });
  // שקופית עם מפה: מציירים את השכבות של המפה מהארגון ומתאימים את התצוגה אליהן
  const webmaps = new Map();
  let shownMap = null, wanted = null;
  async function loadWebmap(mapId) {
    const def = await getJSON(`${ITEMS}/${mapId}/data?f=json`);
    const layers = [];
    const walk = async (list) => { for (const l of list || []) { if (l.layers) await walk(l.layers); else if (l.visibility !== false && /FeatureServer\/\d+$/.test(l.url || '')) layers.push(await getJSON(`${l.url}/query?where=1%3D1&outFields=&outSR=4326&f=geojson&resultRecordCount=2000&geometryPrecision=6`).catch(() => null)); } };
    await walk(def.operationalLayers);
    return layers.filter((l) => l?.features?.length);
  }
  async function showWebmap(mapId) {
    wanted = mapId;
    if (mapId && !webmaps.has(mapId)) webmaps.set(mapId, loadWebmap(mapId).catch(() => []));
    const layers = mapId ? await webmaps.get(mapId) : [];
    if (wanted !== mapId || shownMap === mapId) return;
    if (!map.isStyleLoaded()) { map.once('idle', () => showWebmap(wanted)); return; }
    shownMap = mapId;
    const data2 = { type: 'FeatureCollection', features: layers.flatMap((l, k) => l.features.filter((f) => f.geometry).map((f) => ({ type: 'Feature', geometry: f.geometry, properties: { c: ['#c2500a', '#0e6b87', '#6a4ce2', '#008a17', '#ec4647'][k % 5] } }))) };
    if (map.getSource('web')) map.getSource('web').setData(data2);
    else {
      map.addSource('web', { type: 'geojson', data: data2 });
      map.addLayer({ id: 'web-fill', type: 'fill', source: 'web', filter: ['==', ['geometry-type'], 'Polygon'], paint: { 'fill-color': ['get', 'c'], 'fill-opacity': 0.3 } });
      map.addLayer({ id: 'web-line', type: 'line', source: 'web', filter: ['!=', ['geometry-type'], 'Point'], paint: { 'line-color': ['get', 'c'], 'line-width': 2 } });
      map.addLayer({ id: 'web-point', type: 'circle', source: 'web', filter: ['==', ['geometry-type'], 'Point'], paint: { 'circle-color': ['get', 'c'], 'circle-radius': 5, 'circle-stroke-color': '#fff', 'circle-stroke-width': 1 } });
    }
    const pts = data2.features.flatMap((f) => [f.geometry.coordinates].flat(Infinity)).reduce((a, v, i, all) => (i % 2 ? a : [...a, [v, all[i + 1]]]), []);
    if (pts.length) map.fitBounds(pts.reduce((b, c) => b.extend(c), new maplibregl.LngLatBounds(pts[0], pts[0])), { padding: 40, maxZoom: 17 });
  }

  const photo = root.querySelector('.st-photo img'), player = root.querySelector('.st-photo video'), caption = root.querySelector('.st-photo figcaption');
  let active = -1;
  function show(i) {
    if (i === active) return;
    active = i;
    const s2 = stops[i], video = bigVideo(s2), p = video ? null : thumb(s2), doc = bigDoc(s2);
    // בכל מעבר מתחלפת גם התמונה או הסרטון; תחנה בלי מדיה לא משאירה את של הקודמת
    root.querySelectorAll('video').forEach((v) => v.pause());
    photo.hidden = !p; player.hidden = !video;
    if (p) { photo.src = `${p.src}?w=1400`; photo.alt = p.caption; } else photo.removeAttribute('src');
    if (video) player.src = s2.video; else if (player.getAttribute('src')) { player.removeAttribute('src'); player.load(); }
    const frame = root.querySelector('.st-photo iframe');
    frame.hidden = !doc;
    if (doc && frame.getAttribute('src') !== doc) frame.src = doc;
    caption.textContent = p?.caption || '';
    const side = root.querySelector('.st-side'), noMap = !(s2.at || s2.webmap);
    side.classList.toggle('no-photo', !p && !video && !doc);
    if (side.classList.toggle('no-map-now', noMap) === false) map.resize();
    steps.forEach((e, k) => e.classList.toggle('is-on', k === i));
    markers.forEach((m, k) => m?.getElement().classList.toggle('is-on', k === i));
    root.querySelectorAll('.st-list [data-go]').forEach((e, k) => e.classList.toggle('is-on', k === i));
    root.querySelector('.st-now b').textContent = `${i + 1} / ${stops.length}`;
    root.querySelector('.st-now span').textContent = s2.title;
    root.querySelector('.st-progress').style.width = `${(100 * (i + 1)) / stops.length}%`;
    root.querySelector('[data-step="-1"]').disabled = i === 0;
    root.querySelector('[data-step="1"]').disabled = i === stops.length - 1;
    if (s2.at) map.easeTo({ center: s2.at, zoom: 17, duration: 900 });
    showWebmap(s2.webmap);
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
