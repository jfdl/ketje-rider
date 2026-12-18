# Chantiers routiers réels (Bruxelles Mobilité) -> data/chantiers.json, avec la mission « Les frites refroidissent ».
#
# Source : catalogue data.mobility.brussels, jeu « Chantiers et incidents » (Bruxelles Mobilité, licence CC0),
# couche WFS bm_traffic:events (la même que l'API api.mobility.brussels/datasets/v1/traffic/collections/traffic_events).
# Un objet = un point avec la rue (location_fr), l'orientation de la voirie en degrés depuis le nord, les dates de
# début et de fin, et les conséquences sur la circulation (importance 0 à 3, 3 = les deux directions fermées).
# Le jeu ne fait pas l'appariement au réseau routier en direct : ce script le fait une fois et écrit un petit JSON
# statique avec la date de collecte. Le jeu reste jouable si le fichier manque.
#
# Usage, depuis la racine du projet :
#   python3 tools/fetch_chantiers.py              télécharge la source puis écrit data/chantiers.json
#   python3 tools/fetch_chantiers.py --hors-ligne relit sources/chantiers_brut.json (pas de réseau)
import json, math, re, sys, unicodedata, urllib.parse, urllib.request
from datetime import datetime, timezone, timedelta
sys.path.insert(0, 'tools')
from reseau import Reseau, P

WFS = 'https://data.mobility.brussels/geoserver/bm_traffic/wfs'
COUCHE = 'bm_traffic:events'
BRUT = 'sources/chantiers_brut.json'
OUT = 'data/chantiers.json'
DEBUG = '-v' in sys.argv


def telecharge():
    q = {'service': 'WFS', 'version': '2.0.0', 'request': 'GetFeature', 'typeNames': COUCHE,
         'outputFormat': 'application/json', 'srsName': 'EPSG:4326'}
    url = WFS + '?' + urllib.parse.urlencode(q)
    req = urllib.request.Request(url, headers={'User-Agent': 'ketje-rider-tools'})
    with urllib.request.urlopen(req, timeout=120) as r:
        return json.load(r)


# ---------------------------------------------------------------- lecture de la source
def date(v):
    if not v: return None
    v = str(v).replace('Z', '+00:00')
    for f in (None, '%Y-%m-%d', '%d/%m/%Y'):
        try:
            d = datetime.fromisoformat(v) if f is None else datetime.strptime(v[:10], f)
            return d if d.tzinfo else d.replace(tzinfo=timezone.utc)
        except ValueError: pass
    return None


def normalise(f):
    """Un objet de la couche -> dict commun. Champs réellement fournis : voir DONNEES-CHANTIERS.md."""
    p = f.get('properties') or {}
    try: ori = float(p.get('orientation') or 'x')
    except ValueError: ori = None
    if ori is not None and ori < 0: ori = None          # -1 intérieur, -2 extérieur, -3 inconnue, -4 invalide
    return {
        'id': str(p.get('fid')),
        'titre': (p.get('type_fr') or 'Travaux').strip(),
        'rue': (p.get('location_fr') or '').strip(),
        'debut': date(p.get('start_time')), 'fin': date(p.get('end_time')),
        'actif': p.get('is_active'), 'orientation': ori,
        'consequences': [c.strip() for c in (p.get('consequences_fr') or '').split('|') if c.strip()],
        'importance': p.get('importance'),
        'impact': impact(p),
        'geom': f.get('geometry'),
    }


def impact(p):
    """'fermeture' seulement si la source dit explicitement « Les deux directions fermées » (importance 3).
    'restriction' pour une direction ou des bandes fermées/rétrécies, 'hors-chaussee' si rien ne touche la chaussée."""
    c = (p.get('consequences_fr') or '').lower(); imp = str(p.get('importance') or '')
    if 'deux directions fermées' in c or imp == '3': return 'fermeture'
    if imp in ('1', '2') or 'fermée' in c or 'rétrécies' in c: return 'restriction'
    if imp == '0': return 'hors-chaussee'
    return 'inconnu'


# ---------------------------------------------------------------- appariement au réseau du jeu
VOIES_RAPIDES = {'motorway', 'trunk'}       # souvent en tunnel ou à niveaux séparés : on ne s'y risque pas


def lignes(geom):
    """Géométrie GeoJSON -> liste de polylignes en coordonnées du jeu."""
    if not geom: return []
    t, c = geom['type'], geom['coordinates']
    if t == 'Point': return [[P(*c[:2])]]
    if t == 'MultiPoint': return [[P(*q[:2])] for q in c]
    if t == 'LineString': return [[P(*q[:2]) for q in c]]
    if t == 'MultiLineString': return [[P(*q[:2]) for q in l] for l in c]
    if t == 'Polygon': return [[P(*q[:2]) for q in c[0]]]
    if t == 'MultiPolygon': return [[P(*q[:2]) for q in poly[0]] for poly in c]
    return []


def echantillonne(pl, pas=6):
    out = [pl[0]]
    for a, b in zip(pl, pl[1:]):
        n = max(1, int(math.dist(a, b) / pas))
        out += [(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n) for k in range(1, n + 1)]
    return out


def norm(t):
    t = unicodedata.normalize('NFD', t or '').encode('ascii', 'ignore').decode().lower()
    return re.sub(r'[^a-z0-9]+', ' ', t).strip()


def meme_rue(rue, nom):
    if not rue or not nom: return False
    r = norm(rue); parts = [norm(p) for p in nom.split(' - ')] + [norm(nom)]
    return any(r == p or (len(r) > 8 and r in p) for p in parts)


def cap_nord(net, e, i):
    """Cap du segment i de l'arête e en degrés depuis le nord (sens horaire), modulo 180."""
    pts = net.roads[net.edges[e][3]][2]; (ax, az), (bx, bz) = pts[i], pts[i + 1]
    return math.degrees(math.atan2(bx - ax, -(bz - az))) % 180


DIST_MAX = 25        # m entre le point de la source et l'axe de la route du jeu
ECART_CAP = 35       # ° toléré entre l'orientation annoncée et la route
MARGE_CARREFOUR = 14 # m : on ne pose rien à moins de ça d'un carrefour


def apparie(net, ch):
    """Rapproche le point de la source du tronçon le plus plausible. Renvoie ((arête, s0, s1), None) ou (None, raison).
    Critères : même nom de rue, orientation compatible, pas de tronçon concurrent (voie parallèle), pas au carrefour."""
    pls = lignes(ch['geom'])
    if not pls or len(pls[0]) != 1: return None, 'géométrie inattendue (pas un point)'
    x, z = pls[0][0]
    cands = []
    for d, e, i, t, px, pz in net.proches(x, z, DIST_MAX + 15):
        if not meme_rue(ch['rue'], net.nom(e)): continue
        if ch['orientation'] is not None:
            dc = abs(cap_nord(net, e, i) - ch['orientation'] % 180); dc = min(dc, 180 - dc)
            if dc > ECART_CAP: continue
        cands.append((d, e, i, t))
    if not cands: return None, 'rue introuvable près du point (nom ou orientation)'
    d, e, i, t = cands[0]
    if d > DIST_MAX: return None, 'point trop loin de la rue'
    par = [c for c in cands[1:] if c[0] < d + 12 and not partage(net, e, c[1])]
    if par and ch['impact'] != 'fermeture': return None, 'ambigu : voies parallèles du même nom'
    # fermeture des deux directions sur une rue à chaussées séparées : le barrage couvre toutes les chaussées
    if net.classe(e) in VOIES_RAPIDES: return None, 'voie rapide (tunnel ou niveaux séparés possibles)'
    u, v, L, *_ = net.edges[e]
    s = net.abscisse(e, i, t)
    m0 = MARGE_CARREFOUR if net.degre(u) >= 3 else 0
    m1 = MARGE_CARREFOUR if net.degre(v) >= 3 else 0
    if s < m0 or s > L - m1: return None, 'au carrefour'
    s0, s1 = max(m0, s - 15), min(L - m1, s + 15)
    if s1 - s0 < 8: return None, 'tronçon trop court entre deux carrefours'
    return (e, s0, s1), None


def partage(net, a, b):
    ua, va = net.edges[a][:2]; ub, vb = net.edges[b][:2]
    return bool({ua, va} & {ub, vb})


def coupe(p1, p2, p3, p4):
    d = lambda a, b, c: (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
    return d(p1, p2, p3) * d(p1, p2, p4) < 0 and d(p3, p4, p1) * d(p3, p4, p2) < 0


_murs = {}
def murs(x, z):
    """Murs des bâtiments (segments) de la tuile de 1 km qui contient (x, z) et de ses voisines."""
    out = []
    for i in range(int(x // 1000) - 1, int(x // 1000) + 2):
        for j in range(int(z // 1000) - 1, int(z // 1000) + 2):
            if (i, j) not in _murs:
                segs = []
                try:
                    for h, rings in json.load(open(f'data/t/{i}_{j}.json')):
                        for q in rings:
                            pts = [(q[k] / 10, q[k + 1] / 10) for k in range(0, len(q), 2)]
                            segs += list(zip(pts, pts[1:] + pts[:1]))
                except FileNotFoundError: pass
                _murs[(i, j)] = segs
            out += _murs[(i, j)]
    return out


def jusquau_mur(x, z, px, pz, mini, maxi=40):
    """Distance, le long de (px, pz) depuis (x, z), jusqu'au premier mur au-delà de mini. None si aucun avant maxi."""
    best = None
    for (ax, az), (bx, bz) in murs(x, z):
        ex, ez = bx - ax, bz - az; den = px * ez - pz * ex
        if abs(den) < 1e-9: continue
        t = ((ax - x) * ez - (az - z) * ex) / den; u = ((ax - x) * pz - (az - z) * px) / den
        if 0 <= u <= 1 and mini <= t <= maxi and (best is None or t < best): best = t
    return best


def barrage(net, e, s, rue):
    """Barrière en travers de la rue au point s de l'arête e : elle couvre les chaussées parallèles du même nom et
    va jusqu'aux façades de chaque côté, pour qu'on ne puisse pas la contourner par le trottoir ou une placette.
    Renvoie ([x, z, cap, gauche, droite], arêtes coupées) ou (None, raison)."""
    x, z, h = net.point_a(e, s); px, pz = math.cos(h), -math.sin(h)
    cote = {1: net.width(e) / 2 + 2, -1: net.width(e) / 2 + 2}
    for d, e2, i, t, qx, qz in net.proches(x, z, 30):
        if e2 != e and meme_rue(rue, net.nom(e2)) and not partage(net, e, e2):
            o = (qx - x) * px + (qz - z) * pz; sg = 1 if o > 0 else -1
            cote[sg] = max(cote[sg], abs(o) + net.width(e2) / 2 + 2)
    for sg in (1, -1):
        m = jusquau_mur(x, z, px * sg, pz * sg, cote[sg])
        if m is None: return None, 'pas de façade pour fermer la barrière (place ouverte)'
        cote[sg] = m + 0.6                       # la barrière entre un peu dans le mur
    a, b = (x - px * cote[-1], z - pz * cote[-1]), (x + px * cote[1], z + pz * cote[1])
    coupees = set()
    for d, e2, i, t, qx, qz in net.proches(x, z, max(cote.values()) + 2):
        pts = net.roads[net.edges[e2][3]][2]
        if any(coupe(a, b, pts[k], pts[k + 1]) for k in range(net.edges[e2][4], net.edges[e2][5])) or e2 == e:
            if e2 != e and not meme_rue(rue, net.nom(e2)) and net.nom(e2): return None, 'le barrage couperait une autre rue'
            coupees.add(e2)
    return [round(x, 2), round(z, 2), round(h, 4), round(cote[-1], 1), round(cote[1], 1)], coupees


def place(net, cid, e, s0, s1, ferme, rue):
    """Objets à poser : tracé de la zone (axe de la route), largeur, barrages en travers si fermeture."""
    w = net.width(e); zone = []
    n = max(2, int((s1 - s0) / 4) + 1)
    for k in range(n):
        x, z, h = net.point_a(e, s0 + (s1 - s0) * k / (n - 1)); zone += [round(x, 2), round(z, 2)]
    out = {'zone': zone, 'w': w, 'rue': net.nom(e), 'arete': e, 'coupees': set()}
    if ferme:
        out['barrages'] = []
        for s in (s0, s1):
            b, c = barrage(net, e, s, rue or net.nom(e))
            if b is None: return None, c
            out['barrages'].append(b); out['coupees'] |= c
    return out, None


# ---------------------------------------------------------------- mission
def mission(net, e, s0, s1, nom_chantier, interdit=None):
    """Départ ~200 m avant la fermeture, arrivée ~200 m après, le long de la même rue si possible.
    Le chemin direct passe par l'arête fermée ; un détour doit exister et rester raisonnable."""
    u, v, L, *_ = net.edges[e]
    def recule(q, autre, dist):        # avance de dist mètres depuis le nœud q en s'éloignant de l'arête e
        prev_e = e; nom = net.nom(e)
        while True:
            cands = [k for k in net.adj[q] if k != prev_e]
            if not cands: return None
            same = [k for k in cands if net.nom(k) == nom and nom] or cands
            k = min(same, key=lambda k: ecart(angle(net, prev_e, q), angle(net, k, q, sortant=True)))
            Lk = net.edges[k][2]
            if dist <= Lk - 10:
                s = dist if net.edges[k][0] == q else Lk - dist
                return k, max(10, min(Lk - 10, s))
            dist -= Lk; q = net.edges[k][1] if net.edges[k][0] == q else net.edges[k][0]; prev_e = k
    a = recule(u, v, 180); b = recule(v, u, 180)
    if not a or not b: return None
    interdit = frozenset(interdit or {e})
    if a[0] in interdit or b[0] in interdit: return None
    direct, pd = net.trajet(a, b)
    if direct is None or not interdit & set(pd): return None
    detour, pdet = net.trajet(a, b, interdit)
    if DEBUG: print('    mission', nom_chantier, 'direct', round(direct), 'détour', detour and round(detour))
    # le détour doit partir dans le même sens que le chemin direct : on voit la fermeture devant soi et on tourne
    # avant, sans demi-tour dans une rue étroite
    def sortie(p):
        if len(p) < 2: return None
        u0, v0 = net.edges[p[0]][:2]; return u0 if u0 in net.edges[p[1]][:2] else v0
    if detour is not None and sortie(pd) != sortie(pdet): return None
    if detour is None or detour < direct + 100 or detour > 4 * direct or detour > 2000: return None
    x0, z0, h0 = net.point_a(*a); x1, z1, _ = net.point_a(*b)
    # orienter la voiture dans le sens du chemin direct (vers la fermeture), le long de sa rue
    if len(pd) > 1 and sortie(pd) == net.edges[a[0]][0]: h0 += math.pi
    elif len(pd) == 1 and b[1] < a[1]: h0 += math.pi
    chrono = int(round((detour / 7.5 + 25) / 5) * 5)       # ~27 km/h de moyenne + marge pour chercher le chemin
    return {'chantier': nom_chantier, 'depart': [round(x0, 1), round(z0, 1), round(h0, 3)], 'arrivee': [round(x1, 1), round(z1, 1)],
            'rueDepart': net.nom(a[0]), 'rueArrivee': net.nom(b[0]), 'direct': round(direct), 'detour': round(detour), 'chrono': chrono,
            'cheminDetour': [k for k in pdet]}


def ecart(a, b): d = abs(a - b) % (2 * math.pi); return min(d, 2 * math.pi - d)


def angle(net, e, q, sortant=False):
    pts = net.pts(e)
    if pts[0] == q: a, b = pts[0], pts[1]
    else: a, b = pts[-1], pts[-2]
    h = math.atan2(b[0] - a[0], b[1] - a[1])
    return h if sortant else h + math.pi


def demo(net, pres=(280, 130)):
    """Chantier de démonstration : une rue résidentielle près du départ, entre deux carrefours, avec un détour court."""
    cands = []
    for e, (u, v, L, ri, *_ ) in enumerate(net.edges):
        if net.classe(e) not in ('residential', 'tertiary', 'unclassified') or not (70 < L < 220): continue
        if net.degre(u) < 3 or net.degre(v) < 3 or not net.nom(e): continue
        x, z, _ = net.point_a(e, L / 2); d = math.hypot(x - pres[0], z - pres[1])
        if d < 900: cands.append((d, e))
    best, essais = None, 0
    for d, e in sorted(cands):
        L = net.edges[e][2]; s0, s1 = L / 2 - 10, L / 2 + 10
        pl, _ = place(net, 'demo', e, s0, s1, True, net.nom(e))
        if not pl: continue
        if d < 250 or any(max(b[3], b[4]) > net.width(e) / 2 + 5 for b in pl['barrages']): continue   # loin du départ, façades proches
        m = mission(net, e, s0, s1, 'demo', pl['coupees'])
        if m and m['detour'] > m['direct'] + 120:
            if not best or abs(m['detour'] - 700) < abs(best[3]['detour'] - 700): best = (e, s0, s1, m, pl)
            essais += 1
            if essais >= 25: break
    return best


def iso(d): return d and d.astimezone(timezone.utc).isoformat(timespec='minutes').replace('+00:00', 'Z')


def main():
    net = Reseau()
    maintenant = datetime.now(timezone.utc)
    if '--hors-ligne' in sys.argv:
        brut = json.load(open(BRUT)); collecte = brut.get('_collecte') or maintenant.isoformat(timespec='seconds')
    else:
        brut = telecharge(); collecte = maintenant.isoformat(timespec='seconds'); brut['_collecte'] = collecte
        import os; os.makedirs('sources', exist_ok=True); json.dump(brut, open(BRUT, 'w'), ensure_ascii=False)
    tc = datetime.fromisoformat(collecte)
    feats = [normalise(f) for f in brut.get('features', [])]
    print(len(feats), 'objets dans la source')
    out, rejets = [], {}
    for ch in feats:
        if ch['fin'] and ch['fin'] < tc: rejets['terminé'] = rejets.get('terminé', 0) + 1; continue
        if ch['debut'] and ch['debut'] > tc + timedelta(days=30): rejets['commence dans plus de 30 jours'] = rejets.get('commence dans plus de 30 jours', 0) + 1; continue
        r, raison = apparie(net, ch)
        if not r: rejets[raison] = rejets.get(raison, 0) + 1; continue
        e, s0, s1 = r; ferme = ch['impact'] == 'fermeture'
        pl, raison = place(net, ch['id'], e, s0, s1, ferme, ch['rue'])
        if not pl and ferme:
            # fermeture qu'on ne peut pas sceller (place, quai…) : signalée seulement, sans barrière
            rejets['fermeture signalée sans barrière : ' + raison] = rejets.get('fermeture signalée sans barrière : ' + raison, 0) + 1
            ferme = False; pl, raison = place(net, ch['id'], e, s0, s1, False, ch['rue'])
        if not pl: rejets[raison] = rejets.get(raison, 0) + 1; continue
        o = {'id': ch['id'], 'titre': ch['titre'], 'debut': iso(ch['debut']), 'fin': iso(ch['fin']),
             'impact': ch['impact'], 'consequences': ch['consequences'], 'lieu': ch['rue'], 'ferme': ferme}
        o.update(pl); o['_s'] = (s0, s1)
        out.append(o)
    # un seul chantier par tronçon (le premier)
    vus = set(); garde = []
    for o in out:
        if o['arete'] in vus: rejets['doublon sur le même tronçon'] = rejets.get('doublon sur le même tronçon', 0) + 1; continue
        vus.add(o['arete']); garde.append(o)
    print(len(garde), 'chantiers placés ;', 'écartés :', rejets)
    # mission sur un chantier réel fermé, actif à la collecte
    # on préfère un chantier encore valable une semaine, puis un détour d'environ 700 m
    mis, best = None, None
    for o in garde:
        if not o['ferme'] or (o['debut'] and o['debut'] > iso(tc)): continue
        m = mission(net, o['arete'], *o['_s'], o['id'], o['coupees'])
        if not m: print('  pas de mission autour de', o['id'], o['rue']); continue
        dure = not o['fin'] or o['fin'] >= iso(tc + timedelta(days=7))
        cle = (not dure, abs(m['detour'] - 700))
        print('  mission possible :', o['id'], o['rue'], 'fin', o['fin'], 'direct', m['direct'], 'détour', m['detour'])
        if best is None or cle < best: mis, best = m, cle
    dm = demo(net)
    res = {'source': 'Bruxelles Mobilité — Chantiers et incidents, couche ' + COUCHE + ' (data.mobility.brussels), licence CC0',
           'collecte': collecte, 'chantiers': [], 'mission': mis}
    for o in garde:
        o.pop('_s'); o.pop('coupees'); res['chantiers'].append(o)
    if dm:
        e, s0, s1, m, pl = dm; pl.pop('coupees')
        d = {'id': 'demo', 'titre': 'Chantier de démonstration (fictif)', 'debut': None, 'fin': None, 'impact': 'fermeture',
             'consequences': ['Démonstration : fermeture inventée pour la mission'], 'lieu': pl['rue'], 'ferme': True, 'demo': True}
        d.update(pl); res['chantiers'].append(d); res['missionDemo'] = m
    for c in res['chantiers']: c.pop('arete', None)
    for k in ('mission', 'missionDemo'):
        if res.get(k): res[k].pop('cheminDetour', None)
    json.dump(res, open(OUT, 'w'), ensure_ascii=False, separators=(',', ':'))
    print('mission réelle :', mis and {k: mis[k] for k in ('chantier', 'rueDepart', 'direct', 'detour', 'chrono')})
    print('mission démo   :', dm and {k: dm[3][k] for k in ('rueDepart', 'direct', 'detour', 'chrono')})
    print('->', OUT)


if __name__ == '__main__':
    main()
