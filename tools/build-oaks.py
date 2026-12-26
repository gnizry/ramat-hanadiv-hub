#!/usr/bin/env python3
"""בונה את data/oaks.json לדשבורד ניטור האלונים (oaks.html).
מקורות (ציבוריים): Oaks_Monitoring (טבלה רחבה 2009–2018), RHOaksMonitoringPublicView (דיגומים 2018–2021),
Oaks_Monitoring_Plots (חלקות) ו-OakSeeds (זריעים). לא נקראים שדות הערות, יוצר או עורך."""
import datetime, json, urllib.parse, urllib.request

BASE = 'https://services1.arcgis.com/8lB32dT1LAPsoSlg/arcgis/rest/services/'
WIDE, PUB, PLOTS, SEEDS = 'Oaks_Monitoring/FeatureServer/0', 'RHOaksMonitoringPublicView/FeatureServer', 'Oaks_Monitoring_Plots/FeatureServer/14', 'OakSeeds/FeatureServer/0'


def rows(path, fields, geometry=False):
    out = []
    while True:
        q = urllib.parse.urlencode(dict(where='1=1', outFields=fields, returnGeometry='true' if geometry else 'false', outSR=4326, geometryPrecision=6, resultOffset=len(out), f='json'))
        r = json.load(urllib.request.urlopen(f'{BASE}{path}/query?{q}', timeout=60))
        out += r['features']
        if not r.get('exceededTransferLimit') or not r['features']:
            return out


def pct(v):
    """אחוז תקין 0–100, אחרת None."""
    return int(v) if isinstance(v, (int, float)) and 0 <= v <= 100 else None


def acorns(v):
    """בלוטים: 0 ללא, 1 מעט, 2 בינוני, 3 שפע. ערכים שגויים (כמו שנה) נזרקים."""
    words = {'ללא בלוטים': 0, 'מעט בלוטים': 1, 'כמות בינונית של בלוטים': 2, 'שפע בלוטים': 3}
    return words.get(v, int(v) if isinstance(v, int) and 0 <= v <= 3 else None)


def year(ms):
    return datetime.datetime.fromtimestamp(ms / 1000, datetime.timezone.utc).year if ms else None


# --- עצים: מהתצוגה הציבורית (מצב נוכחי ומיקום) ---
trees = {}
for f in rows(f'{PUB}/0', 'objectid,globalid,LocationPlotID,LocationTreeID,NumberOfTreeStems,TreeHeight,TreeStatus', True):
    a, g = f['attributes'], f.get('geometry')
    if not a['LocationPlotID']:
        continue
    trees[(a['LocationPlotID'], a['LocationTreeID'])] = dict(p=a['LocationPlotID'], t=a['LocationTreeID'], oid=a['objectid'], gid=a['globalid'],
        xy=[g['x'], g['y']] if g else None, stems=a['NumberOfTreeStems'], h=a['TreeHeight'], status=a['TreeStatus'] or '', s={})

# --- 2009–2018 מהטבלה הרחבה: [עלווה, עלים יבשים, מטפסים, בלוטים] ---
FIELDS = {
    2009: ('CanopyDensityPercent2009', 'LevelOfDryLeavesPercent2009', None, None),
    2010: (None, 'LevelOfDryLeavesPercent2010', None, None),
    2011: ('CanopyDensityPercent2011a', 'LevelOfDryLeavesPercent2011a', None, 'PresenceOfAcornsCategory2011a'),
    **{y: (f'CanopyDensityPercent{y}', f'LevelDryLeavesPercent{y}', f'ClimbersOnCanopyPercent{y}', f'PresenceOfAcornsCategory{y}') for y in range(2013, 2019)},
}
names = ['PlotID', 'TreeID'] + sorted({n for v in FIELDS.values() for n in v if n})
for f in rows(WIDE, ','.join(names)):
    a = f['attributes']
    t = trees.get((a['PlotID'], a['TreeID']))
    if not t:
        continue
    for y, (c, d, cl, ac) in FIELDS.items():
        v = [pct(a.get(c)) if c else None, pct(a.get(d)) if d else None, pct(a.get(cl)) if cl else None, acorns(a.get(ac)) if ac else None]
        if any(x is not None for x in v):
            t['s'][y] = v

# --- 2018–2021 מטבלת הדיגומים (ערך קיים בטבלה הרחבה נשמר) ---
by_gid = {t['gid']: t for t in trees.values()}
for f in rows(f'{PUB}/1', 'parentglobalid,SamplingDate,CanopyDensityPercent,LevelDryLeavesPercent,ClimbersOnCanopyPercent,PresenceOfAcorns'):
    a = f['attributes']
    t, y = by_gid.get(a['parentglobalid']), year(a['SamplingDate'])
    if not t or not y:
        continue
    v = [pct(a['CanopyDensityPercent']), pct(a['LevelDryLeavesPercent']), pct(a['ClimbersOnCanopyPercent']), acorns(a['PresenceOfAcorns'])]
    old = t['s'].get(y, [None] * 4)
    t['s'][y] = [o if o is not None else n for o, n in zip(old, v)]

plots = [dict(id=f['attributes']['PlotID'], rings=[[[round(x, 6), round(y, 6)] for x, y in r] for r in f['geometry']['rings']]) for f in rows(PLOTS, 'PlotID', True)]
seeds = [dict(y=year(f['attributes']['SurveyDate']), xy=[f['geometry']['x'], f['geometry']['y']]) for f in rows(SEEDS, 'SurveyDate', True) if f.get('geometry')]
out = dict(updated=datetime.date.today().isoformat(), years=sorted({y for t in trees.values() for y in t['s']}),
           plots=plots, trees=sorted(trees.values(), key=lambda t: (t['p'], t['t'])), seeds=seeds)
with open('data/oaks.json', 'w', encoding='utf-8') as fh:
    json.dump(out, fh, ensure_ascii=False, separators=(',', ':'))
print(len(out['trees']), 'trees', out['years'], len(seeds), 'seedlings', sorted({s['y'] for s in seeds}, key=str))
for y in out['years']:
    v = [t['s'][y][0] for t in trees.values() if y in t['s'] and t['s'][y][0] is not None]
    print(y, len(v), round(sum(v) / len(v), 1) if v else None, sum(1 for x in v if x == 0))
