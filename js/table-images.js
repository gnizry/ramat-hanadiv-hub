// תמונות בטבלה: קבצים מצורפים (attachments) של כל הישויות בשכבה, תמונות ממוזערות וגלריה
import { withToken } from './auth.js';

export const IMAGE_URL = /\.(jpe?g|png|gif|webp)(\?[^\s]*)?$/i;

// מפה של מספר ישות ← רשימת התמונות שלה. null כשאין תמונות או שאי אפשר לשאול
export async function attachmentIndex(L, oids) {
  if (!L.meta.hasAttachments || !L.url || !oids.length) return null;
  const out = new Map();
  try {
    for (let i = 0; i < oids.length; i += 500) {
      const ask = async (url) => (await fetch(url, { method: 'POST', body: new URLSearchParams({ objectIds: oids.slice(i, i + 500).join(), f: 'json' }) })).json();
      const url = `${L.url}/${L.lid}/queryAttachments`;
      let r = await ask(url);
      if (r.error) r = await ask(withToken(url)); // שכבה שדורשת כניסה
      if (r.error) return null;
      for (const g of r.attachmentGroups || []) {
        const list = g.attachmentInfos.filter((a) => /^image\//.test(a.contentType || ''))
          .map((a) => ({ url: `${L.url}/${L.lid}/${g.parentObjectId}/attachments/${a.id}`, name: a.name }));
        if (list.length) out.set(g.parentObjectId, list);
      }
    }
  } catch (e) { console.warn('attachments', e); return null; }
  return out;
}

export const thumbHtml = (list) => `<button type="button" class="tbl-thumb" title="הצגת התמונות"><img data-att="${list[0].url.replace(/"/g, '&quot;')}" alt="">${list.length > 1 ? `<b>+${list.length - 1}</b>` : ''}</button>`;

// תמונה של שכבה פרטית דורשת אסימון: מנסים בלי, ואם נכשל מנסים איתו
function show(img, url) {
  img.loading = 'lazy';
  img.onerror = () => { img.onerror = null; img.src = withToken(url); };
  img.src = url;
}
export const loadThumbs = (root) => root.querySelectorAll('img[data-att]').forEach((im) => show(im, im.dataset.att));

export function openGallery(list, title, start = 0) {
  const d = document.createElement('dialog'); d.className = 'gal';
  d.innerHTML = `<div class="gal-head"><b data-i18n-skip></b><span data-i18n-skip></span><button type="button" data-d="0" aria-label="סגירה">×</button></div>
    <img alt=""><div class="gal-nav"><button type="button" data-d="-1">הקודם</button><button type="button" data-d="1">הבא</button></div>`;
  d.querySelector('b').textContent = title;
  let at = start;
  const draw = () => { show(d.querySelector('img'), list[at].url); d.querySelector('span').textContent = list.length > 1 ? `${at + 1} / ${list.length}` : ''; };
  d.querySelector('.gal-nav').hidden = list.length < 2;
  d.addEventListener('click', (e) => {
    const step = e.target.closest('[data-d]')?.dataset.d;
    if (e.target === d || step === '0') d.close();
    else if (step) { at = (at + +step + list.length) % list.length; draw(); }
  });
  d.addEventListener('close', () => d.remove());
  document.body.append(d); draw(); d.showModal();
}
