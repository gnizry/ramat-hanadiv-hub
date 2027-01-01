// הגדרות ארבעת דשבורדי הניטור של js/monitor.js. הנתונים: data/<id>.json (tools/build-monitors.py).
// main: העמודה שצובעת את המפה והגרפים. measure: מה סופרים. bins: ציר העונה (חודש או חצי חודש).
// --- התאמה של נתוני ניתוחי הנתונים הקיימים למבנה של דשבורד הניטור ---
// records: [תאריך, ערכי העמודות, כמות, נקודה]
function pack(fields, records, extra) {
  const dicts = fields.map(() => []), index = fields.map(() => new Map());
  const rows = records.map(([d, values, n, at]) => [d, ...values.map((v, i) => { const key = String(v ?? ''); if (!index[i].has(key)) { index[i].set(key, dicts[i].length); dicts[i].push(key); } return index[i].get(key); }), n, at]);
  const surveys = extra.surveys || [...new Set(records.map((r) => r[0]))].sort();
  return { updated: new Date().toISOString().slice(0, 10), ...extra, fields, dicts, rows, surveys };
}

const SOCIAL = { Single: 'בודד', Couple: 'זוג', Family: 'משפחה', 'Flock 1-5': 'להקה 1-5', 'Flock 6-10': 'להקה 6-10', 'Flock 11-20': 'להקה 11-20', 'Flock 21-50': 'להקה 21-50', 'Flock >50': 'להקה מעל 50', Undefined: '' };
const ACTIVITY = { 'Territorial Behaviour': 'התנהגות טריטוריאלית', 'High Flight': 'מעוף גבוה', Breeding: 'רבייה', Nestbuild: 'בניית קן', Undefined: '' };
const AGE = { Adult: 'בוגר', Nestling: 'גוזל בקן', Fledgling: 'פרחון', Juvenile: 'צעיר', Mixed: 'מעורב', Male: 'זכר', Female: 'נקבה', Undefined: '' };

async function birds(getJSON) {
  const D = await getJSON('data/birds.json');
  const records = D.obs.map(([, d, s, lon, lat, , social, act, age]) => [D.days[d], [D.species[s][0], SOCIAL[D.socials[social]] ?? D.socials[social], ACTIVITY[D.activities[act]] ?? D.activities[act], AGE[D.ages[age]] ?? D.ages[age]], 1, lon ? [lon, lat] : null]);
  return pack(['מין', 'הרכב', 'התנהגות', 'גיל או זוויג'], records, { updated: D.updated, latin: Object.fromEntries(D.species.filter((s) => s[1])), lines: D.transects });
}

async function herb(getJSON) {
  const D = await getJSON('data/herb.json');
  const HABITAT = { Garrigue: 'גריגה', Cabara: 'כבארה', FuelBreak: 'אזור חיץ', Pines: 'אורנים', Cypress: 'ברושים' };
  const TREAT = { Control: 'ביקורת (בלי טיפול)', CattleGrazing: 'רעיית בקר', GoatCattleGrazing: 'רעיית בקר ועיזים', Koreset: 'טיפול בקורסת', CypressGrazing: 'רעייה בין ברושים' };
  const records = [];
  D.visits.forEach(([p, tr, q, y, , ...list]) => {
    const plot = D.plots[p], d = `${D.years[y]}-01-01`, at = D.quads[`${p}.${tr}.${q}`] || null;
    list.forEach((s) => records.push([d, [HABITAT[plot.habitat], TREAT[plot.treatment], plot.name, D.groups[D.species[s][1]] || '', D.species[s][0], `${tr}`, `${q}`], 1, at]));
  });
  return pack(['בית גידול', 'טיפול', 'חלקה', 'קבוצה תפקודית', 'מין', 'חתך', 'ריבוע'], records, { updated: D.updated });
}

// ספירת הפרפרים נקראת ישירות מהתצוגה הציבורית. שמות, טלפונים ודוא"ל לא מבוקשים כלל
async function butterflies(getJSON, lang) {
  const cfg = (await getJSON('config/dashboards.json')).butterflies;
  const [meta, info] = await Promise.all([getJSON(`${cfg.url}?f=json`), getJSON(cfg.speciesInfo).catch(() => ({}))]);
  const species = meta.fields.filter((f) => f.type === 'esriFieldTypeInteger' && !cfg.notSpecies.includes(f.name)).map((f) => ({ key: f.name, he: f.alias || f.name }));
  const groups = cfg.groups.map(([name]) => ({ name, coded: new Map((meta.fields.find((x) => x.name === name)?.domain?.codedValues || []).map((c) => [c.code, c.name])) }));
  const fields = [cfg.date, ...groups.map((g) => g.name), ...species.map((s) => s.key)];
  const records = [], size = meta.maxRecordCount || 1000, days = new Set();
  for (let offset = 0; offset < 100000; offset += size) {
    const q = new URLSearchParams({ where: '1=1', outFields: fields.join(','), outSR: '4326', resultOffset: offset, resultRecordCount: size, orderByFields: 'objectid', geometryPrecision: 5, f: 'geojson' });
    const page = await getJSON(`${cfg.url}/query?${q}`);
    page.features.forEach((f) => {
      const p = f.properties;
      if (!p[cfg.date]) return;
      const d = new Date(p[cfg.date]).toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' });
      if (d < '2000') return;
      days.add(d);
      species.forEach((s) => { if (p[s.key] > 0) records.push([d, [s.he, ...groups.map((g) => g.coded.get(p[g.name]) || p[g.name] || '')], p[s.key], f.geometry?.coordinates || null]); });
    });
    if (page.features.length < size) break;
  }
  const latin = {};
  if (lang !== 'he') species.forEach((s) => { const i = info[s.key]; if (i?.[lang] || i?.sci) latin[s.he] = i[lang] || i.sci; });
  return pack(['מין', ...cfg.groups.map((g) => g[1])], records, { surveys: [...days].sort(), latin });
}

export const MONITORS = {
  birds: {
    title: 'סקר קינון ציפורי שיר', intro: 'כל התצפיות של סקר הקינון, לסינון ולחקר עצמי.', back: 'birds.html', load: birds,
    main: 'מין', measures: ['rows', 'kinds'], rows: 'תצפיות', kinds: 'מינים',
    layers: [{ title: 'סקר עופות מקננים', key: '02f6248c65b64b16bf63a103b30716eb' }, { title: 'חתכי ניטור עופות', key: 'd8f5631f714b40a687e7cc65289fb4b7' }],
    note: 'מספר ימי הסקר משתנה בין השנים, ולכן כדאי להשוות לפי ממוצע ליום סקר.',
  },
  herb: {
    title: 'סקר עשבוניים', intro: 'כל הרשומות של הסקר: איזה מין נמצא בכל ריבוע ובכל שנה. לסינון ולחקר עצמי.', back: 'herb.html', load: herb, yearOnly: true,
    main: 'בית גידול', species: 'מין', measures: ['rows', 'kinds'], rows: 'הופעות בריבועים', kinds: 'מינים',
    layers: [{ title: 'עשבוניים – חלקות ניטור', key: 'fbb36c239b864a7ea39d44c76eb25bc8:3' }, { title: 'עשבוניים – חתכי ניטור', key: 'fbb36c239b864a7ea39d44c76eb25bc8:2' }, { title: 'עשבוניים – ריבועי דגימה', key: 'fbb36c239b864a7ea39d44c76eb25bc8:1' }],
    note: 'לא כל החלקות נדגמו בכל שנה. להשוואה מסודרת בין טיפולים כדאי להשתמש בניתוח הנתונים של הסקר.',
  },
  butterflies: {
    title: 'ספירת הפרפרים הגדולה', intro: 'כל המינים שדווחו בכל ספירה, לסינון ולחקר עצמי.', back: 'dashboard.html?d=butterflies', load: butterflies,
    partner: 'butterflies', pesach: true, main: 'מין', measures: ['sum', 'rows', 'kinds'], sum: 'פרפרים', rows: 'רשומות', kinds: 'מינים',
    layers: [{ title: 'ספירת הפרפרים הגדולה', key: '1874dbdd25574fda9f93222dbb6eba2b' }],
    note: 'מספר המשתתפים משתנה בין השנים, ולכן עלייה בספירה לא תמיד אומרת שיש יותר פרפרים.',
  },
  gazelles: {
    title: 'סקר צבאים וחוגלות',
    intro: 'ספירות לאורך מסלול בפארק הטבע. בנוסף לצבאים ולחוגלות נרשמו גם חיות אחרות, אנשים וחיות בית.',
    main: 'קבוצה', measures: ['sum', 'rows'], sum: 'פרטים שנספרו', rows: 'תצפיות',
    layers: [{ title: 'סקר צבאים וחוגלות', key: '0df7306b615048ad8fdca655afd26f6f' }],
    note: 'הנתונים בשכבה הציבורית מסתיימים בשנת 2012. מספר ימי הסקר משתנה מאוד בין השנים, ולכן כדאי להשוות לפי ממוצע ליום סקר.',
  },
  roadkill: {
    title: 'דריסות בעלי חיים',
    intro: 'סקר קבוע של בעלי חיים שנדרסו בכביש. כל יציאה לסקר נרשמת, גם כשלא נמצאה דריסה.',
    main: 'מין', measures: ['rows'], rows: 'דריסות',
    layers: [{ title: 'דריסות בעלי חיים', key: '3776e2feb61d4737b74874dcc0f29dce' }],
    note: 'ממוצע ליום סקר מאפשר להשוות בין שנים עם מספר שונה של יציאות.',
  },
  phenology: {
    title: 'ניטור פנולוגי',
    intro: 'מתי פורח כל מין: סוקרים עוברים לאורך מסלול קבוע ובו נקודות דיגום, ורושמים אילו צמחים פורחים ובאיזה שפע.',
    main: 'קבוצה', species: 'מין', measures: ['kinds', 'rows', 'weight'], rows: 'תצפיות פריחה', kinds: 'מינים בפריחה', weight: 'שפע משוקלל',
    weights: { field: 'שפע הפריחה', map: { '1-5 פרטים פורחים': 1, '5-10 פרטים פורחים': 2, '10-50 פרטים פורחים': 3, 'מעל 50 פרטים פורחים': 4 } },
    yearStart: 9, season: true, halfMonths: true,
    station: { field: 'נקודת דיגום', icon: 'flower' },
    weather: true,
    layers: [{ title: 'ניטור פנולוגי', key: '8afeab90e29c44c08b854022a7177e24:0' }, { title: 'חתך ניטור פנולוגי', key: '899565ccd46f41a08cccbdb6e71ee3e3:16' }],
    note: 'עונה נמשכת מספטמבר עד אוגוסט. העונה הנוכחית עדיין לא הסתיימה.',
  },
  bees: {
    title: 'ניטור דבורים',
    intro: 'סופרים דבורים שנוחתות על פרחים לאורך חתכים קבועים בחלקות הניטור, ורושמים את גודל הדבורה ואת הצמח.',
    weather: true,
    sunWeather: true,
    main: 'סוג דבורה', species: 'צמח', links: { levels: ['סוג דבורה', 'משפחה', 'סוג מדעי'], target: 'צמח', plot: 'חלקה', transect: 'חתך' }, measures: ['sum', 'rows', 'kinds'], sum: 'נחיתות', rows: 'רשומות', kinds: 'מיני צמחים',
    layers: [{ title: 'ניטור דבורים', key: '7ebf7e7b8a174ac2a2b95352cc4923f3:0' }, { title: 'ניטור דבורים – חתכים', key: 'cbf7c956236c400a86aa99d91f557627:1' }],
    note: 'מספר ימי הניטור משתנה בין השנים, ולכן כדאי להשוות גם לפי ממוצע ליום.',
  },
};
