// חוברת ההשקיה להדפסה: שער, תוכן, רשת המים, מפה כללית, עמודים לכל ראש מערכת, מפתחות ויומן שטח.
// כל עמוד הוא דף A4 שלם עם שוליים משלו, ולכן שום הגדרת שוליים בחלון ההדפסה לא חותכת אותו.
import { esc } from './own-common.js';

const pill = (s, r) => (String(s).length > 2 ? r * 1.45 : r); // קוד של ראש צריך תווית רחבה יותר מעיגול
const LON = 93900, LAT = 110900, ROWS = 12; // מטרים למעלה, ומספר שורות מגופים בעמוד ראשון
const X = (p) => p[0] * LON, Y = (p) => -p[1] * LAT, f1 = (v) => v.toFixed(1);
const rings = (a) => (a.geometry.type === 'Polygon' ? a.geometry.coordinates : a.geometry.coordinates.flat());
const bounds = (pts) => { const xs = pts.map(X), ys = pts.map(Y); return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; };
// מדלגים על נקודות צפופות שלא רואים בקנה המידה של הדף, כדי שקובץ ה-PDF יישאר קל
const thin = (r, tol) => { let last = null; return r.filter((p, i) => { if (last && i < r.length - 1 && Math.hypot(X(p) - X(last), Y(p) - Y(last)) < tol) return false; last = p; return true; }); };
const pathOf = (a, tol) => rings(a).map((r) => thin(r, tol)).filter((r) => r.length > 3).map((r) => `M${r.map((p) => `${f1(X(p) - OX)} ${f1(Y(p) - OY)}`).join('L')}Z`).join('');
let OX = 0, OY = 0; // ראשית קרובה, כדי שהמספרים ב-SVG יהיו קצרים

// c: כל מה שהחוברת צריכה מהעמוד. ראו book() ב-irrigation.js
export function bookHtml(c) {
  const { t, num, size, heads, areas, core, typeColor, planted } = c, L = (s) => esc(t(s));
  const all = bounds(core.flatMap((a) => rings(a)[0])); [OX, OY] = all;
  const pages = []; // { html, mark }: העמודים לפי הסדר. מספרי העמודים נקבעים בסוף
  const at = new Map(); // ראש מערכת -> מספר העמוד שלו
  const sum = (l) => l.reduce((s, a) => s + a.m2, 0);

  // מפה שממלאת מסגרת w על h במילימטרים
  function map({ w, h, pts, fill, labels = [], dots = [], pad = 14, pipes = true, strong = null }) {
    let [x0, y0, x1, y1] = bounds(pts); x0 -= pad; y0 -= pad; x1 += pad; y1 += pad;
    const need = w / h; if ((x1 - x0) / (y1 - y0) < need) { const d = ((y1 - y0) * need - (x1 - x0)) / 2; x0 -= d; x1 += d; } else { const d = ((x1 - x0) / need - (y1 - y0)) / 2; y0 -= d; y1 += d; }
    const mm = (x1 - x0) / w, seen = (p) => X(p) > x0 && X(p) < x1 && Y(p) > y0 && Y(p) < y1, px = (p) => f1(X(p) - OX), py = (p) => f1(Y(p) - OY); // mm: כמה מטרים במילימטר על הנייר
    const step = [5, 10, 20, 50, 100, 200, 500].find((s) => s / mm > 18) || 1000, bx = x1 - OX - step - 4 * mm, by = y1 - OY - 4 * mm, tag = (p, s, r, bg, ink = '#fff') => `<rect x="${f1(X(p) - OX - pill(s, r) * mm)}" y="${f1(Y(p) - OY - r * mm)}" width="${f1(pill(s, r) * 2 * mm)}" height="${f1(r * 2 * mm)}" rx="${f1(r * mm)}" fill="${bg}" stroke="#fff" stroke-width="${f1(0.35 * mm)}"/><text x="${px(p)}" y="${f1(Y(p) - OY + r * mm * 0.36)}" text-anchor="middle" font-size="${f1(r * mm * (String(s).length > 2 ? 0.78 : 1.15))}" font-weight="700" fill="${ink}">${esc(s)}</text>`;
    const near = areas.filter((a) => a.m2 > (mm * 1.2) ** 2 && rings(a)[0].some(seen)), color = new Map(near.map((a) => [a, fill(a)]));
    return `<svg class="bk-map" style="width:${w}mm;height:${h}mm" viewBox="${f1(x0 - OX)} ${f1(y0 - OY)} ${f1(x1 - x0)} ${f1(y1 - y0)}" direction="ltr"><rect x="${f1(x0 - OX)}" y="${f1(y0 - OY)}" width="100%" height="100%" fill="#f7f9f5"/>
      ${near.filter((a) => !color.get(a)).map((a) => `<path d="${pathOf(a, mm * 0.5)}" fill-rule="evenodd" fill="#e6ebe5" stroke="#fff" stroke-width="${f1(0.12 * mm)}"/>`).join('')}
      ${near.filter((a) => color.get(a)).map((a) => `<path d="${pathOf(a, mm * 0.2)}" fill-rule="evenodd" fill="${color.get(a)}" stroke="${strong ? '#22333a' : '#fff'}" stroke-width="${f1((strong ? 0.18 : 0.1) * mm)}"/>`).join('')}
      ${pipes ? c.pipes.map((p) => `<path d="M${p.map((q) => `${px(q)} ${py(q)}`).join('L')}" fill="none" stroke="#1677c8" stroke-width="${f1(0.55 * mm)}" stroke-linejoin="round" opacity=".85"/>`).join('') : ''}
      ${dots.filter((d) => seen(d.at)).map((d) => tag(d.at, d.label, d.r || 3.4, d.color || '#12323c')).join('')}${labels.filter((l) => seen(l.at)).map((l) => tag(l.at, l.label, 2.1, '#fff', '#12323c').replace('stroke="#fff"', 'stroke="#12323c"')).join('')}
      <g fill="#12323c"><path d="M${f1(bx)} ${f1(by)}h${step}v${f1(-1 * mm)}h${-step}z"/><text x="${f1(bx + step / 2)}" y="${f1(by - 1.8 * mm)}" text-anchor="middle" font-size="${f1(2.6 * mm)}" paint-order="stroke" stroke="#f7f9f5" stroke-width="${f1(0.6 * mm)}">${step} ${L('מ׳')}</text></g>
      <g transform="translate(${f1(x0 - OX + 7 * mm)} ${f1(y0 - OY + 5 * mm)}) scale(${f1(mm * 10) / 10})" fill="#12323c"><path d="M0-3 2.2 3.4 0 2-2.2 3.4z"/><text y="7" text-anchor="middle" font-size="3">${L('צ')}</text></g></svg>`;
  }
  const add = (html, title = '', cls = '') => pages.push({ html, title, cls });
  const table = (head, rows, cls = '') => `<table class="bk-table ${cls}"><thead><tr>${head.map((x) => `<th>${x}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table>`;
  const dot = (color) => `<i class="bk-dot" style="background:${color}"></i>`;
  const bars = (l) => { const kinds = [...new Set(l.map((a) => a.type))].map((k) => [k, sum(l.filter((a) => a.type === k))]).sort((a, b) => b[1] - a[1]), max = Math.max(1, kinds[0]?.[1] || 0); return `<ul class="bk-bars">${kinds.map(([k, v]) => `<li><span>${L(k || 'לא צוין')}</span><i><b style="width:${f1((100 * v) / max)}%;background:${typeColor(k)}"></b></i><em>${size(v)}</em></li>`).join('')}</ul>`; };
  const fact = (v, l) => `<div><b>${v}</b><span>${L(l)}</span></div>`;
  const watered = areas.filter((a) => a.feeds.length);

  // 1. שער
  add(`<div class="bk-photo"><img src="assets/book-cover.jpg" alt=""><small>${L('צילום')}: Yadid Levy</small></div><div class="bk-cover"><img class="bk-logo" src="assets/logo-ramat-hanadiv.png" alt="${L('רמת הנדיב')}"><h1>${L('חוברת השקיה')}</h1><h2>${L('גני הזיכרון, רמת הנדיב')}</h2><p>${L('איזה ראש מערכת ואיזה מגוף משקים כל שטח, ומה סוגרים כשיש תקלה.')}</p>
    <div class="bk-facts">${fact(num(heads.length), 'ראשי מערכת')}${fact(num(new Set(watered.flatMap((a) => a.feeds.map((f) => f.valve)).filter(Boolean)).size), 'מגופים')}${fact(num(watered.length), 'שטחים מושקים')}${fact(size(sum(watered)), 'שטח מושקה')}</div>
    <p class="bk-date">${L('מעודכן לתאריך')} ${esc(c.today)}</p></div>`, '', 'is-cover');
  // 2. איך משתמשים
  const how = [['מחפשים לפי ראש', 'בתוכן העניינים רשומים כל הראשים ומספר העמוד של כל אחד.'], ['מחפשים לפי מגוף או מקום', 'במפתח המגופים בסוף החוברת כל המגופים לפי סדר האלף־בית, עם הראש והעמוד.'], ['מזהים את השטח במפה', 'בכל עמוד של ראש, לכל מגוף יש צבע ומספר. אותו מספר מופיע במפה ובטבלה.'], ['יש תקלה בראש או בקו', 'בתיבה "לסגירת המים" כתוב איזה מגוף ראשי סוגרים, ואילו ראשים נוספים נשארים בלי מים.'], ['צריך להשקות בינתיים', 'בתיבה "אם הראש מושבת" רשומים ראש אחר שמשקה חלק מהשטחים, והמקור הקרוב לחיבור זמני.']];
  add(`<h1>${L('איך משתמשים בחוברת')}</h1><ol class="bk-how">${how.map(([a, b]) => `<li><b>${L(a)}</b><span>${L(b)}</span></li>`).join('')}</ol>
    <h2>${L('מושגים')}</h2><dl class="bk-terms">${[['ראש מערכת', 'ארון שממנו יוצאים כמה מגופים. לכל ראש יש קוד, למשל IE14. ברוב הראשים האות W מציינת את הקו המערבי והאות E את המזרחי.'], ['מגוף', 'ברז שמשקה קבוצה של שטחים יחד. לרוב יש לו מספר ושם של מקום או צמח.'], ['מגוף ראשי', 'ברז על הקו הראשי. סגירה שלו עוצרת את המים לכל הראשים שאחריו.'], ['שטח מושקה', 'ערוגה, מדשאה או חלקת שיחים אחת, כפי שמופתה בגנים.']].map(([a, b]) => `<dt>${L(a)}</dt><dd>${L(b)}</dd>`).join('')}</dl>
    <h2>${L('סוגי השטחים')}</h2>${bars(watered)}<p class="bk-note">${L('הנתונים נלקחו משכבות הגנים ב-ArcGIS ביום ההפקה. מצב המגופים בשטח אינו נמדד, ולכן בודקים במקום לפני סגירה או פתיחה.')}</p>`, 'איך משתמשים בחוברת');
  // 3. תוכן: נכתב בסוף, כשידועים מספרי העמודים
  const toc = pages.push({ html: '', title: 'תוכן העניינים', cls: '' }) - 1;
  // 4. רשת המים
  add(`<h1>${L('רשת ההשקיה הראשית')}</h1><p>${L('מתחנת המים, דרך הקווים והמגופים הראשיים, אל ראשי המערכת. המרחקים אינם לפי קנה מידה.')}</p><div class="bk-net">${c.network}</div>`, 'רשת ההשקיה הראשית');
  // 5. מגופים ראשיים
  add(`<h1>${L('מגופים ראשיים: מה כל אחד סוגר')}</h1>${map({ w: 182, h: 118, pts: [...c.mains.map((m) => m.at), ...c.pipes.flat()], fill: () => '', dots: [...heads.flatMap((h) => h.spots.map((s) => ({ at: s.at, label: h.code, color: h.color, r: 3 }))), ...c.mains.map((m, i) => ({ at: m.at, label: i + 1, color: '#d62828', r: 2.6 }))] })}
    ${table(['', L('מגוף ראשי'), L('ראשים שנשארים בלי מים'), L('שטח מושקה')], c.mains.map((m, i) => `<tr><td><b class="bk-red">${i + 1}</b></td><td>${esc(m.name)}</td><td dir="ltr" class="bk-codes">${m.dry.map(esc).join(', ') || '–'}</td><td>${size(m.m2)}</td></tr>`))}<p class="bk-note">${L('המספרים האדומים במפה הם המגופים הראשיים.')}</p>`, 'מגופים ראשיים');
  // 6. מפה כללית
  add(`<h1>${L('מפת הגנים לפי ראש מערכת')}</h1>${map({ w: 182, h: 205, pts: core.flatMap((a) => rings(a)[0]), fill: (a) => (a.feeds.length ? c.head(a.feeds[0].head).color : ''), dots: heads.flatMap((h) => h.spots.map((s) => ({ at: s.at, label: h.code, color: '#12323c', r: 3.3 }))) })}<p class="bk-note">${L('כל צבע הוא ראש מערכת אחד. הקווים הכחולים הם קווי ההשקיה הראשיים.')}</p>`, 'מפת הגנים לפי ראש מערכת');

  // 7. עמוד לכל ראש
  for (const h of heads) {
    const vs = c.valvesOf(h), color = (a) => { const f = a.feeds.find((x) => x.head === h.code); return f ? c.valveColor(h, f.valve) : ''; }, n = Math.min(vs.length, ROWS), s = c.safety(h);
    // המפה מתמקדת ברוב השטחים. שטחים בודדים רחוקים מצוינים בהערה ומופיעים במפה הקטנה
    const pts = h.areas.flatMap((a) => rings(a)[0]), spots = h.spots.filter((p) => h.areas.some((a) => c.meters(a.at, p.at) < 250)).map((p) => p.at);
    const row = (v, i) => { const kinds = [...new Set(v.areas.map((a) => a.type))]; return `<tr><td>${dot(c.valveColor(h, v.name))} <b>${i + 1}</b></td><td data-i18n-skip><b>${esc(v.name || t('מגוף לא רשום'))}</b></td><td>${kinds.map((k) => L(k || 'לא צוין')).join(', ')}</td><td>${num(v.areas.length)}</td><td>${size(v.m2)}</td></tr>`; };
    const cols = [L('מס׳'), L('מגוף'), L('סוג שטח'), L('שטחים'), L('גודל')], rows = vs.map(row);
    at.set(h.code, pages.length + 1);
    add(`<header class="bk-head" style="--c:${h.color}"><h1><bdi>${esc(h.code)}</bdi></h1><div><b>${L('ראש מערכת')}</b><span>${c.source(h)} · ${esc(s.line)}</span></div><div class="bk-facts">${fact(size(h.m2), 'שטח מושקה')}${fact(num(h.areas.length), 'שטחים')}${fact(num(vs.length), 'מגופים')}</div></header>
      <div class="bk-row"><section><h3>${L('מה הוא משקה')}</h3>${bars(h.areas)}</section>
        <section><h3>${L('לסגירת המים')}</h3><p>${esc(s.close)}</p>${s.also.length ? `<p>${L('נסגרים יחד איתו')}: <bdi>${s.also.map(esc).join(', ')}</bdi></p>` : ''}<h3>${L('אם הראש מושבת')}</h3><p>${s.second.length ? `${L('חלק מהשטחים מקבלים מים גם מראש')} <bdi>${s.second.map(esc).join(', ')}</bdi>. ` : ''}${s.near ? `${L('ראש קרוב')}: <bdi>${esc(s.near[0])}</bdi>, ${num(s.near[1])} ${L('מ׳')}. ` : ''}${s.tap ? `${L(s.tap[0])}${s.tap[2] ? ` <bdi>${esc(s.tap[2])}</bdi>` : ''}: ${num(s.tap[1])} ${L('מ׳')}.` : ''}</p></section>
        <section class="bk-where">${map({ w: 42, h: 42, pts: [...core.flatMap((a) => rings(a)[0]), ...pts], fill: (a) => (h.areas.includes(a) ? h.color : ''), pipes: false, pad: 5 }).replace(/<g fill="#12323c">[\s\S]*?<\/g>/, '').replace(/<g transform[\s\S]*?<\/g>/, '')}<small>${L('המיקום בגנים')}</small></section></div>
      ${map({ w: 182, h: rows.length > ROWS ? 82 : Math.max(84, Math.round(Math.min(125, 196 - 8 * n))), pts: [...pts, ...spots], fill: color, strong: true, dots: spots.map((p) => ({ at: p, label: h.code, color: '#12323c', r: 3.6 })), labels: vs.map((v, i) => ({ at: inside([...v.areas].sort((a, b) => b.m2 - a.m2)[0]), label: i + 1 })) })}
      ${table(cols, rows.slice(0, ROWS), 'is-valves')}${rows.length > ROWS ? `<p class="bk-note">${L('המשך הטבלה בעמוד הבא.')}</p>` : n <= 9 ? `<section class="bk-lines"><h3>${L('הערות מהשטח')}</h3></section>` : ''}`, `${t('ראש מערכת')} ${h.code}`);
    if (rows.length > ROWS) add(`<header class="bk-head is-more" style="--c:${h.color}"><h1><bdi>${esc(h.code)}</bdi></h1><div><b>${L('ראש מערכת')}</b><span>${L('המשך')}</span></div></header>${table(cols, rows.slice(ROWS), 'is-valves')}<section class="bk-lines"><h3>${L('הערות מהשטח')}</h3></section>`, `${t('ראש מערכת')} ${h.code}`);
  }

  // 8. מפתחות: שטחים שמתייבשים ראשונים, ואז כל המגופים
  const index = (title, note, entries, per) => { for (let i = 0; i < entries.length; i += per) add(`<h1>${L(title)}${i ? ` <small>(${L('המשך')})</small>` : ''}</h1>${i ? '' : `<p>${L(note)}</p>`}<ul class="bk-index">${entries.slice(i, i + per).join('')}</ul>`, title); };
  const entry = (name, h, extra = '') => `<li><span data-i18n-skip>${esc(name)}</span><em>${extra}</em><b style="--c:${h.color}"><bdi>${esc(h.code)}</bdi></b><u>${at.get(h.code)}</u></li>`;
  const valves = heads.flatMap((h) => c.valvesOf(h).map((v) => ({ h, v })));
  const urgent = ['עונתיים', 'מדשאות'].flatMap((k) => [`<li class="is-title">${dot(typeColor(k))} ${L(k)}</li>`, ...valves.map((x) => ({ ...x, l: x.v.areas.filter((a) => a.type === k) })).filter((x) => x.l.length).sort((a, b) => sum(b.l) - sum(a.l)).map((x) => entry(x.v.name || t('מגוף לא רשום'), x.h, size(sum(x.l))))]);
  index('עונתיים ומדשאות: מי משקה אותם', 'השטחים שמתייבשים ראשונים בקיץ, מהגדול לקטן. העמודה האחרונה היא מספר העמוד בחוברת.', urgent, 84);
  const bare = (s) => s.replace(/^\d+\s*/, '');
  index('מפתח המגופים', 'כל המגופים לפי סדר האלף־בית, בלי להתחשב במספר שלפני השם. ליד כל מגוף: הראש ומספר העמוד.', valves.filter((x) => x.v.name).sort((a, b) => bare(a.v.name).localeCompare(bare(b.v.name), 'he')).map((x) => entry(x.v.name, x.h)), 90);
  // 9. יומן
  add(`<h1>${L('יומן תקלות ושינויים')}</h1><p>${L('ממלאים בשטח, ומעבירים למי שמעדכן את השכבות. כך החוברת הבאה תהיה מדויקת יותר.')}</p>${table([L('תאריך'), L('ראש'), L('מגוף'), L('מה קרה או השתנה'), L('מה נעשה'), L('שם')], Array.from({ length: 20 }, () => '<tr><td></td><td></td><td></td><td></td><td></td><td></td></tr>'), 'is-log')}`, 'יומן תקלות ושינויים');

  const first = (title) => pages.findIndex((p) => p.title === title) + 1;
  pages[toc].html = `<h1>${L('תוכן העניינים')}</h1><ul class="bk-toc">${['איך משתמשים בחוברת', 'רשת ההשקיה הראשית', 'מגופים ראשיים', 'מפת הגנים לפי ראש מערכת', 'עונתיים ומדשאות: מי משקה אותם', 'מפתח המגופים', 'יומן תקלות ושינויים'].map((x) => `<li><span>${L(x)}</span><u>${first(x)}</u></li>`).join('')}</ul>
    <h2>${L('ראשי המערכת')}</h2><div class="bk-two">${[heads.slice(0, Math.ceil(heads.length / 2)), heads.slice(Math.ceil(heads.length / 2))].map((l) => table(['', L('ראש'), L('מקור'), L('מגופים'), L('גודל'), L('עמוד')], l.map((h) => `<tr><td>${dot(h.color)}</td><td><b>${esc(h.code)}</b></td><td>${c.source(h)}</td><td>${num(h.valves.size)}</td><td>${size(h.m2)}</td><td><b>${at.get(h.code)}</b></td></tr>`))).join('')}</div>`;
  return pages.map((p, i) => `<section class="bk ${p.cls}">${p.html}${p.cls ? '' : `<footer><span>${L('חוברת השקיה')} · ${L('גני הזיכרון, רמת הנדיב')}</span><span>${esc(t(p.title))}</span><span>${esc(c.today)}</span><b>${i + 1}</b></footer>`}</section>`).join('');
}
// נקודה שבטוח נמצאת בתוך השטח, גם כשהוא מעוקל: אמצע הקטע הרחב ביותר על קו אופקי דרך המרכז
export function inside(a) {
  const ring = rings(a)[0], ys = ring.map((p) => p[1]), lo = Math.min(...ys), hi = Math.max(...ys); let best = null;
  for (const k of [0.5, 0.35, 0.65, 0.2, 0.8]) {
    const y = lo + (hi - lo) * k, cuts = [];
    ring.forEach((p, i) => { const q = ring[(i || ring.length) - 1]; if ((p[1] > y) !== (q[1] > y)) cuts.push(p[0] + ((y - p[1]) / (q[1] - p[1])) * (q[0] - p[0])); });
    cuts.sort((m, n) => m - n); for (let i = 0; i + 1 < cuts.length; i += 2) if (!best || cuts[i + 1] - cuts[i] > best.w) best = { w: cuts[i + 1] - cuts[i], at: [(cuts[i] + cuts[i + 1]) / 2, y] };
  }
  return best?.at || a.at;
}
