// סידור תפריט "כלים": קבוצות עם כותרת, בשתי עמודות, כך שהכל נכנס למסך.
const GROUPS = [
  ['חקירה וניתוח', ['[data-ex="here"]', '[data-ex="near"]', '[data-ex="heat"]', '[data-an="query"]']],
  ['שטח ונוף', ['[data-tr="open"]', '[data-sg="los"]', '[data-sg="view"]']],
  ['לוויין ומזג אוויר', ['[data-rs="open"]', '[data-wx="open"]']],
  ['כלי מפה', ['[data-t="share"]', '[data-t="goto"]', '[data-t="draw"]', '[data-t="swipe"]', '[data-t="export"]']],
];
export function arrangeToolsMenu() {
  const menu = document.querySelector('#tools-menu');
  GROUPS.forEach(([title, selectors]) => {
    const head = document.createElement('div'); head.className = 'menu__head'; head.textContent = title;
    menu.append(head, ...selectors.map((s) => menu.querySelector(s)).filter(Boolean));
  });
}
