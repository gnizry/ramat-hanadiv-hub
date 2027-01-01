// תפריט "כלים": רשימה בקבוצות, לכל כלי אייקון, שם ושורת הסבר. נפתח צמוד לסרגל הכלים ולא מסתיר את החיפוש.
import { TOOLS } from './an-tools.js';
import { altQuery } from './keyboard.js';

// מילים נוספות שאנשים עשויים לחפש, לפי הכלי
const WORDS = {
  '[data-ms="line"]': 'מרחק שטח סרגל distance area', '[data-ms="profile"]': 'גובה שיפוע חתך elevation', '[data-tr="open"]': 'גובה שיפוע שביל מסלול trail',
  '[data-sg="los"]': 'תצפית ראות', '[data-sg="view"]': 'תצפית ראות', '[data-rs="open"]': 'לווין NDVI שריפה חישה', '[data-sky="open"]': 'שמיים שמש שקיעה',
  '[data-wx="open"]': 'גשם טמפרטורה rain', '[data-wm="open"]': 'מכ״ם ענן גשם radar', '[data-wx="fire"]': 'שריפה אש fire', '[data-t="share"]': 'קישור ברקוד link', '[data-t="goto"]': 'נ.צ נקודת ציון רשת coordinates',
  '[data-t="draw"]': 'סימון טקסט שרטוט', '[data-t="swipe"]': 'היסטוריה אורתופוטו השוואה', '[data-fd="field"]': 'GPS מיקום אופליין offline', '[data-hy="open"]': 'נחל ניקוז הצפה מים', '[data-ld="open"]': 'לידאר ענן נקודות lidar',
  '[data-trip="open"]': 'טיול מסלול הליכה', '[data-cad="open"]': 'DWG DXF קובץ ייבוא העלאה shapefile', '[data-t="export"]': 'הורדה שמירה download', '[data-an="toolbox"]': 'ניתוח מרחבי analysis',
};
const GROUPS = [
  ['מה נמצא איפה', [
    ['[data-ex="now"]', 'tree', 'מה פורח בתקופה הזו, ואיפה'],
    ['[data-ex="years"]', 'clock', 'סקר לפי שנים, בהנפשה, עם הגשם'],
    ['[data-ex="here"]', 'information', 'מה יש סביב נקודה שתבחרו'],
    ['[data-ex="near"]', 'pin-tear', 'האתרים הקרובים אליכם ומרחקם'],
    ['[data-an="toolbox"]', 'filter', '24 כלים להפעלה על שכבות'],
    ['[data-ex="heat"]', 'heat-chart', 'איפה מרוכזות הנקודות'],
  ]],
  ['מדידה', [
    ['[data-ms="line"]', 'measure', 'אורך קו, ובסגירת הצורה גם שטח'],
    ['[data-ms="circle"]', 'circle', 'רדיוס, שטח והיקף של עיגול'],
    ['[data-ms="profile"]', 'graph-time-series', 'גרף גבהים לאורך קו'],
  ]],
  ['גובה ונוף', [
    ['[data-tr="open"]', 'altitude', 'עליות וירידות בשביל קיים'],
    ['[data-sg="los"]', 'line-of-sight', 'האם רואים מנקודה לנקודה'],
    ['[data-sg="view"]', 'view-visible', 'כל השטח שרואים מנקודה'],
  ]],
  ['לוויין ומזג אוויר', [
    ['[data-rs="open"]', 'satellite-3', 'צמחייה, לחות ושריפות לאורך זמן'],
    ['[data-sky="open"]', 'brightness', 'עננים, גשם, שלג ואור לפי שעה'],
    ['[data-wm="open"]', 'play', 'מפה מונפשת: תחזית, היסטוריה ולוויין'],
    ['[data-wx="open"]', 'partly-cloudy', 'תחזית והיסטוריית משקעים'],
    ['[data-wx="fire"]', 'exclamation-mark-triangle', 'הערכה יומית ושבועית לפי מזג האוויר'],
  ]],
  ['שיתוף וכלי מפה', [
    ['[data-t="share"]', 'share', 'קישור וקוד QR למפה הזו'],
    ['[data-t="goto"]', 'gps-on', 'מעבר לנקודה לפי מספרים'],
    ['[data-t="draw"]', 'pencil', 'סימון והוספת טקסט על המפה'],
    ['[data-t="swipe"]', 'compare', 'וילון, עדשה וציר זמן בין שנים'],
    ['[data-fd="field"]', 'gps-on', 'המיקום שלי, מה קרוב, ושמירה ללא קליטה'],
    ['[data-fd="report"]', 'exclamation-mark-triangle', 'מפגע או תצפית עם תמונה ומיקום'],
    ['[data-hy="open"]', 'water-drop', 'ערוצי זרימה, אגני ניקוז ואומדן נגר'],
    ['[data-ld="open"]', 'cube', 'סיווג צומח וגבהים מענן הנקודות'],
    ['[data-trip="open"]', 'walking-distance', 'מסלול לאורך השבילים, זמן הליכה ו-GPX'],
    ['[data-rep="open"]', 'file-report', 'סיכום של שטח מסומן, להדפסה ו-PDF'],
    ['[data-cad="open"]', 'file-cad', 'אוטוקאד, SHP, KML, GPX, Excel וייצוא'],
    ['[data-t="export"]', 'download', 'הורדת מה שמוצג כקובץ'],
  ]],
];
export function arrangeToolsMenu(ctx) {
  const menu = document.querySelector('#tools-menu');
  GROUPS.forEach(([title, items]) => {
    const head = document.createElement('div'); head.className = 'menu__head'; head.textContent = title;
    menu.append(head);
    items.forEach(([selector, icon, about]) => {
      const button = menu.querySelector(selector);
      if (!button) return;
      menu.append(button); // קודם מעבירים ורק אז מוסיפים אייקון, אחרת calcite זורק שגיאה
      const name = button.textContent;
      button.innerHTML = `<calcite-icon icon="${icon}" scale="s" preload></calcite-icon><b></b><small></small>`;
      button.querySelector('b').textContent = name;
      button.querySelector('small').textContent = about;
      button.dataset.find = `${name} ${about} ${title} ${WORDS[selector] || ''}`; // גם בעברית, כשהממשק בשפה אחרת
    });
  });
  addSearch(menu, ctx);
}

// חיפוש בראש התפריט: בכל הכלים, וגם ב-24 כלי הניתוח שנפתחים ישר מכאן
function addSearch(menu, ctx) {
  const head = document.createElement('div'); head.className = 'menu__head'; head.textContent = 'כלי ניתוח'; head.hidden = true;
  menu.append(head);
  TOOLS.forEach((tool) => {
    const b = document.createElement('button'); b.type = 'button'; b.hidden = true; b.className = 'is-sub';
    b.innerHTML = '<i aria-hidden="true"></i><b></b><small></small>';
    b.querySelector('i').textContent = tool.icon; b.querySelector('b').textContent = tool.name; b.querySelector('small').textContent = tool.desc;
    b.dataset.find = `${tool.name} ${tool.desc}`;
    b.addEventListener('click', () => { menu.hidden = true; ctx.openTool(tool.id); });
    menu.append(b);
  });
  const bar = document.createElement('div'); bar.className = 'menu__find';
  bar.innerHTML = '<input type="search" placeholder="חיפוש כלי…" aria-label="חיפוש כלי" autocomplete="off">';
  const none = document.createElement('p'); none.className = 'menu__none'; none.textContent = 'לא נמצאו כלים מתאימים'; none.hidden = true;
  menu.prepend(bar); menu.append(none);
  const input = bar.firstChild, tools = [...menu.querySelectorAll('button')];
  const visible = () => tools.filter((b) => !b.hidden);
  const hits = (b, text) => { const all = `${b.textContent} ${b.dataset.find || ''}`.toLowerCase(); return text.split(/\s+/).every((w) => all.includes(w)); };
  function filter() {
    let text = input.value.trim().toLowerCase();
    if (text && !tools.some((b) => hits(b, text))) text = altQuery(text) || text; // הוקלד בפריסת מקלדת אחרת
    tools.forEach((b) => { b.hidden = text ? !hits(b, text) : b.classList.contains('is-sub'); });
    // כותרת של קבוצה מוצגת רק כשיש בה כלי גלוי
    menu.querySelectorAll('.menu__head').forEach((h) => { let n = h.nextElementSibling; while (n?.matches('button') && n.hidden) n = n.nextElementSibling; h.hidden = !n?.matches('button'); });
    none.hidden = visible().length > 0;
    menu.scrollTop = 0;
  }
  input.addEventListener('input', filter);
  menu.addEventListener('keydown', (e) => {
    const list = visible(), at = list.indexOf(document.activeElement);
    if (e.key === 'Enter' && e.target === input) { e.preventDefault(); if (input.value.trim()) list[0]?.click(); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); list[Math.min(at + 1, list.length - 1)]?.focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); if (at > 0) list[at - 1].focus(); else input.focus(); }
    else if (e.key === 'Escape') { e.stopPropagation(); if (input.value) { input.value = ''; filter(); input.focus(); } else { menu.hidden = true; document.querySelector('#tools-btn')?.focus(); } }
  });
  // בכל פתיחה מתחילים מרשימה מלאה. במחשב אפשר להקליד מיד, ובטלפון המקלדת לא קופצת
  new MutationObserver(() => {
    if (menu.hidden) return;
    input.value = ''; filter();
    if (matchMedia('(pointer: fine)').matches) input.focus({ preventScroll: true });
  }).observe(menu, { attributes: true, attributeFilter: ['hidden'] });
}
