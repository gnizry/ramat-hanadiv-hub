// דשבורד ניטור האלונים (oaks.html): 437 אלוני תבור ואלון מצוי בשלוש חלקות, 2009–2021.
// הנתונים: data/oaks.json (tools/build-oaks.py). לכל עץ ולכל שנה: [צפיפות עלווה %, עלים יבשים %, מטפסים %, בלוטים 0–3].
import { loadConfig } from './config.js';
import { renderLayout } from './layout.js';
import { lang, t } from './i18n.js';
import { esc, getJSON, miniMap, backLink } from './own-common.js';
import { placeMap } from './place-map.js';
import { lines, heat, stacked, donut, columns, scatter, diverging, legend, PALETTE } from './charts.js';
import { shell, kpiCard, checks } from './dash-shell.js';
import { kpiHelp } from './explain.js';
import { dataPanel } from './data-panel.js';
import { climatePage } from './oaks-climate.js';

const { site } = await loadConfig();
renderLayout('apps', site);
const root = document.getElementById('oaks');
const PUB = 'https://services1.arcgis.com/8lB32dT1LAPsoSlg/arcgis/rest/services/RHOaksMonitoringPublicView/FeatureServer';
const num = (v, d = 0) => (v === null || v === undefined || Number.isNaN(v) ? '–' : Number(v).toLocaleString('en-US', { maximumFractionDigits: d }));
const avg = (l) => (l.length ? l.reduce((s, v) => s + v, 0) / l.length : null);
// מחלקות צפיפות עלווה: צבע ושם
const CLASSES = [['ללא עלווה', '#6b625b', (v) => v === 0], ['1–25%', '#d98e3c', (v) => v > 0 && v <= 25], ['26–50%', '#d9c64a', (v) => v > 25 && v <= 50], ['51–75%', '#8cbb4a', (v) => v > 50 && v <= 75], ['76–100%', '#2f7d4a', (v) => v > 75]];
const classOf = (v) => (v === null || v === undefined ? -1 : CLASSES.findIndex((c) => c[2](v)));
const ACORNS = [['ללא בלוטים', '#d9d3c4'], ['מעט בלוטים', '#d8b160'], ['כמות בינונית של בלוטים', '#b9822f'], ['שפע בלוטים', '#7a4d14']];
const DRY = [['0–5%', '#2f7d4a', (v) => v <= 5], ['6–20%', '#b9c14a', (v) => v > 5 && v <= 20], ['21–50%', '#d98e3c', (v) => v > 20 && v <= 50], ['51–100%', '#a8432a', (v) => v > 50]];
const STATUS = { 'חי': '#2f7d4a', 'במצב קשה': '#d98e3c', 'מת': '#6b625b', 'לא נמצא': '#b5bfc4', '': '#dfe5e7' };
const plotName = (p) => `${t('חלקה')} ${p}`;

try {
  const D = await getJSON('data/oaks.json');
  const YEARS = D.years;
  const state = { view: 'overview', plot: '', status: '', alive: false, year: YEARS.at(-1), metric: 0, tree: null, pick: { climate: 'rain', tree: 'change' } };
  const val = (tr, y, m = 0) => { const v = tr.s[y]?.[m]; return v === undefined || v === null || (state.alive && m === 0 && v === 0) ? null : v; };
  const trees = () => D.trees.filter((tr) => (!state.plot || tr.p === Number(state.plot)) && (!state.status || tr.status === state.status));
  const values = (list, y, m) => list.map((tr) => val(tr, y, m)).filter((v) => v !== null);
  const yearsWith = (m, list = D.trees) => YEARS.filter((y) => list.some((tr) => tr.s[y]?.[m] !== null && tr.s[y]?.[m] !== undefined));
  const last = (tr, m = 0) => { for (let i = YEARS.length - 1; i >= 0; i--) { const v = tr.s[YEARS[i]]?.[m]; if (v !== null && v !== undefined) return { v, y: YEARS[i] }; } return null; };
  const first = (tr, m = 0) => { for (const y of YEARS) { const v = tr.s[y]?.[m]; if (v !== null && v !== undefined) return { v, y }; } return null; };

  const card = (title, body, { note = '', cls = '' } = {}) => `<section class="db-card ${cls}"><header><h2>${title}</h2></header>${note ? `<p class="db-note">${note}</p>` : ''}${body || `<p class="db-empty">${t('אין נתונים בסינון הזה')}</p>`}</section>`;
  const plotsShown = () => [...new Set(trees().map((tr) => tr.p))].sort();
  const perPlot = (m, ys) => plotsShown().filter((p) => trees().some((tr) => tr.p === p && ys.some((y) => val(tr, y, m) !== null))).map((p, i) => ({ name: plotName(p), color: PALETTE[i], values: ys.map((y) => { const a = avg(values(trees().filter((tr) => tr.p === p), y, m)); return a === null ? null : Math.round(a * 10) / 10; }) }));
  const shares = (ys, m, classes) => ys.map((y) => { const v = values(trees(), y, m); return { label: String(y), values: classes.map((c, i) => v.filter((x) => (c[2] ? c[2](x) : x === i)).length) }; });
  const keys = (classes) => classes.map((c) => ({ label: t(c[0]), color: c[1] }));

  // --- מה המצב ---
  function overview() {
    const list = trees(), cy = yearsWith(0), ay = yearsWith(3);
    const series = (m, ys) => ys.map((y) => { const a = avg(values(list, y, m)); return a === null ? null : Math.round(a * 10) / 10; });
    const now = (m) => series(m, yearsWith(m)).at(-1);
    const alive = list.filter((tr) => tr.status === 'חי' || tr.status === 'במצב קשה').length;
    const statusItems = Object.entries(STATUS).map(([k, color]) => ({ label: t(k || 'לא צוין'), color, value: list.filter((tr) => tr.status === k).length })).filter((x) => x.value);
    const heatRows = plotsShown().map((p) => ({ label: plotName(p), cells: cy.map((y) => { const a = avg(values(list.filter((tr) => tr.p === p), y, 0)); return a === null ? null : { v: a, text: num(a), tip: `${plotName(p)} · ${y}: ${num(a, 1)}%` }; }) }));
    return `${kpiHelp()}<div class="db-kpis">
        ${kpiCard(t('עצים בניטור'), num(list.length), { sub: `${num(plotsShown().length)} ${t('חלקות')}` })}
        ${kpiCard(t('עצים חיים במצב האחרון'), `${num((100 * alive) / (list.length || 1))}%`, { sub: `${num(alive)} / ${num(list.length)}` })}
        ${kpiCard(t('צפיפות עלווה ממוצעת'), `${num(now(0))}%`, { series: series(0, cy), years: cy })}
        ${kpiCard(t('עלים יבשים בממוצע'), `${num(now(1))}%`, { series: series(1, yearsWith(1)), years: yearsWith(1) })}
        ${kpiCard(t('עצים עם בלוטים'), `${num((100 * values(list, ay.at(-1), 3).filter((v) => v > 0).length) / (values(list, ay.at(-1), 3).length || 1))}%`, { series: ay.map((y) => { const v = values(list, y, 3); return v.length ? Math.round((100 * v.filter((x) => x > 0).length) / v.length) : null; }), years: ay })}
        ${kpiCard(t('זריעי אלון שתועדו'), num(D.seeds.length), { sub: t('סקר זריעים') })}
      </div>
      <div class="db-grid">
        ${card(t('צפיפות העלווה לפי חלקה'), lines(cy.map(String), perPlot(0, cy), { unit: '%' }), { note: t('ממוצע אחוז צפיפות העלווה של העצים שנדגמו בכל שנה. בשנים 2009–2011 ההערכה הייתה בקטגוריות, ולכן ההשוואה אליהן גסה.') })}
        ${card(t('מצב העצים היום'), donut(statusItems, { center: num(list.length), sub: t('עצים') }))}
      </div>
      ${card(t('חלקה מול שנה'), heatRows.length ? heat(heatRows, cy.map(String)) : '', { note: t('משבצת כהה יותר: עלווה צפופה יותר.') })}
      ${card(t('כמה עצים בכל דרגת עלווה'), stacked(shares(cy, 0, CLASSES), keys(CLASSES)), { note: t('החלק של כל דרגה מתוך העצים שנדגמו באותה שנה.') })}`;
  }

  // --- גלריה ---
  // פס לכל עץ: שורה לעץ, עמודה לשנה, צבע לפי דרגת העלווה
  function stripes() {
    const ys = yearsWith(0);
    const list = [...trees()].sort((a, b) => a.p - b.p || (last(b)?.v ?? -1) - (last(a)?.v ?? -1));
    const cw = 100, rh = 3, L = 70, W = L + ys.length * cw;
    let y = 22, body = '', prev = null;
    list.forEach((tr) => {
      if (tr.p !== prev) { y += prev === null ? 0 : 14; body += `<text x="0" y="${y + 11}" class="ch-axis">${esc(plotName(tr.p))}</text>`; prev = tr.p; }
      body += `<g data-tree="${tr.p}-${tr.t}" data-tip="${esc(`${plotName(tr.p)} · ${t('עץ')} ${tr.t}`)}">${ys.map((yy, i) => { const c = classOf(tr.s[yy]?.[0]); return `<rect x="${L + i * cw}" y="${y}" width="${cw - 3}" height="${rh}" fill="${c < 0 ? '#eef1f2' : CLASSES[c][1]}"/>`; }).join('')}</g>`;
      y += rh + 0.5;
    });
    return `<svg viewBox="0 0 ${W} ${y + 4}" direction="ltr" class="ig-svg ok-stripes">${ys.map((yy, i) => `<text x="${L + i * cw + cw / 2}" y="14" text-anchor="middle" class="ch-axis">${yy}</text>`).join('')}${body}</svg>${legend([...keys(CLASSES), { label: t('לא נדגם'), color: '#eef1f2' }])}`;
  }
  // זרימה: מאיזו דרגה לאיזו דרגה עברו העצים בין ארבע נקודות זמן
  function flow() {
    const ys = [2011, 2015, 2018, 2021].filter((y) => YEARS.includes(y));
    const list = trees().filter((tr) => ys.every((y) => tr.s[y]?.[0] !== null && tr.s[y]?.[0] !== undefined));
    const all = trees().filter((tr) => tr.s[ys[0]]?.[0] !== undefined);
    const cls = (tr, y) => { const c = classOf(tr.s[y]?.[0]); return c < 0 ? 5 : c; };
    if (!all.length) return '';
    const names = [...CLASSES, ['לא נדגם', '#cfd6d9']];
    const W = 900, H = 420, bw = 16, gap = 8, x = (i) => 40 + (i * (W - 80 - bw)) / (ys.length - 1);
    const cols = ys.map((y) => { const n = names.map((_, c) => all.filter((tr) => cls(tr, y) === c).length); let top = 24; const scale = (H - 40 - gap * 5) / all.length; return n.map((v) => { const box = { y: top, h: v * scale, n: v, out: top, in: top, scale }; top += box.h + (v ? gap : 0); return box; }); });
    let body = '';
    for (let i = 0; i < ys.length - 1; i++) {
      names.forEach((_, a) => names.forEach((__, b) => {
        const n = all.filter((tr) => cls(tr, ys[i]) === a && cls(tr, ys[i + 1]) === b).length;
        if (!n) return;
        const s = cols[i][a], d = cols[i + 1][b], h = n * s.scale, x0 = x(i) + bw, x1 = x(i + 1), m = (x0 + x1) / 2;
        body += `<path d="M${x0} ${s.out}C${m} ${s.out} ${m} ${d.in} ${x1} ${d.in}L${x1} ${d.in + h}C${m} ${d.in + h} ${m} ${s.out + h} ${x0} ${s.out + h}Z" fill="${names[a][1]}" fill-opacity=".42" data-tip="${esc(`${t(names[a][0])} (${ys[i]}) → ${t(names[b][0])} (${ys[i + 1]}): ${n}`)}"/>`;
        s.out += h; d.in += h;
      }));
    }
    ys.forEach((y, i) => { body += `<text x="${x(i) + bw / 2}" y="14" text-anchor="middle" class="ch-axis">${y}</text>` + cols[i].map((c, k) => (c.n ? `<rect x="${x(i)}" y="${c.y}" width="${bw}" height="${c.h}" rx="3" fill="${names[k][1]}" data-tip="${esc(`${y} · ${t(names[k][0])}: ${c.n}`)}"/>` : '')).join(''); });
    return `<svg viewBox="0 0 ${W} ${H}" direction="ltr" class="ig-svg ok-flow">${body}</svg>${legend(keys(names))}<p class="db-note"><span>${t('עצים עם נתונים בכל ארבע השנים')}:</span> <bdi dir="ltr">${num(list.length)} / ${num(all.length)}</bdi></p>`;
  }
  function gallery() {
    const list = trees(), cy = yearsWith(0), ay = yearsWith(3), dy = yearsWith(1), cly = yearsWith(2);
    // כמה עצים עלו או ירדו ביותר מ-10 נקודות מהשנה הקודמת
    const moves = cy.slice(1).map((y, i) => { const d = list.map((tr) => { const a = val(tr, cy[i], 0), b = val(tr, y, 0); return a === null || b === null ? 0 : b - a; }); return { label: String(y), up: d.filter((v) => v > 10).length, down: d.filter((v) => v < -10).length }; });
    const dots = list.map((tr, i) => ({ tr, i, v: last(tr) })).filter((x) => x.v && x.tr.h).map((x) => ({ x: x.tr.h, y: x.v.v + ((x.i % 7) - 3) * 0.7, color: CLASSES[classOf(x.v.v)][1], tip: `${plotName(x.tr.p)} · ${t('עץ')} ${x.tr.t}: ${x.tr.h} ${t('ס"מ')}, ${x.v.v}% (${x.v.y})` }));
    const stems = [...new Set(list.map((tr) => tr.stems).filter(Boolean))].sort((a, b) => a - b);
    const waffle = (() => { const n = list.length || 1; let out = []; Object.entries(STATUS).forEach(([k, c]) => { const v = list.filter((tr) => tr.status === k).length; out.push(...Array(Math.round((100 * v) / n)).fill([k, c, v])); }); return `<div class="ok-waffle">${out.slice(0, 100).map(([k, c, v]) => `<i style="background:${c}" data-tip="${esc(`${t(k || 'לא צוין')}: ${v}`)}"></i>`).join('')}</div>${legend(Object.entries(STATUS).filter(([k]) => list.some((tr) => tr.status === k)).map(([k, color]) => ({ label: t(k || 'לא צוין'), color })))}`; })();
    return `${card(t('פס לכל אלון'), stripes(), { note: t('כל שורה היא עץ אחד לאורך השנים. לחיצה על שורה פותחת את כרטיס העץ.') })}
      ${card(t('מסלולי העצים בין דרגות העלווה'), flow(), { note: t('רוחב הזרם הוא מספר העצים שעברו מדרגה לדרגה.') })}
      <div class="db-grid">
        ${card(t('שנות בלוטים'), stacked(shares(ay, 3, ACORNS), keys(ACORNS)), { note: t('אלונים מניבים בגלים: יש שנות שפע ושנים דלות.') })}
        ${card(t('עלים יבשים'), stacked(shares(dy, 1, DRY), keys(DRY)))}
        ${card(t('מי השתפר ומי התדרדר'), diverging(moves, t('עלו'), t('ירדו')), { note: t('מספר העצים שצפיפות העלווה שלהם השתנתה ביותר מ-10 נקודות מהמדידה הקודמת.') })}
        ${card(t('כיסוי מטפסים על הצמרת'), lines(cly.map(String), perPlot(2, cly), { unit: '%' }))}
        ${card(t('גובה העץ מול העלווה'), dots.length ? scatter(dots) : '', { note: t('ימינה: עץ גבוה יותר. למעלה: עלווה צפופה יותר (במדידה האחרונה).') })}
        ${card(t('כמה גזעים לאלון'), columns(stems.map((s) => ({ label: String(s), value: list.filter((tr) => tr.stems === s).length }))), { note: t('אלונים שנכרתו או נשרפו בעבר צומחים מחדש בכמה גזעים.') })}
        ${card(t('מתוך כל 100 עצים'), waffle)}
      </div>`;
  }

  // --- כרטיס עץ ---
  function treePage() {
    const list = trees();
    const tr = list.find((x) => `${x.p}-${x.t}` === state.tree) || list.find((x) => x.status === 'חי') || list[0];
    if (!tr) return card(t('עץ־עץ'), '');
    state.tree = `${tr.p}-${tr.t}`;
    const ys = YEARS.filter((y) => tr.s[y]);
    const series = [[0, 'צפיפות עלווה', '#2f7d4a'], [1, 'עלים יבשים', '#d98e3c'], [2, 'מטפסים', '#6a4ce2']].map(([m, n, color]) => ({ name: t(n), color, values: ys.map((y) => tr.s[y][m]) }));
    const acorn = ys.filter((y) => tr.s[y][3] !== null).map((y) => `<span data-tip="${esc(t(ACORNS[tr.s[y][3]][0]))}"><i style="background:${ACORNS[tr.s[y][3]][1]};--s:${8 + tr.s[y][3] * 8}px"></i><small>${y}</small></span>`).join('');
    const facts = [['מצב', t(tr.status || 'לא צוין')], ['גובה', tr.h ? `${num(tr.h)} ${t('ס"מ')}` : '–'], ['מספר גזעים', num(tr.stems)], ['שנות מדידה', num(ys.length)]];
    return `<section class="db-card"><header><h2>${t('עץ')} ${tr.t} · ${plotName(tr.p)}</h2><div class="ok-pick"><button type="button" class="db-btn" data-step="-1">${t('הקודם')}</button><select data-pick-tree aria-label="${t('בחירת עץ')}">${list.map((x) => `<option value="${x.p}-${x.t}"${x === tr ? ' selected' : ''}>${esc(`${plotName(x.p)} · ${x.t}`)}</option>`).join('')}</select><button type="button" class="db-btn" data-step="1">${t('הבא')}</button></div></header>
        <dl class="ok-facts">${facts.map(([k, v]) => `<div><dt>${t(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
        <div class="ok-photos" data-photos="${tr.oid}"><p class="db-note">${t('טוען תמונות…')}</p></div></section>
      ${card(t('העץ לאורך השנים'), lines(ys.map(String), series, { unit: '%' }))}
      ${acorn ? card(t('בלוטים'), `<div class="ok-acorns">${acorn}</div>`, { note: t('עיגול גדול יותר: יותר בלוטים.') }) : ''}`;
  }
  // תמונות העץ והדיגומים שלו, ישירות מהשכבה הציבורית
  async function photos() {
    const host = root.querySelector('[data-photos]');
    if (!host) return;
    const tr = D.trees.find((x) => String(x.oid) === host.dataset.photos);
    try {
      const att = async (layer, ids) => (ids.length ? (await getJSON(`${PUB}/${layer}/queryAttachments?${new URLSearchParams({ objectIds: ids.join(','), f: 'json' })}`)).attachmentGroups || [] : []);
      const visits = (await getJSON(`${PUB}/1/query?${new URLSearchParams({ where: `parentglobalid='${tr.gid}'`, outFields: 'objectid,SamplingDate', returnGeometry: 'false', f: 'json' })}`)).features;
      const when = new Map(visits.map((f) => [f.attributes.objectid, new Date(f.attributes.SamplingDate).getFullYear()]));
      const [own, later] = await Promise.all([att(0, [tr.oid]), att(1, [...when.keys()])]);
      const list = [...later.flatMap((g) => g.attachmentInfos.map((a) => ({ url: `${PUB}/1/${g.parentObjectId}/attachments/${a.id}`, label: when.get(g.parentObjectId) }))).sort((a, b) => a.label - b.label),
        ...own.flatMap((g) => g.attachmentInfos.map((a) => ({ url: `${PUB}/0/${g.parentObjectId}/attachments/${a.id}`, label: '' })))];
      if (!host.isConnected) return;
      host.innerHTML = list.length ? list.map((p) => `<figure><a href="${esc(p.url)}" target="_blank" rel="noopener"><img src="${esc(p.url)}?w=500" loading="lazy" alt="${esc(`${t('עץ')} ${tr.t}`)}"></a><figcaption>${p.label}</figcaption></figure>`).join('') : `<p class="db-note">${t('אין תמונות לעץ הזה.')}</p>`;
    } catch { if (host.isConnected) host.innerHTML = `<p class="db-note">${t('לא ניתן לטעון את התמונות כרגע.')}</p>`; }
  }

  // --- מפה עם הנפשה לאורך השנים ---
  let map = null, timer = null;
  const stop = () => { clearInterval(timer); timer = null; const b = root.querySelector('[data-play]'); if (b) b.textContent = t('הפעלה'); };
  const geo = () => ({ type: 'FeatureCollection', features: trees().filter((tr) => tr.xy).map((tr) => { const c = classOf(tr.s[state.year]?.[0]); return { type: 'Feature', geometry: { type: 'Point', coordinates: tr.xy }, properties: { id: `${tr.p}-${tr.t}`, color: c < 0 ? '#ffffff' : CLASSES[c][1], faded: c < 0 ? 1 : 0, text: `${plotName(tr.p)} · ${t('עץ')} ${tr.t}${c < 0 ? '' : ` · ${tr.s[state.year][0]}%`}` } }; }) });
  function drawMap() {
    root.querySelector('[data-year-label]').textContent = state.year;
    root.querySelector('[data-year]').value = yearsWith(0).indexOf(state.year);
    if (map) { map.getSource('trees')?.setData(geo()); map.resize(); return; }
    map = miniMap(root.querySelector('.db-map'), { center: [34.945, 32.552], zoom: 14, maxZoom: 20 });
    map.on('load', () => {
      map.addSource('ortho', { type: 'raster', tiles: ['https://tiles.arcgis.com/tiles/8lB32dT1LAPsoSlg/arcgis/rest/services/RHOrtho2025/MapServer/tile/{z}/{y}/{x}'], tileSize: 256, minzoom: 12, maxzoom: 20 });
      map.addLayer({ id: 'ortho', type: 'raster', source: 'ortho' });
      map.addSource('plots', { type: 'geojson', data: { type: 'FeatureCollection', features: D.plots.map((p) => ({ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: p.rings } })) } });
      map.addLayer({ id: 'plots', type: 'line', source: 'plots', paint: { 'line-color': '#ffd400', 'line-width': 2.5 } });
      map.addSource('seeds', { type: 'geojson', data: { type: 'FeatureCollection', features: D.seeds.map((s) => ({ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: s.xy } })) } });
      map.addLayer({ id: 'seeds', type: 'circle', source: 'seeds', layout: { visibility: 'none' }, paint: { 'circle-color': '#00e0ff', 'circle-radius': 3.5, 'circle-stroke-color': '#000', 'circle-stroke-width': 1 } });
      map.addSource('trees', { type: 'geojson', data: geo() });
      map.addLayer({ id: 'trees', type: 'circle', source: 'trees', paint: { 'circle-color': ['get', 'color'], 'circle-opacity': ['case', ['==', ['get', 'faded'], 1], 0.35, 0.95], 'circle-radius': ['interpolate', ['linear'], ['zoom'], 13, ['case', ['==', ['get', 'faded'], 1], 1.5, 3], 16, ['case', ['==', ['get', 'faded'], 1], 3, 6], 19, ['case', ['==', ['get', 'faded'], 1], 6, 11]], 'circle-stroke-color': '#fff', 'circle-stroke-width': ['case', ['==', ['get', 'faded'], 1], 0.5, 1.2], 'circle-stroke-opacity': ['case', ['==', ['get', 'faded'], 1], 0.5, 1] } });
      const pts = D.trees.filter((tr) => tr.xy).map((tr) => tr.xy);
      map.fitBounds(pts.reduce((b, c) => b.extend(c), new maplibregl.LngLatBounds(pts[0], pts[0])), { padding: 40, duration: 0 });
      const popup = new maplibregl.Popup({ closeButton: false });
      map.on('mousemove', 'trees', (e) => { map.getCanvas().style.cursor = 'pointer'; popup.setLngLat(e.lngLat).setText(e.features[0].properties.text).addTo(map); });
      map.on('mouseleave', 'trees', () => { map.getCanvas().style.cursor = ''; popup.remove(); });
      map.on('click', 'trees', (e) => { popup.remove(); openTree(e.features[0].properties.id); });
    });
  }

  function quality() {
    const cov = yearsWith(0).map((y) => ({ label: String(y), value: D.trees.filter((tr) => tr.s[y]?.[0] !== null && tr.s[y]?.[0] !== undefined).length }));
    return `${card(t('כמה עצים נמדדו בכל שנה'), columns(cov), { note: t('לא כל עץ נמדד בכל שנה. ב-2013 חלקה אחת לא נדגמה, ובשנים האחרונות עצים מתים או שלא נמצאו אינם נמדדים. לכן ממוצע שעולה יכול לנבוע גם מהרכב העצים שנמדדו.') })}
      ${card(t('איכות הנתונים'), checks([
        [t('עצים בנתונים'), num(D.trees.length)],
        [t('שנות ניטור'), `<bdi dir="ltr">${YEARS[0]} → ${YEARS.at(-1)}</bdi>`],
        [t('שיטת ההערכה'), '2009–2011', t('צפיפות העלווה ועלים יבשים נרשמו בקטגוריות, והומרו לאחוזים. משנת 2013 נרשמו אחוזים.')],
        [t('עצים בלי סטטוס'), num(D.trees.filter((tr) => !tr.status).length)],
        [t('אחרי 2021'), '–', t('בשכבות הציבוריות אין מדידות חדשות יותר.')],
      ]))}
      <p class="db-note hb-source"><span>${t('הנתונים עודכנו בתאריך')}</span> <b data-i18n-skip>${new Date(D.updated).toLocaleDateString('he-IL')}</b></p>`;
  }

  // --- מבנה הדף ---
  root.innerHTML = `<section class="page-head">${backLink()}<h1>${t('ניטור אלונים')}</h1><p>${t('מצב האלונים בשלוש חלקות ניטור בפארק הטבע, משנת 2009: צפיפות העלווה, עלים יבשים, מטפסים, בלוטים וזריעים.')}</p></section><div class="db"></div><div class="db-tip" hidden></div>`;
  const $ = (s) => root.querySelector(s);
  const PAGES = [['overview', 'מה המצב?', 'dashboard'], ['climate', 'גשם ואקלים', 'rain'], ['gallery', 'גלריית תרשימים', 'pie-chart'], ['map', 'איפה?', 'map'], ['tree', 'עץ־עץ', 'tree'], ['data', 'כל הנתונים', 'table'], ['quality', 'כמה לסמוך?', 'check-shield']];
  const nodes = Object.fromEntries(PAGES.map(([id]) => { const e = document.createElement('div'); e.className = 'hb-over'; return [id, e]; }));
  nodes.map.innerHTML = `<section class="db-card"><header><h2><span>${t('צפיפות העלווה בשנת')}</span> <span data-year-label></span></h2><label class="db-check"><input type="checkbox" data-seeds> ${t('הצגת זריעים')}</label></header>
    <div class="ok-time"><button type="button" class="db-btn" data-play>${t('הפעלה')}</button><input type="range" data-year min="0" max="${yearsWith(0).length - 1}" step="1" aria-label="${t('שנה')}"></div>
    ${legend([...keys(CLASSES), { label: t('לא נדגם'), color: '#eef1f2' }])}<div class="db-map"></div></section>`;
  const bar = document.createElement('div');
  bar.className = 'mn-bar ok-bar';
  bar.innerHTML = `<label>${t('חלקה')}<select data-k="plot"><option value="">${t('הכול')}</option>${D.plots.map((p) => `<option value="${p.id}">${plotName(p.id)}</option>`).join('')}</select></label>
    <label>${t('מצב העץ')}<select data-k="status"><option value="">${t('הכול')}</option>${Object.keys(STATUS).filter(Boolean).map((k) => `<option value="${k}">${t(k)}</option>`).join('')}</select></label>
    <label class="db-check"><input type="checkbox" data-k="alive"> ${t('ממוצעים בלי עצים חסרי עלווה')}</label>
    <button type="button" class="db-btn" data-reset>${t('ניקוי הסינון')}</button>`;
  const show = shell($('.db'), PAGES.map(([id, title, icon]) => ({ id, title: t(title), icon, nodes: [nodes[id]] })), { bar, onNav: (id) => { state.view = id; draw(); scrollTo({ top: 0 }); } });
  const table = dataPanel(nodes.data, {
    columns: [t('חלקה'), t('עץ'), t('שנה'), t('צפיפות עלווה'), t('עלים יבשים'), t('מטפסים'), t('בלוטים'), t('מצב העץ')],
    rows: () => trees().flatMap((tr) => Object.entries(tr.s).map(([y, v]) => [tr.p, tr.t, Number(y), v[0] ?? '', v[1] ?? '', v[2] ?? '', v[3] === null ? '' : t(ACORNS[v[3]][0]), tr.status ? t(tr.status) : ''])),
    name: 'oaks', layers: [{ title: 'ניטור אלונים', key: 'cc2251eb963d424fbbd39fb13229cfee' }],
  });

  // איפה החלקות והעצים. צבע העץ לפי מצבו, ולחיצה על חלקה מסננת
  const where = placeMap((pick) => { if (pick.startsWith('tree:')) return openTree(pick.slice(5)); state.plot = String(state.plot) === pick ? '' : pick; bar.querySelector('[data-k="plot"]').value = state.plot; draw(); });
  function showPlaces() {
    if (state.view === 'data') nodes.data.prepend(where.el); else nodes.overview.querySelector('.db-kpis')?.after(where.el);
    where.update({ title: t('איפה החלקות והעצים'), note: t('כל נקודה היא עץ, בצבע לפי מצבו. לחיצה על חלקה מסננת את העמוד, ולחיצה על עץ פותחת את התמונות וההיסטוריה שלו.'), fit: 'areas',
      areas: D.plots.map((p) => ({ rings: p.rings, color: '#c9a400', label: plotName(p.id), pick: String(p.id), text: plotName(p.id) })),
      points: trees().filter((tr) => tr.xy).map((tr) => ({ at: tr.xy, color: STATUS[tr.status] || STATUS[''], r: 4, pick: `tree:${tr.p}-${tr.t}`, text: `${plotName(tr.p)} · ${t('עץ')} ${tr.t}` })),
      key: Object.entries(STATUS).filter(([k]) => k).map(([k, color]) => ({ label: t(k), color })) });
  }
  function openTree(id) { state.tree = id; state.view = 'tree'; draw(); scrollTo({ top: 0 }); }
  function draw() {
    if (!PAGES.some(([id]) => id === state.view)) state.view = 'overview';
    stop();
    show(state.view);
    bar.hidden = state.view === 'quality';
    if (state.view === 'overview') { nodes.overview.innerHTML = overview(); showPlaces(); }
    else if (state.view === 'climate') climate();
    else if (state.view === 'gallery') nodes.gallery.innerHTML = gallery();
    else if (state.view === 'tree') { nodes.tree.innerHTML = treePage(); photos(); }
    else if (state.view === 'quality') nodes.quality.innerHTML = quality();
    else if (state.view === 'data') { table(); showPlaces(); }
    else drawMap();
    const p = new URLSearchParams({ view: state.view, ...(state.plot && { plot: state.plot }), ...(state.view === 'tree' && state.tree && { tree: state.tree }) });
    history.replaceState(null, '', `${location.pathname}${location.search}#${p}`);
  }

  const climate = () => climatePage(nodes.climate, { trees, val, years: yearsWith(0), pick: state.pick });
  root.addEventListener('click', (e) => {
    const cell = e.target.closest('[data-cl]');
    if (cell) { const [c, m] = cell.dataset.cl.split('|'); Object.assign(state.pick, { climate: c, tree: m }); return climate(); }
    const tr = e.target.closest('[data-tree]');
    if (tr) return openTree(tr.dataset.tree);
    const step = e.target.closest('[data-step]');
    if (step) { const l = trees(), i = l.findIndex((x) => `${x.p}-${x.t}` === state.tree), n = l[(i + Number(step.dataset.step) + l.length) % l.length]; state.tree = `${n.p}-${n.t}`; return draw(); }
    if (e.target.closest('[data-reset]')) { Object.assign(state, { plot: '', status: '', alive: false }); bar.querySelectorAll('select').forEach((s) => { s.value = ''; }); bar.querySelector('input').checked = false; return draw(); }
    if (e.target.closest('[data-play]')) {
      if (timer) return stop();
      const ys = yearsWith(0);
      if (state.year === ys.at(-1)) state.year = ys[0];
      e.target.closest('[data-play]').textContent = t('עצירה');
      drawMap();
      timer = setInterval(() => { const i = ys.indexOf(state.year); if (i >= ys.length - 1) return stop(); state.year = ys[i + 1]; drawMap(); }, 1100);
    }
  });
  root.addEventListener('change', (e) => {
    if (e.target.dataset.clPick) { state.pick[e.target.dataset.clPick] = e.target.value; return climate(); }
    const k = e.target.dataset.k;
    if (k) { state[k] = k === 'alive' ? e.target.checked : e.target.value; draw(); }
    else if (e.target.matches('[data-pick-tree]')) { state.tree = e.target.value; draw(); }
    else if (e.target.matches('[data-seeds]')) map?.setLayoutProperty('seeds', 'visibility', e.target.checked ? 'visible' : 'none');
  });
  root.addEventListener('input', (e) => { if (e.target.matches('[data-year]')) { stop(); state.year = yearsWith(0)[Number(e.target.value)]; drawMap(); } });
  const tip = $('.db-tip');
  root.addEventListener('pointermove', (e) => {
    const b = e.pointerType === 'mouse' && e.target.closest('[data-tip]');
    tip.hidden = !b;
    if (b) { tip.textContent = b.dataset.tip; tip.style.left = `${Math.min(e.clientX + 12, innerWidth - tip.offsetWidth - 8)}px`; tip.style.top = `${e.clientY + 14}px`; }
  });
  const hash = new URLSearchParams(location.hash.slice(1));
  if (hash.get('view')) state.view = hash.get('view');
  if (hash.get('plot')) { state.plot = hash.get('plot'); bar.querySelector('[data-k="plot"]').value = state.plot; }
  if (hash.get('tree')) state.tree = hash.get('tree');
  draw();
} catch (e) {
  console.warn(e);
  root.innerHTML = `<p class="own-loading">לא ניתן לטעון את הנתונים כרגע. נסו לרענן את הדף.</p><p class="own-loading">${backLink()}</p>`;
}
