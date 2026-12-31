// העמודים של ניתוחי נתונים שמחולקים לשני קבצים: דף השאלות (למשל birds.html) וחקר הנתונים (monitor.html?m=birds).
// שניהם מציגים אותו תפריט צד, כדי שהמעבר ביניהם ירגיש כמו אפליקציה אחת.
// pages: [מזהה, כותרת, אייקון]. group: 1 = ממצאים, 2 = חקר ונתונים.
export const APPS = {
  birds: { url: 'birds.html', param: 'view', title: 'סקר קינון ציפורי שיר', season: true, pages: [
    ['overview', 'מה המצב?', 'dashboard'], ['trends', 'מה משתנה?', 'graph-time-series'], ['community', 'הרכב החברה', 'graph-scatter-plot'], ['young', 'צעירים וקינון', 'organization'], ['map', 'איפה?', 'map'], ['species', 'כל המינים', 'list'], ['quality', 'כמה לסמוך?', 'check-shield']] },
  herb: { url: 'herb.html', param: 'view', title: 'סקר עשבוניים', pages: [
    ['overview', 'מה המצב?', 'dashboard'], ['composition', 'אתר או טיפול?', 'graph-scatter-plot'], ['treatment', 'מה הטיפול עושה?', 'compare'], ['trends', 'מה משתנה?', 'graph-time-series'], ['habitats', 'מה גדל איפה?', 'organization'], ['explore', 'חלקה, חתך וריבוע', 'map'], ['charts', 'לעומק', 'graph-bar'], ['quality', 'כמה לסמוך?', 'check-shield']] },
  butterflies: { url: 'dashboard.html?d=butterflies', param: 'page', title: 'ספירת הפרפרים הגדולה', pages: [
    ['overview', 'מה המצב?', 'dashboard'], ['time', 'מתי סופרים?', 'clock'], ['compare', 'מה השתנה?', 'compare'], ['species', 'אילו מינים?', 'organization'], ['map', 'איפה?', 'map'], ['people', 'מי ובאיזה נוף?', 'users'], ['reports', 'כל הדיווחים', 'list'], ['quality', 'כמה לסמוך?', 'check-shield']] },
};
// העמודים של monitor.html שמצטרפים לתפריט של האפליקציה
const EXTRA = [['info', 'גלריית תרשימים', 'pie-chart'], ['season', 'מתי?', 'clock'], ['breakdown', 'חקר לפי חתכים', 'sliders-horizontal'], ['data', 'כל הנתונים', 'table']];
const GROUP_2 = ['info', 'season', 'gallery', 'breakdown', 'explore', 'charts', 'reports', 'data', 'tree', 'quality'];
export const groupOf = (id) => (GROUP_2.includes(id) ? 2 : 1);

// התפריט המלא של אפליקציה כזו: עמודים שקיימים בדף הנוכחי מקבלים את התוכן שלהם (own), והשאר הם קישורים
// here = 'home' בדף השאלות, 'monitor' בדף החקר
export function appMenu(name, here, own) {
  const app = APPS[name], out = [];
  const put = (list, mine, link) => list.forEach(([id, title, icon]) => out.push(mine ? (own[id] ? { id, title, icon, nodes: own[id] } : null) : { href: link(id), title, icon, group: groupOf(id) }));
  const main = app.pages.filter(([id]) => id !== 'quality'), last = app.pages.filter(([id]) => id === 'quality');
  const home = (id) => `${app.url}#${app.param}=${id}`, extra = (id) => `monitor.html?m=${name}#view=${id}`;
  put(main, here === 'home', home); put(EXTRA.filter(([id]) => id !== 'season' || app.season), here === 'monitor', extra); put(last, here === 'home', home);
  return out.filter(Boolean);
}
