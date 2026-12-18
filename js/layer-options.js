// תפריט אפשרויות לשכבה: שקיפות, צבע, תוויות, פופאפ, זום לשכבה והצגה כטבלה.
// נבנה בפעם הראשונה שפותחים את התפריט של שכבה דולקת.
import { makeSymbol, nameFieldOf } from './style.js';

function row(label, control) {
  const r = document.createElement('div');
  r.className = 'opt-row';
  const l = document.createElement('label');
  l.textContent = label;
  r.append(l, control);
  return r;
}

export function buildLayerOptions(box, layer, cfg, category, { showTable, zoomTo }) {
  const isFeature = layer.type === 'feature';

  // שקיפות (0 = שקוף לגמרי, 100 = אטום)
  const op = document.createElement('input');
  op.type = 'range'; op.min = 0; op.max = 100; op.value = Math.round((layer.opacity ?? 1) * 100);
  op.addEventListener('input', () => { layer.opacity = op.value / 100; });
  box.appendChild(row('שקיפות', op));

  if (isFeature) {
    // צבע: רק לשכבה עם סמל אחד. שכבה עם כמה סמלים שומרת על הסימבולוגיה המקורית שלה.
    const simple = layer.renderer?.type === 'simple' && layer.geometryType;
    const color = document.createElement('input');
    color.type = 'color';
    color.value = cfg.color || category?.color || '#0e6b87';
    color.disabled = !simple || cfg.style === 'keep';
    color.title = color.disabled ? 'לשכבה זו סימבולוגיה מקורית עם כמה סמלים' : '';
    color.addEventListener('input', () => {
      const build = (flat) => ({ type: 'simple', symbol: makeSymbol(layer.geometryType, color.value, { flat }) });
      layer.__build = layer.geometryType === 'polyline' ? build : null;
      layer.renderer = build(document.body.dataset.mode === '3d');
    });
    box.appendChild(row('צבע', color));

    // תוויות: אם אין לשכבה הגדרת תוויות, מציגים את שדה השם
    const lab = document.createElement('input');
    lab.type = 'checkbox';
    lab.checked = !!layer.labelsVisible && !!layer.labelingInfo?.length;
    lab.addEventListener('change', () => {
      if (lab.checked && !layer.labelingInfo?.length) {
        const f = nameFieldOf(layer);
        if (f) layer.labelingInfo = [{
          labelExpressionInfo: { expression: `$feature["${f.name}"]` },
          symbol: { type: 'text', color: '#14262e', haloColor: [255, 255, 255, 0.95], haloSize: 1.6, font: { family: 'Noto Sans', size: 11, weight: 'bold' } },
        }];
      }
      layer.labelsVisible = lab.checked;
    });
    box.appendChild(row('תוויות', lab));

    const pop = document.createElement('input');
    pop.type = 'checkbox';
    pop.checked = layer.popupEnabled !== false;
    pop.addEventListener('change', () => { layer.popupEnabled = pop.checked; });
    box.appendChild(row('חלונית מידע', pop));
  }

  const btns = document.createElement('div');
  btns.className = 'opt-btns';
  const mk = (text, fn) => {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = text;
    b.addEventListener('click', fn);
    return b;
  };
  btns.appendChild(mk('התמקד בשכבה', () => zoomTo(layer)));
  if (isFeature) btns.appendChild(mk('הצג כטבלה', () => showTable(layer)));
  box.appendChild(btns);
}
