// עדכון נתוני ההשקיה מתוך הכלי, רק למשתמש מחובר שיש לו הרשאת עריכה ב-ArcGIS Online.
// הדף הציבורי קורא מתצוגה לקריאה בלבד. השמירה נעשית בשכבת המקור, בשם המשתמש המחובר, ו-ArcGIS הוא שמחליט אם מותר לו.
import { getSession, isRH } from './auth.js';
import { t } from './i18n.js';
import { esc } from './own-common.js';
import { info } from './explain.js';

const PORTAL = 'https://www.arcgis.com/sharing/rest', HOSTED = 'https://services1.arcgis.com/8lB32dT1LAPsoSlg/', ORG_ID = '8lB32dT1LAPsoSlg';
const TYPE = 'AreaType', H1 = 'IrrigationBoxCode1', V1 = 'Valve1_Name', H2 = 'IrrigationBoxCode2', V2 = 'Valve2_Name';
const LABEL = { [TYPE]: 'סוג שטח', [H1]: 'ראש מערכת', [V1]: 'מגוף', [H2]: 'ראש נוסף', [V2]: 'מגוף בראש הנוסף' };
export const EDIT_FIELDS = Object.keys(LABEL);
const LOG = 'rh.irEdits';
const text = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();

async function post(url, data) {
  const s = getSession(); if (!s) throw new Error('החיבור פג. התחברו שוב ונסו לשמור.');
  const r = await fetch(url, { method: 'POST', body: new URLSearchParams({ f: 'json', token: s.token, ...data }) });
  const j = await r.json(); if (j.error) throw Object.assign(new Error(j.error.message || 'error'), { code: j.error.code });
  return j;
}

// מחפש בין הפריטים שהמשתמש רואה את השכבה שאפשר לערוך, ומוודא שאלה אותם שטחים לפי GlobalID
async function findSource(fixed, sample) {
  if (!isRH()) return { state: getSession() ? 'foreign' : 'out' };
  const me = await post(`${PORTAL}/community/self`, {});
  if (!(me.privileges || []).some((p) => /^features:user:(full)?edit$/i.test(p))) return { state: 'role' };
  let urls = fixed ? [fixed] : [];
  if (!fixed) {
    const r = await post(`${PORTAL}/search`, { q: `orgid:${ORG_ID} AND type:"Feature Service" AND "Memorial Gardens"`, num: 100 });
    urls = r.results.filter((i) => i.url?.startsWith(HOSTED)).sort((a, b) => /distribution/i.test(b.title) - /distribution/i.test(a.title)).map((i) => i.url);
  }
  let seen = false;
  const look = async (url) => {
    try {
      const layers = /\/\d+$/.test(url) ? [url] : ((await post(url, {})).layers || []).map((l) => `${url}/${l.id}`);
      for (const at of layers) {
        const d = await post(at, {}), names = new Set((d.fields || []).map((f) => f.name));
        if (![H1, V1, TYPE].every((n) => names.has(n)) || !d.globalIdField) continue;
        const c = await post(`${at}/query`, { where: `${d.globalIdField}='${sample}'`, returnCountOnly: true });
        if (!c.count) continue;
        if (!/Update|Editing/.test(d.capabilities || '')) { seen = true; continue; }
        return { state: 'ok', url: at, oid: d.objectIdField, gid: d.globalIdField, names, types: d.fields.find((f) => f.name === TYPE).domain?.codedValues?.map((v) => v.code) || [] };
      }
    } catch (e) { if (e.code !== 403 && e.code !== 400 && e.code !== 499) console.warn(url, e.message); }
    return null;
  };
  for (let i = 0; i < urls.length; i += 6) { const ok = (await Promise.all(urls.slice(i, i + 6).map(look))).find(Boolean); if (ok) return ok; } // ששה בכל פעם
  return { state: seen ? 'readonly' : 'hidden' };
}

const WHY = {
  wait: ['בודקים הרשאות…', ''],
  out: ['העדכון פתוח למשתמשים מחוברים', 'נכנסים עם המשתמש של רמת הנדיב ב-ArcGIS Online. מי שיש לו הרשאת עריכה יוכל לעדכן כאן את הנתונים.'],
  foreign: ['החשבון הזה אינו של רמת הנדיב', 'כדי לעדכן צריך להיכנס עם משתמש של רמת הנדיב ב-ArcGIS Online.'],
  role: ['למשתמש הזה אין הרשאת עריכה', 'סוג המשתמש או התפקיד שלו ב-ArcGIS Online מאפשר צפייה בלבד. מנהל המערכת יכול לשנות זאת.'],
  hidden: ['שכבת המקור לא משותפת עם המשתמש הזה', 'צריך שמנהל המערכת ישתף את שכבת אזורי הגנים לעריכה עם קבוצה שהמשתמש חבר בה.'],
  readonly: ['העריכה סגורה בשכבת המקור', 'המשתמש רואה את השכבה, אבל לא מוגדר בה שאפשר לעדכן. מנהל המערכת יכול לפתוח עריכה לקבוצה של צוות הגנים.'],
  fail: ['לא הצלחנו לבדוק את ההרשאות', 'בודקים את החיבור לאינטרנט ומרעננים את הדף.'],
};

// c: הגישה לנתונים ולציור של הכלי הראשי (js/irrigation.js)
export function createEditor(c) {
  const E = { src: { state: 'wait' }, ids: new Set(), rename: null, set: {}, second: false, busy: false, note: '' };
  const picked = () => [...E.ids].map((id) => c.areaById.get(id)).filter(Boolean);
  const log = () => { try { return JSON.parse(localStorage.getItem(LOG) || '[]'); } catch { return []; } };
  const keep = (l) => { try { localStorage.setItem(LOG, JSON.stringify(l.slice(0, 20))); } catch { /* אין מקום: היומן לא נשמר */ } };
  const reset = () => { E.set = {}; E.rename = null; E.second = false; };

  async function check() {
    E.src = { state: 'wait' };
    try { E.src = await findSource(c.editUrl, c.areas[0].gid); } catch (e) { console.warn(e); E.src = { state: 'fail' }; }
    c.redraw();
  }

  // --- מה ישתנה ---
  // אותו ראש כתוב בשכבה גם IE8 וגם IE08. שומרים בצורה שכבר קיימת בשכבה
  const spell = (code) => { const n = new Map(); c.areas.forEach((a) => [H1, H2].forEach((k) => { const v = text(a.raw[k]); if (v && c.codeOf(v) === code) n.set(v, (n.get(v) || 0) + 1); })); return [...n].sort((a, b) => b[1] - a[1])[0]?.[0] || code; };
  const same = (k, a, b) => (k === H1 || k === H2 ? c.codeOf(a) === c.codeOf(b) : text(a) === text(b));
  function plan() {
    const bad = new Set(), changes = [];
    picked().forEach((a) => {
      const next = { ...a.raw };
      if (E.rename) { // שינוי שם מגוף: רק במקום שבו המגוף הזה רשום, ראשון או שני
        if ('name' in E.set) [[H1, V1], [H2, V2]].forEach(([h, v]) => { if (c.codeOf(a.raw[h]) === E.rename.head && text(a.raw[v]) === E.rename.valve) next[v] = text(E.set.name) || null; });
        if (!text(E.set.name) && 'name' in E.set) bad.add('צריך לכתוב שם למגוף.');
      } else Object.entries(E.set).forEach(([k, v]) => { next[k] = text(v) ? (k === H1 || k === H2 ? spell(c.codeOf(v)) : text(v)) : null; });
      [[H1, V1], [H2, V2]].forEach(([h, v]) => {
        if (!E.rename && E.set[h] && !/^[A-Z]{2}\d{2}$/.test(c.codeOf(E.set[h]))) bad.add('קוד של ראש הוא שתי אותיות באנגלית ומספר, למשל IE14.');
        if (text(next[v]) && !text(next[h]) && (h in E.set || v in E.set)) bad.add('כדי לרשום מגוף צריך לרשום גם ראש מערכת.');
      });
      if (!E.rename && text(next[H2]) && !text(next[H1])) bad.add('רושמים קודם ראש ראשון, ורק אחר כך ראש נוסף.');
      const set = Object.fromEntries(EDIT_FIELDS.filter((k) => !same(k, next[k], a.raw[k])).map((k) => [k, next[k]]));
      if (Object.keys(set).length) changes.push({ gid: a.gid, before: Object.fromEntries(Object.keys(set).map((k) => [k, a.raw[k] ?? null])), after: set });
    });
    return { bad: [...bad], changes };
  }
  // שינויים זהים מוצגים בשורה אחת
  function lines(changes) {
    const m = new Map();
    changes.forEach((x) => Object.keys(x.after).forEach((k) => { const key = JSON.stringify([k, x.before[k], x.after[k]]); m.set(key, (m.get(key) || 0) + 1); }));
    const show = (k, v) => (text(v) ? `<bdi data-i18n-skip>${esc(k === TYPE ? t(v) : k === H1 || k === H2 ? c.codeOf(v) : v)}</bdi>` : `<span class="ie-none">${t('ריק')}</span>`);
    return [...m].map(([key, n]) => { const [k, b, a] = JSON.parse(key); return `<li><b>${t(LABEL[k])}</b><span><s>${show(k, b)}</s> ${t('במקומו:')} ${show(k, a)}</span><small>${c.nAreas(n)}</small></li>`; }).join('');
  }

  // --- שמירה ---
  // לפני כל שמירה קוראים שוב את הערכים מהמקור. אם מישהו שינה בינתיים, לא דורסים אותו
  async function write(changes) {
    const { url, oid, gid, names } = E.src, by = new Map(c.areas.map((a) => [a.gid, a])), cols = EDIT_FIELDS.filter((k) => names.has(k)), now = new Map();
    for (let i = 0; i < changes.length; i += 80) {
      const q = await post(`${url}/query`, { where: `${gid} IN (${changes.slice(i, i + 80).map((x) => `'${x.gid}'`).join(',')})`, outFields: [oid, gid, ...cols].join(','), returnGeometry: false });
      q.features.forEach((f) => now.set(norm(f.attributes[gid]), f.attributes));
    }
    const moved = changes.filter((x) => { const f = now.get(x.gid); return !f || Object.keys(x.before).some((k) => text(f[k]) !== text(x.before[k])); });
    if (moved.length) {
      moved.forEach((x) => { const f = now.get(x.gid); if (f) cols.forEach((k) => { by.get(x.gid).raw[k] = f[k]; }); });
      c.regroup(); throw new Error('מישהו עדכן בינתיים חלק מהשטחים. הערכים החדשים כבר מוצגים כאן. בדקו אותם ושמרו שוב.');
    }
    const updates = changes.map((x) => {
      const v = { ...by.get(x.gid).raw, ...x.after }, set = { [oid]: now.get(x.gid)[oid], ...x.after };
      // שדות עזר בשכבה, שנגזרים מהראש ומהמגוף
      if ([H1, H2, V1, V2].some((k) => k in x.after)) Object.assign(set, {
        IrrigationBoxCodeConctnt: [v[H1], v[H2]].map(text).filter(Boolean).join(', ') || null, ConcatValveName: [v[V1], v[V2]].map(text).filter(Boolean).join(', ') || null,
        LineName: text(v[H1]) ? `Line ${c.codeOf(v[H1]).replace(/\D/g, '')}` : null });
      return { attributes: Object.fromEntries(Object.entries(set).filter(([k]) => names.has(k))) };
    });
    const r = await post(`${url}/applyEdits`, { updates: JSON.stringify(updates), rollbackOnFailure: true });
    const res = r.updateResults || [], no = res.find((x) => !x.success);
    if (no || res.length !== updates.length) throw new Error(no?.error?.description || 'השמירה לא הושלמה');
    changes.forEach((x) => Object.assign(by.get(x.gid).raw, x.after));
    c.regroup();
  }
  const FAIL = (e) => (e.code === 403 || e.code === 499 || e.code === 498 ? 'ArcGIS לא אישר את השמירה. ייתכן שאין הרשאה או שהחיבור פג.' : e.message);
  async function run(changes, done, after) {
    E.busy = true; E.note = ''; c.redraw();
    try { await write(changes); after(); E.note = `<p class="ie-ok" role="status">${t(done)} ${c.nAreas(changes.length)}.</p>`; }
    catch (e) { console.warn(e); E.note = `<p class="ie-bad" role="alert">${esc(t(FAIL(e)))}</p>`; }
    E.busy = false; c.redraw();
  }
  const save = () => { const { bad, changes } = plan(); if (bad.length || !changes.length || E.busy) return; run(changes, 'נשמר ב-ArcGIS Online:', () => { keep([{ when: Date.now(), changes }, ...log()]); reset(); E.ids.clear(); }); };
  const undo = (when) => { const l = log(), x = l.find((y) => y.when === when); if (!x || E.busy) return; run(x.changes.map((y) => ({ gid: y.gid, before: y.after, after: y.before })), 'העדכון בוטל:', () => keep(l.filter((y) => y !== x))); };

  // --- תצוגה ---
  const MIX = Symbol('mix');
  const value = (k) => { if (k in E.set) return E.set[k]; const v = new Set(picked().map((a) => (k === H1 || k === H2 ? c.codeOf(a.raw[k]) : text(a.raw[k])))); return v.size > 1 ? MIX : [...v][0] || ''; };
  const valveList = (k) => { const h = c.heads.get(c.codeOf(value(k) === MIX ? '' : value(k))); return h ? [...h.valves.keys()].filter(Boolean).map((v) => `<option value="${esc(v)}"></option>`).join('') : ''; };
  const input = (k, list, hint) => { const v = value(k); return `<label><span>${t(LABEL[k])}</span><input data-ed="${k}" list="ie-${list}" maxlength="${k === V1 || k === V2 ? 255 : 10}" autocomplete="off" dir="auto" data-i18n-skip value="${v === MIX ? '' : esc(v)}" placeholder="${v === MIX ? t('ערכים שונים') : hint}"></label>`; };
  function form() {
    if (E.rename) return `<div class="ie-form"><label><span>${t('שם המגוף')}</span><input data-ed="name" maxlength="255" autocomplete="off" dir="auto" data-i18n-skip value="${esc('name' in E.set ? E.set.name : E.rename.valve)}"></label></div><p class="gd-note">${t('השם ישתנה בכל השטחים שהמגוף הזה משקה.')}</p>`;
    const ty = value(TYPE), two = E.second || picked().some((a) => text(a.raw[H2]));
    return `<div class="ie-form"><label><span>${t(LABEL[TYPE])}</span><select data-ed="${TYPE}">${ty === MIX ? `<option value="" selected disabled>${t('ערכים שונים')}</option>` : ty ? '' : `<option value="">${t('לא צוין')}</option>`}${E.src.types.map((v) => `<option value="${esc(v)}"${v === ty ? ' selected' : ''}>${esc(t(v))}</option>`).join('')}</select></label>
      ${input(H1, 'heads', 'IE14')}${input(V1, 'v1', '')}${two ? `${input(H2, 'heads', '')}${input(V2, 'v2', '')}` : ''}</div>
      ${two ? '' : `<button type="button" class="ir-link" data-ie="second">${t('הוספת ראש נוסף לאותו שטח')}</button>`}
      <datalist id="ie-heads">${[...c.heads.keys()].sort().map((h) => `<option value="${esc(h)}"></option>`).join('')}</datalist><datalist id="ie-v1">${valveList(H1)}</datalist><datalist id="ie-v2">${valveList(H2)}</datalist>`;
  }
  function summary() {
    const { bad, changes } = plan(), fresh = E.rename ? [] : [H1, H2].map((k) => E.set[k] && c.codeOf(E.set[k])).filter((h) => h && !c.heads.has(h));
    return `${bad.map((b) => `<p class="ie-bad">${t(b)}</p>`).join('')}${!bad.length && fresh.length ? `<p class="ir-tag">${t('ראש חדש, שעוד לא מופיע בנתונים')}: <bdi>${esc(fresh.join(', '))}</bdi></p>` : ''}
      ${changes.length && !bad.length ? `<h3>${t('מה ישתנה')}</h3><ul class="ie-diff">${lines(changes)}</ul>` : bad.length ? '' : `<p class="gd-note">${t('עוד לא שיניתם דבר.')}</p>`}
      <div class="gd-actions"><button type="button" class="gd-btn is-main" data-ie="save"${changes.length && !bad.length && !E.busy ? '' : ' disabled'}>${t(E.busy ? 'שומרים…' : 'שמירה ב-ArcGIS Online')}</button><button type="button" class="gd-btn" data-ie="clear">${t('ביטול')}</button></div>`;
  }
  function history() {
    const l = log(); if (!l.length) return '';
    return `<details class="acc ie-log"><summary>${t('העדכונים האחרונים מהמחשב הזה')}</summary>${l.map((x) => `<section><header><b><bdi>${new Date(x.when).toLocaleString('he-IL', { dateStyle: 'short', timeStyle: 'short' })}</bdi></b><button type="button" class="ir-link" data-ie="undo" data-when="${x.when}"${E.busy ? ' disabled' : ''}>${t('החזרה למצב הקודם')}</button></header><ul class="ie-diff">${lines(x.changes)}</ul></section>`).join('')}</details>`;
  }
  function html() {
    if (E.src.state !== 'ok') { const [a, b] = WHY[E.src.state]; return `<div class="ir-start"><b>${t(a)}</b>${b ? `<p>${t(b)}</p>` : ''}${E.src.state === 'out' ? `<button type="button" class="gd-btn is-main" data-ie="signin">${t('התחברות')}</button>` : ''}</div>`; }
    const l = picked();
    return `<p class="ir-lead">${t('לוחצים במפה על השטחים שרוצים לעדכן, ממלאים את הפרטים ושומרים. השינוי נשמר בשכבה ומופיע לכולם.')} ${info('irEdit')}</p>${E.note}
      ${l.length ? `<section class="ir-area ie-box"><h3>${E.rename ? `${t('שינוי שם של מגוף בראש')} <bdi>${esc(E.rename.head)}</bdi>` : l.length > 1 ? t('עדכון כמה שטחים יחד') : t('עדכון שטח')}</h3><p>${c.nAreas(l.length)} · ${c.size(l.reduce((s, a) => s + a.m2, 0))}${E.rename ? '' : ` · ${t('לחיצה נוספת על שטח במפה מוסיפה או מסירה אותו.')}`}</p>${form()}<div class="ie-sum">${summary()}</div></section>`
        : `<div class="ir-start"><b>${t('עוד לא נבחרו שטחים')}</b><p>${t('אפשר לבחור כמה שטחים יחד. כדי לשנות שם של מגוף, פותחים את הראש שלו ולוחצים על המגוף.')}</p></div>`}${history()}`;
  }
  const root = c.body, sum = () => { const s = root.querySelector('.ie-sum'); if (s) s.innerHTML = summary(); };
  root.addEventListener('input', (e) => {
    const k = e.target.dataset.ed; if (!k) return;
    E.set[k] = e.target.value; E.note = '';
    if (k === H1 || k === H2) root.querySelector(`#ie-${k === H1 ? 'v1' : 'v2'}`).innerHTML = valveList(k);
    sum();
  });
  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-ie]'); if (!b) return; const k = b.dataset.ie;
    if (k === 'save') save(); else if (k === 'undo') undo(Number(b.dataset.when));
    else if (k === 'clear') { reset(); E.ids.clear(); E.note = ''; c.redraw(); } else if (k === 'second') { E.second = true; c.redraw(); }
    else if (k === 'signin') setTimeout(() => dispatchEvent(new CustomEvent('rh-signin-open')));
  });
  addEventListener('rh-auth', () => { reset(); E.ids.clear(); E.note = ''; check(); });
  return {
    check, html, can: () => E.src.state === 'ok', has: (id) => E.ids.has(id),
    toggle(id) { if (E.rename || E.busy) { if (E.busy) return; reset(); E.ids.clear(); } E.ids[E.ids.has(id) ? 'delete' : 'add'](id); if (!E.ids.size) reset(); E.note = ''; },
    pick(ids) { reset(); E.ids = new Set(ids); E.note = ''; },
    renameValve(head, valve) { reset(); E.ids = new Set(c.heads.get(head).valves.get(valve).areas.map((a) => a.id)); E.rename = { head, valve }; E.note = ''; },
  };
}
export const norm = (g) => String(g || '').replace(/[{}]/g, '').toLowerCase();
