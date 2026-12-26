// אקורדיון עדין (שברון בצד הסוף) וטקסט ארוך שמתקפל, לשימוש בכרטיסי מידע
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const acc = (title, body, count) => `<details class="acc"><summary><span>${title}</span>${count != null ? `<em>${count}</em>` : ''}</summary><div class="acc-body">${body}</div></details>`;
// טקסט קצר מוצג כמו שהוא, טקסט ארוך מקופל עם שתי שורות ראשונות בכותרת
export function textBlock(title, text) {
  if (!text) return '';
  if (text.length <= 180) return `<section class="li-text"><h3>${title}</h3><p dir="auto" data-i18n-skip>${esc(text)}</p></section>`;
  return `<details class="acc li-long"><summary><span><b>${title}</b><small dir="auto" data-i18n-skip>${esc(text.slice(0, 160))}…</small></span></summary><div class="acc-body" dir="auto" data-i18n-skip>${esc(text)}</div></details>`;
}
