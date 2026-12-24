// תצוגת רחוב: דמות שגוררים אל המפה (או לוחצים ואז בוחרים נקודה), ו-Google Street View נפתח בלשונית חדשה.
// בלשונית נפרדת ולא בחלון בתוך האתר: תנאי Google אוסרים להציג את Street View באותו מסך עם מפה שאינה שלהם.
// הקישור הוא Maps URL רשמי, ללא מפתח וללא עלות: https://developers.google.com/maps/documentation/urls/get-started
import { t } from './i18n.js';

const PERSON = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="M21,9H15V22H13V16H11V22H9V9H3V7H21M12,2A2,2 0 0,1 14,4A2,2 0 0,1 12,6C10.89,6 10,5.1 10,4C10,2.89 10.89,2 12,2Z"/></svg>';
const panoUrl = ({ lat, lng }) => `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${lat.toFixed(6)},${lng.toFixed(6)}`;
const POPUPS = 'אם לא נפתחת לשונית, אשרו בדפדפן חלונות קופצים (pop-ups) לאתר הזה.';

export function initStreetView(map) {
  // אזורי הכיסוי (הקווים הכחולים) מוצגים רק במפה של Google עצמה: פותחים אותה באותו אזור עם שכבת Street View.
  // הזום של Google גדול באחד מזה של MapLibre.
  const coverageUrl = () => { const c = map.getCenter(); return `https://www.google.com/maps/@${c.lat.toFixed(5)},${c.lng.toFixed(5)},${Math.max(14, Math.round(map.getZoom() + 1))}z/data=!5m1!1e5`; };
  const box = document.createElement('div'); box.className = 'maplibregl-ctrl maplibregl-ctrl-group';
  const title = t('תצוגת רחוב (Google Street View)');
  box.innerHTML = `<button type="button" class="sv-btn" title="${title}" aria-label="${title}" aria-pressed="false">${PERSON}</button>`;
  const btn = box.firstChild, area = document.querySelector('.map-area');
  let hint, ghost, from, dragged = false, note;

  // בלי 'noopener' בקריאה, כדי לדעת אם הדפדפן חסם את החלון (ואז מציגים הסבר וקישור ישיר)
  function open(lngLat) {
    note?.remove();
    const url = panoUrl(lngLat), w = window.open(url, '_blank');
    if (w) { w.opener = null; return; }
    note = area.appendChild(Object.assign(document.createElement('div'), { className: 'sv-hint', textContent: t('הדפדפן חסם את החלון.') + ' ' + t(POPUPS) }));
    const a = note.appendChild(Object.assign(document.createElement('a'), { href: url, target: '_blank', rel: 'noopener', textContent: t('פתיחת תצוגת הרחוב') }));
    const x = note.appendChild(Object.assign(document.createElement('button'), { type: 'button', textContent: '×' }));
    x.setAttribute('aria-label', t('סגירה'));
    a.addEventListener('click', () => note.remove()); x.addEventListener('click', () => note.remove());
  }

  const onPick = (e) => { open(e.lngLat); stop(); };
  const onKey = (e) => { if (e.key === 'Escape') stop(); };
  function start() {
    note?.remove();
    window.__drawing = true; // לחיצה על המפה לא תפתח חלון מידע
    btn.setAttribute('aria-pressed', 'true');
    map.getCanvas().style.cursor = 'crosshair';
    hint = area.appendChild(Object.assign(document.createElement('div'), { className: 'sv-hint', textContent: t('לחצו על נקודה במפה לתצוגת רחוב (Esc לביטול)') }));
    hint.appendChild(Object.assign(document.createElement('div'), { textContent: t('גני הזיכרון ושביל ישראל ממופים בתצוגת רחוב.') }));
    const link = hint.appendChild(Object.assign(document.createElement('a'), { textContent: t('איפה יש כיסוי?'), target: '_blank', rel: 'noopener' }));
    const view = () => { link.href = coverageUrl(); }; // לפי המבט הנוכחי, גם אם המפה זזה
    link.addEventListener('pointerdown', view); link.addEventListener('focus', view); view();
    hint.appendChild(Object.assign(document.createElement('small'), { textContent: t(POPUPS) }));
    map.once('click', onPick);
    document.addEventListener('keydown', onKey);
  }
  function stop() {
    window.__drawing = false;
    btn.setAttribute('aria-pressed', 'false');
    map.getCanvas().style.cursor = '';
    hint?.remove(); hint = null;
    map.off('click', onPick);
    document.removeEventListener('keydown', onKey);
  }

  // גרירה של הדמות אל המפה, כמו במפות Google
  btn.addEventListener('pointerdown', (e) => { from = [e.clientX, e.clientY]; dragged = false; btn.setPointerCapture(e.pointerId); });
  btn.addEventListener('pointermove', (e) => {
    if (!from) return;
    if (!dragged && Math.hypot(e.clientX - from[0], e.clientY - from[1]) < 6) return;
    dragged = true;
    ghost ||= document.body.appendChild(Object.assign(document.createElement('div'), { className: 'sv-ghost', innerHTML: PERSON }));
    ghost.style.transform = `translate(${e.clientX - 17}px, ${e.clientY - 34}px)`;
  });
  const release = (e) => {
    from = null; ghost?.remove(); ghost = null;
    if (!dragged || e.type === 'pointercancel') return;
    const canvas = map.getCanvas(), r = canvas.getBoundingClientRect();
    if (document.elementFromPoint(e.clientX, e.clientY) === canvas) { stop(); open(map.unproject([e.clientX - r.left, e.clientY - r.top])); }
  };
  btn.addEventListener('pointerup', release);
  btn.addEventListener('pointercancel', release);
  btn.addEventListener('click', () => {
    if (dragged) { dragged = false; return; }
    if (hint) stop(); else if (!window.__measuring && !window.__drawing) start();
  });

  map.addControl({ onAdd: () => box, onRemove: () => box.remove() }, 'bottom-left');
}
