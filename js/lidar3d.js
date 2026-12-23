// ענן הנקודות (LiDAR) בתלת-ממד ישירות על המפה (שכבה מותאמת של MapLibre מעל פני השטח).
// צביעה לפי תצלום אוויר, גובה צומח, גובה טופוגרפי או סוג הנקודה.
import * as THREE from '../vendor/three.module.min.js';
import { readPoints, fillGround } from './lidar.js';
import { t, lang } from './i18n.js';

const ORTHO = 'https://tiles.arcgis.com/tiles/8lB32dT1LAPsoSlg/arcgis/rest/services/RHOrtho2024/MapServer/tile';
const num = (v) => v.toLocaleString(lang === 'en' ? 'en-US' : 'he-IL', { maximumFractionDigits: 0 });
const ramp = (stops, v) => {
  for (let i = 1; i < stops.length; i++) {
    const [b, cb] = stops[i], [a, ca] = stops[i - 1];
    if (v <= b) { const k = Math.max(0, (v - a) / (b - a)); return ca.map((x, j) => x + (cb[j] - x) * k); }
  }
  return stops.at(-1)[1];
};
const HEIGHT = [[0, [176, 150, 112]], [0.5, [214, 222, 120]], [2, [130, 190, 70]], [5, [45, 150, 75]], [9, [20, 110, 90]], [14, [190, 90, 200]]];
const ELEV = [[0, [46, 110, 150]], [0.25, [70, 160, 100]], [0.5, [200, 200, 100]], [0.75, [190, 130, 70]], [1, [245, 240, 230]]];
const CLASS = { 2: [170, 135, 95], 8: [170, 135, 95], 4: [60, 160, 70] };
const inRing = (x, y, r) => { let odd = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > y) !== (r[j][1] > y) && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) odd = !odd; return odd; };

// צבעי תצלום האוויר (אריחי האורתופוטו 2024) לכל נקודה
async function photoColours(bbox, spacing, lonlat, out, fallback) {
  const tx = (lon, z) => ((lon + 180) / 360) * 2 ** z;
  const ty = (lat, z) => ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * 2 ** z;
  let z = Math.min(19, Math.max(13, Math.ceil(Math.log2(132000 / spacing))));
  const count = () => (Math.floor(tx(bbox[2], z)) - Math.floor(tx(bbox[0], z)) + 1) * (Math.floor(ty(bbox[1], z)) - Math.floor(ty(bbox[3], z)) + 1);
  while (z > 13 && count() > 120) z--;
  const x0 = Math.floor(tx(bbox[0], z)), y0 = Math.floor(ty(bbox[3], z)), nx = Math.floor(tx(bbox[2], z)) - x0 + 1, ny = Math.floor(ty(bbox[1], z)) - y0 + 1;
  const cv = document.createElement('canvas'); cv.width = nx * 256; cv.height = ny * 256;
  const g = cv.getContext('2d', { willReadFrequently: true });
  const jobs = [];
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) jobs.push(fetch(`${ORTHO}/${z}/${y0 + j}/${x0 + i}`).then(async (r) => { if (r.ok) g.drawImage(await createImageBitmap(await r.blob()), i * 256, j * 256); }).catch(() => {}));
  await Promise.all(jobs);
  const img = g.getImageData(0, 0, cv.width, cv.height).data;
  for (let k = 0; k < out.length / 3; k++) {
    const px = Math.floor((tx(lonlat[k * 2], z) - x0) * 256), py = Math.floor((ty(lonlat[k * 2 + 1], z) - y0) * 256), o = (py * cv.width + px) * 4;
    if (img[o + 3]) { out[k * 3] = img[o]; out[k * 3 + 1] = img[o + 1]; out[k * 3 + 2] = img[o + 2]; } else out.set(fallback.subarray(k * 3, k * 3 + 3), k * 3);
  }
}

const LAYER = 'lidar-cloud';
const VERT = `
attribute float aGround; attribute float aHeight;
uniform float uExag, uBoost, uSize, uRef;
varying vec3 vColor;
void main() {
  vColor = color;
  // גובה: פני הקרקע לפי הגזמת השטח של המפה, ומעליהם גובה הנקודה מעל הקרקע
  vec4 p = projectionMatrix * vec4(position.xy, (aGround + aHeight * uBoost) * uExag + 0.8, 1.0);
  gl_Position = p;
  gl_PointSize = clamp(uSize * uRef / p.w, 1.0, 24.0);
}`;
const FRAG = `varying vec3 vColor; void main() { gl_FragColor = vec4(vColor, 1.0); }`;

let current = null;
export const closeViewer = () => current?.close();

export async function openViewer(map, ring, title) {
  closeViewer();
  const box = document.createElement('div'); box.className = 'l3m';
  box.innerHTML = `<div class="l3m-bar"><b>${title}</b><button type="button" class="tbl-x" data-x aria-label="סגירה">×</button>
      <label>צביעה<select data-mode><option value="photo">תצלום אוויר</option><option value="height">גובה צומח ומבנים</option><option value="elev">גובה טופוגרפי</option><option value="class">סוג הנקודה</option></select></label>
      <label>הדגשת גובה הצומח<input type="range" data-boost min="1" max="4" step="0.5" value="1"></label>
      <label>גודל נקודה<input type="range" data-size min="0.5" max="3" step="0.1" value="1.3"></label>
      <button type="button" data-spin>סיבוב אוטומטי</button><button type="button" data-png>שמירת תמונה</button></div>
    <div class="l3m-msg">טוען…</div>`;
  document.querySelector('.map-area').append(box);
  const q = (s) => box.querySelector(s), say = (s) => { q('.l3m-msg').textContent = s; };
  const me = { closed: false, raf: 0, onStyle: null };
  me.close = () => {
    me.closed = true; current = null; cancelAnimationFrame(me.raf);
    if (me.onStyle) map.off('styledata', me.onStyle);
    if (map.getLayer(LAYER)) map.removeLayer(LAYER);
    box.remove();
  };
  current = me;
  q('[data-x]').addEventListener('click', me.close);

  try {
    const xs = ring.map((p) => p[0]), ys = ring.map((p) => p[1]);
    const bbox = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    const centre = [(bbox[0] + bbox[2]) / 2, (bbox[1] + bbox[3]) / 2];
    const kx = 111320 * Math.cos((centre[1] * Math.PI) / 180), ky = 110940;
    const wm = (bbox[2] - bbox[0]) * kx, hm = (bbox[3] - bbox[1]) * ky;
    const spacing = Math.max(0.6, Math.sqrt((wm * hm) / (innerWidth < 800 ? 6e5 : 1.5e6)));
    const G = 4, gw = Math.ceil(wm / G) + 1, gh = Math.ceil(hm / G) + 1;
    const ground = new Float32Array(gw * gh).fill(Infinity);
    const cell = (lon, lat) => Math.floor(((lat - bbox[1]) * ky) / G) * gw + Math.floor(((lon - bbox[0]) * kx) / G);

    // עוברים לתלת-ממד ומתמקדים בשטח בזמן שהנקודות נטענות
    const to3d = document.querySelector('#mode-3d');
    if (to3d && !to3d.classList.contains('is-on')) to3d.click();
    map.fitBounds([[bbox[0], bbox[1]], [bbox[2], bbox[3]]], { pitch: 60, bearing: -20, padding: innerWidth < 800 ? 20 : 80, maxZoom: 18, duration: 1500 });

    const ll = [], el = [], kl = [];
    say(t('קורא את ענן הנקודות…'));
    const [THREE] = await Promise.all([import('../vendor/three.module.min.js'), readPoints(bbox, spacing, (lon, lat, z, cls) => {
      if (cls === 7 || me.closed) return;
      if (cls === 2 || cls === 8) { const i = cell(lon, lat); if (z < ground[i]) ground[i] = z; }
      if (inRing(lon, lat, ring)) { ll.push(lon, lat); el.push(z); kl.push(cls); }
    }, (d, n) => say(`${t('קורא את ענן הנקודות…')} ${Math.round((d / n) * 100)}%`))]);
    if (me.closed) return;
    if (!el.length) return say(t('אין נקודות ליידר בשטח הזה.'));
    fillGround(ground, gw, gh);
    let z0 = Infinity, z1 = -Infinity; for (const z of el) { if (z < z0) z0 = z; if (z > z1) z1 = z; }
    const g0 = Number.isFinite(ground[cell(...centre)]) ? ground[cell(...centre)] : z0;
    const n = el.length, pos = new Float32Array(n * 3), aGround = new Float32Array(n), aHeight = new Float32Array(n);
    const colours = { height: new Uint8Array(n * 3), elev: new Uint8Array(n * 3), class: new Uint8Array(n * 3), photo: null };
    for (let k = 0; k < n; k++) {
      const lon = ll[k * 2], lat = ll[k * 2 + 1], g = ground[cell(lon, lat)], h = el[k] - g;
      pos.set([(lon - centre[0]) * kx, (lat - centre[1]) * ky, 0], k * 3);
      aGround[k] = g - g0;
      aHeight[k] = h > 30 ? 0 : h; // נקודות חריגות (רעש) נצמדות לקרקע
      colours.height.set(ramp(HEIGHT, h), k * 3);
      colours.elev.set(ramp(ELEV, (el[k] - z0) / Math.max(1, z1 - z0)), k * 3);
      colours.class.set(CLASS[kl[k]] || [190, 195, 200], k * 3);
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geometry.setAttribute('aGround', new THREE.BufferAttribute(aGround, 1));
    geometry.setAttribute('aHeight', new THREE.BufferAttribute(aHeight, 1));
    geometry.setAttribute('color', new THREE.BufferAttribute(colours.height, 3, true));
    const uniforms = { uExag: { value: 1 }, uBoost: { value: 1 }, uSize: { value: 2 }, uRef: { value: 1 } };
    const material = new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: FRAG, vertexColors: true });
    const points = new THREE.Points(geometry, material); points.frustumCulled = false;
    const scene = new THREE.Scene(); scene.add(points);
    const camera = new THREE.Camera();
    const origin = maplibregl.MercatorCoordinate.fromLngLat(centre), u = origin.meterInMercatorCoordinateUnits();
    let renderer = null;
    const layer = {
      id: LAYER, type: 'custom', renderingMode: '3d',
      onAdd(m, gl) { renderer = new THREE.WebGLRenderer({ canvas: m.getCanvas(), context: gl }); renderer.autoClear = false; },
      render(gl, matrix) {
        const z = (map.queryTerrainElevation(centre) || 0) * u;
        const mvp = new THREE.Matrix4().fromArray(matrix).multiply(new THREE.Matrix4().makeTranslation(origin.x, origin.y, z)).multiply(new THREE.Matrix4().makeScale(u, -u, u));
        camera.projectionMatrix = mvp;
        // גודל הנקודה: מטרים לפיקסל בזום הנוכחי, עם התאמה למרחק מהמצלמה
        const mpp = (40075016 * Math.cos((centre[1] * Math.PI) / 180)) / (512 * 2 ** map.getZoom());
        const c = maplibregl.MercatorCoordinate.fromLngLat(map.getCenter());
        uniforms.uRef.value = new THREE.Vector4((c.x - origin.x) / u, (origin.y - c.y) / u, 0, 1).applyMatrix4(mvp).w;
        uniforms.uSize.value = ((spacing * +q('[data-size]').value) / mpp) * devicePixelRatio;
        uniforms.uExag.value = map.getTerrain()?.exaggeration ?? 1;
        renderer.resetState();
        renderer.render(scene, camera);
      },
    };
    map.addLayer(layer);
    // פני השטח מוגבהים מעל גובה המצלמה: מזיזים את המפה כך שמרכז השטח יהיה במרכז המסך
    const recentre = () => { const p = map.project(centre), c = map.getCanvas(); map.panBy([p.x - c.clientWidth / 2, p.y - c.clientHeight / 2], { duration: 600 }); };
    if (map.isMoving()) map.once('moveend', recentre); else recentre();
    // אחרי החלפת מפת רקע השכבה נמחקת: מחזירים אותה
    me.onStyle = () => { if (!me.closed && !map.getLayer(LAYER)) try { map.addLayer(layer); } catch { /* הסגנון עדיין נטען */ } };
    map.on('styledata', me.onStyle);

    const help = `${num(n)} ${t('נקודות')} · ${t('גרירה בכפתור ימני או שתי אצבעות לסיבוב והטיה')}`;
    const setMode = async (mode) => {
      if (mode === 'photo' && !colours.photo) {
        say(t('טוען את תצלום האוויר…'));
        const c = new Uint8Array(n * 3);
        await photoColours(bbox, spacing, ll, c, colours.height);
        colours.photo = c;
        say(help);
      }
      if (me.closed || q('[data-mode]').value !== mode) return;
      geometry.setAttribute('color', new THREE.BufferAttribute(colours[mode], 3, true));
      map.triggerRepaint();
    };
    q('[data-mode]').addEventListener('change', (e) => setMode(e.target.value));
    q('[data-boost]').addEventListener('input', (e) => { uniforms.uBoost.value = +e.target.value; map.triggerRepaint(); });
    q('[data-size]').addEventListener('input', () => map.triggerRepaint());
    let spinning = false;
    const spin = () => { if (me.closed || !spinning) return; map.setBearing(map.getBearing() + 0.25); me.raf = requestAnimationFrame(spin); };
    q('[data-spin]').addEventListener('click', (e) => { spinning = !spinning; e.target.classList.toggle('is-on', spinning); cancelAnimationFrame(me.raf); spin(); });
    q('[data-png]').addEventListener('click', () => {
      map.once('render', () => { const a = document.createElement('a'); a.href = map.getCanvas().toDataURL('image/png'); a.download = 'ramat-hanadiv-3d.png'; a.click(); });
      map.triggerRepaint();
    });
    say(help);
    await setMode(q('[data-mode]').value);
    box.dataset.ready = '1';
  } catch (e) {
    console.warn(e);
    say(t(e.message === 'big' ? 'השטח גדול מדי. סמנו שטח קטן יותר.' : 'לא ניתן להציג את התלת-ממד במכשיר הזה.'));
  }
}
