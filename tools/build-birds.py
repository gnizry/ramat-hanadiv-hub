# בונה את data/birds.json – תמונת מצב קומפקטית של סקר קינון ציפורי השיר לדשבורד.
# מריצים אחרי כל סקר חדש:  python3 tools/build-birds.py
# נקראים רק שדות אקולוגיים. הערות ופרטי עורכים לא נקראים בכלל.
import json, time, datetime, urllib.request, urllib.parse

ROOT = 'https://services1.arcgis.com/8lB32dT1LAPsoSlg/arcgis/rest/services/'
OBS = ROOT + 'Nesting_Birds_Survey_2017_2020_Public/FeatureServer/0'
TRANSECTS = ROOT + 'BirdMonitoringTransects/FeatureServer/0'

def query(url, **p):
    out, offset = [], 0
    while True:
        q = dict({'where': '1=1', 'f': 'json', 'outSR': 4326, 'resultOffset': offset, 'resultRecordCount': 2000, 'orderByFields': 'OBJECTID'}, **p)
        with urllib.request.urlopen(f'{url}/query?' + urllib.parse.urlencode(q), timeout=180) as r:
            d = json.load(r)
        if 'error' in d:
            raise SystemExit(d['error'])
        out += d['features']
        offset += len(d['features'])
        if not d['features'] or (not d.get('exceededTransferLimit') and len(d['features']) < 2000):
            return out

clean = lambda s: ' '.join((s or '').split())
rows = query(OBS, outFields='Date,Year,SPHebName,SPLatinName,Hour,SexAgeDescription,SocialDescription,ActivityDescription')
species, visits, socials, activities, ages, obs = {}, [], [], [], [], []

def idx(lst, v):
    if v not in lst:
        lst.append(v)
    return lst.index(v)

for f in rows:
    a, g = f['attributes'], f.get('geometry')
    name = clean(a['SPHebName'])
    if not name or not a['Date'] or not g:
        continue
    day = datetime.datetime.fromtimestamp(a['Date'] / 1000 + 2 * 3600, datetime.timezone.utc).strftime('%Y-%m-%d')
    year = a['Year'] or int(day[:4])
    latin = clean(a['SPLatinName'])
    if latin or name not in species:
        species[name] = latin or species.get(name, '')
    obs.append((year, idx(visits, day), name, round(g['x'], 5), round(g['y'], 5), a['Hour'],
                idx(socials, clean(a['SocialDescription'])), idx(activities, clean(a['ActivityDescription'])), idx(ages, clean(a['SexAgeDescription']))))

names = sorted(species)
si = {n: i for i, n in enumerate(names)}
years = sorted({o[0] for o in obs})
data = {
    'updated': time.strftime('%Y-%m-%d'), 'years': years, 'species': [[n, species[n]] for n in names],
    'days': visits, 'socials': socials, 'activities': activities, 'ages': ages,
    'transects': [[[round(x, 5), round(y, 5)] for x, y in path] for f in query(TRANSECTS, outFields='TransectID') for path in f['geometry']['paths']],
    # כל תצפית: [אינדקס שנה, אינדקס יום, מין, אורך, רוחב, שעה, הרכב חברתי, התנהגות, מין וגיל]
    'obs': [[years.index(o[0]), o[1], si[o[2]], *o[3:]] for o in sorted(obs, key=lambda o: (o[0], o[1]))],
}
with open('data/birds.json', 'w', encoding='utf-8') as fh:
    json.dump(data, fh, ensure_ascii=False, separators=(',', ':'))
print(len(obs), 'of', len(rows), 'observations', len(names), 'species', len(visits), 'days', years)
print('socials', socials, '\nactivities', activities, '\nages', ages)
