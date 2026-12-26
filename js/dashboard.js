// דשבורד שנבנה באתר: מסננים, מדדים, גרפים, מטריצה, טבלה ומפה שמתעדכנים יחד. המצב נשמר בכתובת.
import { fromPesach } from './pesach.js';
import { butterflyCredit, BUTTERFLY_SOCIETY } from './partner-credit.js';
import { loadConfig } from './config.js';
import { renderLayout } from './layout.js';
import { lang, t } from './i18n.js';
import { esc, getJSON, miniMap, backLink } from './own-common.js';
import { placeMap } from './place-map.js';
import { PALETTE, OTHER, legend, donut, radar, stacked, columns, treemap, heat, clock, lines } from './charts.js';
import { shell, kpiCard, checks } from './dash-shell.js';
import { info as help, kpiHelp } from './explain.js';

const { site } = await loadConfig();
renderLayout('apps', site);
const root = document.getElementById('dash');
const LOCALE = { he: 'he-IL', en: 'en-GB', ar: 'ar-u-nu-latn' }[lang];
const num = (v, d = 0) => Number(v || 0).toLocaleString(LOCALE, { maximumFractionDigits: d });
const sum = (list, f) => list.reduce((s, r) => s + (f(r) || 0), 0);
const HOURS = [['early', 'בוקר (עד 10)', 0, 10], ['noon', 'צהריים (10–14)', 10, 14], ['after', 'אחר הצהריים (14–18)', 14, 18], ['eve', 'ערב ולילה', 18, 24]];
const FAMILIES = [['pieridae', 'לבניניים'], ['nymphalidae', 'נימפיתיים'], ['lycaenidae', 'כחליליים'], ['papilionidae', 'זנב-סנוניתיים'], ['hesperiidae', 'הספריים']];
const METRICS = { reports: 'דיווחים', count: 'פרפרים', avg: 'ממוצע לדיווח' };

try {
  const all = await getJSON('config/dashboards.json');
  const cfg = all[new URLSearchParams(location.search).get('d') || 'butterflies'] || all.butterflies;
  const [meta, info] = await Promise.all([getJSON(`${cfg.url}?f=json`), getJSON(cfg.speciesInfo).catch(() => ({}))]);
  const species = meta.fields.filter((f) => f.type === 'esriFieldTypeInteger' && !cfg.notSpecies.includes(f.name)).map((f) => {
    const i = info[f.name] || {}, he = f.alias || f.name;
    return { key: f.name, name: (lang !== 'he' && (i[lang] || i.sci)) || he, sci: i.sci, url: i.url, family: i.family };
  });
  // שני שדות עם אותו כינוי (תקלה בשירות): מבדילים לפי שם השדה
  species.forEach((s) => { if (species.filter((x) => x.name === s.name).length > 1) s.name = `${s.name} (${s.key})`; });
  const byKey = new Map(species.map((s) => [s.key, s]));
  const coded = Object.fromEntries(cfg.groups.map(([f]) => [f, new Map((meta.fields.find((x) => x.name === f)?.domain?.codedValues || []).map((c) => [c.code, c.name]))]));
  const label = (f, v) => coded[f]?.get(v) || String(v);
  // רק השדות שמוצגים. שדות אישיים (טלפון, דוא"ל) לא מבוקשים כלל
  const fields = [...new Set([cfg.date, cfg.end, cfg.total, cfg.reporter, cfg.residence, ...cfg.groups.map((g) => g[0]), ...species.map((s) => s.key)].filter(Boolean))];
  const rows = [];
  const size = meta.maxRecordCount || 1000; // השרת מגביל את מספר הרשומות בבקשה
  for (let offset = 0; offset < 100000; offset += size) {
    const q = new URLSearchParams({ where: '1=1', outFields: fields.join(','), outSR: '4326', resultOffset: offset, resultRecordCount: size, orderByFields: 'objectid', geometryPrecision: 5, f: 'geojson' });
    const page = await getJSON(`${cfg.url}/query?${q}`);
    page.features.forEach((f) => {
      const p = f.properties, d = p[cfg.date] ? new Date(p[cfg.date]) : null;
      rows.push({ ...p, id: rows.length, at: f.geometry?.coordinates, d, year: d?.getFullYear() ?? null, hour: d?.getHours() ?? null, n: species.filter((s) => p[s.key] > 0).length });
    });
    if (page.features.length < size) break;
  }

  const years = [...new Set(rows.map((r) => r.year).filter((y) => y >= 2000))].sort();
  const filter = {}; // year, species, part, residence, reporter, ושדות הקבוצות
  const view = { metric: 'reports', share: false, heat: false, inView: false, sort: 'date', shown: 20, a: null, b: null, page: 'overview', until: null, tl: 'reports' };
  // שבעת המינים הנפוצים מקבלים צבע קבוע בתרשימי ההרכב
  const leaders = species.map((s) => ({ s, n: sum(rows, (r) => r[s.key]) })).sort((x, y) => y.n - x.n).slice(0, 7).map((x) => x.s);
  const readHash = () => new URLSearchParams(location.hash.slice(1)).forEach((v, k) => { if (k === 'page') view.page = v; else if (k === 'metric') { if (METRICS[v]) view.metric = v; } else filter[k] = k === 'year' ? Number(v) : v; });
  readHash();
  let bounds = null; // תחום המפה, כשמסננים לפיו
  const inside = (r) => r.at && r.at[0] >= bounds.getWest() && r.at[0] <= bounds.getEast() && r.at[1] >= bounds.getSouth() && r.at[1] <= bounds.getNorth();
  const test = {
    year: (r, v) => r.year === v,
    species: (r, v) => r[v] > 0,
    part: (r, v) => { const h = HOURS.find((x) => x[0] === v); return h && r.hour !== null && r.hour >= h[2] && r.hour < h[3]; },
    residence: (r, v) => String(r[cfg.residence] || '').trim() === v,
    reporter: (r, v) => String(r[cfg.reporter] || '').trim() === v,
  };
  const match = (r, skip) => (!view.inView || !bounds || skip === 'view' || inside(r)) && Object.entries(filter).every(([k, v]) => k === skip || (test[k] ? test[k](r, v) : String(r[k] ?? '') === v));
  const value = (r) => (filter.species ? r[filter.species] || 0 : r[cfg.total] || 0);
  const measure = (list) => (view.metric === 'reports' ? list.length : view.metric === 'count' ? sum(list, value) : list.length ? sum(list, value) / list.length : 0);
  const top = (list, get, n) => { const m = new Map(); list.forEach((r) => { const k = String(get(r) || '').trim(); if (k) (m.get(k) || m.set(k, []).get(k)).push(r); }); return [...m].map(([k, l]) => ({ key: k, label: k, value: measure(l), size: l.length })).filter((x) => view.metric !== 'avg' || x.size >= 5).sort((a, b) => b.value - a.value).slice(0, n); };
  const filterName = (k, v) => k === 'year' ? String(v) : k === 'species' ? byKey.get(v)?.name || v : k === 'part' ? t(HOURS.find((x) => x[0] === v)?.[1] || v) : k === 'residence' || k === 'reporter' ? v : t(label(k, v));

  const opts = (list) => list.map(([v, l, skip]) => `<option value="${esc(v)}"${skip ? ' data-i18n-skip' : ''}>${esc(l)}</option>`).join('');
  const sortedValues = (f) => { const keys = [...new Set(rows.map((r) => r[f]).filter((v) => v !== null && v !== ''))]; const order = [...(coded[f]?.keys() || [])]; const at = (v) => (order.indexOf(v) + 1 || order.length + 1); return order.length ? keys.sort((a, b) => at(a) - at(b)) : keys.sort(); };
  const towns = [...new Set(rows.map((r) => String(r[cfg.residence] || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'he'));

  const card = (title, name, cls = '', tools = '') => `<section class="db-card ${cls}"><header><h2>${esc(title)}</h2>${tools}</header><div data-chart="${name}"></div></section>`;
  root.innerHTML = `
    <section class="page-head">${backLink()}<h1>${esc(cfg.title)}</h1><p>מדע אזרחי: דיווחי המשתתפים בספירה. לחיצה על עמודה, על משבצת או על שורה מסננת את כל הדשבורד.</p></section>
    ${cfg.partner === 'butterflies' ? butterflyCredit() : ''}
    <div class="db">
      <button type="button" class="db-toggle" data-toggle-filters aria-expanded="false">סינון</button>
      <div class="db-filters">
        <div data-years class="db-chips" role="group" aria-label="שנה"></div>
        <select data-f="species" aria-label="מין"><option value="">כל המינים</option>${opts([...species].sort((a, b) => a.name.localeCompare(b.name, lang)).map((s) => [s.key, s.name, true]))}</select>
        ${cfg.groups.map(([f, title]) => `<select data-f="${f}" aria-label="${esc(title)}"><option value="">${esc(title)}: הכול</option>${opts(sortedValues(f).map((v) => [v, label(f, v)]))}</select>`).join('')}
        <select data-f="part" aria-label="שעה ביום"><option value="">כל שעות היום</option>${opts(HOURS.map(([k, l]) => [k, l]))}</select>
        <select data-f="residence" aria-label="ישוב המדווח"><option value="">כל היישובים</option>${opts(towns.map((v) => [v, v, true]))}</select>
        <label class="db-check"><input type="checkbox" data-inview> רק מה שרואים במפה</label>
        <button type="button" data-share>העתקת קישור לתצוגה</button>
      </div>
      <div class="db-active" data-active></div>
      <div data-kpi-help>${kpiHelp()}</div><div class="db-kpis" data-kpis></div>
      <div class="db-species" data-species-card hidden></div>
      <section class="db-card" data-c="timeline"><header><h2>סביב פסח: קו לכל שנה</h2><div class="db-seg"><button type="button" data-tl="reports">דיווחים</button><button type="button" data-tl="count">פרפרים</button></div></header><p class="db-note">הספירה נערכת כל שנה סביב חול המועד פסח. 0 הוא היום הראשון של החג, וימים 1 עד 6 הם חול המועד.</p><div data-chart="timeline"></div></section>
      <section class="db-card" data-c="week"><header><h2>יום בשבוע מול שעה${help('week')}</h2></header><p class="db-note">משבצת כהה יותר: יותר דיווחים.</p><div data-chart="week"></div></section>
      <section class="db-card" data-c="vs"><header><h2>שנה מול שנה${help('versus')}</h2></header><div data-chart="vs"></div></section>
      <section class="db-card" data-c="quality"><header><h2>איכות הנתונים</h2></header><p class="db-note">העמוד מראה עד כמה אפשר לסמוך על המספרים. בנתונים שנאספים בשטח יש תמיד חסרים וטעויות, ולכן מפורט כאן מה חסר או חריג ואיך זה משפיע על התרשימים.</p><div data-chart="quality"></div></section>
      <h2 class="db-section">גלריית תרשימים</h2>
      <div class="db-grid">
        <section class="db-card"><header><h2>משפחות הפרפרים</h2></header><p class="db-note">חלקה של כל משפחה מכלל הפרטים.</p><div data-chart="families"></div></section>
        <section class="db-card"><header><h2>תרשים עכביש: שנה מול שנה${help('radar')}</h2></header><div class="hb-compare"><select data-cmp="a" aria-label="השוואה א">${years.map((y) => `<option>${y}</option>`).join('')}</select><span>מול</span><select data-cmp="b" aria-label="השוואה ב">${years.map((y) => `<option>${y}</option>`).join('')}</select></div><p class="db-note">אחוז הדיווחים שבהם נצפה כל אחד מהמינים הנפוצים.</p><div data-chart="radar"></div></section>
        <section class="db-card"><header><h2>שעון הספירה${help('clock')}</h2></header><p class="db-note">מתי ביום יוצאים לספור.</p><div data-chart="clock"></div></section>
        <section class="db-card"><header><h2>הרכב המינים בכל שנה</h2></header><div data-chart="stack"></div></section>
        <section class="db-card db-wide"><header><h2>לוח שנה של הספירה${help('calendar')}</h2></header><p class="db-note">כל משבצת היא יום. משבצת כהה יותר: יותר דיווחים. מקווקו: לא דווח.</p><div data-chart="calendar"></div></section>
        <section class="db-card db-wide"><header><h2>מפת המינים${help('tree')}</h2></header><p class="db-note">שטח גדול יותר: יותר פרטים. לחיצה בוחרת מין.</p><div data-chart="tree"></div></section>
        <section class="db-card"><header><h2>כמה מינים רואים בדיווח אחד</h2></header><div data-chart="richness"></div></section>
        <section class="db-card"><header><h2>ניסיון המדווחים</h2></header><div data-chart="experience"></div></section>
      </div>
      <h2 class="db-section">חיתוכים ופירוט</h2>
      <div class="db-metric" role="group" aria-label="מה מודדים בגרפים"><span>מה מודדים בגרפים:${help('metric')}</span>${Object.entries(METRICS).map(([k, l]) => `<button type="button" data-metric="${k}">${l}</button>`).join('')}</div>
      <div class="db-grid">
        <section class="db-card db-wide"><header><h2>איפה ספרו</h2><div class="db-seg"><button type="button" data-heat="0">נקודות</button><button type="button" data-heat="1">מפת חום</button></div></header><div class="db-map"></div><div class="dsh-play"><button type="button" class="db-btn" data-play>הפעלה</button><input type="range" data-until aria-label="ציר זמן" min="0" max="0" step="1"><output data-until-out></output></div></section>
        ${card('מינים', 'species', 'db-tall', '<div class="db-seg"><button type="button" data-share-mode="0">פרטים</button><button type="button" data-share-mode="1">% מהדיווחים</button></div>')}
        ${card('לפי שנה', 'year')}
        ${card('לפי שעה ביום', 'hour')}
        ${cfg.groups.map(([f, title]) => card(title, f)).join('')}
        ${cfg.residence ? card('יישובים מובילים', 'residence') : ''}
        ${cfg.reporter ? card('המדווחים הפעילים ביותר', 'reporter') : ''}
        <section class="db-card db-wide"><header><h2>מינים לאורך השנים${help('matrix')}</h2></header><p class="db-note">ממוצע פרטים לדיווח, ל-15 המינים הנפוצים. משבצת כהה יותר: יותר פרפרים.</p><div class="db-xscroll" data-matrix></div></section>
        <section class="db-card db-wide"><header><h2>הדיווחים</h2><div class="db-seg"><button type="button" data-sort="date">החדשים</button><button type="button" data-sort="total">הגדולים</button><button type="button" data-sort="n">הכי הרבה מינים</button></div><button type="button" class="db-btn" data-csv>הורדת CSV</button></header><div class="db-xscroll" data-table></div><button type="button" class="db-btn" data-more>עוד דיווחים</button></section>
      </div>
    </div><div class="db-tip" hidden></div>`;
  const $ = (s) => root.querySelector(s), $$ = (s) => [...root.querySelectorAll(s)];
  const show = paginate();

  // מעביר את הכרטיסים לעמודים. כל הקוד שמעדכן אותם ממשיך לעבוד כמו שהוא
  function paginate() {
    const db = $('.db');
    const pick = (name) => $(`[data-chart="${name}"]`)?.closest('.db-card') || $(`[data-matrix]`).closest('.db-card');
    const by = (sel) => $(sel)?.closest('.db-card');
    const grid = (...nodes) => { const g = document.createElement('div'); g.className = 'db-grid'; g.append(...nodes.filter(Boolean)); return g; };
    const bar = document.createElement('div');
    bar.className = 'dsh-filterbar';
    bar.append($('[data-toggle-filters]'), $('.db-filters'), $('[data-active]'));
    const kpiNote = $('[data-kpi-help]'), kpis = $('[data-kpis]'), sp = $('[data-species-card]'), metric = $('.db-metric');
    const pages = [
      { id: 'overview', title: 'מה המצב?', icon: 'dashboard', nodes: [kpiNote, kpis, sp, $('[data-c="timeline"]'), grid(pick('families'), pick('year'))] },
      { href: 'monitor.html?m=butterflies#view=info', title: 'גלריית תרשימים', icon: 'graph-pie' },
      { id: 'time', title: 'מתי סופרים?', icon: 'clock', nodes: [$('[data-c="week"]'), grid(pick('clock'), pick('hour')), pick('calendar')] },
      { id: 'compare', title: 'מה השתנה?', icon: 'compare', nodes: [$('[data-c="vs"]'), grid(pick('radar'), pick('stack')), by('[data-matrix]')] },
      { id: 'species', title: 'אילו מינים?', icon: 'organization', nodes: [pick('tree'), grid(pick('species'), pick('richness'))] },
      { id: 'map', title: 'איפה?', icon: 'map', nodes: [by('.db-map')] },
      { id: 'people', title: 'מי ובאיזה נוף?', icon: 'users', nodes: [metric, grid(...cfg.groups.map(([f]) => pick(f)), pick('experience'), cfg.residence ? pick('residence') : null, cfg.reporter ? pick('reporter') : null)] },
      { id: 'reports', title: 'כל הדיווחים', icon: 'table', nodes: [by('[data-table]')] },
      { id: 'quality', title: 'כמה לסמוך?', icon: 'check-shield', nodes: [$('[data-c="quality"]')] },
      { href: 'monitor.html?m=butterflies#view=data', title: 'חקר וכל הנתונים', icon: 'table' },
    ];
    const fn = shell(db, pages, { bar, onNav: (id) => { view.page = id; draw(false); scrollTo({ top: 0 }); } });
    [...db.children].filter((n) => !n.classList.contains('dsh')).forEach((n) => n.remove());
    return fn;
  }
  const showPage = () => {
    if (!['overview', 'time', 'compare', 'species', 'map', 'people', 'reports', 'quality'].includes(view.page)) view.page = 'overview';
    show(view.page);
  };

  const chart = (name, html) => { const box = $(`[data-chart="${name}"]`); if (box) box.innerHTML = html || '<p class="db-empty">אין נתונים בסינון הזה</p>'; };
  // גרף עמודות אופקי: צבע אחד, ערך כתוב ליד כל עמודה, ולחיצה מסננת
  function bars(name, items, key, { data = false, unit = '', decimals = view.metric === 'avg' ? 1 : 0 } = {}) {
    const box = $(`[data-chart="${name}"]`);
    if (!box) return;
    const max = Math.max(1, ...items.map((i) => i.value));
    box.innerHTML = items.length
      ? items.map((i) => `<button type="button" class="db-bar${String(filter[key] ?? '') === String(i.key) ? ' is-on' : ''}" data-key="${key}" data-value="${esc(i.key)}" data-tip="${esc(data ? i.label : t(i.label))}: ${num(i.value, decimals)}${unit}"><span${data ? ' data-i18n-skip' : ''}>${esc(i.label)}</span><i><b style="width:${(100 * i.value) / max}%"></b></i><em>${num(i.value, decimals)}${unit}</em></button>`).join('')
      : '<p class="db-empty">אין נתונים בסינון הזה</p>';
  }

  // בתי הגידול של הפרפרים (שכבה ציבורית), ברקע של מפות הספירה. הצבעים כמו בשכבה עצמה
  let habitats = [];
  const HAB = { 'ים תיכוני': '#a3ff73', 'אירנו טורני': '#e6e600', 'אזור מדברי – סהרו ערבי': '#ffffbe', 'אזור חדירה אפרוטרופי (סודני)': '#ffd37f', 'אצבע הגליל וגוש מירון': '#38a800', 'הר הנגב': '#a87000', 'חרמון': '#e8beff' };
  const habitatsReady = getJSON('https://services1.arcgis.com/8lB32dT1LAPsoSlg/arcgis/rest/services/ButterflyHabitats/FeatureServer/4/query?where=1%3D1&outFields=HabitatName&outSR=4326&maxAllowableOffset=0.002&geometryPrecision=4&f=geojson')
    .then((g) => { habitats = g.features || []; }).catch(() => {});
  // מפת הדיווחים בעמוד הפתיחה: עיגול לכל אזור של כקילומטר
  const where = placeMap();
  function showPlaces(list) {
    $('[data-kpis]').after(where.el);
    const cellsAt = new Map();
    list.filter((r) => r.at).forEach((r) => { const k = `${r.at[0].toFixed(2)},${r.at[1].toFixed(2)}`; const c = cellsAt.get(k) || [0, 0]; c[0] += 1; c[1] += value(r); cellsAt.set(k, c); });
    const most = Math.max(1, ...[...cellsAt.values()].map((c) => c[0]));
    where.update({ title: t('מאיפה דיווחו'), note: t('עיגול גדול יותר: יותר דיווחים באזור. ברקע בתי הגידול של הפרפרים. המפה משתנה לפי הסינון.'), fit: 'points',
      areas: habitats.map((f) => ({ geometry: f.geometry, color: HAB[f.properties.HabitatName], text: t(f.properties.HabitatName) })),
      key: habitats.map((f) => ({ label: t(f.properties.HabitatName), color: HAB[f.properties.HabitatName] })),
      points: [...cellsAt].map(([k, c]) => ({ at: k.split(',').map(Number), r: 3 + 14 * Math.sqrt(c[0] / most), text: `${t('דיווחים')}: ${num(c[0])}` })) });
  }
  const map = miniMap($('.db-map'), { center: [35, 31.9], zoom: 6.6 });
  const feature = (r) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: r.at }, properties: { id: r.id, n: value(r) } });
  const days = [...new Set(rows.filter((r) => r.d && r.year >= 2000).map((r) => new Date(r.year, r.d.getMonth(), r.d.getDate()).getTime()))].sort((a, b) => a - b);
  const points = () => ({ type: 'FeatureCollection', features: rows.filter((r) => r.at && match(r, 'view') && (view.until === null || (r.d && r.d.getTime() < days[view.until] + 864e5))).map(feature) });
  let playing = null;
  const setUntil = (i) => { view.until = i >= days.length - 1 ? null : i; $('[data-until]').value = i; $('[data-until-out]').textContent = view.until === null ? t('כל התקופה') : new Date(days[i]).toLocaleDateString(LOCALE); map.getSource('obs')?.setData(points()); map.getSource('obs-all')?.setData(points()); };
  const stop = () => { clearInterval(playing); playing = null; $('[data-play]').textContent = t('הפעלה'); };
  const play = () => {
    if (playing) return stop();
    let i = view.until ?? 0;
    $('[data-play]').textContent = t('עצירה');
    playing = setInterval(() => { i += 3; setUntil(Math.min(i, days.length - 1)); if (i >= days.length - 1) stop(); }, 250);
  };
  const popup = (r, at) => {
    const found = species.filter((s) => r[s.key] > 0).sort((a, b) => r[b.key] - r[a.key]);
    new maplibregl.Popup({ maxWidth: '260px' }).setLngLat(at).setHTML(`<div class="db-pop"><b>${r.d ? r.d.toLocaleDateString(LOCALE) : ''}</b> · ${esc(t('פרפרים'))}: ${num(r[cfg.total])}<ul>${found.map((s) => `<li data-i18n-skip>${esc(s.name)} <em>${num(r[s.key])}</em></li>`).join('')}</ul></div>`).addTo(map);
  };
  const layersOn = () => { if (!map.getLayer('obs-c')) return; ['obs-c', 'obs-t', 'obs-p'].forEach((l) => map.setLayoutProperty(l, 'visibility', view.heat ? 'none' : 'visible')); map.setLayoutProperty('obs-h', 'visibility', view.heat ? 'visible' : 'none'); };
  map.on('load', () => {
    map.addSource('obs', { type: 'geojson', data: points(), cluster: true, clusterRadius: 40 });
    map.addSource('obs-all', { type: 'geojson', data: points() });
    map.addLayer({ id: 'obs-h', type: 'heatmap', source: 'obs-all', paint: { 'heatmap-weight': ['interpolate', ['linear'], ['get', 'n'], 0, 0.1, 100, 1], 'heatmap-intensity': ['interpolate', ['linear'], ['zoom'], 6, 0.6, 14, 2], 'heatmap-radius': ['interpolate', ['linear'], ['zoom'], 6, 10, 14, 30], 'heatmap-opacity': 0.85, 'heatmap-color': ['interpolate', ['linear'], ['heatmap-density'], 0, 'rgba(14,107,135,0)', 0.2, '#b7dbe6', 0.5, '#4fa3bd', 0.8, '#0e6b87', 1, '#073545'] } });
    map.addLayer({ id: 'obs-c', type: 'circle', source: 'obs', filter: ['has', 'point_count'], paint: { 'circle-color': '#0e6b87', 'circle-opacity': 0.85, 'circle-radius': ['step', ['get', 'point_count'], 14, 25, 18, 100, 24, 500, 30], 'circle-stroke-color': '#fff', 'circle-stroke-width': 2 } });
    map.addLayer({ id: 'obs-t', type: 'symbol', source: 'obs', filter: ['has', 'point_count'], layout: { 'text-field': ['get', 'point_count_abbreviated'], 'text-font': ['Noto Sans Bold'], 'text-size': 12 }, paint: { 'text-color': '#fff' } });
    map.addLayer({ id: 'obs-p', type: 'circle', source: 'obs', filter: ['!', ['has', 'point_count']], paint: { 'circle-color': '#0e6b87', 'circle-radius': 7, 'circle-stroke-color': '#fff', 'circle-stroke-width': 1.5 } });
    map.on('click', 'obs-c', async (e) => { const f = e.features[0]; map.easeTo({ center: f.geometry.coordinates, zoom: await map.getSource('obs').getClusterExpansionZoom(f.properties.cluster_id) }); });
    map.on('click', 'obs-p', (e) => popup(rows[e.features[0].properties.id], e.lngLat));
    layersOn();
    habitatsReady.then(() => {
      map.addSource('habitats', { type: 'geojson', data: { type: 'FeatureCollection', features: habitats.map((f) => ({ ...f, properties: { color: HAB[f.properties.HabitatName] } })) } });
      map.addLayer({ id: 'habitats', type: 'fill', source: 'habitats', paint: { 'fill-color': ['get', 'color'], 'fill-opacity': 0.3 } }, 'obs-h');
    });
  });
  map.on('moveend', () => { bounds = map.getBounds(); if (view.inView) draw(false); });

  function matrix() {
    const list = rows.filter((r) => match(r, 'year') );
    const base = rows.filter((r) => match(r, 'species') && match(r, 'year'));
    const names = species.map((s) => ({ s, total: sum(base, (r) => r[s.key]) })).filter((x) => x.total).sort((a, b) => b.total - a.total).slice(0, 15).map((x) => x.s);
    const perYear = years.map((y) => rows.filter((r) => r.year === y && match(r, 'species') && match(r, 'year')));
    const cells = names.map((s) => perYear.map((l) => (l.length ? sum(l, (r) => r[s.key]) / l.length : 0)));
    const max = Math.max(0.001, ...cells.flat());
    $('[data-matrix]').innerHTML = !list.length || !names.length ? '<p class="db-empty">אין נתונים בסינון הזה</p>' : `<table class="db-matrix"><thead><tr><th></th>${years.map((y) => `<th>${y}</th>`).join('')}</tr></thead><tbody>${names.map((s, i) => `<tr class="${filter.species === s.key ? 'is-on' : ''}"><th data-i18n-skip>${esc(s.name)}</th>${cells[i].map((v, j) => { const a = (v / max) ** 0.4; return `<td><button type="button" data-cell="${s.key}:${years[j]}" style="background:rgba(14,107,135,${(0.06 + 0.94 * a).toFixed(2)});color:${a > 0.55 ? '#fff' : '#12323c'}" data-tip="${esc(s.name)} · ${years[j]}: ${num(v, 2)}">${v >= 0.05 ? num(v, 1) : ''}</button></td>`; }).join('')}</tr>`).join('')}</tbody></table>`;
  }

  function table(now) {
    const list = [...now].sort((a, b) => (view.sort === 'date' ? (b.d || 0) - (a.d || 0) : view.sort === 'total' ? (b[cfg.total] || 0) - (a[cfg.total] || 0) : b.n - a.n));
    $('[data-table]').innerHTML = list.length ? `<table class="db-table"><thead><tr><th>תאריך</th><th>שעה</th><th>פרפרים</th><th>מינים</th>${cfg.habitat ? '<th class="db-hide">בית גידול</th>' : ''}</tr></thead><tbody>${list.slice(0, view.shown).map((r) => `<tr data-row="${r.id}" tabindex="0"><td>${r.d ? r.d.toLocaleDateString(LOCALE) : ''}</td><td>${r.d ? r.d.toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' }) : ''}</td><td>${num(r[cfg.total])}</td><td>${r.n}</td>${cfg.habitat ? `<td class="db-hide">${esc(t(label(cfg.habitat, r[cfg.habitat] || '')))}</td>` : ''}</tr>`).join('')}</tbody></table>` : '<p class="db-empty">אין נתונים בסינון הזה</p>';
    $('[data-more]').hidden = list.length <= view.shown;
    $$('[data-sort]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.sort === view.sort)));
  }

  function speciesCard(now) {
    const box = $('[data-species-card]'), s = byKey.get(filter.species);
    box.hidden = !s;
    if (!s) return;
    const base = rows.filter((r) => match(r, 'species'));
    const best = years.map((y) => { const l = base.filter((r) => r.year === y); return [y, l.length ? sum(l, (r) => r[s.key]) / l.length : 0]; }).sort((a, b) => b[1] - a[1])[0];
    box.innerHTML = `<div><h2 data-i18n-skip>${esc(s.name)}</h2>${s.sci ? `<i data-i18n-skip dir="ltr">${esc(s.sci)}</i>` : ''}</div>
      <p><b>${num(base.length ? (100 * now.length) / base.length : 0, 1)}%</b><span>מהדיווחים ראו אותו</span></p>
      <p><b>${num(now.length ? sum(now, value) / now.length : 0, 1)}</b><span>פרטים בממוצע כשנצפה</span></p>
      <p><b>${best?.[1] ? best[0] : '–'}</b><span>השנה הטובה ביותר</span></p>
      ${s.url ? `<a class="ext" href="${esc(s.url)}" target="_blank" rel="noopener">איך מזהים אותו?</a>` : ''}`;
  }

  function infographics(now) {
    const fc = FAMILIES.map(([key, l], i) => ({ label: t(l), color: PALETTE[i], value: sum(species.filter((s) => s.family === key), (s) => sum(now, (r) => r[s.key])) })).filter((x) => x.value);
    chart('families', donut(fc, { center: num(sum(now, value)), sub: t('פרפרים') }));

    // עכביש: אותם סינונים, בשתי שנים
    const base = rows.filter((r) => match(r, 'year'));
    view.a ||= years.at(-2); view.b ||= years.at(-1);
    const profile = (y) => { const l = base.filter((r) => r.year === y); return leaders.map((s) => (l.length ? (100 * l.filter((r) => r[s.key] > 0).length) / l.length : 0)); };
    chart('radar', radar(leaders.map((s) => s.name), [{ name: String(view.a), color: PALETTE[0], values: profile(view.a) }, { name: String(view.b), color: PALETTE[1], values: profile(view.b) }]));
    $$('[data-cmp]').forEach((s) => { s.value = view[s.dataset.cmp]; });

    const hours = Array.from({ length: 24 }, (_, h) => now.filter((r) => r.hour === h).length);
    chart('clock', now.length ? clock(hours, { unit: t('דיווחים') }) : '');

    const keys = [...leaders.map((s, i) => ({ label: s.name, color: PALETTE[i], data: true })), { label: t('אחר'), color: OTHER }];
    chart('stack', stacked(years.map((y) => { const l = base.filter((r) => r.year === y); const v = leaders.map((s) => sum(l, (r) => r[s.key])); return { label: String(y), values: [...v, Math.max(0, sum(l, value) - v.reduce((p, q) => p + q, 0))] }; }).filter((c) => c.values.some(Boolean)), keys));

    // לוח שנה: ימי הספירה (מרץ עד מאי)
    const day = (d) => (d.getMonth() + 1) * 100 + d.getDate();
    const inSeason = base.filter((r) => r.d && r.d.getMonth() >= 2 && r.d.getMonth() <= 4);
    const days = [...new Set(inSeason.map((r) => day(r.d)))].sort((p, q) => p - q);
    const cal = new Map();
    inSeason.forEach((r) => { const k = `${r.year}.${day(r.d)}`; cal.set(k, (cal.get(k) || 0) + 1); });
    const dm = (k) => `${k % 100}.${Math.floor(k / 100)}`;
    chart('calendar', days.length ? heat([...years].reverse().map((y) => ({ label: String(y), attrs: `data-key="year" data-value="${y}"`, cells: days.map((k) => { const n = cal.get(`${y}.${k}`); return n ? { v: n, text: '', tip: `${dm(k)}.${y}: ${num(n)} ${t('דיווחים')}` } : null; }) })), days.map(dm), { cls: 'is-days' }) : '');

    const tree = species.map((s) => ({ s, n: sum(now, (r) => r[s.key]) })).filter((x) => x.n).sort((p, q) => q.n - p.n);
    const famColor = (s) => PALETTE[Math.max(0, FAMILIES.findIndex(([k]) => k === s.family))];
    chart('tree', tree.length ? treemap(tree.map(({ s, n }) => ({ label: s.name, value: Math.sqrt(n), note: num(n), color: famColor(s), attrs: `data-key="species" data-value="${s.key}"` }))) + legend(FAMILIES.map(([, l], i) => ({ label: t(l), color: PALETTE[i] }))) : '');

    const bins = [[0, 0, '0'], [1, 1, '1'], [2, 2, '2'], [3, 3, '3'], [4, 4, '4'], [5, 6, '5–6'], [7, 9, '7–9'], [10, 99, '10+']];
    chart('richness', now.length ? columns(bins.map(([lo, hi, l]) => { const n = now.filter((r) => r.n >= lo && r.n <= hi).length; return { label: l, value: n, tip: `${t('מינים בדיווח:')} ${l} · ${num(n)} ${t('דיווחים')}` }; })) : '');

    const field = 'KnowladgeLevel';
    if (coded[field]) chart('experience', donut(sortedValues(field).map((v, i) => ({ label: t(label(field, v)), color: PALETTE[i], value: now.filter((r) => r[field] === v).length, attrs: `data-key="${field}" data-value="${esc(v)}"` })).filter((x) => x.value), { center: num(now.length), sub: t('דיווחים') }));
  }

  // ציר זמן: סכום לפי יום ביחס לפסח, קו לכל שנה
  function timeline() {
    const base = rows.filter((r) => r.d && match(r, 'year'));
    const inside = (n) => n >= -10 && n <= 28;
    const used = base.map((r) => fromPesach(r.d)).filter(inside);
    const lo = Math.min(...used), days = used.length ? Array.from({ length: Math.max(...used) - lo + 1 }, (_, i) => lo + i) : [];
    const shown = filter.year ? [filter.year] : years.slice(-4);
    const series = shown.map((y, i) => { const l = base.filter((r) => r.year === y); return { name: String(y), color: PALETTE[(shown.length - 1 - i) % PALETTE.length], values: days.map((n) => { const x = l.filter((r) => fromPesach(r.d) === n); return x.length ? (view.tl === 'reports' ? x.length : sum(x, value)) : null; }) }; });
    chart('timeline', base.length ? lines(days.map(String), series) : '');
    $$('[data-tl]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tl === view.tl)));
  }
  function weekHeat(now) {
    const names = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳'];
    const hrs = Array.from({ length: 15 }, (_, i) => i + 6);
    const c = new Map();
    now.forEach((r) => { if (r.d) { const k = `${r.d.getDay()}.${r.hour}`; c.set(k, (c.get(k) || 0) + 1); } });
    chart('week', now.length ? heat(names.map((n, d) => ({ label: t(n), cells: hrs.map((h) => { const v = c.get(`${d}.${h}`); return v ? { v, text: '', tip: `${t(n)} ${h}:00 · ${num(v)} ${t('דיווחים')}` } : null; }) })), hrs.map(String), { cls: 'is-strip' }) : '');
  }
  const stats = (l) => ({ reports: l.length, count: sum(l, value), species: species.filter((s) => l.some((r) => r[s.key] > 0)).length, avg: l.length ? sum(l, value) / l.length : 0, people: new Set(l.map((r) => String(r[cfg.reporter] || '').trim()).filter(Boolean)).size });
  const KPI = [['reports', 'דיווחים', 0], ['count', 'פרפרים שנספרו', 0], ['species', 'מינים שנצפו', 0], ['avg', 'פרפרים בממוצע לדיווח', 1], ['people', 'מדווחים', 0]];
  function versus() {
    const base = rows.filter((r) => match(r, 'year'));
    const A = stats(base.filter((r) => r.year === view.a)), B = stats(base.filter((r) => r.year === view.b));
    chart('vs', `<div class="db-kpis">${KPI.map(([k, l, d]) => kpiCard(l, num(B[k], d), { series: [Number(A[k].toFixed(d)), Number(B[k].toFixed(d))], years: [view.a, view.b], sub: `${view.a}: ${num(A[k], d)}` })).join('')}</div>`);
  }
  function quality() {
    const dated = rows.filter((r) => r.d);
    const times = dated.map((r) => r.d.getTime());
    const dup = new Map();
    rows.forEach((r) => { if (r.d && r.at) { const k = `${r.d.getTime()}|${r.at}`; dup.set(k, (dup.get(k) || 0) + 1); } });
    const day = (ms) => new Date(ms).toLocaleDateString(LOCALE);
    const edited = meta.editingInfo?.dataLastEditDate || meta.editingInfo?.lastEditDate;
    chart('quality', checks([
      [t('דיווחים בשכבה'), num(rows.length)],
      [t('טווח התאריכים'), times.length ? `${day(Math.min(...times))} – ${day(Math.max(...times))}` : '–'],
      [t('עדכון אחרון של השכבה'), edited ? day(edited) : '–'],
      [t('בלי מיקום'), num(rows.filter((r) => !r.at).length), t('דיווחים כאלה לא מופיעים במפה.')],
      [t('בלי תאריך'), num(rows.length - dated.length)],
      [t('בלי אף פרפר'), num(rows.filter((r) => !r[cfg.total]).length), t('ייתכן שיצאו לספור ולא ראו פרפרים, וייתכן שהדיווח לא הושלם. הדיווחים נכללים בממוצע.')],
      [t('יותר מ-200 פרפרים בדיווח'), num(rows.filter((r) => r[cfg.total] > 200).length), t('מספר חריג. ייתכן שהוא נכון וייתכן שזו טעות הקלדה. הוא נכלל בסכומים.')],
      [t('חשד לכפילות (אותו זמן ומקום)'), num([...dup.values()].filter((n) => n > 1).reduce((a, n) => a + n - 1, 0)), t('דיווחים מאותו רגע ומאותו מקום, שאולי נשלחו פעמיים. הם נכללים בסכומים.')],
      ...cfg.groups.map(([f, title]) => [`${t('שדה חסר')}: ${t(title)}`, num(rows.filter((r) => r[f] === null || r[f] === undefined || r[f] === '').length), t('המדווח לא מילא את הפרט הזה, והדיווח לא מופיע בתרשים שלו.')]),
    ]));
  }

  function draw(withMap = true) {
    showPage();
    const now = rows.filter((r) => match(r));
    showPlaces(now);
    const seen = filter.species ? (now.length ? 1 : 0) : species.filter((s) => now.some((r) => r[s.key] > 0)).length;
    const people = new Set(now.map((r) => String(r[cfg.reporter] || '').trim()).filter(Boolean)).size;
    const yearly = rows.filter((r) => match(r, 'year'));
    const perYearStats = years.map((y) => stats(yearly.filter((r) => r.year === y)));
    const all = { reports: now.length, count: sum(now, value), species: seen, avg: now.length ? sum(now, value) / now.length : 0, people };
    $('[data-kpis]').innerHTML = KPI.map(([k, l, d]) => kpiCard(l, num(all[k], d), { series: perYearStats.map((x) => (x.reports ? Number(x[k].toFixed(d)) : null)), years })).join('');
    $('[data-years]').innerHTML = [['', 'כל השנים'], ...years.map((y) => [y, y])].map(([v, l]) => `<button type="button" data-key="year" data-value="${v}" aria-pressed="${String(filter.year || '') === String(v)}">${l}</button>`).join('');
    $$('[data-f]').forEach((s) => { s.value = filter[s.dataset.f] || ''; s.classList.toggle('is-on', !!filter[s.dataset.f]); });
    const chips = Object.entries(filter);
    $('[data-active]').innerHTML = chips.length ? chips.map(([k, v]) => `<button type="button" data-drop="${k}"><span data-i18n-skip>${esc(filterName(k, v))}</span> ×</button>`).join('') + '<button type="button" data-reset>ניקוי הכול</button>' : '';
    $('[data-toggle-filters]').textContent = chips.length ? `${t('סינון')} (${chips.length})` : t('סינון');
    speciesCard(now);
    const forSpecies = rows.filter((r) => match(r, 'species'));
    const sp = species.map((s) => ({ key: s.key, label: s.name, value: view.share ? (forSpecies.length ? (100 * forSpecies.filter((r) => r[s.key] > 0).length) / forSpecies.length : 0) : sum(forSpecies, (r) => r[s.key]) })).filter((x) => x.value).sort((a, b) => b.value - a.value);
    bars('species', sp, 'species', { data: true, unit: view.share ? '%' : '', decimals: view.share ? 1 : 0 });
    const forYear = rows.filter((r) => match(r, 'year'));
    bars('year', years.map((y) => ({ key: y, label: String(y), value: measure(forYear.filter((r) => r.year === y)) })), 'year');
    const forPart = rows.filter((r) => match(r, 'part'));
    bars('hour', HOURS.map(([k, l, a, b]) => ({ key: k, label: l, value: measure(forPart.filter((r) => r.hour >= a && r.hour < b && r.hour !== null)) })), 'part');
    cfg.groups.forEach(([f]) => {
      const list = rows.filter((r) => match(r, f));
      bars(f, sortedValues(f).map((v) => ({ key: v, label: label(f, v), value: measure(list.filter((r) => r[f] === v)) })).filter((x) => x.value), f);
    });
    if (cfg.residence) bars('residence', top(rows.filter((r) => match(r, 'residence')), (r) => r[cfg.residence], 10), 'residence', { data: true });
    if (cfg.reporter) bars('reporter', top(rows.filter((r) => match(r, 'reporter')), (r) => r[cfg.reporter], 10), 'reporter', { data: true });
    matrix();
    table(now);
    infographics(now);
    timeline(); weekHeat(now); versus(); quality();
    if (days.length) { const u = $('[data-until]'); u.max = days.length - 1; if (view.until === null) { u.value = days.length - 1; $('[data-until-out]').textContent = t('כל התקופה'); } }
    if (view.page === 'map') map.resize();
    $$('[data-metric]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.metric === view.metric)));
    $$('[data-share-mode]').forEach((b) => b.setAttribute('aria-pressed', String(!!+b.dataset.shareMode === view.share)));
    $$('[data-heat]').forEach((b) => b.setAttribute('aria-pressed', String(!!+b.dataset.heat === view.heat)));
    if (withMap) { map.getSource('obs')?.setData(points()); map.getSource('obs-all')?.setData(points()); }
    const hash = new URLSearchParams({ ...filter, ...(view.page !== 'overview' ? { page: view.page } : {}), ...(view.metric !== 'reports' ? { metric: view.metric } : {}) }).toString();
    history.replaceState(null, '', `${location.pathname}${location.search}${hash ? `#${hash}` : ''}`);
  }

  // ייצוא הדיווחים המסוננים. בלי שמות ובלי פרטי קשר
  function csv() {
    const cell = (v) => { let s = String(v ?? ''); if (/^[=+@\t\r]/.test(s) || /^-[^\d]/.test(s)) s = `'${s}`; return `"${s.replace(/"/g, '""')}"`; };
    const source = cfg.partner === 'butterflies' ? t(BUTTERFLY_SOCIETY) : ''; // מי שהנתונים שלו, בכל שורה בקובץ
    const head = [t('מקור הנתונים'), t('תאריך'), 'lat', 'lon', t('פרפרים'), t('מינים'), ...cfg.groups.map((g) => t(g[1])), ...species.map((s) => s.name)];
    const body = rows.filter((r) => match(r)).map((r) => [source, r.d?.toISOString() || '', r.at?.[1], r.at?.[0], r[cfg.total], r.n, ...cfg.groups.map(([f]) => (r[f] ? t(label(f, r[f])) : '')), ...species.map((s) => r[s.key] || 0)]);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\ufeff' + [head, ...body].map((l) => l.map(cell).join(',')).join('\r\n')], { type: 'text/csv' }));
    a.download = 'butterfly-count.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }

  const set = (key, v) => { if (v === '' || filter[key] === v) delete filter[key]; else filter[key] = v; view.shown = 20; draw(); };
  const openRow = (id) => {
    const r = rows[id];
    if (!r?.at) return;
    view.page = 'map'; draw(false);
    $('.db-map').scrollIntoView({ behavior: 'smooth', block: 'center' });
    map.easeTo({ center: r.at, zoom: Math.max(13, map.getZoom()) });
    $$('.maplibregl-popup').forEach((p) => p.remove());
    popup(r, r.at);
  };
  root.addEventListener('click', (e) => {
    const on = (a) => e.target.closest(`[data-${a}]`);
    let b;
    if ((b = on('key'))) set(b.dataset.key, b.dataset.key === 'year' && b.dataset.value ? Number(b.dataset.value) : b.dataset.value);
    else if ((b = on('drop'))) set(b.dataset.drop, '');
    else if (on('reset')) { Object.keys(filter).forEach((k) => delete filter[k]); draw(); }
    else if ((b = on('metric'))) { view.metric = b.dataset.metric; draw(); }
    else if ((b = on('share-mode'))) { view.share = !!+b.dataset.shareMode; draw(); }
    else if ((b = on('heat'))) { view.heat = !!+b.dataset.heat; layersOn(); draw(false); }
    else if ((b = on('sort'))) { view.sort = b.dataset.sort; view.shown = 20; draw(false); }
    else if (on('more')) { view.shown += 30; draw(false); }
    else if (on('csv')) csv();
    else if ((b = on('tl'))) { view.tl = b.dataset.tl; timeline(); }
    else if (on('play')) play();
    else if ((b = on('cell'))) { const [s, y] = b.dataset.cell.split(':'); filter.species = s; filter.year = Number(y); draw(); }
    else if ((b = on('row'))) openRow(+b.dataset.row);
    else if ((b = on('toggle-filters'))) b.setAttribute('aria-expanded', String($('.db-filters').classList.toggle('is-open')));
    else if ((b = on('share'))) navigator.clipboard.writeText(location.href).then(() => { b.textContent = t('הקישור הועתק'); setTimeout(() => { b.textContent = t('העתקת קישור לתצוגה'); }, 2000); });
  });
  root.addEventListener('keydown', (e) => { const r = e.target.closest('[data-row]'); if (r && e.key === 'Enter') openRow(+r.dataset.row); });
  root.addEventListener('input', (e) => { if (e.target.matches('[data-until]')) { stop(); setUntil(Number(e.target.value)); } });
  root.addEventListener('change', (e) => {
    if (e.target.matches('[data-f]')) { if (e.target.value) filter[e.target.dataset.f] = e.target.value; else delete filter[e.target.dataset.f]; view.shown = 20; draw(); }
    if (e.target.matches('[data-cmp]')) { view[e.target.dataset.cmp] = Number(e.target.value); infographics(rows.filter((r) => match(r))); }
    if (e.target.matches('[data-inview]')) { view.inView = e.target.checked; bounds = map.getBounds(); draw(false); }
  });
  const tip = $('.db-tip');
  root.addEventListener('pointermove', (e) => {
    const b = e.pointerType === 'mouse' && e.target.closest('[data-tip]');
    tip.hidden = !b;
    if (b) { tip.textContent = b.dataset.tip; tip.style.left = `${Math.min(e.clientX + 12, innerWidth - tip.offsetWidth - 8)}px`; tip.style.top = `${e.clientY + 14}px`; }
  });
  addEventListener('hashchange', () => { Object.keys(filter).forEach((k) => delete filter[k]); readHash(); draw(); });
  draw();
  habitatsReady.then(() => showPlaces(rows.filter((r) => match(r))));
} catch (e) {
  console.warn(e);
  root.innerHTML = `<p class="own-loading">לא ניתן לטעון את הנתונים כרגע. נסו לרענן את הדף.</p><p class="own-loading">${backLink()}</p>`;
}
