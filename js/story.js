// מציג סיפור מפה (ArcGIS StoryMap ציבורי) בעיצוב האתר: טקסט שנגלל, תמונה גדולה ומפה שעוקבת אחרי התחנות.
import { loadConfig } from './config.js';
import { renderLayout } from './layout.js';
import { lang, t } from './i18n.js';
import { esc, getJSON, miniMap } from './own-common.js';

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
  root.innerHTML = `
    <section class="st-cover"${coverImage ? ` style="background-image:url('${coverImage.src}')"` : ''}>
      <div><h1 data-i18n-skip>${esc(title)}</h1>${cover.data.summary ? `<p data-i18n-skip>${esc(plain(cover.data.summary))}</p>` : ''}<a class="own-btn" href="#stop-1">יוצאים לדרך ↓</a></div>
    </section>
    <nav class="st-dots" aria-label="תחנות">${stops.map((s, i) => `<a href="#stop-${i + 1}" title="${esc(s.title)}" data-i18n-skip>${i + 1}</a>`).join('')}</nav>
    <div class="st-body">
      <div class="st-steps">${stops.map((s, i) => `
        <article class="st-step" id="stop-${i + 1}" data-i="${i}">
          <span class="st-num">${i + 1} / ${stops.length}</span>
          <h2 data-i18n-skip>${esc(s.title)}</h2>
          ${s.main ? `<figure class="st-inline"><img src="${s.main.src}?w=900" alt="" loading="lazy"></figure>` : ''}
          <div data-i18n-skip>${s.body}</div>
          ${s.photos.length ? `<div class="st-thumbs">${s.photos.map((p) => `<button type="button" data-src="${p.src}" data-cap="${esc(p.caption)}"><img src="${p.src}?w=400" alt="${esc(p.caption)}" loading="lazy"></button>`).join('')}</div>` : ''}
          ${s.at ? `<a class="st-atlas" href="map.html#map=18.5/${s.at[1].toFixed(5)}/${s.at[0].toFixed(5)}">פתיחת המקום באטלס ←</a>` : ''}
        </article>`).join('')}
      </div>
      <aside class="st-side">
        <figure class="st-photo"><img alt=""><figcaption data-i18n-skip></figcaption></figure>
        <div class="st-map"></div>
      </aside>
    </div>
    <dialog class="st-light"><img alt=""><p data-i18n-skip></p><button type="button" aria-label="סגירה">×</button></dialog>`;

  const map = miniMap(root.querySelector('.st-map'), { zoom: 15.5 });
  const markers = stops.map((s, i) => {
    if (!s.at) return null;
    const el = document.createElement('button'); el.type = 'button'; el.className = 'st-pin'; el.textContent = i + 1; el.title = s.title;
    el.addEventListener('click', () => root.querySelector(`#stop-${i + 1}`).scrollIntoView({ behavior: 'smooth', block: 'start' }));
    return new maplibregl.Marker({ element: el }).setLngLat(s.at).addTo(map);
  });
  const located = stops.filter((s) => s.at).map((s) => s.at);
  map.on('load', () => {
    map.addSource('route', { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: located } } });
    map.addLayer({ id: 'route', type: 'line', source: 'route', paint: { 'line-color': '#0e6b87', 'line-width': 2.5, 'line-dasharray': [2, 1.5], 'line-opacity': 0.7 } });
  });

  const photo = root.querySelector('.st-photo img'), caption = root.querySelector('.st-photo figcaption');
  let active = -1;
  function show(i) {
    if (i === active) return;
    active = i;
    const s = stops[i], p = s.main || s.photos[0];
    if (p) { photo.src = `${p.src}?w=1400`; caption.textContent = p.caption; }
    root.querySelectorAll('.st-step').forEach((e, k) => e.classList.toggle('is-on', k === i));
    root.querySelectorAll('.st-dots a').forEach((e, k) => e.classList.toggle('is-on', k === i));
    markers.forEach((m, k) => m?.getElement().classList.toggle('is-on', k === i));
    if (s.at) map.easeTo({ center: s.at, zoom: 17, duration: 900 });
  }
  const steps = [...root.querySelectorAll('.st-step')];
  const onScroll = () => {
    const line = innerHeight * 0.45;
    let k = 0; steps.forEach((e, i) => { if (e.getBoundingClientRect().top < line) k = i; });
    show(k);
  };
  addEventListener('scroll', onScroll, { passive: true, capture: true });
  onScroll();

  const light = root.querySelector('.st-light');
  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-src]');
    if (b) { light.querySelector('img').src = b.dataset.src; light.querySelector('p').textContent = b.dataset.cap; light.showModal(); }
    else if (e.target === light || e.target.closest('.st-light button')) light.close();
  });
} catch (e) {
  console.warn(e);
  root.innerHTML = '<p class="own-loading">לא ניתן לטעון את הסיפור כרגע. נסו לרענן את הדף.</p>';
}
