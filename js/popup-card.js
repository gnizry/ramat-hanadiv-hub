// חלון המידע של ישות: כותרת עם האייקון והצבע מהמפה, תמונה ראשית, תיאור, נתונים קצרים כאריחים, שאר השדות כשורות ופעולות.
// כאן רק העיצוב והסידור. איסוף השדות והסינון שלהם נעשים ב-mapgl.js.
import { t } from './i18n.js';
import { pinSymbol } from './icons.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LONG = 70, SHORT = 16; // תווים: תיאור / אריח
const ICONS = {
  zoom: '<circle cx="11" cy="11" r="6"/><path d="M15.5 15.5L20 20M11 8.5v5M8.5 11h5"/>',
  go: '<path d="M12 3l8 18-8-4-8 4z"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3A4 4 0 0 0 13 5.3l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.7l1-1"/>',
  line: '<path d="M4 17l5-6 4 3 7-9"/>',
};
// ערכים שאומרים רק "אין נתון": לא תופסים אריח, ומסוכמים בשורה אחת בסוף
const NIL = /^(undefined|unknown|unspecified|not defined|no data|null|<null>|n\/a|-+|\?+|לא מוגדר|לא ידוע)$/i;
const icon = (n) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[n]}</svg>`;

// סמל השכבה לכותרת: אייקון לנקודות, קו או שטח לשאר
function badge(geom, color, glyph, marker) {
  if (geom === 'point') return `<img src="${pinSymbol(color, glyph || 'dot', 44, marker).url}" alt="" width="44" height="44">`;
  const c = esc(color);
  return geom === 'line' ? `<svg viewBox="0 0 44 44" width="44" height="44" aria-hidden="true"><path d="M7 33C15 10 28 36 37 12" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round"/><path d="M7 33C15 10 28 36 37 12" fill="none" stroke="${c}" stroke-width="5" stroke-linecap="round"/></svg>`
    : `<svg viewBox="0 0 44 44" width="44" height="44" aria-hidden="true"><path d="M8 14L21 7l15 7-3 19-22 4z" fill="${c}" fill-opacity=".35" stroke="#fff" stroke-width="6" stroke-linejoin="round"/><path d="M8 14L21 7l15 7-3 19-22 4z" fill="${c}" fill-opacity=".35" stroke="${c}" stroke-width="2.6" stroke-linejoin="round"/></svg>`;
}

// rows: [{label, text, kind: 'num'|'date'|'text'|'link'|'image'|'status', color}]
export function cardHtml({ title, layer, color, geom, glyph, marker, rows, credit }) {
  const status = rows.filter((r) => r.kind === 'status' && !title.includes(esc(r.text)));
  const images = rows.filter((r) => r.kind === 'image');
  const links = rows.filter((r) => r.kind === 'link');
  const nil = rows.filter((r) => r.kind === 'text' && NIL.test(r.text));
  const plain = rows.filter((r) => ['num', 'date', 'text'].includes(r.kind) && !nil.includes(r));
  const texts = plain.filter((r) => r.text.length > LONG);
  const person = /מדווח|סוקר|שם ה|name|לטיני|מדעי/i; // שמות אנשים ושמות מדעיים נשארים שורות
  const tiles = plain.filter((r) => !person.test(r.label)).filter((r) => r.kind !== 'text' || (r.text.length <= SHORT && r.label.length <= 22)).slice(0, 6);
  // אריח בודד נראה תלוש: אז הוא שורה רגילה
  const facts = tiles.length > 1 ? tiles : [];
  const rest = plain.filter((r) => !texts.includes(r) && !facts.includes(r));
  const text = (r, first) => `<section class="rc-text">${first && /^(מידע|תיאור|פרטים|info|description)/i.test(r.label) ? '' : `<h4>${esc(r.label)}</h4>`}<p class="${r.text.length > 260 ? 'is-long' : ''}" data-i18n-skip>${esc(r.text)}</p>${r.text.length > 260 ? `<button type="button" class="rc-more" aria-expanded="false">${t('עוד')}</button>` : ''}</section>`;
  return `<div class="rh-pop rc" style="--c:${esc(color)}">
    <header class="rc-head"><span class="rc-ico">${badge(geom, color, glyph, marker)}</span><div class="rc-name"><small>${esc(layer)}</small><h3>${title}</h3></div></header>
    <div class="rc-photos"${images.length ? '' : ' hidden'}>${images.map((r) => photo(r.text, r.label)).join('')}</div>
    <div class="rc-body">
    ${status.length ? `<div class="rc-tags">${status.map((r) => `<span title="${esc(r.label)}"><i style="background:${esc(r.color)}"></i>${esc(r.text)}</span>`).join('')}</div>` : ''}
    ${texts.map((r, i) => text(r, !i)).join('')}
    ${facts.length ? `<div class="rc-facts" data-n="${facts.length}">${facts.map((r) => `<div><b data-i18n-skip><bdi>${esc(r.text)}</bdi></b><small>${esc(r.label)}</small></div>`).join('')}</div>` : ''}
    ${rest.length ? `<dl class="rh-rows">${rest.map((r) => `<dt>${esc(r.label)}</dt><dd>${esc(r.text)}</dd>`).join('')}</dl>` : ''}
    ${nil.length ? `<p class="rc-nil"><b>${t('לא צוין')}:</b> ${nil.map((r) => `<span>${esc(r.label)}</span>`).join(', ')}</p>` : ''}
    ${links.length ? `<div class="rc-links">${links.map((r) => `<a class="ext" href="${esc(r.text)}" target="_blank" rel="noopener">${esc(r.label)}</a>`).join('')}</div>` : ''}
    ${credit ? `<small class="pop-credit">${credit}</small>` : ''}</div></div>`;
}
const photo = (src, alt) => `<button type="button" class="rh-zoom" title="${t('הגדלת התמונה')}"><img class="rh-att" src="${esc(src)}" data-src="${esc(src)}" alt="${esc(alt)}" loading="lazy"></button>`;

// אריחים בלי מילים שבורות. מודדים את המילה הארוכה ביותר ובוחרים את הצעד הקטן ביותר שמספיק:
// שלושה בשורה, חלון רחב מעט יותר (במחשב), ואם גם זה לא מספיק שניים בשורה. אריח שעדיין צר מדי מתרחב לבדו (ב-CSS).
export function fitFacts(content) {
  const box = content?.querySelector('.rc-facts');
  content?.classList.remove('is-wide');
  if (!box) return;
  const GAP = 6, n = +box.dataset.n, best = n === 2 || n === 4 ? 2 : 3;
  box.classList.add('is-measure');
  const need = Math.max(...[...box.children].map((d) => Math.max(...[...d.children].map((x) => x.getBoundingClientRect().width)))) + 19; // 18 ריפוד, 1 עיגול
  box.classList.remove('is-measure');
  const fits = (k) => need <= (box.clientWidth - GAP * (k - 1)) / k;
  const choose = () => box.style.setProperty('--k', fits(best) ? best : 2);
  if (!fits(best) && innerWidth > 640 && !content.style.width) {
    content.classList.add('is-wide');
    if (!fits(best)) content.classList.remove('is-wide'); // ההרחבה לא עזרה: נשארים ברוחב הרגיל
  }
  choose();
  new ResizeObserver(choose).observe(box); // גרירת פינה או סיבוב הטלפון
}

// תמונות מצורפות מצטרפות לרצועת התמונות: הראשונה גדולה, והשאר ממוזערות לצידה
export function addPhotos(host, buttons) {
  const strip = host?.querySelector('.rc-photos');
  if (!strip || !buttons.length) return;
  strip.append(...buttons); strip.hidden = false; countPhotos(strip);
}
export function countPhotos(strip) {
  const n = strip.querySelectorAll('.rh-zoom').length;
  strip.dataset.n = Math.min(n, 4);
  strip.querySelectorAll('.rh-zoom').forEach((b, i) => { b.hidden = i > 3; if (i === 3 && n > 4) b.dataset.more = `+${n - 4}`; });
}

const middle = (g) => { let c = g?.coordinates; while (Array.isArray(c?.[0])) c = c[Math.floor(c.length / 2)]; return c; };
// שורת הפעולות שבתחתית החלון
export function addActions(ctx, host, geometry, lngLat) {
  if (!host?.classList.contains('rc') || !geometry) return;
  const foot = document.createElement('footer'); foot.className = 'rc-foot';
  const point = /Point/.test(geometry.type), at = point ? middle(geometry) : [lngLat.lng, lngLat.lat];
  const add = (name, label, run) => {
    const b = Object.assign(document.createElement('button'), { type: 'button', innerHTML: `${icon(name)}<span>${t(label)}</span>` });
    b.addEventListener('click', () => run(b)); foot.append(b);
  };
  add('zoom', 'התקרבות', () => {
    if (point) return ctx.map.easeTo({ center: at, zoom: Math.max(ctx.map.getZoom() + 1.5, 17) });
    const all = geometry.coordinates.flat(Infinity), xs = [], ys = [], dim = middle(geometry).length;
    all.forEach((v, i) => { if (i % dim === 0) xs.push(v); else if (i % dim === 1) ys.push(v); });
    ctx.map.fitBounds([[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]], { padding: 90, maxZoom: 18 });
  });
  const nav = document.createElement('a');
  nav.href = `https://www.google.com/maps/dir/?api=1&destination=${at[1].toFixed(6)},${at[0].toFixed(6)}`; nav.target = '_blank'; nav.rel = 'noopener';
  nav.innerHTML = `${icon('go')}<span>${t('ניווט לכאן')}</span>`;
  foot.append(nav);
  add('link', 'העתקת קישור', async (b) => {
    const u = new URL(location.href), p = new URLSearchParams(u.hash.slice(1));
    p.set('map', `${Math.max(ctx.map.getZoom(), 16).toFixed(1)}/${at[1].toFixed(5)}/${at[0].toFixed(5)}`);
    u.hash = p.toString().replace(/%2C/g, ',').replace(/%2F/g, '/').replace(/%3A/g, ':');
    try { await navigator.clipboard.writeText(u.href); b.querySelector('span').textContent = t('הקישור הועתק'); } catch { b.querySelector('span').textContent = t('ההעתקה נחסמה בדפדפן'); }
  });
  host.append(foot);
}

// "עוד" בתיאור ארוך
document.addEventListener('click', (e) => {
  const b = e.target.closest?.('.rc-more'); if (!b) return;
  const open = b.getAttribute('aria-expanded') !== 'true';
  b.setAttribute('aria-expanded', open); b.textContent = t(open ? 'פחות' : 'עוד');
  b.previousElementSibling.classList.toggle('is-open', open);
});
