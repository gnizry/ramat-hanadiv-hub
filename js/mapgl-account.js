// הוספת שכבות מ-ArcGIS Online: חיפוש בשכבות ציבוריות (גם לאורח), וכניסת משתמש (OAuth) לשכבות הארגון והשכבות המשותפות איתו.
import { altQuery } from './keyboard.js';
import { renderCatalog, renderUrlForm, addToggle } from './add-sources.js';
import { getSession } from './auth.js';
import { renderWebMaps } from './webmaps.js';

const SEARCH = 'https://www.arcgis.com/sharing/rest/search';
const TYPES = '(type:"Feature Service" OR type:"Map Service")';
const PUBLIC_ORG = '8lB32dT1LAPsoSlg'; // הארגון של רמת הנדיב
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function initAccount(ctx) {
  const { sidebar } = ctx;
  // הכפתור יושב בראש חלונית השכבות
  const btn = document.createElement('button');
  btn.type = 'button'; btn.className = 'sidebar__add'; btn.id = 'add-layers-btn';
  btn.innerHTML = '<calcite-icon icon="add-layer" scale="s"></calcite-icon><span>הוספה</span>'; btn.title = 'הוספת שכבות';
  document.querySelector('.sb-search').append(btn);

  const panel = document.createElement('div');
  panel.className = 'acct-panel'; panel.hidden = true;
  document.querySelector('.map-area').appendChild(panel);
  const added = new Set(); // מזהי פריטים שהוספו בחיפוש
  let tab = 'agol', scope = '', start = 1, query = '', total = 0;
  let groups = []; // הקבוצות של המשתמש המחובר (מכל ארגון)
  const isRH = () => sess()?.orgId === PUBLIC_ORG;
  const defaultScope = () => (!sess() || isRH() ? 'org' : 'mine');
  async function loadGroups() {
    const s = sess(); if (!s?.token) { groups = []; return; }
    try {
      const r = await (await fetch(`https://www.arcgis.com/sharing/rest/community/self?${new URLSearchParams({ f: 'json', token: s.token })}`)).json();
      groups = (r.groups || []).map((g) => ({ id: g.id, title: g.title })).sort((a, b) => a.title.localeCompare(b.title, 'he'));
    } catch { groups = []; }
  }
  // תנאי החיפוש לפי ההיקף שנבחר
  function scopeQuery(s) {
    if (scope === 'mine' && s) return `owner:"${s.username}"`;
    if (scope === 'groups') return groups.length ? `(${groups.slice(0, 50).map((g) => `group:${g.id}`).join(' OR ')})` : 'group:none';
    if (scope.startsWith('g:')) return `group:${scope.slice(2)}`;
    if (scope === 'org') return `orgid:${s?.orgId || PUBLIC_ORG}`;
    if (scope === 'rh') return `orgid:${PUBLIC_ORG}`;
    return '';
  }

  const sess = () => getSession();
  const authed = () => !!sess()?.token;
  const q = (s) => panel.querySelector(s);

  async function search(text, from = 1) {
    const s = sess();
    const parts = [text ? `(${text})` : '', TYPES, scopeQuery(s)].filter(Boolean).join(' AND ');
    const p = new URLSearchParams({ q: parts, num: '20', start: String(from), sortField: text ? '' : 'modified', sortOrder: 'desc', f: 'json' });
    if (s?.token) p.set('token', s.token);
    const r = await (await fetch(`${SEARCH}?${p}`)).json();
    if (r.error) throw new Error(r.error.message || 'שגיאת חיפוש');
    return r;
  }

  function render() {
    const s = sess();
    if (tab === 'maps' && !s) tab = 'agol';
    panel.innerHTML = `
      <div class="acct-head"><b>הוספת שכבות</b><button type="button" class="tbl-x" aria-label="סגירה">×</button></div>
      <div class="src-tabs" role="tablist">${[...(s ? [['maps', 'מפות מהאונליין']] : []), ['agol', 'ArcGIS Online'], ['catalog', 'מקורות נוספים'], ['url', 'לפי כתובת']].map(([v, x]) => `<button type="button" role="tab" data-tab="${v}" aria-selected="${tab === v}">${x}</button>`).join('')}</div>
      <div data-other ${tab === 'agol' ? 'hidden' : ''}></div>
      <div data-agol ${tab === 'agol' ? '' : 'hidden'}>
      <div class="acct-user">${s ? `מחובר כ-<b>${esc(s.fullName || s.username)}</b>` : 'אורח: מוצגות שכבות ציבוריות בלבד. <button type="button" data-in>התחברות</button>'}</div>
      <div class="acct-row">
        <select data-scope aria-label="היקף חיפוש">${s ? `<option value="mine">התוכן שלי</option>${s.orgId ? '<option value="org">הארגון שלי (כולל לא ציבוריות)</option>' : ''}
          ${groups.length ? `<option value="groups">כל הקבוצות שלי</option><optgroup label="קבוצה מסוימת">${groups.map((g) => `<option value="g:${esc(g.id)}" data-i18n-skip>${esc(g.title)}</option>`).join('')}</optgroup>` : ''}
          ${s.orgId !== PUBLIC_ORG ? '<option value="rh">שכבות ציבוריות של רמת הנדיב</option>' : ''}<option value="all">כל ArcGIS Online (ציבורי ומשותף איתי)</option>` : '<option value="org">שכבות ציבוריות של רמת הנדיב</option><option value="all">כל ArcGIS Online (ציבורי)</option>'}</select>
        <input type="search" data-q placeholder="חיפוש שכבה…" aria-label="חיפוש שכבה" value="${esc(query)}">
      </div>
      <div class="acct-msg" data-msg></div>
      <ul class="acct-list" data-list></ul>
      <button type="button" class="acct-more" data-more hidden>עוד תוצאות</button></div>`;
    q('[data-scope]').value = scope || defaultScope();
    scope = q('[data-scope]').value || defaultScope();
    q('.tbl-x').addEventListener('click', () => { panel.hidden = true; });
    q('[data-in]')?.addEventListener('click', (e) => { e.stopPropagation(); window.dispatchEvent(new CustomEvent('rh-signin-open')); });
    q('[data-scope]').addEventListener('change', (e) => { scope = e.target.value; run(true); });
    let t; q('[data-q]').addEventListener('input', (e) => { clearTimeout(t); query = e.target.value.trim(); t = setTimeout(() => run(true), 350); });
    q('[data-more]').addEventListener('click', () => run(false));
    panel.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => { tab = b.dataset.tab; render(); }));
    if (tab === 'maps' && s) renderWebMaps(ctx, q('[data-other]'), { session: s, groups, onDone: (close) => { if (close) { panel.hidden = true; document.querySelector('.map-shell')?.classList.add('sidebar-open'); } } });
    else if (tab === 'catalog') renderCatalog(ctx, q('[data-other]'));
    else if (tab === 'url') renderUrlForm(ctx, q('[data-other]'));
    else run(true);
  }

  let shown = ''; // הטקסט שלפיו מוצגות התוצאות (אולי אחרי המרת פריסה)
  async function run(fresh) {
    const list = q('[data-list]'), msg = q('[data-msg]');
    if (fresh) { start = 1; list.innerHTML = ''; }
    msg.textContent = 'מחפש…';
    try {
      let r;
      if (fresh) { // אם אין תוצאות, מנסים גם את אותן הקשות בפריסת המקלדת השנייה
        shown = query;
        const alt = altQuery(query);
        r = await search(query, start).catch((e) => { if (!alt) throw e; return { total: 0, results: [] }; });
        if (!r.total && alt) { const r2 = await search(alt, start); if (r2.total) { r = r2; shown = alt; } }
      } else r = await search(shown, start);
      total = r.total;
      r.results.forEach((it) => {
        const li = document.createElement('li');
        li.innerHTML = `<div><strong>${esc(it.title)}</strong><small>${esc(it.type === 'Map Service' ? 'שירות מפה' : 'שירות ישויות')} · ${esc(it.owner)} · ${it.access === 'public' ? 'ציבורי' : 'לא ציבורי'}</small></div><button type="button"></button>`;
        list.appendChild(li);
        addToggle(ctx, li.querySelector('button'), it.id, () => ctx.addUserLayer('added', it, true));
      });
      start = r.nextStart > 0 ? r.nextStart : -1;
      q('[data-more]').hidden = start < 0;
      msg.textContent = r.results.length || !fresh ? `${total} תוצאות${shown !== query ? ` עבור „${shown}”` : ''}` : 'לא נמצאו שכבות';
    } catch (e) { msg.textContent = e.message; }
  }

  async function loadOrgLayers() { // שכבות הארגון שאינן ציבוריות: מתווספות לרשימת השכבות, כבויות
    const s = sess(); if (!s?.token) return;
    // משתמש רמת הנדיב מקבל את שכבות הארגון שאינן ציבוריות. משתמש מארגון אחר מקבל את השכבות שבבעלותו
    const own = s.orgId !== PUBLIC_ORG, cat = own ? 'my-content' : 'org-private';
    try {
      const p = new URLSearchParams({ q: own ? `owner:"${s.username}" AND ${TYPES}` : `orgid:${s.orgId} AND ${TYPES} AND (access:org OR access:shared OR access:private)`, num: '100', sortField: 'title', sortOrder: 'asc', f: 'json', token: s.token });
      const r = await (await fetch(`${SEARCH}?${p}`)).json();
      // שכבות סקר 2025 של הארגון נכנסות לקטגוריה של הסקר, ליד השכבות הציבוריות שלו
      (r.results || []).forEach((it) => ctx.addUserLayer(!own && it.title.endsWith('– סקר פוטוגרמטרי 2025') ? 'survey' : cat, it, false));
    } catch { /* ממשיכים בלי */ }
  }
  // כניסה או יציאה דרך הכותרת
  window.addEventListener('rh-auth', async () => {
    scope = '';
    ctx.removeUserLayers(['org-private', 'my-content', 'webmap']); ctx.removeSignedInLayers('survey');
    await loadGroups();
    if (authed()) await loadOrgLayers();
    if (!panel.hidden) render();
  });

  btn.addEventListener('click', () => {
    document.querySelectorAll('.menu').forEach((m) => { m.hidden = true; });
    if (panel.hidden) { document.querySelector('.map-shell')?.classList.remove('sidebar-open'); render(); }
    panel.hidden = !panel.hidden;
  });
  if (authed()) { loadOrgLayers(); loadGroups(); }
}
