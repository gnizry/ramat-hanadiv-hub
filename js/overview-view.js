// תצוגת "מבט על": מספרים בשורה אחת, כרטיסונים עם השורה התחתונה של כל תרשים, ותרשים אחד גדול שמתחלף.
// החישוב נעשה ב-related-overview.js; כאן רק הציור והמעבר בין התרשימים.
import { t, lang } from './i18n.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const DIR = lang === 'en' ? 'ltr' : 'rtl'; // כיוון המשפטים (החלון עצמו תמיד מימין לשמאל)
const num = (v) => v.toLocaleString('he-IL', { maximumFractionDigits: 1 });
const raw = (on) => (on ? ' data-i18n-skip' : ''); // ערך מהנתונים: לא מתרגמים
const maxOf = (items) => Math.max(...items.map((i) => i.v), 0) || 1;
// הנתון במיקום המבוקש ("3", ובלוח השנים "שורה.חודש")
const at = (c, key) => (key == null ? null : key.split('.').reduce((x, k) => x?.items?.[+k], c));

// הציור הגדול של כל סוג
const DRAW = {
  cols(c) {
    const max = maxOf(c.items);
    return `<div class="ov-cols" dir="ltr">${c.items.map((i, n) => `<button type="button" data-k="${n}" class="${i.v === max ? 'is-top' : ''}" aria-label="${esc(`${i.label}: ${i.tip}`)}"${i.v ? '' : ' disabled'}><em>${i.v ? num(i.v) : ''}</em><i style="height:${i.v ? Math.max(2, (i.v / max) * 100) : 0}%"></i><small>${esc(i.k)}</small></button>`).join('')}</div>`;
  },
  bars(c) {
    const max = maxOf(c.items);
    return `<div class="ov-bars">${c.items.map((i, n) => `<button type="button" data-k="${n}" class="${n ? '' : 'is-top'}"><span data-i18n-skip>${esc(i.k)}</span><i><u style="width:${Math.max(2, (i.v / max) * 100)}%"></u></i><b>${num(i.v)}</b></button>`).join('')}</div>`;
  },
  heat(c) {
    const max = Math.max(...c.items.map((r) => maxOf(r.items)));
    return `<div class="ov-heat${c.wide ? ' is-wide' : ''}" dir="ltr" style="--n:${c.cols.length}"><span></span>${c.cols.map((m) => `<small${raw(c.colsData)}>${esc(m)}</small>`).join('')}${c.items.map((r, y) => `<small${raw(c.wide)} title="${esc(r.k)}">${esc(r.k)}</small>${r.items.map((i, m) => `<button type="button" tabindex="-1" data-k="${y}.${m}" style="--v:${i.v ? Math.round(18 + (i.v / max) * 82) : 0}%" aria-label="${esc(`${i.label}: ${i.tip}`)}"${i.v ? '' : ' disabled'}></button>`).join('')}`).join('')}</div>`;
  },
  chips: (c) => `<div class="ov-chips">${c.items.map((i) => `<span data-i18n-skip>${esc(i.k)}</span>`).join('')}</div>`,
  stats: (c) => `<div class="ov-stats">${c.items.map((i) => `<div><b>${esc(i.v)}</b><small><span data-i18n-skip>${esc(i.k)}</span> · ${esc(i.how)}</small></div>`).join('')}</div>`,
};

// ציור זעיר לכרטיסון
function mini(c) {
  if (c.kind === 'cols') {
    const max = maxOf(c.items), w = 60 / c.items.length;
    return `<svg viewBox="0 0 60 16" preserveAspectRatio="none" aria-hidden="true">${c.items.map((i, n) => `<rect x="${(n * w + w * 0.15).toFixed(1)}" width="${(w * 0.7).toFixed(1)}" y="${(16 - (i.v / max) * 16).toFixed(1)}" height="${((i.v / max) * 16).toFixed(1)}"${i.v === max ? '' : ' opacity=".45"'}/>`).join('')}</svg>`;
  }
  if (c.kind === 'bars') {
    const max = maxOf(c.items);
    return `<span class="ov-mb" aria-hidden="true">${c.items.slice(0, 3).map((i) => `<i style="width:${(i.v / max) * 100}%"></i>`).join('')}</span>`;
  }
  if (c.kind === 'heat') {
    const max = Math.max(...c.items.map((r) => maxOf(r.items))), h = 16 / c.items.length, w = 60 / c.cols.length;
    return `<svg viewBox="0 0 60 16" preserveAspectRatio="none" aria-hidden="true">${c.items.flatMap((r, y) => r.items.map((i, m) => (i.v ? `<rect x="${(m * w).toFixed(1)}" y="${(y * h).toFixed(1)}" width="${(w * 0.88).toFixed(1)}" height="${(h * 0.85).toFixed(1)}" opacity="${(0.25 + (i.v / max) * 0.75).toFixed(2)}"/>` : ''))).join('')}</svg>`;
  }
  const n = c.items.length;
  return `<span class="ov-md" aria-hidden="true">${'<i></i>'.repeat(Math.min(n, 8))}</span>`;
}

// deep: נתון שמגיע מרמה עמוקה (למשל תצפיות שבתוך מועדים) מוביל לרשומות של אותה רמה.
// always: הכפתור מופיע גם כשהנתון כולל את כל הרשומות.
// sum: תוצאת החישוב. onPick: מעבר לרשומות שמאחורי נתון שנבחר
export function drawOverview(panel, sum, onPick, { goLabel = t('הצגת הרשומות'), idle = t('לחיצה על נתון מציגה את הרשומות שלו'), always = false, deep = false } = {}) {
  const { kpis, span, charts, total, spanUnit = t('שנות ניטור') } = sum;
  const chevron = (d) => `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="${d}"/></svg>`;
  panel.innerHTML = `<div class="ov">
    <div class="ov-kpis">${kpis.map((k) => `<div><b>${esc(k.v)}</b><small${raw(k.data)}>${esc(k.k)}</small></div>`).join('')}</div>
    ${span ? `<p class="ov-span"><bdi>${span.from}</bdi>${span.from === span.to ? '' : ` – <bdi>${span.to}</bdi>${span.years > 1 ? ` · <span dir="${DIR}">${num(span.years)} ${lang === 'en' ? spanUnit.toLowerCase() : spanUnit}</span>` : ''}`}</p>` : ''}
    ${charts.length ? `<div class="ov-nav" role="tablist" aria-label="${t('תרשימים')}">${charts.map((c, i) => `<button type="button" role="tab" data-c="${i}" title="${esc(c.title)}"><small${raw(c.data)}>${esc(c.hint)}</small><b${raw(c.headData)}><bdi>${esc(c.head)}</bdi></b>${mini(c)}</button>`).join('')}</div>
    <div class="ov-stage" role="tabpanel"><header><h5 dir="${DIR}"></h5><span class="ov-step"><button type="button" data-d="-1" aria-label="${t('התרשים הקודם')}" title="${t('התרשים הקודם')}">${chevron('M6 3l5 5-5 5')}</button><small dir="ltr"></small><button type="button" data-d="1" aria-label="${t('התרשים הבא')}" title="${t('התרשים הבא')}">${chevron('M10 3L5 8l5 5')}</button></span></header><div class="ov-plot"></div><footer aria-live="polite"><span dir="${DIR}" data-i18n-skip></span><button type="button" class="ov-go" hidden>${goLabel} <i></i></button></footer></div>` : ''}
  </div>`;
  if (!charts.length) return;
  const $ = (q) => panel.querySelector(q);
  const nav = $('.ov-nav'), stage = $('.ov-stage'), plot = $('.ov-plot'), go = $('.ov-go'), note = $('.ov-stage footer > span');
  const rtl = getComputedStyle(panel).direction === 'rtl';
  let cur = 0, fixed = null; // התרשים המוצג, והנתון שנבחר בלחיצה

  // השורה שמתחת לתרשים: הנתון שמצביעים עליו או שנבחר, ומעבר לרשומות שלו
  const read = (key) => {
    const c = charts[cur], i = at(c, key) || c.all;
    note.innerHTML = i ? `<b><bdi>${esc(i.label)}</bdi></b> ${esc(i.tip)}` : c.more > 0 ? esc(`+ ${num(c.more)} ${t('נוספים')}`) : c.kind === 'stats' ? '' : esc(idle);
    const inner = deep && i?.recs?.[0]?.path?.includes('/');
    const n = inner ? i.recs.length : i?.roots?.size || 0;
    go.hidden = !(n && (always || inner || n < total) && key === fixed);
    go.querySelector('i').textContent = num(n);
    plot.querySelectorAll('[data-k]').forEach((b) => b.classList.toggle('is-on', b.dataset.k === fixed));
  };
  const show = (i, dir = 0) => {
    cur = (i + charts.length) % charts.length; fixed = null;
    const c = charts[cur];
    nav.querySelectorAll('button').forEach((b, k) => { b.setAttribute('aria-selected', String(k === cur)); b.tabIndex = k === cur ? 0 : -1; });
    const b = nav.children[cur], nr = nav.getBoundingClientRect(), br = b.getBoundingClientRect(); // גלילת הכרטיסון לתצוגה, בלי להזיז את החלון
    nav.scrollLeft += (br.left + br.width / 2) - (nr.left + nr.width / 2);
    const h = $('.ov-stage h5'); h.textContent = c.title; h.toggleAttribute('data-i18n-skip', true);
    $('.ov-step small').textContent = `${cur + 1} / ${charts.length}`;
    plot.innerHTML = DRAW[c.kind](c);
    plot.classList.remove('from-next', 'from-prev'); void plot.offsetWidth;
    if (dir) plot.classList.add((dir > 0) !== rtl ? 'from-next' : 'from-prev');
    read(null);
  };
  $('.ov-step').hidden = charts.length < 2;
  nav.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) show(+b.dataset.c, +b.dataset.c - cur); });
  $('.ov-step').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) show(cur + +b.dataset.d, +b.dataset.d); });
  nav.addEventListener('keydown', (e) => {
    const d = { ArrowLeft: rtl ? 1 : -1, ArrowRight: rtl ? -1 : 1 }[e.key]; if (!d) return;
    e.preventDefault(); show(cur + d, d); nav.children[cur].focus();
  });
  plot.addEventListener('pointerover', (e) => { const b = e.target.closest('[data-k]'); if (b && e.pointerType !== 'touch' && fixed == null) read(b.dataset.k); });
  plot.addEventListener('pointerleave', () => read(fixed));
  plot.addEventListener('click', (e) => { const b = e.target.closest('[data-k]'); if (!b) return; fixed = fixed === b.dataset.k ? null : b.dataset.k; read(fixed); });
  go.addEventListener('click', () => { const i = at(charts[cur], fixed) || charts[cur].all; onPick?.(i); });
  // החלקה באצבע בין התרשימים
  let x0 = null, y0 = null;
  stage.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
  stage.addEventListener('touchend', (e) => {
    const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.5) { const d = (dx > 0) === rtl ? 1 : -1; show(cur + d, d); }
  }, { passive: true });
  show(0);
}
