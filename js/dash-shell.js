// מעטפת משותפת לניתוחי נתונים: לשונית לכל שאלה, שורת סינון קבועה, ופס מדדים עם גרף זעיר לכל מדד.
import { t } from './i18n.js';
import { arrange } from './arrange.js';
import { tabHint } from './app-help.js';

// pages: [{ id, title, icon, nodes: [אלמנטים קיימים שעוברים לעמוד] }]. מחזיר פונקציה שמציגה עמוד
export function shell(host, pages, { bar = null, onNav }) {
  const wrap = document.createElement('div');
  wrap.className = 'dsh';
  wrap.innerHTML = `<nav class="dsh-nav" aria-label="עמודי הניתוח">${pages.map((p) => { const inner = `<calcite-icon icon="${p.icon}" scale="s" aria-hidden="true"></calcite-icon><span>${p.title}</span>`; return p.href ? `<a href="${p.href}">${inner}</a>` : `<button type="button" data-page="${p.id}">${inner}</button>`; }).join('')}</nav><div class="dsh-main"></div>`;
  const main = wrap.querySelector('.dsh-main');
  if (bar) { bar.classList.add('dsh-bar'); main.append(bar); }
  pages.filter((p) => !p.href).forEach((p) => {
    const s = document.createElement('section');
    s.className = 'dsh-page'; s.dataset.pageBody = p.id; s.hidden = true;
    s.append(...p.nodes.filter(Boolean));
    main.append(s);
    if (p.id === 'gallery' || p.id === 'info') arrange(s);
    // שורה אחת בראש הלשונית: מה רואים כאן ומה אפשר לעשות
    const hint = tabHint(p.id);
    if (hint) { const e = document.createElement('p'); e.className = 'dsh-hint'; e.textContent = t(hint); s.prepend(e); }
  });
  host.append(wrap);
  // שורת הסינון נשארת קפואה מתחת ללשוניות בזמן גלילה, כדי לראות מה מסונן ולהמשיך לסנן
  if (bar) {
    const nav = wrap.querySelector('.dsh-nav');
    const place = () => wrap.style.setProperty('--dsh-nav-h', `${nav.offsetHeight}px`);
    new ResizeObserver(place).observe(nav);
    addEventListener('scroll', () => bar.classList.toggle('is-stuck', scrollY > 0 && bar.getBoundingClientRect().top <= parseFloat(getComputedStyle(bar).top) + 1), { passive: true });
  }
  wrap.querySelector('.dsh-nav').addEventListener('click', (e) => { const b = e.target.closest('[data-page]'); if (b) onNav(b.dataset.page); });
  return (id) => {
    main.querySelectorAll('.dsh-page').forEach((s) => { s.hidden = s.dataset.pageBody !== id; });
    wrap.querySelectorAll('[data-page]').forEach((b) => {
      const on = b.dataset.page === id;
      b.setAttribute('aria-current', on ? 'page' : 'false');
      if (on && b.parentNode.scrollWidth > b.parentNode.clientWidth) b.scrollIntoView({ block: 'nearest', inline: 'center' });
    });
  };
}

// תא בפס המדדים: ערך, גרף זעיר לאורך השנים, והפער בין שתי נקודות המדידה האחרונות
export function kpiCard(label, value, { series = [], years = [], sub = '' } = {}) {
  const known = series.map((v, i) => [v, years[i]]).filter(([v]) => v !== null && v !== undefined);
  let spark = '', change = '';
  if (known.length > 1) {
    const max = Math.max(...known.map(([v]) => v), 1);
    const pts = series.map((v, i) => (v === null || v === undefined ? null : `${(100 * i) / (series.length - 1)},${26 - (22 * v) / max}`)).filter(Boolean);
    spark = `<svg viewBox="-3 0 106 28" preserveAspectRatio="none" direction="ltr" aria-hidden="true"><polyline points="${pts.join(' ')}"/></svg>`;
    const [[prev, py], [now, ny]] = known.slice(-2);
    const d = now - prev;
    change = `<em class="${d >= 0 ? 'is-up' : 'is-down'}"><bdi dir="ltr">${d > 0 ? '+' : ''}${d.toLocaleString('en', { maximumFractionDigits: 1 })}</bdi> <span><bdi dir="ltr">${py} → ${ny}</bdi></span></em>`;
  }
  return `<div class="db-kpi"><span>${label}</span><b>${value}</b>${spark}${change}${sub ? `<small>${sub}</small>` : ''}</div>`;
}

// טבלת בדיקות פשוטה לעמוד "איכות נתונים"
export const checks = (rows) => `<table class="dsh-checks"><tbody>${rows.map(([label, value, note = '']) => `<tr><th>${label}</th><td>${value}</td><td>${note}</td></tr>`).join('')}</tbody></table>`;
