// עוד משחקים: פאזל תמונה, מה מסתתר, מאיפה הגעתי, ומי יוצא דופן.
import { esc } from './own-common.js';
import { icon } from './garden-icons.js';

export function createMoreGames(api, { head, best }) {
  const { body, species, img, shuffle, regions } = api;
  // שם אחד לכל היותר (בנתונים יש כפילויות עם איות לטיני מעט שונה)
  const withPhoto = [...new Map(species.filter((s) => s.photos.length).map((s) => [s.name, s])).values()];
  const title = { reveal: 'מה מסתתר?', origin: 'מאיפה הגעתי?', odd: 'מי יוצא דופן?' };
  let g = null;
  const card = (s) => `<button type="button" class="gd-btn" data-peek="${esc(s.k)}">לכרטיס הצמח</button>`;
  const after = (html) => { const e = body.querySelector('.gd-after'); e.innerHTML = html; e.scrollIntoView({ block: 'nearest' }); };
  const next = (s) => after(`<div class="gd-actions"><button type="button" class="gd-btn is-main" data-g="m-next">הבא</button>${s ? card(s) : ''}</div>`);
  const counter = () => `<p class="gd-note"><span>סיבוב</span> ${g.i + 1}/${g.rounds} · <span>נקודות</span> ${g.score}</p>`;

  function end(name) {
    const top = best(name, g.score);
    body.innerHTML = `${head(title[name])}<div class="gd-intro">${icon('trophy', 56)}<h2>${g.score}/${g.max}</h2><p><span>השיא שלכם:</span> ${top}</p><button type="button" class="gd-btn is-main" data-g="${name}">עוד פעם</button></div>`;
  }

  // --- פאזל: תשעה חלקים, לוחצים על שניים כדי להחליף ביניהם ---
  function puzzle() {
    const s = shuffle(withPhoto)[0];
    let order = [...Array(9).keys()];
    while (order.every((v, i) => v === i)) order = shuffle(order);
    g = { game: 'puzzle', s, order, pick: null, moves: 0 };
    body.innerHTML = `${head('פאזל תמונה')}<p class="gd-note"><span>לחצו על שני חלקים כדי להחליף ביניהם.</span> <span>מהלכים:</span> <b data-moves>0</b></p>
      <div class="gd-puzzle" dir="ltr">${order.map((v, i) => `<button type="button" data-g="m-piece" data-i="${i}" aria-label="קלף"></button>`).join('')}</div><div class="gd-after"></div>`;
    paint();
  }
  function paint() {
    body.querySelectorAll('[data-g="m-piece"]').forEach((b, i) => {
      const v = g.order[i];
      b.style.backgroundImage = `url("${g.s.photos[0]}?w=700")`;
      b.style.backgroundPosition = `${(v % 3) * 50}% ${Math.floor(v / 3) * 50}%`;
      b.classList.toggle('is-picked', g.pick === i);
    });
  }
  function piece(i) {
    if (g.done) return;
    if (g.pick === null) g.pick = i;
    else if (g.pick === i) g.pick = null;
    else {
      [g.order[i], g.order[g.pick]] = [g.order[g.pick], g.order[i]];
      g.pick = null;
      body.querySelector('[data-moves]').textContent = ++g.moves;
    }
    paint();
    if (!g.order.every((v, k) => v === k)) return;
    g.done = true;
    body.querySelector('.gd-puzzle').classList.add('is-done');
    after(`<p class="gd-win">${icon('trophy', 26)} <span>סיימתם!</span> <b data-i18n-skip>${esc(g.s.name)}</b></p><div class="gd-actions"><button type="button" class="gd-btn is-main" data-g="puzzle">משחק חדש</button>${card(g.s)}</div>`);
  }

  // --- מה מסתתר: התמונה מכוסה, חושפים משבצות ומנחשים. פחות משבצות – יותר נקודות ---
  function reveal() {
    if (g.i >= g.rounds) return end('reveal');
    const s = g.list[g.i];
    const options = shuffle([s, ...shuffle(species.filter((x) => x.name !== s.name && x.form === s.form)).slice(0, 3)]);
    Object.assign(g, { s, open: 1, done: false });
    const first = Math.floor(Math.random() * 16);
    body.innerHTML = `${head(title.reveal)}${counter()}
      <div class="gd-reveal" dir="ltr">${img(s, 700)}<div>${[...Array(16).keys()].map((i) => `<button type="button" data-g="m-tile" aria-label="קלף" class="${i === first ? 'is-off' : ''}"></button>`).join('')}</div></div>
      <p class="gd-note"><span>לחצו על משבצת כדי לחשוף עוד. התשובה שווה עכשיו:</span> <b data-worth>10</b></p>
      <div class="gd-answers">${options.map((o) => `<button type="button" data-g="m-name" data-k="${esc(o.k)}" data-i18n-skip>${esc(o.name)}</button>`).join('')}</div><div class="gd-after"></div>`;
  }
  const worth = () => Math.max(1, 11 - g.open);
  function tile(b) {
    if (g.done || b.classList.contains('is-off')) return;
    b.classList.add('is-off'); g.open++;
    body.querySelector('[data-worth]').textContent = worth();
  }
  function name(b) {
    if (g.done) return;
    g.done = true;
    if (b.dataset.k === g.s.k) g.score += worth(); else b.classList.add('is-wrong');
    body.querySelector(`[data-g="m-name"][data-k="${CSS.escape(g.s.k)}"]`).classList.add('is-right');
    body.querySelectorAll('[data-g="m-tile"]').forEach((x) => x.classList.add('is-off'));
    next(g.s);
  }

  // --- מאיפה הגעתי: אזור המוצא של הצמח ---
  const places = regions.filter((r) => r[0] !== 'garden');
  function origin() {
    if (g.i >= g.rounds) return end('origin');
    const s = g.list[g.i];
    const right = shuffle(s.regions.filter((r) => r !== 'garden'))[0];
    const options = shuffle([right, ...shuffle(places.map((r) => r[0]).filter((r) => !s.regions.includes(r))).slice(0, 3)]);
    Object.assign(g, { s, done: false });
    body.innerHTML = `${head(title.origin)}${counter()}<div class="gd-where">${img(s, 600)}<b data-i18n-skip>${esc(s.name)}</b></div>
      <div class="gd-answers is-two">${options.map((k) => `<button type="button" data-g="m-region" data-k="${k}">${places.find((r) => r[0] === k)[1]}</button>`).join('')}</div><div class="gd-after"></div>`;
  }
  function region(b) {
    if (g.done) return;
    g.done = true;
    const ok = g.s.regions.includes(b.dataset.k);
    if (ok) g.score++;
    b.classList.add(ok ? 'is-right' : 'is-wrong');
    body.querySelectorAll('[data-g="m-region"]').forEach((x) => { if (g.s.regions.includes(x.dataset.k)) x.classList.add('is-right'); });
    next(g.s);
    if (g.s.origin) body.querySelector('.gd-after').insertAdjacentHTML('afterbegin', `<p class="gd-note"><span>מוצא:</span> <span data-i18n-skip>${esc(g.s.origin)}</span></p>`);
  }

  // --- מי יוצא דופן: שלושה צמחים מאותה משפחה ואחד ממשפחה אחרת ---
  const families = () => {
    const m = new Map();
    withPhoto.forEach((s) => { if (s.family) (m.get(s.family) || m.set(s.family, []).get(s.family)).push(s); });
    return [...m.values()].filter((l) => l.length >= 3);
  };
  function odd() {
    if (g.i >= g.rounds) return end('odd');
    const family = shuffle(families())[0];
    const other = shuffle(withPhoto.filter((s) => s.family && s.family !== family[0].family))[0];
    const four = shuffle([...shuffle(family).slice(0, 3), other]);
    Object.assign(g, { s: other, family: family[0].family, done: false });
    body.innerHTML = `${head(title.odd)}${counter()}<p class="gd-note">שלושה מהם מאותה משפחה. מי מהמשפחה האחרת?</p>
      <div class="gd-versus">${four.map((s) => `<button type="button" data-g="m-odd" data-k="${esc(s.k)}">${img(s, 400)}<b data-i18n-skip>${esc(s.name)}</b><em data-i18n-skip></em></button>`).join('')}</div><div class="gd-after"></div>`;
  }
  function chooseOdd(b) {
    if (g.done) return;
    g.done = true;
    if (b.dataset.k === g.s.k) g.score++;
    body.querySelectorAll('[data-g="m-odd"]').forEach((x) => {
      const s = species.find((y) => y.k === x.dataset.k);
      x.querySelector('em').textContent = s.family;
      x.classList.add(s === g.s ? 'is-right' : x === b ? 'is-wrong' : 'is-other');
    });
    next(g.s);
  }

  const rounds = (name, list, n, max, draw) => { g = { game: name, list, rounds: n, max, i: 0, score: 0, draw }; draw(); };
  const START = {
    puzzle,
    reveal: () => rounds('reveal', shuffle(withPhoto).slice(0, 5), 5, 50, reveal),
    origin: () => { const l = shuffle(withPhoto.filter((s) => s.regions.some((r) => r !== 'garden'))).slice(0, 8); rounds('origin', l, l.length, l.length, origin); },
    odd: () => rounds('odd', [], 6, 6, odd),
  };
  const ACT = { 'm-piece': (b) => piece(+b.dataset.i), 'm-tile': tile, 'm-name': name, 'm-region': region, 'm-odd': chooseOdd, 'm-next': () => { g.i++; g.draw(); body.scrollTop = 0; } };
  return { START, ACT };
}
