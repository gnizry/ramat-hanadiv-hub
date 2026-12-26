// כניסה ל-ArcGIS Online דרך OAuth 2.0 (קוד + PKCE) בחלון קופץ של Esri: הסיסמה מוקלדת רק באתר של Esri ולא עוברת דרך האתר שלנו.
// נדרש Client ID של אפליקציה שנרשמה בפורטל (config/site.json -> auth.clientId); הוא מזהה ציבורי, לא סוד.
const PORTAL = 'https://www.arcgis.com';
const KEY = 'rh.auth';

export const getSession = () => {
  try {
    const s = JSON.parse(sessionStorage.getItem(KEY) || 'null');
    return s && s.expires > Date.now() ? s : null;
  } catch { return null; }
};
// משתמש מחובר של ארגון רמת הנדיב. משמש להצגת דפים שעדיין לא פתוחים לציבור (הסתרה בממשק בלבד, לא אבטחה)
export const isRH = () => getSession()?.orgId === '8lB32dT1LAPsoSlg';
export const signOut = () => sessionStorage.removeItem(KEY);

// מוסיף token לבקשות ל-arcgis.com כשהמשתמש מחובר
export function withToken(url) {
  const s = getSession();
  if (!s?.token || !/(^|\.)arcgis\.com$/.test(new URL(url, location.href).hostname) || /[?&]token=/.test(url)) return url;
  return url + (url.includes('?') ? '&' : '?') + 'token=' + encodeURIComponent(s.token);
}

const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const rnd = (n) => b64url(crypto.getRandomValues(new Uint8Array(n)));
export const redirectUri = () => new URL('oauth-callback.html', location.href).href;

export async function signIn(clientId) {
  const verifier = rnd(48), state = rnd(16);
  const challenge = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  const q = new URLSearchParams({ client_id: clientId, response_type: 'code', redirect_uri: redirectUri(), code_challenge: challenge, code_challenge_method: 'S256', state, expiration: '120', locale: 'he' });
  const w = window.open(`${PORTAL}/sharing/rest/oauth2/authorize?${q}`, 'rh-signin', 'width=480,height=640');
  if (!w) throw new Error('החלון הקופץ נחסם בדפדפן. אפשרו חלונות קופצים לאתר ונסו שוב.');
  const msg = await new Promise((resolve, reject) => {
    const onMsg = (e) => {
      if (e.origin !== location.origin || e.data?.type !== 'rh-oauth') return;
      cleanup(); resolve(e.data);
    };
    const timer = setInterval(() => { if (w.closed) { cleanup(); reject(new Error('ההתחברות בוטלה')); } }, 500);
    const cleanup = () => { clearInterval(timer); removeEventListener('message', onMsg); };
    addEventListener('message', onMsg);
  });
  if (msg.error || msg.state !== state) throw new Error(msg.error_description || msg.error || 'ההתחברות נכשלה');
  const r = await fetch(`${PORTAL}/sharing/rest/oauth2/token`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: clientId, grant_type: 'authorization_code', code: msg.code, redirect_uri: redirectUri(), code_verifier: verifier, f: 'json' }) });
  const t = await r.json();
  if (!t.access_token) throw new Error(t.error?.message || 'קבלת האסימון נכשלה');
  const self = await (await fetch(`${PORTAL}/sharing/rest/community/self?f=json&token=${encodeURIComponent(t.access_token)}`)).json();
  const session = { token: t.access_token, username: t.username || self.username, fullName: self.fullName, orgId: self.orgId, expires: Date.now() + (t.expires_in || 7200) * 1000 - 60000 };
  sessionStorage.setItem(KEY, JSON.stringify(session));
  return session;
}

// כניסה ישירה בשם משתמש וסיסמה (בלי Client ID): הסיסמה נשלחת ל-ArcGIS Online בלבד ואינה נשמרת.
// האסימון קשור לכתובת האתר (referer) ולא ל-IP: קשירה ל-IP נכשלה בשירותים המתארחים (שגיאה 498) כי הבקשות יוצאות מכתובת אחרת. לא עובד עם אימות דו-שלבי.
export async function signInPassword(username, password) {
  const r = await fetch(`${PORTAL}/sharing/rest/generateToken`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ username, password, client: 'referer', referer: location.origin, expiration: '120', f: 'json' }) });
  const t = await r.json();
  if (!t.token) throw new Error(t.error?.code === 400 || t.error?.message ? 'שם משתמש או סיסמה שגויים (או שהחשבון מוגדר עם אימות דו-שלבי)' : 'ההתחברות נכשלה');
  const self = await (await fetch(`${PORTAL}/sharing/rest/community/self?f=json&token=${encodeURIComponent(t.token)}`)).json();
  const session = { token: t.token, username: self.username || username, fullName: self.fullName, orgId: self.orgId, expires: Math.min(t.expires || Infinity, Date.now() + 7200000) - 60000 };
  sessionStorage.setItem(KEY, JSON.stringify(session));
  return session;
}
