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
export const layerKey = (l) => (l.layerId != null ? `${l.itemId}:${l.layerId}` : l.itemId);
