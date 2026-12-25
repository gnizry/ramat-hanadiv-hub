// שדות עם פרטי קשר אישיים (טלפון, דוא"ל, כתובת מגורים): בשכבות הציבוריות של האטלס הם לא מוצגים ולא מיוצאים.
// זו הגנה בצד התצוגה בלבד. ההגנה האמיתית היא להסתיר אותם בתצוגה (View) ב-ArcGIS Online.
const PRIVATE = /phone|e_?mail|contactdetails|residentaddress|flowerbedaddress|טלפון|דוא"?ל|כתובת מגורים/i;
export const isPrivate = (f) => PRIVATE.test(f.name) || PRIVATE.test(f.alias || '');
export function stripPrivate(meta, features = []) {
  const names = (meta?.fields || []).filter(isPrivate).map((f) => f.name);
  if (!names.length) return;
  meta.fields = meta.fields.filter((f) => !names.includes(f.name));
  features.forEach((ft) => names.forEach((n) => delete ft.properties?.[n]));
}
