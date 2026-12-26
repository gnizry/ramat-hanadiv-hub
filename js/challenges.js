// אטלס האתגרים הסביבתיים: תחומים, נושאים, מדדים, גרפים ומפה לכל נושא.
// הטקסטים והשכבות ב-config/challenges.json; הסדרות ב-data/challenges.json (tools/build-challenges.py).
import { loadConfig } from './config.js';
import { renderLayout } from './layout.js';
import { lang } from './i18n.js';
import { esc, getJSON, miniMap } from './own-common.js';

const { site } = await loadConfig();
renderLayout('apps', site);
const root = document.getElementById('challenges');
const L = { he: 0, en: 1, ar: 2 }[lang];
const LOCALE = { he: 'he-IL', en: 'en-GB', ar: 'ar-u-nu-latn' }[lang];
const num = (v) => Number(v).toLocaleString(LOCALE, { maximumFractionDigits: Math.abs(v) < 100 ? 1 : 0 });
const pick = (a) => (Array.isArray(a) ? a[L] : a);
const [cfg, data] = await Promise.all(['config/challenges.json', 'data/challenges.json'].map((u) => fetch(u, { cache: 'no-cache' }).then((r) => r.json())));
const theme = Object.fromEntries(cfg.themes.map(([id, title, color]) => [id, { title, color }]));
const STATUS = { full: 'יש נתונים', partial: 'נתונים חלקיים', prep: 'בהכנה' };
const PALETTE = ['#2a6f97', '#e09f3e', '#8fb339', '#a44a3f', '#7a57a8', '#3aa6a0'];
const filter = { theme: '', status: '' };

// --- המספר המרכזי והמגמה ---
function headline(t) {
  const s = data.series[t.series];
  if (!s) return null;
  const v = s.s[0].v;
  const value = t.big === 'sum' || t.big === 'none' ? v.reduce((a, b) => a + (b || 0), 0) : t.big === 'big' ? s.big : s.big ?? v.at(-1);
  let change = null;
  if (s.kind !== 'rank' && !t.big.startsWith('big')) {
    const prev = s.prev ?? v.at(-2);
    if (prev) change = { pct: (100 * (value - prev)) / prev, from: s.x.at(-2) };
  }
  return { value, change, s };
}
function trend(t, h) {
  if (!h?.change) return '';
  const { pct, from } = h.change, up = pct > 0;
  const tone = !t.good || Math.abs(pct) < 1 ? '' : (t.good === 'up') === up ? 'is-good' : 'is-bad';
  return `<span class="ch-trend ${tone}" dir="ltr">${up ? '▲' : '▼'} ${num(Math.abs(pct))}%</span> <span class="ch-from"><span>לעומת</span> <bdi>${esc(from)}</bdi></span>`;
}

// --- גרפים (SVG) ---
const tip = (s) => ` data-tip="${esc(s)}"`;
function spark(s, color) {
  const v = s.s[0].v, W = 120, H = 34;
  if (s.kind === 'rank') { const m = Math.max(...v); return `<svg viewBox="0 0 ${W} ${H}" class="ch-spark" aria-hidden="true">${v.slice(0, 8).map((x, i) => `<rect x="0" y="${i * 4.3}" width="${(W * x) / m}" height="3" rx="1.5" fill="${color}"/>`).join('')}</svg>`; }
  const tot = v.map((_, i) => (s.kind === 'stack' ? s.s.reduce((a, q) => a + (q.v[i] || 0), 0) : v[i] || 0));
  const max = Math.max(...tot, 1e-9), min = s.kind === 'line' ? Math.min(...tot) * 0.8 : 0;
  const y = (x) => H - 2 - ((x - min) / (max - min || 1)) * (H - 5);
  if (s.kind === 'line') return `<svg viewBox="0 0 ${W} ${H}" class="ch-spark" aria-hidden="true"><polyline points="${tot.map((x, i) => `${(i * W) / (tot.length - 1 || 1)},${y(x)}`).join(' ')}" fill="none" stroke="${color}" stroke-width="2.5" stroke-linejoin="round"/></svg>`;
  const w = W / tot.length;
  return `<svg viewBox="0 0 ${W} ${H}" class="ch-spark" aria-hidden="true">${tot.map((x, i) => `<rect x="${i * w + 1}" y="${y(x)}" width="${Math.max(1, w - 2)}" height="${H - y(x)}" rx="1.5" fill="${color}" opacity="${i === tot.length - 1 ? 1 : 0.45}"/>`).join('')}</svg>`;
}
function chart(s, color, COLORS = PALETTE) {
  const names = s.s.map((q) => pick(q.n));
  const legend = s.s.length > 1 ? `<ul class="ch-legend">${names.map((n, i) => `<li><i style="background:${COLORS[i]}"></i><span data-i18n-skip>${esc(n)}</span></li>`).join('')}</ul>` : `<p class="ch-unit" data-i18n-skip>${esc(names[0])}</p>`;
  if (s.kind === 'rank') {
    const v = s.s[0].v, max = Math.max(...v);
    return `${legend}<ul class="ch-rank">${s.x.map((x, i) => `<li><span data-i18n-skip>${esc(pick(x))}</span><i><em style="width:${(100 * v[i]) / max}%;background:${color}"></em></i><b>${num(v[i])}</b></li>`).join('')}</ul>`;
  }
  const narrow = matchMedia('(max-width: 600px)').matches;
  const W = narrow ? 380 : 760, H = 300, left = 36, bottom = 28, n = s.x.length;
  const sums = s.x.map((_, i) => (s.kind === 'stack' ? s.s.reduce((a, q) => a + (q.v[i] || 0), 0) : Math.max(...s.s.map((q) => q.v[i] || 0))));
  const step = 10 ** Math.floor(Math.log10(Math.max(...sums) || 1));
  const max = Math.ceil(Math.max(...sums, 1e-9) / (step / 2)) * (step / 2);
  const y = (v) => H - bottom - (v / max) * (H - bottom - 14), band = (W - left - 6) / n, x = (i) => left + (i + 0.5) * band;
  const every = Math.ceil(n / (narrow ? 6 : 14));
  const axis = [0, 0.25, 0.5, 0.75, 1].map((f) => `<line x1="${left}" x2="${W}" y1="${y(max * f)}" y2="${y(max * f)}" class="ch-grid"/><text x="${left - 5}" y="${y(max * f) + 4}" text-anchor="end">${num(max * f)}</text>`).join('')
    + s.x.map((v, i) => ((n - 1 - i) % every ? '' : `<text x="${x(i)}" y="${H - 8}" text-anchor="middle">${esc(v)}</text>`)).join('');
  let marks = '';
  if (s.kind === 'line') marks = s.s.map((q, k) => `<polyline points="${q.v.map((v, i) => (v === null ? '' : `${x(i)},${y(v)}`)).join(' ')}" fill="none" stroke="${COLORS[k]}" stroke-width="3" stroke-linejoin="round"/>${q.v.map((v, i) => (v === null ? '' : `<circle cx="${x(i)}" cy="${y(v)}" r="5" fill="${COLORS[k]}" stroke="#fff" stroke-width="2"${tip(`${s.x[i]} · ${names[k]}: ${num(v)}`)}/>`)).join('')}`).join('');
  else {
    const w = Math.min(46, band * 0.72);
    marks = s.x.map((label, i) => { let base = 0; return s.s.map((q, k) => { const v = q.v[i] || 0, top = base + v, r = `<rect x="${x(i) - w / 2}" y="${y(top)}" width="${w}" height="${Math.max(0, y(base) - y(top) - 1)}" rx="3" fill="${s.s.length > 1 ? COLORS[k] : color}"${tip(`${label} · ${names[k]}: ${num(v)}`)}/>`; base = top; return r; }).join(''); }).join('');
  }
  const mean = s.mean ? `<line x1="${left}" x2="${W}" y1="${y(s.mean)}" y2="${y(s.mean)}" stroke="#c0392b" stroke-dasharray="6 4" stroke-width="2"${tip(`${num(s.mean)}`)}/>` : '';
  return `${legend}<svg viewBox="0 0 ${W} ${H}" class="ch-chart" direction="ltr" role="img">${axis}${marks}${mean}</svg>${s.mean ? `<p class="ch-note"><span>הקו האדום הוא הממוצע:</span> ${num(s.mean)}</p>` : ''}`;
}

// --- מסך הבית ---
const card = (t) => {
  const h = headline(t), color = theme[t.theme].color;
  return `<button type="button" class="ch-card is-${t.status}" data-topic="${t.id}" style="--c:${color}">
    <span class="ch-badge">${STATUS[t.status]}</span><b data-i18n-skip>${esc(pick(t.title))}</b>
    ${h ? `<span class="ch-value">${num(h.value)}</span><small data-i18n-skip>${esc(pick(t.unit))}</small><span class="ch-row">${trend(t, h)}</span>${spark(h.s, color)}`
      : `<p data-i18n-skip>${esc(pick(t.text).split('. ')[0])}.</p>`}</button>`;
};
function home() {
  const list = cfg.indicators.filter((t) => (!filter.theme || t.theme === filter.theme) && (!filter.status || t.status === filter.status));
  const count = (k) => cfg.indicators.filter((t) => t.status === k).length;
  root.innerHTML = `<section class="ch-hero"><h1>אטלס האתגרים הסביבתיים</h1>
      <p>שינוי אקלים, עיור והשפעת האדם מאתגרים את שימור הנוף, הטבע והמורשת. כאן מוצגים האתגרים של רמת הנדיב, הנתונים שנאספו עליהם ומה עוד חסר.</p>
      <div class="ch-status">${Object.entries(STATUS).map(([k, label]) => `<button type="button" data-status="${k}" aria-pressed="${filter.status === k}" class="is-${k}"><b>${count(k)}</b> <span>${label}</span></button>`).join('')}</div></section>
    <nav class="ch-themes"><button type="button" data-theme="" aria-pressed="${!filter.theme}">כל התחומים</button>${cfg.themes.map(([id, title, color]) => `<button type="button" data-theme="${id}" aria-pressed="${filter.theme === id}" style="--c:${color}" data-i18n-skip>${esc(pick(title))}</button>`).join('')}</nav>
    ${cfg.themes.map(([id, title, color]) => { const items = list.filter((t) => t.theme === id); return items.length ? `<section class="ch-theme" style="--c:${color}"><h2 data-i18n-skip>${esc(pick(title))}</h2><div class="ch-grid-cards">${items.map(card).join('')}</div></section>` : ''; }).join('')}`;
}

// --- עמוד נושא ---
let map = null;
function topic(t) {
  const h = headline(t), color = theme[t.theme].color, all = cfg.indicators, i = all.indexOf(t);
  const nb = (k, cls) => `<button type="button" class="${cls}" data-topic="${all[(i + k + all.length) % all.length].id}"><span data-i18n-skip>${esc(pick(all[(i + k + all.length) % all.length].title))}</span></button>`;
  root.innerHTML = `<article class="ch-topic" style="--c:${color}">
    <button type="button" class="ch-back" data-home>כל הנושאים</button>
    <header><span class="ch-theme-name" data-i18n-skip>${esc(pick(theme[t.theme].title))}</span><h1 data-i18n-skip>${esc(pick(t.title))}</h1><span class="ch-badge is-${t.status}">${STATUS[t.status]}</span></header>
    ${h ? `<div class="ch-kpi"><span class="ch-value">${num(h.value)}</span><span><span data-i18n-skip>${esc(pick(t.unit))}</span><br>${trend(t, h)}</span></div>` : ''}
    <p class="ch-text" data-i18n-skip>${esc(pick(t.text))}</p>
    ${h ? `<section class="ch-box">${chart(h.s, color, t.colors)}</section>` : ''}
    ${t.missing ? `<section class="ch-missing"><h2>מה עוד חסר</h2><p data-i18n-skip>${esc(pick(t.missing))}</p></section>` : ''}
    ${t.map ? '<section class="ch-box"><h2>איפה?</h2><ul class="ch-legend" data-map-legend></ul><div class="ch-map"></div></section>' : ''}
    <div class="ch-actions">${t.page ? `<a class="ch-btn" href="${esc(t.page)}">לדשבורד המלא</a>` : ''}</div>
    ${t.links?.length ? `<section class="ch-box"><h2>לקריאה נוספת</h2><ul class="ch-links">${t.links.map(([title, url]) => `<li><a href="${esc(url)}" target="_blank" rel="noopener">${title ? `<bdi data-i18n-skip>${esc(title)}</bdi>` : '<span>עוד באתר רמת הנדיב</span>'}</a></li>`).join('')}</ul></section>` : ''}
    <nav class="ch-next">${nb(-1, 'is-prev')}${nb(1, 'is-next')}</nav></article>`;
  if (t.map) drawMap(t).catch((e) => { console.error(e); root.querySelector('.ch-map').innerHTML = '<p class="ch-note">לא הצלחנו לטעון את המפה.</p>'; });
}

// --- מפה ---
const ORG = 'https://services1.arcgis.com/8lB32dT1LAPsoSlg/arcgis/rest/services';
async function features(layer) {
  if (layer.local) {
    const d = await getJSON(`data/${layer.local}.json`);
    const point = (c) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: c }, properties: {} });
    if (layer.local === 'herb') return d.plots.map((p) => ({ type: 'Feature', geometry: { type: 'Polygon', coordinates: p.rings.map((r) => r) }, properties: {} }));
    if (layer.local === 'birds') {
      const ids = layer.species && new Set(d.species.map((s, i) => (s[1].includes(layer.species) ? i : -1)));
      return d.obs.filter((o) => !ids || ids.has(o[2])).map((o) => point([o[3], o[4]]));
    }
    const k = layer.species ? d.dicts[0].indexOf(layer.species) : -1;
    return d.rows.filter((r) => (k < 0 || r[1] === k) && r.at(-1)).map((r) => point(r.at(-1)));
  }
  const url = layer.svc ? `${ORG}/${layer.svc}/FeatureServer/${layer.layer}` : `${(await getJSON(`https://www.arcgis.com/sharing/rest/content/items/${layer.item}?f=json`)).url}/${layer.layer}`;
  const out = [];
  for (;;) {
    const q = new URLSearchParams({ where: layer.where || '1=1', outFields: layer.by?.field || '', outSR: '4326', geometryPrecision: '6', resultOffset: out.length, resultRecordCount: 2000, f: 'geojson' });
    const g = await getJSON(`${url}/query?${q}`);
    out.push(...g.features);
    if (!(g.exceededTransferLimit || g.properties?.exceededTransferLimit) || !g.features.length) return out;
  }
}
async function drawMap(t) {
  map?.remove();
  const box = root.querySelector('.ch-map');
  const m = (map = miniMap(box, { zoom: 13 }));
  const loaded = new Promise((r) => m.once('load', r));
  const sets = await Promise.all(t.map.map(features));
  await loaded;
  if (m !== map) return; // עברו בינתיים לנושא אחר
  const bounds = new maplibregl.LngLatBounds();
  t.map.forEach((layer, i) => {
    const color = layer.by ? ['match', ['to-string', ['get', layer.by.field]], ...layer.by.values.flatMap(([v, c]) => [v, c]), '#888'] : layer.color || theme[t.theme].color;
    m.addSource(`s${i}`, { type: 'geojson', data: { type: 'FeatureCollection', features: sets[i] } });
    m.addLayer({ id: `f${i}`, type: 'fill', source: `s${i}`, filter: ['==', ['geometry-type'], 'Polygon'], paint: { 'fill-color': color, 'fill-opacity': 0.55, 'fill-outline-color': '#333' } });
    m.addLayer({ id: `l${i}`, type: 'line', source: `s${i}`, filter: ['!=', ['geometry-type'], 'Point'], paint: { 'line-color': color, 'line-width': 2.5 } });
    m.addLayer({ id: `p${i}`, type: 'circle', source: `s${i}`, filter: ['==', ['geometry-type'], 'Point'], paint: { 'circle-color': color, 'circle-radius': ['interpolate', ['linear'], ['zoom'], 12, 2.5, 17, 7], 'circle-stroke-color': '#fff', 'circle-stroke-width': 0.8 } });
    const walk = (c) => (typeof c[0] === 'number' ? bounds.extend(c) : c.forEach(walk));
    sets[i].forEach((f) => f.geometry?.coordinates && walk(f.geometry.coordinates));
  });
  if (!bounds.isEmpty()) m.fitBounds(bounds, { padding: 30, maxZoom: 16, duration: 0 });
  root.querySelector('[data-map-legend]').innerHTML = t.map.flatMap((l) => (l.by ? l.by.values.map(([, c, names]) => `<li><i style="background:${c}"></i><span data-i18n-skip>${esc(names.split('|')[L])}</span></li>`) : [])).join('');
}

// --- ניווט: הכתובת שומרת את הנושא (#t=id), כדי שאפשר לשתף ולחזור אחורה ---
let homeScroll = 0;
function render() {
  const t = cfg.indicators.find((x) => x.id === new URLSearchParams(location.hash.slice(1)).get('t'));
  map?.remove(); map = null;
  if (t) { topic(t); window.scrollTo(0, 0); } else { home(); window.scrollTo(0, homeScroll); }
}
root.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.topic) { if (!location.hash) homeScroll = window.scrollY; location.hash = `t=${b.dataset.topic}`; }
  else if ('home' in b.dataset) location.hash = '';
  else if ('theme' in b.dataset) { filter.theme = b.dataset.theme; home(); }
  else if (b.dataset.status) { filter.status = filter.status === b.dataset.status ? '' : b.dataset.status; home(); }
});
window.addEventListener('hashchange', render);
const tipBox = document.body.appendChild(Object.assign(document.createElement('div'), { className: 'ch-tip', hidden: true }));
root.addEventListener('pointermove', (e) => {
  const el = e.target.closest('[data-tip]');
  tipBox.hidden = !el;
  if (el) { tipBox.textContent = el.dataset.tip; tipBox.style.left = `${Math.min(e.clientX + 12, innerWidth - tipBox.offsetWidth - 8)}px`; tipBox.style.top = `${e.clientY - 34}px`; }
});
render();
