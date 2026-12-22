"""Pick, for each calculator city, the nearest ECCC station that still reports a daily mean temperature.
Source: MSC GeoMet-OGC-API climate-daily / climate-stations (Environment and Climate Change Canada Data Servers End-use Licence).
Usage: python3 build_stations.py <out.json>   (run from the repo root; needs api.weather.gc.ca)
"""
import json, math, sys, time, urllib.parse, urllib.request
API = 'https://api.weather.gc.ca/collections/'
def get(path, **q):
    u = API + path + '/items?' + urllib.parse.urlencode({'f': 'json', **q})
    for i in range(4):
        try: return json.load(urllib.request.urlopen(u, timeout=60))
        except Exception as e:
            if i == 3: raise
            time.sleep(2 * (i + 1))
def km(a, b, c, d):
    a, b, c, d = map(math.radians, (a, b, c, d))
    return 6371 * 2 * math.asin(math.sqrt(math.sin((c-a)/2)**2 + math.cos(a)*math.cos(c)*math.sin((d-b)/2)**2))
cities = json.load(open('src/data/calc/cities.json'))['cities']
norm = {}
out = {'_about': 'Nearest ECCC station with a current daily mean temperature, per city (tools/energuide/build_stations.py).', 'checked': time.strftime('%Y-%m-%d'), 'cities': {}}
START, END = '2025-01-01', '2026-11-30'
DAYS = 699
for c in cities:
    cid = c['eccc']['climateId']
    n = get('climate-stations', CLIMATE_IDENTIFIER=cid, limit=1)['features']
    lon, lat = n[0]['geometry']['coordinates']
    r = 0.9
    fs = get('climate-stations', bbox=f'{lon-r*1.4},{lat-r},{lon+r*1.4},{lat+r}', limit=1000)['features']
    cand = []
    for f in fs:
        p = f['properties']
        if (p.get('DLY_LAST_DATE') or '')[:10] < '2026-11-01': continue
        x, y = f['geometry']['coordinates']
        cand.append((km(lat, lon, y, x), p['CLIMATE_IDENTIFIER'], p['STATION_NAME']))
    cand.sort(); pick = None
    for d, i, name in cand[:9]:
        g = get('climate-daily', CLIMATE_IDENTIFIER=i, datetime=f'{START}/{END}', limit=1000, properties='LOCAL_DATE,MEAN_TEMPERATURE', skipGeometry='true')['features']
        ok = sum(1 for f in g if f['properties'].get('MEAN_TEMPERATURE') is not None)
        if ok >= DAYS * .96: pick = {'id': i, 'name': name.title(), 'km': round(d), 'days': ok}; break
    out['cities'][c['slug']] = pick
    print(c['slug'], pick, flush=True)
json.dump(out, open(sys.argv[1], 'w'), indent=0)
