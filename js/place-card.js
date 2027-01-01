// כרטיס מקום: לחיצה על תחנה או על נקודה במפת ניטור פותחת את כל מה שנרשם בה, לאורך כל השנים.
// הכרטיס יושב על המפה (בטלפון: בתחתית שלה). רמות: סיכום, ערכים (למשל מינים), ימי סקר, ומתוכם תצפית בודדת.
import { t } from './i18n.js';
import { esc } from './own-common.js';
import { info } from './explain.js';

const group = (list, key) => list.reduce((m, x) => { const k = key(x); (m.get(k) || m.set(k, []).get(k)).push(x); return m; }, new Map());
const MANY = { 'מין': 'מינים', 'צמח': 'מיני צמחים' }; // שם העמודה ברבים, ליד מספר
const obs = (n, num) => (n === 1 ? t('תצפית אחת') : `${num(n)} ${t('תצפיות')}`);
const days1 = (n, num) => (n === 1 ? t('יום סקר אחד') : `${num(n)} ${t('ימי סקר')}`);
const STEP = 40; // כמה שורות מוצגות לפני "עוד"

// c: { F, label, num, yearName, years, surveys, yearOf, dayName, bins, binName, mainAt, spAt, rows, inFilter, filterOn, filterTo }
//   rows: כל הרשומות בלי סינון. inFilter(r): האם הרשומה בסינון הנוכחי. filterTo(i, k): סינון כל העמודים
export function placeCard(host, c) {
  const el = document.createElement('section');
  el.className = 'pc'; el.hidden = true; el.setAttribute('role', 'region');
  host.append(el);
  let S = null;
  const close = () => { el.hidden = true; S?.onClose?.(); S = null; };
  const plotYears = () => c.years;
  const total = (l) => l.reduce((s, r) => s + r.n, 0);
  const counted = (l) => l.some((r) => r.n > 1); // יש כמויות, ולא רק "נצפה"

  // same(r): האם הרשומה שייכת למקום. fieldAt: העמודה שמזהה את המקום (אם יש), והיא לא מוצגת שוב ברשומות
  function open({ title, same, fieldAt = -1, pick = null, map = null, at = null, onClose }) {
    S?.onClose?.();
    S = { title, same, fieldAt, pick, onClose, tab: 'sum', dim: c.spAt, text: '', year: null, kind: null, only: false, more: STEP };
    S.all = c.rows.filter(same);
    draw(); el.hidden = false; el.scrollTop = 0;
    el.querySelector('.pc-x').focus({ preventScroll: true });
    // אם חלק מהמפה מחוץ למסך, מביאים אותה כולה לתצוגה
    const r = host.getBoundingClientRect(); if (r.top < 60 || r.bottom > innerHeight) host.scrollIntoView({ block: r.height > innerHeight - 200 ? 'end' : 'center', behavior: 'smooth' });
    // מזיזים את המפה כך שהמקום שנבחר נשאר גלוי ליד הכרטיס
    if (map && at) { const wide = host.clientWidth > 620, side = document.dir === 'rtl' ? -1 : 1; map.easeTo({ center: at, offset: wide ? [(side * el.offsetWidth) / 2, 0] : [0, -host.clientHeight * 0.4], duration: 500 }); }
  }
  const base = () => (S.only ? S.all.filter(c.inFilter) : S.all);
  // הסינון בתוך הכרטיס: שנה וערך אחד (למשל מין)
  const list = (skip) => base().filter((r) => (S.year === null || skip === 'year' || r.y === S.year) && (!S.kind || skip === 'kind' || r.v[S.kind[0]] === S.kind[1]));

  function draw() {
    const all = base(), now = list(), chips = [];
    if (S.year !== null) chips.push(['year', c.yearName(S.year)]);
    if (S.kind) chips.push(['kind', c.label(...S.kind)]);
    const tabs = [['sum', t('סיכום')], ['kinds', t(MANY[c.F[S.dim]] || c.F[S.dim]), new Set(list('kind').map((r) => r.v[S.dim])).size], ['days', t('ימי סקר'), new Set(now.map((r) => r.d)).size]];
    el.setAttribute('aria-label', S.title);
    el.innerHTML = `<header><div><small>${t('כל מה שנרשם כאן, בכל השנים')}</small><h3 data-i18n-skip>${esc(S.title)}</h3></div>${info('placeCard')}<button type="button" class="pc-x" aria-label="${t('סגירה')}">×</button></header>
      <nav class="pc-tabs" role="tablist">${tabs.map(([k, l, n]) => `<button type="button" role="tab" data-pc-tab="${k}" aria-selected="${S.tab === k}">${esc(l)}${n !== undefined ? `<em>${c.num(n)}</em>` : ''}</button>`).join('')}</nav>
      ${c.filterOn() ? `<label class="pc-only"><input type="checkbox" data-pc-only${S.only ? ' checked' : ''}> ${t('רק לפי הסינון של הדף')}</label>` : ''}
      ${chips.length ? `<div class="pc-chips">${chips.map(([k, l]) => `<button type="button" data-pc-clear="${k}" title="${t('ביטול הסינון')}"><span data-i18n-skip>${esc(l)}</span> ×</button>`).join('')}</div>` : ''}
      <div class="pc-body">${!all.length ? `<p class="db-empty">${t('אין נתונים בסינון הזה')}</p>` : S.tab === 'sum' ? summary() : S.tab === 'kinds' ? kinds() : days()}</div>`;
  }

  // עמודה לכל שנה. לחיצה בוחרת שנה
  function yearBars(rows) {
    const by = group(rows, (r) => r.y), val = (l) => (counted(S.all) ? total(l) : l.length), ys = plotYears(), max = Math.max(1, ...ys.map((y) => val(by.get(y) || [])));
    return `<div class="pc-years" dir="ltr">${ys.map((y) => { const v = val(by.get(y) || []); return `<button type="button" data-pc-year="${y}" aria-pressed="${S.year === y}" data-tip="${esc(`${c.yearName(y)}: ${c.num(v)}`)}" aria-label="${esc(`${c.yearName(y)}: ${c.num(v)}`)}"><i><b style="height:${v ? Math.max(4, (100 * v) / max) : 0}%"></b></i><small>${esc(c.yearName(y).slice(2, 4))}</small></button>`; }).join('')}</div>`;
  }
  // באיזה חלק של השנה נרשמו הדברים
  function seasonBars(rows) {
    if (c.bins.length < 2) return '';
    const by = group(rows, (r) => r.bin), max = Math.max(1, ...c.bins.map((b) => (by.get(b) || []).length));
    return `<h4>${t('מתי בשנה')}</h4><div class="pc-years is-season" dir="ltr">${c.bins.map((b) => { const v = (by.get(b) || []).length; return `<span data-tip="${esc(`${c.binName(b)}: ${c.num(v)}`)}"><i><b style="height:${v ? Math.max(4, (100 * v) / max) : 0}%"></b></i></span>`; }).join('')}</div><div class="pc-ends" dir="ltr"><span>${esc(c.binName(c.bins[0]))}</span><span>${esc(c.binName(c.bins.at(-1)))}</span></div>`;
  }
  const rank = (i, rows, n) => {
    const top = [...group(rows, (r) => r.v[i])].map(([k, l]) => [k, l.length]).sort((a, b) => b[1] - a[1]), max = top[0]?.[1] || 1;
    return { count: top.length, html: top.slice(0, n).map(([k, v]) => `<li><button type="button" data-pc-kind="${i}:${k}"><span data-i18n-skip>${esc(c.label(i, k))}</span><i><em style="width:${(100 * v) / max}%"></em></i><b>${c.num(v)}</b></button></li>`).join('') };
  };
  function summary() {
    const now = list(), ds = [...new Set(now.map((r) => r.d))].sort(), sp = rank(c.spAt, now, 5), main = c.mainAt !== c.spAt ? rank(c.mainAt, now, 4) : null;
    if (!now.length) return `<p class="db-empty">${t('אין נתונים בסינון הזה')}</p>`;
    const facts = [[c.num(now.length), t('תצפיות')], ...(counted(now) ? [[c.num(total(now)), t('פרטים שנספרו')]] : []), [c.num(ds.length), t('ימי סקר')], [c.num(sp.count), t(MANY[c.F[c.spAt]] || c.F[c.spAt])]];
    return `<div class="pc-facts">${facts.map(([v, l]) => `<div><b>${v}</b><span>${esc(l)}</span></div>`).join('')}</div>
      <p class="pc-span"><bdi>${esc(c.dayName(ds[0]))}</bdi> – <bdi>${esc(c.dayName(ds.at(-1)))}</bdi></p>
      <h4>${t('לפי שנה')}</h4>${yearBars(list('year'))}<p class="pc-tipline">${t('לחיצה על עמודה מציגה רק את אותה שנה.')}</p>
      ${seasonBars(now)}
      <h4>${t('הנפוצים כאן')}</h4><ul class="mn-rank pc-rank">${sp.html}</ul><button type="button" class="pc-link" data-pc-tab="kinds">${t('לרשימה המלאה')} (${c.num(sp.count)})</button>
      ${main ? `<h4>${t('לפי')} ${t(c.F[c.mainAt])}</h4><ul class="mn-rank pc-rank">${main.html}</ul>` : ''}
      <div class="pc-acts"><button type="button" class="db-btn" data-pc-tab="days">${t('לכל ימי הסקר')}</button>${S.pick ? `<button type="button" class="db-btn" data-pc-filter>${t('סינון כל העמודים למקום הזה')}</button>` : ''}</div>`;
  }
  const search = (ph) => `<input type="search" class="pc-search" data-pc-text placeholder="${ph}" value="${esc(S.text)}" aria-label="${ph}">`;
  const has = (s) => !S.text || s.toLowerCase().includes(S.text.toLowerCase());
  const more = (n) => (n > S.more ? `<button type="button" class="pc-link" data-pc-more>${t('הצגת עוד')} (${c.num(n - S.more)})</button>` : '');

  // כל ערך עם מספר התצפיות, ובאילו שנים נרשם. אפשר להחליף עמודה (מין, קבוצה, שפע...)
  function kinds() {
    const i = S.dim, now = list('kind'), ys = plotYears();
    const items = [...group(now, (r) => r.v[i])].sort((a, b) => b[1].length - a[1].length).filter(([k]) => has(c.label(i, k)));
    const dims = c.F.map((f, n) => [n, f]).filter(([n]) => n !== S.fieldAt && new Set(S.all.map((r) => r.v[n])).size > 1);
    return `<div class="pc-tools">${search(t('חיפוש'))}${dims.length > 1 ? `<select data-pc-dim aria-label="${t('לפי')}">${dims.map(([n, f]) => `<option value="${n}"${n === i ? ' selected' : ''}>${t(f)}</option>`).join('')}</select>` : ''}</div>
      <p class="pc-tipline">${t('כל משבצת היא שנה. לחיצה על שורה מציגה את כל התצפיות שלה.')}</p>
      <ul class="pc-kinds">${items.slice(0, S.more).map(([k, l]) => { const on = group(l, (r) => r.y); return `<li><button type="button" data-pc-kind="${i}:${k}"><span data-i18n-skip>${esc(c.label(i, k))}</span><b>${c.num(l.length)}</b><i dir="ltr">${ys.map((y) => `<u class="${on.has(y) ? 'is-on' : ''}" data-tip="${esc(`${c.yearName(y)}: ${c.num((on.get(y) || []).length)}`)}"></u>`).join('')}</i></button></li>`; }).join('')}</ul>${more(items.length)}`;
  }

  // ימי הסקר מהחדש לישן. פתיחת יום מציגה כל תצפית עם כל הפרטים שלה
  function days() {
    const fields = c.F.map((_, i) => i).filter((i) => i !== S.fieldAt && i !== c.spAt);
    const line = (r) => `<li><b data-i18n-skip>${esc(c.label(c.spAt, r.v[c.spAt]))}</b>${r.n > 1 ? ` <em>×${c.num(r.n)}</em>` : ''}<span data-i18n-skip>${fields.map((i) => [c.F[i], c.label(i, r.v[i])]).filter(([, v]) => v && v !== t('לא צוין')).map(([f, v]) => `<small>${esc(t(f))}:</small> ${esc(v)}`).join(' · ')}</span></li>`;
    const now = list().filter((r) => has(r.v.map((k, i) => c.label(i, k)).join(' ') + r.d));
    const by = [...group(now, (r) => r.d)].sort((a, b) => b[0].localeCompare(a[0])), ys = group(by, ([d]) => c.yearOf(d));
    let left = S.more;
    const html = [...ys].map(([y, list2]) => { if (left <= 0) return ''; const part = list2.slice(0, left); left -= part.length; return `<h4>${esc(c.yearName(y))} <small>${days1(list2.length, c.num)}</small></h4>${part.map(([d, l]) => `<details class="pc-day"${by.length < 4 || S.text ? ' open' : ''}><summary><bdi>${esc(c.dayName(d))}</bdi><em>${obs(l.length, c.num)}</em></summary><ul>${l.sort((a, b) => c.label(c.spAt, a.v[c.spAt]).localeCompare(c.label(c.spAt, b.v[c.spAt]))).map(line).join('')}</ul></details>`).join('')}`; }).join('');
    return `<div class="pc-tools">${search(t('חיפוש בתצפיות'))}</div><p class="pc-tipline">${obs(now.length, c.num)}. ${t('לחיצה על יום פותחת את כל מה שנרשם בו.')}</p>${html}${more(by.length)}`;
  }

  el.addEventListener('click', (e) => {
    e.stopPropagation();
    if (e.target.closest('[data-info]')) { const b = e.target.closest('[data-info]'), x = b.nextElementSibling; x.hidden = !x.hidden; b.setAttribute('aria-expanded', String(!x.hidden)); return; }
    const hit = (a) => e.target.closest(`[data-pc-${a}]`);
    if (e.target.closest('.pc-x')) { close(); return; }
    const tab = hit('tab'), kind = hit('kind'), year = hit('year'), clear = hit('clear');
    if (tab) { S.tab = tab.dataset.pcTab; S.text = ''; S.more = STEP; }
    else if (kind) { S.kind = kind.dataset.pcKind.split(':').map(Number); S.tab = 'days'; S.text = ''; S.more = STEP; }
    else if (year) { const y = Number(year.dataset.pcYear); S.year = S.year === y ? null : y; }
    else if (clear) S[clear.dataset.pcClear] = null;
    else if (hit('more')) S.more += STEP * 2;
    else if (hit('filter')) { const p = S.pick; close(); c.filterTo(...p); return; }
    else return;
    const y = el.scrollTop; draw(); el.scrollTop = tab || kind ? 0 : y;
  });
  el.addEventListener('change', (e) => {
    if (e.target.matches('[data-pc-only]')) S.only = e.target.checked;
    else if (e.target.matches('[data-pc-dim]')) { S.dim = Number(e.target.value); S.text = ''; } else return;
    e.stopPropagation(); draw();
  });
  el.addEventListener('input', (e) => {
    if (!e.target.matches('[data-pc-text]')) return;
    S.text = e.target.value; S.more = STEP; draw();
    const i = el.querySelector('[data-pc-text]'); i.focus(); i.setSelectionRange(S.text.length, S.text.length);
  });
  el.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } });
  return { open, close, isOpen: () => Boolean(S) };
}
