# Réseau routier du jeu (data/world.json) sous forme de graphe, pour les chantiers et les missions.
# Coordonnées du jeu : mètres, x vers l'est, z vers le sud, origine Grand-Place (même projection que prep19.py).
import heapq, json, math
from collections import defaultdict

LAT0, LON0 = 50.8467, 4.3525
KX = 111320 * math.cos(math.radians(LAT0)); KZ = 110574
def P(lon, lat): return ((lon - LON0) * KX, -(lat - LAT0) * KZ)


class Reseau:
    """Graphe des routes carrossables. Un nœud = un point partagé par plusieurs routes ou une extrémité."""

    def __init__(self, path='data/world.json'):
        w = json.load(open(path))
        self.w = w
        self.classes = w['classes']; self.widths = w['widths']; self.names = w['names']
        ped = self.classes.index('pedestrian')
        self.roads = []                                # (classe, nom, [(x, z), ...]) en mètres
        for c, n, p in w['roads']:
            self.roads.append((c, n, [(p[i] / 10, p[i + 1] / 10) for i in range(0, len(p), 2)]))
        self.car = [i for i, r in enumerate(self.roads) if r[0] != ped]
        # nœuds : extrémités + points communs à plusieurs routes
        cnt = defaultdict(int)
        for ri in self.car:
            for q in set(self.roads[ri][2]): cnt[q] += 1
        ends = set()
        for ri in self.car:
            pts = self.roads[ri][2]; ends.add(pts[0]); ends.add(pts[-1])
        self.is_node = lambda q: q in ends or cnt[q] > 1
        # arêtes : (u, v, longueur, route, i0, i1)
        self.edges = []; self.adj = defaultdict(list)
        for ri in self.car:
            pts = self.roads[ri][2]; i0 = 0; L = 0
            for i in range(1, len(pts)):
                L += math.dist(pts[i - 1], pts[i])
                if self.is_node(pts[i]) or i == len(pts) - 1:
                    if pts[i0] != pts[i]:
                        e = len(self.edges); self.edges.append((pts[i0], pts[i], L, ri, i0, i))
                        self.adj[pts[i0]].append(e); self.adj[pts[i]].append(e)
                    i0 = i; L = 0
        # grille des segments pour les recherches de proximité
        self.SC = 25; self.grid = defaultdict(list)
        for e, (u, v, L, ri, i0, i1) in enumerate(self.edges):
            pts = self.roads[ri][2]
            for i in range(i0, i1):
                (ax, az), (bx, bz) = pts[i], pts[i + 1]
                for a in range(int(min(ax, bx) // self.SC), int(max(ax, bx) // self.SC) + 1):
                    for b in range(int(min(az, bz) // self.SC), int(max(az, bz) // self.SC) + 1):
                        self.grid[(a, b)].append((e, i))

    def degre(self, q): return len(self.adj[q])

    # ruelles et voies de service : très étroites dans le jeu (virages entre deux façades), on ne compte pas dessus
    # pour calculer le détour d'une mission ; le joueur peut quand même les prendre
    ETROITES = ('living_street', 'service')
    def etroite(self, e): return self.classe(e) in self.ETROITES

    def width(self, e): return self.widths[self.roads[self.edges[e][3]][0]]
    def classe(self, e): return self.classes[self.roads[self.edges[e][3]][0]]
    def nom(self, e):
        n = self.roads[self.edges[e][3]][1]; return self.names[n] if n >= 0 else ''
    def pts(self, e):
        u, v, L, ri, i0, i1 = self.edges[e]; return self.roads[ri][2][i0:i1 + 1]

    def proches(self, x, z, r):
        """Segments à moins de r mètres : liste de (distance, arête, index du point, t, px, pz), triée."""
        out = {}; s = self.SC
        for a in range(int((x - r) // s), int((x + r) // s) + 1):
            for b in range(int((z - r) // s), int((z + r) // s) + 1):
                for e, i in self.grid.get((a, b), ()):
                    pts = self.roads[self.edges[e][3]][2]
                    (ax, az), (bx, bz) = pts[i], pts[i + 1]
                    dx, dz = bx - ax, bz - az; L2 = dx * dx + dz * dz
                    t = max(0, min(1, ((x - ax) * dx + (z - az) * dz) / L2)) if L2 else 0
                    px, pz = ax + dx * t, az + dz * t; d = math.hypot(x - px, z - pz)
                    if d <= r and (e not in out or d < out[e][0]): out[e] = (d, e, i, t, px, pz)
        return sorted(out.values())

    def abscisse(self, e, i, t):
        """Distance depuis le début de l'arête jusqu'au point (i, t)."""
        u, v, L, ri, i0, i1 = self.edges[e]; pts = self.roads[ri][2]; s = 0
        for k in range(i0, i): s += math.dist(pts[k], pts[k + 1])
        return s + t * math.dist(pts[i], pts[i + 1])

    def point_a(self, e, s):
        """Point et cap (atan2(dx, dz), comme le jeu) à s mètres du début de l'arête."""
        pts = self.pts(e)
        for k in range(len(pts) - 1):
            L = math.dist(pts[k], pts[k + 1])
            if s <= L or k == len(pts) - 2:
                t = max(0, min(1, s / L if L else 0)); (ax, az), (bx, bz) = pts[k], pts[k + 1]
                return ax + (bx - ax) * t, az + (bz - az) * t, math.atan2(bx - ax, bz - az)
            s -= L

    def dijkstra(self, src, interdit=frozenset(), cible=None, limite=8000):
        """src = {nœud: distance initiale}. Renvoie (dist, précédent)."""
        dist = dict(src); prev = {}; h = [(d, q) for q, d in src.items()]; heapq.heapify(h)
        while h:
            d, q = heapq.heappop(h)
            if d > dist.get(q, 1e18) or d > limite: continue
            if cible is not None and q in cible: break
            for e in self.adj[q]:
                if e in interdit or self.etroite(e): continue
                u, v, L, *_ = self.edges[e]; o = v if q == u else u
                nd = d + L
                if nd < dist.get(o, 1e18): dist[o] = nd; prev[o] = (q, e); heapq.heappush(h, (nd, o))
        return dist, prev

    def trajet(self, a, b, interdit=frozenset()):
        """Plus court chemin entre deux points sur arêtes : a = (arête, s). Renvoie (longueur, [arêtes])."""
        ea, sa = a; eb, sb = b
        if ea == eb and ea not in interdit: direct = abs(sa - sb)
        else: direct = None
        if ea in interdit or eb in interdit:
            # le point lui-même est sur l'arête fermée : on autorise seulement la portion du bon côté
            pass
        ua, va, La, *_ = self.edges[ea]; ub, vb, Lb, *_ = self.edges[eb]
        src = {ua: sa, va: La - sa}
        if ua == va: src = {ua: min(sa, La - sa)}
        dist, prev = self.dijkstra(src, interdit | {ea}, cible=None, limite=10000)
        best = (1e18, None)
        for q, extra in ((ub, sb), (vb, Lb - sb)):
            if q in dist and dist[q] + extra < best[0]: best = (dist[q] + extra, q)
        if direct is not None and direct <= best[0]: return direct, [ea]
        if best[1] is None: return None, []
        path = [eb]; q = best[1]
        while q in prev: q, e = prev[q]; path.append(e)
        path.append(ea)
        return best[0], path[::-1]
