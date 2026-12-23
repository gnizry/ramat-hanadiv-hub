// הוספת שכבות מ-ArcGIS Online: חיפוש בשכבות ציבוריות (גם לאורח), וכניסת משתמש (OAuth) לשכבות הארגון והשכבות המשותפות איתו.
import { altQuery } from './keyboard.js';
import { renderCatalog, renderUrlForm } from './add-sources.js';
import { getSession, signIn, signInPassword, signOut } from './auth.js';

const SEARCH = 'https://www.arcgis.com/sharing/rest/search';
const TYPES = '(type:"Feature Service" OR type:"Map Service")';
const PUBLIC_ORG = '8lB32dT1LAPsoSlg'; // הארגון של רמת הנדיב
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function initAccount(ctx, site) {
  const clientId = site.auth?.clientId || '';
  const { sidebar } = ctx;
  const bar = document.querySelector('.toolbar');
  const btn = document.createElement('button');
  btn.type = 'button'; btn.className = 'tool__btn'; btn.id = 'add-layers-btn'; btn.title = 'הוספת שכבות';
  btn.innerHTML = '<calcite-icon icon="add-layer" scale="s"></calcite-icon><span>הוספת שכבות</span>';
  bar.appendChild(btn);

  const panel = document.createElement('div');
  panel.className = 'acct-panel'; panel.hidden = true;
  document.querySelector('.map-area').appendChild(panel);
  const added = new Set(); // מזהי פריטים שהוספו בחיפוש
  let tab = 'agol', scope = 'org', start = 1, query = '', total = 0;

  const sess = () => getSession();
  const authed = () => !!sess()?.token;
  const q = (s) => panel.querySelector(s);

  async function search(text, from = 1) {
    const s = sess();
    const orgId = s?.orgId || PUBLIC_ORG;
    const parts = [text ? `(${text})` : '', TYPES, scope === 'org' ? `orgid:${orgId}` : ''].filter(Boolean).join(' AND ');
    const p = new URLSearchParams({ q: parts, num: '20', start: String(from), sortField: text ? '' : 'modified', sortOrder: 'desc', f: 'json' });
    if (s?.token) p.set('token', s.token);
    const r = await (await fetch(`${SEARCH}?${p}`)).json();
    if (r.error) throw new Error(r.error.message || 'שגיאת חיפוש');
    return r;
  }

  function render() {
    const s = sess();
    panel.innerHTML = `
      <div class="acct-head"><b>הוספת שכבות</b><button type="button" class="tbl-x" aria-label="סגירה">×</button></div>
      <div class="src-tabs" role="tablist">${[['agol', 'ArcGIS Online'], ['catalog', 'מקורות נוספים'], ['url', 'לפי כתובת']].map(([v, x]) => `<button type="button" role="tab" data-tab="${v}" aria-selected="${tab === v}">${x}</button>`).join('')}</div>
      <div data-other ${tab === 'agol' ? 'hidden' : ''}></div>
      <div data-agol ${tab === 'agol' ? '' : 'hidden'}>
      <div class="acct-user">${s ? `מחובר כ-<b>${esc(s.fullName || s.username)}</b> <button type="button" data-out>יציאה</button>` : `אורח: מוצגות שכבות ציבוריות בלבד. ${clientId ? '<button type="button" data-in>התחברות עם משתמש רמת הנדיב</button>' : ''}`}</div>
      ${!s && !clientId ? `<form class="acct-login" data-login><input name="u" placeholder="שם משתמש ArcGIS Online" autocomplete="username" required style="direction:ltr"><input name="p" type="password" placeholder="סיסמה" autocomplete="current-password" required style="direction:ltr"><button type="submit" class="acct-more">כניסה</button><small>הסיסמה נשלחת ישירות ל-ArcGIS Online ואינה נשמרת באתר. אין תמיכה באימות דו-שלבי.</small></form>` : ''}
      <div class="acct-row">
        <select data-scope aria-label="היקף חיפוש"><option value="org">${s ? 'הארגון שלי (כולל לא ציבוריות)' : 'שכבות ציבוריות של רמת הנדיב'}</option><option value="all">${s ? 'כל ArcGIS Online (ציבורי ומשותף איתי)' : 'כל ArcGIS Online (ציבורי)'}</option></select>
        <input type="search" data-q placeholder="חיפוש שכבה…" aria-label="חיפוש שכבה" value="${esc(query)}">
      </div>
      <div class="acct-msg" data-msg></div>
      <ul class="acct-list" data-list></ul>
      <button type="button" class="acct-more" data-more hidden>עוד תוצאות</button></div>`;
    q('[data-scope]').value = scope;
    q('.tbl-x').addEventListener('click', () => { panel.hidden = true; });
    q('[data-in]')?.addEventListener('click', async () => {
      try { await signIn(clientId); await afterSignIn(); } catch (e) { q('[data-msg]').textContent = e.message; }
    });
    q('[data-login]')?.addEventListener('submit', async (e) => {
      e.preventDefault(); const f = e.target, b = f.querySelector('button'); b.disabled = true; q('[data-msg]').textContent = 'מתחבר…';
      try { await signInPassword(f.u.value.trim(), f.p.value); f.p.value = ''; await afterSignIn(); } catch (err) { f.p.value = ''; b.disabled = false; q('[data-msg]').textContent = err.message; }
    });
    q('[data-out]')?.addEventListener('click', () => { signOut(); afterSignOut(); });
    q('[data-scope]').addEventListener('change', (e) => { scope = e.target.value; run(true); });
    let t; q('[data-q]').addEventListener('input', (e) => { clearTimeout(t); query = e.target.value.trim(); t = setTimeout(() => run(true), 350); });
    q('[data-more]').addEventListener('click', () => run(false));
    panel.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => { tab = b.dataset.tab; render(); }));
    if (tab === 'catalog') renderCatalog(ctx, q('[data-other]'));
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
        const on = ctx.allLayers.some((l) => l.itemId === it.id);
        li.innerHTML = `<div><strong>${esc(it.title)}</strong><small>${esc(it.type === 'Map Service' ? 'שירות מפה' : 'שירות ישויות')} · ${esc(it.owner)} · ${it.access === 'public' ? 'ציבורי' : 'לא ציבורי'}</small></div><button type="button">${on ? 'נוספה' : 'הוסף'}</button>`;
        const b = li.querySelector('button'); b.disabled = on;
        b.addEventListener('click', async () => { b.disabled = true; b.textContent = 'נוספה'; await ctx.addUserLayer('added', it, true); });
        list.appendChild(li);
      });
      start = r.nextStart > 0 ? r.nextStart : -1;
      q('[data-more]').hidden = start < 0;
      msg.textContent = r.results.length || !fresh ? `${total} תוצאות${shown !== query ? ` עבור „${shown}”` : ''}` : 'לא נמצאו שכבות';
    } catch (e) { msg.textContent = e.message; }
  }

  async function loadOrgLayers() { // שכבות הארגון שאינן ציבוריות: מתווספות לרשימת השכבות, כבויות
    const s = sess(); if (!s?.orgId) return;
    ctx.sidebar.addCategory({ id: 'org-private', title: 'שכבות הארגון (למחוברים)', icon: 'lock', color: '#6b4fa0' });
    try {
      const p = new URLSearchParams({ q: `orgid:${s.orgId} AND ${TYPES} AND (access:org OR access:shared OR access:private)`, num: '100', sortField: 'title', sortOrder: 'asc', f: 'json', token: s.token });
      const r = await (await fetch(`${SEARCH}?${p}`)).json();
      (r.results || []).forEach((it) => ctx.addUserLayer('org-private', it, false));
    } catch { /* ממשיכים בלי */ }
  }
  async function afterSignIn() { await loadOrgLayers(); if (!panel.hidden) render(); }
  function afterSignOut() {
    ctx.removeUserLayers(['org-private']);
    if (!panel.hidden) render();
  }

  btn.addEventListener('click', () => {
    document.querySelectorAll('.menu').forEach((m) => { m.hidden = true; });
    if (panel.hidden) { document.querySelector('.map-shell')?.classList.remove('sidebar-open'); render(); }
    panel.hidden = !panel.hidden;
  });
  if (authed()) loadOrgLayers();
}
