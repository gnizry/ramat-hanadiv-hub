// דשבורד שנבנה באתר: מדדים, גרפים ומפה שמסתננים יחד (שנה, מין, לחיצה על עמודה).
import { loadConfig } from './config.js';
import { renderLayout } from './layout.js';
import { lang, t } from './i18n.js';
import { esc, getJSON, miniMap } from './own-common.js';

const { site } = await loadConfig();
renderLayout('apps', site);
const root = document.getElementById('dash');
const num = (v) => Math.round(v).toLocaleString(lang === 'en' ? 'en-US' : 'he-IL');
const sum = (list, f) => list.reduce((s, r) => s + (f(r) || 0), 0);

try {
  const all = await getJSON('config/dashboards.json');
  const cfg = all[new URLSearchParams(location.search).get('d') || 'butterflies'] || all.butterflies;
  const meta = await getJSON(`${cfg.url}?f=json`);
  const species = meta.fields.filter((f) => f.type === 'esriFieldTypeInteger' && !cfg.notSpecies.includes(f.name)).map((f) => ({ key: f.name, name: f.alias || f.name }));
  // שני שדות עם אותו כינוי (תקלה בשירות): מבדילים לפי שם השדה
  species.forEach((s) => { if (species.filter((x) => x.name === s.name).length > 1) s.name = `${s.name} (${s.key})`; });
  const coded = Object.fromEntries(cfg.groups.map(([f]) => [f, new Map((meta.fields.find((x) => x.name === f)?.domain?.codedValues || []).map((c) => [c.code, c.name]))]));
  // רק השדות שמוצגים. שדות אישיים לא מבוקשים כלל
  const fields = [cfg.date, cfg.total, ...(cfg.reporter ? [cfg.reporter] : []), ...cfg.groups.map((g) => g[0]), ...species.map((s) => s.key)];
  const rows = [];
  const size = meta.maxRecordCount || 1000; // השרת מגביל את מספר הרשומות בבקשה
  for (let offset = 0; offset < 100000; offset += size) {
    const q = new URLSearchParams({ where: '1=1', outFields: fields.join(','), outSR: '4326', resultOffset: offset, resultRecordCount: size, orderByFields: 'objectid', geometryPrecision: 5, f: 'geojson' });
    const page = await getJSON(`${cfg.url}/query?${q}`);
    page.features.forEach((f) => rows.push({ ...f.properties, at: f.geometry?.coordinates, year: f.properties[cfg.date] ? new Date(f.properties[cfg.date]).getFullYear() : null }));
    if (page.features.length < size) break;
  }

  const filter = {}; // year, species, וערכי הקבוצות
  const years = [...new Set(rows.map((r) => r.year).filter((y) => y >= 2000))].sort();
  const match = (r, skip) => Object.entries(filter).every(([k, v]) => k === skip || (k === 'year' ? r.year === v : k === 'species' ? r[v] > 0 : r[k] === v));
  const value = (r) => (filter.species ? r[filter.species] || 0 : r[cfg.total] || 0);

  root.innerHTML = `
    <section class="page-head"><h1>${esc(cfg.title)}</h1><p>מדע אזרחי: דיווחי המשתתפים בספירה. לחיצה על עמודה מסננת את כל הדשבורד.</p></section>
    <div class="db">
      <div class="db-filters"><div data-years class="db-chips" role="group" aria-label="שנה"></div>
        <select data-species aria-label="מין"><option value="">כל המינים</option>${species.map((s) => `<option value="${s.key}" data-i18n-skip>${esc(s.name)}</option>`).join('')}</select>
        <button type="button" data-reset hidden>ניקוי הסינון</button></div>
      <div class="db-kpis" data-kpis></div>
      <div class="db-grid">
        <section class="db-card db-wide"><h2>איפה ספרו</h2><div class="db-map"></div></section>
        <section class="db-card"><h2>מינים</h2><div data-chart="species" class="db-scroll"></div></section>
        <section class="db-card"><h2>דיווחים לפי שנה</h2><div data-chart="reports"></div></section>
        <section class="db-card"><h2>פרפרים שנספרו לפי שנה</h2><div data-chart="count"></div></section>
        ${cfg.reporter ? `<section class="db-card"><h2>המדווחים הפעילים ביותר</h2><div data-chart="${cfg.reporter}"></div></section>` : ''}
        ${cfg.groups.map(([f, title]) => `<section class="db-card"><h2>${esc(title)}</h2><div data-chart="${f}"></div></section>`).join('')}
      </div>
    </div><div class="db-tip" hidden></div>`;

  // גרף עמודות אופקי: צבע אחד, ערך כתוב ליד כל עמודה, ולחיצה מסננת
  function bars(name, items, key) {
    const max = Math.max(1, ...items.map((i) => i.value));
    root.querySelector(`[data-chart="${name}"]`).innerHTML = items.length
      ? items.map((i) => `<button type="button" class="db-bar${filter[key] === i.key ? ' is-on' : ''}" data-key="${key}" data-value="${esc(i.key)}" data-tip="${esc(i.label)}: ${num(i.value)}"><span ${key === 'species' || key === cfg.reporter ? 'data-i18n-skip' : ''}>${esc(i.label)}</span><i><b style="width:${(100 * i.value) / max}%"></b></i><em>${num(i.value)}</em></button>`).join('')
      : '<p class="db-empty">אין נתונים בסינון הזה</p>';
  }

  const map = miniMap(root.querySelector('.db-map'), { center: [35, 31.9], zoom: 6.6 });
  const points = () => ({ type: 'FeatureCollection', features: rows.filter((r) => r.at && match(r)).map((r) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: r.at }, properties: { n: value(r), y: r.year } })) });
  map.on('load', () => {
    map.addSource('obs', { type: 'geojson', data: points(), cluster: true, clusterRadius: 40, clusterProperties: { n: ['+', ['get', 'n']] } });
    map.addLayer({ id: 'obs-c', type: 'circle', source: 'obs', filter: ['has', 'point_count'], paint: { 'circle-color': '#0e6b87', 'circle-opacity': 0.85, 'circle-radius': ['step', ['get', 'point_count'], 14, 25, 18, 100, 24, 500, 30], 'circle-stroke-color': '#fff', 'circle-stroke-width': 2 } });
    map.addLayer({ id: 'obs-t', type: 'symbol', source: 'obs', filter: ['has', 'point_count'], layout: { 'text-field': ['get', 'point_count_abbreviated'], 'text-font': ['Noto Sans Bold'], 'text-size': 12 }, paint: { 'text-color': '#fff' } });
    map.addLayer({ id: 'obs-p', type: 'circle', source: 'obs', filter: ['!', ['has', 'point_count']], paint: { 'circle-color': '#0e6b87', 'circle-radius': 6, 'circle-stroke-color': '#fff', 'circle-stroke-width': 1.5 } });
    map.on('click', 'obs-c', async (e) => { const f = e.features[0]; map.easeTo({ center: f.geometry.coordinates, zoom: await map.getSource('obs').getClusterExpansionZoom(f.properties.cluster_id) }); });
    map.on('click', 'obs-p', (e) => { const p = e.features[0].properties; new maplibregl.Popup().setLngLat(e.lngLat).setText(`${p.y ?? ''} · ${t('פרפרים')}: ${num(p.n)}`).addTo(map); });
  });

  function draw() {
    const now = rows.filter((r) => match(r));
    const seen = species.filter((s) => now.some((r) => r[s.key] > 0)).length;
    root.querySelector('[data-kpis]').innerHTML = [['דיווחים', now.length], ['פרפרים שנספרו', sum(now, value)], ['מינים שנצפו', filter.species ? (now.length ? 1 : 0) : seen], ['פרפרים בממוצע לדיווח', now.length ? sum(now, value) / now.length : 0]]
      .map(([label, v]) => `<div class="db-kpi"><span>${label}</span><b>${num(v)}</b></div>`).join('');
    root.querySelector('[data-years]').innerHTML = [['', 'כל השנים'], ...years.map((y) => [y, y])].map(([v, label]) => `<button type="button" data-key="year" data-value="${v}" aria-pressed="${(filter.year || '') === v}">${label}</button>`).join('');
    const forSpecies = rows.filter((r) => match(r, 'species'));
    bars('species', species.map((s) => ({ key: s.key, label: s.name, value: sum(forSpecies, (r) => r[s.key]) })).filter((x) => x.value).sort((a, b) => b.value - a.value), 'species');
    const forYear = rows.filter((r) => match(r, 'year'));
    bars('reports', years.map((y) => ({ key: y, label: String(y), value: forYear.filter((r) => r.year === y).length })), 'year');
    bars('count', years.map((y) => ({ key: y, label: String(y), value: sum(forYear.filter((r) => r.year === y), value) })), 'year');
    if (cfg.reporter) {
      const counts = new Map();
      rows.filter((r) => match(r, cfg.reporter)).forEach((r) => { const n = String(r[cfg.reporter] || '').trim(); if (n) counts.set(n, (counts.get(n) || 0) + 1); });
      bars(cfg.reporter, [...counts].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([n, v]) => ({ key: n, label: n, value: v })), cfg.reporter);
    }
    cfg.groups.forEach(([f]) => {
      const list = rows.filter((r) => match(r, f));
      const keys = [...new Set(list.map((r) => r[f]).filter((v) => v !== null && v !== ''))];
      const order = [...coded[f].keys()];
      keys.sort((a, b) => order.indexOf(a) - order.indexOf(b));
      bars(f, keys.map((k) => ({ key: k, label: coded[f].get(k) || String(k), value: list.filter((r) => r[f] === k).length })), f);
    });
    root.querySelector('[data-species]').value = filter.species || '';
    root.querySelector('[data-reset]').hidden = !Object.keys(filter).length;
    map.getSource('obs')?.setData(points());
  }
  const set = (key, v) => { if (v === '' || filter[key] === v) delete filter[key]; else filter[key] = v; draw(); };
  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-key]');
    if (b) set(b.dataset.key, b.dataset.key === 'year' && b.dataset.value ? Number(b.dataset.value) : b.dataset.value);
    if (e.target.closest('[data-reset]')) { Object.keys(filter).forEach((k) => delete filter[k]); draw(); }
  });
  root.querySelector('[data-species]').addEventListener('change', (e) => { if (e.target.value) filter.species = e.target.value; else delete filter.species; draw(); });
  const tip = root.querySelector('.db-tip');
  root.addEventListener('pointermove', (e) => {
    const b = e.target.closest('[data-tip]');
    tip.hidden = !b;
    if (b) { tip.textContent = b.dataset.tip; tip.style.left = `${Math.min(e.clientX + 12, innerWidth - tip.offsetWidth - 8)}px`; tip.style.top = `${e.clientY + 14}px`; }
  });
  draw();
} catch (e) {
  console.warn(e);
  root.innerHTML = '<p class="own-loading">לא ניתן לטעון את הנתונים כרגע. נסו לרענן את הדף.</p>';
}
