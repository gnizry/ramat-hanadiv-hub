# בונה את data/herb.json – תמונת מצב קומפקטית של סקר העשבוניים לדשבורד (154 אלף רשומות בקובץ אחד קטן).
# מריצים אחרי כל דיגום חדש:  python3 tools/build-herb.py
# נקראים רק שדות אקולוגיים. שמות בוטנאים, טכנאים, הערות ופרטי עורכים לא נקראים בכלל.
import json, time, datetime, urllib.request, urllib.parse

BASE = 'https://services1.arcgis.com/8lB32dT1LAPsoSlg/arcgis/rest/services/HerbationMonitoringPublicView/FeatureServer/'

def query(layer, **p):
    out, offset = [], 0
    while True:
        q = dict({'where': '1=1', 'f': 'json', 'resultOffset': offset, 'resultRecordCount': 2000, 'orderByFields': 'OBJECTID'}, **p)
        with urllib.request.urlopen(f'{BASE}{layer}/query?' + urllib.parse.urlencode(q), timeout=180) as r:
            d = json.load(r)
        if 'error' in d:
            raise SystemExit(d['error'])
        out += d['features']
        offset += len(d['features'])
        if not d.get('exceededTransferLimit') and len(d['features']) < 2000:
            return out

r6 = lambda c: [round(c[0], 6), round(c[1], 6)]
plot_f = query(3, outFields='HerbationMonitoringPlotName,HerbationMonitoringPlotNameEng,HerbationMonitoringPlotTreatmen', outSR=4326)
plots = [{'name': f['attributes']['HerbationMonitoringPlotName'].strip(), 'habitat': f['attributes']['HerbationMonitoringPlotNameEng'],
          'treatment': f['attributes']['HerbationMonitoringPlotTreatmen'], 'rings': [[r6(c) for c in ring] for ring in f['geometry']['rings']]} for f in plot_f]
plots.sort(key=lambda p: (p['habitat'], p['treatment']))
pi = {p['name']: i for i, p in enumerate(plots)}

transects = []
for f in query(2, outFields='TransectName,TransectPlotNameHeb', outSR=4326):
    plot, number = ' '.join(f['attributes']['TransectName'].split()).rsplit(' ', 1)  # "גריגה רעיה 3"
    transects.append({'p': pi[plot], 't': int(number), 'line': [r6(c) for c in f['geometry']['paths'][0]]})

quads = {}
for f in query(1, outFields='QuadrantSiteName,QuadrantTransectID,QuadrantID', outSR=4326):
    a, ring = f['attributes'], f['geometry']['rings'][0][:-1]
    quads[f"{pi[a['QuadrantSiteName'].strip()]}.{a['QuadrantTransectID']}.{a['QuadrantID']}"] = r6([sum(c[0] for c in ring) / len(ring), sum(c[1] for c in ring) / len(ring)])

def rock(s):  # "5 to 10" -> 7.5
    try:
        lo, hi = s.split(' to ')
        return (int(lo) + int(hi)) / 2
    except (ValueError, AttributeError):
        return None

groups, species, visits = [], {}, {}
for f in query(6, outFields='QuadrantSpSiteName,QuadrantSpTransectID,QuadrantSpQuadrantID,QuadrantSpDateAndTime,QuadrantSpSpecies,QuadrantSpFuncGroupHeb,QuadrantSpRockCoverPercentage'):
    a = f['attributes']
    site, name = (a['QuadrantSpSiteName'] or '').strip(), ' '.join((a['QuadrantSpSpecies'] or '').split())
    if site not in pi or not a['QuadrantSpDateAndTime']:
        continue
    year = datetime.datetime.fromtimestamp(a['QuadrantSpDateAndTime'] / 1000, datetime.timezone.utc).year
    key = (pi[site], a['QuadrantSpTransectID'], a['QuadrantSpQuadrantID'], year)
    v = visits.setdefault(key, [rock(a['QuadrantSpRockCoverPercentage']), set()])
    if not name:
        continue
    g = (a['QuadrantSpFuncGroupHeb'] or '').strip() or 'לא ידוע'
    if g not in groups:
        groups.append(g)
    species.setdefault(name, g)
    v[1].add(name)

names = sorted(species)
si = {n: i for i, n in enumerate(names)}
years = sorted({k[3] for k in visits})
data = {
    'updated': time.strftime('%Y-%m-%d'), 'plots': plots, 'transects': transects, 'quads': quads, 'years': years,
    'groups': groups, 'species': [[n, groups.index(species[n])] for n in names],
    # כל ביקור: [חלקה, חתך, ריבוע, אינדקס שנה, כיסוי סלע, מינים...]
    'visits': [[k[0], k[1], k[2], years.index(k[3]), v[0]] + sorted(si[n] for n in v[1]) for k, v in sorted(visits.items())],
}
with open('data/herb.json', 'w', encoding='utf-8') as fh:
    json.dump(data, fh, ensure_ascii=False, separators=(',', ':'))
print(len(plots), 'plots', len(transects), 'transects', len(quads), 'quadrats', len(visits), 'visits', len(names), 'species', years, groups)
