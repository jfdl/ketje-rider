# Fritkots (baraques à frites) de la Région de Bruxelles-Capitale, depuis OpenStreetMap (API Overpass).
# Produit data/fritkots.json : [[nom, x, z], ...] dans les coordonnées du jeu (mètres, même projection que prep19.py).
# Usage, depuis la racine du projet :  python3 tools/fetch_fritkots.py
# Données © contributeurs OpenStreetMap, licence ODbL.
import json, math, re, sys, time, urllib.parse, urllib.request

LAT0, LON0 = 50.8467, 4.3525
KX = 111320 * math.cos(math.radians(LAT0)); KZ = 110574
def P(lon, lat): return ((lon - LON0) * KX, -(lat - LAT0) * KZ)

# Une friterie : cuisine=friture (étiquette belge), ou un nom qui le dit clairement.
BB = '50.76,4.235,50.915,4.485'
Q = f'''[out:json][timeout:120];
(nwr["cuisine"~"friture|french_fries|fries",i]({BB});
 nwr["amenity"~"fast_food|restaurant|cafe"]["name"~"frit|frituur|friterie|fritkot",i]({BB}););
out center tags;'''
SERVEURS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter']

def telecharge():
    data = urllib.parse.urlencode({'data': Q}).encode()
    for essai in range(4):
        for url in SERVEURS:
            try:
                req = urllib.request.Request(url, data=data, headers={'User-Agent': 'ketje-rider-tools'})
                with urllib.request.urlopen(req, timeout=150) as r:
                    return json.load(r)['elements']
            except Exception as e:
                print('  échec', url, e, file=sys.stderr)
        time.sleep(10 * (essai + 1))
    sys.exit('Overpass indisponible, réessayer plus tard.')

def dans(x, z, ring):  # point dans un polygone [x0, z0, x1, z1, ...]
    c = False; n = len(ring) // 2; j = n - 1
    for i in range(n):
        xi, zi, xj, zj = ring[2*i], ring[2*i+1], ring[2*j], ring[2*j+1]
        if (zi > z) != (zj > z) and x < (xj - xi) * (z - zi) / (zj - zi) + xi: c = not c
        j = i
    return c

world = json.load(open('data/world.json'))
region = world['region']                     # contour de la Région (mêmes coordonnées)
out, vus = [], set()
for e in telecharge():
    t = e.get('tags', {})
    lat, lon = (e['lat'], e['lon']) if 'lat' in e else (e['center']['lat'], e['center']['lon'])
    x, z = P(lon, lat)
    if not any(dans(x, z, r) for r in region): continue      # hors des 19 communes
    nom = t.get('name', '').split(' - ')[0].strip()
    k = (round(x / 15), round(z / 15))                         # doublons (nœud + bâtiment)
    if k in vus: continue
    vus.add(k); out.append([nom, round(x, 1), round(z, 1)])
out.sort(key=lambda f: (f[1], f[2]))
json.dump(out, open('data/fritkots.json', 'w'), ensure_ascii=False, separators=(',', ':'))
print(len(out), 'fritkots ->', 'data/fritkots.json')
