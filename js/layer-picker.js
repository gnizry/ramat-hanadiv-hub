// בחירת שכבה עם חיפוש. ה-<select> המקורי נשאר (מוסתר) ומחזיק את הערך, כך ששאר הקוד לא משתנה.
import { t } from './i18n.js';

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

export function searchableSelect(select) {
  const box = el('div', 'lp'), button = el('button', 'lp-btn'), label = el('span'), menu = el('div', 'lp-menu'), search = el('input', 'lp-search'), list = el('div', 'lp-list'), empty = el('div', 'lp-empty', t('לא נמצאו שכבות'));
  button.type = 'button'; button.setAttribute('aria-expanded', 'false'); button.append(label);
  search.type = 'search'; search.placeholder = t('חיפוש שכבה…'); search.setAttribute('aria-label', t('חיפוש שכבה…'));
  menu.hidden = true; empty.hidden = true; menu.append(search, list, empty);
  select.classList.add('lp-native'); select.tabIndex = -1;
  select.after(box); box.append(button, menu);
  const show = () => { const o = select.selectedOptions[0]; label.textContent = o ? o.textContent : ''; button.classList.toggle('is-empty', !select.value); };
  const open = (on) => { menu.hidden = !on; button.setAttribute('aria-expanded', on); };
  const pick = (value) => { select.value = value; open(false); show(); button.focus(); select.dispatchEvent(new Event('change', { bubbles: true })); };
  const item = (o, group) => {
    const b = el('button', 'lp-item', o.textContent); b.type = 'button';
    b.dataset.s = `${o.textContent} ${group}`.toLowerCase();
    b.setAttribute('aria-selected', o.value === select.value);
    b.addEventListener('click', () => pick(o.value));
    return b;
  };
  // הרשימה נבנית בכל פתיחה, כדי לשקף שכבות שנדלקו או נוספו
  function build() {
    list.textContent = '';
    for (const node of select.children) {
      if (node.tagName === 'OPTGROUP') {
        const g = el('div', 'lp-group'); g.append(el('b', '', node.label), ...[...node.children].map((o) => item(o, node.label)));
        list.append(g);
      } else if (node.value || select.dataset.optional != null) list.append(item(node, ''));
    }
  }
  function filter() {
    const s = search.value.trim().toLowerCase();
    list.querySelectorAll('.lp-item').forEach((b) => { b.hidden = !!s && !b.dataset.s.includes(s); });
    list.querySelectorAll('.lp-group').forEach((g) => { g.hidden = !g.querySelector('.lp-item:not([hidden])'); });
    empty.hidden = !!list.querySelector('.lp-item:not([hidden])');
  }
  button.addEventListener('click', () => {
    if (!menu.hidden) return open(false);
    select.closest('.an-panel')?.querySelectorAll('.lp-menu').forEach((m) => { m.hidden = true; m.previousElementSibling.setAttribute('aria-expanded', 'false'); });
    build(); search.value = ''; filter(); open(true);
    search.focus({ preventScroll: true });
    menu.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  });
  search.addEventListener('input', filter);
  box.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !menu.hidden) { e.stopPropagation(); open(false); button.focus(); }
    if (e.key === 'Enter' && e.target === search) { e.preventDefault(); list.querySelector('.lp-item:not([hidden])')?.click(); }
  });
  select.addEventListener('change', show);
  show();
}
