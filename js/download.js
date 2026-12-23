// קישורי הורדה דרך ArcGIS Hub Downloads API v1 (השכבה חייבת להיות ציבורית עם ייצוא מופעל).
// redirect=true: הדפדפן ממתין לקובץ ומתחיל הורדה. layers = מספר השכבה בתוך השירות.
export const FORMATS = [
  { id: 'csv', label: 'CSV' },
  { id: 'geojson', label: 'GeoJSON' },
  { id: 'shapefile', label: 'Shapefile' },
  { id: 'kml', label: 'KML' },
  { id: 'excel', label: 'Excel' },
  { id: 'filegdb', label: 'File Geodatabase' },
];

export function downloadUrl(layer, format) {
  const id = layer.itemId;
  const layers = layer.layerId != null ? `&layers=${layer.layerId}` : '';
  return `https://hub.arcgis.com/api/download/v1/items/${id}/${format}?redirect=true${layers}`;
}

// Hub דורש מספר שכבה. כשבקונפיג אין layerId, מוצאים את השכבה הראשונה של השירות (ושומרים בזיכרון).
const cache = new Map();
export function resolveLayerId(layer, portalUrl) {
  if (layer.layerId != null) return Promise.resolve(layer.layerId);
  if (!cache.has(layer.itemId)) {
    cache.set(layer.itemId, (async () => {
      try {
        const item = await (await fetch(`${portalUrl}/sharing/rest/content/items/${layer.itemId}?f=json`)).json();
        const svc = await (await fetch(`${item.url}?f=json`)).json();
        return (svc.layers && svc.layers[0] ? svc.layers[0].id : 0);
      } catch { return null; }
    })());
  }
  return cache.get(layer.itemId);
}

// פרטי השירות של שכבה: כתובת, האם מופעל יצוא (Extract) וכמה שכבות וטבלאות יש בו
const services = new Map();
export function serviceInfo(layer, portalUrl) {
  if (!services.has(layer.itemId)) {
    services.set(layer.itemId, (async () => {
      const item = await (await fetch(`${portalUrl}/sharing/rest/content/items/${layer.itemId}?f=json`)).json();
      if (!/FeatureServer/i.test(item.url || '')) return null;
      const url = item.url.replace(/\/+$/, '').replace(/\/\d+$/, '');
      const s = await (await fetch(`${url}?f=json`)).json();
      return { url, extract: /Extract/i.test(s.capabilities || ''), parts: (s.layers?.length || 0) + (s.tables?.length || 0) };
    })().catch(() => null));
  }
  return services.get(layer.itemId);
}

// כפתור Excel שנבנה בדפדפן (כל השכבות והטבלאות של השירות), עם דיווח התקדמות ואפשרות לנסות שוב
export function workbookButton(url, label, fileName) {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'btn-dl btn-dl--xlsx'; b.textContent = label;
  b.addEventListener('click', async () => {
    b.disabled = true;
    try {
      const { buildWorkbook } = await import('./xlsx-export.js');
      const blob = await buildWorkbook(url, (t) => { b.textContent = `מכין… ${t}`; });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `${fileName.replace(/[\\/:*?"<>|]/g, ' ')}.xlsx`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      b.textContent = label;
    } catch (e) { console.warn(e); b.textContent = 'ההורדה נכשלה – לנסות שוב'; }
    b.disabled = false;
  });
  return b;
}

// DWG / DXF: נבנים בדפדפן מהשאילתה של השירות (רשת ישראל החדשה)
function cadButton(serviceUrl, layer, format) {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'btn-dl'; b.textContent = format.toUpperCase();
  b.addEventListener('click', async () => {
    b.disabled = true; b.textContent = 'מכין…';
    try {
      const meta = await (await fetch(`${serviceUrl}?f=json`)).json();
      const lid = layer.layerId ?? meta.layers?.[0]?.id ?? 0, features = [];
      for (let off = 0; ;) {
        const q = new URLSearchParams({ where: layer.where || '1=1', outFields: '*', outSR: '4326', f: 'geojson', resultOffset: off, resultRecordCount: 2000 });
        const page = await (await fetch(`${serviceUrl}/${lid}/query?${q}`)).json();
        if (!page.features) throw new Error('query');
        features.push(...page.features); off += page.features.length;
        if (!page.features.length || !(page.properties?.exceededTransferLimit || page.exceededTransferLimit)) break;
      }
      const { downloadDrawing } = await import('./cad.js');
      await downloadDrawing([{ name: layer.title, color: layer.color, features }], format, layer.title);
      b.textContent = format.toUpperCase();
    } catch (e) { console.warn(e); b.textContent = `${format.toUpperCase()} – נכשל, לנסות שוב`; }
    b.disabled = false;
  });
  return b;
}

// מתאים את כפתורי ההורדה לשירות: בלי יצוא – מסירים את מה שה-Hub לא יכול להפיק; כמה שכבות/טבלאות – מוסיפים Excel של הכול
export async function adaptButtons(box, layer, portalUrl) {
  const s = await serviceInfo(layer, portalUrl);
  if (!s) return;
  const ref = box.querySelector('.btn-dl--ghost');
  ['dwg', 'dxf'].forEach((f) => box.insertBefore(cadButton(s.url, layer, f), ref));
  if (!s.extract) box.querySelectorAll('[data-format="excel"], [data-format="filegdb"]').forEach((a) => a.remove());
  if (s.parts > 1 || !s.extract) box.insertBefore(workbookButton(s.url, s.parts > 1 ? 'Excel – כל השכבות והטבלאות' : 'Excel', layer.title), box.querySelector('.btn-dl--ghost'));
}

// כתובות ה-REST למפתחים. לשכבת ישויות: כתובת השכבה ודוגמת שאילתה ב-GeoJSON; לשירות מפה/אריחים: כתובת השירות בלבד
export async function serviceLinks(layer, portalUrl) {
  const item = await (await fetch(`${portalUrl}/sharing/rest/content/items/${layer.itemId}?f=json`)).json();
  if (!item.url) return [];
  let url = item.url.replace(/\/+$/, '');
  if (!/FeatureServer/i.test(url)) return [['כתובת השירות', url]];
  const tail = url.match(/\/(\d+)$/);
  if (tail) url = url.slice(0, -tail[0].length);
  const id = layer.layerId ?? (tail ? +tail[1] : await resolveLayerId(layer, portalUrl));
  return [['שכבה ב-REST', `${url}/${id}`], ['שאילתת GeoJSON', `${url}/${id}/query?where=1%3D1&outFields=*&f=geojson`]];
}
