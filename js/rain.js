// גשם בחורף (ספטמבר עד מאי) שלפני אביב של שנה נתונה, מתוך data/weather.json.
// station: מדידות התחנה ברמת הנדיב. model: אומדן ERA5, שנמוך בקביעות מהתחנה, ולכן מוכפל ביחס ביניהם.
const MONTHS = [9, 10, 11, 12, 1, 2, 3, 4, 5];
const keys = (year) => MONTHS.map((m) => `${m >= 9 ? year - 1 : year}-${String(m).padStart(2, '0')}`);

export function rainBySeason(W) {
  const model = (k) => (Array.isArray(W.model[k]) ? W.model[k][0] : W.model[k]);
  const full = (year, get) => { const v = keys(year).map(get); return v.every((x) => x != null) ? v.reduce((a, b) => a + b, 0) : null; };
  let station = 0, estimate = 0;
  for (let y = 2004; y <= 2030; y++) {
    const s = full(y, (k) => W.station[k]), m = full(y, model);
    if (s != null && m != null) { station += s; estimate += m; }
  }
  const ratio = estimate ? station / estimate : 1;
  // ערך חודשי (מפתח YYYY-MM): התחנה אם יש, אחרת אומדן מהמודל
  const month = (k) => (W.station[k] != null ? { mm: W.station[k], estimated: false } : model(k) != null ? { mm: model(k) * ratio, estimated: true } : null);
  const season = (year) => {
    const s = full(year, (k) => W.station[k]);
    if (s != null) return { mm: Math.round(s), estimated: false };
    const m = full(year, model);
    return m == null ? null : { mm: Math.round(m * ratio), estimated: true };
  };
  return Object.assign(season, { month });
}
