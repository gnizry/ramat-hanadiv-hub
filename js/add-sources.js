// הוספת שכבות ממקורות נוספים: רשימה מומלצת (config/sources.json) והוספה לפי כתובת (ArcGIS REST, ‏WMS, ‏GeoJSON).
import { t } from './i18n.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// מזהה יציב לפי הכתובת, כדי שאותה שכבה לא תתווסף פעמיים
const hash = (s) => [...s].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7).toString(36);
let config;
const load = () => (config ||= fetch('config/sources.json').then((r) => r.json()));

const extId = (ext) => `ext-${hash(`${ext.url}|${ext.layer || ''}`)}`;
const addExternal = (ctx, title, ext, clip, on = true) => ctx.addUserLayer('added', { id: extId(ext), title, ext, clip }, on);

// כפתור הוספה/הסרה לשורה ברשימה: שכבה שהמשתמש הוסיף אפשר להסיר; שכבה מובנית באתר מסומנת "נוספה"
const toggles = new Set();
export function addToggle(ctx, button, id, add) {
  const mine = () => ctx.allLayers.some((l) => l.itemId === id && l.category.id === 'added');
  const sync = () => {
    const on = mine(), builtIn = !on && ctx.allLayers.some((l) => l.itemId === id);
    button.textContent = t(on ? 'הסר' : builtIn ? 'נוספה' : 'הוסף');
    button.disabled = builtIn; button.classList.toggle('is-remove', on);
  };
  button.addEventListener('click', () => {
    if (mine()) ctx.removeItem(id); else add().catch((e) => console.warn(e));
    sync();
  });
  toggles.add({ button, sync }); sync();
}
// הסרה ממקום אחר (מרשימת השכבות) מעדכנת גם את הכפתורים כאן
document.addEventListener('rh:layer-removed', () => toggles.forEach((x) => (x.button.isConnected ? x.sync() : toggles.delete(x))));

export async function renderCatalog(ctx, box) {
  box.textContent = t('טוען…');
  const cfg = await load();
  box.replaceChildren();
  for (const g of cfg.groups) {
    const el = document.createElement('details'); el.className = 'src-group';
    el.innerHTML = `<summary><span>${esc(g.title)}</span><em class="src-down" hidden> - ${t('השרת לא זמין כרגע')}</em> <small>${g.layers.length}</small></summary><ul class="acct-list"></ul>`;
    // כל הקבוצה בלחיצה אחת, והשכבות נדלקות
    const rows = [];
    el.querySelector('ul').insertAdjacentHTML('beforebegin', `<div class="src-all"><button type="button" data-all>${t('הוספת כל הקבוצה')}</button><button type="button" data-none>${t('הסרת כל הקבוצה')}</button></div><div class="acct-msg" data-allmsg></div>`);
    const allMsg = el.querySelector('[data-allmsg]');
    el.querySelector('[data-all]').addEventListener('click', async (e) => {
      const missing = rows.filter((r) => !ctx.allLayers.some((l) => l.itemId === r.id));
      if (!missing.length) return;
      e.target.disabled = true; let failed = 0;
      for (const [n, r] of missing.entries()) {
        allMsg.textContent = `${t('מוסיף')} ${n + 1} / ${missing.length}…`;
        try { await r.add(true); } catch (err) { console.warn(err); failed++; }
        toggles.forEach((x) => x.sync());
      }
      allMsg.textContent = `${t('השכבות נוספו ונדלקו.')}${failed ? ` ${t('לא נטענו')}: ${failed}` : ''}`;
      e.target.disabled = false;
    });
    el.querySelector('[data-none]').addEventListener('click', () => {
      rows.forEach((r) => ctx.removeItem(r.id)); toggles.forEach((x) => x.sync()); allMsg.textContent = '';
    });
    const addRow = (l) => {
      const ext = { type: l.type || 'arcgis', url: l.url, layer: l.layer, minzoom: l.minzoom, vt: l.vt, style: l.style };
      const li = document.createElement('li');
      li.innerHTML = `<div><strong>${esc(l.title)}</strong>${l.note ? `<small>${esc(l.note)}</small>` : ''}</div><button type="button"></button>`;
      el.querySelector('ul').append(li);
      el.querySelector('summary small').textContent = el.querySelectorAll('ul > li').length;
      const clip = l.clip === false ? undefined : cfg.clip;
      rows.push({ id: extId(ext), add: (on) => addExternal(ctx, `${l.title} (${g.title})`, ext, clip, on) });
      addToggle(ctx, li.querySelector('button'), extId(ext), () => addExternal(ctx, `${l.title} (${g.title})`, ext, clip));
    };
    g.layers.forEach(addRow);
    // תיקיית שירותים שלמה: הרשימה נקראת מהשרת בדפדפן בפתיחה הראשונה
    // נבדק כבר בפתיחת הרשימה, כדי שהמונה והודעת הזמינות ישקפו את המצב בפועל
    const listFolder = async () => {
      if (el.dataset.listed) return;
      el.dataset.listed = '1';
      try {
        const r = await (await fetch(`${g.folder}?f=json`, { signal: AbortSignal.timeout(20000) })).json();
        if (!r.services) throw new Error(r.messages?.[0] || 'no services');
        el.querySelector('.src-down').hidden = true;
        const root = g.folder.slice(0, g.folder.lastIndexOf('/'));
        r.services.filter((x) => x.type === 'MapServer').forEach((x) => {
          const url = `${root}/${x.name}/MapServer`;
          if (!g.layers.some((l) => l.url.toLowerCase() === url.toLowerCase())) addRow({ title: x.name.split('/').pop().replace(/_/g, ' '), url, clip: false, minzoom: 11 });
        });
      } catch (e) {
        console.warn(e); delete el.dataset.listed; // בפתיחה הבאה ננסה שוב
        el.querySelector('.src-down').hidden = false;
      }
    };
    if (g.folder) { listFolder(); el.addEventListener('toggle', () => { if (el.open) listFolder(); }); }
    box.append(el);
  }
  box.insertAdjacentHTML('beforeend', '<div class="acct-msg">המידע באחריות הגוף המפרסם. שכבות ארציות מוצגות באזור רמת הנדיב וסביבתו.</div>');
  // קרדיט למיזמים שדרכם נקראות שכבות "מפה לעם"
  box.insertAdjacentHTML('beforeend', '<div class="acct-msg">חלק מהשכבות נקראות דרך <a href="https://www.over.org.il" target="_blank" rel="noopener">גרסאות לעם</a>, בהשראת <a href="https://omap.org.il" target="_blank" rel="noopener">מפה לעם</a>. תודה!</div>');
}

export function renderUrlForm(ctx, box) {
  box.innerHTML = `<form class="acct-login">
      <label class="an-l">כתובת השירות<input name="url" type="url" required placeholder="https://…" style="direction:ltr"></label>
      <label class="an-l">שם לשכבה (לא חובה)<input name="title"></label>
      <label class="an-check"><input type="checkbox" name="clip" checked> רק באזור רמת הנדיב</label>
      <button type="submit" class="acct-more">הוספה</button>
      <small>נתמכים: ArcGIS REST (FeatureServer / MapServer), ‏WMS ו-GeoJSON (כולל WFS עם פלט GeoJSON).</small>
    </form><div class="acct-msg" data-msg></div><ul class="acct-list" data-wms></ul>`;
  const form = box.querySelector('form'), msg = box.querySelector('[data-msg]'), list = box.querySelector('[data-wms]');
  form.addEventListener('submit', async (e) => {
    e.preventDefault(); list.replaceChildren();
    const url = form.url.value.trim(), title = form.title.value.trim();
    const clip = form.clip.checked ? (await load()).clip : undefined;
    const name = title || decodeURIComponent(url.split('?')[0].replace(/\/(FeatureServer|MapServer)(\/\d+)?\/?$/i, '').split('/').filter(Boolean).pop() || 'layer');
    msg.textContent = t('בודק את הכתובת…');
    try {
      if (/\/(FeatureServer|MapServer)(\/\d+)?\/?(\?.*)?$/i.test(url)) {
        const clean = url.split('?')[0];
        const meta = await (await fetch(`${clean}?f=json`)).json();
        if (meta.error) throw new Error(meta.error.message);
        await addExternal(ctx, title || meta.name || name, { type: 'arcgis', url: clean }, clip);
      } else if (/wms/i.test(url)) {
        const base = url.split('?')[0];
        const xml = new DOMParser().parseFromString(await (await fetch(`${base}?service=WMS&request=GetCapabilities`)).text(), 'text/xml');
        const layers = [...xml.querySelectorAll('Layer')].map((l) => {
          const q = (s) => l.querySelector(`:scope > ${s}`);
          const b = q('LatLonBoundingBox'), g = q('EX_GeographicBoundingBox');
          const bounds = b ? ['minx', 'miny', 'maxx', 'maxy'].map((a) => +b.getAttribute(a)) : g ? ['westBoundLongitude', 'southBoundLatitude', 'eastBoundLongitude', 'northBoundLatitude'].map((n) => +g.querySelector(n).textContent) : undefined;
          return { layer: q('Name')?.textContent, title: q('Title')?.textContent, bounds };
        }).filter((l) => l.layer);
        if (!layers.length) throw new Error('no layers');
        for (const l of layers.slice(0, 200)) {
          const li = document.createElement('li');
          li.innerHTML = `<div><strong data-i18n-skip>${esc(l.title || l.layer)}</strong></div><button type="button"></button>`;
          list.append(li);
          const ext = { type: 'wms', url: base, layer: l.layer, bounds: l.bounds };
          addToggle(ctx, li.querySelector('button'), extId(ext), () => addExternal(ctx, l.title || l.layer, ext));
        }
        msg.textContent = t('בחרו שכבה מהשירות:');
        return;
      } else await addExternal(ctx, name, { type: 'geojson', url });
      msg.textContent = t('נוסף. השכבה מופיעה תחת "שכבות שהוספתי".');
    } catch (err) {
      console.warn(err);
      msg.textContent = t('לא ניתן לטעון את הכתובת. ייתכן שהשירות אינו ציבורי או חוסם גישה מאתרים אחרים.');
    }
  });
}
