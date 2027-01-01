import { t } from './i18n.js';
import { layerKey } from './config.js';
import { altQuery } from './keyboard.js';

// פאנל השכבות. שלוש לשוניות, וכל אחת מציגה דבר אחד:
//   "מפות מוכנות" – סטים לבחירה. ראשונה ונפתחת בביקור הראשון. "כל השכבות" – קטגוריות מתקפלות וחיפוש. "על המפה" – רק מה שדולק.
// השורה של כל שכבה שקטה (סימון, דוגמית, שם, מידע). הכלים שלה נפתחים בלחיצה על ⋯, ורק לשכבה אחת בכל פעם.
// onToggle(layerConfig, isOn) נקרא בכל שינוי מתג.
export function buildSidebar(root, categories, { onToggle, onGroup, onOptions, onInfo, onRemove, onReorder, onPreset, onAction, initialOn = new Set() }) {
  root.innerHTML = `
    <div class="sb-tabs" role="tablist">
      <button type="button" role="tab" data-tab="maps">מפות מוכנות</button>
      <button type="button" role="tab" data-tab="all">כל השכבות</button>
      <button type="button" role="tab" data-tab="on"><span>על המפה</span><b data-i18n-skip hidden></b></button>
    </div>
    <div class="sb-search">
      <input type="search" id="layer-search" placeholder="חיפוש שכבות…" aria-label="חיפוש שכבות" autocomplete="off">
    </div>
    <div class="sb-onbar"><p hidden><small>מפה מוכנה</small> <b data-preset-name></b></p></div>
    <div class="sb-maps"><p class="sb-lead"><b>מה תרצו לראות?</b> <span>בוחרים נושא, והשכבות המתאימות נדלקות לבד.</span></p></div>
    <div class="sb-list" id="sb-list"></div>
    <p class="sb-empty" id="sb-empty" hidden></p>`;
  const list = root.querySelector('#sb-list'), empty = root.querySelector('#sb-empty'), search = root.querySelector('#layer-search');
  const inputs = new Map(); // layerKey -> checkbox
  const clearBtn = document.querySelector('#clear-layers'); // "כבה הכול" שייך ללשונית "על המפה"
  if (clearBtn) root.querySelector('.sb-onbar').append(clearBtn);

  // --- לשוניות ---
  let presetCat = ''; // הקטגוריה של המפה המוכנה שנבחרה: ראשונה ב"על המפה"
  // מי שמגיע בפעם הראשונה רואה את המפות המוכנות. אחר כך נשמרת הלשונית האחרונה שנבחרה
  const LAST = 'rh.layers-tab';
  let tab = 'maps'; try { if (localStorage.getItem(LAST) === 'all') tab = 'all'; } catch {}
  let openCat = ''; // הקטגוריה הפתוחה ב"כל השכבות": אחת בכל פעם, כדי שהרשימה תישאר קצרה
  const cats = () => [...list.querySelectorAll('details.cat')];
  const scroller = () => (getComputedStyle(list).overflowY === 'visible' ? root : list);
  function layout() {
    root.dataset.tab = tab;
    root.querySelectorAll('.sb-tabs button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === tab)));
    const q = !!search.value.trim();
    cats().forEach((d) => {
      d.style.order = d.dataset.cat === presetCat ? -1 : '';
      if (tab === 'on') { d.open = true; d.hidden = !d.querySelector('li.is-on, li.was-on'); } else { d.hidden = q && !d.querySelector('li:not(.lg):not(.tbl-item):not([hidden])'); d.open = q ? !d.hidden : d.dataset.cat === openCat; }
    });
    const none = tab !== 'maps' && cats().every((d) => d.hidden);
    empty.hidden = !none;
    if (none) empty.textContent = tab === 'on' ? 'אין שכבות דולקות. מסמנים שכבות בלשונית "כל השכבות", או בוחרים מפה מוכנה.' : 'לא נמצאו שכבות מתאימות';
  }
  function setTab(next) {
    if (tab !== next) { list.querySelectorAll('.was-on').forEach((li) => li.classList.remove('was-on')); closeTools(); }
    tab = next; layout(); scroller().scrollTop = 0;
  }
  root.querySelectorAll('.sb-tabs button').forEach((b) => b.addEventListener('click', () => { setTab(b.dataset.tab); if (b.dataset.tab !== 'on') try { localStorage.setItem(LAST, b.dataset.tab); } catch {} }));
  // פתיחת קטגוריה סוגרת את הקודמת. הכותרת שנלחצה נשארת מתחת לסמן, כדי לא לאבד את המקום
  function toggleCat(d) {
    const box = scroller(), before = d.getBoundingClientRect().top;
    openCat = d.open ? '' : d.dataset.cat;
    cats().forEach((x) => { if (x !== d) x.open = false; });
    d.open = !d.open;
    box.scrollTop += d.getBoundingClientRect().top - before;
    if (!d.open) return;
    const over = d.getBoundingClientRect().bottom - box.getBoundingClientRect().bottom, room = d.getBoundingClientRect().top - box.getBoundingClientRect().top - (box === root ? 46 : 0);
    if (over > 0 && room > 0) box.scrollTo({ top: box.scrollTop + Math.min(over, room), behavior: 'smooth' });
  }

  // --- מפות מוכנות: אריח לכל קטגוריה, ואחריהם המפות הנושאיות (cat.maps) ---
  const maps = root.querySelector('.sb-maps');
  const mapTile = (cat, sub) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'map-tile'; b.dataset.cat = cat.id; if (sub) b.dataset.sub = sub.title;
    b.setAttribute('aria-pressed', 'false');
    if (sub) b.innerHTML = '<span></span>';
    else { b.classList.add('has-img'); b.innerHTML = `<img src="assets/maps/${cat.id}.webp" alt="" width="320" height="179" loading="lazy"><span></span><small></small>`; b.querySelector('small').textContent = cat.mapText || cat.description || ''; }
    b.querySelector('span').textContent = (sub || cat).title;
    b.addEventListener('click', () => onPreset?.(cat, sub));
    return b;
  };
  const tileBox = (...tiles) => { const g = document.createElement('div'); g.className = 'map-tiles'; g.append(...tiles); return g; };
  maps.append(tileBox(...[...categories].sort((x, y) => !!y.quick - !!x.quick).map((cat) => mapTile(cat))));
  categories.filter((cat) => cat.maps).forEach((cat) => {
    const h = document.createElement('h3'); h.dataset.maps = cat.id; h.textContent = cat.title;
    maps.append(h, tileBox(...cat.maps.map((m) => mapTile(cat, m))));
  });

  // --- כלי השכבה (⋯): נפתחים מתחת לשורה, לשכבה אחת בכל פעם ---
  // פריטי הטבלאות המקושרות יושבים ברשימה אחרי השכבה, ומוצגים רק כשהכלים שלה פתוחים
  function tablesOf(li) { const out = []; for (let n = li.nextElementSibling; n?.classList.contains('tbl-item'); n = n.nextElementSibling) out.push(n); return out; }
  function openTools(li, open) {
    if (open) closeTools(li);
    li.classList.toggle('is-open', open);
    li.querySelector(':scope > .lyr-tools').hidden = !open;
    li.querySelector(':scope > .more-btn').setAttribute('aria-expanded', String(open));
    tablesOf(li).forEach((n) => n.classList.toggle('is-shown', open));
  }
  function closeTools(except) { list.querySelectorAll('li.is-open').forEach((li) => { if (li !== except) openTools(li, false); }); }
  // בתוך הכלים פתוח רק אזור אחד: סינון או עיצוב
  function panelToggle(li, btn, panel, build) {
    btn.setAttribute('aria-expanded', 'false');
    btn.addEventListener('click', () => {
      const open = panel.hidden;
      li.querySelectorAll('.lyr-acts [aria-expanded="true"]').forEach((b) => b !== btn && b.click());
      panel.hidden = !open; btn.setAttribute('aria-expanded', String(open));
      if (open && !panel.dataset.built) { panel.dataset.built = '1'; build(panel); }
    });
  }

  // --- קבוצות שכבות (כמו במפה מהאונליין): לכל קבוצה תיבת סימון משלה, ואפשר לקפל ---
  let groupDefs = new Map();
  // האם כל הקבוצות שמעל השכבה דולקות
  const groupsOnLi = (li) => { for (let g = li.parentElement.closest('li.lg'); g; g = g.parentElement.closest('li.lg')) if (!g.dataset.bundle && !g.querySelector('.lg-head input').checked) return false; return true; };

  // --- שכבות שהולכות יחד (cat.groups ב-config): מתג לקבוצה כולה, ומתג לכל שכבה בתוכה ---
  const foldGroup = (li, open) => { const ul = li.querySelector('ul'), tg = li.querySelector('.lg-tg'); ul.hidden = !open; tg.setAttribute('aria-expanded', String(open)); };
  // מתג הקבוצה משקף את השכבות שבתוכה: כולן, חלקן או אף אחת
  function syncBundle(li) {
    const bundle = li.parentElement?.closest('li.lg[data-bundle]'); if (!bundle) return;
    const all = [...bundle.querySelectorAll('.lg__layers input[role="switch"]')], n = all.filter((x) => x.checked).length;
    const head = bundle.querySelector('.lg-in');
    head.checked = n > 0 && n === all.length; head.indeterminate = n > 0 && n < all.length;
    bundle.querySelector('.lg-n').textContent = n ? `${n}/${all.length}` : String(all.length);
  }
  function addBundle(d, cat, group) {
    const members = group.layers.map((title) => [...inputs.values()].find((e) => e.cat === d && e.layer.title === title)).filter(Boolean);
    if (members.length < 2) return;
    const li = document.createElement('li');
    li.className = 'lg'; li.dataset.bundle = '1'; li.dataset.title = group.title;
    li.innerHTML = `<div class="lg-head"><button type="button" class="lg-tg" aria-label="קיפול הקבוצה"></button>
      <label class="switch"><input type="checkbox" role="switch" class="lg-in"><span class="switch__track" aria-hidden="true"></span><span class="switch__label"></span></label><span class="lg-n" data-i18n-skip></span></div><ul class="cat__layers lg__layers"></ul>`;
    li.querySelector('.switch__label').textContent = group.title;
    members[0].li.before(li);
    members.forEach((e) => li.querySelector('ul').appendChild(e.li));
    const head = li.querySelector('.lg-in');
    head.addEventListener('change', () => {
      members.forEach((e) => { e.input.checked = head.checked; });
      if (head.checked) foldGroup(li, true);
      syncBundle(members[0].li); updateCount(d);
      onGroup?.(members.map((e) => e.layer), head.checked, cat);
    });
    li.querySelectorAll('.lg-tg, .lg-n').forEach((b) => b.addEventListener('click', () => foldGroup(li, li.querySelector('ul').hidden)));
    foldGroup(li, members.some((e) => e.input.checked));
    syncBundle(members[0].li);
  }
  function groupList(d, cat, id) {
    const found = d.querySelector(`ul[data-lg="${id}"]`), def = groupDefs.get(id);
    if (found || !def) return found;
    const host = (def.parent && groupList(d, cat, def.parent)) || d.querySelector('.cat__layers');
    const li = document.createElement('li');
    li.className = 'lg'; li.dataset.title = def.title;
    li.innerHTML = `<div class="lg-head"><button type="button" class="lg-tg" aria-expanded="true" aria-label="קיפול הקבוצה"></button>
      <label class="switch"><input type="checkbox" role="switch" class="lg-in"><span class="switch__track" aria-hidden="true"></span><span class="switch__label" data-i18n-skip></span></label></div><ul class="cat__layers lg__layers" data-lg="${id}"></ul>`;
    li.querySelector('.switch__label').textContent = def.title;
    if (def.exclusive) li.dataset.exclusive = '1';
    const input = li.querySelector('input'), ul = li.querySelector('ul'), tg = li.querySelector('.lg-tg');
    input.checked = def.visible;
    tg.addEventListener('click', () => { ul.hidden = !ul.hidden; tg.setAttribute('aria-expanded', String(!ul.hidden)); });
    input.addEventListener('change', () => {
      if (input.checked) alone(li);
      inputs.forEach((e) => { if (li.contains(e.li)) onToggle(e.layer, e.input.checked && groupsOnLi(e.li), cat); });
    });
    host.appendChild(li);
    return ul;
  }
  // בקבוצה שבה רק פריט אחד דולק בכל פעם: מכבים את השאר
  function alone(li) {
    if (!li.parentElement.closest('li.lg')?.dataset.exclusive) return;
    [...li.parentElement.children].filter((x) => x !== li).forEach((x) => { const other = x.querySelector('input'); if (other?.checked) { other.checked = false; other.dispatchEvent(new Event('change')); } });
  }

  function addCat(cat) {
    const d = document.createElement('details');
    d.className = 'cat';
    d.dataset.cat = cat.id;
    d.innerHTML = `
      <summary>
        <calcite-icon icon="${cat.icon}" scale="s" aria-hidden="true"></calcite-icon>
        <span class="cat__title">${cat.title}</span>
        <span class="cat__count" hidden></span>
      </summary>
      <ul class="cat__layers"></ul>`;
    const ul = d.querySelector('ul');
    d.querySelector('summary').addEventListener('click', (e) => { e.preventDefault(); if (tab === 'all') toggleCat(d); });
    const bar = document.createElement('div'); bar.className = 'preset';
    if (cat.maps) { // המפות הנושאיות עצמן נמצאות בלשונית "מפות מוכנות"
      bar.innerHTML = '<button type="button" class="preset__maps ext">מפות מוכנות בנושא הזה</button>';
      bar.firstChild.addEventListener('click', () => { setTab('maps'); maps.querySelector(`h3[data-maps="${cat.id}"]`).scrollIntoView({ block: 'start' }); });
    }
    if (cat.preset?.pdf) bar.insertAdjacentHTML('beforeend', `<a class="preset__pdf" href="${cat.preset.pdf}" target="_blank" rel="noopener">מפה להדפסה (PDF)</a>`);
    if (bar.childElementCount) ul.before(bar);
    const addLi = (layer) => {
      const key = layerKey(layer);
      const li = document.createElement('li');
      li.dataset.title = layer.title;
      const id = `sw-${key.replace(/\W/g, '')}`;
      li.innerHTML = `
        <label class="switch" for="${id}">
          <input type="checkbox" id="${id}" role="switch">
          <span class="switch__track" aria-hidden="true"></span>
          <span class="lyr-sw" aria-hidden="true"></span>
          <span class="switch__label"></span>
          <span class="switch__status" aria-live="polite"></span>
        </label>
        <button type="button" class="more-btn" aria-label="כלים לשכבה" aria-expanded="false" title="טבלה, סינון, עיצוב ועוד"><i></i></button>
        <div class="lyr-tools" hidden><div class="lyr-acts"></div><div class="opts" hidden></div></div>`;
      const acts = li.querySelector('.lyr-acts'), opts = li.querySelector('.opts');
      const act = (name, icon, label, el = document.createElement('button')) => {
        el.dataset.act = name; el.innerHTML = `<calcite-icon icon="${icon}" scale="s" aria-hidden="true"></calcite-icon><span>${label}</span>`;
        if (el.tagName === 'BUTTON') el.type = 'button';
        acts.append(el);
        return el;
      };
      const link = (href) => Object.assign(document.createElement('a'), { href, target: '_blank', rel: 'noopener' });
      act('table', 'table', 'טבלה').addEventListener('click', () => onAction?.(layer, 'table'));
      act('zoom', 'zoom-to-object', 'התמקדות').addEventListener('click', () => onAction?.(layer, 'zoom'));
      const optsBtn = act('style', 'sliders-horizontal', 'עיצוב'); optsBtn.classList.add('opts-btn');
      panelToggle(li, optsBtn, opts, (box) => onOptions?.(layer, box)); // נבנה בפתיחה הראשונה
      if (layer.sourceItemId) { // אורתופוטו: הורדה של קובץ המקור
        const a = act('dl', 'download', 'הורדה', link(`https://www.arcgis.com/sharing/rest/content/items/${layer.sourceItemId}/data`));
        a.title = `הורדת אורתופוטו ${layer.sourceFormat || ''} (zip, ${layer.sourceSize || ''})`;
      } else if (layer.download !== false) act('dl', 'download', 'הורדה', link(`data.html#q=${encodeURIComponent(layer.title)}`));
      const moreBtn = li.querySelector('.more-btn');
      moreBtn.addEventListener('click', () => openTools(li, !li.classList.contains('is-open')));
      // כפתור המטה-דאטה של השכבה
      const info = document.createElement('button');
      info.type = 'button'; info.className = 'info-btn'; info.title = 'מידע על השכבה'; info.setAttribute('aria-label', 'מידע על השכבה'); info.textContent = 'i';
      info.addEventListener('click', () => onInfo?.(layer));
      moreBtn.before(info);
      if (layer.user && cat.id !== 'webmap') { // שכבה שנוספה ע"י המשתמש: ידית גרירה (שינוי סדר) וכפתור הסרה
        const grip = document.createElement('button');
        grip.type = 'button'; grip.className = 'grip-btn'; grip.title = 'גרירה לשינוי סדר'; grip.setAttribute('aria-label', 'גרירה לשינוי סדר'); grip.textContent = '⋮⋮';
        grip.addEventListener('pointerdown', (e) => {
          e.preventDefault(); li.classList.add('is-dragging');
          const move = (ev) => {
            const over = document.elementFromPoint(ev.clientX, ev.clientY)?.closest('li');
            if (!over || over === li || over.parentNode !== ul || !over.querySelector('.grip-btn')) return;
            const r = over.getBoundingClientRect();
            ul.insertBefore(li, ev.clientY < r.top + r.height / 2 ? over : over.nextSibling);
          };
          const up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); li.classList.remove('is-dragging'); onReorder?.(cat.id, [...ul.querySelectorAll('li')].map((x) => x.dataset.key)); };
          addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up);
        });
        li.prepend(grip);
        const rm = document.createElement('button');
        rm.type = 'button'; rm.className = 'rm-btn'; rm.title = 'הסרת השכבה מהרשימה'; rm.setAttribute('aria-label', 'הסרת השכבה'); rm.textContent = '×';
        rm.addEventListener('click', () => { onRemove?.(layer); });
        moreBtn.after(rm);
      }
      if (layer.user && cat.id === 'webmap') {
        const rm = document.createElement('button');
        rm.type = 'button'; rm.className = 'rm-btn'; rm.title = 'הסרת השכבה מהרשימה'; rm.setAttribute('aria-label', 'הסרת השכבה'); rm.textContent = '×';
        rm.addEventListener('click', () => onRemove?.(layer));
        moreBtn.after(rm);
      }
      li.dataset.key = key;
      li.querySelector('.switch__label').textContent = layer.title;
      const input = li.querySelector('input');
      input.checked = initialOn.has(key);
      input.addEventListener('change', () => {
        if (input.checked) alone(li); else openTools(li, false);
        li.classList.toggle('was-on', tab === 'on' && !input.checked); // נשארת ברשימה מעומעמת, כדי שאפשר יהיה להתחרט
        updateCount(d); syncBundle(li);
        onToggle(layer, input.checked && groupsOnLi(li), cat);
      });
      inputs.set(key, { input, li, cat: d, layer });
      ((layer.group && groupList(d, cat, layer.group)) || ul).appendChild(li);
    };
    d._addLi = addLi;
    cat.layers.forEach(addLi);
    (cat.groups || []).forEach((g) => addBundle(d, cat, g));
    list.appendChild(d);
    updateCount(d);
  }
  categories.forEach(addCat);

  function updateCount(d) {
    const n = d.querySelectorAll('input:checked:not(.lg-in)').length;
    const badge = d.querySelector('.cat__count');
    badge.hidden = n === 0;
    badge.textContent = n;
    d.querySelectorAll('li[data-key]:not(.tbl-item)').forEach((li) => li.classList.toggle('is-on', li.querySelector('.switch > input').checked));
    // בקבוצה: מסומנת אם יש בה שכבה דולקת, כדי שתוצג ב"על המפה"
    d.querySelectorAll('li.lg').forEach((li) => li.classList.toggle('is-on', !!li.querySelector('li.is-on, li.was-on')));
    const total = list.querySelectorAll('li.is-on:not(.lg)').length, tabBadge = root.querySelector('[data-tab="on"] b');
    tabBadge.hidden = !total; tabBadge.textContent = total;
    if (tab === 'on') layout();
  }

  // חיפוש: מסתיר שכבות שלא תואמות ופותח קטגוריות עם תוצאות
  search.addEventListener('input', () => {
    if (tab === 'maps' && search.value.trim()) setTab('all'); // החיפוש זמין גם מהמפות המוכנות
    let q = search.value.trim().toLowerCase();
    // אם אין שום התאמה, מחפשים לפי אותן הקשות בפריסת המקלדת השנייה
    const has = (x) => [...list.querySelectorAll('li')].some((li) => li.dataset.title.toLowerCase().includes(x));
    if (q && !has(q) && altQuery(q) && has(altQuery(q))) q = altQuery(q);
    cats().forEach((d) => {
      d.querySelectorAll('li:not(.lg)').forEach((li) => { li.hidden = !!q && !li.dataset.title.toLowerCase().includes(q); });
      d.querySelectorAll('li.lg').forEach((li) => {
        li.hidden = !!q && !li.querySelector('li:not(.lg):not([hidden])');
        // בזמן חיפוש פותחים קבוצות כדי שהתוצאות ייראו, ואחריו מחזירים
        if (li.dataset.bundle) foldGroup(li, q ? !li.hidden : !!li.querySelector('.lg__layers input:checked'));
      });
    });
    layout();
  });
  layout();

  return {
    // הוספת קטגוריה/שכבה בזמן ריצה (שכבות הארגון והשכבות שהמשתמש מוסיף אחרי כניסה)
    addCategory(cat) { if (!list.querySelector(`details[data-cat="${cat.id}"]`)) { addCat({ ...cat, layers: [] }); layout(); } },
    addLayer(catId, layer) { list.querySelector(`details[data-cat="${catId}"]`)?._addLi(layer); },
    // שכבת תמונה או אריחים: אין לה טבלה
    setNoTable(key) { inputs.get(key)?.li.classList.add('no-table'); },
    removeLayer(key) { const e = inputs.get(key); if (!e) return; this.removeTableItems(key); e.li.remove(); updateCount(e.cat); inputs.delete(key); },
    // כפתור סינון מהיר לשכבה טעונה: פותח חלונית מתחת לשם השכבה
    addFilter(key, build, clear) {
      const e = inputs.get(key); if (!e || e.li.querySelector('.flt-btn')) return;
      const btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'flt-btn'; btn.dataset.act = 'filter';
      btn.innerHTML = '<calcite-icon icon="filter" scale="s" aria-hidden="true"></calcite-icon><span>סינון</span>';
      e.li.querySelector('.opts-btn').before(btn);
      const state = document.createElement('div'); state.className = 'flt-state'; state.hidden = true;
      state.innerHTML = '<span data-i18n-skip></span><button type="button">ניקוי</button>';
      state.lastChild.addEventListener('click', clear);
      e.li.querySelector('.more-btn').parentElement.insertBefore(state, e.li.querySelector('.lyr-tools'));
      const panel = document.createElement('div'); panel.hidden = true;
      e.li.querySelector('.lyr-tools').append(panel);
      panelToggle(e.li, btn, panel, build);
    },
    // דוגמית הסמל ליד השם, כמו במקרא
    setSwatch(key, html) { const box = inputs.get(key)?.li.querySelector('.lyr-sw'); if (box) box.innerHTML = html; },
    setFiltered(key, counts) {
      const li = inputs.get(key)?.li, state = li?.querySelector('.flt-state'); if (!state) return;
      li.classList.toggle('is-filtered', !!counts);
      state.hidden = !counts;
      if (counts) state.firstChild.textContent = `${t('מסונן')}: ${counts[0].toLocaleString()} ${t('מתוך')} ${counts[1].toLocaleString()}`;
    },
    // פריט "טבלה מקושרת" ברשימה: פותח את הטבלה, ואפשר לשנות את שמו (עריכה במקום); מוצג מתחת לשכבת האב
    addTableItem(afterKey, { key, title, onOpen, onRename }) {
      const parent = inputs.get(afterKey); if (!parent || list.querySelector(`li[data-key="${key}"]`)) return;
      const li = document.createElement('li'); li.className = `tbl-item${parent.li.classList.contains('is-open') ? ' is-shown' : ''}`; li.dataset.key = key; li.dataset.title = title;
      li.innerHTML = '<button type="button" class="tbl-open"><calcite-icon icon="table" scale="s"></calcite-icon><span></span></button><button type="button" class="tbl-ren" title="שינוי שם" aria-label="שינוי שם">✎</button>';
      const span = li.querySelector('span'); span.textContent = title;
      li.querySelector('.tbl-open').addEventListener('click', () => onOpen());
      li.querySelector('.tbl-ren').addEventListener('click', () => {
        if (li.querySelector('.tbl-name')) return;
        const open = li.querySelector('.tbl-open'), label = open.querySelector('span');
        const inp = document.createElement('input'); inp.type = 'text'; inp.value = label.textContent; inp.className = 'tbl-name';
        open.hidden = true; open.after(inp); inp.focus(); inp.select();
        let ended = false;
        const done = (save) => {
          if (ended) return; ended = true;
          const v = inp.value.trim(); inp.remove(); open.hidden = false;
          if (save && v) { label.textContent = v; li.dataset.title = v; onRename?.(v); }
        };
        inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') done(true); if (e.key === 'Escape') done(false); });
        inp.addEventListener('blur', () => done(true));
      });
      // אחרי שכבת האב ואחרי פריטי טבלה קודמים שלה
      let at = parent.li; while (at.nextElementSibling?.classList.contains('tbl-item')) at = at.nextElementSibling;
      at.after(li);
    },
    setTitle(key, title) { const e = inputs.get(key); if (!e) return; e.li.dataset.title = title; e.li.querySelector('.switch__label').textContent = title; },
    // מסדר פריטי שכבות (כל אחד עם פריטי הטבלה שתחתיו) לפי הסדר שנמסר, במקום שבו נמצא הראשון ברשימה
    arrange(keys) {
      const lis = keys.map((k) => inputs.get(k)?.li).filter(Boolean); if (!lis.length) return;
      const groups = lis.map((li) => { const g = [li]; let n = li.nextElementSibling; while (n?.classList.contains('tbl-item')) { g.push(n); n = n.nextElementSibling; } return g; });
      const ul = lis[0].parentNode;
      const mark = document.createComment(''); ul.insertBefore(mark, [...ul.children].find((x) => lis.includes(x)));
      groups.forEach((g) => g.forEach((x) => ul.insertBefore(x, mark))); mark.remove();
    },
    removeTableItems(key) { const e = inputs.get(key); let n = e?.li.nextElementSibling; while (n?.classList.contains('tbl-item')) { const x = n; n = n.nextElementSibling; x.remove(); } },
    removeCategory(id) { list.querySelector(`details[data-cat="${id}"]`)?.remove(); },
    // עדכון מתג מבחוץ, למשל שכבות שבהן מתג אחד מכבה את האחרים בקטגוריה
    setChecked(key, on) {
      const e = inputs.get(key);
      if (!e) return;
      e.input.checked = on;
      if (!on) openTools(e.li, false);
      updateCount(e.cat); syncBundle(e.li);
      if (on) { const b = e.li.parentElement.closest('li.lg[data-bundle]'); if (b) foldGroup(b, true); }
    },
    setStatus(key, text, isError = false) {
      const e = inputs.get(key);
      if (!e) return;
      const s = e.li.querySelector('.switch__status');
      s.textContent = text;
      s.classList.toggle('is-error', isError);
    },
    setGroups(list) { groupDefs = new Map(list.map((g) => [g.id, g])); },
    groupsOn(key) { const e = inputs.get(key); return !e || groupsOnLi(e.li); },
    // עובר ללשונית: all / on / maps
    showTab: setTab,
    openCategoryOf() { if (list.querySelector('li.is-on')) setTab('on'); },
    // מסמן את המפה המוכנה שנבחרה (catId ו-sub ריקים = אין)
    markPreset(catId, sub) {
      let name = '';
      presetCat = catId || '';
      maps.querySelectorAll('.map-tile').forEach((b) => {
        const on = b.dataset.cat === catId && (b.dataset.sub || '') === (sub || '');
        b.setAttribute('aria-pressed', String(on));
        if (on) name = b.querySelector('span').textContent;
      });
      const bar = root.querySelector('.sb-onbar p');
      bar.hidden = !name; bar.querySelector('b').textContent = name;
      layout();
    },
    openCategory(id) { openCat = id; setTab('all'); },
  };
}
