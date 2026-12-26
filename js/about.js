// דף האודות: כרטיס לכל סקר ניטור, עם טווח השנים ומספר הרשומות מתוך קובצי ניתוחי הנתונים.
import { t } from './i18n.js';
import { getJSON } from './own-common.js';

const SURVEYS = [
  { id: 'birds', title: 'סקר קינון ציפורי שיר', href: 'birds.html', dates: (D) => D.obs.map((o) => D.days[o[1]]) },
  { id: 'phenology', title: 'ניטור פנולוגי', href: 'monitor.html?m=phenology' },
  { id: 'bees', title: 'ניטור דבורים', href: 'monitor.html?m=bees' },
  { id: 'gazelles', title: 'סקר צבאים וחוגלות', href: 'monitor.html?m=gazelles' },
  { id: 'herb', title: 'סקר עשבוניים', href: 'herb.html', dates: (D) => D.visits.map((v) => String(D.years[v[3]] ?? v[3])), unit: 'ביקורים בריבועי דגימה' },
  { id: 'roadkill', title: 'דריסות בעלי חיים', href: 'monitor.html?m=roadkill' },
];

Promise.all(SURVEYS.map(async (s) => {
  const D = await getJSON(`data/${s.id}.json`);
  const dates = s.dates ? s.dates(D) : D.rows.map((r) => r[0]);
  const years = [...new Set(dates.map((d) => d.slice(0, 4)))].sort();
  return `<a class="card" href="${s.href}"><h3>${t(s.title)}</h3><p><bdi dir="ltr">${years[0]}–${years.at(-1)}</bdi></p><span class="card__count">${dates.length.toLocaleString()} ${t(s.unit || 'רשומות')}</span></a>`;
})).then((cards) => {
  const box = document.getElementById('surveys');
  box.querySelector('.cards').innerHTML = cards.join('');
  box.hidden = false;
}).catch((e) => console.warn('about', e));
