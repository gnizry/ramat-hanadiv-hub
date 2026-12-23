// דגמי עצים תלת-ממדיים (דגמים פשוטים משלנו, מצוירים ב-three.js כשכבה מותאמת בתוך MapLibre).
// פעיל רק במצב 3D. לכל שכבת נקודות אפשר לבחור "סמל" (ctx.cache.get(key).opts.symbol3d):
//   off – סמל דו-ממדי רגיל, auto – דגם לפי מין העץ, או צורה אחת לכל הנקודות.

export const SHAPES_HE = { off: 'סמל דו-ממדי', auto: 'דגם לפי מין', broad: 'עץ רחב', oak: 'אלון', pine: 'אורן', cypress: 'ברוש', palm: 'דקל', olive: 'זית', shrub: 'שיח', ball: 'כדור על עמוד', column: 'עמודה' };

// גובה וקוטר צמרת במטרים, צבע צמרת
const SHAPE = {
  broad: { h: 6, d: 4.2, c: '#5f9a45' }, oak: { h: 6, d: 5.5, c: '#4c7a37' }, pine: { h: 9, d: 5, c: '#3d7d55' },
  cypress: { h: 10, d: 1.8, c: '#2f6445' }, palm: { h: 9, d: 4.5, c: '#6fa23c' }, olive: { h: 4, d: 4, c: '#93a577' },
  shrub: { h: 1.4, d: 1.6, c: '#72a356' }, ball: { h: 8, d: 4, c: '#0e7c86' }, column: { h: 10, d: 2.5, c: '#0e7c86' },
};
// מינים עם צבע אופייני (פריחה)
const BLOOM = [[/כליל|cercis/i, '#c0508f'], [/ז.?קרנדה|סיגלון|jacaranda/i, '#8a78c8'], [/שקד|amygdalus|prunus dulcis/i, '#d9a7b8'], [/צאלון|delonix|אדמונית|erythrina/i, '#c2502f']];
// זיהוי צורה לפי שם המין (עברית / לטינית). הסדר חשוב
const RULES = [
  ['palm', /דקל|תמר מצוי|ושינגטוניה|וושינגטוניה|דרקונית|phoenix|washingtonia|palm|dracaena|chamaerops|brahea|sabal/i],
  ['cypress', /ברוש|תוי?ה|ערער|cupressus|juniperus|thuja|calocedrus/i],
  ['pine', /אורן|ארז|ארוקריה|pinus|cedrus|araucaria|podocarpus|מחטני/i],
  ['olive', /(^|[\s,])זית|olea/i],
  ['oak', /אלון|חרוב|(^|[\s,])אלה(?=[\s,]|$)|פיקוס|שקמה|quercus|pistacia|ceratonia|ficus/i],
];
const SPECIES_FIELDS = /^(TreeSpeciesHeb|TreeNameHeb|TaxonName|TaxonName_Heb|Genus|Species|TreeTypeHeb|TreeOtherSpecies)$/i;
export const hasSpecies = (meta) => (meta?.fields || []).some((f) => /^(TreeSpeciesHeb|TreeNameHeb|TaxonName)$/i.test(f.name));

// ברירת מחדל: שכבות עצים (לפי שדה מין, אייקון עץ, או model3d ב-config)
export function defaultSymbol(cfg, L) {
  if (cfg.model3d === false || L.meta?.geometryType !== 'esriGeometryPoint') return 'off';
  if (typeof cfg.model3d === 'string') return cfg.model3d;
  return cfg.model3d || hasSpecies(L.meta) || cfg.icon === 'tree' || cfg.icon === 'pine' ? 'auto' : 'off';
}
export const symbolOf = (cfg, L) => L.opts?.symbol3d || defaultSymbol(cfg, L);

const num = (v) => { const n = parseFloat(v); return Number.isFinite(n) && n > 0 ? n : null; };
// מאפיינים של עץ בודד: צורה, גובה, קוטר וצבע
function treeOf(props, mode, cfg) {
  let text = '';
  for (const k in props) if (SPECIES_FIELDS.test(k) && props[k]) text += ` ${props[k]}`;
  let shape = mode;
  const life = String(props.Life_Form || '');
  if (mode === 'auto') {
    shape = RULES.find(([, re]) => re.test(text))?.[0];
    // במרכז הצמחים יש גם שיחים ועשבוניים
    if (/shrub|herb|perennial|annual|climber|succulent|bulb|grass|ground/i.test(life) && !/tree|palm/i.test(life)) shape = 'shrub';
    shape ||= cfg.icon === 'pine' ? 'pine' : 'broad';
  }
  const s = SHAPE[shape] || SHAPE.broad;
  let { h, d } = s;
  if (shape === 'shrub' && !/shrub/i.test(life) && life) { h = 0.7; d = 0.9; }
  if (/shrub\s*-\s*tree/i.test(life)) { h *= 0.6; d *= 0.6; }
  // גובה וקוטר מהנתונים, אם יש
  const th = String(props.TreeHeight ?? props.Height ?? '');
  if (/לא ידוע/.test(th) || !th) { /* ברירת מחדל */ } else if (/מאוד/.test(th)) h = 18; else if (/גבוה/.test(th)) h = 14; else if (/בינוני/.test(th)) h = 9.5; else if (/נמוך/.test(th)) h = 5;
  else if (num(th)) h = Math.min(30, num(th) > 40 ? num(th) / 100 : num(th)); // בניטור אלונים הגובה בס"מ
  const cd = String(props.TreeCanopyDiameter ?? '');
  if (/רחב מאוד/.test(cd)) d = 14; else if (/רחב/.test(cd)) d = 10; else if (/בינוני/.test(cd)) d = 6.5; else if (/צר/.test(cd)) d = shape === 'cypress' ? 2 : 4;
  const bloom = mode === 'auto' && BLOOM.find(([re]) => re.test(text));
  return { shape, h, d, color: bloom ? bloom[1] : s.c };
}

// --- ציור ------------------------------------------------------------------------------------
let THREE, ctx, layer, sets = [], gen = 0, last = null, origin = null;
const LAYER_ID = 'rh-trees';

// צורות בגודל יחידה: גובה 1, קוטר צמרת 1, ציר Z למעלה
function geometries(shape) {
  const up = (g) => g.rotateX(Math.PI / 2);
  const cyl = (rt, rb, h, z, seg = 6) => up(new THREE.CylinderGeometry(rt, rb, h, seg)).translate(0, 0, z);
  const blob = (r, x, y, z, sz = 1, det = 1) => new THREE.IcosahedronGeometry(r, det).scale(1, 1, sz).translate(x, y, z);
  const merge = (list) => {
    const parts = list.map((g) => (g.index ? g.toNonIndexed() : g));
    const out = new THREE.BufferGeometry();
    for (const a of ['position', 'normal']) {
      const arr = new Float32Array(parts.reduce((n, g) => n + g.attributes[a].array.length, 0));
      let o = 0; parts.forEach((g) => { arr.set(g.attributes[a].array, o); o += g.attributes[a].array.length; });
      out.setAttribute(a, new THREE.BufferAttribute(arr, 3));
    }
    return out;
  };
  // בצורות "מקובצות" הצמרת בנויה מכמה גושים; הגובה בתוך הגוש נמדד ביחס לקוטר (sz מתקן זאת)
  switch (shape) {
    case 'cypress': return { trunk: cyl(0.07, 0.09, 0.14, 0.07), crown: merge([up(new THREE.ConeGeometry(0.5, 0.62, 9)).translate(0, 0, 0.69), up(new THREE.CylinderGeometry(0.5, 0.3, 0.26, 9)).translate(0, 0, 0.25)]) };
    case 'pine': return { trunk: cyl(0.04, 0.06, 0.7, 0.35), crown: merge([blob(0.5, 0, 0, 0.75, 0.34), blob(0.34, 0.12, 0.08, 0.86, 0.36), blob(0.3, -0.18, -0.1, 0.68, 0.34)]) };
    case 'palm': {
      const fronds = [];
      for (let i = 0; i < 9; i++) {
        const f = new THREE.ConeGeometry(0.09, 0.52, 4).rotateZ(-Math.PI / 2).scale(1, 0.22, 1).translate(0.25, 0, 0);
        f.rotateY(0.38).rotateZ((i / 9) * Math.PI * 2); // נוטים מעט כלפי מטה
        fronds.push(f.translate(0, 0, 0.93));
      }
      return { trunk: cyl(0.035, 0.055, 0.92, 0.46), crown: merge([...fronds, blob(0.09, 0, 0, 0.93, 0.7, 0)]) };
    }
    case 'oak': return { trunk: cyl(0.07, 0.1, 0.4, 0.2), crown: merge([blob(0.42, 0, 0, 0.64, 0.75), blob(0.28, 0.24, 0.08, 0.56, 0.75), blob(0.28, -0.2, -0.14, 0.57, 0.75), blob(0.25, -0.05, 0.2, 0.75, 0.75)]) };
    case 'olive': return { trunk: cyl(0.08, 0.13, 0.36, 0.18), crown: merge([blob(0.34, 0.14, 0, 0.62, 0.8), blob(0.33, -0.17, 0.05, 0.6, 0.8), blob(0.26, 0.02, -0.18, 0.72, 0.85)]) };
    case 'shrub': return { trunk: cyl(0.04, 0.05, 0.2, 0.1), crown: merge([blob(0.46, 0, 0, 0.5, 0.9, 0), blob(0.3, 0.18, 0.12, 0.45, 1, 0)]) };
    case 'ball': return { trunk: cyl(0.03, 0.03, 0.72, 0.36), crown: blob(0.5, 0, 0, 0.78, 0.62, 2) };
    case 'column': return { trunk: cyl(0.5, 0.5, 0.02, 0.01, 12), crown: cyl(0.4, 0.4, 1, 0.5, 12) };
    default: return { trunk: cyl(0.05, 0.08, 0.45, 0.22), crown: blob(0.5, 0, 0, 0.66, 0.68) };
  }
}

function makeLayer() {
  let renderer, scene, camera;
  return {
    id: LAYER_ID, type: 'custom', renderingMode: '3d',
    onAdd(map, gl) {
      renderer = new THREE.WebGLRenderer({ canvas: map.getCanvas(), context: gl, antialias: true });
      renderer.autoClear = false;
      camera = new THREE.Camera();
      scene = new THREE.Scene();
      scene.add(new THREE.HemisphereLight('#ffffff', '#8a7d62', 3));
      const sun = new THREE.DirectionalLight('#fff4dc', 1.6); sun.position.set(-0.5, 0.7, 1); scene.add(sun);
      this.scene = scene;
    },
    render(gl, matrix) {
      if (!sets.length || !origin) return;
      const z = (ctx.map.queryTerrainElevation(origin.lngLat) || 0) * origin.unit;
      last = { m: new THREE.Matrix4().fromArray(matrix), z };
      camera.projectionMatrix = last.m.clone().multiply(new THREE.Matrix4().makeTranslation(origin.x, origin.y, z));
      renderer.resetState();
      renderer.render(scene, camera);
    },
  };
}

// הגדלה קלה בזום רחוק כדי שהעצים ייראו
const boost = () => Math.min(2.5, Math.max(1, 2 ** ((15.5 - ctx.map.getZoom()) * 0.6)));

function place() {
  if (!origin) return;
  const map = ctx.map, k = boost(), u = origin.unit;
  const base = map.queryTerrainElevation(origin.lngLat) || 0;
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 0, 1), p = new THREE.Vector3(), s = new THREE.Vector3();
  for (const set of sets) {
    set.trees.forEach((t, i) => {
      t.z = ((map.queryTerrainElevation(t.lngLat) || 0) - base) * u;
      t.sh = t.h * k * set.size; t.sd = t.d * k * set.size;
      q.setFromAxisAngle(up, (i * 2.4) % (Math.PI * 2));
      M.compose(p.set(t.x, t.y, t.z), q, s.set(t.sd * u, t.sd * u, t.sh * u));
      set.trunk.setMatrixAt(i, M); set.crown.setMatrixAt(i, M);
    });
    set.trunk.instanceMatrix.needsUpdate = set.crown.instanceMatrix.needsUpdate = true;
  }
  placedAt = k;
  map.triggerRepaint();
}
let placedAt = 1;

function clear() {
  for (const set of sets) for (const m of [set.trunk, set.crown]) { m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); m.dispose(); }
  sets = [];
}
// שכבות הדו-ממד של שכבה שמוצגת כדגמים מוסתרות (תוויות נשארות)
function hide2d(key, on) {
  const L = ctx.cache.get(key);
  (L?.ids || []).filter((id) => /-(pt|cl|cn)$/.test(id)).forEach((id) => ctx.map.getLayer(id) && ctx.map.setLayoutProperty(id, 'visibility', on ? 'none' : 'visible'));
}

const wanted = () => (ctx.getMode() !== '3d' ? [] : [...ctx.mounted].map((key) => ({ key, L: ctx.cache.get(key), cfg: ctx.allLayers.find((l) => ctx.layerKey(l) === key) }))
  .filter((w) => w.cfg && w.L?.ids && w.L.geojson && symbolOf(w.cfg, w.L) !== 'off'));

async function rebuild() {
  const my = ++gen;
  const want = wanted();
  [...ctx.mounted].forEach((key) => hide2d(key, false));
  if (!want.length) { clear(); origin = null; if (ctx.map.getLayer(LAYER_ID)) ctx.map.removeLayer(LAYER_ID); return; }
  THREE ||= await import('../vendor/three.module.min.js');
  if (my !== gen) return;
  clear();
  if (!ctx.map.getLayer(LAYER_ID)) ctx.map.addLayer((layer = makeLayer()));
  const c = ctx.map.getCenter();
  const o = maplibregl.MercatorCoordinate.fromLngLat(c);
  origin = { x: o.x, y: o.y, lngLat: [c.lng, c.lat], unit: o.meterInMercatorCoordinateUnits() };
  for (const { key, L, cfg } of want) {
    const mode = symbolOf(cfg, L), o2 = L.opts || {};
    const byShape = new Map();
    for (const f of L.geojson.features) {
      const g = f.geometry; if (!g) continue;
      const [lng, lat] = g.type === 'MultiPoint' ? g.coordinates[0] : g.coordinates;
      const m = maplibregl.MercatorCoordinate.fromLngLat([lng, lat]);
      const t = treeOf(f.properties || {}, mode, cfg);
      Object.assign(t, { x: m.x - origin.x, y: m.y - origin.y, lngLat: [lng, lat], f });
      // צביעה לפי שדה (מתפריט השכבה) גוברת על צבע המין
      if (o2.mode === 'field' && o2.field) t.color = ctx.colorFor(key, f.properties) || t.color;
      else if (o2.color && o2.color !== L.base) t.color = o2.color;
      else if (mode === 'ball' || mode === 'column') t.color = L.base;
      if (!byShape.has(t.shape)) byShape.set(t.shape, []);
      byShape.get(t.shape).push(t);
    }
    for (const [shape, trees] of byShape) {
      const g = geometries(shape);
      const mk = (geo) => { const m = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ flatShading: shape !== 'ball' && shape !== 'column', transparent: (o2.opacity ?? 1) < 1, opacity: o2.opacity ?? 1 }), trees.length); m.frustumCulled = false; return m; };
      const trunk = mk(g.trunk), crown = mk(g.crown);
      const col = new THREE.Color();
      trees.forEach((t, i) => {
        trunk.setColorAt(i, col.set(shape === 'ball' || shape === 'column' ? '#4a5a60' : '#7a5a3c'));
        crown.setColorAt(i, col.set(t.color).offsetHSL(0, 0, ((i * 37) % 11 - 5) * 0.008)); // גיוון קל בין עצים
      });
      layer.scene.add(trunk, crown);
      sets.push({ key, trees, trunk, crown, size: o2.size || 1 });
    }
    hide2d(key, true);
  }
  place();
}

let timer;
export function syncTrees() { clearTimeout(timer); timer = setTimeout(() => rebuild().catch((e) => console.warn('trees', e)), 60); }

// איתור עץ בלחיצה: מטילים את הגזע-צמרת של כל עץ למסך
export function pickTree(point) {
  if (!sets.length || !last) return null;
  const { clientWidth: W, clientHeight: H } = ctx.map.getCanvas();
  const v = new THREE.Vector4();
  const proj = (x, y, z) => { v.set(x, y, z, 1).applyMatrix4(last.m); return v.w > 0 ? [(v.x / v.w + 1) / 2 * W, (1 - v.y / v.w) / 2 * H, v.w] : null; };
  let best = null;
  for (const set of sets) {
    if (ctx.cache.get(set.key)?.popup === false) continue;
    for (const t of set.trees) {
      const x = origin.x + t.x, y = origin.y + t.y, z = last.z + t.z, u = origin.unit;
      const a = proj(x, y, z), b = proj(x, y, z + t.sh * u * 0.75);
      if (!a || !b) continue;
      const r = Math.max(6, Math.hypot(...(proj(x + t.sd * u / 2, y, z) || a).slice(0, 2).map((n, i) => n - a[i])));
      // מרחק מהקטע בסיס–צמרת
      const dx = b[0] - a[0], dy = b[1] - a[1], k = Math.max(0, Math.min(1, ((point.x - a[0]) * dx + (point.y - a[1]) * dy) / (dx * dx + dy * dy || 1)));
      const d = Math.hypot(point.x - a[0] - k * dx, point.y - a[1] - k * dy);
      if (d <= r && (!best || a[2] < best.depth)) best = { key: set.key, feature: t.f, depth: a[2] };
    }
  }
  return best;
}
// למבחנים: מיקום המסך של בסיס העץ הראשון
export function debugTree(i = 0) {
  const t = sets[0]?.trees[i]; if (!t || !last) return null;
  const v = new THREE.Vector4(origin.x + t.x, origin.y + t.y, last.z + t.z, 1).applyMatrix4(last.m);
  const c = ctx.map.getCanvas(), p = ctx.map.project(t.lngLat);
  return { mine: [(v.x / v.w + 1) / 2 * c.clientWidth, (1 - v.y / v.w) / 2 * c.clientHeight], map: [p.x, p.y], count: sets.reduce((n, s) => n + s.trees.length, 0), shapes: sets.map((s) => `${s.crown.geometry.attributes.position.count}:${s.trees.length}`) };
}

export function initTrees(c) {
  ctx = c;
  // הגבהים מגיעים בהדרגה עם אריחי השטח: מציבים מחדש כשהמפה נרגעת
  let at = '';
  ctx.map.on('idle', () => {
    if (!sets.length) return;
    const sig = `${ctx.map.getZoom().toFixed(1)}|${ctx.map.getCenter().toArray().map((v) => v.toFixed(3))}|${ctx.map.getTerrain()?.exaggeration}`;
    if (sig !== at) { at = sig; place(); }
  });
}
