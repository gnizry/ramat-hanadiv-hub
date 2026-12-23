// צפייה בענן הנקודות (LiDAR) בתלת-ממד: סיבוב, הזזה וזום; צביעה לפי תצלום אוויר, גובה צומח, גובה טופוגרפי או סוג הנקודה.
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

export async function openViewer(ring, title) {
  document.querySelector('.l3d')?.remove();
  const box = document.createElement('div'); box.className = 'l3d';
  box.innerHTML = `<canvas></canvas>
    <div class="l3d-bar"><b>${title}</b>
      <label>צביעה<select data-mode><option value="photo">תצלום אוויר</option><option value="height">גובה צומח ומבנים</option><option value="elev">גובה טופוגרפי</option><option value="class">סוג הנקודה</option></select></label>
      <label>הגזמת גובה<input type="range" data-exag min="1" max="5" step="0.5" value="1.5"></label>
      <label>גודל נקודה<input type="range" data-size min="0.5" max="3" step="0.1" value="1.3"></label>
      <button type="button" data-spin>סיבוב אוטומטי</button><button type="button" data-png>שמירת תמונה</button><button type="button" data-x>סגירה</button></div>
    <div class="l3d-msg">טוען…</div>`;
  document.body.append(box);
  const q = (s) => box.querySelector(s), say = (s) => { q('.l3d-msg').textContent = s; };
  let closed = false, raf = 0, renderer = null;
  const close = () => { closed = true; cancelAnimationFrame(raf); renderer?.dispose(); renderer?.forceContextLoss(); box.remove(); document.removeEventListener('keydown', esc); };
  const esc = (e) => { if (e.key === 'Escape') close(); };
  q('[data-x]').addEventListener('click', close);
  document.addEventListener('keydown', esc);

  try {
    const xs = ring.map((p) => p[0]), ys = ring.map((p) => p[1]);
    const bbox = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    const kx = 111320 * Math.cos((bbox[1] * Math.PI) / 180), ky = 110940;
    const wm = (bbox[2] - bbox[0]) * kx, hm = (bbox[3] - bbox[1]) * ky;
    const spacing = Math.max(0.6, Math.sqrt((wm * hm) / (innerWidth < 800 ? 6e5 : 1.5e6)));
    const G = 4, gw = Math.ceil(wm / G) + 1, gh = Math.ceil(hm / G) + 1;
    const ground = new Float32Array(gw * gh).fill(Infinity);
    const ll = [], el = [], kl = [];
    say(t('קורא את ענן הנקודות…'));
    await readPoints(bbox, spacing, (lon, lat, z, cls) => {
      if (cls === 7 || closed) return;
      if (cls === 2 || cls === 8) { const i = Math.floor(((lat - bbox[1]) * ky) / G) * gw + Math.floor(((lon - bbox[0]) * kx) / G); if (z < ground[i]) ground[i] = z; }
      if (inRing(lon, lat, ring)) { ll.push(lon, lat); el.push(z); kl.push(cls); }
    }, (d, n) => say(`${t('קורא את ענן הנקודות…')} ${Math.round((d / n) * 100)}%`));
    if (closed) return;
    if (!el.length) return say(t('אין נקודות ליידר בשטח הזה.'));
    fillGround(ground, gw, gh);
    let z0 = Infinity, z1 = -Infinity; for (const z of el) { if (z < z0) z0 = z; if (z > z1) z1 = z; }
    const n = el.length, pos = new Float32Array(n * 3);
    const colours = { height: new Uint8Array(n * 3), elev: new Uint8Array(n * 3), class: new Uint8Array(n * 3), photo: null };
    for (let k = 0; k < n; k++) {
      const x = (ll[k * 2] - bbox[0]) * kx, y = (ll[k * 2 + 1] - bbox[1]) * ky;
      const h = el[k] - ground[Math.floor(y / G) * gw + Math.floor(x / G)];
      pos.set([x - wm / 2, y - hm / 2, h > 30 ? z1 - z0 : el[k] - z0], k * 3);
      colours.height.set(ramp(HEIGHT, h), k * 3);
      colours.elev.set(ramp(ELEV, (el[k] - z0) / Math.max(1, z1 - z0)), k * 3);
      colours.class.set(CLASS[kl[k]] || [190, 195, 200], k * 3);
    }

    const canvas = q('canvas');
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(2, devicePixelRatio));
    const scene = new THREE.Scene(); scene.background = new THREE.Color('#0f1c24');
    const camera = new THREE.PerspectiveCamera(45, 1, 1, 60000); camera.up.set(0, 0, 1);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const material = new THREE.PointsMaterial({ size: 1, vertexColors: true, sizeAttenuation: true });
    const cloud = new THREE.Points(geometry, material); scene.add(cloud);

    // מצלמה סביב נקודת מוקד: כיוון (azimuth), גובה (polar) ומרחק
    const span = Math.max(wm, hm);
    const view = { az: -Math.PI / 2, pol: 0.95, dist: span * 1.15, target: new THREE.Vector3(0, 0, 0), spin: false };
    let dirty = true;
    const frame = () => {
      if (closed) return;
      if (view.spin) { view.az += 0.0035; dirty = true; }
      if (dirty) {
        dirty = false;
        const w = canvas.clientWidth, h = canvas.clientHeight;
        if (canvas.width !== Math.floor(w * renderer.getPixelRatio()) || canvas.height !== Math.floor(h * renderer.getPixelRatio())) { renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
        const s = Math.sin(view.pol);
        camera.position.set(view.target.x + view.dist * s * Math.cos(view.az), view.target.y + view.dist * s * Math.sin(view.az), view.target.z + view.dist * Math.cos(view.pol));
        camera.lookAt(view.target);
        renderer.render(scene, camera);
      }
      raf = requestAnimationFrame(frame);
    };
    const draw = () => { dirty = true; };
    const setMode = async (mode) => {
      if (mode === 'photo' && !colours.photo) {
        say(t('טוען את תצלום האוויר…'));
        const c = new Uint8Array(n * 3);
        await photoColours(bbox, spacing, ll, c, colours.height);
        colours.photo = c;
        say(help);
      }
      if (q('[data-mode]').value !== mode) return;
      geometry.setAttribute('color', new THREE.BufferAttribute(colours[mode], 3, true));
      draw();
    };
    const setSize = () => { material.size = spacing * +q('[data-size]').value; draw(); };
    const setExag = () => { cloud.scale.z = +q('[data-exag]').value; view.target.z = ((z1 - z0) / 3) * cloud.scale.z; draw(); };
    const help = `${num(n)} ${t('נקודות')} · ${t('גרירה לסיבוב, כפתור ימני או שתי אצבעות להזזה, גלגלת לזום')}`;

    // עכבר ומגע
    const fingers = new Map();
    let pinch = 0;
    const pan = (dx, dy) => {
      const k = view.dist / canvas.clientHeight, ax = Math.cos(view.az), ay = Math.sin(view.az);
      view.target.x += (ay * dx - ax * dy) * k; view.target.y += (-ax * dx - ay * dy) * k;
    };
    const zoom = (f) => { view.dist = Math.min(span * 4, Math.max(15, view.dist * f)); draw(); };
    canvas.addEventListener('pointerdown', (e) => { canvas.setPointerCapture(e.pointerId); fingers.set(e.pointerId, [e.clientX, e.clientY, e.button === 2 || e.shiftKey]); pinch = 0; });
    canvas.addEventListener('pointermove', (e) => {
      const f = fingers.get(e.pointerId); if (!f) return;
      const dx = e.clientX - f[0], dy = e.clientY - f[1]; f[0] = e.clientX; f[1] = e.clientY;
      if (fingers.size === 2) {
        const [a, b] = [...fingers.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (pinch) zoom(pinch / d);
        pinch = d; pan(dx / 2, dy / 2);
      } else if (f[2]) pan(dx, dy);
      else { view.az -= dx * 0.006; view.pol = Math.min(1.5, Math.max(0.05, view.pol - dy * 0.006)); }
      draw();
    });
    ['pointerup', 'pointercancel'].forEach((ev) => canvas.addEventListener(ev, (e) => { fingers.delete(e.pointerId); pinch = 0; }));
    canvas.addEventListener('wheel', (e) => { e.preventDefault(); zoom(Math.exp(e.deltaY * 0.001)); }, { passive: false });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    new ResizeObserver(draw).observe(canvas);

    q('[data-mode]').addEventListener('change', (e) => setMode(e.target.value));
    q('[data-exag]').addEventListener('input', setExag);
    q('[data-size]').addEventListener('input', setSize);
    q('[data-spin]').addEventListener('click', (e) => { view.spin = !view.spin; e.target.classList.toggle('is-on', view.spin); });
    q('[data-png]').addEventListener('click', () => { const a = document.createElement('a'); a.href = canvas.toDataURL('image/png'); a.download = 'ramat-hanadiv-3d.png'; a.click(); });
    setSize(); setExag(); say(help);
    geometry.setAttribute('color', new THREE.BufferAttribute(colours.height, 3, true)); // תמונה ראשונה מיד
    frame();
    await setMode(q('[data-mode]').value); // ואחריה תצלום האוויר
    box.dataset.ready = '1';
  } catch (e) {
    console.warn(e);
    say(t(e.message === 'big' ? 'השטח גדול מדי. סמנו שטח קטן יותר.' : 'לא ניתן להציג את התלת-ממד במכשיר הזה.'));
  }
}
