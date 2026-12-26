// נגישות משותפת לכל הדפים: דילוג לתוכן, ושם לכל תרשים לפי כותרת הכרטיס שלו (לקוראי מסך).
import { t } from './i18n.js';

export function accessibility(header) {
  const main = document.querySelector('main');
  if (main) {
    main.id ||= 'main';
    const skip = document.createElement('a');
    skip.className = 'skip-link'; skip.href = `#${main.id}`; skip.textContent = t('דילוג לתוכן');
    // בלי לשנות את הכתובת, כי יש דפים שקוראים ממנה את התצוגה
    skip.addEventListener('click', (e) => { e.preventDefault(); main.tabIndex = -1; main.focus(); });
    header.before(skip);
  }
  const name = () => document.querySelectorAll('svg[role="img"]:not([aria-label])').forEach((svg) => {
    const title = svg.closest('section, figure, article')?.querySelector('h2, h3, figcaption')?.textContent.trim();
    svg.setAttribute('aria-label', title ? `${t('תרשים')}: ${title}` : t('תרשים'));
  });
  let waiting = false;
  new MutationObserver(() => { if (waiting) return; waiting = true; setTimeout(() => { waiting = false; name(); }, 300); }).observe(document.body, { childList: true, subtree: true });
  name();
}
