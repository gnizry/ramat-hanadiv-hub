// כשהדפדפן לא יכול לצייר מפה (WebGL כבוי או קרס): הודעה ברורה עם מה לעשות, במקום מסך ריק.
import { t } from './i18n.js';

let ok;
export function canDraw() {
  if (ok === undefined) { const c = document.createElement('canvas'), g = c.getContext('webgl2') || c.getContext('webgl'); ok = !!g; g?.getExtension('WEBGL_lose_context')?.loseContext(); }
  return ok;
}

export function noMapCard() {
  const chrome = /Chrome\//.test(navigator.userAgent) && !/Mobile|Edg\/|OPR\//.test(navigator.userAgent);
  const el = document.createElement('div');
  el.className = 'gl-off'; el.setAttribute('role', 'alert');
  el.innerHTML = `<strong>${t('הדפדפן לא מצליח להציג מפה כרגע')}</strong>
    <p>${t('תצוגת הגרפיקה (WebGL) כבויה או נתקעה בדפדפן. שאר האתר עובד כרגיל.')}</p>
    <ol><li>${t('סגרו את כל חלונות הדפדפן ופתחו אותו מחדש. רענון הדף לא מספיק.')}${chrome ? ` ${t('בכרום אפשר להקליד בשורת הכתובת')} <code dir="ltr">chrome://restart</code>.` : ''}</li>
    <li>${t('אם זה חוזר, ודאו שהאצת הגרפיקה דולקת בהגדרות המערכת של הדפדפן.')}${chrome ? ' <code dir="ltr">chrome://settings/system</code>' : ''}</li></ol>`;
  return el;
}

// במקום מפה קטנה בתוך דף ניתוח: "מפה" שלא עושה כלום, כדי שהתרשימים והטבלאות ימשיכו לעבוד
export function silentMap(container) {
  const host = typeof container === 'string' ? document.getElementById(container) : container;
  host?.replaceChildren(noMapCard());
  const stub = new Proxy(function () {}, { get: (_, k) => (k === 'then' ? undefined : k === Symbol.toPrimitive ? () => 0 : k === Symbol.iterator ? function* () {} : stub), apply: () => stub, set: () => true });
  return stub;
}
