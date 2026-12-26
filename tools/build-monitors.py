# בונה את תמונות המצב לדשבורדים של הניטור: data/gazelles.json, roadkill.json, phenology.json, bees.json
# מריצים אחרי עדכון הנתונים:  python3 tools/build-monitors.py
# נקראים רק שדות אקולוגיים מתוך השכבות הציבוריות. שמות סוקרים, הערות ופרטי עורכים לא נקראים בכלל.
import json, datetime, urllib.request, urllib.parse
from zoneinfo import ZoneInfo

BASE = 'https://services1.arcgis.com/8lB32dT1LAPsoSlg/arcgis/rest/services/'
TZ = ZoneInfo('Asia/Jerusalem')
# תחום סביר סביב רמת הנדיב. נקודות מחוצה לו הן טעות מיקום ולא מוצגות במפה
BBOX = (34.90, 32.50, 34.99, 32.60)


def get(url, **p):
    p['f'] = 'json'
    with urllib.request.urlopen(url + '?' + urllib.parse.urlencode(p), timeout=180) as r:
        d = json.load(r)
    if 'error' in d:
        raise SystemExit(f"{url}: {d['error']}")
    return d


def layer(service, lid, fields, geometry=False):
    url = f'{BASE}{urllib.parse.quote(service)}/FeatureServer/{lid}'
    meta = get(url)
    oid = meta.get('objectIdField') or next(f['name'] for f in meta['fields'] if f['type'] == 'esriFieldTypeOID')
    domains = {f['name']: {c['code']: c['name'] for c in f['domain']['codedValues']} for f in meta['fields'] if (f.get('domain') or {}).get('codedValues')}
    rows, offset = [], 0
    while True:
        d = get(url + '/query', where='1=1', outFields=','.join(fields), returnGeometry=str(geometry).lower(), outSR=4326, orderByFields=oid, resultOffset=offset, resultRecordCount=1000)
        for f in d['features']:
            a = {k: (domains.get(k, {}).get(v, v)) for k, v in f['attributes'].items()}
            a = {k: (v.strip() if isinstance(v, str) else v) for k, v in a.items()}
            if geometry:
                a['_g'] = f.get('geometry')
            rows.append(a)
        offset += len(d['features'])
        if not d['features'] or (not d.get('exceededTransferLimit') and len(d['features']) < 1000):
            return rows


def day(ms):
    return datetime.datetime.fromtimestamp(ms / 1000, TZ).date().isoformat() if ms else None


def point(g):
    if not g or not isinstance(g.get('x'), (int, float)):
        return None
    x, y = g['x'], g['y']
    return [round(x, 5), round(y, 5)] if BBOX[0] < x < BBOX[2] and BBOX[1] < y < BBOX[3] else None


def lines(service, lid):
    return [[[round(c[0], 5), round(c[1], 5)] for c in path] for r in layer(service, lid, ['OBJECTID'], True) if r['_g'] for path in r['_g']['paths']]


def save(name, fields, rows, surveys, **extra):
    """fields: שמות העמודות. כל שורה: [תאריך, ...עמודות, כמות, נקודה]. ערכים חוזרים נשמרים במילון."""
    dicts = [sorted({str(r[i + 1] or '') for r in rows}) for i in range(len(fields))]
    index = [{v: k for k, v in enumerate(d)} for d in dicts]
    packed = [[r[0]] + [index[i][str(r[i + 1] or '')] for i in range(len(fields))] + r[len(fields) + 1:] for r in sorted(rows, key=lambda r: r[0] or '')]
    out = dict(updated=datetime.date.today().isoformat(), fields=fields, dicts=dicts, rows=packed, surveys=sorted(surveys), **extra)
    with open(f'data/{name}.json', 'w', encoding='utf-8') as f:
        json.dump(out, f, ensure_ascii=False, separators=(',', ':'))
    print(name, len(packed), 'rows', len(surveys), 'survey days', packed[0][0], packed[-1][0])


# --- צבאים וחוגלות ---
SPECIES = {'Gazelle': 'צבי', 'Chukar': 'חוגלה', 'chucker': 'חוגלה', 'Jay': 'עורבני', 'Jackal': 'תן', 'Dog': 'כלב', 'Cat': 'חתול', 'walker': 'הולכי רגל', 'walkers': 'הולכי רגל',
           'jogger': 'רצים', 'bicycle': 'רוכבי אופניים', 'cyclist': 'רוכבי אופניים', 'Kestrel': 'בז מצוי', 'Lesser Kestrel': 'בז אדום', 'Cattle Egret': 'אנפית בקר',
           'Wild Boar': 'חזיר בר', 'Short Toed Eagle': 'חיוויאי', 'Fox': 'שועל', 'Hoopoe': 'דוכיפת', 'Mongoose': 'נמייה', 'Sparrow Hawk': 'נץ מצוי', 'Common Buzzard': 'עקב חורף',
           'Hobby': 'בז עצים', 'Spur Winged Plover': 'סיקסק', 'Smyrna Kingfisher': 'שלדג לבן-חזה', 'Roe Deer': 'אייל הכרמל', 'Stone Curlew': 'כרוון', 'Roller': 'כחל', 'Porcupine': 'דורבן'}
GROUP = {'צבי': 'צבי', 'חוגלה': 'חוגלה', 'כלב': 'אנשים וחיות בית', 'חתול': 'אנשים וחיות בית', 'הולכי רגל': 'אנשים וחיות בית', 'רצים': 'אנשים וחיות בית', 'רוכבי אופניים': 'אנשים וחיות בית'}
raw = layer('Gazelles_and_Chukars_survey', 0, ['Sur_Date', 'SPECIES', 'NO__INDIV', 'MALES', 'FEMALES', 'IMMATURES', 'UNIDENTIFI'], True)
rows, surveys, bad = [], set(), 0
for a in raw:
    d = day(a['Sur_Date'])
    if not d:
        bad += 1
        continue
    surveys.add(d)
    if not a['SPECIES']:
        continue
    name = SPECIES.get(a['SPECIES'], a['SPECIES'])
    n = max(a['NO__INDIV'] or 0, sum(a[k] or 0 for k in ('MALES', 'FEMALES', 'IMMATURES', 'UNIDENTIFI')))
    if not n:
        continue
    rows.append([d, GROUP.get(name, 'חיות בר אחרות'), name, int(n), point(a['_g'])])
save('gazelles', ['קבוצה', 'מין'], rows, surveys, dropped=bad, source=len(raw))

# --- דריסות ---
KILL = {'Jackal': 'תן', 'Cat': 'חתול', 'Bird': 'עוף', 'Reptile': 'זוחל', 'Porcupine': 'דורבן', 'Boar': 'חזיר בר', 'Hedgehog': 'קיפוד', 'Mongoose': 'נמייה', 'Other': 'אחר', 'Badger': 'גירית', 'Fox': 'שועל', 'Gazelle': 'צבי', 'Dog': 'כלב'}
ROAD = {'East-edge': 'שול מזרחי', 'West-edge': 'שול מערבי', 'MID': 'אמצע הכביש', 'East-mid': 'נתיב מזרחי', 'West-mid': 'נתיב מערבי', 'south edge': 'שול דרומי', 'south': 'צד דרום', 'north': 'צד צפון', 'north edge': 'שול צפוני', 'sourh edge': 'שול דרומי'}
SEX = {'Female': 'נקבה', 'Probably f': 'נקבה', 'F (probably )': 'נקבה', 'Male': 'זכר'}
AGE = {'Adult': 'בוגר', 'Adult young': 'צעיר', 'Juvenile': 'צעיר', 'Young': 'צעיר', 'Adulacent': 'צעיר', 'Cub': 'גור', 'A few d old': 'גור'}
raw = layer('RoadkillsPublicView', 6, ['ObservationDateAndTime', 'SpeciesNameEng', 'LocationOnRoad', 'Sex', 'Age'], True)
rows, surveys = [], set()
for a in raw:
    d = day(a['ObservationDateAndTime'])
    if not d:
        continue
    sp = a['SpeciesNameEng']
    if sp in ('Survey Start', 'Survey End'):
        surveys.add(d)
        continue
    rows.append([d, KILL.get(sp, sp or 'אחר'), AGE.get(a['Age'], 'לא ידוע'), SEX.get(a['Sex'], 'לא ידוע'), ROAD.get(a['LocationOnRoad'], 'לא צוין'), 1, point(a['_g'])])
save('roadkill', ['מין', 'גיל', 'זוויג', 'מקום בכביש'], rows, surveys, source=len(raw))

# --- פנולוגיה ---
P = 'survey123_7281942a421c40cdae826188834c9e61_stakeholder'
points = {a['PhenologyPointID']: point(a['_g']) for a in layer(P, 0, ['PhenologyPointID'], True)}
raw = layer(P, 2, ['MonitoringSpeciesPointID', 'MonitoringSpeciesDate', 'SpeciesHebName', 'SpeciesLifeForm', 'SpeciesCategory', 'SpeciesRichness', 'SpeciesLatinName'])
rows, surveys = [], set()
for a in raw:
    d = day(a['MonitoringSpeciesDate'])
    if not d or not a['SpeciesHebName']:
        continue
    surveys.add(d)
    fix = lambda v: (v or '').replace('""', '"')
    rows.append([d, a['SpeciesHebName'], fix(a['SpeciesCategory']), fix(a['SpeciesLifeForm']), a['SpeciesRichness'] or '', f"נקודה {a['MonitoringSpeciesPointID']}", 1, points.get(a['MonitoringSpeciesPointID'])])
latin = {a['SpeciesHebName']: a['SpeciesLatinName'] for a in raw if a['SpeciesHebName'] and a['SpeciesLatinName']}
save('phenology', ['מין', 'קבוצה', 'צורת חיים', 'שפע הפריחה', 'נקודת דיגום'], rows, surveys, source=len(raw), latin=latin, lines=lines('Phenology_Monitoring_Transect', 16))

# --- דבורים ---
B = 'service_4c7a2ddffd1d456bb4411bf650fbc21e'
visits = layer(B, 0, ['globalid', 'MonitoringDate', 'MonitoringLineTransectID'], True)
where = {a['globalid']: point(a['_g']) for a in visits}
raw = layer(B, 1, ['parentglobalid', 'LineMonitoringDate', 'BeeType', 'BeeQuantity', 'VegSpecies', 'MonitoringAreaName', 'BeeSpeciesFamily', 'BeeTypeUserInput', 'LineTransectID'])
rows = []
surveys = {day(a['MonitoringDate']) for a in visits if a['MonitoringDate']}
for a in raw:
    d = day(a['LineMonitoringDate'])
    if not d or not a['BeeQuantity']:
        continue
    surveys.add(d)
    # היררכיה: סוג דבורה (לפי גודל) ← משפחה ← סוג מדעי (אנדרנה, מחושית וכו'). הגודל מוסר משם הסוג
    family = a['BeeSpeciesFamily'] or ('דבש' if a['BeeType'] == 'דבש' else '')
    family = 'דבורת הדבש' if family == 'דבש' else 'משפחה לא זוהתה' if not family or family.endswith('ב.מ.') else family
    genus = (a['BeeTypeUserInput'] or '').split(' ')[0]
    genus = 'דבורת הדבש' if family == 'דבורת הדבש' else genus if genus not in ('', 'קטנה', 'בינונית', 'גדולה', 'דבש') else 'סוג לא זוהה'
    # כשלא נרשם שם החלקה, הוא נגזר מאות החתך (F חייץ, G שיחייה, M מרוות, S שדה)
    plot = a['MonitoringAreaName'] or {'F': 'חייץ', 'G': 'שיחייה', 'M': 'מרוות', 'S': 'שדה'}.get(str(a['LineTransectID'] or '')[:1], '')
    rows.append([d, a['BeeType'] or 'לא צוין', family, a['VegSpecies'] or 'לא צוין', plot or 'לא צוין', str(a['LineTransectID'] or ''), int(a['BeeQuantity']), where.get(a['parentglobalid'])])
    rows[-1].insert(-2, genus)
# חלקות וחתכים עם שמותיהם, למפה בדשבורד. שדה ההערות לא נקרא
A = 'BeeMonitoringCypersses2019AreasAndTransects'
ring = lambda cs: [[round(c[0], 5), round(c[1], 5)] for c in cs]
areas = [{'name': r['MonitoringAreaName'] or '', 'rings': [ring(x) for x in r['_g']['rings']]} for r in layer(A, 2, ['MonitoringAreaName'], True) if r['_g']]
transects = [{'id': str(r['MonitoringLineTransectID'] or ''), 'plot': r['MonitoringAreaName'] or '', 'path': ring(r['_g']['paths'][0])} for r in layer(A, 1, ['MonitoringAreaName', 'MonitoringLineTransectID'], True) if r['_g']]
save('bees', ['סוג דבורה', 'משפחה', 'צמח', 'חלקה', 'חתך', 'סוג מדעי'], rows, surveys, source=len(raw), lines=lines(A, 1), areas=areas, transects=transects)
