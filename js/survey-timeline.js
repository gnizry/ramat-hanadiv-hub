// "הניטור לאורך השנים": בוחרים סקר ומין, ומריצים את התצפיות במפה שנה אחר שנה, לצד הגשם בחורף שלפניה.
import { t, lang } from './i18n.js';
import { esc, getJSON } from './own-common.js';
import { MONITORS } from './monitor-config.js';
import { load } from './around.js';
import { rainBySeason } from './rain.js';

// name: העמודה של המין. sum: סופרים פרטים ולא רשומות
const SETS = [
  { id: 'birds', name: 'מין' }, { id: 'butterflies', name: 'מין', sum: true }, { id: 'bees', name: 'סוג דבורה', sum: true },
  { id: 'phenology', name: 'מין' }, { id: 'gazelles', name: 'קבוצה', sum: true }, { id: 'roadkill', name: 'מין' },
];

export function initTimeline(ctx) {
  const { map } = ctx;
  let timer = null, run = 0, rain = null;
  const stop = () => {
    run++; clearInterval(timer); timer = null;
    if (map.getLayer('tl-points')) map.removeLayer('tl-points');
    if (map.getSource('tl')) map.removeSource('tl');
  };
  function draw(features) {
    const data = { type: 'FeatureCollection', features };
    if (map.getSource('tl')) return map.getSource('tl').setData(data);
    map.addSource('tl', { type: 'geojson', data });
    map.addLayer({ id: 'tl-points', type: 'circle', source: 'tl', paint: { 'circle-radius': ['interpolate', ['linear'], ['sqrt', ['get', 'n']], 1, 5, 10, 20], 'circle-color': '#d9480f', 'circle-opacity': 0.6, 'circle-stroke-color': '#fff', 'circle-stroke-width': 1.5 } });
  }

  function show(out) {
    stop();
    out.innerHTML = `<label class="an-l">${t('סקר')}<select data-set>${SETS.map((s) => `<option value="${s.id}">${t(MONITORS[s.id].title)}</option>`).join('')}</select></label><div data-body></div>`;
    const body = out.querySelector('[data-body]'), pick = out.querySelector('[data-set]');
    async function choose() {
      const set = SETS.find((s) => s.id === pick.value), id = ++run;
      clearInterval(timer); timer = null;
      body.innerHTML = `<div class="acct-msg">${t('טוען נתוני ניטור…')}</div>`;
      let D;
      try {
        [D] = await Promise.all([load(set.id), rain ? null : getJSON('data/weather.json').then((W) => { rain = rainBySeason(W); }).catch(() => {})]);
      } catch (e) { console.warn(e); if (id === run) body.innerHTML = `<div class="acct-msg">${t('טעינת הנתונים נכשלה')}</div>`; return; }
      if (id !== run) return;
      const col = D.fields.indexOf(set.name) + 1;
      const rows = D.rows.filter((r) => r[r.length - 1]);
      const years = [...new Set(rows.map((r) => +r[0].slice(0, 4)))].sort((a, b) => a - b);
      const label = (k) => { const v = D.dicts[col - 1][k]; return (lang !== 'he' && D.latin?.[v]) || v; };
      const totals = new Map();
      rows.forEach((r) => totals.set(r[col], (totals.get(r[col]) || 0) + 1));
      const species = [...totals].filter(([k]) => D.dicts[col - 1][k]).sort((a, b) => b[1] - a[1]).slice(0, 60);
      body.innerHTML = `<label class="an-l">${t('מה להציג')}<select data-sp><option value="">${t('הכול')}</option>${species.map(([k]) => `<option value="${k}" data-i18n-skip>${esc(label(k))}</option>`).join('')}</select></label>
        <div class="tl-year"><b data-year></b><button type="button" class="acct-more" data-play>${t('הפעלה')}</button></div>
        <input type="range" data-range min="0" max="${years.length - 1}" value="0" dir="ltr" aria-label="${t('שנה')}">
        <div class="rs-mini" data-info></div>
        <p class="ar-note">${t('גודל העיגול: כמה נרשם באותו מקום. שינוי בין שנים יכול לנבוע גם ממספר ימי הסקר.')}</p>`;
      const q = (s) => body.querySelector(s);
      const year = () => years[+q('[data-range]').value];
      const render = () => {
        const y = year(), sp = q('[data-sp]').value, places = new Map();
        let total = 0;
        rows.forEach((r) => {
          if (+r[0].slice(0, 4) !== y || (sp !== '' && r[col] !== +sp)) return;
          const n = set.sum ? Number(r[r.length - 2]) || 0 : 1, at = r[r.length - 1];
          total += n;
          const p = places.get(String(at)) || places.set(String(at), { at, n: 0 }).get(String(at));
          p.n += n;
        });
        draw([...places.values()].map((p) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: p.at }, properties: { n: p.n } })));
        const r = rain?.(y);
        q('[data-year]').textContent = y;
        q('[data-info]').innerHTML = `<span>${t('סה"כ')}: <b>${total.toLocaleString()}</b></span><span>${t('גשם בחורף שלפני')}: <b>${r ? `${r.mm} ${t('מ"מ')}` : '–'}</b>${r?.estimated ? ` (${t('אומדן')})` : ''}</span>`;
      };
      const pause = () => { clearInterval(timer); timer = null; q('[data-play]').textContent = t('הפעלה'); };
      q('[data-range]').addEventListener('input', () => { pause(); render(); });
      q('[data-sp]').addEventListener('change', render);
      q('[data-play]').addEventListener('click', () => {
        if (timer) return pause();
        const range = q('[data-range]');
        if (+range.value === years.length - 1) range.value = 0;
        q('[data-play]').textContent = t('עצירה');
        render();
        timer = setInterval(() => { if (+range.value >= years.length - 1) return pause(); range.value = +range.value + 1; render(); }, 1300);
      });
      render();
      // מתמקדים באזור של כל התצפיות של הסקר (בלי חריגים רחוקים), כדי שההשוואה בין שנים תהיה באותה תצוגה
      const mid = (i) => { const v = rows.map((r) => r[r.length - 1][i]).sort((a, b) => a - b); return [v[Math.floor(v.length * 0.02)], v[Math.floor(v.length * 0.98)]]; };
      const [w, e] = mid(0), [s, n] = mid(1);
      const side = innerWidth > 900 ? { left: 450, right: 420 } : { left: 30, right: 30 };
      map.fitBounds([[w, s], [e, n]], { padding: { top: 90, bottom: 90, ...side }, maxZoom: 15.5 });
    }
    pick.addEventListener('change', choose);
    choose();
  }
  show.stop = stop;
  return show;
}
