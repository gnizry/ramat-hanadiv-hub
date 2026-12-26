#!/usr/bin/env python3
"""בונה את data/challenges.json: הסדרות והמדדים של אטלס האתגרים (challenges.html).

מקורות: שכבות ציבוריות של רמת הנדיב ב-ArcGIS Online, קובצי data/*.json של הדשבורדים,
ו-data/rain-rh.csv (משקעים מהתחנה המטאורולוגית). נקראים רק שדות אקולוגיים: בלי שמות סוקרים, מדווחים או הערות.
להריץ מחדש אחרי עדכון נתונים (קודם build-monitors.py, build-birds.py ו-build-herb.py).
"""
import collections as C, csv, datetime, json, pathlib, urllib.parse, urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
ORG = 'https://services1.arcgis.com/8lB32dT1LAPsoSlg/arcgis/rest/services/'


def get(url, **q):
    r = json.load(urllib.request.urlopen(url, data=urllib.parse.urlencode({'f': 'json', **q}).encode(), timeout=120))
    if 'error' in r:
        raise SystemExit(f'{url}: {r["error"]}')
    return r


def item_layer(item, layer=0):
    url = get('https://www.arcgis.com/sharing/rest/content/items/' + item)['url']
    return f'{url}/{layer}'


def rows(url, fields, where='1=1', geometry=False, sr=4326):
    out = []
    while True:
        r = get(url + '/query', where=where, outFields=fields, returnGeometry=str(geometry).lower(), outSR=sr,
                resultOffset=len(out), resultRecordCount=2000)
        out += r['features']
        if not r.get('exceededTransferLimit') or not r['features']:
            return out


def local(name):
    return json.loads((ROOT / 'data' / f'{name}.json').read_text(encoding='utf-8'))


def year(ms):
    return (datetime.datetime(1970, 1, 1) + datetime.timedelta(milliseconds=ms)).year


def area(rings):  # שטח במ"ר (קואורדינטות מטריות)
    return abs(sum(sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(r, r[1:])) for r in rings)) / 2


def series(x, *s, kind='bar', **extra):
    return {'kind': kind, 'x': x, 's': [{'n': n, 'v': [None if i is None else round(i, 2) for i in v]} for n, v in s], **extra}


out = {}

# --- נמלת האש: אחוז נקודות הניטור הנגועות בכל שנה, ושטח שטופל ---
ants = [f['attributes'] for f in rows(item_layer('c79a99c5edfa448f88cba27f049d777d'), 'date01,infestlevel01', 'infestlevel01 IN (0,1,2) AND date01 IS NOT NULL')]
by = C.defaultdict(C.Counter)
for a in ants:
    by[year(a['date01'])][a['infestlevel01']] += 1
ys = [y for y in sorted(by) if sum(by[y].values()) >= 30]
out['fireant'] = series(ys, (['נגיעות גבוהה', 'High infestation', 'إصابة شديدة'], [100 * by[y][2] / sum(by[y].values()) for y in ys]),
                        (['נגיעות נמוכה', 'Low infestation', 'إصابة خفيفة'], [100 * by[y][1] / sum(by[y].values()) for y in ys]), kind='stack')
out['fireant']['big'] = 100 * (by[ys[-1]][1] + by[ys[-1]][2]) / sum(by[ys[-1]].values())
out['fireant']['prev'] = 100 * (by[ys[-2]][1] + by[ys[-2]][2]) / sum(by[ys[-2]].values())

# --- מינים פולשים: פרטים שתועדו לפי שנת התיעוד הראשון, והמינים הנפוצים ---
inv = [f['attributes'] for f in rows(item_layer('5a508871c7a944dbb91e085a2484afc0'), 'SpHebName,SpLatinName,FirstRecordDate')]
top = C.Counter((a['SpHebName'] or a['SpLatinName'] or '').strip() for a in inv)
latin = {(a['SpHebName'] or a['SpLatinName'] or '').strip(): (a['SpLatinName'] or '').strip() for a in inv}
names = [n for n, _ in top.most_common(10) if n]
out['invasive'] = series([[n, latin[n] or n, latin[n] or n] for n in names], (['אתרים שתועדו', 'Recorded sites', 'مواقع موثقة'], [top[n] for n in names]), kind='rank')
out['invasive']['big'] = len(inv)
out['invasive']['extra'] = len([n for n in top if n])
tet = [a for a in inv if 'etraclinis' in (a['SpLatinName'] or '')]
tby = C.Counter(year(a['FirstRecordDate']) for a in tet if a['FirstRecordDate'])
out['tetraclinis'] = series(sorted(tby), (['אתרים שתועדו לראשונה', 'Sites first recorded', 'مواقع وُثقت لأول مرة'], [tby[y] for y in sorted(tby)]))
out['tetraclinis']['big'] = len(tet)

# --- עצי הגן: מצב אזורי הגן לפי צילום רב-ערוצי 2016 מול 2021 ---
zones = [f['attributes'] for f in rows(ORG + 'RH_ZONES1/FeatureServer/0', 'AREA,Zn_STT2016,Zn_STT2021')]
levels = [(['איכותי', 'High quality', 'جودة عالية'], 'איכותי'), (['טוב', 'Good', 'جيدة'], 'טוב'), (['נמוך', 'Low', 'منخفضة'], 'נמוך')]
out['remote'] = series([2016, 2021], *[(n, [sum(z['AREA'] or 0 for z in zones if (z[f'Zn_STT{y}'] or '').strip() == k) / 1000 for y in (2016, 2021)]) for n, k in levels], kind='stack')

# --- אלונים: צפיפות עלווה ממוצעת בכל שנת דיגום ---
oaks = [f['attributes'] for f in rows(item_layer('cc2251eb963d424fbbd39fb13229cfee', 1), 'SamplingDate,CanopyDensityPercent', 'CanopyDensityPercent IS NOT NULL AND SamplingDate IS NOT NULL')]
ob = C.defaultdict(list)
for a in oaks:
    ob[year(a['SamplingDate'])].append(a['CanopyDensityPercent'])
ys = [y for y in sorted(ob) if len(ob[y]) >= 20]
out['oaks'] = series(ys, (['צפיפות עלווה ממוצעת', 'Average canopy density', 'متوسط كثافة الأوراق'], [sum(ob[y]) / len(ob[y]) for y in ys]), kind='line')

# --- משקעים: סכום לכל עונת גשמים (ספטמבר עד אוגוסט), רק עונות עם ינואר ופברואר ומאי ---
rain = C.defaultdict(dict)
for r in csv.DictReader(open(ROOT / 'data' / 'rain-rh.csv')):
    y, m = int(r['year']), int(r['month'])
    rain[y if m >= 9 else y - 1][m] = float(r['mm'])
ss = [s for s in sorted(rain) if {11, 1, 3} <= set(rain[s])]
out['rain'] = series([f'{s}/{(s + 1) % 100:02d}' for s in ss], (['משקעים', 'Rainfall', 'الأمطار'], [sum(rain[s].values()) for s in ss]))
out['rain']['mean'] = round(sum(out['rain']['s'][0]['v']) / len(ss))

# --- מעיין עין צור: ספיקה ממוצעת בשנה ---
spr = [f['attributes'] for f in rows(item_layer('a7031afe54194b2bb1fd68f162449f28'), 'MeasureDate,CapacityTotalM3D', 'CapacityTotalM3D IS NOT NULL')]
sb = C.defaultdict(list)
for a in spr:
    sb[year(a['MeasureDate'])].append(a['CapacityTotalM3D'])
ys = [y for y in sorted(sb) if len(sb[y]) >= 4]
out['spring'] = series(ys, (['ספיקה ממוצעת', 'Average discharge', 'متوسط التصريف'], [sum(sb[y]) / len(sb[y]) for y in ys]), kind='line')

# --- פנולוגיה: מספר המינים הפורחים בכל עונה ---
ph = local('phenology')
season = lambda d: int(d[:4]) if int(d[5:7]) >= 9 else int(d[:4]) - 1
pb = C.defaultdict(set)
for r in ph['rows']:
    pb[season(r[0])].add(r[1])
sc = C.Counter(season(d) for d in ph['surveys'])
ss = sorted(s for s in pb if sc[s] >= 8)  # עונה שרק התחילה לא נספרת
out['phenology'] = series([f'{s}/{(s + 1) % 100:02d}' for s in ss], (['מינים פורחים', 'Flowering species', 'أنواع مزهرة'], [len(pb[s]) for s in ss]))

# --- מבנה הצומח: שטח לכל טיפוס ---
veg = [f['attributes'] for f in rows(ORG + 'VegetationStructuralTypesUpdated2019/FeatureServer/0', 'Heb_name,Class_name,Shape__Area')]
va = C.Counter()
vn = {}
for a in veg:
    va[a['Class_name']] += a['Shape__Area'] / 10000
    vn[a['Class_name']] = a['Heb_name'] or a['Class_name']
keys = [k for k, _ in va.most_common()]
out['vegetation'] = series([[vn[k], k, k] for k in keys], (['הקטר', 'Hectares', 'هكتار'], [va[k] for k in keys]), kind='rank')

# --- ציפורים מסקר הקינון: ממוצע תצפיות ליום סקר ---
bd = local('birds')
days = C.Counter(int(d[:4]) for d in bd['days'])
full = C.Counter(o[1] for o in bd['obs'])
ydays = C.Counter(int(bd['days'][i][:4]) for i, n in full.items() if n >= 20)
ys = [y for y in bd['years'] if y >= 2004 and ydays[y]]


def per_day(latin_part):
    sp = {i for i, s in enumerate(bd['species']) if latin_part.lower() in s[1].lower()}
    c = C.Counter(bd['years'][o[0]] for o in bd['obs'] if o[2] in sp and full[o[1]] >= 20)
    return [c[y] / ydays[y] for y in ys]


out['nesting'] = series(ys, (['תצפיות ליום סקר', 'Observations per survey day', 'مشاهدات في يوم المسح'], [sum(1 for o in bd['obs'] if bd['years'][o[0]] == y and full[o[1]] >= 20) / ydays[y] for y in ys]))
out['myna'] = series(ys, (['מיינות ליום סקר', 'Mynas per survey day', 'مينا في يوم المسح'], per_day('Acridotheres')))
out['jays'] = series(ys, (['עורבנים ליום סקר', 'Jays per survey day', 'أبو زريق في يوم المسح'], per_day('Garrulus')))

# --- נדרסים בכבישים שסביב הפארק, ומתוכם חזירי בר ---
rk = local('roadkill')
boar = rk['dicts'][0].index('חזיר בר')
ys = sorted({int(r[0][:4]) for r in rk['rows']})[:]
rc = C.Counter(int(r[0][:4]) for r in rk['rows'])
rb = C.Counter(int(r[0][:4]) for r in rk['rows'] if r[1] == boar)
out['roadkill'] = series(ys, (['נדרסים', 'Road-killed animals', 'حيوانات مدهوسة'], [rc[y] for y in ys]))
out['boar'] = series(ys, (['חזירי בר שנדרסו', 'Road-killed wild boar', 'خنازير برية مدهوسة'], [rb[y] for y in ys]))

# --- צבאים וחוגלות: ממוצע פרטים לסקר ---
gz = local('gazelles')
gi, pi = gz['dicts'][0].index('צבי'), gz['dicts'][0].index('חוגלה')
sv = C.Counter(int(d[:4]) for d in gz['surveys'])
ys = sorted(y for y in sv if sv[y] >= 10)  # שנים עם מעט סקרים אינן ניתנות להשוואה


def per_survey(group):
    c = C.Counter()
    for r in gz['rows']:
        if r[1] == group:
            c[int(r[0][:4])] += r[3] or 1
    return [c[y] / sv[y] for y in ys]


out['gazelles'] = series(ys, (['צבאים לסקר', 'Gazelles per survey', 'غزلان في المسح'], per_survey(gi)), (['חוגלות לסקר', 'Chukars per survey', 'حجل في المسح'], per_survey(pi)), kind='line')

# --- דבורים: ממוצע לביקור לפי שנה ---
bee = local('bees')
sv = C.Counter(int(d[:4]) for d in bee['surveys'])
ys = sorted(sv)
kind_i = bee['dicts'][0]
bc = C.defaultdict(C.Counter)
for r in bee['rows']:
    bc[int(r[0][:4])]['honey' if kind_i[r[1]] == 'דבש' else 'wild'] += r[-2]
out['bees'] = series(ys, (['דבורי בר ליום סקר', 'Wild bees per survey day', 'نحل بري في يوم المسح'], [bc[y]['wild'] / sv[y] for y in ys]),
                     (['דבורי דבש ליום סקר', 'Honey bees per survey day', 'نحل العسل في يوم المسح'], [bc[y]['honey'] / sv[y] for y in ys]), kind='line')

# --- מלכודות מצלמה 2013: טורפים בינוניים ---
cam = [f['attributes'] for f in rows(item_layer('2a84ca9785624c1f9b9b752b5e30f192', 3), '*')]
preds = [(['שועל', 'Red fox', 'ثعلب أحمر'], 'RedFox'), (['תן', 'Golden jackal', 'ابن آوى'], 'GoldenJackal'), (['נמייה', 'Mongoose', 'نمس'], 'Mongoose'),
         (['גירית', 'Badger', 'غرير'], 'Badger'), (['חתול בית', 'Domestic cat', 'قط منزلي'], 'HouseCat')]
out['predators'] = series([n for n, _ in preds], (['תצפיות', 'Records', 'تسجيلات'], [sum(c.get(f) or 0 for c in cam) for _, f in preds]), kind='rank')

# --- רעייה: שטח לפי ממשק (הקטר) ---
gr = [f['attributes'] for f in rows(ORG + 'GrazingAreasInTheParkPublicView/FeatureServer/0', 'GrazingManagement,Shape__Area')]
for key, word in (('goats', 'Goat'), ('cattle', 'Cattle')):
    c = C.Counter()
    for a in gr:
        if word in (a['GrazingManagement'] or ''):
            c[a['GrazingManagement']] += a['Shape__Area'] / 10000
    heb = {'Goat': 'עיזים', 'Cattle': 'בקר', 'Goat & Cattle': 'עיזים ובקר', 'Goat & Clearing': 'עיזים וכריתה', 'Cattle & Clearing': 'בקר וכריתה', 'Goat & Cattle & Clearing': 'עיזים, בקר וכריתה'}
    ks = [k for k, _ in c.most_common()]
    out[key] = series([[heb.get(k, k), k, k] for k in ks], (['הקטר', 'Hectares', 'هكتار'], [c[k] for k in ks]), kind='rank')
    out[key]['big'] = sum(c.values())

# --- חורשות נטועות לפי עשור נטיעה ---
gv = [f['attributes'] for f in rows(item_layer('5fec1a4f55914ebeabcac9d5ff532113', 7), 'PLANT_YEAR,Shape__Area')]
dec = C.Counter()
for a in gv:
    if a['PLANT_YEAR'] and a['PLANT_YEAR'] > 1800:
        dec[int(a['PLANT_YEAR']) // 10 * 10] += a['Shape__Area'] / 10000
out['forestry'] = series([f'{d}s' for d in sorted(dec)], (['הקטר שניטעו', 'Hectares planted', 'هكتارات مزروعة'], [dec[d] for d in sorted(dec)]))
out['forestry']['big'] = sum(a['Shape__Area'] for a in gv) / 10000

# --- אוסף הזיתים: עצים לפי מוצא ---
ol = [f['attributes'] for f in rows(item_layer('c950e9fca67845fab58163e952931f06'), 'OriginHebName,OriginEngName,PointStatus', "PointStatus = 'עץ'")]
oc = C.Counter((a['OriginHebName'] or '').strip() for a in ol)
en = {(a['OriginHebName'] or '').strip(): (a['OriginEngName'] or '').strip() for a in ol}
ks = [k for k, _ in oc.most_common(10) if k]
out['olives'] = series([[k, en[k] or k, en[k] or k] for k in ks], (['עצים', 'Trees', 'أشجار'], [oc[k] for k in ks]), kind='rank')
out['olives']['big'] = len(ol)
out['olives']['extra'] = len([k for k in oc if k])

# --- עשבוניים: ממוצע מינים לריבוע בכל שנת סקר ---
hb = local('herb')
hv = C.defaultdict(list)
for v in hb['visits']:
    hv[hb['years'][v[3]]].append(len(v) - 5)
ys = sorted(hv)
out['herb'] = series(ys, (['מינים בממוצע לריבוע', 'Species per quadrat (average)', 'أنواع في المربع (المعدل)'], [sum(hv[y]) / len(hv[y]) for y in ys]), kind='line')

# --- עצים מיוחדים: לפי מין ---
tr = [f['attributes'] for f in rows(item_layer('4e8d7ade752f4670acb6c99b6479cde4'), 'TreeSpeciesHeb')]
tc = C.Counter((a['TreeSpeciesHeb'] or '').strip() for a in tr)
ks = [k for k, _ in tc.most_common(10) if k]
out['heritage'] = series([[k, k, k] for k in ks], (['עצים', 'Trees', 'أشجار'], [tc[k] for k in ks]), kind='rank')
out['heritage']['big'] = len(tr)

# --- שבילים: אורך מסלולי האופניים ---
bk = [f['attributes'] for f in rows(item_layer('f7a09509fdf0401686baf537323ac937'), 'TRACKNAME,TrailLength')]
out['biking'] = series([[a['TRACKNAME'], a['TRACKNAME'], a['TRACKNAME']] for a in bk], (['ק״מ', 'km', 'كم'], [(a['TrailLength'] or 0) / 1000 for a in bk]), kind='rank')
hk = rows(item_layer('46977411ceee4c25a68a4535a0fb3ac7', 5), 'NameHeb,NameEng', geometry=True, sr=2039)
length = lambda g: sum(((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2) ** 0.5 for p in g['paths'] for a, b in zip(p, p[1:])) / 1000
out['hiking'] = series([[f['attributes']['NameHeb'], f['attributes']['NameEng'], f['attributes']['NameEng']] for f in hk], (['ק״מ', 'km', 'كم'], [length(f['geometry']) for f in hk]), kind='rank')
out['hiking']['big'] = len(hk)

(ROOT / 'data' / 'challenges.json').write_text(json.dumps({'updated': datetime.date.today().isoformat(), 'series': out}, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
for k, v in out.items():
    print(k, len(v['x']), v['x'][:2], [s['v'][-3:] for s in v['s']], v.get('big', ''))
