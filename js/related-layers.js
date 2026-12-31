// שכבות קשורות לכרטיס השכבה: מה כדאי לראות יחד איתה.
// הקשר נלקח ממה שכבר מוגדר ב-config/layers.json: קבוצות (groups), מפות נושאיות (maps), ושכבות מאותו פריט.
import { layerKey } from './config.js';
import { t } from './i18n.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const MAX = 6;

// [{ cfg, why }] לפי חוזק הקשר: אותה קבוצה, אותה מפה מוכנה, אותו פריט
export function findRelated(cfg, categories, allLayers) {
  const out = [], seen = new Set([layerKey(cfg)]);
  const add = (title, why) => {
    const l = typeof title === 'string' ? allLayers.find((x) => x.title === title) : title;
    if (!l || seen.has(layerKey(l)) || l.alwaysOn) return;
    seen.add(layerKey(l)); out.push({ cfg: l, why });
  };
  categories.forEach((c) => (c.groups || []).filter((g) => g.layers.includes(cfg.title)).forEach((g) => g.layers.forEach((x) => add(x, g.title))));
  categories.forEach((c) => (c.maps || []).filter((m) => m.map.includes(cfg.title)).forEach((m) => m.map.forEach((x) => add(x, m.title))));
  if (cfg.itemId) allLayers.filter((l) => l.itemId === cfg.itemId).forEach((l) => add(l, cfg.category?.title || ''));
  return out.slice(0, MAX);
}

const state = (on) => `<span>${t(on ? 'מוצגת במפה' : 'הצגה במפה')}</span>`;
export function relatedHtml(ctx, list) {
  if (!list.length) return '';
  return `<section class="li-rel"><header><h3>${t('שכבות קשורות')}</h3><button type="button" data-rel-all>${t('הצגת כולן יחד')}</button></header>
    <ul>${list.map(({ cfg, why }, i) => `<li><i style="background:${esc(cfg.color || '#7fa3ae')}"></i>
      <button type="button" class="li-rel__name" data-rel-card="${i}" title="${t('לכרטיס השכבה')}"><b>${esc(t(cfg.title))}</b>${why ? `<small>${esc(t(why))}</small>` : ''}</button>
      <button type="button" class="li-rel__on" data-rel-on="${i}" aria-pressed="${ctx.isOn(cfg)}">${state(ctx.isOn(cfg))}</button></li>`).join('')}</ul></section>`;
}

// לחיצות: הדלקה וכיבוי של שכבה, מעבר לכרטיס שלה, והדלקת כולן עם השכבה הנוכחית
export function bindRelated(root, ctx, cfg, list, { openCard, close }) {
  const box = root.querySelector('.li-rel'); if (!box) return;
  box.addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.relCard) return openCard(list[b.dataset.relCard].cfg);
    if (b.dataset.relOn) {
      const l = list[b.dataset.relOn].cfg, on = !ctx.isOn(l);
      b.setAttribute('aria-pressed', String(on)); b.innerHTML = state(on);
      await (on ? ctx.turnOn(l) : ctx.turnOff(l));
      if (on && !ctx.isOn(l)) { b.setAttribute('aria-pressed', 'false'); b.innerHTML = state(false); } // השכבה לא נטענה
      return;
    }
    close();
    ctx.sidebar.showTab('on');
    await Promise.all([cfg, ...list.map((x) => x.cfg)].map((l) => ctx.turnOn(l)));
    ctx.zoomToLayer?.(cfg);
  });
}
