# בונה את data/weather.json: משקעים וטמפרטורה לפי חודש.
# מודל: Open-Meteo, תמיד ERA5 (models=era5) כדי שהסדרה תהיה עקבית לאורך כל השנים; הוא מעריך גשם בחסר. מדידה: data/rain-rh.csv (התחנה המטאורולוגית של רמת הנדיב).
# מריצים אחרי עדכון:  python3 tools/build-weather.py
import csv, datetime, json, pathlib, urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
END = datetime.date.today() - datetime.timedelta(days=6)  # הארכיון מתעכב בכמה ימים
URL = ('https://archive-api.open-meteo.com/v1/archive?latitude=32.553&longitude=34.945&start_date=2002-09-01'
       f'&end_date={END}&daily=precipitation_sum,temperature_2m_max,temperature_2m_min&timezone=Asia%2FJerusalem&models=era5')

with urllib.request.urlopen(URL, timeout=180) as r:
    d = json.load(r)['daily']
months = {}
for day, rain, hi, lo in zip(d['time'], d['precipitation_sum'], d['temperature_2m_max'], d['temperature_2m_min']):
    if rain is not None and hi is not None:
        months.setdefault(day[:7], []).append((rain, hi, lo))
model = {m: [round(sum(x[0] for x in v)), round(sum(x[1] for x in v) / len(v), 1), round(sum(x[2] for x in v) / len(v), 1)] for m, v in months.items()}
station = {f"{r['year']}-{int(r['month']):02d}": float(r['mm']) for r in csv.DictReader(open(ROOT / 'data' / 'rain-rh.csv'))}
(ROOT / 'data' / 'weather.json').write_text(json.dumps({'updated': str(END), 'model': model, 'station': station}, separators=(',', ':')))
