// טעינת קבצי ההגדרות. הנתיבים יחסיים, כדי שהאתר יעבוד מכל תיקייה או דומיין.
async function loadJSON(path) {
  const res = await fetch(path, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`Failed to load ${path}: ${res.status}`);
  return res.json();
}

export async function loadConfig() {
  const [site, layers] = await Promise.all([
    loadJSON('config/site.json'),
    loadJSON('config/layers.json'),
  ]);
  return { site, categories: layers.categories };
}

// מפתח ייחודי לשכבה: מזהה הפריט, ואם צוין גם מזהה השכבה בשירות
// אם יש id מפורש משתמשים בו (חובה כששתי שכבות חולקות אותו פריט)
export const layerKey = (l) => l.id || (l.layerId != null ? `${l.itemId}:${l.layerId}` : l.itemId);

// "מפה מוכנה" של קטגוריה – אותה הגדרה לכרטיסים בדף הבית ולכפתורים באטלס:
// שכבות הבסיס (שמות מקומות, גבול) ועוד שלוש השכבות הראשונות; בקטגוריה עם preset (חירום) – כל שכבותיה והנלוות
export function presetLayers(cat, categories) {
  const all = categories.flatMap((c) => c.layers);
  const base = all.filter((l) => l.visible && !l.alwaysOn);
  const own = cat.preset
    ? [...cat.layers, ...all.filter((l) => cat.preset.layers.includes(l.itemId))]
    : cat.layers.slice(0, cat.id === 'imagery' ? 1 : 3); // תצלומי אוויר הם בלעדיים, לכן רק הראשון
  return [...new Set([...base, ...own])];
}
