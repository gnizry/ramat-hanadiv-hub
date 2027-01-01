// כפתור i לכל כרטיס בניתוחי הנתונים. כרטיס שאין לו הסבר משלו מקבל הסבר לפי סוג התרשים: איך קוראים ומה אפשר ללחוץ.
import { info } from './explain.js';

const KINDS = [
  ['.db-map, .maplibregl-map', 'cMap'], ['.mn-days', 'cDays'], ['.mn-rank', 'cRank'], ['.ch-heat', 'cHeat'], ['.ch-donut', 'cDonut'], ['.ch-stack', 'cStack'], ['.ch-div', 'cDiv'], ['.ch-tree', 'cTree'],
  ['.ld-body', 'cLinked'], ['.dp-links', 'cLinks'], ['.re-counts', 'cSeasons'], ['.hx-rain', 'cRain'], ['.wx-grid, .wx-fig', 'cDots'], ['.cl-h, .cl-story', 'cClimate'], ['.hb-habitat', 'cPick'], ['.ok-pick', 'cPick'],
  ['.ok-acorns', 'cStrip'], ['.ol-bars', 'cRank'], ['.bee-tree', 'cGroups'], ['.bee-favs', 'cSmall'], ['.bee-visit', 'cRank'],
  ['.ig-waffle, .ok-waffle', 'cWaffle'], ['.ig-bubbles, .ig-hive', 'cBubbles'], ['.ig-bump', 'cBump'], ['.ig-matrix, .ig-cal', 'cHeat'], ['.ig-mekko', 'cStack'], ['.ig-multiples, .ig-small', 'cSmall'], ['.ig-race', 'cRace'],
  ['.ch-cols, .ch-bars', 'cBars'], ['.dsh-checks', 'cChecks'], ['table', 'cTable'], ['svg circle', 'cDots'], ['svg rect', 'cBars'], ['svg', 'cLines'],
];
function add(card) {
  const h = card.querySelector(':scope > header h2');
  if (!h || card.querySelector(':scope > header .i-btn')) return;
  // יש כרטיסים שהכותרת שלהם מתעדכנת עם הסינון, ואז ה-i נמחק. לכן בודקים אם הוא קיים ולא אם כבר נוסף
  // סדרות של קווים: גם בהן יש עיגולים קטנים על הקו
  const kind = card.querySelector('.ch-svg polyline') ? 'cLines' : KINDS.find(([sel]) => card.querySelector(sel))?.[1];
  if (!kind) return; // התוכן עוד לא צויר. ננסה שוב בשינוי הבא
  card.dataset.helped = kind;
  h.insertAdjacentHTML('beforeend', info(kind));
}
export function helpCards(root) {
  let wait = 0;
  const run = () => { wait = 0; root.querySelectorAll('.db-card').forEach(add); };
  new MutationObserver(() => { wait ||= requestAnimationFrame(run); }).observe(root, { childList: true, subtree: true });
  run();
}
