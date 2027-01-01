// תמונות האריחים של "מפות מוכנות": לוחץ על כל מפה ומצלם אותה. assets/maps/<קטגוריה>.jpg
// הרצה: python3 -m http.server 8766, ואז node tools/map-tiles.js [gardens park ...]
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const OUT = path.join(__dirname, '..', 'assets', 'maps');
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const all = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'config', 'layers.json'))).categories.map((c) => c.id);
  const todo = process.argv.length > 2 ? process.argv.slice(2) : all;
  const br = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const one = async (id) => {
    const p = await (await br.newContext({ viewport: { width: 900, height: 600 } })).newPage();
    await p.addInitScript(() => localStorage.setItem('rh.consent', 'no'));
    await p.goto('http://localhost:8766/map.html');
    await p.waitForFunction(() => window.__rh?.ctx?.allLayers, null, { timeout: 60000 });
    await p.evaluate((c) => document.querySelector(`.map-tile[data-cat="${c}"]`).click(), id);
    await p.waitForTimeout(22000);
    // רק המפה, בלי הפאנלים שמעליה
    await p.addStyleTag({ content: 'body > *:not(main), .maplibregl-control-container { visibility: hidden !important } .maplibregl-canvas-container { visibility: visible !important; position: fixed; inset: 0; z-index: 9999 }' });
    await p.evaluate(() => document.querySelectorAll('.maplibregl-canvas').forEach((c) => { c.style.visibility = 'visible'; }));
    const box = await p.locator('.maplibregl-canvas').first().boundingBox(), w = Math.min(box.width, 620), h = w * 0.56;
    await p.screenshot({ path: path.join(OUT, `${id}.png`), clip: { x: box.x + (box.width - w) / 2, y: box.y + (box.height - h) / 2, width: w, height: h } });
    console.log(id); await p.context().close();
  };
  for (let i = 0; i < todo.length; i += 3) await Promise.all(todo.slice(i, i + 3).map((id) => one(id).catch((e) => console.log(id, 'FAIL', e.message.split('\n')[0]))));
  await br.close();
})();
