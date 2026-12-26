// ספירת הפרפרים נערכת כל שנה סביב חול המועד פסח. תאריך החג הלועזי משתנה, ולכן משווים בין שנים לפי המרחק ממנו.
const HEBREW = new Intl.DateTimeFormat('en-US-u-ca-hebrew', { month: 'long', day: 'numeric', timeZone: 'UTC' });
const DAY = 864e5, cache = new Map();

// היום הראשון של פסח (ט"ו בניסן) בשנה לועזית
export function pesach(year) {
  if (!cache.has(year)) {
    for (let d = Date.UTC(year, 2, 20); d < Date.UTC(year, 4, 1); d += DAY) {
      const parts = Object.fromEntries(HEBREW.formatToParts(d).map((p) => [p.type, p.value]));
      if (parts.month === 'Nisan' && parts.day === '15') { cache.set(year, d); break; }
    }
  }
  return cache.get(year);
}
// כמה ימים אחרי פסח (שלילי: לפניו). date הוא תאריך מקומי או מחרוזת YYYY-MM-DD
export function fromPesach(date) {
  const d = typeof date === 'string' ? Date.parse(`${date}T00:00:00Z`) : Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  return Math.round((d - pesach(new Date(d).getUTCFullYear())) / DAY);
}
