// ספירת הפרפרים היא של אגודת חובבי הפרפרים בישראל ומתארחת בחשבון של רמת הנדיב.
// בכל מקום שמוצגים בו הנתונים מציגים את הקרדיט שלה, כדי שלא ייראה כאילו זה פרויקט של רמת הנדיב בלבד.
import { t } from './i18n.js';

export const BUTTERFLY_ITEM = '1874dbdd25574fda9f93222dbb6eba2b';
export const BUTTERFLY_SOCIETY = 'אגודת חובבי הפרפרים בישראל';
const SITE = 'https://agudatparpar.wixsite.com/aguda';
const LOGO = 'assets/partners/butterfly-society.png';

// תיבת קרדיט: לוגו, מי מוביל, מי שותף וקישור לאתר האגודה
export const butterflyCredit = (cls = '') => `<aside class="partner ${cls}">
  <a href="${SITE}" target="_blank" rel="noopener"><img src="${LOGO}" width="84" height="84" alt="${t('לוגו אגודת חובבי הפרפרים בישראל')}"></a>
  <div><b>${t('ספירת הפרפרים הגדולה: של אגודת חובבי הפרפרים בישראל')}</b>
  <p>${t('האגודה מובילה ומנהלת את הספירה, והנתונים שלה. השותפים: מוזיאון הטבע ע״ש שטיינהרדט וגני רמת הנדיב, ובסיוע החברה להגנת הטבע, רשות הטבע והגנים וקק״ל. רמת הנדיב מארחת את הנתונים בחשבון ArcGIS Online שלה.')}</p>
  <a class="ext" href="${SITE}" target="_blank" rel="noopener">${t('לאתר אגודת חובבי הפרפרים')}</a></div></aside>`;
