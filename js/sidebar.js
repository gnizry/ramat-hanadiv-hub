import { t } from './i18n.js';
import { layerKey } from './config.js';
import { altQuery } from './keyboard.js';

// סרגל הצד: קטגוריות מתקפלות, מתג לכל שכבה וחיפוש שכבות.
// onToggle(layerConfig, isOn) נקרא בכל שינוי מתג.
export function buildSidebar(root, categories, { onToggle, onGroup, onOptions, onInfo, onRemove, onReorder, onPreset, onAction, initialOn = new Set() }) {
  root.innerHTML = `
    <div class="quick" role="group" aria-label="מפות מוכנות"><span class="quick__title">מפות מוכנות</span></div>
    <div class="sb-search">
      <input type="search" id="layer-search" placeholder="חיפוש שכבות…" aria-label="חיפוש שכבות" autocomplete="off">
    </div>
    <div class="sb-list" id="sb-list"></div>
    <p class="sb-empty" id="sb-empty" hidden>לא נמצאו שכבות מתאימות</p>`;
  const list = root.querySelector('#sb-list');
  const inputs = new Map(); // layerKey -> checkbox

  // כפתורים מהירים ל"מפות מוכנות": המסומנות quick ב-config מוצגות תמיד, השאר אחרי "עוד"
  const quick = root.querySelector('.quick');
  categories.forEach((cat) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'quick__btn'; b.hidden = !cat.quick; b.dataset.cat = cat.id; b.setAttribute('aria-pressed', 'false');
    b.innerHTML = `<calcite-icon icon="${cat.icon}" scale="s" aria-hidden="true"></calcite-icon><span></span>`;
    b.querySelector('span').textContent = cat.title;
    b.addEventListener('click', () => onPreset?.(cat));
    quick.appendChild(b);
  });
  const more = document.createElement('button');
  more.type = 'button'; more.className = 'quick__btn quick__more'; more.textContent = 'עוד…'; more.setAttribute('aria-expanded', 'false');
  more.addEventListener('click', () => {
    const open = more.getAttribute('aria-expanded') !== 'true';
    more.setAttribute('aria-expanded', String(open)); more.textContent = open ? 'פחות' : 'עוד…';
    categories.forEach((cat, i) => { const b = quick.querySelectorAll('.quick__btn')[i]; if (!cat.quick) b.hidden = !open && b.getAttribute('aria-pressed') !== 'true'; });
  });
  quick.appendChild(more);

  // --- קבוצות שכבות (כמו במפה מהאונליין): לכל קבוצה תיבת סימון משלה, ואפשר לקפל ---
  let groupDefs = new Map();
  // האם כל הקבוצות שמעל השכבה דולקות
  const groupsOnLi = (li) => { for (let g = li.parentElement.closest('li.lg'); g; g = g.parentElement.closest('li.lg')) if (!g.dataset.bundle && !g.querySelector('.lg-head input').checked) return false; return true; };

  // --- שכבות שהולכות יחד (cat.groups ב-config): מתג לקבוצה כולה, ומתג לכל שכבה בתוכה ---
  const foldGroup = (li, open) => { const ul = li.querySelector('ul'), tg = li.querySelector('.lg-tg'); ul.hidden = !open; tg.setAttribute('aria-expanded', String(open)); tg.textContent = open ? '▾' : '▸'; };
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
    li.querySelector('.lg-tg').addEventListener('click', () => foldGroup(li, li.querySelector('ul').hidden));
    foldGroup(li, members.some((e) => e.input.checked));
    syncBundle(members[0].li);
  }
  function groupList(d, cat, id) {
    const found = d.querySelector(`ul[data-lg="${id}"]`), def = groupDefs.get(id);
    if (found || !def) return found;
    const host = (def.parent && groupList(d, cat, def.parent)) || d.querySelector('.cat__layers');
    const li = document.createElement('li');
    li.className = 'lg'; li.dataset.title = def.title;
    li.innerHTML = `<div class="lg-head"><button type="button" class="lg-tg" aria-expanded="true" aria-label="קיפול הקבוצה">▾</button>
      <label class="switch"><input type="checkbox" role="switch" class="lg-in"><span class="switch__track" aria-hidden="true"></span><span class="switch__label" data-i18n-skip></span></label></div><ul class="cat__layers lg__layers" data-lg="${id}"></ul>`;
    li.querySelector('.switch__label').textContent = def.title;
    if (def.exclusive) li.dataset.exclusive = '1';
    const input = li.querySelector('input'), ul = li.querySelector('ul'), tg = li.querySelector('.lg-tg');
    input.checked = def.visible;
    tg.addEventListener('click', () => { ul.hidden = !ul.hidden; tg.setAttribute('aria-expanded', String(!ul.hidden)); tg.textContent = ul.hidden ? '▸' : '▾'; });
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
    if (cat.maps) { // מפות נושאיות: כל כפתור פותח סט שכבות משלו
      const bar = document.createElement('div'); bar.className = 'preset preset--maps';
      bar.innerHTML = '<span class="quick__title">מפות מוכנות בנושא</span>';
      cat.maps.forEach((m) => {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'quick__btn'; b.textContent = m.title; b.dataset.sub = m.title;
        b.addEventListener('click', () => onPreset?.(cat, m));
        bar.appendChild(b);
      });
      ul.before(bar);
    }
    if (cat.preset) { // כפתור שמדליק מפה מוכנה, וקישור לגרסת ההדפסה
      const bar = document.createElement('div'); bar.className = 'preset';
      bar.innerHTML = '<button type="button" class="preset__go"></button>';
      bar.firstChild.textContent = `הדלקת ${cat.preset.title}`; bar.firstChild.dataset.preset = cat.id;
      bar.firstChild.addEventListener('click', () => onPreset?.(cat));
      if (cat.preset.pdf) bar.insertAdjacentHTML('beforeend', `<a class="preset__pdf" href="${cat.preset.pdf}" target="_blank" rel="noopener">מפה להדפסה (PDF)</a>`);
      ul.before(bar);
    }
    const addLi = (layer) => {
      const key = layerKey(layer);
      const li = document.createElement('li');
      li.dataset.title = layer.title;
      const id = `sw-${key.replace(/\W/g, '')}`;
      li.innerHTML = `
        <label class="switch" for="${id}">
          <input type="checkbox" id="${id}" role="switch">
          <span class="switch__track" aria-hidden="true"></span>
          <span class="switch__label"></span>
          <span class="switch__status" aria-live="polite"></span>
        </label>
        <button type="button" class="opts-btn" aria-label="אפשרויות שכבה" aria-expanded="false" title="אפשרויות שכבה">
          <calcite-icon icon="sliders-horizontal" scale="s"></calcite-icon>
        </button>
        <div class="opts" hidden></div>`;
      // שורת פעולות מהירות מתחת לשכבה דלוקה: טבלה, התמקדות והורדת הנתונים
      const acts = document.createElement('div');
      acts.className = 'lyr-acts';
      const act = (name, icon, label, el = document.createElement('button')) => {
        el.dataset.act = name; el.innerHTML = `<calcite-icon icon="${icon}" scale="s" aria-hidden="true"></calcite-icon><span>${label}</span>`;
        if (el.tagName === 'BUTTON') { el.type = 'button'; el.addEventListener('click', () => onAction?.(layer, name)); }
        acts.append(el);
      };
      act('table', 'table', 'טבלה');
      act('zoom', 'zoom-to-object', 'התמקדות');
      if (layer.download !== false && !layer.sourceItemId) { // לתצלום אוויר יש כפתור הורדה משלו בשורה
        const a = document.createElement('a'); a.href = `data.html#q=${encodeURIComponent(layer.title)}`; a.target = '_blank'; a.rel = 'noopener';
        act('dl', 'download', 'הורדה', a);
      }
      li.querySelector('.opts').before(acts);
      if (layer.sourceItemId) { // אורתופוטו: כפתור הורדה של קובץ המקור ישר מרשימת השכבות
        const dl = document.createElement('a'), what = `הורדת אורתופוטו ${layer.sourceFormat || ''} (zip, ${layer.sourceSize || ''})`;
        dl.className = 'src-dl'; dl.href = `https://www.arcgis.com/sharing/rest/content/items/${layer.sourceItemId}/data`;
        dl.target = '_blank'; dl.rel = 'noopener'; dl.title = what; dl.setAttribute('aria-label', what);
        dl.innerHTML = `<calcite-icon icon="download" scale="s"></calcite-icon><span>${layer.sourceFormat || 'zip'}</span>`;
        li.classList.add('has-dl'); li.querySelector('.opts-btn').before(dl);
      }
      // כפתור המטה-דאטה של השכבה
      const info = document.createElement('button');
      info.type = 'button'; info.className = 'info-btn'; info.title = 'מידע על השכבה'; info.setAttribute('aria-label', 'מידע על השכבה'); info.textContent = 'i';
      info.addEventListener('click', () => onInfo?.(layer));
      const optsBtn = li.querySelector('.opts-btn');
      optsBtn.before(info);
      const opts = li.querySelector('.opts');
      // תפריט אפשרויות לשכבה (שקיפות, תוויות, פופאפ, צבע, טבלה): נבנה בפתיחה הראשונה
      optsBtn.addEventListener('click', () => {
        opts.hidden = !opts.hidden;
        optsBtn.setAttribute('aria-expanded', String(!opts.hidden));
        if (!opts.hidden && !opts.dataset.built) { opts.dataset.built = '1'; onOptions?.(layer, opts); }
      });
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
        optsBtn.after(rm);
      }
      if (layer.user && cat.id === 'webmap') {
        const rm = document.createElement('button');
        rm.type = 'button'; rm.className = 'rm-btn'; rm.title = 'הסרת השכבה מהרשימה'; rm.setAttribute('aria-label', 'הסרת השכבה'); rm.textContent = '×';
        rm.addEventListener('click', () => onRemove?.(layer));
        li.querySelector('.opts-btn').after(rm);
      }
      li.dataset.key = key;
      li.querySelector('.switch__label').textContent = layer.title;
      const input = li.querySelector('input');
      input.checked = initialOn.has(key);
      input.addEventListener('change', () => {
        if (input.checked) alone(li);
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
  }

  // חיפוש: מסתיר שכבות שלא תואמות ופותח קטגוריות עם תוצאות
  const search = root.querySelector('#layer-search');
  const empty = root.querySelector('#sb-empty');
  search.addEventListener('input', () => {
    let q = search.value.trim().toLowerCase();
    // אם אין שום התאמה, מחפשים לפי אותן הקשות בפריסת המקלדת השנייה
    const has = (t) => [...list.querySelectorAll('li')].some((li) => li.dataset.title.toLowerCase().includes(t));
    if (q && !has(q) && altQuery(q) && has(altQuery(q))) q = altQuery(q);
    let any = false;
    list.querySelectorAll('details.cat').forEach((d) => {
      let shown = 0;
      d.querySelectorAll('li:not(.lg)').forEach((li) => {
        const match = !q || li.dataset.title.toLowerCase().includes(q);
        li.hidden = !match;
        if (match) shown++;
      });
      d.querySelectorAll('li.lg').forEach((li) => {
        li.hidden = !!q && !li.querySelector('li:not(.lg):not([hidden])');
        // בזמן חיפוש פותחים קבוצות כדי שהתוצאות ייראו, ואחריו מחזירים
        if (li.dataset.bundle) foldGroup(li, q ? !li.hidden : !!li.querySelector('.lg__layers input:checked'));
      });
      d.hidden = shown === 0;
      if (q) d.open = shown > 0;
      any = any || shown > 0;
    });
    empty.hidden = any;
  });

  return {
    // הוספת קטגוריה/שכבה בזמן ריצה (שכבות הארגון והשכבות שהמשתמש מוסיף אחרי כניסה)
    addCategory(cat) { if (!list.querySelector(`details[data-cat="${cat.id}"]`)) addCat({ ...cat, layers: [] }); },
    addLayer(catId, layer) { list.querySelector(`details[data-cat="${catId}"]`)?._addLi(layer); },
    // שכבת תמונה או אריחים: אין לה טבלה
    setNoTable(key) { inputs.get(key)?.li.classList.add('no-table'); },
    removeLayer(key) { const e = inputs.get(key); if (!e) return; this.removeTableItems(key); e.li.remove(); updateCount(e.cat); inputs.delete(key); },
    // כפתור סינון מהיר לשכבה טעונה: פותח חלונית מתחת לשם השכבה
    addFilter(key, build, clear) {
      const e = inputs.get(key); if (!e || e.li.querySelector('.flt-btn')) return;
      const btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'flt-btn'; btn.title = 'סינון השכבה'; btn.setAttribute('aria-label', 'סינון השכבה'); btn.setAttribute('aria-expanded', 'false');
      btn.innerHTML = '<calcite-icon icon="filter" scale="s"></calcite-icon>';
      e.li.querySelector('.info-btn').before(btn);
      const state = document.createElement('div'); state.className = 'flt-state'; state.hidden = true;
      state.innerHTML = '<span data-i18n-skip></span><button type="button">ניקוי</button>';
      state.lastChild.addEventListener('click', clear);
      const panel = document.createElement('div'); panel.hidden = true;
      e.li.append(state, panel);
      btn.addEventListener('click', () => {
        panel.hidden = !panel.hidden;
        btn.setAttribute('aria-expanded', String(!panel.hidden));
        if (!panel.hidden && !panel.dataset.built) { panel.dataset.built = '1'; build(panel); }
      });
    },
    setFiltered(key, counts) {
      const li = inputs.get(key)?.li, state = li?.querySelector('.flt-state'); if (!state) return;
      li.classList.toggle('is-filtered', !!counts);
      state.hidden = !counts;
      if (counts) state.firstChild.textContent = `${t('מסונן')}: ${counts[0].toLocaleString()} ${t('מתוך')} ${counts[1].toLocaleString()}`;
    },
    // פריט "טבלה מקושרת" ברשימה: פותח את הטבלה, ואפשר לשנות את שמו (עריכה במקום); מוצג מתחת לשכבת האב
    addTableItem(afterKey, { key, title, onOpen, onRename }) {
      const parent = inputs.get(afterKey); if (!parent || list.querySelector(`li[data-key="${key}"]`)) return;
      const li = document.createElement('li'); li.className = 'tbl-item'; li.dataset.key = key; li.dataset.title = title;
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
    openCategoryOf(keys) {
      list.querySelectorAll('details.cat').forEach((d) => {
        if (d.querySelector('input:checked')) d.open = true;
      });
    },
    // מסמן את המפה המוכנה שנבחרה (catId ו-sub ריקים = אין)
    markPreset(catId, sub) {
      root.querySelectorAll('.quick > .quick__btn[data-cat]').forEach((b) => {
        const on = b.dataset.cat === catId;
        b.setAttribute('aria-pressed', String(on));
        if (on) b.hidden = false;
      });
      list.querySelectorAll('.preset--maps .quick__btn').forEach((b) => b.setAttribute('aria-pressed', String(!!sub && b.dataset.sub === sub && b.closest('details').dataset.cat === catId)));
      list.querySelectorAll('.preset__go').forEach((b) => {
        const on = b.dataset.preset === catId, title = categories.find((c) => c.id === b.dataset.preset).preset.title;
        b.textContent = `${on ? 'כיבוי' : 'הדלקת'} ${title}`; b.setAttribute('aria-pressed', String(on));
      });
    },
    // גולל אל ראש הקטגוריה
    showCategory(id) {
      requestAnimationFrame(() => list.querySelector(`details[data-cat="${id}"]`)?.scrollIntoView({ block: 'start', behavior: 'smooth' }));
    },
    openCategory(id) {
      const d = list.querySelector(`details[data-cat="${id}"]`);
      if (d) d.open = true;
    },
  };
}
