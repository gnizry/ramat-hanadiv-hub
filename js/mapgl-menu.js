// תפריט "כלים": רשימה בקבוצות, לכל כלי אייקון, שם ושורת הסבר. נפתח צמוד לסרגל הכלים ולא מסתיר את החיפוש.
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
export function arrangeToolsMenu() {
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
    });
  });
}
