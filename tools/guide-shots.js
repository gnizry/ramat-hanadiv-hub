// צילומי המסך של המדריך למשתמש, בשלוש שפות: node tools/guide-shots.js [he en ar]
// צילום אחד בלבד: ONLY=3d node tools/guide-shots.js
// לפני ההרצה מפעילים שרת מקומי: python3 -m http.server 8766
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const OUT = path.join(__dirname, '..', 'assets', 'guide');
// שמות כפתורים בממשק, לפי שפה (כמו ב-js/i18n-dict.js)
const UI = { he: { gardens: 'גני הזיכרון', print: 'הדפסה' }, en: { gardens: 'Memorial Gardens', print: 'Print' }, ar: { gardens: 'حدائق الذكرى', print: 'طباعة' } };

(async () => {
  const br = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const langs = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(UI);
  for (const lang of langs) {
    const dir = lang === 'he' ? OUT : path.join(OUT, lang);
    fs.mkdirSync(dir, { recursive: true });
    const url = `http://localhost:8766/map.html?lang=${lang}`;
    const wait = (p, ms) => p.waitForTimeout(ms);
    const open = async (opts) => {
      const p = await (await br.newContext(opts)).newPage();
      p.on('pageerror', (e) => console.log(lang, 'page error:', e.message));
      await p.addInitScript(() => localStorage.setItem('rh.consent', 'no')); // בלי סרגל העוגיות בצילומים
      await p.goto(url);
      await p.waitForFunction(() => window.__rh?.ctx?.allLayers, null, { timeout: 60000 });
      await wait(p, 6000);
      return p;
    };
    const desktop = () => open({ viewport: { width: 1200, height: 750 } });
    const turnOn = (p, title) => p.evaluate(async (t) => { const x = window.__rh.ctx; await x.turnOn(x.allLayers.find((l) => l.title === t)); }, title);
    const shot = async (p, name, ms = 4000) => { await wait(p, ms); await p.screenshot({ path: path.join(dir, `${name}.jpg`), type: 'jpeg', quality: 82 }); console.log(lang, name); };
    const step = async (name, fn) => { if (process.env.ONLY && process.env.ONLY !== name) return; let p; try { p = await desktop(); await fn(p); } catch (e) { console.log(lang, 'FAIL', name, e.message.split('\n')[0]); } await p?.context().close(); };

    await step('layers', async (p) => { await turnOn(p, 'שבילי טיול מסומנים'); await wait(p, 5000); await p.locator('[data-tab=on]').click(); await p.locator('.more-btn:visible').first().click(); await shot(p, 'layers', 3000); });
    await step('tools', async (p) => { await turnOn(p, 'שבילי טיול מסומנים'); await p.locator('#tools-btn').click(); await shot(p, 'tools', 10000); });
    await step('options', async (p) => {
      await turnOn(p, 'שבילי טיול מסומנים'); await wait(p, 2000);
      await p.locator('[data-tab=on]').click(); await p.locator('.more-btn:visible').first().click();
      await p.locator('.opts-btn:visible').first().click(); await shot(p, 'options');
    });
    await step('popup', async (p) => {
      const title = 'אתרים היסטוריים וארכיאולוגיים';
      await turnOn(p, title); await wait(p, 4000);
      const aim = () => p.evaluate((t) => {
        const { map, ctx } = window.__rh, l = ctx.allLayers.find((i) => i.title === t);
        const all = ctx.cache.get(ctx.layerKey(l)).geojson.features;
        const f = all.find((i) => /מצבת זכרון/.test(JSON.stringify(i.properties))) || all[0];
        let c = f.geometry.coordinates; while (Array.isArray(c[0])) c = c[0];
        map.jumpTo({ center: c, zoom: 17, pitch: 0 });
        const q = map.project(c), r = map.getCanvas().getBoundingClientRect();
        return [r.x + q.x, r.y + q.y];
      }, title);
      await aim(); await wait(p, 6000);
      const [x, y] = await aim(); await wait(p, 1500); // פעם שנייה, אחרי שהגובה נטען
      await p.mouse.click(x, y - 12); await shot(p, 'popup');
    });
    await step('related', async (p) => { // חלון עם טבלאות מקושרות: תחנת ניטור פנולוגי
      const title = 'ניטור פנולוגי';
      await turnOn(p, title); await wait(p, 4000);
      const aim = () => p.evaluate((t) => {
        const { map, ctx } = window.__rh, l = ctx.allLayers.find((i) => i.title === t);
        const c = ctx.cache.get(ctx.layerKey(l)).geojson.features.find((i) => i.properties.PhenologyPointID === 3).geometry.coordinates;
        map.jumpTo({ center: c, zoom: 16.5, pitch: 0 });
        const q = map.project(c), r = map.getCanvas().getBoundingClientRect();
        return [r.x + q.x, r.y + q.y];
      }, title);
      await aim(); await wait(p, 5000);
      const [x, y] = await aim(); await wait(p, 1500);
      await p.mouse.click(x, y); await p.waitForSelector('.ov-stage', { timeout: 20000 }); await shot(p, 'related', 1500);
    });
    await step('layer-card', async (p) => { // כרטיס המידע של שכבה: מבט על
      await p.evaluate(async (t) => {
        const { showLayerInfo } = await import('./js/layer-info.js'), { ctx } = window.__rh;
        showLayerInfo(ctx, ctx.allLayers.find((i) => i.title === t));
      }, 'ניטור פנולוגי');
      await p.waitForSelector('.li-dialog .ov-stage', { timeout: 30000 });
      await p.locator('.li-dialog .ov-nav button').nth(4).click(); await shot(p, 'layer-card', 800);
    });
    await step('3d', async (p) => {
      await p.locator('button[data-tab=maps]').click(); await p.locator('.map-tile[data-cat=gardens]').click(); // המבט של המפה המוכנה עצמה
      await shot(p, '3d', 20000);
    });
    await step('maps', async (p) => { await shot(p, 'maps', 12000); }); // הפאנל כמו בביקור הראשון
    await step('place', async (p) => { // כרטיס תחנה בניטור פנולוגי
      await p.goto(`http://localhost:8766/monitor.html?m=phenology&lang=${lang}#view=map`);
      await p.locator('.pm-station').nth(3).click({ timeout: 30000 }); await p.waitForSelector('.pc:not([hidden])'); await p.locator('.pc').scrollIntoViewIfNeeded(); await shot(p, 'place', 3000);
    });
    await step('irrigation', async (p) => {
      await p.goto(`http://localhost:8766/irrigation.html?lang=${lang}#tab=fault&closed=10071`); await p.reload();
      await p.waitForFunction(() => window.__ir?.map?.loaded(), null, { timeout: 60000 }); await shot(p, 'irrigation', 3000);
      // אותו כלי במצב תרשים: מי משקה את המדשאות
      await p.goto(`http://localhost:8766/irrigation.html?lang=${lang}#tab=areas&view=chart&types=${encodeURIComponent('מדשאות')}`); await p.reload(); await p.waitForSelector('.ir-chart svg', { timeout: 60000 }); await shot(p, 'irrigation-chart', 1500);
    });
    await step('profile', async (p) => {
      await p.locator('#tools-btn').click(); await p.locator('[data-ms="profile"]').click(); await wait(p, 1000);
      await p.mouse.click(300, 500); await p.mouse.click(420, 380); await p.mouse.dblclick(520, 330); await shot(p, 'profile', 7000);
    });
    await step('print', async (p) => { await p.getByRole('button', { name: UI[lang].print }).first().click(); await shot(p, 'print', 5000); });
    if (!process.env.ONLY || process.env.ONLY === 'phone') try {
      const m = await open({ viewport: { width: 390, height: 780 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
      await shot(m, 'phone', 2000);
    } catch (e) { console.log(lang, 'FAIL phone', e.message.split('\n')[0]); }
  }
  await br.close();
})();
