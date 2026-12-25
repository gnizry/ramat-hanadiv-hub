// חתך גובה לאורך קו משכבה קיימת (שביל, דרך, ערוץ): בוחרים מהרשימה או בלחיצה על הקו במפה.
// קטעים בעלי אותו שם מחוברים לקו אחד רציף.
import { showProfile, closeProfile } from './mapgl-profile.js';
import { t } from './i18n.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const near = (a, b) => Math.hypot((a[0] - b[0]) * 94000, (a[1] - b[1]) * 111000); // מטרים, בקירוב

// מחבר קטעים לפי קצוות קרובים; gaps = מספר הקפיצות (קטעים לא רציפים)
function chain(parts) {
  const rest = parts.filter((p) => p.length > 1).map((p) => p.slice());
  if (!rest.length) return { line: [], gaps: 0 };
  // מתחילים בקצה "פתוח" (שאינו נוגע בקטע אחר), כדי לא להתחיל באמצע
  const open = (pt, self) => rest.every((p, i) => i === self || Math.min(near(pt, p[0]), near(pt, p[p.length - 1])) > 30);
  let start = rest.findIndex((p, i) => open(p[0], i) || open(p[p.length - 1], i));
  start = Math.max(0, start);
  const line = rest.splice(start, 1)[0];
  if (!rest.every((p) => Math.min(near(line[0], p[0]), near(line[0], p[p.length - 1])) > 30)) line.reverse();
  let gaps = 0;
  while (rest.length) {
    const end = line[line.length - 1];
    let best = 0, flip = false, d = Infinity;
    rest.forEach((p, i) => { const a = near(end, p[0]), b = near(end, p[p.length - 1]); if (Math.min(a, b) < d) { d = Math.min(a, b); best = i; flip = b < a; } });
    if (d > 60) gaps++;
    const next = rest.splice(best, 1)[0];
    line.push(...(flip ? next.reverse() : next));
  }
  return { line, gaps };
}

export function initTrailProfile(ctx) {
  const { map } = ctx;
  const area = document.querySelector('.map-area'), menu = document.querySelector('#tools-menu');
  menu.querySelector('[data-an="toolbox"]').insertAdjacentHTML('afterend', '<button data-tr="open">חתך גובה לאורך שביל</button>');
  const panel = document.createElement('div'); panel.className = 'acct-panel tools-panel an-panel'; panel.hidden = true; area.appendChild(panel);
  const q = (s) => panel.querySelector(s);
  let lines = new Map(), key = null;

  const lineLayers = () => ctx.allLayers.filter((l) => ['visit', 'gardens', 'management', 'taninim', 'emergency', 'runoff'].includes(l.category.id) || ctx.mounted.has(ctx.layerKey(l)));
  const isLines = (L) => L?.kind === 'feature' && L.meta.geometryType === 'esriGeometryPolyline';
  const nameOf = (cfg, L, ft) => {
    const f = cfg.lineLabels || ctx.nameField(L.meta)?.name;
    return String((f && ft.properties?.[f]) || '').trim();
  };
  const partsOf = (ft) => (ft.geometry?.type === 'LineString' ? [ft.geometry.coordinates] : ft.geometry?.type === 'MultiLineString' ? ft.geometry.coordinates : []);

  async function chooseLayer(k, pick) {
    const cfg = ctx.allLayers.find((l) => ctx.layerKey(l) === k);
    const sel = q('[data-line]'), msg = q('[data-msg]');
    sel.innerHTML = ''; if (!cfg) return;
    msg.textContent = t('טוען…');
    const L = await ctx.load(cfg);
    if (!isLines(L)) { msg.textContent = t('בשכבה זו אין קווים.'); return; }
    await ctx.turnOn(cfg); // כדי שהשביל שנבחר ייראה על המפה
    key = k; lines = new Map();
    L.geojson.features.forEach((ft, i) => {
      const name = nameOf(cfg, L, ft) || `${t('קטע')} ${i + 1}`;
      if (!lines.has(name)) lines.set(name, []);
      lines.get(name).push(...partsOf(ft));
    });
    sel.innerHTML = `<option value="">${t('בחרו קו…')}</option>` + [...lines.keys()].sort((a, b) => a.localeCompare(b, 'he', { numeric: true })).map((n) => `<option data-i18n-skip value="${esc(n)}">${esc(n)}</option>`).join('');
    msg.textContent = '';
    if (pick) { sel.value = pick; profile(); }
  }
  function profile() {
    const parts = lines.get(q('[data-line]').value);
    if (!parts) return;
    const { line, gaps } = chain(parts);
    q('[data-msg]').textContent = gaps ? t('שימו לב: הקו מורכב מקטעים שאינם רציפים.') : '';
    if (line.length < 2) return;
    const b = line.reduce((bb, p) => bb.extend(p), new maplibregl.LngLatBounds(line[0], line[0]));
    map.fitBounds(b, { padding: { top: 60, bottom: 300, left: 420, right: 100 }, maxZoom: 16, duration: 700 });
    const name = q('[data-line]').value;
    // ההבלטה במפה נשארת בצבע המקורי של השביל
    const id = `src-${key}-line`, cfg = ctx.allLayers.find((l) => ctx.layerKey(l) === key), L = ctx.cache.get(key);
    const ft = L?.geojson.features.find((f) => nameOf(cfg, L, f) === name);
    showProfile(ctx, line, name, map.getLayer(id) ? { color: map.getPaintProperty(id, 'line-color'), properties: ft?.properties } : undefined);
  }
  function close() { panel.hidden = true; window.__drawing = false; closeProfile(); }

  menu.querySelector('[data-tr="open"]').addEventListener('click', () => {
    menu.hidden = true;
    document.querySelector('.tools-panel:not([hidden]) .tbl-x')?.click();
    const layers = lineLayers();
    const on = layers.filter((l) => ctx.mounted.has(ctx.layerKey(l)));
    const opt = (l) => `<option value="${esc(ctx.layerKey(l))}">${esc(l.title)}</option>`;
    panel.innerHTML = `<div class="acct-head"><b>חתך גובה לאורך שביל</b><button type="button" class="tbl-x" aria-label="סגירה">×</button></div>
      <div class="acct-msg">בחרו שכבה וקו, או לחצו על קו במפה.</div>
      <label class="an-l">שכבה<select data-layer><option value="">בחרו שכבה…</option>${on.length ? `<optgroup label="${t('שכבות דולקות')}">${on.map(opt).join('')}</optgroup>` : ''}<optgroup label="${t('כל השכבות')}">${layers.map(opt).join('')}</optgroup></select></label>
      <label class="an-l">קו<select data-line></select></label>
      <div class="acct-msg" data-msg></div>`;
    panel.hidden = false; window.__drawing = true; // לחיצה על קו בוחרת אותו ולא פותחת חלון מידע
    q('.tbl-x').addEventListener('click', close);
    q('[data-layer]').addEventListener('change', (e) => chooseLayer(e.target.value).catch((err) => { console.warn(err); q('[data-msg]').textContent = err.message; }));
    q('[data-line]').addEventListener('change', profile);
    const trails = on.find((l) => l.title === 'שבילי טיול מסומנים') || layers.find((l) => l.title === 'שבילי טיול מסומנים');
    if (trails) { q('[data-layer]').value = ctx.layerKey(trails); chooseLayer(ctx.layerKey(trails)).catch(console.warn); }
  });

  map.on('click', (e) => {
    if (panel.hidden) return;
    const box = [[e.point.x - 5, e.point.y - 5], [e.point.x + 5, e.point.y + 5]];
    for (const k of ctx.mounted) {
      const L = ctx.cache.get(k);
      if (!isLines(L)) continue;
      const ids = (L.ids || []).filter((i) => map.getLayer(i) && map.getLayer(i).type === 'line');
      const hit = ids.length && map.queryRenderedFeatures(box, { layers: ids })[0];
      if (!hit) continue;
      const cfg = ctx.allLayers.find((l) => ctx.layerKey(l) === k);
      // שם הקו שנלחץ; בקו בלי שם בוחרים את הקטע הקרוב ביותר ללחיצה
      let name = nameOf(cfg, L, hit);
      if (!name) {
        const p = [e.lngLat.lng, e.lngLat.lat];
        let best = Infinity;
        L.geojson.features.forEach((ft, i) => partsOf(ft).forEach((part) => part.forEach((c) => { const d = near(c, p); if (d < best) { best = d; name = `${t('קטע')} ${i + 1}`; } })));
      }
      q('[data-layer]').value = k;
      chooseLayer(k, name).catch(console.warn);
      return;
    }
  });
}
