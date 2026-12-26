// "מה נסקר כאן": כל הניטור לאורך השנים בסביבת נקודה. נטען מאותם קבצים של ניתוחי הנתונים (רק שדות אקולוגיים).
import { t, lang } from './i18n.js';
import { MONITORS } from './monitor-config.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const getJSON = async (url) => { const r = await fetch(url); if (!r.ok) throw new Error(`${r.status} ${url}`); return r.json(); };
// name: העמודה שמונים בה מינים או סוגים. sum: סופרים פרטים ולא רשומות. unit: שם היחידה
const SETS = [
  { id: 'birds', name: ['מין'], unit: 'תצפיות', kinds: 'מינים', href: 'birds.html' },
  { id: 'butterflies', name: ['מין'], sum: true, unit: 'פרפרים', kinds: 'מינים', href: 'dashboard.html?d=butterflies' },
  { id: 'bees', name: ['סוג דבורה', 'צמח'], sum: true, unit: 'נחיתות דבורים', kinds: 'סוגי דבורים', href: 'monitor.html?m=bees' },
  { id: 'phenology', name: ['מין'], unit: 'תצפיות פריחה', kinds: 'מינים בפריחה', href: 'monitor.html?m=phenology' },
  { id: 'herb', name: ['מין'], unit: 'הופעות בריבועי דגימה', kinds: 'מיני צמחים', href: 'herb.html' },
  { id: 'gazelles', name: ['קבוצה'], sum: true, unit: 'פרטים', kinds: 'קבוצות', href: 'monitor.html?m=gazelles' },
  { id: 'roadkill', name: ['מין'], unit: 'דריסות', kinds: 'מינים', href: 'monitor.html?m=roadkill' },
];
const TREES = [
  { id: 'oaks', title: 'ניטור אלונים', unit: 'אלונים במעקב', href: 'oaks.html' },
  { id: 'olives', title: 'אוסף הזיתים', unit: 'עצי זית', href: 'olives.html' },
];
const cache = new Map();
export const load = (id) => {
  if (!cache.has(id)) {
    const cfg = MONITORS[id];
    cache.set(id, (cfg?.load ? cfg.load(getJSON, lang) : getJSON(`data/${id}.json`)).catch((e) => { cache.delete(id); throw e; }));
  }
  return cache.get(id);
};
// מרחק במטרים, מספיק מדויק בקנה המידה של הפארק
const near = (at, radius) => (p) => !!p && Math.hypot((p[0] - at[0]) * 93800, (p[1] - at[1]) * 110940) <= radius;

function spark(byYear) {
  const years = Object.keys(byYear).map(Number).sort((a, b) => a - b);
  if (years.length < 2) return '';
  const first = years[0], n = years.at(-1) - first + 1, max = Math.max(...Object.values(byYear));
  const bars = Array.from({ length: n }, (_, i) => { const v = byYear[first + i] || 0; return v ? `<rect x="${i * 6}" y="${22 - Math.max(1.5, (20 * v) / max)}" width="4" height="${Math.max(1.5, (20 * v) / max)}" rx="1"><title>${first + i}: ${Math.round(v).toLocaleString()}</title></rect>` : ''; }).join('');
  return `<svg class="ar-spark" viewBox="0 0 ${n * 6} 22" width="${Math.min(n * 6, 150)}" height="22" preserveAspectRatio="none" direction="ltr" aria-hidden="true">${bars}</svg>`;
}

function card(set, D, inside) {
  const col = (name) => D.fields.indexOf(name) + 1;
  const weight = (r) => (set.sum ? Number(r[r.length - 2]) || 0 : 1);
  const hits = D.rows.filter((r) => inside(r[r.length - 1]));
  if (!hits.length) return null;
  const byYear = {};
  hits.forEach((r) => { const y = +String(r[0]).slice(0, 4); byYear[y] = (byYear[y] || 0) + weight(r); });
  const years = Object.keys(byYear).map(Number).sort((a, b) => a - b);
  const top = set.name.map((name, k) => {
    const i = col(name), c = new Map();
    hits.forEach((r) => { const v = D.dicts[i - 1][r[i]]; if (v) c.set(v, (c.get(v) || 0) + weight(r)); });
    const list = [...c].sort((a, b) => b[1] - a[1]);
    return { n: list.length, html: list.slice(0, 5).map(([v]) => esc((lang !== 'he' && D.latin?.[v]) || v)).join(' · ') + (list.length > 5 ? ' …' : ''), name, k };
  });
  const total = Math.round(hits.reduce((s, r) => s + weight(r), 0));
  return { total, html: `<article class="ar-card"><header><b>${t(MONITORS[set.id].title)}</b><a class="ext" href="${set.href}" target="_blank" rel="noopener">${t('לניתוח הנתונים')}</a></header>
    <p><b>${total.toLocaleString()}</b> ${t(set.unit)} · <b>${top[0].n}</b> ${t(set.kinds)} · <bdi dir="ltr">${years[0]}${years.length > 1 ? `–${years.at(-1)}` : ''}</bdi></p>
    ${spark(byYear)}${top.map((x) => `<small data-i18n-skip>${x.k ? `${t('צמחים')}: ` : ''}${x.html}</small>`).join('')}</article>` };
}

// מציג את הניטורים שיש להם נתונים ברדיוס, כל אחד מיד כשהוא נטען (ספירת הפרפרים נקראת מהשירות ולוקחת יותר). מה שלא נטען מוזכר בשמו
export async function around(at, radius, show) {
  const inside = near(at, radius), failed = [];
  const jobs = [
    ...SETS.map((s) => ({ title: MONITORS[s.id].title, run: () => load(s.id).then((D) => card(s, D, inside)) })),
    ...TREES.map((s) => ({ title: s.title, run: () => load(s.id).then((D) => {
      const n = D.trees.filter((x) => inside(x.xy)).length;
      return n ? { html: `<article class="ar-card"><header><b>${t(s.title)}</b><a class="ext" href="${s.href}" target="_blank" rel="noopener">${t('לניתוח הנתונים')}</a></header><p><b>${n.toLocaleString()}</b> ${t(s.unit)}</p></article>` } : null;
    }) })),
  ];
  const cards = new Array(jobs.length);
  let left = jobs.length;
  const draw = () => {
    const html = cards.filter(Boolean).map((c) => c.html).join('');
    show(`<h4 class="ar-head">${t('מה נסקר כאן לאורך השנים')}</h4>${html}
      ${left ? `<div class="acct-msg">${t('טוען נתוני ניטור…')}</div>` : html ? `<p class="ar-note">${t('העמודות הן מספר הרשומות בכל שנה. הוא תלוי גם במספר ימי הסקר, ולכן אינו מגמה בטוחה.')}</p>` : `<div class="acct-msg">${t('לא נמצאו רשומות ניטור ברדיוס הזה. נסו רדיוס גדול יותר.')}</div>`}
      ${failed.length ? `<p class="ar-note">${t('לא נטענו')}: ${esc(failed.join(', '))}</p>` : ''}`);
  };
  await Promise.all(jobs.map((job, i) => job.run().then((c) => { cards[i] = c; }).catch((e) => { console.warn(e); failed.push(t(job.title)); }).finally(() => { left--; draw(); })));
}
