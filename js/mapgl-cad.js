// קבצים ושרטוטים במפה: אוטוקאד, SHP, KML, GPX, Excel ועוד, כמה יחד, ניהול שכבות, צבע ושקיפות, פרטים בלחיצה, המרה וייצוא.
// הקבצים נקראים בדפדפן בלבד ולא נשלחים לשום שרת. אם המשתמש בוחר, השרטוטים נשמרים בדפדפן (IndexedDB).
import { t, lang } from './i18n.js';
import { CAD_CRS, readDrawing, downloadDrawing } from './cad.js';
import { GEO_EXT, readGeoFile } from './geofiles.js';
import { PALETTE } from './style.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (v, d = 1) => v.toLocaleString(lang === 'en' ? 'en-US' : 'he-IL', { maximumFractionDigits: d });
const KINDS = ['f', 'l', 'p', 't']; // מילוי, קו, נקודה, טקסט

// --- שמירה בדפדפן ----------------------------------------------------------------------------
const store = (mode, run) => new Promise((ok, fail) => {
  const open = indexedDB.open('rh-cad', 1);
  open.onupgradeneeded = () => open.result.createObjectStore('drawings', { keyPath: 'id' });
  open.onerror = () => fail(open.error);
  open.onsuccess = () => {
    const tx = open.result.transaction('drawings', mode), req = run(tx.objectStore('drawings'));
    tx.oncomplete = () => { open.result.close(); ok(req?.result); };
    tx.onerror = () => fail(tx.error);
  };
});
const keep = { get: () => { try { return localStorage.getItem('rh-cad-keep') !== '0'; } catch { return false; } }, set: (v) => { try { localStorage.setItem('rh-cad-keep', v ? '1' : '0'); } catch { /* מצב פרטי */ } } };

// אורך במטרים (קירוב מקומי, מספיק למדידה בשרטוט)
function lengthOf(coords) {
  let sum = 0;
  for (let i = 1; i < coords.length; i++) {
    const [a, b] = [coords[i - 1], coords[i]], k = Math.cos((a[1] * Math.PI) / 180);
    sum += Math.hypot((b[0] - a[0]) * 111320 * k, (b[1] - a[1]) * 110940);
  }
  return sum;
}
const closed = (c) => c.length > 3 && c[0][0] === c.at(-1)[0] && c[0][1] === c.at(-1)[1];
function areaOf(c) { // מ"ר, לקו סגור
  const k = Math.cos((c[0][1] * Math.PI) / 180) * 111320;
  let s = 0;
  for (let i = 1; i < c.length; i++) s += (c[i - 1][0] - c[0][0]) * k * (c[i][1] - c[0][1]) * 110940 - (c[i][0] - c[0][0]) * k * (c[i - 1][1] - c[0][1]) * 110940;
  return Math.abs(s / 2);
}

export function initCad(ctx) {
  const { map } = ctx;
  const area = document.querySelector('.map-area'), menu = document.querySelector('#tools-menu');
  menu.insertAdjacentHTML('beforeend', '<button data-cad="open">קבצים ושרטוטים</button>');
  const panel = document.createElement('div'); panel.className = 'acct-panel tools-panel an-panel cad-panel'; panel.hidden = true; area.appendChild(panel);
  const q = (s) => panel.querySelector(s);
  // { id, name, crs, on, open, opacity, width, labels, layers: [{ name, features, on, color }] } – הראשון ברשימה מצויר למעלה
  let drawings = [], serial = Date.now();

  const ids = (d) => KINDS.map((k) => `${d.id}-${k}`);
  const all = (d) => ({ type: 'FeatureCollection', features: d.on ? d.layers.flatMap((l, i) => (l.on ? l.features.map((f, j) => ({ ...f, properties: { ...f.properties, color: l.color, layer: i, fid: j } })) : [])) : [] });
  const save = (d) => { if (keep.get()) store('readwrite', (s) => s.put(d)).catch((e) => console.warn('cad save', e)); };
  const forget = (id) => store('readwrite', (s) => s.delete(id)).catch(() => {});

  // --- ציור --------------------------------------------------------------------------------
  function paint(d) {
    if (!map.getSource(d.id)) {
      map.addSource(d.id, { type: 'geojson', data: all(d) });
      const [fill, line, point, text] = ids(d), colour = ['get', 'color'];
      map.addLayer({ id: fill, type: 'fill', source: d.id, filter: ['==', ['geometry-type'], 'Polygon'], paint: { 'fill-color': colour } });
      map.addLayer({ id: line, type: 'line', source: d.id, filter: ['!=', ['geometry-type'], 'Point'], paint: { 'line-color': colour } });
      map.addLayer({ id: point, type: 'circle', source: d.id, filter: ['all', ['==', ['geometry-type'], 'Point'], ['!', ['has', 'text']]], paint: { 'circle-color': colour, 'circle-radius': 4, 'circle-stroke-color': '#fff', 'circle-stroke-width': 1 } });
      map.addLayer({ id: text, type: 'symbol', source: d.id, minzoom: 15, filter: ['has', 'text'], layout: { 'text-field': ['get', 'text'], 'text-font': ['Noto Sans Regular'], 'text-size': 12 }, paint: { 'text-color': colour, 'text-halo-color': '#fff', 'text-halo-width': 1.4 } });
    } else map.getSource(d.id).setData(all(d));
    const [fill, line, point, text] = ids(d), w = d.width;
    map.setPaintProperty(fill, 'fill-opacity', 0.25 * d.opacity);
    map.setPaintProperty(line, 'line-opacity', d.opacity);
    map.setPaintProperty(line, 'line-width', ['interpolate', ['linear'], ['zoom'], 12, w * 0.6, 19, w * 1.5]);
    map.setPaintProperty(point, 'circle-opacity', d.opacity);
    map.setPaintProperty(point, 'circle-stroke-opacity', d.opacity);
    map.setPaintProperty(text, 'text-opacity', d.opacity);
    map.setLayoutProperty(text, 'visibility', d.labels ? 'visible' : 'none');
  }
  const update = (d) => { paint(d); save(d); };
  const restack = () => [...drawings].reverse().forEach((d) => ids(d).forEach((id) => map.getLayer(id) && map.moveLayer(id)));
  map.on('style.load', () => setTimeout(() => { drawings.forEach(paint); restack(); }, 500));

  function bounds(features) {
    const b = new maplibregl.LngLatBounds();
    const walk = (c) => (typeof c[0] === 'number' ? b.extend(c) : c.forEach(walk));
    features.forEach((f) => walk(f.geometry.coordinates));
    if (!b.isEmpty()) map.fitBounds(b, { padding: 70, maxZoom: 18 });
  }
  const unpaint = (d) => { ids(d).forEach((id) => map.getLayer(id) && map.removeLayer(id)); if (map.getSource(d.id)) map.removeSource(d.id); };
  function remove(d) { unpaint(d); forget(d.id); drawings = drawings.filter((x) => x !== d); list(); }

  // --- לחיצה על אובייקט בשרטוט ----------------------------------------------------------------
  map.on('click', (e) => {
    if (window.__drawing || window.__measuring || !drawings.length) return;
    const layers = drawings.flatMap(ids).filter((id) => map.getLayer(id));
    const box = [[e.point.x - 4, e.point.y - 4], [e.point.x + 4, e.point.y + 4]];
    const hit = map.queryRenderedFeatures(box, { layers })[0];
    if (!hit) return;
    const d = drawings.find((x) => x.id === hit.source), l = d?.layers[hit.properties.layer];
    if (!l) return;
    // הגאומטריה שחוזרת מהמפה חתוכה לאריחים, לכן מחפשים את האובייקט המקורי: הקו שהכי קרוב ללחיצה
    const segment = (p, a, b) => { const dx = b.x - a.x, dy = b.y - a.y, k = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(p.x - a.x - k * dx, p.y - a.y - k * dy); };
    const own = l.features[hit.properties.fid];
    let full = null, near = 12;
    for (const f of hit.geometry.type === 'Point' ? [] : l.features) {
      if (f.geometry.type !== 'LineString') continue;
      const pts = f.geometry.coordinates.map((c) => map.project(c));
      for (let i = 1; i < pts.length; i++) { const dist = segment(e.point, pts[i - 1], pts[i]); if (dist < near) { near = dist; full = f.geometry.coordinates; } }
    }
    const rows = [[t('קובץ'), d.name], [t('שכבה'), l.name]];
    if (hit.properties.text && !own?.properties.attrs) rows.push([t('טקסט'), hit.properties.text]);
    if (own?.geometry.type === 'Polygon') { const ring = own.geometry.coordinates[0]; rows.push([t('היקף'), `${num(lengthOf(ring))} ${t('מ׳')}`], [t('שטח'), `${num(areaOf(ring) / 1000, 2)} ${t('דונם')}`]); }
    if (own?.properties.attrs) rows.push(...Object.entries(own.properties.attrs).filter(([, v]) => v != null && v !== '' && typeof v !== 'object').slice(0, 14));
    if (full) { rows.push([t('אורך'), `${num(lengthOf(full))} ${t('מ׳')}`]); if (closed(full)) rows.push([t('שטח'), `${num(areaOf(full) / 1000, 2)} ${t('דונם')}`]); }
    new maplibregl.Popup({ maxWidth: '260px' }).setLngLat(e.lngLat)
      .setHTML(`<div class="rh-pop">${rows.map(([k, v]) => `<div><b>${esc(k)}:</b> <span data-i18n-skip>${esc(v)}</span></div>`).join('')}</div>`).addTo(map);
  });

  // --- הרשימה בחלונית ---------------------------------------------------------------------
  function list() {
    if (!panel.querySelector('[data-list]')) return;
    const box = q('[data-list]'); box.replaceChildren();
    q('[data-bar]').hidden = !drawings.length;
    drawings.forEach((d, at) => {
      const el = document.createElement('div'); el.className = 'cad-file';
      const total = d.layers.reduce((s, l) => s + l.features.length, 0);
      el.innerHTML = `<div class="cad-head"><input type="checkbox" data-on ${d.on ? 'checked' : ''} aria-label="הצגה"><button type="button" class="cad-name" data-open aria-expanded="${d.open}"><b data-i18n-skip>${esc(d.name)}</b><small>${d.layers.length} ${t('שכבות')} · ${total} ${t('אובייקטים')}</small></button>
          <button type="button" data-zoom title="התמקדות" aria-label="התמקדות"><calcite-icon icon="zoom-to-object" scale="s"></calcite-icon></button>
          <button type="button" data-del title="הסרה" aria-label="הסרה"><calcite-icon icon="trash" scale="s"></calcite-icon></button></div>
        <div class="cad-body" ${d.open ? '' : 'hidden'}>
          <label class="so-range"><span>שקיפות</span><input type="range" data-op min="0.1" max="1" step="0.05" value="${d.opacity}"><output></output></label>
          <label class="so-range"><span>עובי קו</span><input type="range" data-w min="0.5" max="6" step="0.5" value="${d.width}"><output></output></label>
          <label class="an-check"><input type="checkbox" data-labels ${d.labels ? 'checked' : ''}> הצגת טקסטים (בזום קרוב)</label>
          <div class="cad-tools"><button type="button" data-all="1">כל השכבות</button><button type="button" data-all="0">אף שכבה</button>${at ? '<button type="button" data-up>העלאה בסדר</button>' : ''}</div>
          <div class="cad-layers">${d.layers.map((l, i) => `<div class="cad-layer" data-i="${i}"><input type="checkbox" data-l ${l.on ? 'checked' : ''} aria-label="הצגה"><input type="color" data-c value="${/^#[0-9a-f]{6}$/i.test(l.color) ? l.color : '#d6336c'}" aria-label="צבע"><span data-i18n-skip title="${esc(l.name)}">${esc(l.name)}</span><small>${l.features.length}</small>
            <button type="button" data-lz title="התמקדות בשכבה" aria-label="התמקדות בשכבה">⌖</button><button type="button" data-ld title="הסרת השכבה" aria-label="הסרת השכבה">×</button></div>`).join('')}</div>
          <div class="cad-tools"><span>שמירת הקובץ כ־</span><button type="button" data-as="dwg">DWG</button><button type="button" data-as="dxf">DXF</button><button type="button" data-as="geojson">GeoJSON</button></div>
        </div>`;
      const $ = (s) => el.querySelector(s);
      $('[data-on]').addEventListener('change', (e) => { d.on = e.target.checked; update(d); });
      $('[data-open]').addEventListener('click', () => { d.open = !d.open; save(d); list(); });
      $('[data-zoom]').addEventListener('click', () => bounds(all({ ...d, on: true }).features));
      $('[data-del]').addEventListener('click', () => remove(d));
      const range = (sel, field, fmt) => { const i = $(sel), o = i.nextElementSibling; o.textContent = fmt(d[field]); i.addEventListener('input', () => { d[field] = +i.value; o.textContent = fmt(d[field]); paint(d); }); i.addEventListener('change', () => save(d)); };
      range('[data-op]', 'opacity', (v) => `${Math.round(v * 100)}%`);
      range('[data-w]', 'width', (v) => `${v} px`);
      $('[data-labels]').addEventListener('change', (e) => { d.labels = e.target.checked; update(d); });
      el.querySelectorAll('[data-all]').forEach((b) => b.addEventListener('click', () => { d.layers.forEach((l) => { l.on = b.dataset.all === '1'; }); update(d); list(); }));
      $('[data-up]')?.addEventListener('click', () => { drawings.splice(at, 1); drawings.splice(at - 1, 0, d); drawings.forEach((x, i) => { x.order = i; save(x); }); restack(); list(); });
      el.querySelectorAll('.cad-layer').forEach((row) => {
        const l = d.layers[+row.dataset.i];
        row.querySelector('[data-l]').addEventListener('change', (e) => { l.on = e.target.checked; update(d); });
        row.querySelector('[data-c]').addEventListener('change', (e) => { l.color = e.target.value; update(d); });
        row.querySelector('[data-lz]').addEventListener('click', () => bounds(l.features));
        row.querySelector('[data-ld]').addEventListener('click', () => { d.layers.splice(+row.dataset.i, 1); if (!d.layers.length) return void remove(d); update(d); list(); });
      });
      el.querySelectorAll('[data-as]').forEach((b) => b.addEventListener('click', () => saveAs(d, b.dataset.as)));
      box.append(el);
    });
  }

  const message = (text) => { const m = q('[data-msg]'); if (m) m.textContent = text; };
  async function addFiles(files) {
    const done = [], failed = [];
    for (const file of files) {
      message(`${t('קורא את השרטוט…')} ${file.name}`);
      try {
        if (file.size > 60e6) throw new Error('big');
        const drawing = /\.(dwg|dxf)$/i.test(file.name);
        const { layers, crs, skipped } = drawing ? await readDrawing(await file.arrayBuffer(), /\.dwg$/i.test(file.name), q('[data-crs]').value) : await readGeoFile(file);
        const d = { id: `cad-${++serial}`, name: file.name, crs, on: true, open: !drawings.length, opacity: 1, width: 2, labels: true,
          layers: [...layers].map(([name, features], i) => ({ name, features, on: true, color: features[0].properties.color || PALETTE[(drawings.length + i + 2) % PALETTE.length] })) };
        drawings.unshift(d); drawings.forEach((x, i) => { x.order = i; });
        paint(d); drawings.forEach(save);
        done.push(`${file.name}: ${t(CAD_CRS[crs] || crs)}${skipped ? ` (${skipped} ${t('אובייקטים לא נתמכים דולגו')})` : ''}`);
      } catch (e) {
        console.warn(e);
        failed.push(`${file.name}: ${t(e.message === 'crs' ? 'לא זוהתה מערכת הקואורדינטות. בחרו אותה מהרשימה והוסיפו שוב.' : e.message === 'empty' ? 'לא נמצאו בקובץ אובייקטים שאפשר להציג.' : e.message === 'columns' ? 'לא נמצאו עמודות קואורדינטות (lat/lon או X/Y).' : e.message === 'big' ? 'הקובץ גדול מדי (מעל 60MB).' : 'לא ניתן לקרוא את הקובץ.')}`);
      }
      list();
    }
    if (done.length) bounds(drawings.slice(0, done.length).flatMap((d) => all(d).features));
    message([...(done.length ? [`${t('נוסף.')} ${done.join(' · ')}`] : []), ...failed].join(' · '));
  }

  async function saveAs(d, format) {
    const name = `${d.name.replace(/\.[^.]+$/, '')}`;
    const layers = d.layers.filter((l) => l.on);
    if (!layers.length) return message(t('אין שכבות דולקות לייצוא.'));
    message(t('מכין קובץ…'));
    try {
      if (format === 'geojson') {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([JSON.stringify({ type: 'FeatureCollection', features: layers.flatMap((l) => l.features.map((f, j) => ({ ...f, properties: { layer: l.name, ...f.properties } }))) })], { type: 'application/geo+json' }));
        a.download = `${name}.geojson`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      } else await downloadDrawing(layers.map((l) => ({ name: l.name, color: l.color, features: l.features.map((f) => (f.properties.text ? { ...f, properties: { title: f.properties.text } } : f)) })), format, name);
      message(t('הקובץ ירד.'));
    } catch (e) { console.warn(e); message(t('הייצוא נכשל.')); }
  }

  async function exportOn(format) {
    const layers = [...ctx.mounted].map((k) => ({ L: ctx.cache.get(k), cfg: ctx.allLayers.find((l) => ctx.layerKey(l) === k) }))
      .filter((x) => x.L?.kind === 'feature' && x.cfg && x.cfg.style !== 'places')
      .map(({ L, cfg }) => ({ name: cfg.title, color: L.legend?.[0]?.color, features: L.geojson.features }));
    if (!layers.length) return message(t('אין שכבות דולקות לייצוא.'));
    message(t('מכין קובץ…'));
    try { await downloadDrawing(layers, format, 'atlas'); message(t('הקובץ ירד.')); } catch (e) { console.warn(e); message(t('הייצוא נכשל.')); }
  }

  // --- גרירת קבצים אל המפה -------------------------------------------------------------------
  const isCad = (f) => /\.(dwg|dxf)$/i.test(f.name) || GEO_EXT.test(f.name);
  area.addEventListener('dragover', (e) => { if ([...e.dataTransfer.types].includes('Files')) e.preventDefault(); });
  area.addEventListener('drop', (e) => {
    const files = [...e.dataTransfer.files].filter(isCad);
    if (!files.length) return;
    e.preventDefault(); open(); addFiles(files);
  });

  function open() {
    menu.hidden = true;
    if (!panel.hidden) return;
    document.querySelector('.tools-panel:not([hidden]) .tbl-x')?.click();
    panel.innerHTML = `<div class="acct-head"><b>קבצים ושרטוטים</b><button type="button" class="tbl-x" aria-label="סגירה">×</button></div>
      <label class="acct-more an-run cad-pick">הוספת קבצים<input type="file" accept=".dwg,.dxf,.zip,.kml,.kmz,.gpx,.geojson,.json,.csv,.xlsx" multiple data-file hidden></label>
      <div class="acct-msg">אוטוקאד (DWG, DXF), ‏SHP בקובץ zip, ‏KML/KMZ, ‏GPX, ‏GeoJSON, ‏CSV ו-Excel. אפשר גם לגרור אל המפה.</div>
      <label class="an-l">מערכת הקואורדינטות של שרטוטי אוטוקאד<select data-crs>${Object.entries(CAD_CRS).map(([v, text]) => `<option value="${v}">${text}</option>`).join('')}</select></label>
      <label class="an-check"><input type="checkbox" data-keep ${keep.get() ? 'checked' : ''}> לשמור את השרטוטים בדפדפן הזה לפעם הבאה</label>
      <div class="acct-msg" data-msg>הקבצים נקראים בדפדפן שלכם בלבד ולא נשלחים לשום שרת.</div>
      <div class="cad-tools" data-bar hidden><button type="button" data-fit>התמקדות בכולם</button><button type="button" data-clear>הסרת כל השרטוטים</button></div>
      <div data-list></div>
      <div class="rs-title">ייצוא שכבות האטלס הדולקות (רשת ישראל החדשה)</div>
      <div class="cad-tools"><button type="button" data-out="dwg">DWG</button><button type="button" data-out="dxf">DXF</button></div>`;
    panel.hidden = false;
    q('.tbl-x').addEventListener('click', () => { panel.hidden = true; });
    q('[data-file]').addEventListener('change', (e) => { const files = [...e.target.files]; e.target.value = ''; addFiles(files); });
    q('[data-keep]').addEventListener('change', (e) => {
      keep.set(e.target.checked);
      if (e.target.checked) drawings.forEach(save); else store('readwrite', (s) => s.clear()).catch(() => {});
    });
    q('[data-fit]').addEventListener('click', () => bounds(drawings.flatMap((d) => all(d).features)));
    q('[data-clear]').addEventListener('click', () => { if (confirm(t('להסיר את כל השרטוטים מהמפה?'))) [...drawings].forEach(remove); });
    panel.querySelectorAll('[data-out]').forEach((b) => b.addEventListener('click', () => exportOn(b.dataset.out)));
    list();
  }
  menu.querySelector('[data-cad="open"]').addEventListener('click', open);

  // שרטוטים שנשמרו בביקור קודם
  if (keep.get()) {
    store('readonly', (s) => s.getAll()).then(async (saved) => {
      if (!saved?.length) return;
      if (!map.isStyleLoaded()) await new Promise((ok) => map.once('idle', ok));
      drawings = [...drawings, ...saved.sort((a, b) => a.order - b.order)];
      drawings.forEach(paint); restack(); list();
    }).catch((e) => console.warn('cad load', e));
  }
}
