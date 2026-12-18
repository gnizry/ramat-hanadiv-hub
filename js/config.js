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
