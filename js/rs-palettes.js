// פלטות צבעים למדדי הלוויין: תבניות מקובלות (viridis, ‏ColorBrewer ואחרות), היפוך, מספר דרגות וצבעים אישיים.
import { t } from './i18n.js';

const GROUPS = {
  'מדעיות (קריאות גם לעיוורי צבעים)': {
    viridis: ['Viridis', '440154,482878,3e4989,31688e,26828e,1f9e89,35b779,6ece58,b5de2b,fde725'],
    magma: ['Magma', '000004,180f3d,440f76,721f81,9e2f7f,cd4071,f1605d,fd9668,feca8d,fcfdbf'],
    inferno: ['Inferno', '000004,1b0c41,4a0c6b,781c6d,a52c60,cf4446,ed6925,fb9b06,f7d13d,fcffa4'],
    plasma: ['Plasma', '0d0887,46039f,7201a8,9c179e,bd3786,d8576b,ed7953,fb9f3a,fdca26,f0f921'],
    cividis: ['Cividis', '00224e,123570,3b496c,575d6d,707173,8a8678,a59c74,c3b369,e1cc55,fee838'],
    turbo: ['Turbo', '30123b,4662d7,36aaf9,1ae4b6,72fe5e,c7ef34,faba39,f66b19,ca2a04,7a0403'],
  },
  'רציפות (ColorBrewer)': {
    greens: ['Greens', 'f7fcf5,e5f5e0,c7e9c0,a1d99b,74c476,41ab5d,238b45,006d2c,00441b'],
    ylgn: ['YlGn', 'ffffe5,f7fcb9,d9f0a3,addd8e,78c679,41ab5d,238443,006837,004529'],
    ylorbr: ['YlOrBr', 'ffffe5,fff7bc,fee391,fec44f,fe9929,ec7014,cc4c02,993404,662506'],
    ylorrd: ['YlOrRd', 'ffffcc,ffeda0,fed976,feb24c,fd8d3c,fc4e2a,e31a1c,bd0026,800026'],
    blues: ['Blues', 'f7fbff,deebf7,c6dbef,9ecae1,6baed6,4292c6,2171b5,08519c,08306b'],
    ylgnbu: ['YlGnBu', 'ffffd9,edf8b1,c7e9b4,7fcdbb,41b6c4,1d91c0,225ea8,253494,081d58'],
    purples: ['Purples', 'fcfbfd,efedf5,dadaeb,bcbddc,9e9ac8,807dba,6a51a3,54278f,3f007d'],
    greys: ['Greys', 'ffffff,f0f0f0,d9d9d9,bdbdbd,969696,737373,525252,252525,000000'],
  },
  'דו־כיווניות (לשינויים)': {
    rdylgn: ['RdYlGn', 'a50026,d73027,f46d43,fdae61,fee08b,ffffbf,d9ef8b,a6d96a,66bd63,1a9850,006837'],
    rdbu: ['RdBu', '67001f,b2182b,d6604d,f4a582,fddbc7,f7f7f7,d1e5f0,92c5de,4393c3,2166ac,053061'],
    brbg: ['BrBG', '543005,8c510a,bf812d,dfc27d,f6e8c3,f5f5f5,c7eae5,80cdc1,35978f,01665e,003c30'],
    piyg: ['PiYG', '8e0152,c51b7d,de77ae,f1b6da,fde0ef,f7f7f7,e6f5d0,b8e186,7fbc41,4d9221,276419'],
    puor: ['PuOr', '7f3b08,b35806,e08214,fdb863,fee0b6,f7f7f7,d8daeb,b2abd2,8073ac,542788,2d004b'],
    spectral: ['Spectral', '9e0142,d53e4f,f46d43,fdae61,fee08b,ffffbf,e6f598,abdda4,66c2a5,3288bd,5e4fa2'],
    rdylbu: ['RdYlBu', 'a50026,d73027,f46d43,fdae61,fee090,ffffbf,e0f3f8,abd9e9,74add1,4575b4,313695'],
  },
  'נוף וטבע': {
    ndvi: ['NDVI', 'a52a2a,c7925a,e8d98a,b6d26a,6fae44,2e8b37,0b5d26'],
    terrain: ['Terrain', '2e8b57,8fbc5a,d9d78a,c8a15a,9c6b3f,8a6a5c,f2f0ee'],
    earth: ['Earth', '3b2f2f,7b5a3c,b08a55,d8c58c,9fbf6a,4f8f4a,1f5c4a'],
    ocean: ['Ocean', 'e8f6f3,b2e2e2,66c2c6,2c9fb8,1f78a8,17538c,0b2f66'],
    fire: ['Fire', 'ffffe0,ffd166,f8961e,f3722c,d62828,8b0000,2b0000'],
  },
};
const hex = (h) => [0, 2, 4].map((i) => parseInt(h.replace('#', '').slice(i, i + 2), 16));
const listOf = (id, custom) => {
  if (id === 'custom') return custom.map(hex);
  for (const g of Object.values(GROUPS)) if (g[id]) return g[id][1].split(',').map(hex);
  return null;
};

// פונקציה ערך -> צבע על טווח, לפי רשימת צבעים; steps>0 = חלוקה לדרגות
export function rampOf(colors, [lo, hi], { reverse = false, steps = 0 } = {}) {
  const list = reverse ? [...colors].reverse() : colors;
  return (v) => {
    let k = Math.max(0, Math.min(1, (v - lo) / (hi - lo || 1)));
    if (steps > 1) k = Math.min(steps - 1, Math.floor(k * steps)) / (steps - 1);
    const p = k * (list.length - 1), i = Math.min(list.length - 2, Math.floor(p)), f = p - i;
    return list[i].map((c, j) => c + (list[i + 1][j] - c) * f);
  };
}

// בחירת הפלטה (נשמרת בדפדפן). get(range) מחזיר פונקציית צבע, או null כשנבחרה ברירת המחדל של המדד
export function paletteControl(onChange) {
  const state = { id: 'default', reverse: false, steps: 0, custom: ['#8c510a', '#f6e8c3', '#01665e'] };
  try { Object.assign(state, JSON.parse(localStorage.getItem('rh.rsPalette') || '{}')); } catch {}
  const el = document.createElement('details'); el.className = 'an-d rs-pal';
  el.innerHTML = `<summary>${t('צבעים')}</summary>
    <label class="an-l">${t('פלטת צבעים')}<select data-pal><option value="default">${t('ברירת המחדל של המדד')}</option>
    ${Object.entries(GROUPS).map(([g, list]) => `<optgroup label="${t(g)}">${Object.entries(list).map(([k, [n]]) => `<option value="${k}" data-i18n-skip>${n}</option>`).join('')}</optgroup>`).join('')}
    <option value="custom">${t('צבעים משלי')}</option></select></label>
    <div class="rs-ramp" data-swatch dir="ltr"></div>
    <div class="rs-custom-col" data-custom-col>${[0, 1, 2].map((i) => `<input type="color" data-col="${i}" aria-label="${t('צבע')} ${i + 1}">`).join('')}</div>
    <label class="rs-check"><input type="checkbox" data-rev> ${t('היפוך הסדר')}</label>
    <label class="an-l">${t('דרגות צבע')}<select data-steps><option value="0">${t('רציף')}</option>${[3, 5, 7, 9].map((n) => `<option value="${n}">${n}</option>`).join('')}</select></label>`;
  const q = (s) => el.querySelector(s);
  const sync = () => {
    q('[data-pal]').value = state.id; q('[data-rev]').checked = state.reverse; q('[data-steps]').value = state.steps;
    el.querySelectorAll('[data-col]').forEach((i) => { i.value = state.custom[+i.dataset.col]; });
    q('[data-custom-col]').hidden = state.id !== 'custom';
    const colors = listOf(state.id, state.custom);
    q('[data-swatch]').hidden = !colors;
    if (colors) {
      const f = rampOf(colors, [0, 1], state);
      q('[data-swatch]').style.background = `linear-gradient(to right,${Array.from({ length: 36 }, (_, i) => `rgb(${f(i / 35).map(Math.round).join(',')}) ${(i / 36) * 100}% ${((i + 1) / 36) * 100}%`).join(',')})`;
    }
  };
  const changed = () => { try { localStorage.setItem('rh.rsPalette', JSON.stringify(state)); } catch {} sync(); onChange(); };
  el.addEventListener('change', (e) => {
    const x = e.target;
    if (x.matches('[data-pal]')) state.id = x.value;
    else if (x.matches('[data-rev]')) state.reverse = x.checked;
    else if (x.matches('[data-steps]')) state.steps = +x.value;
    else if (x.matches('[data-col]')) state.custom[+x.dataset.col] = x.value;
    changed();
  });
  sync();
  return { el, get: (range) => { const c = listOf(state.id, state.custom); return c ? rampOf(c, range, state) : null; } };
}
