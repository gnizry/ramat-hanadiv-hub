// לשונית "דבורים וצמחים": ההיררכיה של הדבורים (סוג ← משפחה ← סוג מדעי) והקשר בינן לבין הצמחים שעליהם נחתו
import { esc } from './own-common.js';

const sum = (l) => l.reduce((s, r) => s + r.n, 0);
const groups = (l, i) => [...l.reduce((m, r) => { (m.get(r.v[i]) || m.set(r.v[i], []).get(r.v[i])).push(r); return m; }, new Map())].map(([k, rows]) => ({ k, rows, n: sum(rows) })).sort((a, b) => b.n - a.n);

// levels: אינדקסים של שלוש הרמות; target, plot, transect: אינדקסים של צמח, חלקה וחתך; level: הרמה הנבחרת
export function beeLinks(now, { t, num, label, colorOf, levels, target, plot, transect, F, level, picked, card, heat, only }) {
  const total = sum(now) || 1;
  const pct = (v) => `${num((100 * v) / total, v / total < 0.01 ? 1 : 0)}%`;
  const short = (s, n) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

  // --- ההיררכיה: שורה לכל קבוצה, עם הזחה לפי הרמה. לחיצה מסננת ---
  const tree = (list, depth, color) => groups(list, levels[depth]).map((g) => {
    const c = depth === 0 ? colorOf(g.k) : color, i = levels[depth];
    // משפחה עם סוג אחד בלבד מוצגת בשורה אחת, כדי לא לחזור על אותו מספר
    const only1 = depth === 1 && groups(g.rows, levels[2]).length === 1 ? groups(g.rows, levels[2])[0].k : null;
    const name = only1 === null || label(levels[2], only1) === label(i, g.k) ? label(i, g.k) : `${label(i, g.k)} · ${label(levels[2], only1)}`;
    const row = `<button type="button" class="bee-row is-l${depth}${picked[i] === g.k ? ' is-on' : ''}" data-pick="${i}:${g.k}"><span data-i18n-skip>${esc(name)}</span><i><b style="width:${(100 * g.n) / total}%;background:${c}"></b></i><em>${num(g.n)}</em><small>${pct(g.n)}</small></button>`;
    return row + (depth < levels.length - 1 && only1 === null ? tree(g.rows, depth + 1, c) : '');
  }).join('');

  // --- הקשר לצמחים, ברמה שבוחרים ---
  const at = levels[level];
  const bees = groups(now, at).slice(0, 10), plants = groups(now, target);
  const top = plants.slice(0, 14);
  const colorAt = (g) => colorOf(groups(g.rows, levels[0])[0].k);
  const picker = `<div class="db-seg">${levels.map((i, n) => `<button type="button" data-level="${n}" aria-pressed="${n === level}">${t(F[i])}</button>`).join('')}</div>`;

  // זרימה: מהדבורים אל הצמחים. עובי הפס הוא מספר הנחיתות
  const flow = (() => {
    const links = [];
    bees.forEach((b) => top.forEach((p) => { const n = sum(b.rows.filter((r) => r.v[target] === p.k)); if (n) links.push({ b: b.k, p: p.k, n }); }));
    if (!links.length) return '';
    const H = 520, W = 800, gap = 5, all = links.reduce((s, l) => s + l.n, 0);
    const size = (side, k) => links.filter((l) => l[side] === k).reduce((s, l) => s + l.n, 0);
    const lefts = bees.filter((b) => size('b', b.k)), rights = top.filter((p) => size('p', p.k));
    const scale = (H - gap * Math.max(lefts.length, rights.length)) / all;
    const stack = (keys, side) => { let y = 0; return new Map(keys.map((g) => { const node = { y, h: size(side, g.k) * scale, used: 0 }; y += Math.max(node.h, 13) + gap; return [g.k, node]; })); };
    const L = stack(lefts, 'b'), R = stack(rights, 'p');
    const order = (l) => lefts.findIndex((g) => g.k === l.b) * 100 + rights.findIndex((g) => g.k === l.p);
    const paths = links.sort((a, b) => order(a) - order(b)).map((l) => {
      const a = L.get(l.b), b = R.get(l.p), h = l.n * scale, y1 = a.y + a.used, y2 = b.y + b.used;
      a.used += h; b.used += h;
      return `<path d="M188 ${y1}C400 ${y1} 400 ${y2} 612 ${y2}L612 ${y2 + h}C400 ${y2 + h} 400 ${y1 + h} 188 ${y1 + h}Z" fill="${colorAt(lefts.find((g) => g.k === l.b))}" fill-opacity=".4" data-tip="${esc(`${label(at, l.b)} ← ${label(target, l.p)}: ${num(l.n)}`)}"/>`;
    }).join('');
    const nodes = (map, i, x, tx, anchor, color) => [...map].map(([k, n]) => `<g data-pick="${i}:${k}"><rect x="${x}" y="${n.y}" width="12" height="${Math.max(2, n.h)}" rx="3" fill="${color(k)}"/><text x="${tx}" y="${n.y + Math.max(n.h, 9) / 2 + 4}" text-anchor="${anchor}" data-i18n-skip>${esc(short(label(i, k), 26))}</text></g>`).join('');
    const height = Math.max(H, ...[...L.values(), ...R.values()].map((n) => n.y + Math.max(n.h, 13)));
    return `<svg viewBox="0 0 ${W} ${height + 4}" direction="ltr" class="ig-svg ig-flow" role="img">${paths}${nodes(L, at, 176, 168, 'end', (k) => colorAt(lefts.find((g) => g.k === k)))}${nodes(R, target, 612, 632, 'start', () => '#3f7d3a')}</svg>`;
  })();

  // לכל קבוצת דבורים: חמשת הצמחים שעליהם נחתה הכי הרבה
  const favourites = `<div class="bee-favs">${bees.map((b) => {
    const list = groups(b.rows, target).slice(0, 5), max = list[0]?.n || 1;
    return `<figure style="--c:${colorAt(b)}"><figcaption><b data-i18n-skip>${esc(label(at, b.k))}</b><small>${num(b.n)} ${t('נחיתות')} · ${num(groups(b.rows, target).length)} ${t('מיני צמחים')}</small></figcaption>${list.map((p) => `<button type="button" data-pick="${target}:${p.k}"><span data-i18n-skip>${esc(label(target, p.k))}</span><i><b style="width:${(100 * p.n) / max}%"></b></i><em>${num((100 * p.n) / b.n)}%</em></button>`).join('')}</figure>`;
  }).join('')}</div>`;

  // ולהיפך: לכל צמח, אילו דבורים נחתו עליו
  const visitors = `<div class="bee-visit">${top.map((p) => `<button type="button" data-pick="${target}:${p.k}"><span data-i18n-skip>${esc(label(target, p.k))}</span><i>${groups(p.rows, at).map((g) => `<b style="width:${(100 * g.n) / p.n}%;background:${colorAt(g)};opacity:${bees.findIndex((x) => x.k === g.k) % 2 ? 0.65 : 1}" data-tip="${esc(`${label(at, g.k)}: ${num(g.n)}`)}"></b>`).join('')}</i><em>${num(p.n)}</em></button>`).join('')}</div>`;
  const key = `<ul class="ch-legend">${groups(now, levels[0]).map((g) => `<li><i style="background:${colorOf(g.k)}"></i><span data-i18n-skip>${esc(label(levels[0], g.k))}</span></li>`).join('')}</ul>`;

  const who = card(t('מי הדבורים'), `<div class="bee-tree">${tree(now, 0)}</div>`, { note: t('שלוש רמות: סוג דבורה, משפחה וסוג מדעי. לחיצה על שורה מסננת את כל הדשבורד.') });
  if (only === 'who') return who;

  // בתי הגידול: לכל חלקה, אילו דבורים ואילו צמחים
  const share = (l, list) => `<i class="bee-mix">${groups(l, at).map((g) => `<b style="width:${(100 * g.n) / sum(l)}%;background:${colorAt(g)};opacity:${list.findIndex((x) => x.k === g.k) % 2 ? 0.65 : 1}" data-tip="${esc(`${label(at, g.k)}: ${num((100 * g.n) / sum(l))}%`)}"></b>`).join('')}</i>`;
  const plots = groups(now, plot);
  const habitats = `<div class="bee-favs">${plots.map((h) => `<figure style="--c:#5f7d2a"><figcaption><b data-i18n-skip>${esc(label(plot, h.k))}</b><small>${num(h.n)} ${t('נחיתות')} · ${num(groups(h.rows, target).length)} ${t('מיני צמחים')}${h.rows.length < 30 ? ` · ${t('מעט נתונים')}` : ''}</small></figcaption>${share(h.rows, bees)}${groups(h.rows, target).slice(0, 5).map((p, _, list) => `<button type="button" data-pick="${target}:${p.k}"><span data-i18n-skip>${esc(label(target, p.k))}</span><i><b style="width:${(100 * p.n) / list[0].n}%"></b></i><em>${num((100 * p.n) / h.n)}%</em></button>`).join('')}</figure>`).join('')}</div>`;
  const byName = (a, b) => `${label(plot, groups(a.rows, plot)[0].k)} ${label(transect, a.k)}`.localeCompare(`${label(plot, groups(b.rows, plot)[0].k)} ${label(transect, b.k)}`, 'he', { numeric: true });
  const table = groups(now, transect).sort(byName).map((tr) => { const c = new Map(groups(tr.rows, at).map((g) => [g.k, g.n])); return {
    label: `${label(plot, groups(tr.rows, plot)[0].k)} · ${label(transect, tr.k)}`, data: true, attrs: `data-pick="${transect}:${tr.k}"`,
    cells: bees.map((b) => (c.has(b.k) ? { v: (100 * c.get(b.k)) / tr.n, text: num(c.get(b.k)), tip: `${label(transect, tr.k)} · ${label(at, b.k)}: ${num(c.get(b.k))} (${num((100 * c.get(b.k)) / tr.n)}%)` } : null)),
  }; });

  return who
    + card(t('איזו דבורה על איזה צמח'), `<div class="bee-scroll">${flow}</div>`, { note: t('פס עבה יותר: יותר נחיתות. בוחרים את רמת הפירוט של הדבורים.'), tools: picker })
    + card(t('בתי הגידול: מי נמצא בכל חלקה'), habitats + key, { note: t('הפס הצבעוני מראה את הרכב הדבורים בחלקה, ומתחתיו הצמחים שעליהם נחתו הכי הרבה. מספר הביקורים שונה בין החלקות, ולכן משווים אחוזים.'), tools: picker })
    + card(t('חתכי הניטור'), table.length ? heat(table, bees.map((b) => label(at, b.k))) : '', { note: t('המספר הוא נחיתות. צבע כהה: חלק גדול יותר מהדבורים בחתך.') })
    + card(t('הצמחים המועדפים על כל דבורה'), favourites, { note: t('האחוז הוא מתוך כל הנחיתות של אותה דבורה.') })
    + card(t('מי מבקר בכל צמח'), visitors + key, { note: t('כל פס הוא צמח, והצבעים מראים אילו דבורים נחתו עליו.') });
}
