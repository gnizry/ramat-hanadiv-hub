// סייר הגן: כל צמחי גני הזיכרון על מפה, עם קטלוג, תמונות, "לידי", "המסלול שלי" וחידון.
// הנתונים נקראים חי מהשכבות הציבוריות של רמת הנדיב, ולכן עדכון של הגננים מופיע כאן מעצמו.
// נקראים רק שדות בוטניים (בלי יוצר, עורך או הערות).
import { loadConfig } from './config.js';
import { renderLayout } from './layout.js';
import { lang, t } from './i18n.js';
import { esc, getJSON } from './own-common.js';
import { localizeMap } from './basemap-labels.js';
import { GARDEN } from './mapgl-garden.js';
import { createGames } from './garden-games.js';
import { createTrees3d } from './garden-3d.js';
import { icon } from './garden-icons.js';

const { site } = await loadConfig();
renderLayout('apps', site, { footer: false });

const ORG = 'https://services1.arcgis.com/8lB32dT1LAPsoSlg/arcgis/rest/services';
const PLANTS = `${ORG}/Public_View_Ramat_Hanadiv_Memorial_Gardens_PlantCenter_PlantCenter/FeatureServer/0`;
const TAXA = `${ORG}/Taxon_Table_Attachments_PublicView/FeatureServer/0`;
const POINTS = `${ORG}/RHGardensTaxonPointsPublicView/FeatureServer/0`;
const AREAS = `${ORG}/Ramat_Hanadiv_Memorial_Gardens_Distribution_Public/FeatureServer/9`;
const PLACES = `${ORG}/RamatHanadivPlacesNamesPublicView/FeatureServer/0`;
const NAMES = 'TaxonName,TaxonName_Heb,Family,Family_Heb,Life_Form,Life_Form_Heb,Distribution,Distribution_Heb,Web_Ref';

const root = document.getElementById('garden'), body = root.querySelector('.gd-body'), panel = root.querySelector('.gd-panel'), tabs = root.querySelector('.gd-tabs');
const n = (v) => Number(v).toLocaleString('en-US');
const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const keyOf = (s) => clean(s).toLowerCase();
const store = {
  get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
};

// --- קבוצות צורת חיים ואזורי מוצא, מתוך הטקסט החופשי באנגלית ---
const FORMS = [
  ['tree', 'עצים'], ['shrub', 'שיחים'], ['herb', 'עשבוניים ודגניים'], ['bulb', 'בצל ופקעת'],
  ['climber', 'מטפסים'], ['palm', 'דקלים'], ['succulent', 'סוקולנטים'],
];
const formOf = (life, type) => {
  const s = keyOf(life);
  if (/climb|vine/.test(s)) return 'climber';
  if (/palm|cycad/.test(s)) return 'palm';
  if (/geoph|bulb/.test(s)) return 'bulb';
  if (/succulent/.test(s)) return 'succulent';
  if (/^(small )?tree|conifer tree|deciduous tree|evergreen.*tree/.test(s)) return 'tree';
  if (/shrub/.test(s)) return 'shrub';
  if (/herb|grass|annual|fern|perenn/.test(s)) return 'herb';
  return type === 'Tree' ? 'tree' : '';
};
const REGIONS = [
  ['med', 'ישראל והים התיכון', /mediterran|negev|shomron|israel|galil|carmel/], ['africa', 'אפריקה', /africa|madagascar|canary/],
  ['asia', 'אסיה', /asia|china|japan|india|himalaya|yemen|taiwan/], ['europe', 'אירופה', /europe/], ['america', 'אמריקה', /america|mexico|brasil|argentin|uruguay|indies|canada|united states|usa/],
  ['oceania', 'אוסטרליה וניו זילנד', /austral|zealand|guinea|south sea/], ['garden', 'זני תרבות', /cultiv|hybrid|garden|seeds/],
];

// --- טעינה ---
async function all(url, fields, geometry) {
  const out = [];
  for (;;) {
    const q = new URLSearchParams({ where: '1=1', outFields: fields, outSR: '4326', returnGeometry: String(!!geometry), geometryPrecision: '7', resultOffset: out.length, resultRecordCount: 2000, orderByFields: 'OBJECTID', f: 'json' });
    const r = await getJSON(`${url}/query?${q}`);
    out.push(...r.features);
    if (!r.exceededTransferLimit || !r.features.length) return out;
  }
}
async function photos(rows) {
  const r = await getJSON(`${TAXA}/queryAttachments?${new URLSearchParams({ objectIds: rows.map((f) => f.attributes.OBJECTID).join(','), returnMetadata: 'false', f: 'json' })}`);
  const byId = new Map(rows.map((f) => [f.attributes.OBJECTID, keyOf(f.attributes.TaxonName)]));
  return (r.attachmentGroups || []).map((g) => [byId.get(g.parentObjectId), g.attachmentInfos.filter((a) => /^image/.test(a.contentType)).map((a) => `${TAXA}/${g.parentObjectId}/attachments/${a.id}`)]);
}

let species = [], byKey = new Map(), plants = [];
async function loadData() {
  const [pl, taxa, pts] = await Promise.all([
    all(PLANTS, `OBJECTID,Type_Life_Form,Common_Name,${NAMES}`, true),
    all(TAXA, `OBJECTID,Common_Name,Common_Name_Heb,${NAMES}`),
    all(POINTS, `OBJECTID,Type_Life_Form,Common_Name,Common_Name_Heb,Description_Heb,Description_Eng,Description_Arb,Main_Img_URL,${NAMES}`, true),
  ]);
  const add = (a) => {
    const k = keyOf(a.TaxonName);
    if (!k) return null;
    if (!byKey.has(k)) byKey.set(k, { k, latin: clean(a.TaxonName), spots: [], photos: [], a: {} });
    const s = byKey.get(k);
    Object.entries(a).forEach(([f, v]) => { if (clean(v) && !s.a[f]) s.a[f] = f.startsWith('Description') ? String(v).trim() : clean(v); });
    return s;
  };
  pts.forEach((f) => { const s = add(f.attributes); if (s && f.geometry) s.centre = [f.geometry.x, f.geometry.y]; });
  taxa.forEach((f) => add(f.attributes));
  pl.forEach((f) => { const s = add(f.attributes); if (s && f.geometry) s.spots.push([f.geometry.x, f.geometry.y]); });
  (await photos(taxa)).forEach(([k, urls]) => byKey.get(k)?.photos.push(...urls));
  byKey.forEach((s) => {
    if (!s.spots.length && s.centre) s.spots.push(s.centre);
    if (!s.photos.length && s.a.Main_Img_URL) s.photos.push(s.a.Main_Img_URL);
    const a = s.a;
    const heb = a.TaxonName_Heb, common = lang === 'he' ? a.Common_Name_Heb : a.Common_Name;
    s.name = lang === 'he' ? heb || s.latin : lang === 'en' ? common || s.latin : s.latin;
    s.sub = s.name === s.latin ? common || '' : s.latin;
    s.family = (lang === 'he' && a.Family_Heb) || a.Family || '';
    s.life = (lang === 'he' && a.Life_Form_Heb) || a.Life_Form || '';
    s.origin = (lang === 'he' && a.Distribution_Heb) || a.Distribution || '';
    s.form = formOf(a.Life_Form, a.Type_Life_Form);
    s.regions = REGIONS.filter((r) => r[2].test(keyOf(a.Distribution))).map((r) => r[0]);
    s.text = (lang === 'he' ? a.Description_Heb : lang === 'ar' ? a.Description_Arb : a.Description_Eng) || '';
    s.search = [heb, a.Common_Name_Heb, a.Common_Name, s.latin, a.Family, a.Family_Heb].filter(Boolean).join(' ').toLowerCase();
  });
  species = [...byKey.values()].filter((s) => s.spots.length).sort((x, y) => !!y.photos.length - !!x.photos.length || y.spots.length - x.spots.length);
  plants = species.flatMap((s) => s.spots.map((c) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: c }, properties: { k: s.k, f: s.form } })));
}

// --- מפה ---
const HOME = [[34.941, 32.5515], [34.950, 32.5575]];
const map = new maplibregl.Map({ container: 'gd-map', style: 'https://tiles.openfreemap.org/styles/liberty', bounds: HOME, maxZoom: 21, attributionControl: { compact: true } });
map.addControl(new maplibregl.NavigationControl({ showCompass: true }), 'top-left');
const locate = new maplibregl.GeolocateControl({ positionOptions: { enableHighAccuracy: true }, trackUserLocation: true, showUserHeading: true });
map.addControl(locate, 'top-left');
const styled = new Promise((r) => map.once('style.load', r));
let me = null;
const COLORS = { tree: '#2f7d4a', shrub: '#7a9a2e', herb: '#c99a1d', bulb: '#c4498a', climber: '#3a8f8a', palm: '#a0642c', succulent: '#5b7fb5' };
const colorExpr = ['match', ['get', 'f'], ...Object.entries(COLORS).flat(), '#6b7c74'];
const fc = (features) => ({ type: 'FeatureCollection', features });

async function setupMap() {
  await styled;
  localizeMap(map);
  const firstLabel = map.getStyle().layers.find((l) => l.type === 'symbol')?.id;
  map.addSource('ortho', { type: 'raster', tiles: ['https://tiles.arcgis.com/tiles/8lB32dT1LAPsoSlg/arcgis/rest/services/RHOrtho2025/MapServer/tile/{z}/{y}/{x}'], tileSize: 256, minzoom: 12, maxzoom: 20, attribution: 'אורתופוטו: רמת הנדיב' });
  map.addLayer({ id: 'ortho', type: 'raster', source: 'ortho', layout: { visibility: 'none' } }, firstLabel);
  const geo = (url, fields) => `${url}/query?${new URLSearchParams({ where: '1=1', outFields: fields, outSR: '4326', geometryPrecision: '6', f: 'geojson' })}`;
  map.addSource('areas', { type: 'geojson', data: geo(AREAS, 'AreaType') });
  map.addLayer({ id: 'areas', type: 'fill', source: 'areas', paint: { 'fill-color': ['match', ['get', 'AreaType'], ...Object.entries(GARDEN).flatMap(([k, v]) => [k, v.base]), '#e6e3d6'], 'fill-opacity': 0.92, 'fill-outline-color': 'rgba(90,110,80,.35)' } });
  map.addSource('plants', { type: 'geojson', data: fc(plants) });
  map.addLayer({ id: 'plants-pt', type: 'circle', source: 'plants', paint: { 'circle-color': colorExpr, 'circle-radius': ['interpolate', ['linear'], ['zoom'], 15, 1.5, 18, 4, 21, 9], 'circle-stroke-color': '#fff', 'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 16, 0, 18, 1] } });
  map.addSource('sel', { type: 'geojson', data: fc([]) });
  map.addLayer({ id: 'sel-halo', type: 'circle', source: 'sel', paint: { 'circle-color': '#ffd400', 'circle-opacity': 0.45, 'circle-radius': ['interpolate', ['linear'], ['zoom'], 14, 8, 19, 18] } });
  map.addLayer({ id: 'sel', type: 'circle', source: 'sel', paint: { 'circle-color': '#d0312d', 'circle-radius': ['interpolate', ['linear'], ['zoom'], 14, 4, 19, 8], 'circle-stroke-color': '#fff', 'circle-stroke-width': 2 } });
  getJSON(geo(PLACES, lang === 'he' ? 'LabelHeb' : 'LabelEng')).then((d) => {
    map.addSource('places', { type: 'geojson', data: d });
    map.addLayer({ id: 'places', type: 'symbol', source: 'places', minzoom: 15.5, layout: { 'text-field': ['get', lang === 'he' ? 'LabelHeb' : 'LabelEng'], 'text-font': ['Noto Sans Bold'], 'text-size': 12 }, paint: { 'text-color': '#1d3b2c', 'text-halo-color': '#fff', 'text-halo-width': 1.6 } });
  }).catch(() => {});
  map.on('click', (e) => {
    const box = [[e.point.x - 10, e.point.y - 10], [e.point.x + 10, e.point.y + 10]];
    if (games?.mapClick(e)) return;
    const tree = trees3d?.pick(e.point);
    if (tree) { show(tree, false); return; }
    const hit = map.queryRenderedFeatures(box, { layers: ['sel', 'plants-pt'] })[0];
    if (hit) show(hit.properties.k, false);
  });
  map.on('mouseenter', 'plants-pt', () => { map.getCanvas().style.cursor = 'pointer'; });
  map.on('mouseleave', 'plants-pt', () => { map.getCanvas().style.cursor = ''; });
}
const phone = () => matchMedia('(max-width: 760px)').matches;
function fit(spots, maxZoom = 19) {
  if (!spots.length) return;
  const b = spots.reduce((acc, c) => acc.extend(c), new maplibregl.LngLatBounds(spots[0], spots[0]));
  map.fitBounds(b, { padding: 50, maxZoom, duration: 700 });
}
function mark(list, zoom = true) {
  if (!map.getSource('sel')) return;
  const spots = list.flatMap((s) => s.spots);
  map.getSource('sel').setData(fc(spots.map((c) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: c }, properties: { k: list.find((s) => s.spots.includes(c)).k } }))));
  map.setPaintProperty('plants-pt', 'circle-opacity', list.length ? 0.25 : 1);
  trees3d?.only(list);
  if (zoom) fit(spots);
}

// --- מרחקים ---
const metres = (a, b) => { const k = Math.cos((a[1] * Math.PI) / 180); return Math.hypot((a[0] - b[0]) * 111320 * k, (a[1] - b[1]) * 110540); };
const nearest = (s, from) => s.spots.reduce((best, c) => { const d = metres(from, c); return d < best.d ? { d, c } : best; }, { d: Infinity, c: s.spots[0] });
const far = (d) => (d < 1000 ? `${Math.round(d / 5) * 5} ${t('מ׳')}` : `${(d / 1000).toFixed(1)} ${t('ק״מ')}`);
locate.on('geolocate', (e) => {
  const first = !me;
  me = [e.coords.longitude, e.coords.latitude];
  if (tab === 'near' && !open && (first || Date.now() - drawn > 8000)) render();
});

// --- רשימה ---
let tab = 'all', open = null, drawn = 0;
const state = { q: '', form: '', region: '', family: '', withText: false, sort: 'photos', limit: 40 };
let mine = store.get('rh.garden.mine', []);
const img = (s, w) => (s.photos[0] ? `<img src="${esc(s.photos[0])}?w=${w}" loading="lazy" alt="">` : `<span class="gd-noimg" style="--c:${COLORS[s.form] || '#6b7c74'}">${icon(s.form || 'herb', 30)}</span>`);
const card = (s, note) => `<li><button type="button" data-sp="${esc(s.k)}">${img(s, 160)}<span><b data-i18n-skip>${esc(s.name)}</b><em data-i18n-skip>${esc(s.sub)}</em><small>${note ?? `${n(s.spots.length)} ${t('בגן')}`}</small></span></button></li>`;

function filtered() {
  const q = state.q.trim().toLowerCase();
  const list = species.filter((s) => (!q || s.search.includes(q)) && (!state.form || s.form === state.form) && (!state.region || s.regions.includes(state.region))
    && (!state.family || s.family === state.family) && (!state.withText || s.text));
  if (state.sort === 'name') list.sort((a, b) => a.name.localeCompare(b.name, lang));
  if (state.sort === 'common') list.sort((a, b) => b.spots.length - a.spots.length);
  if (state.sort === 'rare') list.sort((a, b) => a.spots.length - b.spots.length);
  return list;
}
function results() {
  const list = filtered(), on = state.q || state.form || state.region || state.family || state.withText;
  body.querySelector('.gd-count').textContent = `${n(list.length)} ${t('סוגי צמחים')} · ${n(list.reduce((a, s) => a + s.spots.length, 0))} ${t('צמחים בסך הכול')}`;
  body.querySelector('.gd-clear').hidden = !on;
  body.querySelector('.gd-day').hidden = !!on;
  body.querySelector('.gd-list').innerHTML = list.slice(0, state.limit).map((s) => card(s)).join('');
  body.querySelector('[data-more]').hidden = list.length <= state.limit;
  mark(on ? list : [], !!on);
}
// המסננים הנוספים מקופלים, ונפתחים לבד כשאחד מהם בשימוש
const moreFilters = () => state.more || !!(state.region || state.family || state.withText);
function catalogue() {
  const families = [...new Set(species.map((s) => s.family).filter(Boolean))].sort((a, b) => a.localeCompare(b, lang));
  const withPhoto = species.filter((s) => s.photos.length);
  const day = withPhoto[Math.floor(Date.now() / 864e5) * 37 % withPhoto.length];
  const opt = (v, l, cur, skip) => `<option value="${esc(v)}"${v === cur ? ' selected' : ''}${skip ? ' data-i18n-skip' : ''}>${esc(l)}</option>`;
  body.innerHTML = `<input type="search" class="gd-search" placeholder="חיפוש צמח או משפחה…" aria-label="חיפוש צמח או משפחה" value="${esc(state.q)}">
    <div class="gd-chips">${FORMS.map(([k, label]) => `<button type="button" data-form="${k}" aria-pressed="${state.form === k}" style="--c:${COLORS[k]}">${icon(k, 16)} <span>${label}</span></button>`).join('')}</div>
    <div class="gd-selects">
      <select data-s="sort" aria-label="מיון">${[['photos', 'עם תמונה קודם'], ['common', 'הנפוצים קודם'], ['rare', 'הנדירים קודם'], ['name', 'לפי שם']].map(([k, l]) => opt(k, t(l), state.sort)).join('')}</select>
      <button type="button" class="gd-more" data-filters aria-expanded="${moreFilters()}">עוד מסננים</button>
      <div class="gd-extra"${moreFilters() ? '' : ' hidden'}>
      <select data-s="region" aria-label="מוצא">${opt('', t('כל אזורי המוצא'), state.region)}${REGIONS.map(([k, l]) => opt(k, t(l), state.region)).join('')}</select>
      <select data-s="family" aria-label="משפחה">${opt('', t('כל המשפחות'), state.family)}${families.map((f) => opt(f, f, state.family, true)).join('')}</select>
      <label><input type="checkbox" data-text${state.withText ? ' checked' : ''}> <span>עם סיפור על הצמח</span></label>
      </div>
    </div>
    ${day ? `<button type="button" class="gd-day" data-sp="${esc(day.k)}">${img(day, 600)}<span><small>הצמח של היום</small><b data-i18n-skip>${esc(day.name)}</b></span></button>` : ''}
    <p class="gd-row"><span class="gd-count"></span><button type="button" class="gd-clear">ניקוי הסינון</button></p>
    <ul class="gd-list"></ul><button type="button" class="gd-btn" data-more>הצגת עוד</button>`;
  results();
}
function near() {
  if (!me) {
    body.innerHTML = `<div class="gd-intro"><p>כאן יופיעו הצמחים הקרובים אליכם בזמן הטיול בגן.</p><button type="button" class="gd-btn is-main" data-locate>הפעלת המיקום שלי</button><p class="gd-note">המיקום נשאר במכשיר שלכם ולא נשלח לשום מקום.</p></div>`;
    mark([], false);
    return;
  }
  const list = species.map((s) => ({ s, ...nearest(s, me) })).sort((a, b) => a.d - b.d);
  if (list[0].d > 1500) { body.innerHTML = `<div class="gd-intro"><p>אתם רחוקים מהגנים (${far(list[0].d)}). כשתגיעו, יופיעו כאן הצמחים שלידכם.</p></div>`; return; }
  body.innerHTML = `<p class="gd-note">הצמחים הקרובים אליכם עכשיו</p><ul class="gd-list">${list.slice(0, 30).map((x) => card(x.s, far(x.d))).join('')}</ul>`;
  mark([], false);
}
function myList() {
  const list = mine.map((k) => byKey.get(k)).filter(Boolean);
  body.innerHTML = list.length
    ? `<p class="gd-note">הצמחים ששמרתם. כולם מסומנים במפה.</p><ul class="gd-list">${list.map((s) => card(s, me ? far(nearest(s, me).d) : undefined)).join('')}</ul>
       <div class="gd-actions"><button type="button" class="gd-btn" data-share="mine">שיתוף הרשימה</button><button type="button" class="gd-btn" data-empty>ניקוי הרשימה</button></div>`
    : '<div class="gd-intro"><p>עדיין לא שמרתם צמחים. פתחו צמח ולחצו "שמירה לרשימה שלי", ותוכלו לבנות לעצמכם סיור.</p></div>';
  mark(list);
}

// --- כרטיס צמח ---
const actions = (s) => `<div class="gd-actions">
  <button type="button" class="gd-btn is-main" data-show>הצגה במפה</button>
  <button type="button" class="gd-btn" data-fav aria-pressed="${mine.includes(s.k)}">${mine.includes(s.k) ? '★ ' : '☆ '}<span>${mine.includes(s.k) ? 'שמור ברשימה שלי' : 'שמירה לרשימה שלי'}</span></button>
  <button type="button" class="gd-btn" data-go>ניווט לקרוב ביותר</button>
  <button type="button" class="gd-btn" data-share="${esc(s.k)}">שיתוף</button>
  ${s.text && 'speechSynthesis' in window ? `<button type="button" class="gd-btn" data-say>${icon('sound', 16)} <span>הקראה</span></button>` : ''}</div>`;
function links(s) {
  const urls = String(s.a.Web_Ref || '').split(/[|\s]+/).filter((u) => /^https?:\/\//i.test(u));
  return urls.length ? `<p class="gd-links"><span>למידע נוסף:</span> ${urls.slice(0, 4).map((u) => { let host = u; try { host = new URL(u).hostname.replace(/^www\./, ''); } catch {} return `<a href="${esc(u)}" target="_blank" rel="noopener" data-i18n-skip>${esc(host)}</a>`; }).join(' ')}</p>` : '';
}
function detail(s) {
  const facts = [['משפחה', s.family], ['צורת חיים', s.life], ['מוצא', s.origin], ['כמה בגן', n(s.spots.length)]].filter((f) => f[1]);
  if (me) facts.push(['הקרוב אליכם', far(nearest(s, me).d)]);
  const sameFamily = species.filter((x) => x !== s && x.family && x.family === s.family).slice(0, 6);
  body.innerHTML = `<button type="button" class="gd-back" data-back><span>חזרה לרשימה</span></button>
    ${s.photos.length ? `<div class="gd-gallery">${s.photos.map((u, i) => `<button type="button" data-zoom="${esc(u)}"><img src="${esc(u)}?w=700" ${i ? 'loading="lazy"' : ''} alt="${esc(s.name)}"></button>`).join('')}</div>${s.photos.length > 1 ? `<p class="gd-note">${n(s.photos.length)} <span>תמונות. החליקו לצד.</span></p>` : ''}` : ''}
    <h2 data-i18n-skip>${esc(s.name)}</h2><p class="gd-latin" dir="ltr" data-i18n-skip>${esc(s.latin)}</p>
    ${lang === 'he' && s.a.Common_Name_Heb ? `<p class="gd-note"><span>שם נוסף:</span> <span data-i18n-skip>${esc(s.a.Common_Name_Heb)}</span></p>` : ''}
    ${actions(s)}
    <dl class="gd-facts">${facts.map(([k, v]) => `<div><dt>${k}</dt><dd data-i18n-skip>${esc(v)}</dd></div>`).join('')}</dl>
    ${s.text ? `<div class="gd-text" data-i18n-skip>${esc(s.text)}</div>` : ''}
    ${links(s)}
    ${sameFamily.length ? `<h3>עוד מאותה משפחה</h3><ul class="gd-list">${sameFamily.map((x) => card(x)).join('')}</ul>` : ''}`;
}
function show(k, zoom = true) {
  const s = byKey.get(k);
  if (!s) return;
  games?.reset();
  window.speechSynthesis?.cancel();
  open = s;
  detail(s);
  panel.classList.remove('is-low');
  body.scrollTop = 0;
  mark([s], zoom);
  history.replaceState(null, '', `${location.pathname}${location.search}#p=${encodeURIComponent(s.k)}`);
}

// --- משחקים ---
let games = null, trees3d = null;
// חידון: איזה צמח בתמונה?
let game = null;
const shuffle = (a) => a.map((x) => [Math.random(), x]).sort((p, q) => p[0] - q[0]).map((p) => p[1]);
// [מפתח, צבע, שם, תיאור]; המפתח הוא גם שם האייקון ('photo' הוא חידון התמונות)
const GAMES = [['photo', '#1d5c39', 'איזה צמח בתמונה?', 'עשר תמונות, ארבע תשובות'], ['hunt', '#b0621c', 'ציד צמחים', 'שישה צמחים למצוא בגן'],
  ['where', '#c0392b', 'איפה זה גדל?', 'מנחשים על המפה'], ['reveal', '#6a4c93', 'מה מסתתר?', 'חושפים משבצות ומנחשים'],
  ['puzzle', '#1b6ca8', 'פאזל תמונה', 'מרכיבים את הצמח מתשעה חלקים'], ['memory', '#2f8f7a', 'משחק הזיכרון', 'מתאימים תמונה לשם'],
  ['versus', '#9a7b0a', 'מי נפוץ יותר בגן?', 'כמה תשובות ברצף?'], ['odd', '#b8457a', 'מי יוצא דופן?', 'שלושה מאותה משפחה ואחד לא'],
  ['origin', '#2e7d32', 'מאיפה הגעתי?', 'אזור המוצא של הצמח']];
function menu() {
  mark([], false);
  game = null;
  body.innerHTML = `<ul class="gd-games">${GAMES.map(([k, color, title, sub]) => `<li><button type="button" ${k === 'photo' ? 'data-start' : `data-g="${k}"`}><i style="--c:${color}">${icon(k, 28)}</i><span><b>${title}</b><small>${sub}</small></span></button></li>`).join('')}</ul>`;
}
function quiz() {
  mark([], false);
  if (!game) {
    menu();
    return;
  }
  if (game.i >= game.list.length) {
    store.set('rh.garden.best', Math.max(game.score, store.get('rh.garden.best', 0)));
    body.innerHTML = `<button type="button" class="gd-back" data-g="menu"><span>לכל המשחקים</span></button><div class="gd-intro"><h2>${game.score}/${game.list.length}</h2><p>${game.score >= 8 ? 'מצוין, אתם מכירים את הגן!' : 'יפה. עוד סיבוב בגן ותכירו את כולם.'}</p><button type="button" class="gd-btn is-main" data-start>עוד פעם</button><p class="gd-note"><span>השיא שלכם:</span> ${store.get('rh.garden.best', 0)}/10</p></div>`;
    return;
  }
  const s = game.list[game.i];
  const others = shuffle(species.filter((x) => x.name !== s.name && x.form === s.form)).slice(0, 3);
  const options = shuffle([s, ...others]);
  body.innerHTML = `<button type="button" class="gd-back" data-g="menu"><span>לכל המשחקים</span></button><p class="gd-note"><span>שאלה</span> ${game.i + 1}/${game.list.length} · <span>נקודות</span> ${game.score}</p><div class="gd-quiz">${img(s, 700)}</div><h3>איזה צמח בתמונה?</h3>
    <div class="gd-answers">${options.map((o) => `<button type="button" data-answer="${esc(o.k)}" data-i18n-skip>${esc(o.name)}</button>`).join('')}</div><div class="gd-after"></div>`;
}

const TABS = [['all', 'כל הצמחים', catalogue], ['near', 'לידי', near], ['mine', 'הרשימה שלי', myList], ['quiz', 'משחקים', menu]];
function render() {
  open = null; drawn = Date.now(); game = null; games?.reset();
  tabs.querySelectorAll('button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === tab)));
  TABS.find((x) => x[0] === tab)[2]();
}

// --- אירועים ---
tabs.innerHTML = TABS.map(([k, label]) => `<button type="button" role="tab" data-tab="${k}">${label}</button>`).join('');
tabs.addEventListener('click', (e) => {
  const b = e.target.closest('[data-tab]');
  if (!b || !species.length) return;
  tab = b.dataset.tab; panel.classList.remove('is-low'); history.replaceState(null, '', `${location.pathname}${location.search}`); render(); body.scrollTop = 0;
});
// הידית (בנייד): לחיצה או החלקה משנות את גובה הרשימה – נמוך, רגיל, גבוה
const grip = root.querySelector('.gd-grip');
const height = (step) => {
  const levels = ['is-low', '', 'is-high'], now = panel.classList.contains('is-low') ? 0 : panel.classList.contains('is-high') ? 2 : 1;
  const next = step ? Math.max(0, Math.min(2, now + step)) : (now + 1) % 3;
  panel.classList.remove('is-low', 'is-high'); if (levels[next]) panel.classList.add(levels[next]);
  setTimeout(() => map.resize(), 250);
};
let from = null;
grip.addEventListener('pointerdown', (e) => { from = e.clientY; grip.setPointerCapture(e.pointerId); });
grip.addEventListener('pointerup', (e) => { const d = e.clientY - from; from = null; height(Math.abs(d) < 25 ? 0 : d > 0 ? -1 : 1); });
grip.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); height(0); } });

body.addEventListener('input', (e) => {
  if (e.target.matches('.gd-search')) { state.q = e.target.value; state.limit = 40; results(); }
});
body.addEventListener('change', (e) => {
  if (e.target.dataset.s) { state[e.target.dataset.s] = e.target.value; state.limit = 40; results(); }
  if (e.target.matches('[data-text]')) { state.withText = e.target.checked; results(); }
});
body.addEventListener('click', async (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  const d = b.dataset;
  if (d.sp) show(d.sp);
  else if (d.form) { state.form = state.form === d.form ? '' : d.form; body.querySelectorAll('[data-form]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.form === state.form))); state.limit = 40; results(); }
  else if (b.matches('.gd-clear')) { Object.assign(state, { q: '', form: '', region: '', family: '', withText: false, limit: 40 }); catalogue(); fit(species.flatMap((s) => s.spots), 17); }
  else if ('filters' in d) { const box = body.querySelector('.gd-extra'); box.hidden = !box.hidden; state.more = !box.hidden; b.setAttribute('aria-expanded', String(state.more)); }
  else if ('more' in d) { state.limit += 40; results(); }
  else if ('back' in d) { history.replaceState(null, '', `${location.pathname}${location.search}`); window.speechSynthesis?.cancel(); render(); }
  else if ('locate' in d) locate.trigger();
  else if (d.g) games.click(b);
  else if ('show' in d) { panel.classList.add('is-low'); panel.classList.remove('is-high'); setTimeout(() => { map.resize(); fit(open.spots); }, 250); }
  else if ('fav' in d) { mine = mine.includes(open.k) ? mine.filter((k) => k !== open.k) : [...mine, open.k]; store.set('rh.garden.mine', mine); const top = body.scrollTop; detail(open); body.scrollTop = top; }
  else if ('go' in d) { const [x, y] = nearest(open, me || [34.9462, 32.5541]).c; window.open(`https://www.google.com/maps/dir/?api=1&destination=${y},${x}&travelmode=walking`, '_blank', 'noopener'); }
  else if (d.share) share(d.share);
  else if ('say' in d) {
    if (speechSynthesis.speaking) { speechSynthesis.cancel(); return; }
    const u = new SpeechSynthesisUtterance(`${open.name}. ${open.text}`); u.lang = { he: 'he-IL', en: 'en-US', ar: 'ar' }[lang]; speechSynthesis.speak(u);
  }
  else if ('empty' in d) { mine = []; store.set('rh.garden.mine', mine); myList(); }
  else if ('zoom' in d) zoomPhoto(d.zoom);
  else if ('start' in d) { game = { list: shuffle(species.filter((s) => s.photos.length)).slice(0, 10), i: 0, score: 0 }; quiz(); body.scrollTop = 0; }
  else if (d.answer !== undefined && !body.querySelector('.gd-answers .is-right')) {
    const s = game.list[game.i];
    if (d.answer === s.k) game.score++; else b.classList.add('is-wrong');
    body.querySelector(`[data-answer="${CSS.escape(s.k)}"]`).classList.add('is-right');
    body.querySelector('.gd-after').innerHTML = `<div class="gd-actions"><button type="button" class="gd-btn is-main" data-next>הבא</button><button type="button" class="gd-btn" data-peek="${esc(s.k)}">לכרטיס הצמח</button></div>`;
  }
  else if ('next' in d) { game.i++; quiz(); body.scrollTop = 0; }
  else if (d.peek) show(d.peek);
});

async function share(what) {
  const hash = what === 'mine' ? `l=${mine.map(encodeURIComponent).join(',')}` : `p=${encodeURIComponent(what)}`;
  const url = `${location.origin}${location.pathname}#${hash}`;
  try {
    if (navigator.share && phone()) await navigator.share({ title: t('סייר הגן'), url });
    else { await navigator.clipboard.writeText(url); toast('הקישור הועתק'); }
  } catch {}
}
function toast(text) {
  const p = document.createElement('p'); p.className = 'gd-toast'; p.textContent = t(text); document.body.append(p); setTimeout(() => p.remove(), 2200);
}
function zoomPhoto(url) {
  const d = document.createElement('dialog');
  d.className = 'gd-zoom';
  d.innerHTML = `<button type="button" aria-label="סגירה">×</button><img src="${esc(url)}" alt="">`;
  d.addEventListener('click', () => d.close());
  d.addEventListener('close', () => d.remove());
  document.body.append(d);
  d.showModal();
}

// כפתור תצלום אוויר על המפה
const sat = document.createElement('button');
sat.type = 'button'; sat.className = 'gd-sat'; sat.textContent = 'תצלום אוויר'; sat.setAttribute('aria-pressed', 'false');
sat.addEventListener('click', () => {
  const on = sat.getAttribute('aria-pressed') !== 'true';
  sat.setAttribute('aria-pressed', String(on));
  map.setLayoutProperty('ortho', 'visibility', on ? 'visible' : 'none');
  map.setPaintProperty('areas', 'fill-opacity', on ? 0 : 0.92);
});
root.querySelector('.gd-map').append(sat);
// כפתור תלת-ממד: שטח, הטיה ודגמי עצים
const tilt = document.createElement('button');
tilt.type = 'button'; tilt.className = 'gd-3d'; tilt.textContent = 'תלת-ממד'; tilt.setAttribute('aria-pressed', 'false'); tilt.disabled = true;
tilt.addEventListener('click', () => {
  const on = tilt.getAttribute('aria-pressed') !== 'true';
  tilt.setAttribute('aria-pressed', String(on));
  trees3d.set(on);
});
root.querySelector('.gd-map').append(tilt);

try {
  await loadData();
  await setupMap();
  trees3d = createTrees3d(map, species);
  tilt.disabled = false;
  const lower = () => { if (phone()) { panel.classList.add('is-low'); panel.classList.remove('is-high'); setTimeout(() => map.resize(), 250); } };
  games = createGames({ body, map, species, img, n, store, nearest, far, shuffle, mark, fit, menu, regions: REGIONS, lower, getMe: () => me, home: () => map.fitBounds(HOME, { duration: 600 }) });
  const hash = new URLSearchParams(location.hash.slice(1));
  const shared = (hash.get('l') || '').split(',').filter((k) => byKey.has(k));
  if (shared.length) { mine = [...new Set([...mine, ...shared])]; store.set('rh.garden.mine', mine); tab = 'mine'; }
  render();
  if (hash.get('p')) show(hash.get('p'));
} catch (err) {
  body.innerHTML = '<p class="gd-empty">לא הצלחנו לטעון את נתוני הגן. נסו לרענן.</p>';
  console.error(err);
}
