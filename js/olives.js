// אפליקציית עצי הזית (olives.html): אוסף הזיתים ברמת הנדיב ועצי האם העתיקים שמהם נלקחו הייחורים.
// הנתונים: data/olives.json (tools/build-olives.py). שדות הערות ובעל העץ לא נקראים.
import { loadConfig } from './config.js';
import { renderLayout } from './layout.js';
import { lang, t } from './i18n.js';
import { esc, getJSON, miniMap, backLink } from './own-common.js';
import { placeMap } from './place-map.js';
import { columns, treemap, heat, stacked, scatter, legend } from './charts.js';
import { shell, kpiCard, checks } from './dash-shell.js';
import { dataPanel } from './data-panel.js';

const { site } = await loadConfig();
renderLayout('apps', site);
const root = document.getElementById('olives');
const ORIG = 'https://services1.arcgis.com/8lB32dT1LAPsoSlg/arcgis/rest/services/OliveOriginTreesITM/FeatureServer/1';
const ORTHO = 'https://tiles.arcgis.com/tiles/8lB32dT1LAPsoSlg/arcgis/rest/services/OliveCollectionOrthomosaic150519/MapServer/tile/{z}/{y}/{x}';
const num = (v, d = 0) => (v === null || v === undefined || Number.isNaN(v) ? '–' : Number(v).toLocaleString('en-US', { maximumFractionDigits: d }));
const pct = (v) => (v === null || v === undefined ? '–' : `${num(v * 100)}%`);
const avg = (l) => { const k = l.filter((v) => v !== null && v !== undefined); return k.length ? k.reduce((s, v) => s + v, 0) / k.length : null; };
const COLORS = ['#2a78d6', '#eb6834', '#1baf7a', '#eda100', '#e87ba4', '#4a3aa7', '#008300', '#e34948'];
const OTHER = '#8a9a5b', UNKNOWN = '#c9d0c2';

try {
  const D = await getJSON('data/olives.json');
  const name = (code) => (code ? (lang === 'he' ? D.names[code]?.he || D.names[code]?.en : D.names[code]?.en || D.names[code]?.he) || code : t('מקור לא ידוע'));
  const count = (list, key) => [...list.reduce((m, x) => m.set(x[key], (m.get(x[key]) || 0) + 1), new Map())].sort((a, b) => b[1] - a[1]);
  const ranked = count(D.trees.filter((x) => x.o), 'o').map(([k]) => k);
  const color = (code) => (!code ? UNKNOWN : ranked.indexOf(code) >= 0 && ranked.indexOf(code) < COLORS.length ? COLORS[ranked.indexOf(code)] : OTHER);
  const sites = [...new Set(D.mothers.map((m) => m.o))].map((o) => {
    const list = D.mothers.filter((m) => m.o === o);
    return { o, list, xy: [avg(list.map((m) => m.xy[0])), avg(list.map((m) => m.xy[1]))], alt: avg(list.map((m) => m.alt)), girth: avg(list.map((m) => m.girth)), max: Math.max(...list.map((m) => m.girth || 0)), fly: avg(list.map((m) => m.fly)), spot: avg(list.map((m) => m.spot)), kids: D.trees.filter((x) => x.o === o).length };
  }).sort((a, b) => name(a.o).localeCompare(name(b.o), lang));

  const state = { view: 'overview', origin: '', orchard: '', site: sites.find((s) => s.o === 'DIH')?.o || sites[0].o };
  const trees = () => D.trees.filter((x) => (!state.origin || x.o === state.origin) && (!state.orchard || x.r === state.orchard));
  const card = (title, body, { note = '' } = {}) => `<section class="db-card"><header><h2>${title}</h2></header>${note ? `<p class="db-note">${note}</p>` : ''}${body || `<p class="db-empty">${t('אין נתונים בסינון הזה')}</p>`}</section>`;
  // פסים אופקיים: שם, אורך לפי הערך, ומספר. לחיצה מסננת
  const hbars = (items, attr) => { const max = Math.max(...items.map((i) => i.value), 0.0001); return `<div class="ol-bars">${items.map((i) => `<button type="button" ${attr ? `${attr}="${esc(i.key)}"` : 'tabindex="-1"'}><span data-i18n-skip>${esc(i.label)}</span><i><b style="width:${(100 * i.value) / max}%;background:${i.color || '#5f7d2a'}"></b></i><em>${i.text ?? num(i.value)}</em></button>`).join('')}</div>`; };

  function overview() {
    const list = trees(), known = list.filter((x) => x.o), years = list.map((x) => x.y).filter(Boolean);
    const oldest = D.mothers.reduce((a, b) => ((b.girth || 0) > (a.girth || 0) ? b : a));
    return `<div class="db-kpis">
        ${kpiCard(t('עצים באוסף'), num(list.length))}
        ${kpiCard(t('עצים שמקורם ידוע'), num(known.length), { sub: `${num((100 * known.length) / (list.length || 1))}%` })}
        ${kpiCard(t('מקורות שונים'), num(new Set(known.map((x) => x.o)).size))}
        ${kpiCard(t('עצי אם שנסקרו'), num(D.mothers.length), { sub: `${num(sites.length)} ${t('אתרים')}` })}
        ${kpiCard(t('ההיקף הגדול ביותר'), `${num(oldest.girth / 100, 1)} ${t('מ׳')}`, { sub: esc(name(oldest.o)) })}
        ${kpiCard(t('שנות נטיעה'), years.length ? `<bdi dir="ltr">${Math.min(...years)}–${Math.max(...years)}</bdi>` : '–')}
      </div>
      <section class="db-card ol-intro"><p>${t('באוסף הזיתים נשתלים צאצאים של עצי זית עתיקים מכל הארץ, כדי לשמור על המגוון הגנטי שלהם ולבדוק איך הם מתנהגים באותם תנאים.')}</p>
        <ol><li><b>${t('עץ אם עתיק')}</b><span>${t('עץ ותיק שנבחר באתר בארץ, נמדד ונבדקו בו מזיקים ומחלות.')}</span></li><li><b>${t('ייחור')}</b><span>${t('ענף מעץ האם שמשריש ונשאר זהה לו מבחינה גנטית.')}</span></li><li><b>${t('אוסף ברמת הנדיב')}</b><span>${t('הצאצאים ניטעים זה לצד זה ואפשר להשוות ביניהם.')}</span></li></ol></section>
      <div class="db-grid">
        ${card(t('מקורות העצים באוסף'), hbars(count(known, 'o').slice(0, 14).map(([o, v]) => ({ key: o, label: name(o), value: v, color: color(o) })), 'data-origin'), { note: t('לחיצה על מקור מסננת את כל האפליקציה.') })}
        ${card(t('החלקות בפארק'), hbars(count(list.filter((x) => x.r), 'r').slice(0, 14).map(([r, v]) => ({ key: r, label: r, value: v })), 'data-orchard'))}
      </div>`;
  }

  // --- עצי האם ---
  function mothersPage() {
    const s = sites.find((x) => x.o === state.site) || sites[0];
    const all = { girth: avg(D.mothers.map((m) => m.girth)), fly: avg(D.mothers.map((m) => m.fly)), spot: avg(D.mothers.map((m) => m.spot)) };
    const fact = (label, value, base) => `<div><dt>${label}</dt><dd>${value}</dd><small><span>${t('ממוצע ארצי')}</span> ${base}</small></div>`;
    return `<section class="db-card"><header><h2 data-i18n-skip>${esc(name(s.o))}</h2><div class="ok-pick">${s.kids ? `<button type="button" class="db-btn" data-kids="${s.o}">${t('הצאצאים בפארק')} (${s.kids})</button>` : ''}</div></header>
        <dl class="ok-facts">${fact(t('היקף גזע ממוצע'), `${num(s.girth)} ${t('ס"מ')}`, num(all.girth))}${fact(t('זבוב הזית (נגיעות בפרי)'), pct(s.fly), pct(all.fly))}${fact(t('עין הטווס (עלים נגועים)'), pct(s.spot), pct(all.spot))}<div><dt>${t('גובה מעל פני הים')}</dt><dd>${num(s.alt)} ${t('מ׳')}</dd></div></dl>
        <figure class="ol-site-photo" data-site-photo></figure>
        <div class="ol-trees" data-mothers>${s.list.sort((a, b) => a.n - b.n).map((m) => `<figure data-oid="${m.oid}"><figcaption><b><span>${t('עץ')}</span> ${m.n}</b><small>${t('היקף')} ${num(m.girth)} ${t('ס"מ')}</small><small>${t('זבוב')} ${pct(m.fly)} · ${t('עין הטווס')} ${pct(m.spot)}</small></figcaption></figure>`).join('')}</div></section>`;
  }
  async function photos() {
    const host = root.querySelector('[data-mothers]');
    if (!host) return;
    try {
      const ids = [...host.children].map((f) => f.dataset.oid);
      const groups = (await getJSON(`${ORIG}/queryAttachments?${new URLSearchParams({ objectIds: ids.join(','), f: 'json' })}`)).attachmentGroups || [];
      // לכל אתר מצורפת אותה תמונה לכל העצים, ולכן מציגים אותה פעם אחת
      const g = groups.find((x) => x.attachmentInfos[0]), box = root.querySelector('[data-site-photo]');
      if (!g || !box || !host.isConnected) return;
      const url = `${ORIG}/${g.parentObjectId}/attachments/${g.attachmentInfos[0].id}`;
      box.innerHTML = `<a href="${url}" target="_blank" rel="noopener"><img src="${url}?w=1000" alt="${esc(t('עץ אם עתיק'))}"></a>`;
    } catch (e) { console.warn(e); }
  }

  function gallery() {
    const list = trees(), known = list.filter((x) => x.o);
    const top = count(known, 'o').slice(0, 10).map(([o]) => o), orchards = count(known.filter((x) => x.r), 'r').slice(0, 8).map(([r]) => r);
    const years = [...new Set(list.map((x) => x.y).filter(Boolean))].sort();
    const keys = [...top.slice(0, 8).map((o) => ({ label: name(o), color: color(o) })), { label: t('אחר או לא ידוע'), color: UNKNOWN }];
    const byYear = years.map((y) => { const l = list.filter((x) => x.y === y); const v = top.slice(0, 8).map((o) => l.filter((x) => x.o === o).length); return { label: String(y), values: [...v, l.length - v.reduce((a, b) => a + b, 0)] }; });
    const rows = orchards.map((r) => ({ label: r, data: true, cells: top.map((o) => { const v = list.filter((x) => x.r === r && x.o === o).length; return v ? { v, text: v, tip: `${r} · ${name(o)}: ${v}` } : null; }) }));
    const siteBars = (key, fmt, col) => hbars(sites.filter((s) => s[key] !== null).sort((a, b) => b[key] - a[key]).map((s) => ({ key: s.o, label: name(s.o), value: s[key], text: fmt(s[key]), color: col })), 'data-to-site');
    const dots = (ky, col) => scatter(D.mothers.filter((m) => m.alt !== null && m[ky] !== null).map((m, i) => ({ x: m.alt + ((i % 9) - 4) * 2, y: m[ky] * 100, color: col, tip: `${name(m.o)} · ${m.n}: ${num(m.alt)} ${t('מ׳')}, ${pct(m[ky])}` })));
    const vars = count(list.filter((x) => x.v), 'v');
    return `${card(t('שטח לפי מקור'), known.length ? treemap(count(known, 'o').slice(0, 18).map(([o, v]) => ({ label: name(o), value: v, note: num(v), color: color(o) }))) : '')}
      ${card(t('איזה מקור גדל באיזו חלקה'), rows.length && top.length ? heat(rows, top.map(name)) : '')}
      <div class="db-grid">
        ${card(t('נטיעות לפי שנה ומקור'), years.length ? stacked(byYear, keys) : '')}
        ${card(t('זנים שנרשמו'), vars.length ? hbars(vars.map(([v, n]) => ({ key: v, label: v, value: n }))) : '', { note: t('לרוב העצים לא נרשם זן.') })}
        ${card(t('היקף גזע ממוצע לפי אתר (ס"מ)'), siteBars('girth', (v) => num(v), '#7a5a2a'), { note: t('היקף גדול מרמז על עץ ותיק יותר. לחיצה פותחת את עצי האתר.') })}
        ${card(t('זבוב הזית לפי אתר'), siteBars('fly', pct, '#b9722f'))}
        ${card(t('עין הטווס לפי אתר'), siteBars('spot', pct, '#4a3aa7'))}
        ${card(t('זבוב הזית מול גובה'), dots('fly', '#b9722f'), { note: t('ימינה: אתר גבוה יותר. למעלה: יותר פירות נגועים. כל נקודה היא עץ אם.') })}
        ${card(t('עין הטווס מול גובה'), dots('spot', '#4a3aa7'), { note: t('ימינה: אתר גבוה יותר. למעלה: יותר עלים נגועים.') })}
      </div>`;
  }

  // --- מפות ---
  const fc = (features) => ({ type: 'FeatureCollection', features });
  const point = (xy, properties) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: xy }, properties });
  const parkData = () => fc(trees().map((x) => point(x.xy, { color: color(x.o), text: [name(x.o), x.r, x.y, x.v].filter(Boolean).join(' · '), o: x.o })));
  const siteData = () => fc(sites.map((s) => point(s.xy, { o: s.o, color: color(s.o), r: 7 + Math.sqrt(s.kids), label: name(s.o), text: `${name(s.o)} · ${t('עצי אם')}: ${s.list.length} · ${t('צאצאים בפארק')}: ${s.kids}` })));
  const maps = {};
  // קו עדין וקשתי מכל אתר עצי אם אל מרכז הצאצאים שלו באוסף
  const links = () => fc(sites.filter((s) => s.kids).map((s) => {
    const kids = D.trees.filter((x) => x.o === s.o), a = s.xy, b = [avg(kids.map((x) => x.xy[0])), avg(kids.map((x) => x.xy[1]))];
    const mid = [(a[0] + b[0]) / 2 - (b[1] - a[1]) * 0.18, (a[1] + b[1]) / 2 + (b[0] - a[0]) * 0.18];
    const curve = Array.from({ length: 33 }, (_, i) => { const u = i / 32; return [0, 1].map((k) => (1 - u) ** 2 * a[k] + 2 * u * (1 - u) * mid[k] + u ** 2 * b[k]); });
    return { type: 'Feature', geometry: { type: 'LineString', coordinates: curve }, properties: { o: s.o, color: color(s.o), w: 1 + Math.sqrt(s.kids) / 3 } };
  }));
  // האתר הנבחר מודגש, השאר נחלשים; מפת התקריב עוברת לצאצאים שלו
  function markLinks(keepView) {
    const chosen = ['==', ['get', 'o'], state.site];
    if (maps.sites?.getLayer('links')) maps.sites.setPaintProperty('links', 'line-opacity', ['case', chosen, 1, 0.3]);
    if (maps.sites?.getLayer('chosen')) maps.sites.setFilter('chosen', chosen);
    if (maps.sites?.getLayer('labels')) maps.sites.setFilter('labels', ['!=', ['get', 'o'], state.site]); // שלא יופיע פעמיים
    const n = D.trees.filter((x) => x.o === state.site).length;
    nodes.mothers.querySelector('[data-near-title]').textContent = n ? `${t('הצאצאים ברמת הנדיב')}: ${name(state.site)} (${num(n)})` : `${name(state.site)}: ${t('אין צאצאים באוסף')}`;
    const select = nodes.mothers.querySelector('[data-site]'); if (select) select.value = state.site;
    drawNear(keepView);
  }
  // אורתופוטו רק בזום קרוב מאוד (מרחוק מוצגת מפת הרקע הרגילה): כל הפארק, ומעליו תצלום מפורט של אוסף הזיתים
  const ORTHO_ZOOM = 16.5;
  function addOrtho(map) {
    map.addSource('world', { type: 'raster', tiles: ['https://tiles.arcgis.com/tiles/8lB32dT1LAPsoSlg/arcgis/rest/services/RHOrtho2025/MapServer/tile/{z}/{y}/{x}'], tileSize: 256, minzoom: 12, maxzoom: 20 });
    map.addSource('ortho', { type: 'raster', tiles: [ORTHO], tileSize: 256, minzoom: 14, maxzoom: 22, bounds: [34.9405, 32.5465, 34.9430, 32.5490] });
    map.addLayer({ id: 'world', type: 'raster', source: 'world', minzoom: ORTHO_ZOOM });
    map.addLayer({ id: 'ortho', type: 'raster', source: 'ortho', minzoom: ORTHO_ZOOM });
  }
  function drawNear(keepView) {
    const map = maps.near;
    if (!map) {
      const m = (maps.near = miniMap(nodes.mothers.querySelector('[data-near]'), { zoom: 17, maxZoom: 21 }));
      m.on('load', () => {
        addOrtho(m);
        m.addSource('trees', { type: 'geojson', data: fc(D.trees.map((x) => point(x.xy, { o: x.o, color: color(x.o), text: [name(x.o), x.r, x.y, x.v, x.o && !sites.some((s) => s.o === x.o) ? t('אין עצי אם במפה למקור הזה') : ''].filter(Boolean).join(' · ') }))) });
        m.addLayer({ id: 'others', type: 'circle', source: 'trees', paint: { 'circle-color': ['get', 'color'], 'circle-opacity': 0.4, 'circle-radius': ['interpolate', ['linear'], ['zoom'], 15, 2.5, 19, 6], 'circle-stroke-color': '#fff', 'circle-stroke-width': 1, 'circle-stroke-opacity': 0.5 } });
        m.addLayer({ id: 'kids', type: 'circle', source: 'trees', paint: { 'circle-color': ['get', 'color'], 'circle-radius': ['interpolate', ['linear'], ['zoom'], 15, 4, 19, 10], 'circle-stroke-color': '#fff', 'circle-stroke-width': 2 } });
        hover(m, 'kids');
        hover(m, 'others');
        // לחיצה על עץ בפארק: מפת הארץ מסמנת את עץ האם שלו, בלי להזיז את מפת התקריב
        ['kids', 'others'].forEach((layer) => m.on('click', layer, (e) => {
          const o = e.features[0].properties.o;
          if (o === state.site || !sites.some((s) => s.o === o)) return;
          state.site = o; drawSiteCard(); markLinks(true);
        }));
        drawNear();
      });
      return;
    }
    if (!map.getLayer('kids')) return;
    map.resize();
    map.setFilter('kids', ['==', ['get', 'o'], state.site]);
    map.setFilter('others', ['!=', ['get', 'o'], state.site]);
    const kids = D.trees.filter((x) => x.o === state.site), list = kids.length ? kids : D.trees;
    if (!keepView) map.fitBounds(bounds(list.map((x) => x.xy)), { padding: 50, duration: 0, maxZoom: 19.5 });
  }
  function hover(map, layer) {
    const popup = new maplibregl.Popup({ closeButton: false });
    map.on('mousemove', layer, (e) => { map.getCanvas().style.cursor = 'pointer'; popup.setLngLat(e.lngLat).setText(e.features[0].properties.text).addTo(map); });
    map.on('mouseleave', layer, () => { map.getCanvas().style.cursor = ''; popup.remove(); });
    map.on('click', layer, (e) => popup.setLngLat(e.lngLat).setText(e.features[0].properties.text).addTo(map));
  }
  const bounds = (list) => list.reduce((b, c) => b.extend(c), new maplibregl.LngLatBounds(list[0], list[0]));
  function drawPark() {
    const fit = () => { const l = trees(); if (l.length) maps.park.fitBounds(bounds(l.map((x) => x.xy)), { padding: 40, duration: 0, maxZoom: 19 }); };
    if (maps.park) { maps.park.resize(); maps.park.getSource('trees')?.setData(parkData()); if (maps.park.getSource('trees')) fit(); return; }
    const map = (maps.park = miniMap(nodes.park.querySelector('.db-map'), { zoom: 14, maxZoom: 21 }));
    map.on('load', () => {
      addOrtho(map);
      map.addSource('trees', { type: 'geojson', data: parkData() });
      map.addLayer({ id: 'trees', type: 'circle', source: 'trees', paint: { 'circle-color': ['get', 'color'], 'circle-radius': ['interpolate', ['linear'], ['zoom'], 14, 3, 17, 5, 20, 10], 'circle-stroke-color': '#fff', 'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 14, 0.4, 17, 1] } });
      hover(map, 'trees');
      fit();
    });
  }
  function drawSites(key, host, pick) {
    if (maps[key]) { maps[key].resize(); return; }
    const map = (maps[key] = miniMap(host, { center: [35.1, 32.2], zoom: 7 }));
    map.on('load', () => {
      map.addSource('links', { type: 'geojson', data: links() });
      map.addLayer({ id: 'links', type: 'line', source: 'links', layout: { 'line-cap': 'round' }, paint: { 'line-color': ['get', 'color'], 'line-width': ['get', 'w'], 'line-opacity': 0.3 } });
      map.addSource('sites', { type: 'geojson', data: siteData() });
      map.addLayer({ id: 'sites', type: 'circle', source: 'sites', paint: { 'circle-color': ['get', 'color'], 'circle-radius': ['get', 'r'], 'circle-opacity': 0.85, 'circle-stroke-color': '#fff', 'circle-stroke-width': 2 } });
      // שם לכל מקום של עצי אם; כשצפוף, השם עובר לצד אחר, והאתר הנבחר מוצג תמיד
      const label = { 'text-field': ['get', 'label'], 'text-font': ['Noto Sans Bold'], 'text-variable-anchor': ['right', 'left', 'top', 'bottom', 'top-right', 'top-left', 'bottom-right', 'bottom-left'], 'text-radial-offset': 0.9, 'text-justify': 'auto' };
      const halo = { 'text-color': '#1f3d12', 'text-halo-color': '#fff', 'text-halo-width': 2 };
      map.addLayer({ id: 'labels', type: 'symbol', source: 'sites', layout: { ...label, 'text-size': 12, 'text-padding': 1, 'symbol-sort-key': ['-', 0, ['get', 'r']] }, paint: halo });
      map.addLayer({ id: 'chosen', type: 'symbol', source: 'sites', layout: { ...label, 'text-size': 15, 'text-allow-overlap': true }, paint: { ...halo, 'text-color': '#b3261e' } });
      markLinks();
      map.addSource('home', { type: 'geojson', data: fc([point([34.944, 32.553], { text: t('אוסף הזיתים ברמת הנדיב') })]) });
      map.addLayer({ id: 'home', type: 'circle', source: 'home', paint: { 'circle-color': '#fff', 'circle-radius': 7, 'circle-stroke-color': '#2f5d1e', 'circle-stroke-width': 4 } });
      map.fitBounds(bounds(sites.map((s) => s.xy)), { padding: 40, duration: 0 });
      hover(map, 'sites');
      hover(map, 'home');
      map.on('click', 'sites', (e) => pick(e.features[0].properties.o));
    });
  }

  function quality() {
    const all = D.trees;
    return card(t('איכות הנתונים'), checks([
      [t('עצים באוסף'), num(all.length)],
      [t('בלי מקור רשום'), num(all.filter((x) => !x.o).length)],
      [t('בלי שנת נטיעה'), num(all.filter((x) => !x.y).length)],
      [t('בלי חלקה'), num(all.filter((x) => !x.r).length)],
      [t('בלי זן רשום'), num(all.filter((x) => !x.v).length)],
      [t('מקורות בלי עצי אם במפה'), num(ranked.filter((o) => !sites.some((s) => s.o === o)).length)],
      [t('עצי אם שנסקרו'), num(D.mothers.length), t('נגיעות הזבוב ועין הטווס נמדדו בסקר אחד, ואינן מתארות שינוי לאורך השנים.')],
    ])) + `<p class="db-note hb-source"><span>${t('הנתונים עודכנו בתאריך')}</span> <b data-i18n-skip>${new Date(D.updated).toLocaleDateString('he-IL')}</b></p>`;
  }

  // --- מבנה הדף ---
  root.innerHTML = `<section class="page-head">${backLink()}<h1>${t('עצי הזית')}</h1><p>${t('אוסף הזיתים של רמת הנדיב ועצי האם העתיקים מכל הארץ: מאיפה הגיע כל עץ, איפה הוא גדל ומה ידוע על ההורים שלו.')}</p></section><div class="db"></div><div class="db-tip" hidden></div>`;
  const $ = (s) => root.querySelector(s);
  const PAGES = [['overview', 'הסיפור', 'dashboard'], ['gallery', 'גלריית תרשימים', 'pie-chart'], ['mothers', 'עצי האם', 'tree'], ['park', 'איפה בפארק?', 'map'], ['data', 'כל הנתונים', 'table'], ['quality', 'כמה לסמוך?', 'check-shield']];
  const nodes = Object.fromEntries(PAGES.map(([id]) => { const e = document.createElement('div'); e.className = 'hb-over'; return [id, e]; }));
  nodes.mothers.innerHTML = `<section class="db-card"><header><h2>${t('מאיפה הגיעו ואיפה הם גדלים')}</h2><select data-site aria-label="${t('בחירת אתר')}">${sites.map((x) => `<option value="${x.o}"${x.o === state.site ? ' selected' : ''}>${esc(name(x.o))}</option>`).join('')}</select></header><p class="db-note">${t('בוחרים אתר ברשימה או לוחצים עליו במפת הארץ. לצד המפה רואים מקרוב את הצאצאים שלו ברמת הנדיב. ולהיפך: לחיצה על עץ בפארק מסמנת במפת הארץ את המקום שממנו הגיע. עיגול גדול יותר: יותר צאצאים באוסף.')}</p>
    <div class="ol-pair"><figure><figcaption>${t('עצי האם בארץ')}</figcaption><div class="db-map" data-sites></div></figure><figure><figcaption data-near-title></figcaption><div class="db-map" data-near></div></figure></div></section><div data-site-card></div>`;
  nodes.park.innerHTML = `<section class="db-card"><header><h2>${t('עצי האוסף בפארק')}</h2></header><p class="db-note">${t('צבע לפי מקור. מעבר על עץ מציג את פרטיו.')}</p>${legend([...ranked.slice(0, COLORS.length).map((o) => ({ label: name(o), color: color(o) })), { label: t('מקור אחר'), color: OTHER }, { label: t('מקור לא ידוע'), color: UNKNOWN }])}<div class="db-map"></div></section>`;
  const bar = document.createElement('div');
  bar.className = 'mn-bar';
  bar.innerHTML = `<label>${t('מקור')}<select data-k="origin"><option value="">${t('הכול')}</option>${[...ranked].sort((a, b) => name(a).localeCompare(name(b), lang)).map((o) => `<option value="${esc(o)}">${esc(name(o))}</option>`).join('')}</select></label>
    <label>${t('חלקה')}<select data-k="orchard"><option value="">${t('הכול')}</option>${count(D.trees.filter((x) => x.r), 'r').map(([r]) => `<option value="${esc(r)}" data-i18n-skip>${esc(r)}</option>`).join('')}</select></label>
    <button type="button" class="db-btn" data-reset>${t('ניקוי הסינון')}</button>`;
  const show = shell($('.db'), PAGES.map(([id, title, icon]) => ({ id, title: t(title), icon, nodes: [nodes[id]] })), { bar, onNav: (id) => { state.view = id; draw(); scrollTo({ top: 0 }); } });
  const table = dataPanel(nodes.data, {
    columns: [t('מקור'), t('חלקה'), t('שנת נטיעה'), t('זן'), t('מצב')],
    rows: () => trees().map((x) => [name(x.o), x.r, x.y ?? '', x.v, x.s ? t(x.s) : '']),
    name: 'olives', layers: [{ title: 'אוסף הזיתים', key: 'c950e9fca67845fab58163e952931f06' }, { title: 'עצי האם', key: '3759be57a4be4e06a957cbff6d3a7791' }],
  });

  // איפה העצים בפארק, צבועים לפי המקור. לחיצה על עץ מסננת לפי מקורו
  const where = placeMap((o) => { state.origin = state.origin === o ? '' : o; sync(); draw(); });
  function showPlaces() {
    if (state.view === 'data') nodes.data.prepend(where.el); else nodes.overview.querySelector('.db-kpis')?.after(where.el);
    where.update({ title: t('איפה העצים בפארק'), note: t('כל נקודה היא עץ, בצבע לפי המקום שממנו הגיע. לחיצה מסננת לפי המקור, ולחיצה נוספת מבטלת.'),
      points: trees().filter((x) => x.xy).map((x) => ({ at: x.xy, color: color(x.o), r: 4, pick: x.o || '', text: [name(x.o), x.r].filter(Boolean).join(' · ') })),
      key: ranked.slice(0, COLORS.length).map((o) => ({ label: name(o), color: color(o) })) });
  }
  const sync = () => bar.querySelectorAll('select').forEach((s) => { s.value = state[s.dataset.k]; });
  const openSite = (o) => { const here = state.view === 'mothers'; state.site = o; state.view = 'mothers'; drawSiteCard(); draw(); if (!here) scrollTo({ top: 0 }); };
  function drawSiteCard() { nodes.mothers.querySelector('[data-site-card]').innerHTML = mothersPage(); photos(); }
  function draw() {
    if (!PAGES.some(([id]) => id === state.view)) state.view = 'overview';
    show(state.view);
    bar.hidden = state.view === 'quality' || state.view === 'mothers';
    if (state.view === 'overview') { nodes.overview.innerHTML = overview(); showPlaces(); }
    else if (state.view === 'gallery') nodes.gallery.innerHTML = gallery();
    else if (state.view === 'mothers') { if (!nodes.mothers.querySelector('[data-site-card]').innerHTML) drawSiteCard(); drawSites('sites', nodes.mothers.querySelector('[data-sites]'), openSite); markLinks(); }
    else if (state.view === 'park') drawPark();
    else if (state.view === 'data') { table(); showPlaces(); }
    else nodes.quality.innerHTML = quality();
    history.replaceState(null, '', `${location.pathname}${location.search}#view=${state.view}`);
  }

  root.addEventListener('click', (e) => {
    const hit = (a) => e.target.closest(`[${a}]`)?.getAttribute(a);
    if (hit('data-origin')) { state.origin = state.origin === hit('data-origin') ? '' : hit('data-origin'); sync(); return draw(); }
    if (hit('data-orchard')) { state.orchard = state.orchard === hit('data-orchard') ? '' : hit('data-orchard'); sync(); return draw(); }
    if (hit('data-to-site')) return openSite(hit('data-to-site'));
    if (hit('data-kids')) { state.origin = hit('data-kids'); state.orchard = ''; state.view = 'park'; sync(); draw(); return scrollTo({ top: 0 }); }
    if (e.target.closest('[data-reset]')) { state.origin = state.orchard = ''; sync(); draw(); }
  });
  root.addEventListener('change', (e) => {
    if (e.target.dataset.k) { state[e.target.dataset.k] = e.target.value; draw(); }
    else if (e.target.matches('[data-site]')) { state.site = e.target.value; drawSiteCard(); markLinks(); }
  });
  const tip = $('.db-tip');
  root.addEventListener('pointermove', (e) => {
    const b = e.pointerType === 'mouse' && e.target.closest('[data-tip]');
    tip.hidden = !b;
    if (b) { tip.textContent = b.dataset.tip; tip.style.left = `${Math.min(e.clientX + 12, innerWidth - tip.offsetWidth - 8)}px`; tip.style.top = `${e.clientY + 14}px`; }
  });
  state.view = new URLSearchParams(location.hash.slice(1)).get('view') || 'overview';
  draw();
} catch (e) {
  console.warn(e);
  root.innerHTML = `<p class="own-loading">לא ניתן לטעון את הנתונים כרגע. נסו לרענן את הדף.</p><p class="own-loading">${backLink()}</p>`;
}
