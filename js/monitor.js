// דשבורד ניטור כללי (monitor.html?m=...): מסננים משותפים לכל העמודים, לחיצה על עמודה מסננת, מפה וטבלת נתונים.
import { beeLinks } from './bee-links.js';
import { surveyWeather } from './survey-weather.js';
import { rainEffect } from './rain-effect.js';
import { sunEffect } from './sun-effect.js';
import { placeMap, stationMarkers } from './place-map.js';
import { butterflyCredit } from './partner-credit.js';
import { loadConfig } from './config.js';
import { renderLayout } from './layout.js';
import { lang, t } from './i18n.js';
import { esc, getJSON, miniMap, backLink } from './own-common.js';
import { lines, bars, heat, legend, PALETTE, OTHER } from './charts.js';
import { shell, kpiCard, checks } from './dash-shell.js';
import { appMenu } from './app-pages.js';
import { info, kpiHelp } from './explain.js';
import { dataPanel } from './data-panel.js';
import { MONITORS } from './monitor-config.js';
import { infographics } from './infographics.js';
import { placeCard } from './place-card.js';

const { site } = await loadConfig();
renderLayout('apps', site);
const root = document.getElementById('monitor');
const id = new URLSearchParams(location.search).get('m');
const cfg = MONITORS[id] || MONITORS.roadkill;
const LOCALE = { he: 'he-IL', en: 'en-GB', ar: 'ar-u-nu-latn' }[lang];
const num = (v, d = 0) => Number(v || 0).toLocaleString(LOCALE, { maximumFractionDigits: d });
const MONTHS = Array.from({ length: 12 }, (_, m) => new Date(2001, m, 1).toLocaleDateString(LOCALE, { month: 'short' }));
document.title = `${t(cfg.title)} – ${t('רמת הנדיב')}`;

try {
  const D = cfg.load ? await cfg.load(getJSON, lang) : await getJSON(`data/${MONITORS[id] ? id : 'roadkill'}.json`);
  const F = D.fields, mainAt = F.indexOf(cfg.main), spAt = F.indexOf(cfg.species || cfg.main);
  // שנה או עונה (למשל ספטמבר עד אוגוסט), וסדר החודשים בהתאם
  const start = cfg.yearStart || 1;
  const yearOf = (d) => { const y = Number(d.slice(0, 4)); return cfg.yearStart && Number(d.slice(5, 7)) < start ? y - 1 : y; };
  const yearName = (y) => (cfg.season ? `${y}-${String(y + 1).slice(2)}` : String(y));
  const months = Array.from({ length: 12 }, (_, i) => ((start - 1 + i) % 12) + 1);
  const binOf = (d) => `${d.slice(5, 7)}${cfg.halfMonths ? (Number(d.slice(8)) < 16 ? 'a' : 'b') : ''}`;
  const dayName = (d) => (cfg.yearOnly ? d.slice(0, 4) : d);
  const binName = (k) => (cfg.halfMonths ? `${k.endsWith('a') ? 1 : 15}.${Number(k.slice(0, 2))}` : MONTHS[Number(k) - 1]);
  const bins = months.flatMap((m) => (cfg.halfMonths ? [`${String(m).padStart(2, '0')}a`, `${String(m).padStart(2, '0')}b`] : [String(m).padStart(2, '0')]));
  // שם להצגה: מתורגם אם זו קטגוריה, ושם מדעי או השם המקורי אם זה מין
  const label = (i, k) => { const v = D.dicts[i][k]; return !v ? t('לא צוין') : lang !== 'he' && D.latin?.[v] ? D.latin[v] : t(v); };
  const weightAt = cfg.weights ? F.indexOf(cfg.weights.field) : -1;
  const rows = D.rows.map((r) => {
    const d = r[0], v = r.slice(1, 1 + F.length);
    return { d, y: yearOf(d), m: Number(d.slice(5, 7)), bin: binOf(d), v, n: r[1 + F.length], at: r[2 + F.length], w: weightAt < 0 ? 0 : cfg.weights.map[D.dicts[weightAt][v[weightAt]]] || 0 };
  });
  const years = [...new Set([...rows.map((r) => r.y), ...D.surveys.map(yearOf)])].sort();
  const totals = (i) => { const c = new Array(D.dicts[i].length).fill(0); rows.forEach((r) => { c[r.v[i]] += r.n; }); return c; };
  // צבע קבוע לכל ערך של העמודה הראשית, לפי הכמות בכל הנתונים (לא משתנה כשמסננים)
  const leaders = totals(mainAt).map((n, k) => [k, n]).sort((a, b) => b[1] - a[1]).slice(0, 7).map(([k]) => k);
  const colorOf = (k) => (leaders.includes(k) ? PALETTE[leaders.indexOf(k)] : OTHER);

  const state = { level: 2, view: 'overview', measure: cfg.measures[0], per: false, from: years[0], to: years.at(-1), month: null, pick: {}, dim: spAt, split: 'year' };
  const readHash = () => {
    new URLSearchParams(location.hash.slice(1)).forEach((v, k) => {
      if (k === 'view') state.view = v;
      else if (k === 'measure' && cfg.measures.includes(v)) state.measure = v;
      else if (k === 'per') state.per = v === '1';
      else if (k === 'from' || k === 'to' || k === 'month') state[k] = Number(v);
      else if (/^f\d+$/.test(k) && D.dicts[k.slice(1)]?.[v]) state.pick[k.slice(1)] = Number(v);
    });
  };
  readHash();

  // --- סינון וחישוב ---
  const match = (r, skip) => r.y >= state.from && r.y <= state.to && (skip === 'month' || state.month === null || r.m === state.month) && Object.entries(state.pick).every(([i, k]) => Number(i) === skip || r.v[i] === k);
  const filtered = (skip) => rows.filter((r) => match(r, skip));
  const surveysIn = (ok) => D.surveys.filter((d) => { const y = yearOf(d); return y >= state.from && y <= state.to && (state.month === null || Number(d.slice(5, 7)) === state.month) && (!ok || ok(d, y)); }).length;
  const value = (list) => (state.measure === 'kinds' ? new Set(list.map((r) => r.v[spAt])).size : state.measure === 'rows' ? list.length : state.measure === 'weight' ? list.reduce((s, r) => s + r.w, 0) : list.reduce((s, r) => s + r.n, 0));
  const perDay = () => state.per && state.measure !== 'kinds';
  const scale = (v, days) => (perDay() ? (days ? v / days : null) : v);
  const digits = () => (perDay() ? 2 : 0);
  const measureName = () => `${t(cfg[state.measure])}${perDay() ? ` ${t('ליום סקר')}` : ''}`;
  const groupBy = (list, key) => list.reduce((m, r) => { const k = key(r); (m.get(k) || m.set(k, []).get(k)).push(r); return m; }, new Map());
  const shownYears = () => years.filter((y) => y >= state.from && y <= state.to);

  // --- תרשימים ---
  // עמודות אופקיות. לחיצה על שורה מסננת את כל העמוד לפיה
  function ranked(i, limit = 12) {
    const list = [...groupBy(filtered(i), (r) => r.v[i])].map(([k, l]) => [k, value(l)]).sort((a, b) => b[1] - a[1]);
    const max = Math.max(1, ...list.map((x) => x[1]));
    const on = state.pick[i];
    return `<ul class="mn-rank">${list.slice(0, limit).map(([k, v]) => `<li><button type="button" data-pick="${i}:${k}" aria-pressed="${on === k}"><span data-i18n-skip>${esc(label(i, k))}</span><i><em style="width:${(100 * v) / max}%;background:${i === mainAt ? colorOf(k) : '#0e6b87'}"></em></i><b>${num(v)}</b></button></li>`).join('')}</ul>
      ${list.length > limit ? `<p class="db-note">${t('מוצגים הגדולים ביותר.')} ${num(limit)} / ${num(list.length)}</p>` : ''}`;
  }
  const card = (title, body, { note = '', help = '', cls = '', tools = '' } = {}) => `<section class="db-card ${cls}"><header><h2>${title}${help ? info(help) : ''}</h2>${tools}</header>${note ? `<p class="db-note">${note}</p>` : ''}${body}</section>`;
  const empty = `<p class="db-empty">${t('אין נתונים בסינון הזה')}</p>`;

  function overview() {
    const now = filtered(), ys = shownYears();
    const byYear = groupBy(now, (r) => r.y);
    const days = surveysIn();
    const perYear = ys.map((y) => scale(value(byYear.get(y) || []), surveysIn((d, yy) => yy === y)));
    // העונה או השנה האחרונה עוד נמשכת? נשארו לה יותר מחודש וחצי ביום שבו נאספו הנתונים
    const partial = ys.at(-1) === years.at(-1) && new Date(years.at(-1) + 1, start - 1, 1) - new Date(D.updated) > 45 * 864e5;
    const period = ys.length > 1 ? t('בכל התקופה שנבחרה') : '';
    const kpi = (l, v, series) => kpiCard(l, v, { series: series || [], years: ys.map(yearName), partial, sub: series ? period : `<bdi dir="ltr">${yearName(ys[0])} – ${yearName(ys.at(-1))}</bdi>` });
    const series = [{ name: measureName(), color: '#0e6b87', values: perYear }];
    const parts = leaders.filter((k) => now.some((r) => r.v[mainAt] === k)).slice(0, 6).map((k) => ({
      name: label(mainAt, k), color: colorOf(k),
      values: ys.map((y) => scale(value((byYear.get(y) || []).filter((r) => r.v[mainAt] === k)), surveysIn((d, yy) => yy === y))),
    }));
    return `${kpiHelp()}<div class="db-kpis">
        ${kpi(measureName(), num(scale(value(now), days), digits()), perYear.map((v) => (v === null ? null : Number(v.toFixed(2)))))}
        ${cfg.yearOnly ? '' : kpi(t('ימי סקר'), num(days), ys.map((y) => surveysIn((d, yy) => yy === y)))}
        ${state.measure === 'kinds' ? '' : kpi(t(F[spAt] === 'קבוצה' ? 'קבוצות' : cfg.species ? 'מיני צמחים' : 'מינים'), num(new Set(now.map((r) => r.v[spAt])).size), ys.map((y) => new Set((byYear.get(y) || []).map((r) => r.v[spAt])).size))}
        ${kpi(cfg.season ? t('עונות') : t('שנים'), num(ys.filter((y) => byYear.has(y)).length))}
      </div>
      ${card(cfg.season ? t('לפי עונה') : t('לפי שנה'), now.length ? bars(ys.map(yearName), series, { digits: digits(), wide: true }) : empty, { note: esc(measureName()), help: 'mnPer' })}
      ${parts.length > 1 ? card(`${t('מגמה לפי')} ${t(cfg.main)}`, lines(ys.map(yearName), parts.map((p) => ({ ...p, values: p.values.map((v) => (v === null ? null : Number(v.toFixed(2)))) }))), { help: 'mnLines' }) : ''}
      ${card(`${t('לפי')} ${t(cfg.main)}`, now.length ? ranked(mainAt) : empty, { note: t('לחיצה על שורה מסננת את כל העמוד.') })}`;
  }

  // --- השוואת קווים לאורך השנה: שנים, מינים, תחנות או כל עמודה אחרת, ובוחרים אילו קווים להציג ---
  const lineColor = (k) => PALETTE[k] || `hsl(${(k * 47) % 360} 55% 42%)`;
  const cmp = { by: 'year', on: null };
  function compareCard(now, xs) {
    const options = [['year', t(cfg.season ? 'עונות' : 'שנים')], ...F.map((f, i) => [String(i), t(f)]).filter(([i]) => D.dicts[i].length > 1)];
    const i = cmp.by === 'year' ? null : Number(cmp.by);
    const keys = i === null ? shownYears().filter((y) => now.some((r) => r.y === y)) : [...groupBy(now, (r) => r.v[i])].sort((a, b) => value(b[1]) - value(a[1])).slice(0, 15).map(([k]) => k);
    if (!keys.length) return '';
    cmp.on ||= new Set(i === null ? keys.slice(-3) : keys.slice(0, 3));
    const name = (k) => (i === null ? yearName(k) : label(i, k));
    const series = keys.map((k, n) => ({ k, name: name(k), color: lineColor(n) })).filter((x) => cmp.on.has(x.k)).map((x) => {
      const list = now.filter((r) => (i === null ? r.y === x.k : r.v[i] === x.k)), byBin = groupBy(list, (r) => r.bin);
      return { ...x, values: xs.map((b) => { const days = D.surveys.filter((d) => binOf(d) === b && (i === null ? yearOf(d) === x.k : yearOf(d) >= state.from && yearOf(d) <= state.to)).length; return days ? Number(scale(value(byBin.get(b) || []), days).toFixed(2)) : null; }) };
    });
    const tools = `<label class="mn-cmp">${t('קו לכל')}<select data-cmp>${options.map(([v, l]) => `<option value="${v}"${v === cmp.by ? ' selected' : ''}>${l}</option>`).join('')}</select></label>`;
    const picks = `<div class="mn-lines">${keys.map((k, n) => `<label><input type="checkbox" data-line="${k}"${cmp.on.has(k) ? ' checked' : ''}><i style="background:${lineColor(n)}"></i><span data-i18n-skip>${esc(name(k))}</span></label>`).join('')}</div>`;
    return card(t('השוואה לאורך השנה'), picks + (series.length ? lines(xs.map(binName), series) : `<p class="db-empty">${t('בחרו לפחות קו אחד')}</p>`), { help: 'mnCompare', note: t('מסמנים אילו קווים להציג.'), tools });
  }
  // כל יום סקר בנפרד, בעמודה מחולקת לפי הקטגוריה הראשית
  function perDayCard() {
    const now = filtered(), byDay = groupBy(now, (r) => r.d);
    const days = D.surveys.filter((d) => { const y = yearOf(d); return y >= state.from && y <= state.to && (state.month === null || Number(d.slice(5, 7)) === state.month); });
    if (!days.length || !now.length) return '';
    const additive = state.measure !== 'kinds';
    const parts = (d) => { const l = byDay.get(d) || []; return additive ? [...groupBy(l, (r) => r.v[mainAt])].map(([k, x]) => ({ k, v: value(x) })) : [{ k: null, v: value(l) }]; };
    const cols = days.map((d) => ({ d, parts: parts(d) })), max = Math.max(1, ...cols.map((c) => c.parts.reduce((s, p) => s + p.v, 0)));
    const html = cols.map((c) => `<div><span>${c.parts.sort((a, b) => b.v - a.v).map((p) => `<b style="height:${(100 * p.v) / max}%;background:${p.k === null ? '#0e6b87' : colorOf(p.k)}" title="${esc(`${dayName(c.d)}${p.k === null ? '' : ` · ${label(mainAt, p.k)}`}: ${num(p.v)}`)}"></b>`).join('')}</span><small>${esc(dayName(c.d))}</small></div>`).join('');
    const keys = additive ? leaders.filter((k) => now.some((r) => r.v[mainAt] === k)).map((k) => ({ label: label(mainAt, k), color: colorOf(k), data: true })) : [];
    return card(t('לפי יום סקר'), `<div class="mn-days" dir="ltr">${html}</div>${keys.length ? legend(keys) : ''}`, { note: `${esc(t(cfg[state.measure]))}. ${t('גוללים לצדדים לראות את כל הימים.')}` });
  }
  // כל הערכים (לא רק 30 הגדולים), עם מספרים וסיכום. נפתחת בלחיצה
  let tableOpen = false;
  function fullTable(now, xs) {
    const i = spAt, list = [...groupBy(now, (r) => r.v[i])].sort((a, b) => value(b[1]) - value(a[1]));
    if (!list.length) return '';
    // כשסופרים מינים, בטבלה של מין אחר מין סופרים תצפיות
    const kinds = state.measure === 'kinds', val = (l) => (kinds ? l.length : value(l));
    const rows = list.map(([k, l]) => { const c = groupBy(l, (r) => r.bin); return `<tr><th data-i18n-skip>${esc(label(i, k))}</th>${xs.map((b) => `<td>${c.has(b) ? num(val(c.get(b))) : ''}</td>`).join('')}<td><b>${num(val(l))}</b></td></tr>`; }).join('');
    return `<details class="db-card mn-full"${tableOpen ? ' open' : ''}><summary>${t('טבלה מלאה עם מספרים')} (${num(list.length)})</summary><p class="db-note">${esc(t(cfg[kinds ? 'rows' : state.measure]))}</p><div class="ch-scroll"><table class="ov-table"><thead><tr><th>${t(F[i])}</th>${xs.map((b) => `<th>${esc(binName(b))}</th>`).join('')}<th>${t('סה"כ')}</th></tr></thead><tbody>${rows}</tbody></table></div></details>`;
  }

  // --- מתי ---
  function season() {
    const now = filtered('month');
    const byBin = groupBy(now, (r) => r.bin);
    const xs = bins.filter((b) => D.surveys.some((d) => binOf(d) === b));
    const total = xs.map((b) => scale(value(byBin.get(b) || []), surveysIn((d) => binOf(d) === b)));
    // טבלת חום: הערכים השכיחים × העונה. כאן זה "לוח הפריחה" בניטור הפנולוגי
    const i = spAt;
    const top = [...groupBy(now, (r) => r.v[i])].sort((a, b) => value(b[1]) - value(a[1])).slice(0, 30);
    const table = top.map(([k, l]) => { const c = groupBy(l, (r) => r.bin); return { label: label(i, k), data: true, attrs: `data-pick="${i}:${k}"`, cells: xs.map((b) => { const v = c.has(b) ? value(c.get(b)) : 0; return v ? { v, text: '', tip: `${label(i, k)} · ${binName(b)}: ${num(v)}` } : null; }) }; });
    return `${card(cfg.halfMonths ? t('לאורך העונה') : t('לפי חודש'), now.length ? bars(xs.map(binName), [{ name: measureName(), color: '#0e6b87', values: total }], { digits: digits(), wide: true }) : empty, { note: esc(measureName()) })}
      ${compareCard(now, xs)}
      ${perDayCard()}
      ${card(cfg.season ? t('לוח הפריחה') : `${t(F[i])}: ${t('מתי')}`, table.length ? heat(table, xs.map(binName), { cls: 'is-strip mn-cal' }) : empty, { help: 'mnCal', note: t('משבצת כהה יותר: יותר. לחיצה על שם מסננת.') })}
      ${fullTable(now, xs)}`;
  }

  // --- חיתוכים ---
  function breakdown() {
    const now = filtered(), i = state.dim;
    const top = [...groupBy(now, (r) => r.v[i])].sort((a, b) => value(b[1]) - value(a[1])).slice(0, 25);
    const by = state.split === 'year' ? { keys: shownYears(), of: (r) => r.y, name: yearName } : { keys: D.dicts[Number(state.split)].map((_, k) => k), of: (r) => r.v[Number(state.split)], name: (k) => label(Number(state.split), k) };
    const table = top.map(([k, l]) => { const c = groupBy(l, by.of); return { label: label(i, k), data: true, attrs: `data-pick="${i}:${k}"`, cells: by.keys.map((c2) => { const v = c.has(c2) ? value(c.get(c2)) : 0; return v ? { v, text: num(v), tip: `${label(i, k)} · ${by.name(c2)}: ${num(v)}` } : null; }) }; });
    const opts = (list, on) => list.map(([v, l]) => `<option value="${v}"${String(v) === String(on) ? ' selected' : ''}>${l}</option>`).join('');
    const cross = `<div class="hb-scope"><label>${t('שורות')}<select data-dim>${opts(F.map((f, k) => [k, t(f)]), i)}</select></label><label>${t('עמודות')}<select data-split>${opts([['year', t(cfg.season ? 'עונה' : 'שנה')], ...F.map((f, k) => [k, t(f)]).filter(([k]) => k !== i && D.dicts[k].length <= 20)], state.split)}</select></label></div>`;
    return `${card(t('טבלה צולבת לפי בחירה'), cross + (table.length ? heat(table, by.keys.map(by.name)) : empty), { help: 'mnCross', note: esc(t(cfg[state.measure])) })}
      <div class="db-grid">${F.map((f, k) => (k === mainAt ? '' : card(`${t('לפי')} ${t(f)}`, now.length ? ranked(k) : empty))).join('')}</div>`;
  }

  function quality() {
    return card(t('איכות הנתונים'), checks([
      [t('שורות בניתוח'), num(rows.length)],
      ...(cfg.yearOnly ? [] : [[t('ימי סקר'), num(D.surveys.length)]]),
      [t('טווח התאריכים'), `<bdi dir="ltr">${dayName(D.surveys[0])} → ${dayName(D.surveys.at(-1))}</bdi>`],
      [t('שורות בלי מיקום תקין'), num(rows.filter((r) => !r.at).length), t('לא מופיעות במפה, ונכללות בתרשימים.')],
      ...(D.dropped ? [[t('רשומות בלי תאריך'), num(D.dropped), t('לא נכללות בניתוח, כי אי אפשר לשייך אותן לשנה.')]] : []),
    ]), { note: t('העמוד מראה עד כמה אפשר לסמוך על המספרים. בנתונים שנאספים בשטח יש תמיד חסרים וטעויות, ולכן מפורט כאן מה חסר או חריג ואיך זה משפיע על התרשימים.') })
      + `<p class="db-note hb-source"><span>${t('הנתונים עודכנו בתאריך')}</span> <b data-i18n-skip>${new Date(D.updated).toLocaleDateString(LOCALE)}</b></p>`;
  }

  // --- מבנה הדף ---
  root.innerHTML = `<section class="page-head">${cfg.back ? `<a class="own-back" href="${cfg.back}">${t('חזרה לניתוח')}</a>` : backLink()}<h1>${esc(t(cfg.title))}</h1><p>${t(cfg.intro)}</p></section>${cfg.partner === 'butterflies' ? butterflyCredit() : ''}<div class="db"></div><div class="db-tip" hidden></div>`;
  const $ = (s) => root.querySelector(s);
  const box = () => { const e = document.createElement('div'); e.className = 'hb-over'; return e; };
  const PAGES = [['overview', 'מה המצב?', 'dashboard'], ...(cfg.links ? [['links', 'דבורים, צמחים ובתי גידול', 'organization']] : []), ['info', 'גלריית תרשימים', 'pie-chart'], ...(cfg.yearOnly || cfg.pesach ? [] : [['season', 'מתי?', 'clock']]), ['breakdown', 'חקר לפי חתכים', 'sliders-horizontal'], ['map', 'איפה?', 'map'], ...(cfg.weather ? [['weather', 'מזג אוויר', 'partly-cloudy']] : []), ['data', 'כל הנתונים', 'table'], ['quality', 'כמה לסמוך?', 'check-shield']];
  const nodes = Object.fromEntries(PAGES.map(([k]) => [k, box()]));
  nodes.map.innerHTML = `<section class="db-card"><header><h2 data-map-title></h2></header><div data-map-legend></div><div class="pc-host"><div class="db-map"></div></div><p class="db-note">${t('כל עיגול הוא מקום. עיגול גדול יותר: יותר. הצבע לפי הקטגוריה הגדולה ביותר באותו מקום. לחיצה על מקום פותחת כרטיס עם כל מה שנרשם בו בכל השנים.')}</p></section>`;

  const bar = document.createElement('div');
  bar.className = 'mn-bar';
  const sel = (k, label2, options) => `<label>${label2}<select data-k="${k}">${options}</select></label>`;
  const opt = (v, l, skip) => `<option value="${v}"${skip ? ' data-i18n-skip' : ''}>${esc(l)}</option>`;
  const order = (i) => { const c = totals(i); return D.dicts[i].map((_, k) => k).sort((a, b) => c[b] - c[a]); };
  bar.innerHTML = `${cfg.measures.length > 1 ? sel('measure', t('מה סופרים'), cfg.measures.map((m) => opt(m, t(cfg[m]))).join('')) : ''}
    ${sel('from', t(cfg.season ? 'מעונה' : 'משנה'), years.map((y) => opt(y, yearName(y))).join(''))}
    ${sel('to', t(cfg.season ? 'עד עונה' : 'עד שנה'), years.map((y) => opt(y, yearName(y))).join(''))}
    ${cfg.yearOnly || cfg.pesach ? '' : sel('month', t('חודש'), opt('', t('כל השנה')) + months.map((m) => opt(m, MONTHS[m - 1])).join(''))}
    ${F.map((f, i) => sel(`f${i}`, t(f), opt('', t('הכול')) + order(i).map((k) => opt(k, label(i, k), true)).join(''))).join('')}
    <label class="db-check" data-per><input type="checkbox" data-k="per"> ${t('ממוצע ליום סקר')}</label>
    <button type="button" class="db-btn" data-reset>${t('ניקוי הסינון')}</button>
    <button type="button" class="db-btn" data-share>${t('העתקת קישור לתצוגה')}</button>`;

  const toggle = document.createElement('button');
  toggle.type = 'button'; toggle.className = 'db-toggle'; toggle.setAttribute('aria-expanded', 'false');
  const wrap = document.createElement('div');
  wrap.append(toggle, bar);
  toggle.addEventListener('click', () => { const open = toggle.getAttribute('aria-expanded') !== 'true'; toggle.setAttribute('aria-expanded', String(open)); bar.classList.toggle('is-open', open); });
  // לאפליקציה שיש לה דף שאלות (birds, herb, butterflies): אותו תפריט צד בשני הדפים
  const menu = cfg.back ? appMenu(id, 'monitor', Object.fromEntries(PAGES.map(([k]) => [k, [nodes[k]]])))
    : PAGES.map(([k, title, icon]) => ({ id: k, title: t(title), icon, nodes: [nodes[k]] }));
  const show = shell($('.db'), menu, { bar: wrap, onNav: (k) => { state.view = k; draw(); scrollTo({ top: 0 }); } });

  const value2 = (r, i) => label(i, r.v[i]);
  const refreshData = dataPanel(nodes.data, {
    columns: [t('תאריך'), ...F.map((f) => t(f)), t(cfg.sum || 'כמות'), t('קו אורך'), t('קו רוחב')],
    rows: () => filtered().map((r) => [dayName(r.d), ...F.map((_, i) => value2(r, i)), r.n, r.at?.[0] ?? '', r.at?.[1] ?? '']).reverse(),
    name: id || 'roadkill', layers: cfg.layers,
  });

  // --- מפה: מקום = נקודה אחת, גודל לפי הכמות ---
  let map = null, popup = null, marks = [];
  // תחנות דיגום (פנולוגיה): מספר התחנה נלקח מהשם "נקודה N"
  const stationAt = cfg.station ? F.indexOf(cfg.station.field) : -1;
  // כרטיס מקום: כל מה שנרשם בתחנה או בנקודה אחת. כרטיס אחד לכל מפה, נבנה בלחיצה הראשונה
  const cards = new Map();
  let openMark = null;
  function openPlace({ place, station, at }, host, onMap, mark) {
    if (!cards.has(host)) {
      cards.set(host, placeCard(host, {
        F, label, num, yearName, years, yearOf, rows, mainAt, spAt, binName,
        bins: cfg.yearOnly ? [] : bins.filter((b) => D.surveys.some((d) => binOf(d) === b)),
        dayName: (d) => (cfg.yearOnly ? d.slice(0, 4) : new Date(`${d}T12:00`).toLocaleDateString(LOCALE, { day: 'numeric', month: 'numeric', year: 'numeric' })),
        inFilter: (r) => match(r), filterOn: () => state.month !== null || state.from !== years[0] || state.to !== years.at(-1) || Object.keys(state.pick).length > 0,
        filterTo: (i, k) => { setPick(i, k); draw(); },
      }));
    }
    openMark?.classList.remove('is-open'); openMark = mark || null; openMark?.classList.add('is-open');
    // בחתכים ובריבועים שם המקום ידוע מהנתונים; בנקודה חופשית הכותרת היא מספר התצפיות והתאריך
    const first = rows.find((r) => r.at?.join() === place), named = F.map((f, i) => i).filter((i) => ['חלקה', 'חתך', 'ריבוע'].includes(F[i]));
    const title = station != null ? label(stationAt, station) : named.length && first ? named.map((i) => `${t(F[i])} ${label(i, first.v[i])}`).join(' · ') : first ? label(mainAt, first.v[mainAt]) : t('מקום');
    cards.get(host).open({
      map: onMap, at,
      title, fieldAt: station != null ? stationAt : -1, pick: station != null ? [stationAt, station] : null,
      same: station != null ? (r) => r.v[stationAt] === station : (r) => r.at?.join() === place,
      onClose: () => { openMark?.classList.remove('is-open'); openMark = null; },
    });
  }
  const stationsOf = () => [...groupBy(filtered().filter((r) => r.at), (r) => r.v[stationAt])].map(([k, l]) => ({ at: l[0].at, station: k, icon: cfg.station.icon, number: D.dicts[stationAt][k].replace(/\D/g, ''), text: `${t(D.dicts[stationAt][k])}: ${measureName()} ${num(value(l))}` }));
  const drawStations = () => { if (stationAt < 0) return; marks.forEach((m) => m.remove()); marks = stationMarkers(map, stationsOf(), (p, e) => openPlace(p, nodes.map.querySelector('.pc-host'), map, e)); map.setLayoutProperty('obs', 'visibility', 'none'); };
  const geo = () => ({
    type: 'FeatureCollection',
    features: [...groupBy(filtered().filter((r) => r.at), (r) => r.at.join())].map(([, l]) => {
      const main = [...groupBy(l, (r) => r.v[mainAt])].sort((a, b) => value(b[1]) - value(a[1]));
      const v = value(l);
      return { type: 'Feature', geometry: { type: 'Point', coordinates: l[0].at }, properties: { v, place: l[0].at.join(), color: colorOf(main[0][0]), text: `${main.slice(0, 4).map(([k, x]) => `${label(mainAt, k)}: ${num(value(x))}`).join(' · ')}${l.length === 1 ? ` · ${dayName(l[0].d)}` : ''}` } };
    }),
  });
  // לשונית מזג האוויר: ממוצע ליום סקר בכל שנה (כדי להשוות בין שנים), וכל יום סקר בנפרד
  let effect = null, effectBox, weatherBox, sun = null;
  function weather() {
    // שתי קופסאות: כלי "גשם ומועדים" שומר את הבחירות שלו, ומתחתיו תרשימי מזג האוויר
    if (!effect) {
      effectBox = document.createElement('div'); weatherBox = document.createElement('div');
      nodes.weather.replaceChildren(effectBox, weatherBox);
      effect = rainEffect(effectBox);
      // אצל הדבורים לא יוצאים בגשם, ולכן שמש ועננות באות ראשונות
      if (cfg.sunWeather) { const box = document.createElement('div'); nodes.weather.prepend(box); sun = sunEffect(box); }
    }
    // כל הסינון חוץ מחודש: מועד ההופעה הראשונה נבדק על כל העונה
    effect({ rows: filtered('month'), surveys: D.surveys, F, D, cfg, yearOf, yearName, label, from: state.from, to: state.to });
    const now = filtered(), byYear = groupBy(now, (r) => r.y), byDay = groupBy(now, (r) => r.d), kinds = state.measure === 'kinds';
    const days = D.surveys.filter((d) => { const y = yearOf(d); return y >= state.from && y <= state.to && (state.month === null || Number(d.slice(5, 7)) === state.month); })
      .map((date) => ({ date, value: value(byDay.get(date) || []) }));
    sun?.({ days: days.map((d) => ({ date: d.date, list: byDay.get(d.date) || [] })), value, F, D, label, measure: `${t(cfg[state.measure])} ${t('ליום סקר')}` });
    surveyWeather(weatherBox, {
      years: shownYears().map((y) => { const n = surveysIn((d, yy) => yy === y), list = byYear.get(y) || []; return { year: y, label: yearName(y), value: !n ? null : kinds ? value(list) : value(list) / n }; }),
      days, num, dayName, digits: kinds ? 0 : 1,
      rainYear: (y) => (cfg.season ? y + 1 : y),
      measure: `${t(cfg[state.measure])}${kinds ? '' : ` ${t('ליום סקר')}`}`,
    });
  }

  function drawMap() {
    const data = geo();
    nodes.map.querySelector('[data-map-title]').textContent = `${measureName()} · ${num(value(filtered()))}`;
    nodes.map.querySelector('[data-map-legend]').innerHTML = legend(leaders.map((k) => ({ label: label(mainAt, k), color: colorOf(k), data: true })));
    const max = Math.max(1, ...data.features.map((f) => f.properties.v));
    const radius = ['+', 4, ['*', 14, ['sqrt', ['/', ['get', 'v'], max]]]];
    if (!map) {
      map = miniMap(nodes.map.querySelector('.db-map'), { center: [34.945, 32.553], zoom: 13 });
      map.on('load', () => {
        if (D.lines) {
          map.addSource('lines', { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'MultiLineString', coordinates: D.lines } } });
          map.addLayer({ id: 'lines', type: 'line', source: 'lines', paint: { 'line-color': '#c2500a', 'line-width': 2.5, 'line-opacity': 0.7 } });
        }
        const d = geo();
        map.addSource('obs', { type: 'geojson', data: d });
        map.addLayer({ id: 'obs', type: 'circle', source: 'obs', paint: { 'circle-color': ['get', 'color'], 'circle-radius': radius, 'circle-opacity': 0.75, 'circle-stroke-color': '#fff', 'circle-stroke-width': 1 } });
        drawStations();
        const pts = [...d.features.map((f) => f.geometry.coordinates), ...(D.lines || []).flat()];
        if (pts.length) map.fitBounds(pts.reduce((b, c) => b.extend(c), new maplibregl.LngLatBounds(pts[0], pts[0])), { padding: 40, maxZoom: 16, duration: 0 });
        const open = (e) => { popup?.remove(); popup = new maplibregl.Popup({ closeButton: false }).setLngLat(e.lngLat).setText(e.features[0].properties.text).addTo(map); };
        map.on('click', 'obs', (e) => { popup?.remove(); openPlace({ place: e.features[0].properties.place, at: e.features[0].geometry.coordinates }, nodes.map.querySelector('.pc-host'), map); });
        map.on('mouseenter', 'obs', (e) => { map.getCanvas().style.cursor = 'pointer'; open(e); });
        map.on('mouseleave', 'obs', () => { map.getCanvas().style.cursor = ''; popup?.remove(); });
      });
    } else {
      map.getSource('obs')?.setData(data);
      if (map.getLayer('obs')) { map.setPaintProperty('obs', 'circle-radius', radius); drawStations(); }
      map.resize();
    }
  }

  // --- מפת מקומות הסקר בתוך העמודים ---
  const pickPlace = (pick) => { const [i, k] = pick.split(':').map(Number); setPick(i, state.pick[i] === k ? null : k); draw(); };
  const places = { overview: placeMap(pickPlace, openPlace), links: placeMap(pickPlace, openPlace) };
  let mapBy = 'group';
  const shade = (a) => `rgb(${[[213, 233, 239], [7, 66, 86]].reduce((lo, hi) => lo.map((c, k) => Math.round(c + (hi[k] - c) * a)))})`;
  function placeData() {
    if (stationAt >= 0) {
      return { title: t('תחנות הניטור והחתך'), note: t('כל פרח הוא תחנת דיגום ומספרה, והקו הוא החתך שלאורכו הולכים. לחיצה על תחנה פותחת את כל התצפיות שלה, בכל השנים.'), lines: D.lines.map((path) => ({ path, color: '#a900e6', width: 3 })), points: stationsOf(), key: [] };
    }
    if (!D.transects) {
      return {
        title: t('איפה זה נרשם'), note: t('עיגול גדול יותר: יותר. הצבע לפי הקטגוריה הגדולה ביותר באותו מקום.'),
        lines: (D.lines || []).map((path) => ({ path, width: 2.5 })),
        points: geo().features.map((f) => ({ at: f.geometry.coordinates, color: f.properties.color, text: f.properties.text, place: f.properties.place, r: 4 + 12 * Math.sqrt(f.properties.v / Math.max(1, placeMax)) })),
        key: leaders.map((k) => ({ label: label(mainAt, k), color: colorOf(k) })),
      };
    }
    // דבורים: חתכים וחלקות, צבועים לפי הקבוצה השולטת, כמות הנחיתות או מגוון הצמחים
    const L = cfg.links, pi = F.indexOf(L.plot), ti = F.indexOf(L.transect), tg = F.indexOf(L.target), now = filtered();
    const byT = groupBy(now, (r) => D.dicts[ti][r.v[ti]]), byP = groupBy(now, (r) => D.dicts[pi][r.v[pi]]);
    const total = (l) => l.reduce((s, r) => s + r.n, 0), kinds = (l) => new Set(l.map((r) => r.v[tg])).size;
    const metric = mapBy === 'kinds' ? kinds : total;
    const maxT = Math.max(1, ...[...byT.values()].map(metric)), maxP = Math.max(1, ...[...byP.values()].map(metric));
    const style = (l, max) => {
      if (!l) return { color: '#9aa6ab', text: t('אין נתונים בסינון הזה') };
      const main = [...groupBy(l, (r) => r.v[mainAt])].sort((a, b) => total(b[1]) - total(a[1]));
      return { color: mapBy === 'group' ? colorOf(main[0][0]) : shade(Math.sqrt(metric(l) / max)), text: `${num(total(l))} ${t('נחיתות')} · ${num(kinds(l))} ${t('מיני צמחים')} · ${label(mainAt, main[0][0])}: ${num((100 * total(main[0][1])) / total(l))}%` };
    };
    const pickOf = (i, name) => { const k = D.dicts[i].indexOf(name); return k < 0 ? '' : `${i}:${k}`; };
    return {
      title: t('איפה הדבורים: חלקות וחתכי ניטור'), note: t('קו הוא חתך ניטור, ושטח הוא חלקה. לחיצה מסננת את כל העמוד לפי המקום, ולחיצה נוספת מבטלת.'), fit: 'areas',
      areas: D.areas.map((a) => { const s = style(byP.get(a.name), maxP); return { rings: a.rings, color: s.color, label: t(a.name), pick: pickOf(pi, a.name), text: `${t(a.name)}: ${s.text}` }; }),
      lines: D.transects.map((x) => { const l = byT.get(x.id), s = style(l, maxT); return { path: x.path, color: s.color, width: l ? 4 + 5 * Math.sqrt(total(l) / Math.max(1, ...[...byT.values()].map(total))) : 2, label: t(x.id), pick: pickOf(ti, x.id), text: `${t(x.id)}: ${s.text}` }; }),
      key: mapBy === 'group' ? leaders.map((k) => ({ label: label(mainAt, k), color: colorOf(k) })) : [{ label: t('מעט'), color: shade(0.15) }, { label: t('הרבה'), color: shade(1) }],
    };
  }
  let placeMax = 1;
  function showPlaces(slot, after) {
    const p = places[slot] || places.overview, node = nodes[slot]; // בעמוד "כל הנתונים" מוצגת אותה מפה של עמוד הפתיחה
    if (after) after.after(p.el); else node.prepend(p.el);
    placeMax = Math.max(1, ...geo().features.map((f) => f.properties.v));
    if (D.transects) p.el.querySelector('.pm-tools').innerHTML = [['group', 'הדבורה השולטת'], ['sum', 'כמות נחיתות'], ['kinds', 'מגוון צמחים']].map(([k, l]) => `<button type="button" class="chip${mapBy === k ? ' is-on' : ''}" data-mapby="${k}" aria-pressed="${mapBy === k}">${t(l)}</button>`).join('');
    p.update(placeData());
  }

  // אינפוגרפיקות: מהנתונים המסוננים, עם מספר ימי הסקר לכל שנה וחודש
  // בספירת מינים כל פריט שווה 1, ולכן באינפוגרפיקות סופרים אז תצפיות
  const info2 = infographics({ t, num, value: (l) => (state.measure === 'kinds' ? l.length : value(l)), label, F, mainAt, spAt, years, yearName, colorOf, months, monthName: (m) => MONTHS[m - 1], yearOnly: !!cfg.yearOnly, pesach: !!cfg.pesach, perDay, measureName: () => (state.measure === 'kinds' ? t(cfg.rows) : measureName()) });
  const surveysOf = (y, m) => D.surveys.filter((d) => yearOf(d) === y && (m === undefined || Number(d.slice(5, 7)) === m)).length;

  function draw() {
    if (!menu.some((p) => p.id === state.view)) state.view = menu.find((p) => p.id).id;
    if (state.from > state.to) [state.from, state.to] = [state.to, state.from];
    show(state.view);
    info2.stop();
    bar.querySelectorAll('select[data-k]').forEach((s) => {
      const k = s.dataset.k;
      s.value = k[0] === 'f' && k !== 'from' ? state.pick[k.slice(1)] ?? '' : state[k] ?? '';
      s.classList.toggle('is-on', k === 'from' ? state.from !== years[0] : k === 'to' ? state.to !== years.at(-1) : k !== 'measure' && s.value !== '');
    });
    bar.querySelector('[data-per]').hidden = cfg.yearOnly || state.measure === 'kinds';
    bar.querySelector('[data-k="per"]').checked = state.per;
    const active = Object.keys(state.pick).length + (state.month !== null) + (state.from !== years[0]) + (state.to !== years.at(-1));
    toggle.textContent = active ? `${t('סינון')} (${active})` : t('סינון');
    wrap.hidden = state.view === 'quality';
    const bee = (only) => { const at = (name) => F.indexOf(name), L = cfg.links; return beeLinks(filtered(), { t, num, label, colorOf, levels: L.levels.map(at), target: at(L.target), plot: at(L.plot), transect: at(L.transect), F, level: state.level, picked: state.pick, card, heat, only }); };
    if (state.view === 'overview') nodes.overview.innerHTML = overview() + (cfg.links && filtered().length ? bee('who') : '') + `<p class="db-note">${t(cfg.note)}</p>`;
    else if (state.view === 'links') nodes.links.innerHTML = filtered().length ? bee() : empty;
    else if (state.view === 'info') info2.render(nodes.info, filtered(), { card, empty, surveysOf });
    else if (state.view === 'season') nodes.season.innerHTML = season();
    else if (state.view === 'breakdown') nodes.breakdown.innerHTML = breakdown();
    else if (state.view === 'quality') nodes.quality.innerHTML = quality();
    else if (state.view === 'data') refreshData();
    else if (state.view === 'weather') weather();
    else drawMap();
    if (state.view === 'overview') showPlaces('overview', nodes.overview.querySelector('.db-kpis'));
    if (state.view === 'links' || state.view === 'data') showPlaces(state.view);
    const p = new URLSearchParams();
    p.set('view', state.view);
    if (state.measure !== cfg.measures[0]) p.set('measure', state.measure);
    if (state.per) p.set('per', '1');
    if (state.from !== years[0]) p.set('from', state.from);
    if (state.to !== years.at(-1)) p.set('to', state.to);
    if (state.month !== null) p.set('month', state.month);
    Object.entries(state.pick).forEach(([i, k]) => p.set(`f${i}`, k));
    history.replaceState(null, '', `${location.pathname}${location.search}#${p}`);
  }
  nodes.season?.addEventListener('change', (e) => {
    if (e.target.matches('[data-cmp]')) { cmp.by = e.target.value; cmp.on = null; }
    else if (e.target.matches('[data-line]')) cmp.on[e.target.checked ? 'add' : 'delete'](Number(e.target.dataset.line));
    else return;
    nodes.season.innerHTML = season();
  });
  nodes.season?.addEventListener('toggle', (e) => { if (e.target.matches('.mn-full')) tableOpen = e.target.open; }, true);
  const setPick = (i, k) => { if (k === null) delete state.pick[i]; else state.pick[i] = k; };

  root.addEventListener('click', (e) => {
    const pick = e.target.closest('[data-pick]');
    if (pick) { const [i, k] = pick.dataset.pick.split(':').map(Number); setPick(i, state.pick[i] === k ? null : k); draw(); return; }
    const by = e.target.closest('[data-mapby]');
    if (by) { mapBy = by.dataset.mapby; draw(); return; }
    const level = e.target.closest('[data-level]');
    if (level) { state.level = Number(level.dataset.level); draw(); return; }
    if (e.target.closest('[data-reset]')) { Object.assign(state, { from: years[0], to: years.at(-1), month: null, pick: {}, per: false }); draw(); }
    const share = e.target.closest('[data-share]');
    if (share) navigator.clipboard.writeText(location.href).then(() => { share.textContent = t('הקישור הועתק'); });
  });
  root.addEventListener('change', (e) => {
    const k = e.target.dataset.k;
    if (e.target.matches('[data-dim]')) { state.dim = Number(e.target.value); if (String(state.split) === String(state.dim)) state.split = 'year'; draw(); return; }
    if (e.target.matches('[data-split]')) { state.split = e.target.value; draw(); return; }
    if (!k) return;
    const v = e.target.value;
    if (k === 'per') state.per = e.target.checked;
    else if (k === 'measure') state.measure = v;
    else if (k === 'from' || k === 'to') state[k] = Number(v);
    else if (k === 'month') state.month = v === '' ? null : Number(v);
    else setPick(k.slice(1), v === '' ? null : Number(v));
    draw();
  });
  const tip = $('.db-tip');
  root.addEventListener('pointermove', (e) => {
    const b = e.pointerType === 'mouse' && e.target.closest('[data-tip]');
    tip.hidden = !b;
    if (b) { tip.textContent = b.dataset.tip; tip.style.left = `${Math.min(e.clientX + 12, innerWidth - tip.offsetWidth - 8)}px`; tip.style.top = `${e.clientY + 14}px`; }
  });
  addEventListener('hashchange', () => { readHash(); draw(); });
  draw();
} catch (e) {
  console.warn(e);
  root.innerHTML = `<p class="own-loading">לא ניתן לטעון את הנתונים כרגע. נסו לרענן את הדף.</p><p class="own-loading">${backLink()}</p>`;
}
