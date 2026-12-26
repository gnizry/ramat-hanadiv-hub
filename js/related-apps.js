// "מידע על השכבה": אילו אפליקציות, ניתוחי נתונים, סיפורים ונושאים באטלס האתגרים מציגים את אותם נתונים.
import { lang, t } from './i18n.js';

// הקישור לפי מזהה הפריט של השכבה (8 התווים הראשונים)
const APPS = {
  garden: { url: 'garden.html', title: 'סייר הגן', kind: 'אפליקציה', icon: '🌿', cover: 'assets/apps/tour.jpg', items: ['9562973d', '95c14edb'] },
  birds: { url: 'monitor.html?m=birds', title: 'ניתוח עופות שיר מקננים', kind: 'ניתוח נתונים', icon: '🐦', items: ['02f6248c', 'd8f5631f'], local: 'birds' },
  herb: { url: 'herb.html', title: 'ניתוח סקר עשבוניים', kind: 'ניתוח נתונים', icon: '🌾', items: ['fbb36c23'], local: 'herb' },
  oaks: { url: 'oaks.html', title: 'ניתוח ניטור אלונים', kind: 'ניתוח נתונים', icon: '🌳', cover: 'assets/apps/oaks.jpg', items: ['cc2251eb', '01a1da1c', '458b9b65', 'f986265c'] },
  olives: { url: 'olives.html', title: 'אפליקציית עצי הזית', kind: 'אפליקציה', icon: '🫒', cover: 'assets/apps/olives.jpg', items: ['c950e9fc', '3759be57'] },
  butterflies: { url: 'monitor.html?m=butterflies', title: 'ניתוח ספירת פרפרים', kind: 'ניתוח נתונים', icon: '🦋', items: ['1874dbdd'] },
  bees: { url: 'monitor.html?m=bees', title: 'ניתוח ניטור דבורים', kind: 'ניתוח נתונים', icon: '🐝', items: ['7ebf7e7b', 'cbf7c956'], local: 'bees' },
  gazelles: { url: 'monitor.html?m=gazelles', title: 'ניתוח צבאים וחוגלות', kind: 'ניתוח נתונים', icon: '🦌', items: ['0df7306b'], local: 'gazelles' },
  roadkill: { url: 'monitor.html?m=roadkill', title: 'ניתוח חיות נדרסות', kind: 'ניתוח נתונים', icon: '🚗', items: ['3776e2fe'], local: 'roadkill' },
  phenology: { url: 'monitor.html?m=phenology', title: 'ניתוח ניטור פנולוגי', kind: 'ניתוח נתונים', icon: '🌸', items: ['8afeab90', '899565cc'], local: 'phenology' },
  gardensStory: { url: 'story.html?s=gardens', title: 'סיפור מפה: גני הזיכרון', kind: 'סיפור מפה', icon: '📖', items: ['95c14edb', 'c431bcbe'] },
  cameraStory: { url: 'story.html?s=camera', title: 'סיפור מפה: מצלמות השביל', kind: 'סיפור מפה', icon: '📷', items: ['2a84ca97'] },
  invasiveStory: { url: 'story.html?s=invasive', title: 'סיפור מפה: מינים פולשים', kind: 'סיפור מפה', icon: '📖', items: ['835284bf', 'fd069b86', '7008b796'] },
  treesStory: { url: 'story.html?s=trees', title: 'סיפור מפה: עצים ייחודיים', kind: 'סיפור מפה', icon: '🌳', items: ['4e8d7ade'] },
};

let challenges;
export async function relatedApps(cfg, url) {
  const id = String(cfg.itemId || '').slice(0, 8);
  const found = Object.values(APPS).filter((a) => a.items.includes(id));
  const out = found.map((a) => ({ ...a, title: t(a.title) }));
  // נושאים באטלס האתגרים שהמפה שלהם נשענת על השכבה הזו
  challenges ||= fetch('config/challenges.json').then((r) => r.json()).catch(() => ({ indicators: [] }));
  const locals = new Set(found.map((a) => a.local).filter(Boolean));
  const i = { he: 0, en: 1, ar: 2 }[lang] ?? 0;
  const topics = (await challenges).indicators.filter((x) => x.map?.some((m) => (m.item && String(m.item).slice(0, 8) === id)
    || (m.svc && url.includes(`/${m.svc}/`)) || (m.local && locals.has(m.local))));
  topics.slice(0, 4).forEach((x) => out.push({ url: `challenges.html#t=${x.id}`, title: x.title[i], kind: 'אטלס האתגרים', icon: '🌍' }));
  return out;
}
