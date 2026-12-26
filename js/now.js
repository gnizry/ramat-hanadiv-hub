// "מה קורה עכשיו בטבע": מה נצפה בניטור בשבועיים שלפני התאריך של היום ואחריו, לאורך כל השנים.
// אלה תצפיות מהעבר ולא תחזית. נקראים רק שדות אקולוגיים (אותם קבצים של ניתוחי הנתונים).
import { t, lang } from './i18n.js';
import { esc, getJSON } from './own-common.js';

const WINDOW = 15; // ימים לכל כיוון
const dayOfYear = (iso) => Math.round((Date.UTC(2001, +iso.slice(5, 7) - 1, +iso.slice(8, 10)) - Date.UTC(2001, 0, 1)) / 864e5);
const inWindow = (today) => (iso) => { const d = Math.abs(dayOfYear(iso) - today); return Math.min(d, 365 - d) <= WINDOW; };
export const dateText = (iso) => new Date(`${iso}T12:00:00`).toLocaleDateString(lang === 'he' ? 'he-IL' : lang === 'ar' ? 'ar' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

export async function nowData(date = new Date()) {
  const iso = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  const near = inWindow(dayOfYear(iso));
  const [P, B, E] = await Promise.all(['phenology', 'birds', 'bees'].map((n) => getJSON(`data/${n}.json`)));
  // פריחה: לכל מין, בכמה שנים נצפה פורח בתקופה הזו ובאילו תחנות
  const rows = P.rows.filter((r) => near(r[0]) && r[r.length - 1]);
  const years = new Set(rows.map((r) => r[0].slice(0, 4)));
  const species = new Map();
  rows.forEach((r) => {
    const he = P.dicts[0][r[1]];
    const s = species.get(he) || species.set(he, { he, name: (lang !== 'he' && P.latin?.[he]) || he, years: new Set(), count: 0, points: new Map() }).get(he);
    s.years.add(r[0].slice(0, 4)); s.count++; s.points.set(String(r[r.length - 1]), r[r.length - 1]);
  });
  const flowers = [...species.values()].sort((a, b) => b.years.size - a.years.size || b.count - a.count);
  const last = P.rows.reduce((m, r) => (r[0] > m ? r[0] : m), '');
  // ציפורים ודבורים: כמה מינים או סוגים נרשמו בתקופה הזו, ומתי העונה
  const season = (list) => ({ months: [...new Set(list.map((x) => +x.slice(5, 7)))].sort((a, b) => a - b) });
  const birdDates = B.obs.map((o) => B.days[o[1]]);
  const birdNames = new Map();
  B.obs.forEach((o) => { if (near(B.days[o[1]])) { const s = B.species[o[2]]; birdNames.set(lang === 'he' ? s[0] : s[1], (birdNames.get(lang === 'he' ? s[0] : s[1]) || 0) + 1); } });
  const bees = E.rows.filter((r) => near(r[0]));
  return {
    iso, flowers, years: years.size, lastSurvey: { date: last, species: new Set(P.rows.filter((r) => r[0] === last).map((r) => r[1])).size },
    birds: { top: [...birdNames].sort((a, b) => b[1] - a[1]).map((x) => x[0]), ...season(birdDates) },
    bees: { n: bees.reduce((s, r) => s + (Number(r[r.length - 2]) || 0), 0), ...season(E.rows.map((r) => r[0])) },
  };
}

const month = (m) => new Date(2001, m - 1, 15).toLocaleDateString(lang === 'he' ? 'he-IL' : lang === 'ar' ? 'ar' : 'en-GB', { month: 'long' });
const months = (list) => (list.length ? `${month(list[0])} – ${month(list.at(-1))}` : '');

// כרטיסי דף הבית
export function nowCards(D) {
  const top = D.flowers.slice(0, 6);
  return `<article class="now-card now-card--main"><h3>${t('פורח בתקופה הזו')}</h3>
      ${top.length ? `<ul>${top.map((f) => `<li><b data-i18n-skip>${esc(f.name)}</b><span>${t('נצפה פורח בשנים')}: <bdi>${f.years.size}/${D.years}</bdi></span></li>`).join('')}</ul>` : `<p>${t('אין רשומות פריחה לתקופה הזו.')}</p>`}
      <p class="now-note">${t('הסקר האחרון')}: ${dateText(D.lastSurvey.date)}. ${t('מינים בפריחה')}: ${D.lastSurvey.species}.</p>
      <div class="now-links"><a href="map.html#tool=now">${t('הצגה על המפה')}</a><a href="monitor.html?m=phenology">${t('לניתוח הנתונים')}</a></div></article>
    <article class="now-card"><h3>${t('ציפורי שיר')}</h3>
      <p>${D.birds.top.length ? `${t('בסקר הקינון נרשמו בתקופה הזו')}: <span data-i18n-skip>${D.birds.top.slice(0, 4).map(esc).join(', ')}</span>.` : `${t('עכשיו אין סקר קינון. הסקר נערך בחודשים')}: ${months(D.birds.months)}.`}</p>
      <div class="now-links"><a href="birds.html">${t('לניתוח הנתונים')}</a></div></article>
    <article class="now-card"><h3>${t('דבורים')}</h3>
      <p>${D.bees.n ? `${t('נחיתות דבורים שנרשמו בתקופה הזו')}: ${D.bees.n.toLocaleString()}.` : `${t('עכשיו אין ניטור דבורים. הניטור נערך בחודשים')}: ${months(D.bees.months)}.`}</p>
      <div class="now-links"><a href="monitor.html?m=bees">${t('לניתוח הנתונים')}</a></div></article>
    <article class="now-card"><h3>${t('פרפרים')}</h3>
      <p>${t('ספירת הפרפרים הגדולה, יוזמה של אגודת חובבי הפרפרים בישראל, נערכת בחול המועד פסח.')}</p>
      <div class="now-links"><a href="dashboard.html?d=butterflies">${t('לניתוח הנתונים')}</a></div></article>`;
}
