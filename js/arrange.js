// "סידור תרשימים" בגלריות: גרירה או חצים לשינוי הסדר, שלושה רוחבים, ואיפוס. נשמר בדפדפן של המשתמש.
import { lang, t } from './i18n.js';

const SPANS = [4, 6, 8, 12]; // מתוך 12 עמודות

export function arrange(page) {
  const key = `rh.layout.${location.pathname.split('/').pop()}${location.search}`;
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(key)) || {}; } catch { /* מתחילים מחדש */ }
  const store = () => { try { localStorage.setItem(key, JSON.stringify(saved)); } catch { /* מצב פרטי */ } };
  let editing = false, dragged = null;

  const bar = document.createElement('div');
  bar.className = 'ar-bar';
  bar.innerHTML = `<button type="button" class="db-btn" data-ar="edit" aria-pressed="false">${t('סידור תרשימים')}</button><button type="button" class="db-btn" data-ar="reset" hidden>${t('חזרה לפריסה המקורית')}</button><span role="status"></span>`;
  const say = (text) => { bar.querySelector('[role="status"]').textContent = text; };

  // כרטיס מזוהה לפי הכותרת שלו, כי הסינון יכול להוסיף ולהסתיר כרטיסים
  const idOf = (card) => `${lang}:${card.querySelector('h2, h3')?.textContent.trim() || ''}`;
  const cards = () => [...page.querySelectorAll('.db-card')].filter((c) => !c.parentElement.closest('.db-card'));
  const container = () => cards()[0]?.closest('.db-grid')?.parentElement || cards()[0]?.parentElement;
  const holder = () => page.querySelector('.ar-grid');

  function apply() {
    let grid = holder();
    if (!grid) {
      const list = cards();
      if (!list.length) return;
      const host = container();
      // הרוחב ההתחלתי נשאר כמו בפריסה המקורית
      const full = host.clientWidth || 1;
      const widths = list.map((c) => (c.offsetWidth && c.offsetWidth < full * 0.42 ? 4 : c.offsetWidth && c.offsetWidth < full * 0.75 ? 6 : 12));
      grid = document.createElement('div');
      grid.className = 'ar-grid';
      list[0].closest('.db-grid') ? list[0].closest('.db-grid').before(grid) : list[0].before(grid);
      const wrappers = new Set(list.map((c) => c.parentElement));
      list.forEach((c, i) => { c.dataset.arId = idOf(c); c.dataset.arBase = widths[i]; c.dataset.arAt = i; grid.append(c); });
      wrappers.forEach((w) => { if (w.classList.contains('db-grid') && !w.children.length) w.remove(); });
    }
    const list = [...grid.children];
    const pos = (c) => { const i = saved.order?.indexOf(c.dataset.arId) ?? -1; return i < 0 ? 1000 + Number(c.dataset.arAt) : i; };
    [...list].sort((a, b) => pos(a) - pos(b)).forEach((c, i) => { if (grid.children[i] !== c) grid.insertBefore(c, grid.children[i] || null); });
    list.forEach((c) => { c.style.setProperty('--ar-span', saved.span?.[c.dataset.arId] || c.dataset.arBase); tools(c); });
    bar.querySelector('[data-ar="reset"]').hidden = !(saved.order || saved.span);
  }

  function tools(card) {
    let box = card.querySelector(':scope > .ar-tools');
    if (!editing) { box?.remove(); card.draggable = false; return; }
    card.draggable = true;
    if (box) return;
    box = document.createElement('div');
    box.className = 'ar-tools';
    box.innerHTML = [['prev', '↑', 'להזיז קודם'], ['next', '↓', 'להזיז אחר כך'], ['small', '−', 'להקטין'], ['big', '+', 'להגדיל']].map(([a, s, label]) => `<button type="button" data-ar="${a}" aria-label="${t(label)}" title="${t(label)}">${s}</button>`).join('');
    card.prepend(box);
  }

  const remember = () => { saved.order = [...holder().children].map((c) => c.dataset.arId); store(); bar.querySelector('[data-ar="reset"]').hidden = false; };
  const move = (card, before) => { holder().insertBefore(card, before); remember(); };

  page.addEventListener('click', (e) => {
    const b = e.target.closest('[data-ar]');
    if (!b) return;
    e.stopPropagation();
    const a = b.dataset.ar, card = b.closest('.db-card');
    if (a === 'edit') {
      editing = !editing;
      b.setAttribute('aria-pressed', editing); b.textContent = t(editing ? 'סיום הסידור' : 'סידור תרשימים');
      page.classList.toggle('ar-editing', editing);
      say(editing ? t('גוררים כרטיס, או משתמשים בכפתורים שעליו.') : '');
      return apply();
    }
    if (a === 'reset') {
      saved = {};
      store();
      // מחזירים לסדר שבו הדף נבנה
      const grid = holder();
      [...grid.children].sort((x, y) => x.dataset.arAt - y.dataset.arAt).forEach((c) => grid.append(c));
      say(t('הפריסה המקורית חזרה.'));
      return apply();
    }
    if (a === 'prev' && card.previousElementSibling) move(card, card.previousElementSibling);
    else if (a === 'next' && card.nextElementSibling) move(card, card.nextElementSibling.nextElementSibling);
    else if (a === 'small' || a === 'big') {
      const now = Number(saved.span?.[card.dataset.arId] || card.dataset.arBase);
      const i = Math.max(0, Math.min(SPANS.length - 1, SPANS.indexOf(now) + (a === 'big' ? 1 : -1)));
      saved.span = { ...saved.span, [card.dataset.arId]: SPANS[i] };
      store(); apply();
    }
    b.focus();
  });
  page.addEventListener('dragstart', (e) => { if (!editing) return; dragged = e.target.closest('.db-card'); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', ''); dragged.classList.add('is-dragged'); });
  page.addEventListener('dragover', (e) => {
    const over = dragged && e.target.closest('.db-card');
    if (!over || over === dragged) return;
    e.preventDefault();
    const after = dragged.compareDocumentPosition(over) & Node.DOCUMENT_POSITION_FOLLOWING;
    holder().insertBefore(dragged, after ? over.nextElementSibling : over);
  });
  page.addEventListener('drop', (e) => e.preventDefault());
  page.addEventListener('dragend', () => { if (!dragged) return; dragged.classList.remove('is-dragged'); dragged = null; remember(); });

  // הגלריה נבנית מחדש בכל סינון, ואז מחילים שוב את הסידור
  const watch = new MutationObserver(run);
  function run() {
    watch.disconnect();
    if (page.offsetParent) {
      if (cards().length > 1) { apply(); if (!bar.isConnected) page.prepend(bar); } else bar.remove();
    }
    watch.observe(page, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
  }
  watch.observe(page.parentElement || page, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
  run();
}
