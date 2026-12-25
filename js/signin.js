// התחברות למשתמשי רמת הנדיב מהכותרת (בכל הדפים). אחרי כניסה נשלח האירוע rh-auth, והאטלס מוסיף את שכבות הארגון.
import { getSession, signIn, signInPassword, signOut } from './auth.js';
import { t } from './i18n.js';

const changed = () => window.dispatchEvent(new CustomEvent('rh-auth'));
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function signinControl(clientId = '') {
  const wrap = document.createElement('div'); wrap.className = 'signin';
  wrap.innerHTML = '<button type="button" class="signin__btn" aria-haspopup="true" aria-expanded="false"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M12 12a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9Zm0 2c-4.4 0-8 2.2-8 5v2h16v-2c0-2.8-3.6-5-8-5Z"/></svg><span></span></button><div class="signin__panel" hidden></div>';
  const btn = wrap.querySelector('.signin__btn'), label = btn.querySelector('span'), panel = wrap.querySelector('.signin__panel');
  const show = (open) => { panel.hidden = !open; btn.setAttribute('aria-expanded', String(open)); };

  function render() {
    const s = getSession();
    const text = s ? (s.fullName || s.username).split(' ')[0] : ''; // בלי חיבור: רק סמל
    label.textContent = text; label.toggleAttribute('data-i18n-skip', !!s);
    btn.classList.toggle('is-on', !!s);
    btn.title = s ? `${t('מחובר כ-')}${s.fullName || s.username}` : t('התחברות עם חשבון ArcGIS Online'); btn.setAttribute('aria-label', btn.title);
    panel.innerHTML = s
      ? `<p>מחובר כ-<b data-i18n-skip>${esc(s.fullName || s.username)}</b></p><p class="signin__note">השכבות שלכם מופיעות ברשימת השכבות באטלס. שכבות מהקבוצות ומהארגון נמצאות ב"הוספת שכבות".</p><button type="button" class="signin__go" data-out>יציאה</button>`
      : `<b>התחברות עם חשבון ArcGIS Online</b><p class="signin__note">אפשר להיכנס עם כל חשבון, גם מארגון אחר. אחרי הכניסה מופיעות באטלס השכבות שיש לכם גישה אליהן.</p>${clientId
        ? '<button type="button" class="signin__go" data-in>כניסה דרך ArcGIS Online</button>'
        : '<form><input name="u" placeholder="שם משתמש ArcGIS Online" autocomplete="username" required><input name="p" type="password" placeholder="סיסמה" autocomplete="current-password" required><button type="submit" class="signin__go">כניסה</button></form><p class="signin__note">הסיסמה נשלחת ישירות ל-ArcGIS Online ואינה נשמרת באתר. אין תמיכה באימות דו-שלבי.</p>'}<p class="signin__msg" role="status"></p>`;
    const msg = panel.querySelector('.signin__msg');
    panel.querySelector('[data-out]')?.addEventListener('click', () => { signOut(); render(); show(false); changed(); });
    panel.querySelector('[data-in]')?.addEventListener('click', async () => {
      try { await signIn(clientId); render(); show(false); changed(); } catch (e) { msg.textContent = e.message; }
    });
    panel.querySelector('form')?.addEventListener('submit', async (e) => {
      e.preventDefault(); const f = e.target, b = f.querySelector('button'); b.disabled = true; msg.textContent = t('מתחבר…');
      try { await signInPassword(f.u.value.trim(), f.p.value); f.p.value = ''; render(); show(false); changed(); }
      catch (err) { f.p.value = ''; b.disabled = false; msg.textContent = t(err.message); }
    });
  }
  btn.addEventListener('click', () => { const open = panel.hidden; if (open) render(); show(open); });
  document.addEventListener('click', (e) => { if (!e.composedPath().includes(wrap)) show(false); });
  window.addEventListener('rh-signin-open', () => { render(); setTimeout(() => show(true)); });
  render();
  return wrap;
}
