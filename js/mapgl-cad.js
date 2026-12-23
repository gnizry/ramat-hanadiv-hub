// שרטוטי אוטוקאד במפה: הוספת קובץ DWG/DXF (נקרא בדפדפן בלבד, לא נשלח לשום שרת) וייצוא השכבות הדולקות לאוטוקאד.
import { t } from './i18n.js';
import { CAD_CRS, readDrawing, downloadDrawing } from './cad.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function initCad(ctx) {
  const { map } = ctx;
  const area = document.querySelector('.map-area'), menu = document.querySelector('#tools-menu');
  menu.insertAdjacentHTML('beforeend', '<button data-cad="open">שרטוט אוטוקאד</button>');
  const panel = document.createElement('div'); panel.className = 'acct-panel tools-panel an-panel'; panel.hidden = true; area.appendChild(panel);
  const q = (s) => panel.querySelector(s);
  const drawings = []; // { id, name, layers: [{ name, features, on, color }] }
  let serial = 0;

  const all = (d) => ({ type: 'FeatureCollection', features: d.layers.filter((l) => l.on).flatMap((l) => l.features) });
  const ids = (d) => ['f', 'l', 'p', 't'].map((k) => `${d.id}-${k}`);
  // השרטוטים נשארים על המפה גם כשהחלונית סגורה, וגם אחרי החלפת מפת רקע
  function paint(d) {
    if (map.getSource(d.id)) return void map.getSource(d.id).setData(all(d));
    map.addSource(d.id, { type: 'geojson', data: all(d) });
    const [fill, line, point, text] = ids(d), colour = ['get', 'color'], isPoint = ['all', ['==', ['geometry-type'], 'Point'], ['!', ['has', 'text']]];
    map.addLayer({ id: fill, type: 'fill', source: d.id, filter: ['==', ['geometry-type'], 'Polygon'], paint: { 'fill-color': colour, 'fill-opacity': 0.25 } });
    map.addLayer({ id: line, type: 'line', source: d.id, filter: ['!=', ['geometry-type'], 'Point'], paint: { 'line-color': colour, 'line-width': ['interpolate', ['linear'], ['zoom'], 12, 1, 19, 2.4] } });
    map.addLayer({ id: point, type: 'circle', source: d.id, filter: isPoint, paint: { 'circle-color': colour, 'circle-radius': 4, 'circle-stroke-color': '#fff', 'circle-stroke-width': 1 } });
    map.addLayer({ id: text, type: 'symbol', source: d.id, minzoom: 15, filter: ['has', 'text'], layout: { 'text-field': ['get', 'text'], 'text-font': ['Noto Sans Regular'], 'text-size': 12 }, paint: { 'text-color': colour, 'text-halo-color': '#fff', 'text-halo-width': 1.4 } });
  }
  map.on('style.load', () => setTimeout(() => drawings.forEach(paint), 500));
  function bounds(d) {
    const b = new maplibregl.LngLatBounds();
    const walk = (c) => (typeof c[0] === 'number' ? b.extend(c) : c.forEach(walk));
    all(d).features.forEach((f) => walk(f.geometry.coordinates));
    if (!b.isEmpty()) map.fitBounds(b, { padding: 70, maxZoom: 18 });
  }
  function remove(d) {
    ids(d).forEach((id) => map.getLayer(id) && map.removeLayer(id));
    if (map.getSource(d.id)) map.removeSource(d.id);
    drawings.splice(drawings.indexOf(d), 1);
    list();
  }

  function list() {
    const box = q('[data-list]'); box.replaceChildren();
    for (const d of drawings) {
      const el = document.createElement('div'); el.className = 'cad-file';
      el.innerHTML = `<div class="cad-head"><b data-i18n-skip>${esc(d.name)}</b><button type="button" data-zoom>התמקדות</button><button type="button" data-del aria-label="הסרה" title="הסרה">×</button></div>
        <div class="cad-layers">${d.layers.map((l, i) => `<label><input type="checkbox" data-i="${i}" ${l.on ? 'checked' : ''}><i style="background:${l.color}"></i><span data-i18n-skip>${esc(l.name)}</span><small>${l.features.length}</small></label>`).join('')}</div>`;
      el.querySelector('[data-zoom]').addEventListener('click', () => bounds(d));
      el.querySelector('[data-del]').addEventListener('click', () => remove(d));
      el.querySelectorAll('[data-i]').forEach((c) => c.addEventListener('change', () => { d.layers[+c.dataset.i].on = c.checked; paint(d); }));
      box.append(el);
    }
  }

  async function add(file) {
    const msg = q('[data-msg]');
    msg.textContent = t('קורא את השרטוט…');
    try {
      if (file.size > 60e6) throw new Error('big');
      const { layers, crs, skipped } = await readDrawing(await file.arrayBuffer(), /\.dwg$/i.test(file.name), q('[data-crs]').value);
      const d = { id: `cad-${++serial}`, name: file.name, layers: [...layers].map(([name, features]) => ({ name, features, on: true, color: features[0].properties.color })) };
      drawings.push(d); paint(d); list(); bounds(d);
      msg.textContent = `${t('נוסף.')} ${t('מערכת קואורדינטות')}: ${t(CAD_CRS[crs])}${skipped ? ` · ${skipped} ${t('אובייקטים לא נתמכים דולגו')}` : ''}`;
    } catch (e) {
      console.warn(e);
      msg.textContent = t(e.message === 'crs' ? 'לא זוהתה מערכת הקואורדינטות. בחרו אותה מהרשימה והוסיפו שוב.' : e.message === 'empty' ? 'לא נמצאו בשרטוט אובייקטים שאפשר להציג.' : e.message === 'big' ? 'הקובץ גדול מדי (מעל 60MB).' : 'לא ניתן לקרוא את הקובץ.');
    }
  }

  async function exportOn(format) {
    const msg = q('[data-msg]');
    const layers = [...ctx.mounted].map((k) => ({ L: ctx.cache.get(k), cfg: ctx.allLayers.find((l) => ctx.layerKey(l) === k) }))
      .filter((x) => x.L?.kind === 'feature' && x.cfg && x.cfg.style !== 'places')
      .map(({ L, cfg }) => ({ name: cfg.title, color: L.legend?.[0]?.color, features: L.geojson.features }));
    if (!layers.length) { msg.textContent = t('אין שכבות דולקות לייצוא.'); return; }
    msg.textContent = t('מכין קובץ…');
    try { await downloadDrawing(layers, format, 'atlas'); msg.textContent = t('הקובץ ירד.'); } catch (e) { console.warn(e); msg.textContent = t('הייצוא נכשל.'); }
  }

  function close() { panel.hidden = true; }
  menu.querySelector('[data-cad="open"]').addEventListener('click', () => {
    menu.hidden = true;
    document.querySelector('.tools-panel:not([hidden]) .tbl-x')?.click();
    panel.innerHTML = `<div class="acct-head"><b>שרטוט אוטוקאד</b><button type="button" class="tbl-x" aria-label="סגירה">×</button></div>
      <label class="an-l">מערכת הקואורדינטות של השרטוט<select data-crs>${Object.entries(CAD_CRS).map(([v, text]) => `<option value="${v}">${text}</option>`).join('')}</select></label>
      <label class="acct-more an-run cad-pick">הוספת קובץ DWG או DXF<input type="file" accept=".dwg,.dxf" data-file hidden></label>
      <div class="acct-msg" data-msg>הקובץ נקרא בדפדפן שלכם בלבד ולא נשלח לשום שרת.</div>
      <div data-list></div>
      <div class="rs-title">ייצוא השכבות הדולקות (רשת ישראל החדשה)</div>
      <div class="acct-row"><button type="button" class="acct-more" data-out="dwg">DWG</button><button type="button" class="acct-more" data-out="dxf">DXF</button></div>`;
    panel.hidden = false;
    q('.tbl-x').addEventListener('click', close);
    q('[data-file]').addEventListener('change', (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) add(f); });
    panel.querySelectorAll('[data-out]').forEach((b) => b.addEventListener('click', () => exportOn(b.dataset.out)));
    list();
  });
}
