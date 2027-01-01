// הוספת שכבות מ-ArcGIS Online: חיפוש בשכבות ציבוריות (גם לאורח), וכניסת משתמש (OAuth) לשכבות הארגון והשכבות המשותפות איתו.
import { t } from './i18n.js';
import { altQuery } from './keyboard.js';
import { renderCatalog, renderUrlForm, addToggle } from './add-sources.js';
import { getSession } from './auth.js';
import { renderWebMaps } from './webmaps.js';

const SEARCH = 'https://www.arcgis.com/sharing/rest/search';
const TYPES = '(type:"Feature Service" OR type:"Map Service")';
const PUBLIC_ORG = '8lB32dT1LAPsoSlg'; // הארגון של רמת הנדיב
// שכבות ההתראות על ריסוסים (מיקומי תושבים וחלקות) לא מוצגות באתר, גם לא בחיפוש
const HIDDEN = 'NOT id:b9e4f0f042d44b0c9e05888adefacfa1 NOT id:6c9a7447897b4a89867e8d3baa741664';
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function initAccount(ctx) {
  const { sidebar } = ctx;
  // הכפתור יושב ליד חיפוש השכבות, והמסך שהוא פותח מחליף את רשימת השכבות באותה חלונית
  const side = document.querySelector('#sidebar');
  const btn = document.createElement('button');
  btn.type = 'button'; btn.className = 'sidebar__add'; btn.id = 'add-layers-btn';
  btn.innerHTML = '<calcite-icon icon="add-layer" scale="s"></calcite-icon><span>הוספה</span>'; btn.title = 'הוספת שכבות';
  document.querySelector('.sb-search').append(btn);

  const panel = document.createElement('div');
  panel.className = 'add-pane'; panel.hidden = true;
  side.appendChild(panel);
  const added = new Set(); // מזהי פריטים שהוספו בחיפוש
  let tab = 'agol', scope = 'all', start = 1, query = '', total = 0;
  let groups = []; // הקבוצות של המשתמש המחובר (מכל ארגון)
  const isRH = () => sess()?.orgId === PUBLIC_ORG;
  // היקפי החיפוש: כל ArcGIS Online כברירת מחדל, וצמצום לפי מה שיש למשתמש
  const scopes = (s) => [['all', 'כל האונליין'], ['rh', 'רמת הנדיב'], ...(s && s.orgId && !isRH() ? [['org', 'הארגון שלי']] : []), ...(groups.length ? [['groups', 'הקבוצות שלי']] : []), ...(s ? [['mine', 'התוכן שלי']] : [])];
  async function loadGroups() {
    const s = sess(); if (!s?.token) { groups = []; return; }
    try {
      const r = await (await fetch(`https://www.arcgis.com/sharing/rest/community/self?${new URLSearchParams({ f: 'json', token: s.token })}`)).json();
      groups = (r.groups || []).map((g) => ({ id: g.id, title: g.title })).sort((a, b) => a.title.localeCompare(b.title, 'he'));
    } catch { groups = []; }
  }
  // תנאי החיפוש לפי ההיקף שנבחר
  function scopeQuery(s, text) {
    if (scope === 'mine' && s) return `owner:"${s.username}"`;
    if (scope === 'groups') return groups.length ? `(${groups.slice(0, 50).map((g) => `group:${g.id}`).join(' OR ')})` : 'group:none';
    if (scope.startsWith('g:')) return `group:${scope.slice(2)}`;
    if (scope === 'org' && s?.orgId) return `orgid:${s.orgId}`;
    if (scope === 'rh' || !text) return `orgid:${PUBLIC_ORG}`;
    return '';
  }

  // סימון ההיקף שנבחר. בקבוצות נפתחת גם בחירה של קבוצה אחת
  function syncScope() {
    const g = scope === 'groups' || scope.startsWith('g:');
    panel.querySelectorAll('button[data-scope]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.scope === (g ? 'groups' : scope))));
    q('[data-group]').hidden = !g; if (g) q('[data-group]').value = scope;
    q('[data-q]').placeholder = t({ all: 'חיפוש בכל ArcGIS Online…', rh: 'חיפוש בשכבות רמת הנדיב…' }[scope] || 'חיפוש שכבה…');
  }

  const sess = () => getSession();
  const authed = () => !!sess()?.token;
  const q = (s) => panel.querySelector(s);

  async function search(text, from = 1) {
    const s = sess();
    const parts = `${[text ? `(${text})` : '', TYPES, scopeQuery(s, text)].filter(Boolean).join(' AND ')} ${HIDDEN}`;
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
      <div class="add-head"><button type="button" class="add-back" data-back aria-label="חזרה לשכבות" title="חזרה לשכבות"><i aria-hidden="true"></i></button><h2>הוספת שכבות</h2></div>
      <div class="src-tabs" role="tablist">${[...(s ? [['maps', 'מפות מהאונליין']] : []), ['agol', 'ArcGIS Online'], ['catalog', 'מקורות נוספים'], ['url', 'לפי כתובת']].map(([v, x]) => `<button type="button" role="tab" data-tab="${v}" aria-selected="${tab === v}">${x}</button>`).join('')}</div>
      <div class="add-body"><div data-other ${tab === 'agol' ? 'hidden' : ''}></div>
      <div data-agol ${tab === 'agol' ? '' : 'hidden'}>
      <div class="acct-user">${s ? `מחובר כ-<b>${esc(s.fullName || s.username)}</b>` : 'אורח: מוצגות שכבות ציבוריות בלבד. <button type="button" data-in>התחברות</button>'}</div>
      <div class="acct-row">
        <input type="search" data-q placeholder="חיפוש בכל ArcGIS Online…" aria-label="חיפוש שכבה" value="${esc(query)}">
        <div class="add-scope" role="group" aria-label="היקף חיפוש">${scopes(s).map(([v, x]) => `<button type="button" data-scope="${v}">${x}</button>`).join('')}</div>
        <select data-group aria-label="קבוצה מסוימת" hidden><option value="groups">כל הקבוצות שלי</option>${groups.map((g) => `<option value="g:${esc(g.id)}" data-i18n-skip>${esc(g.title)}</option>`).join('')}</select>
      </div>
      <div class="acct-msg" data-msg></div>
      <ul class="acct-list" data-list></ul>
      <button type="button" class="acct-more" data-more hidden>עוד תוצאות</button></div></div>
      <button type="button" class="add-done" data-done hidden><span>הצגה ברשימת השכבות</span><b></b></button>`;
    syncScope();
    q('[data-back]').addEventListener('click', () => close());
    q('[data-done]').addEventListener('click', () => { close(); sidebar.showTab('on'); });
    syncDone();
    q('[data-in]')?.addEventListener('click', (e) => { e.stopPropagation(); window.dispatchEvent(new CustomEvent('rh-signin-open')); });
    panel.querySelectorAll('button[data-scope]').forEach((b) => b.addEventListener('click', () => { scope = b.dataset.scope; syncScope(); run(true); }));
    q('[data-group]').addEventListener('change', (e) => { scope = e.target.value; run(true); });
    let timer; q('[data-q]').addEventListener('input', (e) => { clearTimeout(timer); query = e.target.value.trim(); timer = setTimeout(() => run(true), 350); });
    q('[data-more]').addEventListener('click', () => run(false));
    panel.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => { tab = b.dataset.tab; render(); }));
    if (tab === 'maps' && s) renderWebMaps(ctx, q('[data-other]'), { session: s, groups, onDone: (ok) => { if (ok) close(); } });
    else if (tab === 'catalog') renderCatalog(ctx, q('[data-other]'));
    else if (tab === 'url') renderUrlForm(ctx, q('[data-other]'));
    else run(true);
  }

  let shown = ''; // הטקסט שלפיו מוצגות התוצאות (אולי אחרי המרת פריסה)
  let runId = 0; // תשובה של חיפוש קודם שהגיעה באיחור לא נכנסת לרשימה
  async function run(fresh) {
    const id = ++runId;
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
      if (id !== runId) return;
      total = r.total;
      r.results.forEach((it) => {
        const li = document.createElement('li');
        li.innerHTML = `<div><strong>${esc(it.title)}</strong><small>${t(it.type === 'Map Service' ? 'שירות מפה' : 'שירות ישויות')} · ${esc(it.owner)} · ${t(it.access === 'public' ? 'ציבורי' : 'לא ציבורי')}</small></div><button type="button"></button>`;
        list.appendChild(li);
        addToggle(ctx, li.querySelector('button'), it.id, () => ctx.addUserLayer('added', it, true));
      });
      start = r.nextStart > 0 ? r.nextStart : -1;
      q('[data-more]').hidden = start < 0;
      msg.textContent = scope === 'all' && !shown ? t('כתבו מילה כדי לחפש בכל ArcGIS Online. בינתיים, השכבות החדשות של רמת הנדיב:') : r.results.length || !fresh ? `${total} תוצאות${shown !== query ? ` עבור „${shown}”` : ''}` : 'לא נמצאו שכבות';
    } catch (e) { if (id === runId) msg.textContent = e.message; }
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
    scope = 'all';
    ctx.removeUserLayers(['org-private', 'my-content', 'webmap']); ctx.removeSignedInLayers('survey');
    await loadGroups();
    if (authed()) await loadOrgLayers();
    if (!panel.hidden) render();
  });

  // פתיחה במקום רשימת השכבות, וחזרה אליה
  let before = new Set(); // מה כבר היה ברשימה לפני הפתיחה, כדי לספור רק את מה שנוסף עכשיו
  const addedIds = () => new Set(ctx.allLayers.filter((l) => l.category.id === 'added').map((l) => l.itemId));
  function syncDone() {
    const b = q('[data-done]'); if (!b) return;
    const n = [...addedIds()].filter((id) => !before.has(id)).length;
    b.hidden = !n; b.querySelector('b').textContent = n;
  }
  document.addEventListener('rh:layer-added', syncDone);
  document.addEventListener('rh:layer-removed', syncDone);
  function close() { panel.hidden = true; side.classList.remove('is-adding'); btn.focus({ preventScroll: true }); }
  btn.addEventListener('click', () => {
    document.querySelectorAll('.menu').forEach((m) => { m.hidden = true; });
    before = addedIds();
    panel.hidden = false; side.classList.remove('is-peek'); side.classList.add('is-adding'); render();
    q('[data-back]').focus({ preventScroll: true });
  });
  panel.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } });
  if (authed()) { loadOrgLayers(); loadGroups().then(() => { if (!panel.hidden) render(); }); }
}
