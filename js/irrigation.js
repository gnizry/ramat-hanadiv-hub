// השקיה בגנים: איזה ראש מערכת ואיזה מגוף משקים כל שטח, ומה מושפע מתקלה בקו, בראש או במגוף.
// הנתונים נקראים חי מהשכבות של הגנים, ולכן תיקון ב-ArcGIS מופיע כאן ברענון. חישוב הרשת: js/irrigation-net.js
import { loadConfig } from './config.js';
import { renderLayout } from './layout.js';
import { lang, t } from './i18n.js';
import { esc, getJSON } from './own-common.js';
import { localizeMap } from './basemap-labels.js';
import { canDraw } from './no-map.js';
import { exportButtons } from './table-export.js';
import { buildNet, meters, BRANCH } from './irrigation-net.js';
import { info } from './explain.js';

const { site } = await loadConfig();
renderLayout('apps', site, { footer: false });
const ORG = 'https://services1.arcgis.com/8lB32dT1LAPsoSlg/arcgis/rest/services';
const AREAS = `${ORG}/Ramat_Hanadiv_Memorial_Gardens_Distribution_Public/FeatureServer/9`;
const WATER = `${ORG}/Memorial_Gardens_Water_Facilities_View/FeatureServer/0`;
const LINES = `${ORG}/Memorial_Gardens_Water_Lines/FeatureServer/5`;

const root = document.getElementById('irrigation'), body = root.querySelector('.gd-body'), panel = root.querySelector('.gd-panel'), tabs = root.querySelector('.gd-tabs');
const num = (v, d = 0) => Number(v || 0).toLocaleString('en-US', { maximumFractionDigits: d });
const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
// שטח גדול בדונם, שטח קטן במ"ר
const size = (m2) => (m2 >= 1000 ? `<bdi>${num(m2 / 1000, 1)}</bdi> ${t('דונם')}` : `<bdi>${num(m2)}</bdi> ${t('מ"ר')}`);
// אותו ראש נכתב בשכבות בכמה צורות: IE8 ו-IE08, רווחים, ירידת שורה
const codeOf = (s) => { const m = clean(s).toUpperCase().match(/^([A-Z]+)\s*0*(\d+)$/); return m ? m[1] + m[2].padStart(2, '0') : clean(s); };
const PLANTED = ['עונתיים', 'מדשאות', 'שיחים', 'שיחים חסכנים', 'חורשה מושקת']; // לפי סדר הדחיפות בתקלה
const TYPE_COLOR = { 'עונתיים': '#d6336c', 'מדשאות': '#2b9348', 'שיחים': '#b08900', 'שיחים חסכנים': '#8a6d3b', 'חורשה מושקת': '#1b5e20' };
const PALETTE = ['#257de0', '#f47230', '#00a884', '#e0a100', '#d9579a', '#008a17', '#6a4ce2', '#d93a3b', '#0e9bb5', '#8a5a2b'];
const DRY = '#d62828', WET = '#1677c8', REST = '#b9c4bd';
const BRANCH_NAME = { west: 'קו השקיה מערב', east: 'קו השקיה מזרח', parking: 'קו השקיה חניה צפונית', well: 'קו ההזנה מבאר גרף' };
const TABS = [['heads', 'ראשי מערכת'], ['fault', 'תקלה'], ['gaps', 'מה חסר']];

// --- טעינה ---
async function all(url, fields) {
  const out = [];
  for (;;) {
    const q = new URLSearchParams({ where: '1=1', outFields: fields, outSR: '4326', geometryPrecision: '7', resultOffset: out.length, resultRecordCount: 2000, f: 'geojson' });
    const page = (await getJSON(`${url}/query?${q}`)).features;
    out.push(...page);
    if (page.length < 2000) return out.filter((f) => f.geometry);
  }
}
let raw;
try {
  raw = await Promise.all([
    all(AREAS, 'OBJECTID_12,AreaType,Shape__Area,MemorialGardensAreaID,IrrigationBoxCode1,IrrigationBoxCode2,Valve1_Name,Valve2_Name'),
    all(WATER, 'OBJECTID,WaterElementType,WaterElementName,WaterElementCode'),
    all(LINES, 'OBJECTID,LineName'),
  ]);
} catch (e) { console.warn(e); body.innerHTML = `<p class="gd-empty">${t('לא ניתן לטעון את הנתונים כרגע. נסו לרענן את הדף.')}</p>`; throw e; }

// שטח: לכל שטח עד שני זוגות של ראש ומגוף
const mid = (g) => { const r = g.type === 'Polygon' ? g.coordinates[0] : g.coordinates.reduce((a, b) => (b[0].length > a[0].length ? b : a))[0]; return [(Math.min(...r.map((p) => p[0])) + Math.max(...r.map((p) => p[0]))) / 2, (Math.min(...r.map((p) => p[1])) + Math.max(...r.map((p) => p[1]))) / 2]; };
const areas = raw[0].map((f) => {
  const p = f.properties;
  const feeds = [[p.IrrigationBoxCode1, p.Valve1_Name], [p.IrrigationBoxCode2, p.Valve2_Name]].filter(([h]) => clean(h)).map(([h, v]) => ({ head: codeOf(h), valve: clean(v) }));
  return { id: p.OBJECTID_12, no: p.MemorialGardensAreaID, type: clean(p.AreaType), m2: p.Shape__Area || 0, feeds, geometry: f.geometry, at: mid(f.geometry) };
});
const areaById = new Map(areas.map((a) => [a.id, a]));
const water = raw[1].map((f) => ({ id: f.properties.OBJECTID, type: f.properties.WaterElementType, name: clean(f.properties.WaterElementName), code: codeOf(f.properties.WaterElementCode), at: f.geometry.coordinates }));
// ראשי מערכת: מיקום משכבת מתקני המים, והשטחים משכבת אזורי הגנים
const heads = new Map();
const headOf = (code) => heads.get(code) || heads.set(code, { code, spots: [], areas: [], valves: new Map(), m2: 0, drinking: null }).get(code);
water.filter((w) => /^Irrigation water box/.test(w.type || '') && w.code).forEach((w) => { const h = headOf(w.code); h.spots.push(w); h.drinking = /Drinking/.test(w.type); h.name = w.name; });
areas.forEach((a) => a.feeds.forEach((f) => {
  const h = headOf(f.head); if (h.areas.includes(a)) return;
  h.areas.push(a); h.m2 += a.m2;
}));
areas.forEach((a) => a.feeds.forEach((f) => { const h = headOf(f.head), v = h.valves.get(f.valve) || h.valves.set(f.valve, { name: f.valve, areas: [], m2: 0 }).get(f.valve); v.areas.push(a); v.m2 += a.m2; }));
const number = (c) => Number(String(c).match(/\d+/)?.[0] || 999);
const list = [...heads.values()].sort((a, b) => number(a.code) - number(b.code) || a.code.localeCompare(b.code));
list.forEach((h, i) => { h.color = `hsl(${Math.round(i * 137.5) % 360} 62% ${i % 2 ? 42 : 54}%)`; });
const valvesOf = (h) => [...h.valves.values()].sort((a, b) => number(a.name) - number(b.name) || a.name.localeCompare(b.name, 'he'));
const valveColor = (h, name) => PALETTE[valvesOf(h).findIndex((v) => v.name === name) % PALETTE.length];

// רשת קווי ההשקיה. מגופים ראשיים בלי שם נקראים לפי הראש הקרוב
const mains = water.filter((w) => w.type === 'Main valve');
const nearHead = (at) => list.filter((h) => h.spots.length).map((h) => [h, Math.min(...h.spots.map((s) => meters(s.at, at)))]).sort((a, b) => a[1] - b[1])[0]?.[0];
const mainName = (id) => { const v = mains.find((x) => x.id === id); return v.name ? `${t('מגוף ראשי')} ${v.name.replace(/^MV\s*/, '')}` : `${t('מגוף ראשי ליד')} ${nearHead(v.at)?.code}`; };
const pipes = raw[2].flatMap((f) => (f.geometry.type === 'LineString' ? [f.geometry.coordinates] : f.geometry.coordinates).map((path) => ({ name: clean(f.properties.LineName), branch: BRANCH[clean(f.properties.LineName)] || '', path })));
const station = water.find((w) => w.name.includes('השקיה מזרח'))?.at || pipes.find((p) => p.branch === 'east')?.path[0];
const net = buildNet(pipes.filter((p) => p.branch), [...mains.map((m) => ({ id: m.id, at: m.at, kind: 'valve' })), ...list.filter((h) => !h.drinking).flatMap((h) => h.spots.map((s) => ({ id: s.id, at: s.at, kind: 'head' })))], station);
// ברזים שלא תלויים בקווי ההשקיה, לחיבור זמני של צינור
const taps = water.filter((w) => ['Garden tap', 'Drinking water box'].includes(w.type));

// --- מצב, נשמר גם בקישור ---
const S = { tab: 'heads', q: '', head: '', valve: null, area: 0, fault: null, closed: new Set(), sort: 'no' };
function readHash() {
  const p = new URLSearchParams(location.hash.slice(1));
  S.tab = TABS.some(([k]) => k === p.get('tab')) ? p.get('tab') : 'heads';
  S.head = heads.has(p.get('head')) ? p.get('head') : ''; S.valve = p.get('valve'); S.area = areaById.has(Number(p.get('area'))) ? Number(p.get('area')) : 0;
  const f = p.get('fault') || ''; S.fault = null; S.closed = new Set((p.get('closed') || '').split(',').map(Number).filter((id) => mains.some((m) => m.id === id)));
  if (heads.has(f)) S.fault = { head: f }; else if (/^-?[\d.]+,-?[\d.]+$/.test(f)) { const x = net.edgeAt(f.split(',').map(Number), 8); if (x) S.fault = x; }
}
function writeHash() {
  const p = new URLSearchParams();
  if (S.tab !== 'heads') p.set('tab', S.tab);
  if (S.tab === 'fault') { if (S.fault) p.set('fault', S.fault.head || S.fault.at.map((v) => v.toFixed(6)).join()); if (S.closed.size) p.set('closed', [...S.closed].join()); }
  else { if (S.head) p.set('head', S.head); if (S.valve !== null && S.head) p.set('valve', S.valve); if (S.area) p.set('area', S.area); }
  history.replaceState(null, '', `${location.pathname}${location.search}${p.size ? `#${p}` : ''}`);
}

// --- חישוב התקלה: מה סוגרים, מי בלי מים ומה החלופות ---
function impact() {
  if (!S.fault && !S.closed.size) return null;
  const closed = new Set(S.closed), off = new Set(); let cut = new Set(), close = [], sec = null, well = false;
  const dry = new Set();
  if (S.fault?.head) dry.add(S.fault.head);
  else if (S.fault) {
    const branch = net.edges[S.fault.edge].branch;
    if (branch === 'well') well = true;
    else { sec = net.section(S.fault.edge); cut = sec.edges; close = sec.valves; sec.valves.forEach((v) => closed.add(v)); if (sec.station) off.add(branch); }
  }
  const got = net.wet(closed, cut, off);
  list.forEach((h) => { const on = h.spots.map((s) => net.isWet(s.id, got)).filter((x) => x !== undefined); if (!h.drinking && on.length && !on.some(Boolean)) dry.add(h.code); });
  const hit = areas.filter((a) => a.feeds.some((f) => dry.has(f.head)));
  const saved = hit.filter((a) => a.feeds.some((f) => !dry.has(f.head))), lost = hit.filter((a) => !saved.includes(a));
  return { dry, got, cut, close, station: [...off], well, lost, saved, sec };
}
const sum = (l) => l.reduce((s, a) => s + a.m2, 0);
const byType = (l) => [...new Set(l.map((a) => a.type))].map((k) => [k, l.filter((a) => a.type === k)]).sort((a, b) => (PLANTED.indexOf(a[0]) + 1 || 99) - (PLANTED.indexOf(b[0]) + 1 || 99));

// --- ציור הלוח ---
const typeRows = (l) => { const rows = byType(l), max = Math.max(1, ...rows.map(([, x]) => sum(x))); return `<ul class="ir-types">${rows.map(([k, x]) => `<li><span>${esc(t(k || 'לא צוין'))}</span><i><b style="width:${(100 * sum(x)) / max}%;background:${TYPE_COLOR[k] || '#8a9a93'}"></b></i><em>${size(sum(x))}</em></li>`).join('')}</ul>`; };
const facts = (rows) => `<div class="ir-facts">${rows.map(([v, l]) => `<div><b>${v}</b><span>${l}</span></div>`).join('')}</div>`;
const chip = (code) => `<button type="button" class="ir-chip" data-head="${esc(code)}"><i style="background:${heads.get(code)?.color}"></i><bdi>${esc(code)}</bdi></button>`;
const source = (h) => (h.drinking === null ? t('לא ממופה בשכבת מתקני המים') : t(h.drinking ? 'מי שתייה' : 'מי השקיה'));
const acts = (html) => `<div class="gd-actions">${html}<button type="button" class="gd-btn" data-share>${t('העתקת קישור')}</button><button type="button" class="gd-btn" data-print>${t('הדפסה')}</button></div>`;

function areaCard(a) {
  return `<section class="ir-area"><header><small>${t('השטח שנבחר')}</small><button type="button" class="ir-x" data-clear-area aria-label="${t('סגירה')}">×</button></header><h3>${esc(t(a.type || 'לא צוין'))} · ${size(a.m2)}</h3>
    ${a.feeds.length ? `<ul>${a.feeds.map((f) => `<li>${chip(f.head)} <button type="button" class="ir-link" data-head="${esc(f.head)}" data-valve="${esc(f.valve)}"><span data-i18n-skip>${esc(f.valve || t('מגוף לא רשום'))}</span></button></li>`).join('')}</ul>${a.feeds.length > 1 ? `<p class="ir-tag">${t('שני ראשים')}: ${t('אם אחד מושבת, השני עדיין משקה.')}</p>` : ''}` : `<p>${PLANTED.includes(a.type) ? t('לא רשום איזה ראש מערכת משקה את השטח הזה.') : t('שטח שאינו מושקה.')}</p>`}
    <p class="gd-note">${t('מזהה שטח')}: <bdi>${esc(a.no ?? '')}</bdi></p></section>`;
}
function headList() {
  const q = S.q.toLowerCase(), rows = list.filter((h) => h.areas.length && (!q || h.code.toLowerCase().includes(q) || String(number(h.code)) === q || valvesOf(h).some((v) => v.name.toLowerCase().includes(q))));
  if (S.sort === 'size') rows.sort((a, b) => b.m2 - a.m2);
  const max = Math.max(1, ...rows.map((h) => h.m2)), watered = areas.filter((a) => a.feeds.length);
  return `<p class="ir-lead">${t('לוחצים על ראש מערכת כדי לראות מה הוא משקה, או על שטח במפה כדי לראות מי משקה אותו.')} ${info('irHeads')}</p>
    ${facts([[num(list.filter((h) => h.areas.length).length), t('ראשי מערכת')], [num(new Set(watered.flatMap((a) => a.feeds.map((f) => f.valve)).filter(Boolean)).size), t('מגופים')], [size(sum(watered)), t('שטח מושקה')]])}
    <input type="search" class="gd-search" data-q placeholder="${t('מספר ראש או שם מגוף')}" aria-label="${t('מספר ראש או שם מגוף')}" value="${esc(S.q)}">
    <div class="gd-row"><span>${num(rows.length)} ${t('ראשי מערכת')}</span><label>${t('סדר')} <select data-sort><option value="no"${S.sort === 'no' ? ' selected' : ''}>${t('לפי מספר')}</option><option value="size"${S.sort === 'size' ? ' selected' : ''}>${t('לפי שטח')}</option></select></label></div>
    <ul class="ir-list">${rows.map((h) => `<li><button type="button" data-head="${esc(h.code)}"><i style="background:${h.color}"></i><b><bdi>${esc(h.code)}</bdi></b><small>${nValves(h.valves.size)} · ${source(h)}</small><em>${size(h.m2)}</em><u><s style="width:${(100 * h.m2) / max}%;background:${h.color}"></s></u></button></li>`).join('') || `<li class="gd-empty">${t('לא נמצא ראש מתאים')}</li>`}</ul>
    <div class="gd-actions"><button type="button" class="gd-btn" data-book>${t('חוברת השקיה להדפסה')}</button></div><p class="gd-note">${t('עמוד לכל ראש מערכת: מפת השטחים שלו וטבלת המגופים, לפי הנתונים של היום.')}</p>`;
}
function headCard(h) {
  const vs = valvesOf(h), both = h.areas.filter((a) => a.feeds.length > 1), on = S.valve !== null ? h.valves.get(S.valve) : null;
  return `<button type="button" class="gd-back" data-back>${t('כל ראשי המערכת')}</button>
    <h2 class="ir-h"><i style="background:${h.color}"></i>${t('ראש מערכת')} <bdi>${esc(h.code)}</bdi></h2><p class="gd-note">${source(h)}${h.spots.length ? '' : ` · ${t('אין לו מיקום במפה')}`}</p>
    ${facts([[size(h.m2), t('שטח מושקה')], [num(h.areas.length), t('שטחים')], [num(vs.length), t('מגופים')]])}
    <h3>${t('מגופים')} ${info('irValves')}</h3>
    <ul class="ir-valves">${vs.map((v) => `<li><button type="button" data-valve="${esc(v.name)}" aria-pressed="${on === v}"><i style="background:${valveColor(h, v.name)}"></i><span data-i18n-skip>${esc(v.name || t('מגוף לא רשום'))}</span><small>${nAreas(v.areas.length)}</small><em>${size(v.m2)}</em></button></li>`).join('')}</ul>
    <h3>${on ? `${t('סוגי השטח במגוף')} <span data-i18n-skip>${esc(on.name)}</span>` : t('מה הוא משקה')}</h3>${typeRows(on ? on.areas : h.areas)}
    ${both.length ? `<p class="ir-tag">${num(both.length)} ${t('מהשטחים מקבלים מים גם מראש נוסף')}: ${[...new Set(both.flatMap((a) => a.feeds.map((f) => f.head)))].filter((c) => c !== h.code).map(chip).join(' ')}</p>` : ''}
    ${acts(`<button type="button" class="gd-btn is-main" data-what-if="${esc(h.code)}">${t('מה קורה אם הוא מושבת?')}</button>`)}<div class="ir-export" data-export="head"></div>`;
}
// יחיד ורבים
const many = (n, one, more) => (n === 1 ? t(one) : `${num(n)} ${t(more)}`);
const nAreas = (n) => many(n, 'שטח אחד', 'שטחים'), nValves = (n) => many(n, 'מגוף אחד', 'מגופים');
const dist = (d) => `<span class="ir-dist"><bdi>${num(d)}</bdi> ${t('מ׳')}</span>`;
function faultTab() {
  const r = impact();
  const intro = `<p class="ir-lead">${t('לוחצים על המקום של התקלה בקו, או על ראש מערכת. הכלי מראה מה סוגרים, אילו שטחים נשארים בלי מים ומאיפה אפשר להשקות בינתיים.')} ${info('irFault')}</p>
    <label class="ir-pick">${t('או בוחרים ראש מושבת')} <select data-fault-head><option value="">${t('בחירה…')}</option>${list.filter((h) => h.areas.length).map((h) => `<option value="${esc(h.code)}"${S.fault?.head === h.code ? ' selected' : ''}>${esc(h.code)}</option>`).join('')}</select></label>
    <details class="acc ir-mains"${S.closed.size ? ' open' : ''}><summary>${t('מגופים ראשיים: סגירה ופתיחה לניסיון')}</summary><p class="gd-note">${t('סוגרים מגוף כאן, או בלחיצה עליו במפה, ורואים מי נשאר בלי מים. זו הדמיה בלבד, שום דבר לא נסגר בשטח.')}</p><ul>${mains.map((m) => `<li><label><input type="checkbox" data-main="${m.id}"${S.closed.has(m.id) ? ' checked' : ''}> ${esc(mainName(m.id))}</label><button type="button" class="ir-link" data-fly="${m.at}">${t('במפה')}</button></li>`).join('')}</ul></details>`;
  if (!r) return `${intro}<div class="ir-start"><b>${t('עוד לא סומנה תקלה')}</b><p>${t('הקווים הכחולים במפה הם קווי ההשקיה הראשיים. לחיצה על אחד מהם מסמנת פיצוץ.')}</p></div>`;
  const dry = [...r.dry].map((c) => heads.get(c)).sort((a, b) => b.m2 - a.m2);
  // 1. מה סוגרים
  const close = r.well ? `<li>${t('סוגרים את קו ההזנה מבאר גרף.')}</li>` : S.fault?.head ? `<li>${t('סוגרים את ברז הכניסה של ראש המערכת')} ${chip(S.fault.head)}</li>`
    : [...r.close.map((v) => `<li>${esc(mainName(v))} <button type="button" class="ir-link" data-fly="${mains.find((m) => m.id === v).at}">${t('במפה')}</button></li>`), ...r.station.map((b) => `<li>${t('בתחנת המים')}: ${t(BRANCH_NAME[b])} <button type="button" class="ir-link" data-fly="${station}">${t('במפה')}</button></li>`), ...(!S.fault ? [...S.closed].map((v) => `<li>${esc(mainName(v))} (${t('סגור בהדמיה')})</li>`) : [])].join('');
  // 3. חלופות: ראש שני רשום לאותו שטח, ואז הראש הפעיל והברז הקרובים לכל ראש שנפגע
  const savedHeads = [...new Set(r.saved.flatMap((a) => a.feeds.map((f) => f.head)))].filter((c) => !r.dry.has(c));
  const openList = savedHeads.map((c) => { const l = r.saved.filter((a) => a.feeds.some((f) => f.head === c)); return `<li>${chip(c)} ${t('פותחים את המגופים')}: <span data-i18n-skip>${[...new Set(l.flatMap((a) => a.feeds.filter((f) => f.head === c).map((f) => f.valve || t('מגוף לא רשום'))))].map(esc).join(', ')}</span> <small>(${nAreas(l.length)}, ${size(sum(l))})</small></li>`; }).join('');
  const working = list.filter((h) => h.spots.length && h.areas.length && !r.dry.has(h.code));
  const near = (at, rows) => rows.map((x) => [x, Math.min(...(x.spots || [x]).map((s) => meters(s.at, at)))]).sort((a, b) => a[1] - b[1])[0];
  const temp = dry.filter((h) => h.spots.length).map((h) => { const w = near(h.spots[0].at, working), p = near(h.spots[0].at, taps); return `<tr><th>${chip(h.code)}</th><td>${w ? `${chip(w[0].code)} ${dist(w[1])}` : ''}</td><td>${p ? `<button type="button" class="ir-link" data-fly="${p[0].at}">${esc(t(p[0].type === 'Garden tap' ? 'ברז גינה' : 'ארון מי שתייה'))}${p[0].name ? ` <span data-i18n-skip>${esc(p[0].name)}</span>` : ''}</button> ${dist(p[1])}` : ''}</td></tr>`; }).join('');
  return `${intro}
    <section class="ir-result"><h2>${r.well ? t('תקלה בקו ההזנה מהבאר') : S.fault?.head ? `${t('ראש מערכת מושבת')}: <bdi>${esc(S.fault.head)}</bdi>` : S.fault ? t('תקלה בקו השקיה ראשי') : t('מגופים סגורים')}</h2>
    ${facts([[num(r.dry.size), t('ראשים בלי מים')], [num(r.lost.length), t('שטחים נפגעים')], [size(sum(r.lost)), t('שטח בלי השקיה')]])}
    ${close ? `<h3><em>1</em>${t('סוגרים')}</h3><ul class="ir-steps">${close}</ul>` : ''}
    <h3><em>2</em>${t('מה נפגע')}</h3>
    ${r.well ? `<p>${t('מי ההשקיה מגיעים מהבאר. ליד תחנת המים ממופה מונה בשם "מילוי השקיה מזכרון", ולפי שמו אפשר למלא ממנו את מערכת ההשקיה. במקרה כזה הראשים ממשיכים לקבל מים.')}</p>` : dry.length ? `<p>${dry.map((h) => chip(h.code)).join(' ')}</p>${typeRows(r.lost)}<p class="gd-note">${t('מסודר לפי דחיפות: עונתיים ומדשאות ראשונים.')}</p>` : `<p>${t('כל ראשי המערכת ממשיכים לקבל מים.')}</p>`}
    ${dry.length ? `<h3><em>3</em>${t('איך ממשיכים להשקות')}</h3>${openList ? `<p><b>${t('לשטחים האלה רשום ראש נוסף שעובד:')}</b></p><ul class="ir-steps">${openList}</ul>` : `<p>${t('לאף אחד מהשטחים האלה לא רשום ראש נוסף.')}</p>`}
    ${temp ? `<details class="acc"${openList ? '' : ' open'}><summary>${t('חיבור זמני: מקורות המים הקרובים')}</summary><table class="ir-temp"><thead><tr><th>${t('ראש')}</th><th>${t('ראש פעיל קרוב')}</th><th>${t('ברז קרוב')}</th></tr></thead><tbody>${temp}</tbody></table><p class="gd-note">${t('המרחק הוא בקו ישר. לפני חיבור בודקים לחץ, ספיקה וקוטר. כשמשתמשים במי שתייה, מנתקים קודם את הקו ממי ההשקיה, כדי ששני המקורות לא יתערבבו.')}</p></details>` : ''}` : ''}
    ${acts(`<button type="button" class="gd-btn is-main" data-clear-fault>${t('ניקוי התקלה')}</button>`)}<div class="ir-export" data-export="fault"></div>
    <p class="gd-note">${t('החישוב מבוסס על המיפוי של הקווים והמגופים. לפני סגירה או פתיחה בודקים בשטח.')}</p></section>`;
}
// מה כדאי להשלים בנתונים
const gaps = () => {
  const planted = areas.filter((a) => PLANTED.includes(a.type));
  return [
    { id: 'nohead', title: 'שטח נטוע בלי ראש מערכת', list: planted.filter((a) => !a.feeds.length) },
    { id: 'novalve', title: 'יש ראש מערכת, אבל לא רשום מגוף', list: areas.filter((a) => a.feeds.some((f) => !f.valve)) },
    { id: 'dryhead', title: 'מסומן "לא מושקה", אבל רשום לו ראש', list: areas.filter((a) => ['לא מושקה', 'ללא צמחיה'].includes(a.type) && a.feeds.length) },
    { id: 'notype', title: 'לא רשום סוג שטח', list: areas.filter((a) => !a.type) },
    { id: 'nospot', title: 'ראש מערכת בלי מיקום במפה', heads: list.filter((h) => !h.spots.length) },
    { id: 'noarea', title: 'ראש מערכת בלי שטחים', heads: list.filter((h) => !h.areas.length) },
  ].filter((g) => (g.list || g.heads).length);
};
let gapOpen = '';
function gapsTab() {
  const g = gaps(), planted = areas.filter((a) => PLANTED.includes(a.type)), done = planted.filter((a) => a.feeds.length && a.feeds.every((f) => f.valve));
  const pct = Math.round((100 * done.length) / Math.max(1, planted.length));
  return `<p class="ir-lead">${t('מה צריך להשלים כדי שהכלי יהיה מדויק. לחיצה על שורה מסמנת את השטחים במפה.')} ${info('irGaps')}</p>
    <div class="ir-meter"><b>${pct}%</b><span>${t('מהשטחים הנטועים רשומים עם ראש ומגוף')}</span><i><u style="width:${pct}%"></u></i></div>
    <ul class="ir-gaps">${g.map((x) => `<li><button type="button" data-gap="${x.id}" aria-pressed="${gapOpen === x.id}"><span>${t(x.title)}</span><b>${num((x.list || x.heads).length)}</b></button>${gapOpen === x.id ? `<div>${x.heads ? x.heads.map((h) => chip(h.code)).join(' ') : [...x.list].sort((a, b) => b.m2 - a.m2).slice(0, 60).map((a) => `<button type="button" class="ir-link" data-area="${a.id}">${esc(t(a.type || 'לא צוין'))} · ${size(a.m2)}</button>`).join('')}</div>` : ''}</li>`).join('')}</ul>
    <h3>${t('הורדת הרשימה')}</h3><div class="ir-export" data-export="gaps"></div>
    <p class="gd-note">${t('ההשלמה נעשית בשכבת אזורי הגנים ב-ArcGIS, בשדות "ראש מערכת" ו"שם מגוף". הכלי קורא משם ישירות.')}</p>`;
}

const EXPORT = {
  head: () => ({ name: `${t('ראש מערכת')} ${S.head}`, header: [t('ראש מערכת'), t('מגוף'), t('סוג שטח'), t('שטח במ"ר'), t('מזהה שטח')], rows: valvesOf(heads.get(S.head)).flatMap((v) => v.areas.map((a) => [S.head, v.name, t(a.type), Math.round(a.m2), a.no])) }),
  fault: () => { const r = impact(); return { name: t('שטחים נפגעים'), header: [t('מצב'), t('סוג שטח'), t('שטח במ"ר'), t('ראש מערכת'), t('מגוף'), t('מזהה שטח')], rows: [...r.lost.map((a) => [t('בלי מים'), a]), ...r.saved.map((a) => [t('יש ראש נוסף'), a])].map(([k, a]) => [k, t(a.type), Math.round(a.m2), a.feeds.map((f) => f.head).join(', '), a.feeds.map((f) => f.valve).join(', '), a.no]) }; },
  gaps: () => ({ name: t('נתוני השקיה להשלמה'), header: [t('מה חסר'), t('סוג שטח'), t('שטח במ"ר'), t('ראש מערכת'), t('מגוף'), t('מזהה שטח'), t('קו רוחב'), t('קו אורך')], rows: gaps().flatMap((g) => (g.list || []).map((a) => [t(g.title), t(a.type), Math.round(a.m2), a.feeds.map((f) => f.head).join(', '), a.feeds.map((f) => f.valve).join(', '), a.no, a.at[1].toFixed(6), a.at[0].toFixed(6)]).concat((g.heads || []).map((h) => [t(g.title), '', '', h.code, '', '', '', '']))) }),
};

function draw() {
  tabs.innerHTML = TABS.map(([k, l]) => `<button type="button" role="tab" data-tab="${k}" aria-selected="${S.tab === k}">${t(l)}</button>`).join('');
  const a = S.tab !== 'fault' && areaById.get(S.area);
  body.innerHTML = `${a ? areaCard(a) : ''}${S.tab === 'fault' ? faultTab() : S.tab === 'gaps' ? gapsTab() : S.head ? headCard(heads.get(S.head)) : headList()}`;
  body.querySelectorAll('[data-export]').forEach((e) => exportButtons(e, EXPORT[e.dataset.export]));
  writeHash(); paint();
}

// --- מפה ---
const AIR = { type: 'raster', tiles: ['https://tiles.arcgis.com/tiles/8lB32dT1LAPsoSlg/arcgis/rest/services/RHOrtho2025/MapServer/tile/{z}/{y}/{x}'], tileSize: 256, minzoom: 12, maxzoom: 20, attribution: 'אורתופוטו: רמת הנדיב' };
let map = null, ready = false, labels = [];
const fc = (features) => ({ type: 'FeatureCollection', features });
const ft = (geometry, properties, id) => ({ type: 'Feature', id, geometry, properties });
const pt = (c) => ({ type: 'Point', coordinates: c });
// הצבע של כל שטח לפי מה שמוצג בלוח
function areaPaint() {
  const r = S.tab === 'fault' ? impact() : null, h = S.tab === 'heads' && heads.get(S.head), lost = new Set(r?.lost), saved = new Set(r?.saved), gap = S.tab === 'gaps' && gaps().find((g) => g.id === gapOpen), mark = new Set(gap?.list || (S.tab === 'gaps' && !gap ? gaps().find((g) => g.id === 'nohead')?.list : []));
  return fc(areas.map((a) => {
    let c = REST, o = 0.12;
    if (S.tab === 'fault') { if (lost.has(a)) { c = DRY; o = 0.62; } else if (saved.has(a)) { c = '#f0a020'; o = 0.65; } else if (a.feeds.length) { c = '#5aa9e6'; o = 0.3; } }
    else if (S.tab === 'gaps') { if (mark.has(a)) { c = '#d6336c'; o = 0.7; } else if (a.feeds.length) { c = '#6fae86'; o = 0.35; } }
    else if (h) { const f = a.feeds.find((x) => x.head === h.code); if (f) { c = valveColor(h, f.valve); o = S.valve === null || f.valve === S.valve ? 0.72 : 0.16; } }
    else if (a.feeds.length) { c = heads.get(a.feeds[0].head).color; o = 0.55; }
    return ft(a.geometry, { c, o, on: a.id === S.area ? 1 : 0 }, a.id);
  }));
}
function linePaint() {
  const r = S.tab === 'fault' ? impact() : null;
  const irr = net.edges.map((e, i) => ft({ type: 'LineString', coordinates: net.shape(i) }, { edge: i, c: !r ? WET : r.cut.has(i) ? DRY : e.branch === 'well' ? (r.well ? DRY : WET) : r.got.has(i) ? WET : '#8d99a0', w: S.tab === 'fault' ? 4 : 2 }));
  return fc(irr);
}
function marks() {
  const r = S.tab === 'fault' ? impact() : null, out = [];
  list.forEach((h) => h.spots.forEach((s) => out.push(ft(pt(s.at), { k: 'head', code: h.code, label: h.code, c: r?.dry.has(h.code) ? DRY : S.tab === 'fault' ? WET : h.color, big: S.head === h.code && S.tab === 'heads' ? 1 : 0, o: S.tab === 'heads' && S.head && S.head !== h.code ? 0.45 : 1 }))));
  return fc(out);
}
function paint() {
  if (!ready) return;
  map.getSource('areas').setData(areaPaint()); map.getSource('pipes').setData(linePaint()); map.getSource('heads').setData(marks());
  const fault = S.tab === 'fault', r = fault ? impact() : null;
  map.setLayoutProperty('drink', 'visibility', fault ? 'visible' : 'none'); map.setLayoutProperty('taps', 'visibility', fault ? 'visible' : 'none');
  labels.forEach((m) => m.remove()); labels = [];
  const mark = (at, cls, html, title, click) => { const e = document.createElement(click ? 'button' : 'div'); e.className = `ir-mark ${cls}`; e.innerHTML = html; e.title = title; if (click) { e.type = 'button'; e.addEventListener('click', (x) => { x.stopPropagation(); click(); }); } labels.push(new maplibregl.Marker({ element: e }).setLngLat(at).addTo(map)); };
  if (fault) {
    mains.forEach((m) => { const shut = S.closed.has(m.id), need = r?.close.includes(m.id); mark(m.at, `is-main${shut || need ? ' is-shut' : ''}`, '<i></i>', `${mainName(m.id)}: ${t(shut ? 'סגור בהדמיה' : need ? 'צריך לסגור' : 'פתוח')}`, () => { S.closed[shut ? 'delete' : 'add'](m.id); draw(); panel.querySelector('.ir-result')?.scrollIntoView({ block: 'start' }); }); });
    mark(station, 'is-station', '💧', t('תחנת המים'));
    const at = S.fault?.head ? heads.get(S.fault.head).spots[0]?.at : S.fault?.at; if (at) mark(at, 'is-fault', '!', t('מקום התקלה'));
  }
  drawKey();
}
const key = document.createElement('ul'); key.className = 'ir-key'; root.querySelector('.gd-map').append(key);
function drawKey() {
  const rows = S.tab === 'fault' ? [[DRY, 'בלי מים'], ['#f0a020', 'יש ראש נוסף'], ['#5aa9e6', 'מקבל מים'], [WET, 'קו השקיה ראשי', 1], ['#0a9396', 'קו מי שתייה', 1]] : S.tab === 'gaps' ? [['#d6336c', 'להשלמה'], ['#6fae86', 'רשום ראש מערכת']] : S.head ? [[REST, 'שטחים של ראשים אחרים']] : [[WET, 'קו השקיה ראשי', 1]];
  key.innerHTML = `${S.tab === 'heads' && !S.head ? `<li>${t('צבע לכל ראש מערכת')}</li>` : S.tab === 'heads' ? `<li>${t('צבע לכל מגוף')}</li>` : ''}${rows.map(([c, l, line]) => `<li><i class="${line ? 'is-line' : ''}" style="background:${c}"></i>${t(l)}</li>`).join('')}`;
}
function fit(list2, at) {
  if (!map || !list2.length) { if (map && at) map.easeTo({ center: at, zoom: 18 }); return; }
  const b = new maplibregl.LngLatBounds(); list2.forEach((a) => (a.geometry.type === 'Polygon' ? a.geometry.coordinates[0] : a.geometry.coordinates.flatMap((p) => p[0])).forEach((p) => b.extend(p)));
  map.fitBounds(b, { padding: 50, maxZoom: 19, duration: 700 });
}
const garden = areas.filter((a) => a.feeds.length);
// רוב השטחים קרובים זה לזה, ויש כמה רחוקים (כרם, משתלה). המבט הראשון הוא על הגנים עצמם
const core = () => { const s = (k) => garden.map((a) => a.at[k]).sort((x, y) => x - y), q = (l, f) => l[Math.floor(l.length * f)], x = s(0), y = s(1); return garden.filter((a) => a.at[0] >= q(x, 0.02) && a.at[0] <= q(x, 0.98) && a.at[1] >= q(y, 0.02) && a.at[1] <= q(y, 0.98)); };
function setFault(f) { S.tab = 'fault'; S.fault = f; S.area = 0; draw(); const r = impact(); if (r?.lost.length) fit([...r.lost, ...r.saved]); panel.querySelector('.ir-result')?.scrollIntoView({ block: 'start' }); }
function pickHead(code, valve = null) { S.tab = 'heads'; S.head = code; S.valve = valve; draw(); body.scrollTop = 0; const h = heads.get(code); fit((valve !== null && h.valves.get(valve)?.areas) || h.areas, h.spots[0]?.at); }

function makeMap() {
  map = new maplibregl.Map({ container: 'gd-map', style: 'https://tiles.openfreemap.org/styles/liberty', center: [34.9458, 32.5533], zoom: 16, maxZoom: 21, attributionControl: { compact: true }, preserveDrawingBuffer: true, locale: { 'GeolocateControl.FindMyLocation': t('איפה אני?') } });
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-left');
  map.addControl(new maplibregl.GeolocateControl({ positionOptions: { enableHighAccuracy: true }, trackUserLocation: true }), 'top-left');
  map.once('style.load', () => {
    localizeMap(map);
    map.addSource('air', AIR); map.addLayer({ id: 'air', type: 'raster', source: 'air', layout: { visibility: 'none' } });
    map.addSource('areas', { type: 'geojson', data: areaPaint() });
    map.addLayer({ id: 'areas', type: 'fill', source: 'areas', paint: { 'fill-color': ['get', 'c'], 'fill-opacity': ['get', 'o'] } });
    map.addLayer({ id: 'areas-line', type: 'line', source: 'areas', minzoom: 15, paint: { 'line-color': ['case', ['==', ['get', 'on'], 1], '#111', '#fff'], 'line-width': ['case', ['==', ['get', 'on'], 1], 3.5, 0.6] } });
    map.addSource('drink', { type: 'geojson', data: fc(pipes.filter((p) => /^Drinking/.test(p.name)).map((p) => ft({ type: 'LineString', coordinates: p.path }, {}))) });
    map.addLayer({ id: 'drink', type: 'line', source: 'drink', paint: { 'line-color': '#0a9396', 'line-width': 1.6, 'line-dasharray': [3, 2] } });
    map.addSource('pipes', { type: 'geojson', data: linePaint() });
    map.addLayer({ id: 'pipes-case', type: 'line', source: 'pipes', layout: { 'line-cap': 'round' }, paint: { 'line-color': '#fff', 'line-width': ['+', ['get', 'w'], 2.5] } });
    map.addLayer({ id: 'pipes', type: 'line', source: 'pipes', layout: { 'line-cap': 'round' }, paint: { 'line-color': ['get', 'c'], 'line-width': ['get', 'w'] } });
    map.addSource('taps', { type: 'geojson', data: fc(taps.map((w) => ft(pt(w.at), {}))) });
    map.addLayer({ id: 'taps', type: 'circle', source: 'taps', minzoom: 15.5, paint: { 'circle-radius': 4.5, 'circle-color': '#fff', 'circle-stroke-color': '#0a9396', 'circle-stroke-width': 2.5 } });
    map.addSource('heads', { type: 'geojson', data: marks() });
    map.addLayer({ id: 'heads', type: 'circle', source: 'heads', paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 14, 5, 17, ['case', ['==', ['get', 'big'], 1], 17, 13]], 'circle-color': ['get', 'c'], 'circle-stroke-color': '#fff', 'circle-stroke-width': 2.5, 'circle-opacity': ['get', 'o'], 'circle-stroke-opacity': ['get', 'o'] } });
    map.addLayer({ id: 'heads-t', type: 'symbol', source: 'heads', minzoom: 15.6, layout: { 'text-field': ['get', 'label'], 'text-font': ['Noto Sans Bold'], 'text-size': 10, 'text-allow-overlap': true }, paint: { 'text-color': '#fff', 'text-halo-color': 'rgba(0,0,0,.45)', 'text-halo-width': 1, 'text-opacity': ['get', 'o'] } });
    ready = true; paint();
    const h = heads.get(S.head), r = S.tab === 'fault' && impact(), a = areaById.get(S.area);
    if (a && !h) fit([a]); else fit(h ? (h.valves.get(S.valve)?.areas || h.areas) : r?.lost?.length ? r.lost : core());
  });
  const at = (e, layers, pad = 0) => map.queryRenderedFeatures(pad ? [[e.point.x - pad, e.point.y - pad], [e.point.x + pad, e.point.y + pad]] : e.point, { layers })[0];
  map.on('mousemove', (e) => { if (ready) map.getCanvas().style.cursor = at(e, S.tab === 'fault' ? ['heads', 'pipes'] : ['heads', 'areas'], 3) ? 'pointer' : ''; });
  map.on('click', (e) => {
    if (!ready) return;
    const head = at(e, ['heads'], 4);
    if (S.tab === 'fault') {
      if (head) { setFault({ head: head.properties.code }); return; }
      const hit = at(e, ['pipes'], 9); if (hit) setFault(net.edgeAt([e.lngLat.lng, e.lngLat.lat], 60));
      return;
    }
    if (head) { S.area = 0; pickHead(head.properties.code); return; }
    const f = at(e, ['areas']); S.area = f ? Number(f.id) : 0;
    if (S.area && panel.classList.contains('is-low')) panel.classList.remove('is-low');
    draw(); if (S.area) body.scrollTop = 0;
  });
  const sat = document.createElement('button');
  sat.type = 'button'; sat.className = 'gd-sat'; sat.textContent = t('תצלום אוויר'); sat.setAttribute('aria-pressed', 'false');
  sat.addEventListener('click', () => { const on = sat.getAttribute('aria-pressed') !== 'true'; sat.setAttribute('aria-pressed', String(on)); if (ready) map.setLayoutProperty('air', 'visibility', on ? 'visible' : 'none'); });
  root.querySelector('.gd-map').append(sat);
}

// --- הדפסה: חוברת של כל הראשים, או מה שמוצג עכשיו. המפות מצוירות כאן מהשטחים עצמם (SVG), בלי מפת רקע ---
function svgMap(shown, color, dots = []) {
  const ring = (a) => (a.geometry.type === 'Polygon' ? a.geometry.coordinates : a.geometry.coordinates.flat());
  const pts = [...shown.flatMap((a) => ring(a)[0]), ...dots.map((d) => d.at)]; if (!pts.length) return '';
  const X = (p) => p[0] * 93900, Y = (p) => -p[1] * 110900, xs = pts.map(X), ys = pts.map(Y), pad = 25;
  const x0 = Math.min(...xs) - pad, x1 = Math.max(...xs) + pad, y0 = Math.min(...ys) - pad, y1 = Math.max(...ys) + pad, w = x1 - x0, h = y1 - y0, set = new Set(shown);
  const inside = (a) => { const x = X(a.at), y = Y(a.at); return x > x0 && x < x1 && y > y0 && y < y1; };
  const d = (a) => ring(a).map((r) => `M${r.map((p) => `${(X(p) - x0).toFixed(1)} ${(Y(p) - y0).toFixed(1)}`).join('L')}Z`).join('');
  const f = Math.max(w, h) / 55;
  return `<svg viewBox="0 0 ${w.toFixed(1)} ${h.toFixed(1)}" direction="ltr">${areas.filter((a) => set.has(a) || inside(a)).map((a) => `<path d="${d(a)}" fill-rule="evenodd" fill="${set.has(a) ? color(a) : '#eef1ef'}" stroke="${set.has(a) ? '#333' : '#c9d1cc'}" stroke-width="${f / 20}"/>`).join('')}${dots.map((p) => `<g><circle cx="${X(p.at) - x0}" cy="${Y(p.at) - y0}" r="${f}" fill="#12323c" stroke="#fff" stroke-width="${f / 6}"/><text x="${X(p.at) - x0}" y="${Y(p.at) - y0 + f * 2.1}" text-anchor="middle" font-size="${f * 1.2}" font-weight="700" stroke="#fff" stroke-width="${f / 4}" paint-order="stroke">${esc(p.label)}</text></g>`).join('')}</svg>`;
}
const headPage = (h) => `<section class="ip-page"><h1>${t('ראש מערכת')} <bdi>${esc(h.code)}</bdi></h1><p>${source(h)} · ${size(h.m2)} · ${nAreas(h.areas.length)} · ${nValves(h.valves.size)}</p>${svgMap(h.areas, (a) => valveColor(h, a.feeds.find((f) => f.head === h.code).valve), h.spots.map((s) => ({ at: s.at, label: h.code })).filter((s) => h.areas.some((a) => meters(a.at, s.at) < 250)))}
  <table><thead><tr><th></th><th>${t('מגוף')}</th><th>${t('סוג שטח')}</th><th>${t('שטחים')}</th><th>${t('שטח')}</th></tr></thead><tbody>${valvesOf(h).map((v) => `<tr><td><i style="background:${valveColor(h, v.name)}"></i></td><td data-i18n-skip>${esc(v.name || t('מגוף לא רשום'))}</td><td>${byType(v.areas).map(([k]) => esc(t(k || 'לא צוין'))).join(', ')}</td><td>${num(v.areas.length)}</td><td>${size(v.m2)}</td></tr>`).join('')}</tbody></table></section>`;
function printSheet(html) {
  document.querySelector('.ir-print')?.remove();
  const e = document.createElement('div'); e.className = 'ir-print'; e.innerHTML = html; document.body.append(e); document.body.classList.add('is-printing');
  const done = () => { document.body.classList.remove('is-printing'); e.remove(); removeEventListener('afterprint', done); };
  addEventListener('afterprint', done); print();
}
const today = () => new Date().toLocaleDateString({ he: 'he-IL', en: 'en-GB', ar: 'ar-u-nu-latn' }[lang]);
function book() {
  const on = list.filter((h) => h.areas.length);
  printSheet(`<section class="ip-page"><h1>${t('חוברת השקיה: גני הזיכרון, רמת הנדיב')}</h1><p>${t('הופק בתאריך')} ${today()}</p>${svgMap(core(), (a) => heads.get(a.feeds[0].head).color)}<table><thead><tr><th></th><th>${t('ראש מערכת')}</th><th>${t('מקור')}</th><th>${t('מגופים')}</th><th>${t('שטחים')}</th><th>${t('שטח')}</th></tr></thead><tbody>${on.map((h) => `<tr><td><i style="background:${h.color}"></i></td><td>${esc(h.code)}</td><td>${source(h)}</td><td>${num(h.valves.size)}</td><td>${num(h.areas.length)}</td><td>${size(h.m2)}</td></tr>`).join('')}</tbody></table></section>${on.map(headPage).join('')}`);
}
function printNow() {
  if (S.tab === 'heads' && S.head) { printSheet(headPage(heads.get(S.head))); return; }
  const r = impact(); if (!r) return;
  const at = S.fault?.head ? heads.get(S.fault.head).spots[0]?.at : S.fault?.at, lost = new Set(r.lost);
  const copy = body.querySelector('.ir-result').cloneNode(true); copy.querySelectorAll('.gd-actions, .ir-export').forEach((x) => x.remove()); copy.querySelectorAll('details').forEach((x) => { x.open = true; });
  printSheet(`<section class="ip-page">${svgMap([...r.lost, ...r.saved], (a) => (lost.has(a) ? '#e57373' : '#f0a020'), at ? [{ at, label: t('תקלה') }] : [])}${copy.outerHTML}<p>${t('הופק בתאריך')} ${today()}</p></section>`);
}

// --- אירועים ---
tabs.addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (!b) return; S.tab = b.dataset.tab; S.area = 0; draw(); body.scrollTop = 0; });
body.addEventListener('click', (e) => {
  const hit = (k) => e.target.closest(`[data-${k}]`);
  let b;
  if (hit('info')) return;
  if ((b = hit('what-if'))) setFault({ head: b.dataset.whatIf });
  else if (hit('back')) { S.head = ''; S.valve = null; draw(); body.scrollTop = 0; fit(core()); }
  else if (hit('clear-area')) { S.area = 0; draw(); }
  else if (hit('clear-fault')) { S.fault = null; S.closed.clear(); draw(); fit(core()); }
  else if (hit('book')) book();
  else if (hit('print')) printNow();
  else if ((b = hit('share'))) navigator.clipboard.writeText(location.href).then(() => { b.textContent = t('הקישור הועתק'); });
  else if ((b = hit('fly'))) { map?.easeTo({ center: b.dataset.fly.split(',').map(Number), zoom: 19 }); if (innerWidth < 760) panel.classList.remove('is-high'); }
  else if ((b = hit('head'))) pickHead(b.dataset.head, 'valve' in b.dataset ? b.dataset.valve : null);
  else if ((b = hit('valve'))) pickHead(S.head, S.valve === b.dataset.valve ? null : b.dataset.valve);
  else if ((b = hit('gap'))) { gapOpen = gapOpen === b.dataset.gap ? '' : b.dataset.gap; draw(); const g = gaps().find((x) => x.id === gapOpen); if (g?.list) fit(g.list); }
  else if ((b = hit('area'))) { S.area = Number(b.dataset.area); draw(); body.scrollTop = 0; fit([areaById.get(S.area)]); }
});
body.addEventListener('input', (e) => { if (!e.target.matches('[data-q]')) return; S.q = e.target.value; const at = e.target.selectionStart; draw(); const i = body.querySelector('[data-q]'); i.focus(); i.setSelectionRange(at, at); });
body.addEventListener('change', (e) => {
  if (e.target.matches('[data-sort]')) { S.sort = e.target.value; draw(); }
  else if (e.target.matches('[data-fault-head]')) { if (e.target.value) setFault({ head: e.target.value }); else { S.fault = null; draw(); } }
  else if (e.target.matches('[data-main]')) { S.closed[e.target.checked ? 'add' : 'delete'](Number(e.target.dataset.main)); draw(); }
});
// בטלפון: הלוח הוא גיליון תחתון, ולחיצה על הידית מגדילה או מקטינה אותו
root.querySelector('.gd-grip').addEventListener('click', () => { const c = panel.classList; if (c.contains('is-high')) c.replace('is-high', 'is-low'); else if (c.contains('is-low')) c.remove('is-low'); else c.add('is-high'); });
addEventListener('hashchange', () => { readHash(); draw(); });

readHash();
if (canDraw()) makeMap(); else root.querySelector('.gd-map').innerHTML = `<p class="gd-empty">${t('המפה לא זמינה בדפדפן הזה. הרשימות והחישובים עובדים גם בלעדיה.')}</p>`;
draw();
window.__ir = { S, net, heads, areas, setFault, get map() { return map; } };
