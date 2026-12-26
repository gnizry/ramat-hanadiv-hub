// ייצוא טבלה ל-Excel ול-CSV, בדפדפן בלבד
import { tableWorkbook } from './xlsx-export.js';
import { t, lang } from './i18n.js';

const save = (blob, name) => {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name.replace(/[\\/:*?"<>|]+/g, ' ').trim(); a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
};
// ערך טקסט שמתחיל בסימן של נוסחה מקבל גרש, כדי שאקסל לא יריץ אותו
const csvCell = (v) => `"${String(typeof v === 'string' && /^([=+@]|-(?!\d))/.test(v) ? `'${v}` : v ?? '').replace(/"/g, '""')}"`;

// get() מחזיר { name, header, rows, rtl } ברגע הלחיצה
export function exportButtons(host, get) {
  if (!host || host.childElementCount) return;
  host.innerHTML = '<button type="button" class="tbl-btn" data-x="xlsx" title="הורדה ל-Excel">Excel</button><button type="button" class="tbl-btn" data-x="csv" title="הורדה כקובץ CSV">CSV</button>';
  host.addEventListener('click', async (e) => {
    const kind = e.target.closest('[data-x]')?.dataset.x; if (!kind) return;
    const { name, header, rows, rtl = lang !== 'en' } = get();
    if (kind === 'csv') save(new Blob(['\ufeff' + [header, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n')], { type: 'text/csv' }), `${name}.csv`);
    else save(await tableWorkbook(t('נתונים'), header, rows, rtl), `${name}.xlsx`);
  });
}
