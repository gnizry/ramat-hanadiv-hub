// שדות עם פרטי קשר אישיים (טלפון, דוא"ל, כתובת מגורים): בשכבות הציבוריות של האטלס הם לא מוצגים ולא מיוצאים.
// זו הגנה בצד התצוגה בלבד. ההגנה האמיתית היא להסתיר אותם בתצוגה (View) ב-ArcGIS Online.
const PRIVATE = /phone|e_?mail|contactdetails|residentaddress|flowerbedaddress|טלפון|דוא"?ל|כתובת מגורים/i;
export const isPrivate = (f) => PRIVATE.test(f.name) || PRIVATE.test(f.alias || '');
// בהורדת טבלאות מלאות מדף ניתוח הנתונים מושמטים גם שמות משתמש של עורכים ובעלי עצים
export const isHidden = (f) => isPrivate(f) || /^(creator|editor|created_user|last_edited_user)$|treeowner/i.test(f.name);
export function stripPrivate(meta, features = []) {
  const names = (meta?.fields || []).filter(isPrivate).map((f) => f.name);
  if (!names.length) return;
  meta.fields = meta.fields.filter((f) => !names.includes(f.name));
  features.forEach((ft) => names.forEach((n) => delete ft.properties?.[n]));
}
