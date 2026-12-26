// משחקי סייר הגן (מלבד חידון התמונות שב-garden.js): ציד צמחים, איפה זה גדל, זיכרון, ומי נפוץ יותר.
// כל הכפתורים כאן נושאים data-g, והלחיצות מגיעות מ-garden.js אל click().
import { t } from './i18n.js';
import { esc } from './own-common.js';
import { icon } from './garden-icons.js';
import { createMoreGames } from './garden-games-more.js';

export function createGames(api) {
  const { body, map, species, img, n, store, nearest, far, shuffle, mark, fit } = api;
  const withPhoto = species.filter((s) => s.photos.length);
  const find = (k) => species.find((s) => s.k === k);
  let cur = null, marker = null, timer = null;

  const reset = () => { cur = null; clearTimeout(timer); marker?.remove(); marker = null; };
  const head = (title) => `<button type="button" class="gd-back" data-g="menu"><span>לכל המשחקים</span></button><h2>${title}</h2>`;
  const best = (key, value, lower) => {
    const old = store.get(`rh.garden.${key}`, null);
    if (value !== undefined && (old === null || (lower ? value < old : value > old))) store.set(`rh.garden.${key}`, value);
    return store.get(`rh.garden.${key}`, null);
  };

  // --- ציד צמחים: שישה צמחים למצוא בגן. כשהמיקום פעיל, "מצאתי" נבדק לפי המרחק ---
  const NEAR = 25;
  function hunt(fresh) {
    let h = !fresh && store.get('rh.garden.hunt', null);
    if (!h || !h.list.every(find)) {
      h = { list: shuffle(withPhoto.filter((s) => s.spots.length >= 3)).slice(0, 6).map((s) => s.k), found: [] };
      store.set('rh.garden.hunt', h);
    }
    const me = api.getMe(), done = h.found.length === h.list.length;
    body.innerHTML = `${head('ציד צמחים')}<p class="gd-note">מצאו את ששת הצמחים בגן. עומדים ליד הצמח ולוחצים "מצאתי".</p>
      <div class="gd-progress"><i style="width:${(h.found.length / h.list.length) * 100}%"></i></div>
      <p class="gd-note"><span>נמצאו</span> ${h.found.length}/${h.list.length}</p>
      ${done ? `<p class="gd-win">${icon('trophy', 26)} <span>כל הכבוד, מצאתם את כולם!</span></p>` : ''}
      ${me ? '' : '<button type="button" class="gd-btn" data-locate>הפעלת המיקום שלי</button>'}
      <ul class="gd-hunt">${h.list.map((k) => { const s = find(k), ok = h.found.includes(k);
        return `<li class="${ok ? 'is-found' : ''}">${img(s, 300)}<div><b data-i18n-skip>${esc(s.name)}</b>${me && !ok ? `<small>${far(nearest(s, me).d)}</small>` : ''}
          <span>${ok ? '✓ <span>נמצא</span>' : `<button type="button" class="gd-btn is-main" data-g="found" data-k="${esc(k)}">מצאתי</button><button type="button" class="gd-btn" data-g="hint" data-k="${esc(k)}">רמז במפה</button>`}</span></div></li>`; }).join('')}</ul>
      <p class="gd-note gd-msg" role="status"></p>
      <button type="button" class="gd-btn" data-g="newhunt">ציד חדש</button>`;
  }
  function found(k) {
    const me = api.getMe(), msg = body.querySelector('.gd-msg'), s = find(k);
    if (!me) { msg.textContent = t('כדי לבדוק שמצאתם צריך להפעיל את המיקום.'); msg.scrollIntoView({ block: 'nearest' }); return; }
    const d = nearest(s, me).d;
    if (d > NEAR) { msg.textContent = `${t('עוד לא. הצמח הקרוב נמצא במרחק')} ${far(d)}`; msg.scrollIntoView({ block: 'nearest' }); return; }
    const h = store.get('rh.garden.hunt', null);
    h.found = [...new Set([...h.found, k])];
    store.set('rh.garden.hunt', h);
    navigator.vibrate?.(120);
    hunt();
  }

  // --- איפה זה גדל? לוחצים על המפה, והניקוד לפי המרחק מהצמח הקרוב ---
  const ROUNDS = 5;
  function where() {
    const g = cur;
    marker?.remove(); marker = null; mark([], false);
    if (g.i >= ROUNDS) {
      const top = best('where', g.score);
      best('where', g.score);
      body.innerHTML = `${head('איפה זה גדל?')}<div class="gd-intro"><h2>${g.score}/${ROUNDS * 100}</h2><p><span>השיא שלכם:</span> ${Math.max(top ?? 0, g.score)}</p><button type="button" class="gd-btn is-main" data-g="where">עוד פעם</button></div>`;
      return;
    }
    const s = g.list[g.i];
    body.innerHTML = `${head('איפה זה גדל?')}<p class="gd-note"><span>סיבוב</span> ${g.i + 1}/${ROUNDS} · <span>נקודות</span> ${g.score}</p>
      <div class="gd-where">${img(s, 500)}<b data-i18n-skip>${esc(s.name)}</b></div><p class="gd-after">לחצו על המפה במקום שלדעתכם הצמח גדל.</p>`;
    api.home();
  }
  function mapClick(e) {
    if (cur?.game !== 'where') return false;
    if (cur.done || cur.i >= ROUNDS) return true;
    const s = cur.list[cur.i], p = [e.lngLat.lng, e.lngLat.lat], hit = nearest(s, p);
    const points = hit.d <= 15 ? 100 : Math.max(0, Math.round(100 - (hit.d - 15) / 1.5));
    cur.score += points; cur.done = true;
    marker = new maplibregl.Marker({ color: '#1b4f9c' }).setLngLat(p).addTo(map);
    mark([s], false);
    fit([p, hit.c]);
    body.querySelector('.gd-after').innerHTML = `<span>המרחק מהצמח:</span> <b>${far(hit.d)}</b> · <b>+${points}</b>
      <span class="gd-actions"><button type="button" class="gd-btn is-main" data-g="nextwhere">הבא</button><button type="button" class="gd-btn" data-peek="${esc(s.k)}">לכרטיס הצמח</button></span>`;
    body.querySelector('.gd-after').scrollIntoView({ block: 'nearest' });
    return true;
  }

  // --- זיכרון: שישה זוגות של תמונה ושם ---
  function memory() {
    const g = cur;
    body.innerHTML = `${head('משחק הזיכרון')}<p class="gd-note"><span>התאימו כל תמונה לשם שלה.</span> <span>מהלכים:</span> <b data-moves>0</b></p>
      <div class="gd-memory">${g.cards.map((c, i) => `<button type="button" data-g="flip" data-i="${i}" aria-label="קלף"><span class="gd-face">${c.photo ? img(find(c.k), 300) : `<b data-i18n-skip>${esc(find(c.k).name)}</b>`}</span></button>`).join('')}</div>
      <div class="gd-after"></div>`;
  }
  function flip(b) {
    const g = cur;
    if (g.busy || b.classList.contains('is-up')) return;
    b.classList.add('is-up');
    g.open.push(+b.dataset.i);
    if (g.open.length < 2) return;
    const [x, y] = g.open, cards = body.querySelectorAll('[data-g="flip"]');
    body.querySelector('[data-moves]').textContent = ++g.moves;
    if (g.cards[x].k === g.cards[y].k) {
      cards[x].classList.add('is-done'); cards[y].classList.add('is-done'); g.open = []; g.pairs++;
      if (g.pairs === g.cards.length / 2) {
        const top = best('memory', g.moves, true);
        body.querySelector('.gd-after').innerHTML = `<p class="gd-win">${icon('trophy', 26)} <span>סיימתם!</span> <span>השיא:</span> ${top}</p><button type="button" class="gd-btn is-main" data-g="memory">עוד פעם</button>`;
      }
      return;
    }
    g.busy = true;
    timer = setTimeout(() => { cards[x].classList.remove('is-up'); cards[y].classList.remove('is-up'); g.open = []; g.busy = false; }, 1100);
  }

  // --- מי נפוץ יותר? רצף תשובות נכונות ---
  function versus() {
    const g = cur, a = shuffle(withPhoto)[0];
    const b = shuffle(withPhoto.filter((s) => s !== a && s.spots.length !== a.spots.length))[0];
    g.pair = [a, b]; g.done = false;
    body.innerHTML = `${head('מי נפוץ יותר בגן?')}<p class="gd-note"><span>רצף:</span> ${g.score} · <span>השיא:</span> ${best('versus') ?? 0}</p>
      <div class="gd-versus">${g.pair.map((s) => `<button type="button" data-g="pick" data-k="${esc(s.k)}">${img(s, 400)}<b data-i18n-skip>${esc(s.name)}</b><em></em></button>`).join('')}</div><div class="gd-after"></div>`;
    mark([], false);
  }
  function pick(b) {
    const g = cur;
    if (g.done) return;
    g.done = true;
    const top = g.pair[0].spots.length > g.pair[1].spots.length ? g.pair[0] : g.pair[1];
    const right = b.dataset.k === top.k;
    body.querySelectorAll('[data-g="pick"]').forEach((x) => {
      const s = find(x.dataset.k);
      x.querySelector('em').textContent = `${n(s.spots.length)} ${t('בגן')}`;
      x.classList.add(s === top ? 'is-right' : x === b ? 'is-wrong' : 'is-other');
    });
    if (right) best('versus', ++g.score);
    body.querySelector('.gd-after').innerHTML = `<div class="gd-actions"><button type="button" class="gd-btn is-main" data-g="${right ? 'more' : 'versus'}">${right ? 'הלאה' : 'משחק חדש'}</button></div>`;
    mark([top], true);
  }

  const more = createMoreGames(api, { head, best });
  const START = {
    ...more.START,
    hunt: () => hunt(false),
    where: () => { cur = { game: 'where', list: shuffle(withPhoto.filter((s) => s.spots.length >= 2)).slice(0, ROUNDS), i: 0, score: 0 }; where(); },
    memory: () => {
      const six = shuffle(withPhoto).slice(0, 6);
      cur = { game: 'memory', cards: shuffle(six.flatMap((s) => [{ k: s.k, photo: true }, { k: s.k, photo: false }])), open: [], moves: 0, pairs: 0 };
      memory();
    },
    versus: () => { cur = { game: 'versus', score: 0 }; versus(); },
  };
  return {
    reset,
    mapClick,
    click(b) {
      const g = b.dataset.g;
      if (g === 'menu') { reset(); api.menu(); }
      else if (START[g]) { reset(); START[g](); body.scrollTop = 0; }
      else if (more.ACT[g]) more.ACT[g](b);
      else if (g === 'found') found(b.dataset.k);
      else if (g === 'hint') { const s = find(b.dataset.k); api.lower(); mark([s], true); }
      else if (g === 'newhunt') { hunt(true); body.scrollTop = 0; }
      else if (g === 'nextwhere') { cur.i++; cur.done = false; where(); body.scrollTop = 0; }
      else if (g === 'flip') flip(b);
      else if (g === 'pick') pick(b);
      else if (g === 'more') versus();
    },
  };
}
