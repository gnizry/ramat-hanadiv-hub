// שומר על דפי המפה: הודעה כשאין תצוגת גרפיקה, וטעינה מחדש כשבדפדפן נשארו קבצים מגרסה קודמת.
import { canDraw, noMapCard } from './no-map.js';

const show = () => {
  const host = document.querySelector('.map-area, #gd-map');
  if (host && !host.querySelector('.gl-off')) host.append(noMapCard());
};
if (!canDraw()) show();

// הגרפיקה נפלה באמצע העבודה: מחכים רגע, כי לרוב הדפדפן משחזר אותה לבד
let timer;
document.addEventListener('webglcontextlost', (e) => { if (e.target.isConnected && e.target.matches('.maplibregl-canvas')) { clearTimeout(timer); timer = setTimeout(show, 6000); } }, true);
document.addEventListener('webglcontextrestored', () => { clearTimeout(timer); document.querySelector('.gl-off')?.remove(); }, true);

// אחרי עדכון של האתר ייתכן שחלק מהקבצים ישנים וחלק חדשים, ואז הדף לא עולה. מביאים את כולם מחדש, פעם אחת
const KEY = 'rh.fresh';
window.addEventListener('error', async (e) => {
  if (!/does not provide an export|import not found|ambiguous|doesn't provide an export|Importing binding name/i.test(e.message || '')) return;
  try { if (Date.now() - (+sessionStorage.getItem(KEY) || 0) < 60000) return; sessionStorage.setItem(KEY, Date.now()); } catch { return; }
  const own = performance.getEntriesByType('resource').map((r) => r.name).filter((u) => u.startsWith(location.origin) && /\.(js|css|json)(\?|$)/.test(u));
  await Promise.allSettled([...new Set(own)].map((u) => fetch(u, { cache: 'reload' })));
  location.reload();
});
