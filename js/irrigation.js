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
import { bookHtml } from './irrigation-book.js';
import { createEditor, EDIT_FIELDS, norm } from './irrigation-edit.js';
import { flow, headTree, network } from './irrigation-chart.js';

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
const TYPE_COLOR = { 'עונתיים': '#d6336c', 'מדשאות': '#2b9348', 'שיחים': '#b08900', 'שיחים חסכנים': '#8a6d3b', 'חורשה מושקת': '#1b5e20', 'חורשה': '#7cb342', 'לא מושקה': '#c2a878', 'ללא צמחיה': '#dcc9a3', 'שביל הליכה': '#8d99a0', 'מדרכה': '#8d99a0', 'מגרש חניה': '#6c757d' };
// כמה מגופים משקים שטח: אחד, שניים מאותו ראש, או שניים משני ראשים
const FEEDS = [['one', 'מגוף אחד', '#9cc5ae'], ['same', 'שני מגופים מאותו ראש', '#f08c00'], ['heads', 'מגופים משני ראשים', '#7b2cbf']];
const feedKind = (a) => (!a.feeds.length ? '' : a.feeds.length < 2 ? 'one' : a.feeds[0].head === a.feeds[1].head ? 'same' : 'heads');
// לפי השמות, ברוב הזוגות מגוף אחד מיועד לעצים והשני לשיחים. במקרה כזה השני אינו גיבוי לראשון
const treePair = (a) => a.feeds.length > 1 && a.feeds.filter((f) => /עצים/.test(f.valve)).length === 1;
const PALETTE = ['#257de0', '#f47230', '#00a884', '#e0a100', '#d9579a', '#008a17', '#6a4ce2', '#d93a3b', '#0e9bb5', '#8a5a2b'];
const DRY = '#d62828', WET = '#1677c8', REST = '#b9c4bd';
const BRANCH_NAME = { west: 'קו השקיה מערב', east: 'קו השקיה מזרח', parking: 'קו השקיה חניה צפונית', well: 'קו ההזנה מבאר גרף' };
const TABS = [['heads', 'ראשי מערכת'], ['areas', 'שטחים'], ['fault', 'תקלה'], ['gaps', 'מה חסר'], ['edit', 'עדכון']];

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
    all(AREAS, 'OBJECTID_12,GlobalID,AreaType,Shape__Area,MemorialGardensAreaID,IrrigationBoxCode1,IrrigationBoxCode2,Valve1_Name,Valve2_Name'),
    all(WATER, 'OBJECTID,GlobalID_1,WaterElementType,WaterElementName,WaterElementCode'),
    all(LINES, 'OBJECTID,GlobalID,LineName'),
  ]);
} catch (e) { console.warn(e); body.innerHTML = `<p class="gd-empty">${t('לא ניתן לטעון את הנתונים כרגע. נסו לרענן את הדף.')}</p>`; throw e; }

// שטח: לכל שטח עד שני זוגות של ראש ומגוף
const mid = (g) => { const r = g.type === 'Polygon' ? g.coordinates[0] : g.coordinates.reduce((a, b) => (b[0].length > a[0].length ? b : a))[0]; return [(Math.min(...r.map((p) => p[0])) + Math.max(...r.map((p) => p[0]))) / 2, (Math.min(...r.map((p) => p[1])) + Math.max(...r.map((p) => p[1]))) / 2]; };
// raw: הערכים כפי שהם בשכבה. מהם נגזרים סוג השטח והזוגות של ראש ומגוף, גם אחרי עדכון (js/irrigation-edit.js)
function read(a) {
  const r = a.raw;
  a.type = clean(r.AreaType);
  a.feeds = [[r.IrrigationBoxCode1, r.Valve1_Name], [r.IrrigationBoxCode2, r.Valve2_Name]].filter(([h]) => clean(h)).map(([h, v]) => ({ head: codeOf(h), valve: clean(v) }));
  a.names = a.feeds.map((f) => f.valve).join(' ');
  return a;
}
const areaOf = (p, geometry, oid = 'OBJECTID_12', gid = 'GlobalID') => read({ id: p[oid], gid: norm(p[gid]), no: p.MemorialGardensAreaID, m2: p.Shape__Area || 0, raw: Object.fromEntries(EDIT_FIELDS.map((k) => [k, p[k] ?? null])), geometry, at: mid(geometry) });
const areas = raw[0].map((f) => areaOf(f.properties, f.geometry));
const areaById = new Map(areas.map((a) => [a.id, a]));
const pointOf = (p, geometry, oid = 'OBJECTID', gid = 'GlobalID_1') => ({ id: p[oid], gid: norm(p[gid]), type: p.WaterElementType, name: clean(p.WaterElementName), code: codeOf(p.WaterElementCode), at: geometry.coordinates });
const water = raw[1].map((f) => pointOf(f.properties, f.geometry));
// ראשי מערכת: מיקום משכבת מתקני המים, והשטחים משכבת אזורי הגנים
const heads = new Map();
const headOf = (code) => heads.get(code) || heads.set(code, { code, spots: [], areas: [], valves: new Map(), m2: 0, drinking: null }).get(code);
function seat() {
  heads.forEach((h) => { h.spots = []; h.drinking = null; });
  water.filter((w) => /^Irrigation water box/.test(w.type || '') && w.code).forEach((w) => { const h = headOf(w.code); h.spots.push(w); h.drinking = /Drinking/.test(w.type); h.name = w.name; });
}
seat();
let garden = []; // השטחים המושקים
// מחלק את השטחים בין הראשים והמגופים. רץ שוב אחרי כל עדכון
function group() {
  heads.forEach((h) => { h.areas = []; h.valves = new Map(); h.m2 = 0; });
  areas.forEach((a) => a.feeds.forEach((f) => {
    const h = headOf(f.head); if (h.areas.includes(a)) return;
    h.areas.push(a); h.m2 += a.m2;
  }));
  garden = areas.filter((a) => a.feeds.length);
  areas.forEach((a) => a.feeds.forEach((f) => { const h = headOf(f.head), v = h.valves.get(f.valve) || h.valves.set(f.valve, { name: f.valve, areas: [], m2: 0 }).get(f.valve); v.areas.push(a); v.m2 += a.m2; }));
}
group();
const number = (c) => Number(String(c).match(/\d+/)?.[0] || 999);
const list = [...heads.values()].sort((a, b) => number(a.code) - number(b.code) || a.code.localeCompare(b.code));
const tint = (h, i) => { h.color = `hsl(${Math.round(i * 137.5) % 360} 62% ${i % 2 ? 42 : 54}%)`; };
list.forEach(tint);
const valvesOf = (h) => [...h.valves.values()].sort((a, b) => number(a.name) - number(b.name) || a.name.localeCompare(b.name, 'he'));
const valveColor = (h, name) => PALETTE[valvesOf(h).findIndex((v) => v.name === name) % PALETTE.length];

// רשת קווי ההשקיה. מגופים ראשיים בלי שם נקראים לפי הראש הקרוב
let mains, pipes, station, net, taps, roots; // נבנים ב-rewire, שוב אחרי הוספה של קו או מתקן
const nearHead = (at) => list.filter((h) => h.spots.length).map((h) => [h, Math.min(...h.spots.map((s) => meters(s.at, at)))]).sort((a, b) => a[1] - b[1])[0]?.[0];
const mainName = (id) => { const v = mains.find((x) => x.id === id); return v.name ? `${t('מגוף ראשי')} ${v.name.replace(/^MV\s*/, '')}` : `${t('מגוף ראשי ליד')} ${nearHead(v.at)?.code}`; };
const pathsOf = (f) => (f.geometry.type === 'LineString' ? [f.geometry.coordinates] : f.geometry.coordinates).map((path) => ({ name: clean(f.properties.LineName), branch: BRANCH[clean(f.properties.LineName)] || '', path, gid: f.properties.GlobalID }));
let lineRaw = raw[2];
function rewire() {
  mains = water.filter((w) => w.type === 'Main valve'); pipes = lineRaw.flatMap(pathsOf);
  station = water.find((w) => w.name.includes('השקיה מזרח'))?.at || pipes.find((p) => p.branch === 'east')?.path[0];
  net = buildNet(pipes.filter((p) => p.branch), [...mains.map((m) => ({ id: m.id, at: m.at, kind: 'valve' })), ...list.filter((h) => !h.drinking).flatMap((h) => h.spots.map((s) => ({ id: s.id, at: s.at, kind: 'head' })))], station);
  taps = water.filter((w) => ['Garden tap', 'Drinking water box'].includes(w.type)); // לא תלויים בקווי ההשקיה, לחיבור זמני של צינור
  WAY.clear(); roots = net.tree(); roots.forEach((r) => climb(r, r.branch, []));
}

// --- מצב, נשמר גם בקישור ---
const S = { view: 'map', tab: 'heads', q: '', head: '', valve: null, kind: null, types: new Set(), find: '', min: 0, twin: false, paint: 'head', area: 0, fault: null, closed: new Set(), sort: 'no' };
function readHash() {
  const p = new URLSearchParams(location.hash.slice(1));
  S.tab = TABS.some(([k]) => k === p.get('tab')) ? p.get('tab') : 'heads';
  S.view = p.get('view') === 'chart' ? 'chart' : 'map';
  S.types = new Set((p.get('types') || '').split('|').filter(Boolean)); S.find = p.get('find') || ''; S.twin = p.get('twin') === '1'; S.paint = ['type', 'feeds'].includes(p.get('paint')) ? p.get('paint') : 'head'; S.min = Number(p.get('min')) || 0;
  S.head = heads.has(p.get('head')) ? p.get('head') : ''; S.valve = p.get('valve'); S.area = areaById.has(Number(p.get('area'))) ? Number(p.get('area')) : 0;
  const f = p.get('fault') || ''; S.fault = null; S.closed = new Set((p.get('closed') || '').split(',').map(Number).filter((id) => mains.some((m) => m.id === id)));
  if (heads.has(f)) S.fault = { head: f }; else if (/^-?[\d.]+,-?[\d.]+$/.test(f)) { const x = net.edgeAt(f.split(',').map(Number), 8); if (x) S.fault = x; }
}
function writeHash() {
  const p = new URLSearchParams();
  if (S.tab !== 'heads') p.set('tab', S.tab);
  if (S.view === 'chart') p.set('view', 'chart');
  if (S.tab === 'areas') { if (S.types.size) p.set('types', [...S.types].join('|')); if (S.find) p.set('find', S.find); if (S.min) p.set('min', S.min); if (S.twin) p.set('twin', 1); }
  if (S.paint !== 'head' && ['heads', 'areas'].includes(S.tab)) p.set('paint', S.paint);
  if (S.tab === 'fault') { if (S.fault) p.set('fault', S.fault.head || S.fault.at.map((v) => v.toFixed(6)).join()); if (S.closed.size) p.set('closed', [...S.closed].join()); }
  else { if (S.head && S.tab === 'heads') p.set('head', S.head); if (S.valve !== null && S.head && S.tab === 'heads') p.set('valve', S.valve); if (S.area) p.set('area', S.area); }
  history.replaceState(null, '', `${location.pathname}${location.search}${p.size ? `#${p}` : ''}`);
}

// --- הדרך של המים: מתחנת המים, דרך הקו והמגופים הראשיים, עד הראש ---
const WAY = new Map();
const climb = (n, branch, over) => { const here = [...over, ...n.ids.filter((id) => mains.some((m) => m.id === id))]; n.ids.forEach((id) => { const w = water.find((x) => x.id === id); if (w && w.type !== 'Main valve' && !WAY.has(w.code)) WAY.set(w.code, { branch, valves: here }); }); n.kids.forEach((k) => climb(k, branch, here)); };
rewire();
const branchOf = (h) => WAY.get(h.code)?.branch || (h.drinking ? 'drink' : 'none');
const LINE_NAME = { ...BRANCH_NAME, drink: 'מי שתייה', none: 'קו לא ממופה' }, LINE_COLOR = { west: '#1677c8', east: '#5a4fcf', parking: '#2c9c8a', drink: '#0a9396', none: '#8a9a93' };

// --- חיפוש שטחים: לפי סוג, מילים בשם המגוף, גודל, ראש או מזהה ---
// שמות המגופים מתארים מקומות וצמחים ("דשא חרובים"), ולכן מהמילים שחוזרות בהם נבנות הצעות לחיפוש
const DULL = new Set('שיחים דשא עצים עונתי עונתיים צפון דרום מזרח מערב מזרחית מערבית צפונית דרומית לדשא לשביל שביל בין ליד מול סביב ראש מערכת אזור שורות צמוד לגן גן מרכז עד אחרי מעל מצד ועצים ברמה גבעה המטרה יציאת מים ימין שמאל כביש לכביש אי תנועה חדשים צפוניות עליון לכניסה'.split(' '));
const places = (() => { const n = new Map(); new Set(areas.flatMap((a) => a.feeds.map((f) => f.valve))).forEach((v) => new Set(v.replace(/[\d+]/g, '').split(/\s+/)).forEach((w) => { if (w.length > 2 && !DULL.has(w)) n.set(w, (n.get(w) || 0) + 1); })); return [...n].filter(([, c]) => c >= 2).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([w]) => w); })();
const typesAll = [...new Set(areas.map((a) => a.type).filter(Boolean))].sort((a, b) => (PLANTED.indexOf(a) + 1 || 99) - (PLANTED.indexOf(b) + 1 || 99));
const searching = () => S.types.size || S.find.trim() || S.min || S.twin;
function found() {
  const words = S.find.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const hit = (a, w) => a.names.toLowerCase().includes(w) || a.type.includes(w) || t(a.type).toLowerCase().includes(w) || String(a.no) === w || a.feeds.some((f) => f.head.toLowerCase() === codeOf(w).toLowerCase() || String(number(f.head)) === w);
  return areas.filter((a) => (a.feeds.length || PLANTED.includes(a.type) || S.types.has(a.type)) && (!S.twin || a.feeds.length > 1) && (!S.types.size || S.types.has(a.type)) && a.m2 >= S.min && words.every((w) => hit(a, w)));
}

// --- עדכון הנתונים, רק למשתמש מחובר עם הרשאת עריכה ---
function regroup() { areas.forEach(read); seat(); group(); heads.forEach((h, code) => { if (!h.spots.length && !h.areas.length) { heads.delete(code); list.splice(list.indexOf(h), 1); if (S.head === code) S.head = ''; } }); heads.forEach((h) => { if (!list.includes(h)) { tint(h, list.length); list.push(h); } }); list.sort((a, b) => number(a.code) - number(b.code) || a.code.localeCompare(b.code)); }
const editor = createEditor({
  areas, areaById, heads, codeOf, body, size, nAreas: (n) => nAreas(n), editUrl: site.irrigation?.editUrl || '',
  regroup,
  redraw: () => draw(), gaps: () => gaps(), show: (a) => fit([a]),
  // לארגז הכלים (js/irrigation-build.js)
  urls: { water: WATER, lines: LINES }, palette: PALETTE, stage: root.querySelector('.ir-stage'), map: () => (ready ? map : null), pipes: () => pipes,
  fold: () => { S.view = 'map'; if (innerWidth <= 760) { panel.classList.remove('is-high'); panel.classList.add('is-low'); } }, open: () => panel.classList.remove('is-low'), sync,
});

// אחרי שמירה של שטח, מתקן או קו: מכניסים לכאן את מה שנקרא מהמקור ומוציאים את מה שנמחק
function sync(layer, feats, gone, src) {
  const put = (l, x) => { const i = l.findIndex((y) => y.gid === x.gid); if (i < 0) l.push(x); else Object.assign(l[i], x); }, drop = (l) => { for (let i = l.length - 1; i >= 0; i--) if (gone.includes(l[i].gid)) l.splice(i, 1); };
  if (layer === 'areas') {
    drop(areas); feats.forEach((f) => { const a = areaOf(f.properties, f.geometry, src.oid, src.gid), old = areas.find((y) => y.gid === a.gid); if (old) { a.id = old.id; a.m2 = a.m2 || old.m2; } put(areas, a); });
    areaById.clear(); areas.forEach((a) => areaById.set(a.id, a));
  } else if (layer === 'water') { drop(water); feats.forEach((f) => put(water, pointOf(f.properties, f.geometry, src.oid, src.gid))); }
  else { lineRaw = lineRaw.filter((f) => !gone.includes(norm(f.properties.GlobalID))); feats.forEach((f) => lineRaw.push(f)); }
  regroup(); if (layer !== 'areas') { rewire(); S.fault = null; S.closed.clear(); }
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
const typeRows = (l, click = false) => { const rows = byType(l), max = Math.max(1, ...rows.map(([, x]) => sum(x))); return `<ul class="ir-types">${rows.map(([k, x]) => `<li${click ? ` role="button" tabindex="0" data-kind="${esc(k)}" aria-pressed="${S.kind === k}"` : ''}><span>${esc(t(k || 'לא צוין'))}</span><i><b style="width:${(100 * sum(x)) / max}%;background:${TYPE_COLOR[k] || '#8a9a93'}"></b></i><em>${size(sum(x))}</em></li>`).join('')}</ul>`; };
const facts = (rows) => `<div class="ir-facts">${rows.map(([v, l]) => `<div><b>${v}</b><span>${l}</span></div>`).join('')}</div>`;
const chip = (code) => `<button type="button" class="ir-chip" data-head="${esc(code)}"><i style="background:${heads.get(code)?.color}"></i><bdi>${esc(code)}</bdi></button>`;
const source = (h) => (h.drinking === null ? t('לא ממופה בשכבת מתקני המים') : t(h.drinking ? 'מי שתייה' : 'מי השקיה'));
const acts = (html) => `<div class="gd-actions">${html}<button type="button" class="gd-btn" data-share>${t('העתקת קישור')}</button><button type="button" class="gd-btn" data-print>${t('הדפסה')}</button></div>`;

// מסלול המים כשרשרת קצרה: תחנה, קו, מגופים ראשיים, ראש ומגוף
function route(h, valve) {
  const w = WAY.get(h.code), dot = (c, s, skip, at) => `<li${at ? ` data-at="${at}"` : ''}><i style="background:${c}"></i><span${skip ? ' data-i18n-skip' : ''}>${esc(s)}</span></li>`;
  return `<ol class="ir-way" aria-label="${t('הדרך של המים')}">${w ? dot('#1677c8', t('תחנת המים'), 0, station) : ''}${dot(LINE_COLOR[branchOf(h)], t(LINE_NAME[branchOf(h)]))}${(w?.valves || []).map((v) => dot('#1d7a46', mainName(v), 0, mains.find((m) => m.id === v).at)).join('')}${dot(h.color, h.code, 1, h.spots[0]?.at)}${valve !== undefined ? dot(valveColor(h, valve), valve || t('מגוף לא רשום'), 1) : ''}</ol>`;
}
function areaCard(a) {
  const more = a.feeds.map((f) => { const v = heads.get(f.head).valves.get(f.valve); return `<div class="ir-feed">${route(heads.get(f.head), f.valve)}<p>${v.areas.length > 1 ? `${t('אותו מגוף משקה יחד')} <b>${nAreas(v.areas.length)}</b>, ${size(v.m2)}. ` : t('המגוף הזה משקה רק את השטח הזה.')}</p><div class="ir-go">${chip(f.head)}<button type="button" class="gd-btn" data-head="${esc(f.head)}" data-valve="${esc(f.valve)}">${t('כל השטחים של המגוף')}</button></div></div>`; }).join('');
  return `<section class="ir-area"><header><small>${t('השטח שנבחר')}</small><button type="button" class="ir-x" data-clear-area aria-label="${t('סגירה')}">×</button></header><h3>${esc(t(a.type || 'לא צוין'))} · ${size(a.m2)}</h3>
    ${a.feeds.length ? `${more}${a.feeds.length > 1 ? `<p class="ir-tag"><b>${t(feedKind(a) === 'same' ? 'שני מגופים מאותו ראש' : 'מגופים משני ראשים')}.</b> ${t(treePair(a) ? 'לפי השמות, מגוף אחד מיועד לעצים והשני לשאר הצמחים, ולכן השני אינו בהכרח גיבוי.' : feedKind(a) === 'same' ? 'אם הראש מושבת, שניהם נסגרים.' : 'אם ראש אחד מושבת, השני עדיין משקה.')}</p>` : ''}` : `<p>${PLANTED.includes(a.type) ? t('לא רשום איזה ראש מערכת משקה את השטח הזה.') : t('שטח שאינו מושקה.')}</p>`}
    ${editor.can() ? `<button type="button" class="gd-btn" data-edit-area="${a.id}">${t('עדכון השטח')}</button>` : ''}<p class="gd-note">${t('מזהה שטח')}: <bdi>${esc(a.no ?? '')}</bdi>${a.type ? ` · <button type="button" class="ir-link" data-same="${esc(a.type)}">${t('כל השטחים מהסוג הזה')}</button>` : ''}</p></section>`;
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
    <div class="gd-actions"><button type="button" class="gd-btn" data-book>${t('חוברת השקיה להדפסה')}</button></div><p class="gd-note">${t('חוברת A4 מהנתונים של היום: רשת המים, מפות, עמוד לכל ראש ומפתח מגופים. לשמירה כקובץ בוחרים PDF בחלון ההדפסה.')}</p>`;
}
function headCard(h) {
  const vs = valvesOf(h), both = h.areas.filter((a) => a.feeds.length > 1), on = S.valve !== null ? h.valves.get(S.valve) : null;
  return `<button type="button" class="gd-back" data-back>${t('כל ראשי המערכת')}</button>
    <h2 class="ir-h"><i style="background:${h.color}"></i>${t('ראש מערכת')} <bdi>${esc(h.code)}</bdi></h2><p class="gd-note">${route(h)}${source(h)}${h.spots.length ? '' : ` · ${t('אין לו מיקום במפה')}`}</p>
    ${facts([[size(h.m2), t('שטח מושקה')], [num(h.areas.length), t('שטחים')], [num(vs.length), t('מגופים')]])}
    <h3>${t('מגופים')} ${info('irValves')}</h3>
    <ul class="ir-valves">${vs.map((v) => `<li><button type="button" data-valve="${esc(v.name)}" aria-pressed="${on === v}"><i style="background:${valveColor(h, v.name)}"></i><span data-i18n-skip>${esc(v.name || t('מגוף לא רשום'))}</span><small>${nAreas(v.areas.length)}</small><em>${size(v.m2)}</em></button></li>`).join('')}</ul>
    ${on && editor.can() ? `<div class="gd-actions">${on.name ? `<button type="button" class="gd-btn" data-edit-name>${t('שינוי שם המגוף')}</button>` : ''}<button type="button" class="gd-btn" data-edit-valve>${t('עדכון כל השטחים של המגוף')}</button></div>` : ''}
    <h3>${on ? `${t('סוגי השטח במגוף')} <span data-i18n-skip>${esc(on.name)}</span>` : t('מה הוא משקה')}</h3>${typeRows(on ? on.areas : h.areas, true)}<p class="gd-note">${t('לחיצה על סוג מבליטה אותו במפה ובתרשים.')}</p>
    ${both.length ? `<p class="ir-tag">${num(both.length)} ${t('מהשטחים מקבלים מים גם מראש נוסף')}: ${[...new Set(both.flatMap((a) => a.feeds.map((f) => f.head)))].filter((c) => c !== h.code).map(chip).join(' ')}</p>` : ''}
    ${acts(`<button type="button" class="gd-btn is-main" data-what-if="${esc(h.code)}">${t('מה קורה אם הוא מושבת?')}</button>`)}<div class="ir-export" data-export="head"></div>`;
}
// יחיד ורבים
const many = (n, one, more) => (n === 1 ? t(one) : `${num(n)} ${t(more)}`);
const nAreas = (n) => many(n, 'שטח אחד', 'שטחים'), nValves = (n) => many(n, 'מגוף אחד', 'מגופים');
// הלשונית "שטחים": מסננים, ואז מי משקה את מה שנמצא
function areasTab() {
  const l = found(), feeds = new Map();
  l.forEach((a) => a.feeds.forEach((f) => { const h = feeds.get(f.head) || feeds.set(f.head, { m2: 0, areas: new Set(), valves: new Map() }).get(f.head); if (!h.areas.has(a)) { h.areas.add(a); h.m2 += a.m2; } const v = h.valves.get(f.valve) || h.valves.set(f.valve, []).get(f.valve); v.push(a); }));
  const rows = [...feeds].sort((a, b) => b[1].m2 - a[1].m2), max = Math.max(1, ...rows.map(([, h]) => h.m2)), lone = l.filter((a) => !a.feeds.length);
  const word = (w) => S.find.trim().split(/\s+/).includes(w);
  return `<p class="ir-lead">${t('מחפשים שטחים ורואים מי משקה אותם. אפשר גם ללחוץ על שטח במפה.')} ${info('irAreas')}</p>
    <input type="search" class="gd-search" data-find placeholder="${t('מקום, צמח, סוג או מזהה: חרובים, מסעדה, דשא')}" aria-label="${t('חיפוש שטחים')}" value="${esc(S.find)}">
    <div class="ir-chips" role="group" aria-label="${t('סוג שטח')}">${typesAll.map((k) => `<button type="button" data-type="${esc(k)}" aria-pressed="${S.types.has(k)}"><i style="background:${TYPE_COLOR[k] || '#8a9a93'}"></i>${esc(t(k))}</button>`).join('')}</div>
    <div class="ir-chips is-words" role="group" aria-label="${t('מקומות וצמחים')}" data-i18n-skip>${places.map((w) => `<button type="button" data-word="${esc(w)}" aria-pressed="${word(w)}">${esc(w)}</button>`).join('')}</div>
    <div class="ir-chips"><button type="button" data-twin aria-pressed="${S.twin}"><i style="background:${FEEDS[2][2]}"></i>${t('מושקים משני מגופים')} <bdi>${num(areas.filter((a) => a.feeds.length > 1).length)}</bdi></button></div>
    <div class="gd-row"><label>${t('גודל')} <select data-min>${[[0, 'כל הגדלים'], [50, 'מעל 50 מ"ר'], [200, 'מעל 200 מ"ר'], [1000, 'מעל דונם']].map(([v, n]) => `<option value="${v}"${S.min === v ? ' selected' : ''}>${t(n)}</option>`).join('')}</select></label></div>
    <div class="gd-actions ir-tight"><button type="button" class="gd-btn" data-here>${t('מי משקה את המקום שבו אני עומד?')}</button>${searching() ? `<button type="button" class="gd-btn" data-clear-find>${t('ניקוי החיפוש')}</button>` : ''}</div><p class="gd-note" data-here-note hidden></p>
    ${facts([[num(l.length), t('שטחים')], [size(sum(l)), t('שטח כולל')], [num(rows.length), t('ראשי מערכת')]])}
    ${S.twin ? twins(l) : ''}<h3>${t('מי משקה אותם')}</h3>
    ${rows.map(([code, h], i) => `<details class="acc ir-who"${searching() && (i === 0 || rows.length < 4) ? ' open' : ''}><summary><span><i style="background:${heads.get(code).color}"></i><b><bdi>${esc(code)}</bdi></b><small>${nAreas(h.areas.size)}</small><em>${size(h.m2)}</em></span><u><s style="width:${(100 * h.m2) / max}%;background:${heads.get(code).color}"></s></u></summary>
      <ul>${[...h.valves].sort((a, b) => sum(b[1]) - sum(a[1])).map(([v, x]) => `<li><button type="button" class="ir-link" data-head="${esc(code)}" data-valve="${esc(v)}"><span data-i18n-skip>${esc(v || t('מגוף לא רשום'))}</span></button><small>${nAreas(x.length)} · ${size(sum(x))}</small><div>${[...x].sort((a, b) => b.m2 - a.m2).slice(0, 24).map((a) => `<button type="button" class="ir-bit" data-area="${a.id}" title="${esc(t(a.type))}" aria-pressed="${S.area === a.id}"><i style="background:${TYPE_COLOR[a.type] || '#8a9a93'}"></i>${size(a.m2)}</button>`).join('')}${x.length > 24 ? `<small>+${num(x.length - 24)}</small>` : ''}</div></li>`).join('')}</ul><button type="button" class="gd-btn" data-head="${esc(code)}">${t('לכל מה שהראש משקה')}</button></details>`).join('')}
    ${lone.length ? `<p class="ir-tag">${nAreas(lone.length)} ${t('בלי ראש מערכת רשום')} (${size(sum(lone))}).</p>` : ''}
    ${l.length ? '' : `<p class="gd-empty">${t('לא נמצאו שטחים. נסו מילה אחרת או פחות מסננים.')}</p>`}
    ${acts('')}<div class="ir-export" data-export="areas"></div>`;
}
// זוגות המגופים שמשקים יחד אותם שטחים
const pairKey = (a) => a.feeds.map((f) => `${f.head}|${f.valve}`).sort().join('~');
function twins(l) {
  const m = new Map(); l.forEach((a) => m.set(pairKey(a), [...(m.get(pairKey(a)) || []), a])); const trees = l.filter(treePair).length;
  return `<h3>${t('אילו מגופים משקים יחד')}</h3>${trees ? `<p class="ir-tag">${nAreas(trees)}: ${t('לפי השמות, מגוף אחד מיועד לעצים והשני לשאר הצמחים, ולכן השני אינו בהכרח גיבוי.')}</p>` : ''}
    <ul class="ir-pairs">${[...m].sort((a, b) => sum(b[1]) - sum(a[1])).map(([k, x]) => `<li><button type="button" data-pair="${esc(k)}">${x[0].feeds.map((f) => `<span><i style="background:${heads.get(f.head).color}"></i><bdi>${esc(f.head)}</bdi> · <span data-i18n-skip>${esc(f.valve || t('מגוף לא רשום'))}</span></span>`).join('')}<em>${size(sum(x))}</em><small>${nAreas(x.length)}</small></button></li>`).join('')}</ul>`;
}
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
    ${dry.length ? `<h3><em>3</em>${t('איך ממשיכים להשקות')}</h3>${openList ? `<p><b>${t('לשטחים האלה רשום ראש נוסף שעובד:')}</b></p><ul class="ir-steps">${openList}</ul>${r.saved.some(treePair) ? `<p class="ir-tag">${t('לפי השמות, בחלק מהשטחים מגוף אחד מיועד לעצים והשני לשאר הצמחים. בודקים בשטח שהמגוף שנשאר באמת מגיע לצמחים שצריכים מים.')}</p>` : ''}` : `<p>${t('לאף אחד מהשטחים האלה לא רשום ראש נוסף.')}</p>`}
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
    <p class="gd-note">${t('מי שיש לו הרשאת עריכה יכול להשלים את הנתונים כאן, אחרי התחברות.')}</p><div class="gd-actions"><button type="button" class="gd-btn is-main" data-tab-edit>${t('לעדכון הנתונים')}</button></div>`;
}

const EXPORT = {
  areas: () => ({ name: t('שטחים ומי משקה אותם'), header: [t('סוג שטח'), t('שטח במ"ר'), t('ראש מערכת'), t('מגוף'), t('מזהה שטח'), t('קו רוחב'), t('קו אורך')], rows: found().map((a) => [t(a.type), Math.round(a.m2), a.feeds.map((f) => f.head).join(', '), a.feeds.map((f) => f.valve).join(', '), a.no, a.at[1].toFixed(6), a.at[0].toFixed(6)]) }),
  head: () => ({ name: `${t('ראש מערכת')} ${S.head}`, header: [t('ראש מערכת'), t('מגוף'), t('סוג שטח'), t('שטח במ"ר'), t('מזהה שטח')], rows: valvesOf(heads.get(S.head)).flatMap((v) => v.areas.map((a) => [S.head, v.name, t(a.type), Math.round(a.m2), a.no])) }),
  fault: () => { const r = impact(); return { name: t('שטחים נפגעים'), header: [t('מצב'), t('סוג שטח'), t('שטח במ"ר'), t('ראש מערכת'), t('מגוף'), t('מזהה שטח')], rows: [...r.lost.map((a) => [t('בלי מים'), a]), ...r.saved.map((a) => [t('יש ראש נוסף'), a])].map(([k, a]) => [k, t(a.type), Math.round(a.m2), a.feeds.map((f) => f.head).join(', '), a.feeds.map((f) => f.valve).join(', '), a.no]) }; },
  gaps: () => ({ name: t('נתוני השקיה להשלמה'), header: [t('מה חסר'), t('סוג שטח'), t('שטח במ"ר'), t('ראש מערכת'), t('מגוף'), t('מזהה שטח'), t('קו רוחב'), t('קו אורך')], rows: gaps().flatMap((g) => (g.list || []).map((a) => [t(g.title), t(a.type), Math.round(a.m2), a.feeds.map((f) => f.head).join(', '), a.feeds.map((f) => f.valve).join(', '), a.no, a.at[1].toFixed(6), a.at[0].toFixed(6)]).concat((g.heads || []).map((h) => [t(g.title), '', '', h.code, '', '', '', '']))) }),
};

function draw() {
  tabs.innerHTML = TABS.filter(([k]) => k !== 'edit' || editor.can() || S.tab === 'edit').map(([k, l]) => `<button type="button" role="tab" data-tab="${k}" aria-selected="${S.tab === k}">${t(l)}</button>`).join('');
  const a = S.tab !== 'fault' && S.tab !== 'edit' && areaById.get(S.area);
  body.innerHTML = `${a ? areaCard(a) : ''}${S.tab === 'edit' ? editor.html() : S.tab === 'fault' ? faultTab() : S.tab === 'areas' ? areasTab() : S.tab === 'gaps' ? gapsTab() : S.head ? headCard(heads.get(S.head)) : headList()}`;
  body.querySelectorAll('[data-export]').forEach((e) => exportButtons(e, EXPORT[e.dataset.export]));
  writeHash(); paint(); chart();
}

// --- מפה ---
const AIR = { type: 'raster', tiles: ['https://tiles.arcgis.com/tiles/8lB32dT1LAPsoSlg/arcgis/rest/services/RHOrtho2025/MapServer/tile/{z}/{y}/{x}'], tileSize: 256, minzoom: 12, maxzoom: 20, attribution: 'אורתופוטו: רמת הנדיב' };
let map = null, ready = false, labels = [];
const fc = (features) => ({ type: 'FeatureCollection', features });
const ft = (geometry, properties, id) => ({ type: 'Feature', id, geometry, properties });
const pt = (c) => ({ type: 'Point', coordinates: c });
// הצבע לפי הבורר שעל המפה: ראש מערכת, סוג שטח או מספר המגופים
function tone(a) {
  if (S.paint === 'type') return a.type ? [TYPE_COLOR[a.type] || '#8a9a93', PLANTED.includes(a.type) || a.type === 'חורשה' ? 0.72 : 0.45] : [REST, 0.12];
  if (!a.feeds.length) return [REST, 0.12];
  if (S.paint === 'feeds') { const f = FEEDS.find(([k]) => k === feedKind(a)); return [f[2], f[0] === 'one' ? 0.4 : 0.85]; }
  return [heads.get(a.feeds[0].head).color, 0.55];
}
// שטח שמקבל מים משני מגופים מסומן בפסים, בצבע של המגוף או של הראש השני
function stripe(a, h) {
  if (S.paint !== 'head' || a.feeds.length < 2 || !['heads', 'areas'].includes(S.tab)) return '';
  const other = h ? a.feeds.find((f) => f !== a.feeds.find((x) => x.head === h.code)) : a.feeds[1];
  return `st:${h && other.head === h.code ? valveColor(h, other.valve) : !h && feedKind(a) === 'same' ? '#ffffff' : heads.get(other.head).color}`;
}
function drawStripe(id) { // אריח של 14 פיקסלים עם פס אלכסוני ברקע שקוף
  const n = 28, e = document.createElement('canvas'); e.width = e.height = n; const x = e.getContext('2d');
  [['#fff', 12], [id.slice(3), 9]].forEach(([c, w]) => { x.strokeStyle = c; x.lineWidth = w; x.beginPath(); [-n, 0, n].forEach((d) => { x.moveTo(d - 4, n + 4); x.lineTo(d + n + 4, -4); }); x.stroke(); });
  return x.getImageData(0, 0, n, n);
}
// הצבע של כל שטח לפי מה שמוצג בלוח
function areaPaint() {
  const r = S.tab === 'fault' ? impact() : null, h = S.tab === 'heads' && heads.get(S.head), lost = new Set(r?.lost), saved = new Set(r?.saved), gap = S.tab === 'gaps' && gaps().find((g) => g.id === gapOpen), mark = new Set(gap?.list || (S.tab === 'gaps' && !gap ? gaps().find((g) => g.id === 'nohead')?.list : []));
  const lacks = S.tab === 'edit' && editor.can() ? editor.lacks() : new Set();
  const hits = new Set(S.tab === 'areas' ? found() : []);
  return fc(areas.map((a) => {
    let c = REST, o = 0.12;
    if (S.tab === 'fault') { if (lost.has(a)) { c = DRY; o = 0.62; } else if (saved.has(a)) { c = '#f0a020'; o = 0.65; } else if (a.feeds.length) { c = '#5aa9e6'; o = 0.3; } }
    else if (S.tab === 'edit') { if (editor.has(a.id)) { c = '#ff7a00'; o = 0.85; } else if (lacks.has(a)) { c = '#d6336c'; o = 0.6; } else if (a.feeds.length) { c = heads.get(a.feeds[0].head).color; o = 0.28; } else { o = 0.3; } }
    else if (S.tab === 'gaps') { if (mark.has(a)) { c = '#d6336c'; o = 0.7; } else if (a.feeds.length) { c = '#6fae86'; o = 0.35; } }
    else if (S.tab === 'areas') { if (hits.has(a)) { [c, o] = tone(a); if (searching()) o = Math.max(o, 0.78); } else if (S.paint === 'type' && !searching()) [c, o] = tone(a); }
    else if (h) { const f = a.feeds.find((x) => x.head === h.code); if (f) { c = S.paint === 'head' ? valveColor(h, f.valve) : tone(a)[0]; o = (S.valve === null || f.valve === S.valve) && (S.kind === null || a.type === S.kind) ? 0.72 : 0.16; } }
    else [c, o] = tone(a);
    return ft(a.geometry, { c, o, s: o > 0.3 ? stripe(a, h) : '', on: a.id === S.area || (S.tab === 'edit' && editor.has(a.id)) ? 1 : 0 }, a.id);
  }));
}
function linePaint() {
  const r = S.tab === 'fault' ? impact() : null;
  const irr = net.edges.map((e, i) => ft({ type: 'LineString', coordinates: net.shape(i) }, { edge: i, c: !r ? WET : r.cut.has(i) ? DRY : e.branch === 'well' ? (r.well ? DRY : WET) : r.got.has(i) ? WET : '#8d99a0', w: S.tab === 'fault' ? 4 : 2 }));
  return fc(irr);
}
const drinkPaint = () => fc(pipes.filter((p) => (S.tab === 'edit' ? !p.branch : /^Drinking/.test(p.name))).map((p) => ft({ type: 'LineString', coordinates: p.path }, {})));
const tapPaint = () => fc((S.tab === 'edit' ? water.filter((w) => !/^Irrigation water box/.test(w.type || '')) : taps).map((w) => ft(pt(w.at), { c: w.type === 'Main valve' ? '#1d7a46' : '#0a9396' })));
function marks() {
  const r = S.tab === 'fault' ? impact() : null, out = [];
  list.forEach((h) => h.spots.forEach((s) => out.push(ft(pt(s.at), { k: 'head', code: h.code, label: h.code, c: r?.dry.has(h.code) ? DRY : S.tab === 'fault' ? WET : h.color, big: S.head === h.code && S.tab === 'heads' ? 1 : 0, o: S.tab === 'heads' && S.head && S.head !== h.code ? 0.45 : 1 }))));
  return fc(out);
}
function paint() {
  if (!ready) return;
  map.getSource('areas').setData(areaPaint()); map.getSource('pipes').setData(linePaint()); map.getSource('heads').setData(marks());
  const fault = S.tab === 'fault', r = fault ? impact() : null;
  // בעדכון רואים את כל הקווים והמתקנים, כדי לא להוסיף פעמיים את אותו דבר
  const wet = fault || (S.tab === 'edit' && editor.can()); map.getSource('drink').setData(drinkPaint()); map.getSource('taps').setData(tapPaint());
  ['drink', 'taps'].forEach((id) => map.setLayoutProperty(id, 'visibility', wet ? 'visible' : 'none'));
  labels.forEach((m) => m.remove()); labels = [];
  const mark = (at, cls, html, title, click) => { const e = document.createElement(click ? 'button' : 'div'); e.className = `ir-mark ${cls}`; e.innerHTML = html; e.title = title; if (click) { e.type = 'button'; e.addEventListener('click', (x) => { x.stopPropagation(); click(); }); } labels.push(new maplibregl.Marker({ element: e }).setLngLat(at).addTo(map)); };
  if (fault) {
    mains.forEach((m) => { const shut = S.closed.has(m.id), need = r?.close.includes(m.id); mark(m.at, `is-main${shut || need ? ' is-shut' : ''}`, '<i></i>', `${mainName(m.id)}: ${t(shut ? 'סגור בהדמיה' : need ? 'צריך לסגור' : 'פתוח')}`, () => { S.closed[shut ? 'delete' : 'add'](m.id); draw(); panel.querySelector('.ir-result')?.scrollIntoView({ block: 'start' }); }); });
    mark(station, 'is-station', '💧', t('תחנת המים'));
    const at = S.fault?.head ? heads.get(S.fault.head).spots[0]?.at : S.fault?.at; if (at) mark(at, 'is-fault', '!', t('מקום התקלה'));
  }
  drawKey(); rest();
}
// הדגשה של שטח: הוא עצמו, שאר השטחים של אותם מגופים, וקו מקווקו אל כל ראש שמשקה אותו
let aim = null; // מה שמצביעים עליו עכשיו בתרשים
// מה שנשאר מודגש במפה כשלא מצביעים על כלום: הבחירה. לצד התרשים רואים גם את הראש שלה
function rest() {
  const d = S.view !== 'chart' ? null : S.area ? { area: S.area } : S.tab === 'heads' && S.head && S.valve !== null ? { valve: S.valve } : null;
  const mark = d && aimed({ dataset: d });
  if (mark?.[0]?.length) glow(...mark); else hot(areaById.get(S.area));
}
function hot(a) {
  if (!ready) return;
  const mates = a ? new Set([a, ...a.feeds.flatMap((f) => heads.get(f.head).valves.get(f.valve).areas)]) : [];
  map.getSource('hot').setData(fc([...[...mates].map((x) => ft(x.geometry, { me: x === a ? 1 : 0 })), ...(a ? a.feeds.flatMap((f) => { const s = heads.get(f.head).spots.map((p) => p.at).sort((p, q) => meters(p, a.at) - meters(q, a.at))[0]; return s ? [ft({ type: 'LineString', coordinates: [a.at, s] }, {})] : []; }) : [])]));
}
// הבהרה זמנית במפה של מה שמצביעים עליו בתרשים. הנקודות מסמנות גם שטחים קטנים מאוד
// rays: קווים מקווקווים מהשטחים אל ראש המערכת
function glow(l, dots = [], rays = []) {
  if (!ready) return;
  if (!l.length && !dots.length) { rest(); return; } // אין על מה להצביע: חוזרים לבחירה
  map.getSource('hot').setData(fc([...l.map((x) => ft(x.geometry, { me: 0, g: 1 })), ...rays.map((r) => ft({ type: 'LineString', coordinates: r }, {})), ...[...dots, ...(l.length < 4 ? l.map((x) => x.at) : [])].map((p) => ft(pt(p), {}))]));
}
// --- תצוגת התרשים: לצד המפה, לפי מה שנבחר בלוח ---
const pane = document.createElement('div'); pane.className = 'ir-chart'; pane.hidden = true;
const flip = document.createElement('div'); flip.className = 'ir-flip'; flip.setAttribute('role', 'group');
flip.innerHTML = `<button type="button" data-view="map">${t('מפה')}</button><button type="button" data-view="chart">${t('תרשים')}</button>`;
const stage = root.querySelector('.ir-stage'); stage.prepend(pane); stage.append(flip);
// הקו המפריד: גרירה או חצים משנים את החלוקה, לחיצה כפולה מחזירה. נשמר בדפדפן, בנפרד לרוחב ולגובה (טלפון)
const bar = document.createElement('div'); bar.className = 'ir-split'; bar.tabIndex = 0; bar.setAttribute('role', 'separator'); bar.title = t('גוררים כדי להרחיב את התרשים או את המפה. לחיצה כפולה מחזירה לגודל הרגיל.'); bar.setAttribute('aria-label', bar.title); pane.after(bar);
const SPLIT = 'rh.irSplit', tall = () => innerWidth <= 760, part = () => (tall() ? '--map-h' : '--map-w');
let share = {}; try { share = JSON.parse(localStorage.getItem(SPLIT)) || {}; } catch { /* אין אחסון: נשאר הגודל הרגיל */ }
function divide(v) { // v: החלק של המפה באחוזים. בלי ערך חוזרים לרגיל
  if (v) share[part()] = Math.round(Math.min(78, Math.max(18, v)) * 10) / 10; else delete share[part()];
  setShare(); map?.resize();
}
function setShare() { ['--map-w', '--map-h'].forEach((k) => (share[k] ? stage.style.setProperty(k, `${share[k]}%`) : stage.style.removeProperty(k))); bar.setAttribute('aria-orientation', tall() ? 'horizontal' : 'vertical'); bar.setAttribute('aria-valuenow', Math.round(share[part()] || (tall() ? 48 : 36))); }
function divided() { try { localStorage.setItem(SPLIT, JSON.stringify(share)); } catch { /* לא נשמר */ } chart(); if (ready) refit(); }
setShare();
bar.addEventListener('pointerdown', (e) => {
  e.preventDefault(); bar.setPointerCapture(e.pointerId); bar.classList.add('is-on'); let moved = false, wait = 0;
  const go = (x) => { moved = true; cancelAnimationFrame(wait); wait = requestAnimationFrame(() => { const r = stage.getBoundingClientRect(), rtl = document.documentElement.dir === 'rtl'; divide(100 * (tall() ? (x.clientY - r.top) / r.height : rtl ? (x.clientX - r.left) / r.width : (r.right - x.clientX) / r.width)); chart(); }); };
  const end = () => { bar.removeEventListener('pointermove', go); ['pointerup', 'pointercancel'].forEach((k) => bar.removeEventListener(k, end)); bar.classList.remove('is-on'); if (moved) setTimeout(divided, 30); };
  bar.addEventListener('pointermove', go); ['pointerup', 'pointercancel'].forEach((k) => bar.addEventListener(k, end));
});
bar.addEventListener('dblclick', () => { divide(); divided(); });
bar.addEventListener('keydown', (e) => {
  const rtl = document.documentElement.dir === 'rtl', step = { ArrowLeft: rtl ? -4 : 4, ArrowRight: rtl ? 4 : -4, ArrowUp: -4, ArrowDown: 4 }[e.key]; if (!step || tall() !== /Up|Down/.test(e.key)) return;
  e.preventDefault(); divide((share[part()] || (tall() ? 48 : 36)) + step); divided();
});  // התרשים עומד לצד המפה, והמפה מוקטנת
const rtl = lang !== 'en', plain = (m2) => (m2 >= 1000 ? `${num(m2 / 1000, 1)} ${t('דונם')}` : `${num(m2)} ${t('מ"ר')}`);
const ringOf = (a) => (a.geometry.type === 'Polygon' ? a.geometry.coordinates[0] : a.geometry.coordinates.reduce((x, y) => (y[0].length > x[0].length ? y : x))[0]);
const colorOf = (k) => TYPE_COLOR[k] || '#8a9a93';
function pairs(l, keyA, keyB, color) { const m = new Map(); l.forEach((x) => { const a = keyA(x), b = keyB(x), k = `${a}\u0000${b}`, o = m.get(k) || m.set(k, { a, b, v: 0, color: color(x) }).get(k); o.v += x.a.m2; }); return [...m.values()].map((o) => ({ ...o, tip: plain(o.v) })); }
// הרשת הראשית כתרשים. r: תוצאת התקלה, או null כשהכול תקין
function networkSvg(W, H, r) {
  const got = r?.got, part = (n) => n.edges.some((e) => r?.cut.has(e));
  const grow = (n) => {
    const kids = [...n.ids.map((id) => water.find((w) => w.id === id)).filter((w) => w && w.type !== 'Main valve').map((w) => { const x = heads.get(w.code), dry = r?.dry.has(w.code); return { kind: 'head', label: w.code, sub: plain(x.m2), color: dry ? DRY : WET, act: { head: w.code }, pipe: dry ? '#8d99a0' : WET, pipeTip: w.code, kids: [] }; }), ...n.kids.map(grow)];
    const v = n.ids.find((id) => mains.some((m) => m.id === id)), shut = v && (S.closed.has(v) || r?.close.includes(v)), mid2 = n.edges[Math.floor(n.edges.length / 2)], [p, q] = net.shape(mid2);
    return { kind: v ? 'valve' : '', label: v ? mainName(v).replace(t('מגוף ראשי'), '').trim() : '', tip: v ? `${mainName(v)}: ${t(shut ? 'סגור' : 'פתוח')}` : '', color: shut ? DRY : '#1d7a46', act: v ? { valveMain: v } : null, broken: part(n), pipe: part(n) ? DRY : got && !n.edges.every((e) => got.has(e)) ? '#8d99a0' : WET, pipeTip: t('לחיצה מסמנת כאן פיצוץ'), pipeAct: { burst: [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2].join() }, kids };
  };
  const lines = roots.map((x) => { const g = grow(x); return { ...g, kind: g.kind || 'joint', line: x.branch }; }).filter((x) => x.kids.length);
  const fix = (o) => { if (o.act?.valveMain) o.act = { main: o.act.valveMain }; o.kids.forEach(fix); return o; };
  return network({ W, H, rtl, label: t('רשת ההשקיה הראשית'), root: { kind: 'root', label: t('תחנת המים'), kids: lines.map((l) => ({ kind: 'line', label: t({ west: 'מערב', east: 'מזרח', parking: 'חניה צפונית' }[l.line] || ''), pipe: l.pipe, broken: l.broken, pipeAct: l.pipeAct, pipeTip: l.pipeTip, kids: [fix(l)] })) } });
}
function chart() {
  const on = S.view === 'chart', was = root.classList.contains('is-chart'); pane.hidden = !on; root.classList.toggle('is-chart', on);
  if (on !== was && map) { map.resize(); if (ready) refit(); }
  flip.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === S.view)));
  if (!on) return;
  const W = Math.max(540, pane.clientWidth - 28), H = Math.max(300, pane.clientHeight - 120); let title, note, svg, legend = '';
  const types = (l) => `<ul class="ir-legend">${[...new Set(l.map((a) => a.type))].sort((a, b) => (PLANTED.indexOf(a) + 1 || 99) - (PLANTED.indexOf(b) + 1 || 99)).map((k) => `<li><i style="background:${colorOf(k)}"></i>${esc(t(k || 'לא צוין'))}</li>`).join('')}</ul>`;
  const h = S.tab === 'heads' && heads.get(S.head);
  const headNode = (c, v) => ({ id: `h:${c}`, label: c, sub: plain(v), color: heads.get(c).color, v, act: { head: c } });
  if (S.tab === 'fault') {
    title = t('רשת ההשקיה הראשית'); note = t('לחיצה על קו מסמנת פיצוץ. לחיצה על מעוין סוגרת או פותחת מגוף ראשי. המרחקים אינם לפי קנה מידה.'); svg = networkSvg(W, H, impact());
    legend = `<ul class="ir-legend"><li><i style="background:${WET}"></i>${t('מקבל מים')}</li><li><i style="background:${DRY}"></i>${t('בלי מים')}</li><li><i class="is-valve"></i>${t('מגוף ראשי')}</li></ul>`;
  } else if (h) {
    title = `${t('ראש מערכת')} ${h.code}`; note = t('כל צורה היא שטח אחד, בצורתו האמיתית ובצבע של סוג השטח. הגדלים מקורבים. הצבעה על מגוף או על שטח מראה במפה איפה הוא, ולחיצה משאירה אותו מודגש.');
    svg = headTree({ W, rtl, code: h.code, color: h.color, sub: plain(h.m2), label: title, valves: valvesOf(h).map((v) => ({ name: v.name, label: v.name || t('מגוף לא רשום'), sub: `${nAreas(v.areas.length)} · ${plain(v.m2)}`, color: valveColor(h, v.name), off: S.valve !== null && S.valve !== v.name, areas: v.areas.map((a) => ({ id: a.id, m2: a.m2, ring: ringOf(a), color: colorOf(a.type), tip: `${t(a.type || 'לא צוין')} · ${plain(a.m2)}`, on: a.id === S.area, off: S.kind !== null && a.type !== S.kind })) })) });
    legend = route(h) + types(h.areas);
  } else {
    const l = (S.tab === 'areas' ? found() : garden).flatMap((a) => [...new Map(a.feeds.map((f) => [f.head, { a, ...f }])).values()]), total = (key) => { const m = new Map(); l.forEach((x) => m.set(key(x), (m.get(key(x)) || 0) + x.a.m2)); return m; };
    const byHead = total((x) => x.head), typeCol = [...total((x) => x.a.type)].sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ id: `t:${k}`, label: t(k || 'לא צוין'), sub: plain(v), color: colorOf(k), v, act: { type: k } }));
    if (!l.length) { title = t('שטחים'); note = t('לא נמצאו שטחים. נסו מילה אחרת או פחות מסננים.'); svg = ''; }
    else if (S.tab === 'areas') {
      const headCol = [...byHead].sort((a, b) => b[1] - a[1]).map(([c, v]) => headNode(c, v)), vk = (x) => `v:${x.head}/${x.valve}`, valves = total(vk), deep = valves.size <= 40, first = new Map(l.map((x) => [vk(x), x])), order = new Map(headCol.map((n, i) => [n.id, i]));
      title = t('מי משקה את השטחים שנמצאו'); note = t(deep ? 'מסוג השטח, דרך ראש המערכת, אל המגוף. עובי הפס לפי השטח.' : 'מסוג השטח אל ראש המערכת. עובי הפס לפי השטח. חיפוש ממוקד יותר מוסיף גם את המגופים.');
      svg = flow({ W, H, rtl, label: title, cols: [typeCol, headCol, ...(deep ? [[...valves].sort((a, b) => order.get(`h:${first.get(a[0]).head}`) - order.get(`h:${first.get(b[0]).head}`) || b[1] - a[1]).map(([k, v]) => { const x = first.get(k); return { id: k, label: x.valve || t('מגוף לא רשום'), sub: '', color: heads.get(x.head).color, v, act: { head: x.head, valve: x.valve } }; })] : [])], links: [...pairs(l, (x) => `t:${x.a.type}`, (x) => `h:${x.head}`, (x) => colorOf(x.a.type)), ...(deep ? pairs(l, (x) => `h:${x.head}`, vk, (x) => heads.get(x.head).color) : [])] });
    } else {
      const order = ['west', 'east', 'parking', 'drink', 'none'], br = (x) => branchOf(heads.get(x.head)), lines = total(br);
      title = t('מי משקה מה: המערכת כולה'); note = t('מהקו, דרך ראש המערכת, אל סוג השטח. עובי הפס לפי השטח. לחיצה על ראש פותחת את התרשים שלו, ולחיצה על סוג מציגה את כל השטחים שלו.');
      svg = flow({ W, H, rtl, label: title, cols: [order.filter((k) => lines.has(k)).map((k) => ({ id: `l:${k}`, label: t(LINE_NAME[k]), sub: plain(lines.get(k)), color: LINE_COLOR[k], v: lines.get(k) })), [...byHead].sort((a, b) => order.indexOf(branchOf(heads.get(a[0]))) - order.indexOf(branchOf(heads.get(b[0]))) || number(a[0]) - number(b[0])).map(([c, v]) => headNode(c, v)), typeCol], links: [...pairs(l, (x) => `l:${br(x)}`, (x) => `h:${x.head}`, (x) => LINE_COLOR[br(x)]), ...pairs(l, (x) => `h:${x.head}`, (x) => `t:${x.a.type}`, (x) => colorOf(x.a.type))] });
    }
  }
  const keep = pane.dataset.key === title ? pane.scrollTop : 0; pane.dataset.key = title;
  pane.innerHTML = `<header><h2>${esc(title)}</h2><button type="button" class="gd-btn" data-print-chart>${t('הדפסת התרשים')}</button><p>${note}</p>${legend}</header><div class="ir-svg">${svg}</div>`;
  pane.scrollTop = keep;
}
// אילו שטחים ואיזו נקודה שייכים למה שמצביעים עליו בתרשים
function aimed({ dataset: d }) {
  const shown = S.tab === 'areas' ? found() : garden;
  // המגופים עצמם נמצאים בארון של הראש, ולכן לכל שטח או מגוף מסומן גם הראש שלו
  const toHead = (l, code) => { const spots = heads.get(code)?.spots.map((s) => s.at) || []; return [l, spots, spots.length ? l.slice(0, 40).map((a) => [a.at, [...spots].sort((p, q) => meters(p, a.at) - meters(q, a.at))[0]]) : []]; };
  if (d.at) return [[], [d.at.split(',').map(Number)]];
  if (d.area) { const a = areaById.get(Number(d.area)); return a ? toHead([a], S.head || a.feeds[0]?.head) : [[]]; }
  if (d.main) return [[], [mains.find((m) => m.id === Number(d.main)).at]];
  if (d.burst) return [[], [d.burst.split(',').map(Number)]];
  if ('type' in d) return [shown.filter((a) => a.type === d.type)];
  const h = heads.get(d.head || S.head);
  if (h && ('valve' in d || d.head)) { const l = ('valve' in d ? h.valves.get(d.valve)?.areas : h.areas) || []; const some = S.tab === 'areas' ? l.filter((a) => shown.includes(a)) : l; return 'valve' in d ? toHead(some, h.code) : [some, h.spots.map((s) => s.at)]; }
  if (d.n?.startsWith('l:')) return [garden.filter((a) => a.feeds.some((f) => `l:${branchOf(heads.get(f.head))}` === d.n))];
  return [[]];
}
// ריחוף על צומת בתרשים הזרימה משאיר מודגש רק את מה שמחובר אליו
// הצבעה על משהו שלא נראה כולו במפה: אחרי רגע המפה זזה כך שרואים גם את השטחים וגם את הראש. אם הכול כבר נראה, היא לא זזה
let soon;
function reveal(spot, [l, dots = []]) {
  if (spot !== aim || !map) return;
  if (map.isMoving()) { soon = setTimeout(reveal, 300, spot, [l, dots]); return; }
  const code = spot.dataset.head || S.head || (spot.dataset.area && areaById.get(Number(spot.dataset.area))?.feeds[0]?.head), pts = l.length ? spotsFor(l, code) : dots, b = map.getBounds();
  if (![...corners(l), ...pts].every((p) => b.contains(p))) fit(l, pts);
}
pane.addEventListener('pointerover', (e) => {
  const spot = e.target.closest('.ic [data-area], .ic [data-valve], .ic [data-head], .ic [data-type], .ic [data-main], .ic [data-burst], .ic [data-n], .ir-way [data-at]');
  if (spot !== aim) { aim = spot; const mark = spot ? aimed(spot) : [[]]; glow(...mark); clearTimeout(soon); if (spot && !('type' in spot.dataset) && (mark[0].length || mark[1]?.length)) soon = setTimeout(reveal, 350, spot, mark); }
  const n = e.target.closest('.ic-node[data-n]'), svg = pane.querySelector('svg.ic'); if (!svg) return;
  svg.classList.toggle('is-focus', !!n); if (!n) return;
  const id = n.dataset.n, near = new Set([id]);
  svg.querySelectorAll('.ic-link').forEach((l) => { const yes = l.dataset.a === id || l.dataset.b === id; l.classList.toggle('is-hot', yes); if (yes) near.add(l.dataset.a).add(l.dataset.b); });
  svg.querySelectorAll('.ic-node').forEach((x) => x.classList.toggle('is-hot', near.has(x.dataset.n)));
});
pane.addEventListener('pointerleave', () => { aim = null; clearTimeout(soon); glow([]); });
pane.addEventListener('pointerleave', () => pane.querySelector('svg.ic')?.classList.remove('is-focus'));
const press = (e) => {
  clearTimeout(soon);
  const b = e.target.closest('[data-print-chart], [data-main], [data-burst], [data-type], [data-area], [data-head], [data-valve]'); if (!b) return;
  const d = b.dataset;
  if ('printChart' in d) printSheet(`<section class="ip-page is-chart">${pane.innerHTML}</section>`);
  else if (d.main) { const id = Number(d.main); S.closed[S.closed.has(id) ? 'delete' : 'add'](id); draw(); }
  else if (d.burst) setFault(net.edgeAt(d.burst.split(',').map(Number), 60));
  else if ('type' in d) { S.tab = 'areas'; S.types = new Set([d.type]); S.find = ''; S.area = 0; draw(); body.scrollTop = 0; }
  else if (d.area) { S.area = S.area === Number(d.area) ? 0 : Number(d.area); draw(); body.scrollTop = 0; refit(); }
  else if (d.head) { if (S.tab === 'fault') setFault({ head: d.head }); else { S.area = 0; pickHead(d.head, 'valve' in d ? d.valve : null); } }
  else if ('valve' in d) pickHead(S.head, S.valve === d.valve ? null : d.valve);
};
pane.addEventListener('click', press);
pane.addEventListener('keydown', (e) => { if (['Enter', ' '].includes(e.key) && e.target.closest('g')) { e.preventDefault(); press(e); } });
flip.addEventListener('click', (e) => { const b = e.target.closest('[data-view]'); if (!b) return; S.view = b.dataset.view; writeHash(); chart(); });
let sizing; addEventListener('resize', () => { clearTimeout(sizing); sizing = setTimeout(chart, 200); });

const key = document.createElement('ul'); key.className = 'ir-key'; root.querySelector('.gd-map').append(key);

const BY = [['head', 'ראש'], ['type', 'סוג שטח'], ['feeds', 'מספר מגופים']];
key.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return; e.stopPropagation();
  if (b.dataset.by) { S.paint = b.dataset.by; draw(); return; }
  // לחיצה על שורה במקרא מסננת לפיה
  if (b.dataset.only) { const k = b.dataset.only, same = S.tab === 'areas' && S.types.size === 1 && S.types.has(k); S.tab = 'areas'; S.twin = false; S.types = new Set(same ? [] : [k]); } else { S.twin = !(S.twin && S.tab === 'areas'); S.tab = 'areas'; }
  S.area = 0; draw(); body.scrollTop = 0; if (searching()) fitFound(); else fit(core());
});
// בורר הצבע והמקרא שלו, עם השטח הכולל של כל שורה
function chooser() {
  const h = S.tab === 'heads' && heads.get(S.head), base = h ? h.areas : areas, by = `<li class="ir-by" role="group" aria-label="${t('צבע במפה')}">${BY.map(([k, n]) => `<button type="button" data-by="${k}" aria-pressed="${S.paint === k}">${t(n)}</button>`).join('')}</li>`;
  const row = (c, n, l, k, on) => `<li><button type="button" ${k}${on ? ' aria-pressed="true"' : ''}><i style="background:${c}"></i>${t(n)}<b>${size(sum(l))}</b></button></li>`;
  if (S.paint === 'type') return by + typesAll.map((k) => [k, base.filter((a) => a.type === k)]).filter(([, l]) => sum(l) > 50 || (h && l.length)).map(([k, l]) => row(TYPE_COLOR[k] || '#8a9a93', k, l, `data-only="${esc(k)}"`, S.types.has(k))).join('');
  if (S.paint === 'feeds') return by + FEEDS.map(([k, n, c]) => [k, n, c, base.filter((a) => feedKind(a) === k)]).filter((x) => x[3].length).map(([k, n, c, l]) => (k === 'one' ? `<li><i style="background:${c}"></i>${t(n)}</li>` : row(c, n, l, 'data-two', S.twin))).join('');
  return `${by}<li>${t(h ? 'צבע לכל מגוף' : 'צבע לכל ראש מערכת')}</li>${base.some((a) => a.feeds.length > 1) ? `<li><i class="is-twin"></i>${t('פסים: מושקה משני מגופים')}</li>` : ''}<li><i class="is-line" style="background:${WET}"></i>${t('קו השקיה ראשי')}</li>`;
}
function drawKey() {
  if (S.tab === 'heads' || S.tab === 'areas') { key.innerHTML = chooser(); return; }
  const rows = S.tab === 'fault' ? [[DRY, 'בלי מים'], ['#f0a020', 'יש ראש נוסף'], ['#5aa9e6', 'מקבל מים'], [WET, 'קו השקיה ראשי', 1], ['#0a9396', 'קו מי שתייה', 1]] : S.tab === 'edit' ? [['#ff7a00', 'נבחר לעדכון'], ['#d6336c', 'להשלמה']] : [['#d6336c', 'להשלמה'], ['#6fae86', 'רשום ראש מערכת']];
  key.innerHTML = `${rows.map(([c, l, line]) => `<li><i class="${line ? 'is-line' : ''}" style="background:${c}"></i>${t(l)}</li>`).join('')}`;
}
// מה שמוצג עכשיו, כשגודל המפה משתנה
function refit() {
  const h = S.tab === 'heads' && heads.get(S.head), r = S.tab === 'fault' && impact(), a = S.tab !== 'fault' && areaById.get(S.area), code = h ? h.code : a?.feeds[0]?.head;
  const l = a ? [a] : h ? h.valves.get(S.valve)?.areas || h.areas : r?.lost?.length ? r.lost : S.tab === 'areas' && searching() ? found() : core();
  fit(l, h || a ? spotsFor(l, code) : []);
}
// pts: נקודות שחייבות להיכנס לתמונה יחד עם השטחים, למשל ראש המערכת
const corners = (l) => l.flatMap((a) => (a.geometry.type === 'Polygon' ? a.geometry.coordinates[0] : a.geometry.coordinates.flatMap((p) => p[0])));
function fit(list2, pts = []) {
  if (!map) return;
  if (!list2.length) { if (pts.length) map.easeTo({ center: pts[0], zoom: Math.max(map.getZoom(), 17) }); return; }
  const high = map.getContainer().clientHeight; // מפה נמוכה בטלפון: שוליים קטנים יותר
  const b = new maplibregl.LngLatBounds(); [...corners(list2), ...pts].forEach((p) => b.extend(p));
  map.fitBounds(b, { padding: S.view === 'chart' ? { top: Math.min(innerWidth <= 760 ? 60 : 40, high * 0.34), bottom: Math.min(40, high * 0.15), left: 36, right: 36 } : 50, maxZoom: 19, duration: 700 });
}
// המיקום של הראש, לכל שטח הנקודה הקרובה אליו (לכמה ראשים יש יותר מנקודה אחת)
function spotsFor(l, code) {
  const s = heads.get(code)?.spots.map((x) => x.at) || []; if (s.length < 2 || !l.length) return s.slice(0, 1);
  return [...new Set(l.map((a) => [...s].sort((p, q) => meters(p, a.at) - meters(q, a.at))[0]))];
}
const fitFound = () => { const l = found(); if (l.length && searching()) fit(l); };
// השטח שמתחת לרגליים: מי שמכיל את המיקום, ואם אין כזה, הקרוב ביותר עד 30 מטר
function here() {
  const say = (s) => { const e = body.querySelector('[data-here-note]'); if (e) { e.textContent = s; e.hidden = false; } };
  if (!navigator.geolocation) { say(t('המיקום לא זמין בדפדפן הזה.')); return; }
  say(t('מאתר את המיקום…'));
  navigator.geolocation.getCurrentPosition(({ coords }) => {
    const p = [coords.longitude, coords.latitude], inside = (r) => r.reduce((ok, a, i) => { const b = r[(i || r.length) - 1]; return (a[1] > p[1]) !== (b[1] > p[1]) && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0] ? !ok : ok; }, false);
    const l = areas.filter((a) => a.feeds.length).map((a) => [a, inside(ringOf(a)) ? 0 : Math.min(...ringOf(a).map((q) => meters(p, q)))]).sort((a, b) => a[1] - b[1])[0];
    if (!l || l[1] > 30) { say(t('אין שטח מושקה במרחק של עד 30 מטר מכאן.')); return; }
    S.area = l[0].id; draw(); body.scrollTop = 0; fit([l[0]]);
  }, () => say(t('לא ניתן לקבל את המיקום. בודקים שיש הרשאת מיקום לדפדפן.')), { enableHighAccuracy: true, timeout: 15000 });
}
// רוב השטחים קרובים זה לזה, ויש כמה רחוקים (כרם, משתלה). המבט הראשון הוא על הגנים עצמם
const core = () => { const s = (k) => garden.map((a) => a.at[k]).sort((x, y) => x - y), q = (l, f) => l[Math.floor(l.length * f)], x = s(0), y = s(1); return garden.filter((a) => a.at[0] >= q(x, 0.02) && a.at[0] <= q(x, 0.98) && a.at[1] >= q(y, 0.02) && a.at[1] <= q(y, 0.98)); };
function setFault(f) { S.tab = 'fault'; S.fault = f; S.area = 0; draw(); const r = impact(); if (r?.lost.length) fit([...r.lost, ...r.saved]); panel.querySelector('.ir-result')?.scrollIntoView({ block: 'start' }); }
function pickHead(code, valve = null) { S.tab = 'heads'; S.kind = null; S.head = code; S.valve = valve; draw(); body.scrollTop = 0; const h = heads.get(code), l = (valve !== null && h.valves.get(valve)?.areas) || h.areas; fit(l, spotsFor(l, code)); }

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
    map.on('styleimagemissing', (e) => { if (e.id.startsWith('st:') && !map.hasImage(e.id)) map.addImage(e.id, drawStripe(e.id), { pixelRatio: 2 }); });
    map.addLayer({ id: 'areas-twin', type: 'fill', source: 'areas', filter: ['!=', ['get', 's'], ''], paint: { 'fill-pattern': ['get', 's'], 'fill-opacity': ['get', 'o'] } });
    map.addSource('hot', { type: 'geojson', data: fc([]) });
    map.addLayer({ id: 'hot', type: 'fill', source: 'hot', filter: ['==', ['geometry-type'], 'Polygon'], paint: { 'fill-color': ['case', ['==', ['get', 'g'], 1], '#ff7a00', '#fff'], 'fill-opacity': ['case', ['==', ['get', 'g'], 1], 0.85, 0.28] } });
    map.addLayer({ id: 'hot-dot', type: 'circle', source: 'hot', filter: ['==', ['geometry-type'], 'Point'], paint: { 'circle-radius': 15, 'circle-color': 'rgba(255,122,0,.18)', 'circle-stroke-color': '#ff7a00', 'circle-stroke-width': 3 } });
    map.addLayer({ id: 'hot-line', type: 'line', source: 'hot', filter: ['==', ['geometry-type'], 'Polygon'], paint: { 'line-color': '#12323c', 'line-width': ['case', ['==', ['get', 'me'], 1], 3.5, 1.6] } });
    map.addSource('drink', { type: 'geojson', data: drinkPaint() });
    map.addLayer({ id: 'drink', type: 'line', source: 'drink', paint: { 'line-color': '#0a9396', 'line-width': 1.6, 'line-dasharray': [3, 2] } });
    map.addSource('pipes', { type: 'geojson', data: linePaint() });
    map.addLayer({ id: 'pipes-case', type: 'line', source: 'pipes', layout: { 'line-cap': 'round' }, paint: { 'line-color': '#fff', 'line-width': ['+', ['get', 'w'], 2.5] } });
    map.addLayer({ id: 'pipes', type: 'line', source: 'pipes', layout: { 'line-cap': 'round' }, paint: { 'line-color': ['get', 'c'], 'line-width': ['get', 'w'] } });
    map.addSource('taps', { type: 'geojson', data: tapPaint() });
    map.addLayer({ id: 'taps', type: 'circle', source: 'taps', minzoom: 15.5, paint: { 'circle-radius': 4.5, 'circle-color': '#fff', 'circle-stroke-color': ['get', 'c'], 'circle-stroke-width': 2.5 } });
    map.addLayer({ id: 'hot-ray', type: 'line', source: 'hot', filter: ['==', ['geometry-type'], 'LineString'], paint: { 'line-color': '#12323c', 'line-width': 2, 'line-dasharray': [1.5, 1.5] } });
    map.addSource('heads', { type: 'geojson', data: marks() });
    map.addLayer({ id: 'heads', type: 'circle', source: 'heads', paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 14, 5, 17, ['case', ['==', ['get', 'big'], 1], 17, 13]], 'circle-color': ['get', 'c'], 'circle-stroke-color': '#fff', 'circle-stroke-width': 2.5, 'circle-opacity': ['get', 'o'], 'circle-stroke-opacity': ['get', 'o'] } });
    map.addLayer({ id: 'heads-t', type: 'symbol', source: 'heads', minzoom: 15.6, layout: { 'text-field': ['get', 'label'], 'text-font': ['Noto Sans Bold'], 'text-size': 10, 'text-allow-overlap': true }, paint: { 'text-color': '#fff', 'text-halo-color': 'rgba(0,0,0,.45)', 'text-halo-width': 1, 'text-opacity': ['get', 'o'] } });
    ready = true; paint();
    refit();
  });
  const at = (e, layers, pad = 0) => map.queryRenderedFeatures(pad ? [[e.point.x - pad, e.point.y - pad], [e.point.x + pad, e.point.y + pad]] : e.point, { layers })[0];
  // ריחוף: כרטיסון קצר, וכל השטחים של אותו מגוף מודגשים עם קו אל הראש
  const tip = document.createElement('div'); tip.className = 'ir-tip'; tip.hidden = true; root.querySelector('.gd-map').append(tip);
  let last = 0;
  const echo = (id) => pane.querySelectorAll('.ic-area').forEach((g) => g.classList.toggle('is-echo', Number(g.dataset.area) === id)); // אותו שטח בתרשים
  const leave = () => { tip.hidden = true; echo(0); if (last) { last = 0; rest(); } };
  map.on('mouseout', leave); map.on('movestart', leave);
  if (matchMedia('(hover: hover)').matches) map.on('mousemove', (e) => {
    if (!ready || S.tab === 'fault' || map.isMoving() || editor.drawing()) return;
    const head = at(e, ['heads'], 3), f = !head && at(e, ['areas']), a = f && areaById.get(Number(f.id));
    if (!head && !(a && (a.feeds.length || PLANTED.includes(a.type)))) { leave(); return; }
    if (head) { const h = heads.get(head.properties.code); tip.innerHTML = `<b>${t('ראש מערכת')} <bdi>${esc(h.code)}</bdi></b><span>${size(h.m2)} · ${nAreas(h.areas.length)} · ${nValves(h.valves.size)}</span>`; if (last) { last = 0; hot(null); } }
    else if (last !== a.id) { last = a.id; hot(a); echo(a.id); tip.innerHTML = `<b>${esc(t(a.type || 'לא צוין'))} · ${size(a.m2)}</b>${a.feeds.map((x) => `<span><i style="background:${heads.get(x.head).color}"></i><bdi>${esc(x.head)}</bdi> · <span data-i18n-skip>${esc(x.valve || t('מגוף לא רשום'))}</span></span>`).join('') || `<span>${t('לא רשום ראש מערכת')}</span>`}`; }
    tip.hidden = false; const w = map.getContainer().clientWidth; tip.style.transform = `translate(${Math.min(Math.max(8, e.point.x + 14), w - tip.offsetWidth - 8)}px, ${Math.max(8, e.point.y - tip.offsetHeight - 12)}px)`;
  });
  map.on('mousemove', (e) => { if (ready) map.getCanvas().style.cursor = editor.drawing() ? 'crosshair' : at(e, S.tab === 'fault' ? ['heads', 'pipes'] : ['heads', 'areas'], 3) ? 'pointer' : ''; });
  map.on('click', (e) => {
    if (!ready || editor.drawing()) return;
    const head = at(e, ['heads'], 4);
    if (S.tab === 'fault') {
      if (head) { setFault({ head: head.properties.code }); return; }
      const hit = at(e, ['pipes'], 9); if (hit) setFault(net.edgeAt([e.lngLat.lng, e.lngLat.lat], 60));
      return;
    }
    if (S.tab === 'edit') { const f = editor.can() && at(e, ['areas']); if (f) { editor.toggle(Number(f.id)); panel.classList.remove('is-low'); draw(); } return; }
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
function printSheet(html, name) {
  document.querySelector('.ir-print')?.remove();
  const e = document.createElement('div'), old = document.title; e.className = 'ir-print'; e.innerHTML = html; document.body.append(e); document.body.classList.add('is-printing');
  if (name) document.title = name; // שם הקובץ כששומרים כ-PDF
  const done = () => { document.body.classList.remove('is-printing'); document.title = old; e.remove(); removeEventListener('afterprint', done); };
  addEventListener('afterprint', done);
  Promise.all([...e.querySelectorAll('img')].map((i) => i.decode().catch(() => {}))).then(() => print());
}
const today = () => new Date().toLocaleDateString({ he: 'he-IL', en: 'en-GB', ar: 'ar-u-nu-latn' }[lang]);
// מה שצריך לדעת על ראש אחד כשסוגרים אותו או כשהוא מושבת
function safety(h) {
  const w = WAY.get(h.code), last = w?.valves.at(-1), spot = h.spots[0]?.at, near = (rows) => spot && rows.map((x) => [x, Math.min(...(x.spots || [x]).map((p) => meters(p.at, spot)))]).sort((a, b) => a[1] - b[1])[0];
  const dryBy = (v) => list.filter((x) => WAY.get(x.code)?.valves.includes(v)).map((x) => x.code), n = near(list.filter((x) => x !== h && x.spots.length && x.areas.length)), p = near(taps);
  return {
    line: t(LINE_NAME[branchOf(h)]), close: last ? `${mainName(last)}.` : w ? `${t('בתחנת המים')}: ${t(BRANCH_NAME[w.branch])}.` : t('ברז הכניסה של הראש. אין מגוף ראשי ממופה בדרך אליו.'),
    also: last ? dryBy(last).filter((x) => x !== h.code) : w ? list.filter((x) => WAY.get(x.code)?.branch === w.branch && x !== h).map((x) => x.code) : [],
    second: [...new Set(h.areas.flatMap((a) => a.feeds.map((f) => f.head)))].filter((x) => x !== h.code), near: n && [n[0].code, n[1]], tap: p && [p[0].type === 'Garden tap' ? 'ברז גינה' : 'ארון מי שתייה', p[1], p[0].name],
  };
}
const bookData = (only) => ({
  t, num, size, meters, source, valvesOf, valveColor, safety, areas, core: core(), planted: PLANTED, typeColor: colorOf, today: today(), heads: only || list.filter((h) => h.areas.length), head: (code) => heads.get(code),
  pipes: pipes.filter((p) => p.branch).map((p) => p.path), network: networkSvg(760, 900, null),
  mains: mains.map((m) => { const dry = list.filter((h) => WAY.get(h.code)?.valves.includes(m.id)); return { at: m.at, name: mainName(m.id), dry: dry.map((h) => h.code), m2: sum([...new Set(dry.flatMap((h) => h.areas))]) }; }),
});
const book = () => printSheet(bookHtml(bookData()), t('חוברת השקיה: גני הזיכרון, רמת הנדיב'));
function printNow() {
  if (S.tab === 'heads' && S.head) { printSheet(bookHtml(bookData([heads.get(S.head)])).match(/<section class="bk "><header[\s\S]*?<\/footer><\/section>/g).join(''), `${t('ראש מערכת')} ${S.head}`); return; }
  if (S.tab === 'areas') { const l = found(); printSheet(`<section class="ip-page"><h1>${t('שטחים ומי משקה אותם')}</h1><p>${[...[...S.types].map((k) => t(k)), S.find].filter(Boolean).map(esc).join(' · ')}</p>${svgMap(l.filter((a) => core().includes(a)).length ? l.filter((a) => core().includes(a)) : l, (a) => tone(a)[0])}<table><thead><tr><th>${t('ראש מערכת')}</th><th>${t('מגוף')}</th><th>${t('סוג שטח')}</th><th>${t('שטחים')}</th><th>${t('שטח')}</th></tr></thead><tbody>${list.flatMap((h) => valvesOf(h).map((v) => [h, v, v.areas.filter((a) => l.includes(a))])).filter((x) => x[2].length).map(([h, v, x]) => `<tr><td>${esc(h.code)}</td><td>${esc(v.name || t('מגוף לא רשום'))}</td><td>${byType(x).map(([k]) => esc(t(k))).join(', ')}</td><td>${num(x.length)}</td><td>${size(sum(x))}</td></tr>`).join('')}</tbody></table></section>`); return; }
  const r = impact(); if (!r) return;
  const at = S.fault?.head ? heads.get(S.fault.head).spots[0]?.at : S.fault?.at, lost = new Set(r.lost);
  const copy = body.querySelector('.ir-result').cloneNode(true); copy.querySelectorAll('.gd-actions, .ir-export').forEach((x) => x.remove()); copy.querySelectorAll('details').forEach((x) => { x.open = true; });
  printSheet(`<section class="ip-page">${svgMap([...r.lost, ...r.saved], (a) => (lost.has(a) ? '#e57373' : '#f0a020'), at ? [{ at, label: t('תקלה') }] : [])}${copy.outerHTML}<p>${t('הופק בתאריך')} ${today()}</p></section>`);
}

// --- אירועים ---
tabs.addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (!b) return; editor.leave(); S.tab = b.dataset.tab; S.area = 0; draw(); body.scrollTop = 0; });
body.addEventListener('click', (e) => {
  const hit = (k) => e.target.closest(`[data-${k}]`);
  let b;
  if (hit('info')) return;
  if (hit('tab-edit')) { S.tab = 'edit'; S.area = 0; draw(); body.scrollTop = 0; return; }
  if ((b = hit('edit-area'))) { editor.pick([Number(b.dataset.editArea)]); S.tab = 'edit'; S.area = 0; draw(); body.scrollTop = 0; return; }
  if (hit('edit-name') || hit('edit-valve')) { if (hit('edit-name')) editor.renameValve(S.head, S.valve); else editor.pick(heads.get(S.head).valves.get(S.valve).areas.map((a) => a.id)); S.tab = 'edit'; draw(); body.scrollTop = 0; return; }
  if ((b = hit('type'))) { S.types[S.types.has(b.dataset.type) ? 'delete' : 'add'](b.dataset.type); S.area = 0; draw(); fitFound(); return; }
  if ((b = hit('word'))) { const w = b.dataset.word, l = S.find.trim().split(/\s+/).filter(Boolean); S.find = (l.includes(w) ? l.filter((x) => x !== w) : [w]).join(' '); S.area = 0; draw(); fitFound(); return; }
  if ((b = hit('same'))) { S.tab = 'areas'; S.types = new Set([b.dataset.same]); S.find = ''; S.min = 0; S.twin = false; draw(); body.scrollTop = 0; fitFound(); return; }
  if (hit('clear-find')) { S.types.clear(); S.find = ''; S.min = 0; S.twin = false; draw(); fit(core()); return; }
  if (hit('twin')) { S.twin = !S.twin; S.area = 0; if (S.twin) S.paint = 'feeds'; draw(); fitFound(); return; }
  if ((b = hit('pair'))) { const l = areas.filter((a) => pairKey(a) === b.dataset.pair); S.area = 0; draw(); fit(l); glow(l); return; }
  if ((b = hit('kind'))) { S.kind = S.kind === b.dataset.kind ? null : b.dataset.kind; draw(); return; }
  if (hit('here')) { here(); return; }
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
body.addEventListener('input', (e) => { if (e.target.matches('[data-find]')) { S.find = e.target.value; const at = e.target.selectionStart; draw(); const i = body.querySelector('[data-find]'); i.focus(); i.setSelectionRange(at, at); return; } if (!e.target.matches('[data-q]')) return; S.q = e.target.value; const at = e.target.selectionStart; draw(); const i = body.querySelector('[data-q]'); i.focus(); i.setSelectionRange(at, at); });
body.addEventListener('change', (e) => {
  if (e.target.matches('[data-min]')) { S.min = Number(e.target.value); draw(); fitFound(); }
  else if (e.target.matches('[data-sort]')) { S.sort = e.target.value; draw(); }
  else if (e.target.matches('[data-fault-head]')) { if (e.target.value) setFault({ head: e.target.value }); else { S.fault = null; draw(); } }
  else if (e.target.matches('[data-main]')) { S.closed[e.target.checked ? 'add' : 'delete'](Number(e.target.dataset.main)); draw(); }
});
// בטלפון: הלוח הוא גיליון תחתון, ולחיצה על הידית מגדילה או מקטינה אותו
root.querySelector('.gd-grip').addEventListener('click', () => { const c = panel.classList; if (c.contains('is-high')) c.replace('is-high', 'is-low'); else if (c.contains('is-low')) c.remove('is-low'); else c.add('is-high'); });
addEventListener('hashchange', () => { readHash(); draw(); });

readHash();
if (canDraw()) makeMap(); else root.querySelector('.gd-map').innerHTML = `<p class="gd-empty">${t('המפה לא זמינה בדפדפן הזה. הרשימות והחישובים עובדים גם בלעדיה.')}</p>`;
draw(); editor.check();
window.__ir = { S, get net() { return net; }, get water() { return water; }, get pipes() { return pipes; }, heads, areas, setFault, get map() { return map; } };
