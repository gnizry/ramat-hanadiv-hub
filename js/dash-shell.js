// מעטפת משותפת לניתוחי נתונים. בצד: שם האפליקציה, תפריט העמודים והעזרה. במרכז: כותרת העמוד, מסננים קבועים ותוכן.
import { t } from './i18n.js';
import { arrange } from './arrange.js';
import { tabHint } from './app-help.js';
import { groupOf } from './app-pages.js';
import { pageGuide } from './app-guide.js';
import { helpCards } from './chart-help.js';
import { info } from './explain.js';

// האייקונים של התפריט (אותה ספרייה כמו באטלס). אם היא לא נטענת, התפריט עובד גם בלעדיהם
if (!customElements.get('calcite-icon')) import('https://js.arcgis.com/calcite-components/3.3.3/calcite.esm.js').catch(() => {});

const FEW = 4; // כמה מסננים מוצגים לפני "עוד מסננים"

// pages: [{ id, title, icon, nodes: [אלמנטים קיימים שעוברים לעמוד] }], או { href, title, icon } לקישור.
// מחזיר פונקציה שמציגה עמוד
// about: משפט פתיחה מההסבר על המחקר בעמוד הראשון (לא כשיש שם כבר כרטיס "למה מנטרים")
export function shell(host, pages, { bar = null, about = true, onNav }) {
  const wrap = document.createElement('div');
  wrap.className = 'dsh';
  const item = (p) => { const inner = `<calcite-icon icon="${p.icon}" scale="s" aria-hidden="true"></calcite-icon><span>${p.title}</span>`; return p.href ? `<a href="${p.href}">${inner}</a>` : `<button type="button" data-page="${p.id}">${inner}</button>`; };
  const groups = [1, 2].map((g) => pages.filter((p) => (p.group || groupOf(p.id)) === g));
  wrap.innerHTML = `<aside class="dsh-side"><div class="dsh-app"><a class="dsh-back" href="apps.html">${t('כל האפליקציות')}</a></div>
    <div class="dsh-navbox"><button type="button" class="dsh-pick" aria-expanded="false"><small></small><b></b></button>
      <nav class="dsh-nav" aria-label="עמודי הניתוח">${groups.map((list, i) => (list.length ? `<p>${t(i ? 'חקר ונתונים' : 'ממצאים')}</p>${list.map(item).join('')}` : '')).join('')}</nav></div>
    <div class="dsh-help"></div></aside><div class="dsh-main"><header class="dsh-top"><h2></h2><p></p><details class="dsh-ask" data-i18n-skip><summary><i>i</i>${t('מה אפשר לגלות כאן, ואיך?')}</summary><div></div></details></header></div>`;
  const main = wrap.querySelector('.dsh-main'), side = wrap.querySelector('.dsh-side');

  // הכותרת הגדולה של הדף עוברת לראש תפריט הצד, וכפתורי ההסבר לתחתית שלו
  const head = host.parentElement?.querySelector('.page-head');
  if (head) { side.querySelector('.dsh-app').append(...head.querySelectorAll('h1, p')); head.remove(); }
  side.querySelector('.dsh-help').append(...document.querySelectorAll('.crumbs .about-btn, .crumbs .how-btn'));
  const partner = host.parentElement?.querySelector(':scope > .partner');
  if (partner) { partner.classList.add('is-small'); side.append(partner); }

  if (bar) { bar.classList.add('dsh-bar'); main.append(bar); foldFilters(bar.matches('.mn-bar') ? bar : bar.querySelector('.mn-bar, .db-filters')); }
  const order = groups.flat();
  pages.filter((p) => !p.href).forEach((p) => {
    const s = document.createElement('section');
    s.className = 'dsh-page'; s.dataset.pageBody = p.id; s.hidden = true;
    s.append(...p.nodes.filter(Boolean));
    main.append(s);
    if (p.id === 'gallery' || p.id === 'info') arrange(s);
    // בתחתית העמוד: המשך לעמוד הבא בתפריט
    const next = order[order.indexOf(p) + 1];
    if (next) {
      const e = document.createElement(next.href ? 'a' : 'button');
      e.className = 'dsh-next'; if (next.href) e.href = next.href; else { e.type = 'button'; e.addEventListener('click', () => onNav(next.id)); }
      e.innerHTML = `<small>${t('העמוד הבא')}</small><b>${next.title}</b>`;
      s.append(e);
    }
  });
  host.append(wrap);
  helpCards(main);
  const inner = bar?.matches('.mn-bar') ? bar : bar?.querySelector('.mn-bar');
  if (inner) inner.insertAdjacentHTML('beforeend', `<span class="mn-help">${info('bar')}</span>`);
  if (about) aboutTeaser(main.querySelector('[data-page-body="overview"]'));

  // שורת הסינון נשארת קפואה למעלה בזמן גלילה, כדי לראות מה מסונן ולהמשיך לסנן
  const box = wrap.querySelector('.dsh-navbox'), pick = wrap.querySelector('.dsh-pick'), nav = wrap.querySelector('.dsh-nav');
  if (bar) {
    const place = () => wrap.style.setProperty('--dsh-nav-h', `${getComputedStyle(pick).display === 'none' ? 0 : box.offsetHeight}px`);
    new ResizeObserver(place).observe(wrap);
    new ResizeObserver(() => wrap.style.setProperty('--dsh-bar-h', `${bar.offsetHeight}px`)).observe(bar); // גובה המפות מחושב לפי המקום שנשאר
    addEventListener('scroll', () => bar.classList.toggle('is-stuck', scrollY > 0 && bar.getBoundingClientRect().top <= parseFloat(getComputedStyle(bar).top) + 1), { passive: true });
  }
  // בטלפון התפריט מקופל לכפתור אחד שמראה באיזה עמוד נמצאים
  const open = (on) => { nav.classList.toggle('is-open', on); pick.setAttribute('aria-expanded', String(on)); };
  pick.addEventListener('click', () => open(!nav.classList.contains('is-open')));
  document.addEventListener('click', (e) => { if (!box.contains(e.target)) open(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') open(false); });
  nav.addEventListener('click', (e) => { const b = e.target.closest('[data-page]'); if (b) { open(false); onNav(b.dataset.page); } });
  return (id) => {
    main.querySelectorAll('.dsh-page').forEach((s) => { s.hidden = s.dataset.pageBody !== id; });
    wrap.querySelectorAll('.dsh-nav [data-page]').forEach((b) => b.setAttribute('aria-current', b.dataset.page === id ? 'page' : 'false'));
    const at = order.findIndex((p) => p.id === id), page = order[at], hint = tabHint(id);
    if (!page) return;
    wrap.querySelector('.dsh-top h2').innerHTML = page.title;
    const p = wrap.querySelector('.dsh-top p'); p.textContent = hint ? t(hint) : ''; p.hidden = !hint;
    // השאלות של העמוד הזה, עם הצעדים לתשובה. נשאר סגור עד שמבקשים
    const ask = wrap.querySelector('.dsh-ask'), body = pageGuide(id);
    if (ask.dataset.of !== id) { ask.dataset.of = id; ask.open = false; ask.lastElementChild.innerHTML = body; ask.hidden = !body; }
    pick.querySelector('b').innerHTML = page.title;
    pick.querySelector('small').innerHTML = `${t('עמוד בתפריט')} <bdi dir="ltr">${at + 1}/${order.length}</bdi>`;
  };
}

// הרבה מסננים: מוצגים הראשונים ואלה שבשימוש, והשאר נפתחים בלחיצה
function foldFilters(bar) {
  const extra = bar ? [...bar.querySelectorAll(':scope > label, :scope > select')].slice(bar.matches('.mn-bar') ? FEW : 1) : [];
  if (extra.length < 2) return;
  extra.forEach((l) => l.classList.add('mn-extra'));
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'mn-more'; b.setAttribute('aria-expanded', 'false'); b.textContent = t('עוד מסננים');
  b.addEventListener('click', () => { const on = bar.classList.toggle('is-all'); b.setAttribute('aria-expanded', String(on)); b.textContent = t(on ? 'פחות מסננים' : 'עוד מסננים'); });
  extra.at(-1).after(b);
}

// בעמוד הראשון: המשפט הראשון של ההסבר על המחקר, ולחיצה פותחת את כולו
function aboutTeaser(page) {
  const btn = document.querySelector('.about-btn'), text = document.querySelector('.about-dialog .about-study p')?.textContent;
  if (!page || !btn || !text) return;
  const e = document.createElement('button');
  e.type = 'button'; e.className = 'dsh-about'; e.setAttribute('data-i18n-skip', '');
  e.innerHTML = '<span></span><b></b>';
  e.firstChild.textContent = text; e.lastChild.textContent = btn.textContent;
  e.addEventListener('click', () => btn.click());
  page.prepend(e);
}

// כרטיס מדד: שם, מספר גדול, עמודות קטנות לאורך השנים, ומשפט שמשווה את שתי המדידות האחרונות.
// partial: התקופה האחרונה עוד נמשכת. היא מוצגת מקווקוות ולא נכנסת להשוואה, כדי שלא תיראה כמו ירידה.
// sub: שורת הסבר ליד המספר (למשל על איזו תקופה הוא מדבר)
export function kpiCard(label, value, { series = [], years = [], sub = '', partial = false } = {}) {
  const unit = /%\s*(<|$)/.test(String(value)) ? '%' : '', f = (v) => `${v.toLocaleString('en', { maximumFractionDigits: 1 })}${unit}`;
  const points = series.map((v, i) => ({ v, year: years[i], part: partial && i === series.length - 1 })).map((x) => ({ ...x, v: x.v ?? null }));
  const known = points.filter((x) => x.v !== null), full = known.filter((x) => !x.part);
  let chart = '', note = '';
  if (known.length > 1) {
    const max = Math.max(...known.map((x) => x.v)) || 1, last = full.at(-1), prev = full.at(-2);
    const text = (x) => `<b><bdi dir="ltr">${x.year}</bdi>:</b> <bdi dir="ltr">${f(x.v)}</bdi>${x.part ? ` · ${t('עדיין נמשכת')}` : ''}`;
    const d = last && prev ? last.v - prev.v : 0;
    note = last && prev ? `<span>${text(last)}</span> <span><em><bdi dir="ltr">${d > 0 ? '▲' : d < 0 ? '▼' : '='} ${d ? f(Math.abs(d)) : ''}</bdi></em> ${t('לעומת')} <bdi dir="ltr">${prev.year}</bdi></span>` : text(known.at(-1));
    chart = `<div class="kp-chart" dir="ltr" aria-hidden="true"><div class="kp-bars">${points.map((x) => (x.v === null ? '<i class="is-none"></i>' : `<i class="${x.part ? 'is-part' : x === last ? 'is-last' : ''}" data-kp="${text(x).replace(/"/g, '&quot;')}"><u style="height:${Math.max(4, (100 * x.v) / max)}%"></u></i>`)).join('')}</div><div class="kp-ends"><span>${points[0].year}</span><span>${points.at(-1).year}</span></div></div>`;
  }
  return `<div class="db-kpi${chart ? '' : ' is-plain'}"><span class="kp-name">${label}</span><div class="kp-val"><b>${value}</b>${sub ? `<small>${sub}</small>` : ''}</div>${chart}${note ? `<p class="kp-note">${note}</p>` : ''}</div>`;
}
// מעבר או נגיעה בעמודה קטנה: השורה שמתחת מציגה את הערך של אותה שנה
const kpRead = (e) => {
  const bar = e.target.closest?.('[data-kp]'), card = e.target.closest?.('.db-kpi');
  document.querySelectorAll('.kp-note[data-was]').forEach((n) => { if (!bar || n.parentElement !== card) { n.innerHTML = n.dataset.was; delete n.dataset.was; } });
  const note = bar && card.querySelector('.kp-note'); if (!note) return;
  note.dataset.was ??= note.innerHTML; note.innerHTML = bar.dataset.kp;
};
['pointerover', 'pointerdown'].forEach((k) => document.addEventListener(k, kpRead));

// טבלת בדיקות פשוטה לעמוד "איכות נתונים"
export const checks = (rows) => `<table class="dsh-checks"><tbody>${rows.map(([label, value, note = '']) => `<tr><th>${label}</th><td>${value}</td><td>${note}</td></tr>`).join('')}</tbody></table>`;
