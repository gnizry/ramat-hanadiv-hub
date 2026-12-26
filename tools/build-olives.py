#!/usr/bin/env python3
"""בונה את data/olives.json לאפליקציית עצי הזית (olives.html).
מקורות ציבוריים: OliveTreesRHPublicView (עצי האוסף) ו-OliveOriginTreesITM (עצי האם ברחבי הארץ).
לא נקראים שדות הערות, בעל העץ, יוצר או עורך."""
import collections, datetime, json, urllib.parse, urllib.request

BASE = 'https://services1.arcgis.com/8lB32dT1LAPsoSlg/arcgis/rest/services/'
COLL, ORIG = 'OliveTreesRHPublicView/FeatureServer/0', 'OliveOriginTreesITM/FeatureServer/1'


def get(path, **q):
    q['f'] = 'json'
    return json.load(urllib.request.urlopen(f'{BASE}{path}?{urllib.parse.urlencode(q)}', timeout=60))


def rows(path, fields):
    out = []
    while True:
        r = get(f'{path}/query', where='1=1', outFields=fields, returnGeometry='true', outSR=4326, geometryPrecision=7, resultOffset=len(out))
        out += r['features']
        if not r.get('exceededTransferLimit') or not r['features']:
            return out


def clean(v):
    return ' '.join(str(v).split()) if v else ''


# קוד מקור → שם; קודים בלי שם נשארים "לא ידוע"
ALIAS = {'ZAK': 'ZAL', 'JER': 'JER', 'MAZ': '', 'MIT': '', 'K': '', 'RAE': ''}
# זנים שנרשמו בשדה Type (R ו-S אינם זנים ולכן לא מוצגים)
VARIETY = {'סורי': 'סורי', 'זית סורי': 'סורי', 'מנזלינו': 'מנזנילו', 'מנזרינו': 'מנזנילו', 'נבאלי': 'נבאלי', 'מבאלי': 'נבאלי',
           'קורנייקי': 'קורונייקי', 'ברנע': 'ברנע', 'קלמטה': 'קלמטה', 'קורטינה': 'קורטינה'}

# --- עצי האם ---
mothers, names = [], {}
for f in rows(ORIG, 'OBJECTID,Location,Plot,Tree,Altitude,Slope,circumference50cmAboveGround200,B_oleaPercentageInfestation,SpiloceaeOleagineaPercentageSym'):
    a, g = f['attributes'], f['geometry']
    code = clean(a['Plot']).upper()
    code = 'YAM' if code == 'YRM' else code
    mothers.append(dict(oid=a['OBJECTID'], o=code, n=a['Tree'], xy=[round(g['x'], 6), round(g['y'], 6)], alt=round(a['Altitude']) if a['Altitude'] is not None else None,
                        girth=a['circumference50cmAboveGround200'], fly=a['B_oleaPercentageInfestation'], spot=a['SpiloceaeOleagineaPercentageSym']))
    names[code] = dict(en=clean(a['Location']))

# --- עצי האוסף ---
raw = rows(COLL, 'OriginShort,OriginHebName,OriginEngName,Type,PlantYear,Orchard,PointStatus,TreeStatus')
he = collections.defaultdict(collections.Counter)
for f in raw:
    a = f['attributes']
    if clean(a['OriginShort']) and clean(a['OriginHebName']):
        he[clean(a['OriginShort']).upper()][clean(a['OriginHebName'])] += 1
for code, c in he.items():
    names.setdefault(code, {})['he'] = c.most_common(1)[0][0]
trees = []
for f in raw:
    a, g = f['attributes'], f.get('geometry')
    if not g:
        continue
    code = clean(a['OriginShort'])
    # ערכים בעברית בשדה הקוד: שם קבוצת מקור בלי קוד
    if code and not code.isascii():
        code = 'אדמית זיתי בר' if code.startswith('אדמית') else code
        names.setdefault(code, {})['he'] = 'ירכא' if code == 'ירכא' else code
    else:
        code = code.upper()
        code = ALIAS.get(code, code)
    status = {'אין עץ': 'אין עץ', 'עץ מת': 'עץ מת'}.get(clean(a['PointStatus']), '')
    trees.append(dict(xy=[g['x'], g['y']], o=code, v=VARIETY.get(clean(a['Type']), ''), y=a['PlantYear'], r=clean(a['Orchard']).replace('כאברה', 'כבארה').replace('טרסות מעין', 'טרסות במעיין').replace('טרסות במעיין בהמשך להעתקות', 'טרסות במעיין'),
                      s=status or {'NEW': 'חדש', 'REPLACED': 'הוחלף', 'FIRST PHASE': 'שלב ראשון'}.get(a['TreeStatus'], '')))

EN = {'ARA': 'Arabe', 'BGM': 'Beit Jamal', 'KIS': 'Kfar Yasif 1', 'NAD': 'Ramat Hanadiv', 'YAR': 'Yarka 3', 'אדמית זיתי בר': 'Adamit wild olives', 'ירכא': 'Yarka',
      'עמק המלכים ירושלים': "King's Valley, Jerusalem", 'עמק צורים ירושלים': 'Tzurim Valley, Jerusalem', 'רמת נגב': 'Ramat Negev'}
for k, v in EN.items():
    if k in names and not names[k].get('en'):
        names[k]['en'] = v
names = {k: v for k, v in names.items() if any(t['o'] == k for t in trees) or any(m['o'] == k for m in mothers)}
out = dict(updated=datetime.date.today().isoformat(), names=names, trees=trees, mothers=mothers)
with open('data/olives.json', 'w', encoding='utf-8') as fh:
    json.dump(out, fh, ensure_ascii=False, separators=(',', ':'))
print(len(trees), 'trees', len(mothers), 'mother trees', len(names), 'origins')
