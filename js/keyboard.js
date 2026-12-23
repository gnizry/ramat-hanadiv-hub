// הקלדה בפריסת מקלדת לא נכונה: "gacubhho" במקום "עשבוניים" (ולהפך), כמו ההצעה של גוגל.
// altQuery מחזיר את אותו טקסט כאילו הוקלד בפריסה השנייה (עברית תקנית / אנגלית QWERTY), או '' אם אין מה להמיר
const EN = "qwertyuiopasdfghjkl;'zxcvbnm,./";
const HE = "/'קראטוןםפשדגכעיחלךף,זסבהנמצתץ.";

export function altQuery(q) {
  const toHe = !/[\u0590-\u05FF]/.test(q) && /[a-z]/i.test(q);
  if (!toHe && /[a-z]/i.test(q)) return ''; // טקסט מעורב: לא נוגעים
  const [from, to] = toHe ? [EN, HE] : [HE, EN];
  const out = [...q.toLowerCase()].map((c) => { const i = from.indexOf(c); return i < 0 ? c : to[i]; }).join('');
  return out === q.toLowerCase() ? '' : out;
}
