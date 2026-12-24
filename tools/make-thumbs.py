#!/usr/bin/env python3
"""תמונות ממוזערות לדף הנתונים: ציור SVG אחיד לכל שכבה מהנתונים שלה עצמה (assets/thumbs).
להרצה מתיקיית האתר אחרי שינוי ב-config/layers.json:  python3 tools/make-thumbs.py"""
import base64, hashlib, json, math, os, re, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor

PORTAL = 'https://ramathanadiv.maps.arcgis.com'
OUT = 'assets/thumbs'
BORDER = 'abbaafda33bc457998158d8bf818107f'
W, H = 320, 180
PALETTE = ['#2f7fc1', '#e8890c', '#3f9b57', '#b8486b', '#7b61a8', '#c2a020', '#2a9fb8', '#a0673c', '#d9534f', '#5c7f2e']
cfg = json.load(open('config/layers.json', encoding='utf-8'))
cats = cfg['categories'] if isinstance(cfg, dict) else cfg

def key(l):
    return l.get('id') or (f"{l['itemId']}:{l['layerId']}" if l.get('layerId') is not None else l['itemId'])

def file_name(k):
    return re.sub(r'[^A-Za-z0-9_-]', '_', k)

def get(url, params=None, raw=False):
    if params:
        url += '?' + urllib.parse.urlencode(params)
    with urllib.request.urlopen(urllib.parse.quote(url, safe=":/?&=%+,;@()'!*$"), timeout=60) as r:
        b = r.read()
    return b if raw else json.loads(b)

def rings(geom):
    t, c = geom['type'], geom['coordinates']
    if t == 'Point': return 'point', [[c]]
    if t == 'MultiPoint': return 'point', [[p] for p in c]
    if t == 'LineString': return 'line', [c]
    if t == 'MultiLineString': return 'line', c
    if t == 'Polygon': return 'polygon', c
    return 'polygon', [r for p in c for r in p]

def features(url, lid, where):
    out, off = [], 0
    while len(out) < 4000:
        d = get(f'{url}/{lid}/query', {'where': where, 'outFields': '*', 'outSR': 4326, 'f': 'geojson', 'resultOffset': off, 'resultRecordCount': 1000, 'maxAllowableOffset': 0.00004, 'geometryPrecision': 5})
        fs = d.get('features', [])
        out += fs
        off += len(fs)
        if not fs or not (d.get('exceededTransferLimit') or d.get('properties', {}).get('exceededTransferLimit')):
            break
    return [f for f in out if f.get('geometry') and f['geometry'].get('coordinates')]

# הגבול מצויר ברקע של כל התמונות
item = get(f'{PORTAL}/sharing/rest/content/items/{BORDER}', {'f': 'json'})
border_url = re.sub(r'/\d+$', '', item['url'].rstrip('/'))
border = features(border_url, get(border_url, {'f': 'json'})['layers'][0]['id'], '1=1')
PARK = [r for f in border for r in rings(f['geometry'])[1]]
PARK_BOX = [min(p[0] for r in PARK for p in r), min(p[1] for r in PARK for p in r), max(p[0] for r in PARK for p in r), max(p[1] for r in PARK for p in r)]

def frame(box, pad=0.1):
    """תיבה ביחס 16:9 סביב הנתונים (ולא קטנה מדי), והמרה לקואורדינטות התמונה"""
    k = math.cos(math.radians(32.55))
    cx, cy = (box[0] + box[2]) / 2, (box[1] + box[3]) / 2
    w, h = max((box[2] - box[0]) * k, 0.006), max(box[3] - box[1], 0.0034)
    s = min(W * (1 - pad) / w, H * (0.84 - pad) / h)  # שוליים למעלה ולמטה: הכרטיס חותך מעט בגובה
    return lambda p: (W / 2 + (p[0] - cx) * k * s, H / 2 - (p[1] - cy) * s)

def path(parts, xy, close):
    d = []
    for r in parts:
        pts = []
        for p in r:
            x, y = xy(p)
            q = (round(x, 1), round(y, 1))
            if not pts or abs(q[0] - pts[-1][0]) + abs(q[1] - pts[-1][1]) > 0.7:
                pts.append(q)
        if len(pts) > 1:
            d.append('M' + 'L'.join(f'{x:g} {y:g}' for x, y in pts) + ('Z' if close else ''))
    return ''.join(d)

def mix(colour, other, k):
    a, b = [int(colour[i:i + 2], 16) for i in (1, 3, 5)], [int(other[i:i + 2], 16) for i in (1, 3, 5)]
    return '#' + ''.join(f'{round(x + (y - x) * k):02x}' for x, y in zip(a, b))

def svg(colour, xy, body, uid):
    bg = mix(colour, '#ffffff', 0.86)
    grid = ''.join(f'M{x} 0V{H}' for x in range(32, W, 32)) + ''.join(f'M0 {y}H{W}' for y in range(30, H, 30))
    park = path(PARK, xy, True)
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" preserveAspectRatio="xMidYMid slice">'
            f'<rect width="{W}" height="{H}" fill="{bg}"/><path d="{grid}" stroke="{mix(colour, "#ffffff", 0.72)}" stroke-width=".6" fill="none"/>'
            f'<path d="{park}" fill="#fff" fill-opacity=".9" stroke="{mix(colour, "#000000", 0.1)}" stroke-width="1.6" stroke-linejoin="round"/>{body}'
            # קו הגבול חוזר מעל הנתונים, שלא ייעלם מתחת לשכבות שטח
            f'<path d="{park}" fill="none" stroke="#1f2f36" stroke-opacity=".6" stroke-width="1.1" stroke-linejoin="round"/></svg>')

def colour_field(fs, l, renderer):
    """שדה לצביעה לפי ערכים: מה-renderer של השירות, מהקונפיג, או שדה טקסט עם מעט ערכים שונים"""
    props = [f.get('properties') or {} for f in fs]
    for name in [l.get('unitField'), l.get('iconField'), (renderer or {}).get('field1'), (renderer or {}).get('field')]:
        if name and len({p.get(name) for p in props}) > 1:
            return name
    for name in (props[0] if props else {}):
        if re.search(r'objectid|fid|globalid|date|creat|edit|shape', name, re.I):
            continue
        values = {p.get(name) for p in props}
        if 2 <= len(values) <= 10 and len(values) < len(props) * 0.6 and all(isinstance(v, str) or v is None for v in values):
            return name

def draw_vector(fs, l, colour, renderer, title):
    boxes = [p for f in fs for r in rings(f['geometry'])[1] for p in r]
    box = [min(p[0] for p in boxes), min(p[1] for p in boxes), max(p[0] for p in boxes), max(p[1] for p in boxes)]
    # נתונים הרחק מהפארק (נקודה חריגה) לא יקטינו את כל השאר
    xs, ys = sorted(p[0] for p in boxes), sorted(p[1] for p in boxes)
    cut = len(xs) // 100
    if cut:
        box = [xs[cut], ys[cut], xs[-1 - cut], ys[-1 - cut]]
    # שכבה שנמצאת בתחום רמת הנדיב ממוסגרת תמיד לפי גבול הפארק, כדי שרואים את מקומה והיקפה במרחב
    mx, my = (PARK_BOX[2] - PARK_BOX[0]) * 0.15, (PARK_BOX[3] - PARK_BOX[1]) * 0.15
    local = box[0] >= PARK_BOX[0] - mx and box[1] >= PARK_BOX[1] - my and box[2] <= PARK_BOX[2] + mx and box[3] <= PARK_BOX[3] + my
    xy = frame(PARK_BOX, 0.02) if local else frame(box)
    kind = rings(fs[0]['geometry'])[0]
    field = colour_field(fs, l, renderer)
    values = sorted({str((f.get('properties') or {}).get(field)) for f in fs}) if field else []
    shift = int(hashlib.md5(title.encode()).hexdigest(), 16) % len(PALETTE)
    dark = mix(colour, '#000000', 0.15)
    def tone(f):
        if not field:
            return dark
        return PALETTE[(values.index(str((f.get('properties') or {}).get(field))) + shift) % len(PALETTE)]
    groups = {}
    for i, f in enumerate(fs):
        c = tone(f)
        if kind == 'polygon' and not field:
            c = mix(colour, '#ffffff', (i * 37 % 5) * 0.13)
        groups.setdefault(c, []).extend(rings(f['geometry'])[1])
    body = ''
    for c, parts in groups.items():
        if kind == 'polygon':
            body += f'<path d="{path(parts, xy, True)}" fill="{c}" fill-opacity=".78" fill-rule="evenodd" stroke="{mix(c, "#000000", 0.35)}" stroke-width=".8" stroke-linejoin="round"/>'
        elif kind == 'line':
            d = path(parts, xy, False)
            body += f'<path d="{d}" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><path d="{d}" fill="none" stroke="{c}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>'
        else:
            seen, r = set(), 6 if len(fs) < 25 else 4.2 if len(fs) < 150 else 2.6 if len(fs) < 900 else 1.7
            for (p,) in parts:
                x, y = xy(p)
                cell = (round(x / r), round(y / r))
                if cell not in seen:
                    seen.add(cell)
                    body += f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{r}" fill="{c}" stroke="#fff" stroke-width="{0.5 if r < 3 else 1.3}"/>'
    return svg(colour, xy, body, title)

def draw_image(url, colour):
    """תצלום או אריחים: תמונה של שטח הפארק מהשירות, מוטמעת בתוך ה-SVG"""
    xy = frame(PARK_BOX, 0.04)
    a, b = xy((PARK_BOX[0], PARK_BOX[3])), xy((PARK_BOX[2], PARK_BOX[1]))
    info = get(url, {'f': 'json'})
    def merc(lon, lat):
        return (lon * 20037508.34 / 180, math.log(math.tan((90 + lat) * math.pi / 360)) * 6378137)
    if info.get('singleFusedMapCache') or info.get('tileInfo'):
        z = 14
        n = 2 ** z
        tx = int((( PARK_BOX[0] + PARK_BOX[2]) / 2 + 180) / 360 * n)
        ty = int((1 - math.asinh(math.tan(math.radians((PARK_BOX[1] + PARK_BOX[3]) / 2))) / math.pi) / 2 * n)
        img = get(f'{url}/tile/{z}/{ty}/{tx}', raw=True)
        place = f'x="0" y="{(H - W) / 2}" width="{W}" height="{W}"'
    else:
        lo, hi = merc(PARK_BOX[0], PARK_BOX[1]), merc(PARK_BOX[2], PARK_BOX[3])
        op = 'exportImage' if 'ImageServer' in url else 'export'
        img = get(f'{url}/{op}', {'bbox': f'{lo[0]},{lo[1]},{hi[0]},{hi[1]}', 'bboxSR': 3857, 'imageSR': 3857, 'size': f'{int(b[0] - a[0])},{int(b[1] - a[1])}', 'format': 'jpg', 'f': 'image'}, raw=True)
        place = f'x="{a[0]:.1f}" y="{a[1]:.1f}" width="{b[0] - a[0]:.1f}" height="{b[1] - a[1]:.1f}"'
    if len(img) < 800 or img[:1] == b'{':
        raise ValueError('no image')
    mime = 'png' if img[:4] == b'\x89PNG' else 'jpeg'
    body = f'<image {place} href="data:image/{mime};base64,{base64.b64encode(img).decode()}" preserveAspectRatio="none"/><path d="{path(PARK, xy, True)}" fill="none" stroke="#fff" stroke-width="1.6"/>'
    return svg(colour, xy, body, url)

def draw_plain(colour, title):
    """טבלה או שכבה בלי גאומטריה: דגם עמודות ייחודי לפי השם"""
    h = hashlib.md5(title.encode()).digest()
    body = '<rect x="70" y="34" width="180" height="112" rx="10" fill="#fff" stroke="%s"/>' % mix(colour, '#ffffff', 0.4)
    for i in range(5):
        y = 50 + i * 19
        body += f'<rect x="84" y="{y}" width="{40 + h[i] % 60}" height="8" rx="4" fill="{mix(colour, "#ffffff", 0.15 + i * 0.1)}"/><rect x="200" y="{y}" width="{14 + h[i + 5] % 22}" height="8" rx="4" fill="{mix(colour, "#ffffff", 0.55)}"/>'
    return svg(colour, frame(PARK_BOX), body, title)

def one(job):
    cat, l = job
    k, colour = key(l), l.get('color') or cat.get('color') or '#0e6b87'
    colour = colour if re.fullmatch(r'#[0-9a-fA-F]{6}', colour) else '#0e6b87'
    try:
        item_id = l.get('sourceItemId') if l.get('download') is False else l['itemId']
        item = get(f'{PORTAL}/sharing/rest/content/items/{l["itemId"]}', {'f': 'json'})
        url = (item.get('url') or '').rstrip('/').replace('http://', 'https://')
        if 'FeatureServer' in url:
            m = re.search(r'/(\d+)$', url)
            base = url[:m.start()] if m else url
            lid = l.get('layerId')
            if lid is None:
                lid = int(m.group(1)) if m else get(base, {'f': 'json'})['layers'][0]['id']
            meta = get(f'{base}/{lid}', {'f': 'json'})
            fs = features(base, lid, l.get('where') or '1=1') if meta.get('geometryType') else []
            out = draw_vector(fs, l, colour, (meta.get('drawingInfo') or {}).get('renderer'), l['title']) if fs else draw_plain(colour, l['title'])
        elif url:
            out = draw_image(url, colour)
        else:
            out = draw_plain(colour, l['title'])
        ok = True
    except Exception as e:
        out, ok = draw_plain(colour, l['title']), f'{type(e).__name__}: {e}'
    open(f'{OUT}/{file_name(k)}.svg', 'w', encoding='utf-8').write(out)
    return k, l['title'], ok

os.makedirs(OUT, exist_ok=True)
jobs = {key(l): (c, l) for c in cats for l in c['layers'] if l.get('download') is not False or l.get('sourceItemId')}
with ThreadPoolExecutor(6) as pool:
    results = list(pool.map(one, jobs.values()))
json.dump(sorted(file_name(k) for k, _, _ in results), open(f'{OUT}/index.json', 'w'))
for k, title, ok in results:
    if ok is not True:
        print('plain:', title, ok)
print(len(results), 'thumbnails')
