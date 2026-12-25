// שפות הממשק: עברית (ברירת מחדל), אנגלית וערבית.
// הקוד וההגדרות כתובים בעברית; כאן מתרגמים את מה שמוצג על המסך לפי המילון (i18n-dict.js).
// להוספת טקסט חדש: שורה אחת במילון "עברית|English|العربية". שורה שמתחילה ב-~ היא קטע מתוך משפט שמשתנה.
// ערכים מתוך הנתונים עצמם (תוכן שדות) לא מתורגמים.
import { DICT } from './i18n-dict.js';

const LANGS = { he: 'עברית', en: 'English', ar: 'العربية' };
const param = new URLSearchParams(location.search).get('lang');
if (LANGS[param]) { try { localStorage.setItem('rh.lang', param); } catch {} }
let saved = null; try { saved = localStorage.getItem('rh.lang'); } catch {}
export const lang = LANGS[param] ? param : LANGS[saved] ? saved : 'he';

const col = lang === 'en' ? 1 : 2;
const exact = new Map(), fragments = [];
if (lang !== 'he') DICT.trim().split('\n').forEach((line) => {
  const frag = line.startsWith('~');
  const p = (frag ? line.slice(1) : line).split('|');
  if (p.length < 3) return;
  // קטע מוחלף רק כשאינו המשך של מילה עברית
  if (frag) fragments.push([p[0], p[col], new RegExp(`(?<![\\u0590-\\u05ff])${p[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\u0590-\\u05ff])`, 'g')]); else exact.set(p[0].trim(), p[col]);
});
fragments.sort((a, b) => b[0].length - a[0].length);
const HEB = /[\u0590-\u05ff]/;

// תרגום מחרוזת: התאמה מלאה, ואם אין – החלפת קטעים ידועים
export function t(s) {
  if (lang === 'he' || typeof s !== 'string' || !HEB.test(s)) return s;
  const key = s.trim().replace(/\s+/g, ' ');
  const hit = exact.get(key);
  if (hit !== undefined) return s.replace(s.trim(), hit);
  let out = s;
  for (const [he, tr, re] of fragments) if (out.includes(he)) out = out.replace(re, () => tr);
  return out;
}

// תאים עם נתונים גולמיים: לא מתרגמים
const SKIP = 'script, style, .rh-rows dd, tbody td, textarea, [data-i18n-skip]';
const ATTRS = ['title', 'placeholder', 'aria-label', 'alt', 'label'];
function translate(node) {
  if (node.nodeType === 3) {
    if (node.parentElement?.closest(SKIP)) return;
    const v = t(node.nodeValue);
    if (v !== node.nodeValue) node.nodeValue = v;
    return;
  }
  if (node.nodeType !== 1 || node.matches('script, style')) return;
  ATTRS.forEach((a) => { const v = node.getAttribute(a); if (v && HEB.test(v)) { const n = t(v); if (n !== v) node.setAttribute(a, n); } });
  node.childNodes.forEach(translate);
}

// בורר השפה בכותרת האתר: כפתור גלובוס שפותח רשימה. ה-tooltip ושמות השפות כתובים בכל שפה בכתב שלה,
// כדי שגם מי שלא קורא את שפת הממשק יזהה איפה מחליפים.
const GLOBE = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/></svg>';
const TITLE = 'שפה · Language · اللغة';
export function languageSwitcher() {
  const box = document.createElement('div');
  box.className = 'lang-switch'; box.dir = 'ltr'; box.dataset.i18nSkip = '';
  box.innerHTML = `<button type="button" class="lang-btn" title="${TITLE}" aria-label="${TITLE}" aria-haspopup="true" aria-expanded="false">${GLOBE}<i aria-hidden="true"></i></button><div class="lang-menu" role="menu" hidden></div>`;
  const button = box.querySelector('.lang-btn'), menu = box.querySelector('.lang-menu');
  const show = (open) => { menu.hidden = !open; button.setAttribute('aria-expanded', String(open)); };
  Object.entries(LANGS).forEach(([v, name]) => {
    const b = document.createElement('button');
    b.type = 'button'; b.lang = v; b.textContent = name; b.dir = v === 'en' ? 'ltr' : 'rtl';
    b.setAttribute('role', 'menuitemradio'); b.setAttribute('aria-checked', String(v === lang));
    b.addEventListener('click', () => {
      if (v === lang) return show(false);
      try { localStorage.setItem('rh.lang', v); } catch {}
      const u = new URL(location.href); u.searchParams.set('lang', v); location.replace(u);
    });
    menu.appendChild(b);
  });
  button.addEventListener('click', () => show(menu.hidden));
  document.addEventListener('click', (e) => { if (!e.composedPath().includes(box)) show(false); });
  box.addEventListener('keydown', (e) => { if (e.key === 'Escape') { show(false); button.focus(); } });
  return box;
}

if (lang !== 'he') {
  const root = document.documentElement;
  root.lang = lang; root.dir = lang === 'en' ? 'ltr' : 'rtl';
  document.title = t(document.title);
  translate(document.body);
  new MutationObserver((list) => list.forEach((m) => {
    if (m.type === 'childList') m.addedNodes.forEach(translate);
    else if (m.type === 'characterData') translate(m.target);
    else { const v = m.target.getAttribute(m.attributeName); if (v && HEB.test(v)) { const n = t(v); if (n !== v) m.target.setAttribute(m.attributeName, n); } }
  })).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  const alert0 = window.alert.bind(window), confirm0 = window.confirm.bind(window), prompt0 = window.prompt.bind(window);
  window.alert = (m) => alert0(t(m)); window.confirm = (m) => confirm0(t(m)); window.prompt = (m, d) => prompt0(t(m), d);
}
