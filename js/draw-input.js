// שרטוט על המפה במקום שכבה קיימת: נקודות, קווים או שטחים. השרטוט נוסף כשכבה ונבחר כקלט של הכלי.
import { startDraw, stopDraw, finishDraw, showSketch } from './input-filter.js';
import { t } from './i18n.js';

const KINDS = [['points', 'נקודות'], ['line', 'קו'], ['poly', 'שטח']];
const HINT = { points: 'לחצו על כל נקודה, ואז "סיום".', line: 'לחצו לאורך הקו. לחיצה כפולה מסיימת קו, ואפשר להתחיל עוד אחד.', poly: 'לחצו על פינות השטח. לחיצה כפולה מסיימת שטח, ואפשר להתחיל עוד אחד.' };
const NAMES = { points: 'נקודות', line: 'קו', poly: 'שטח' };
let owner = null, count = 0;

// geom: ‏'polygon' / ‏'line' מגביל את סוג השרטוט. done מקבל את השכבה שנוספה
export function drawInput(ctx, host, geom, done) {
  const { map } = ctx;
  const kinds = KINDS.filter(([k]) => !geom || (geom === 'polygon' ? 'poly' : 'line') === k);
  const box = document.createElement('div'); box.className = 'tb-draw';
  box.innerHTML = `<div class="tb-frow"><span>✏️ ${t('או שרטוט על המפה')}:</span>${kinds.map(([k, n]) => `<button type="button" data-kind="${k}">${t(n)}</button>`).join('')}</div>
    <div data-active hidden><div class="acct-msg" data-hint></div><div class="tb-frow"><button type="button" data-done class="is-main">${t('סיום')}</button><button type="button" data-cancel>${t('ביטול')}</button></div></div>`;
  host.append(box);
  const q = (s) => box.querySelector(s);
  let kind = '', shapes = [], closing = false;
  const features = () => shapes.flatMap((g) => (g.type === 'MultiPoint' ? g.coordinates.map((c) => ({ type: 'Point', coordinates: c })) : [g]))
    .map((geometry, i) => ({ type: 'Feature', geometry, properties: { 'מספר': i + 1 } }));
  const reset = () => { kind = ''; shapes = []; owner = null; q('[data-active]').hidden = true; stopDraw(); showSketch(map, []); };
  const next = () => startDraw(map, kind, (current) => showSketch(map, [...features(), ...current]), (shape) => {
    if (owner !== box) return;
    shapes.push(shape); showSketch(map, features());
    if (kind !== 'points' && !closing) next(); // אפשר לשרטט עוד
  });
  box.querySelectorAll('[data-kind]').forEach((b) => b.addEventListener('click', () => {
    document.querySelectorAll('.tb-draw [data-active]').forEach((a) => { a.hidden = true; });
    kind = b.dataset.kind; shapes = []; owner = box; closing = false;
    showSketch(map, []); q('[data-hint]').textContent = t(HINT[kind]); q('[data-active]').hidden = false; next();
  }));
  q('[data-cancel]').addEventListener('click', reset);
  q('[data-done]').addEventListener('click', async () => {
    closing = true; finishDraw(); closing = false;
    const list = features(), k = kind;
    if (!list.length) { q('[data-hint]').textContent = t('עוד לא שורטט כלום.'); next(); return; }
    reset();
    const url = URL.createObjectURL(new Blob([JSON.stringify({ type: 'FeatureCollection', features: list })], { type: 'application/geo+json' }));
    const id = `draw-${Date.now()}`;
    await ctx.addUserLayer('added', { id, title: `${t('שרטוט')} ${++count} (${t(NAMES[k])})`, ext: { type: 'geojson', url }, noZoom: true }, true);
    done(ctx.allLayers.find((l) => l.itemId === id));
  });
}
