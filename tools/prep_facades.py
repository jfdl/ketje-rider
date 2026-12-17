# Relie chaque fiche de l'Inventaire du patrimoine (urban.brussels) au bâtiment du jeu qui la contient
# et écrit data/f/{i}_{j}.json = [[index du bâtiment dans t/{i}_{j}.json, style, année], ...]
# Styles : 1 néoclassique, 2 éclectique, 3 art nouveau, 4 art déco, 5 moderniste,
#          6 beaux-arts, 7 néo-flamand / néogothique, 8 béton (brutalisme, postmoderne), 9 pittoresque / régionaliste
import json, math, os, glob, collections
from shapely.geometry import Polygon, Point
from shapely import STRtree
LAT0,LON0=50.8467,4.3525
KX=111320*math.cos(math.radians(LAT0)); KZ=110574
FAM={1:['Néoclassicisme','Empire','Architecture traditionnelle','Architecture traditionaliste','Louis-Philippe','Régence',
        'Néoclassicisme (du 18e siècle)','Second Empire','Baroque classicisant'],
     2:['Éclectisme','Éclectisme tardif','Néo-Renaissance','Néo-baroque','Historicisme','Baroque','Rococo','Mauresque','Néo-égyptien'],
     3:['Art nouveau','Sécession viennoise'],
     4:['Art Déco','Paquebot',"École d'Amsterdam",'Classicisme moderne','Nieuwe eenvoud'],
     5:['Modernisme','Fonctionnalisme','Pré-modernisme'],
     6:['Beaux-Arts'],
     7:['Néo-Renaissance flamande','Néogothique','Néo-roman','Gothique','Renaissance flamande','Roman'],
     8:['Brutalisme','Postmodernisme','Architecture high-tech',"Architecture d'intégration"],
     9:['Architecture régionaliste','Architecture pittoresque','Architecture rurale']}
S2F={s:k for k,v in FAM.items() for s in v}
def year(b):
    try: return int(str(b)[:4])
    except: return 0
def family(style,y):
    if 'Art nouveau' in (style or ''): return 3
    for s in (style or '').split(','):
        f=S2F.get(s.strip())
        if f: return f
    if not y: return 0
    return 1 if y<1860 else 2 if y<1915 else 4 if y<1940 else 5 if y<1970 else 8
F=json.load(open('sources/inventaire.json'))
pts=collections.defaultdict(list)
for f in F:
    if not f['geometry']: continue
    lon,lat=f['geometry']['coordinates'][:2]; x,z=(lon-LON0)*KX,-(lat-LAT0)*KZ
    p=f['properties']; y=year(p['BULT']); fa=family(p['STYLE_FR'],y)
    if fa: pts[(math.floor(x/1000),math.floor(z/1000))].append((x,z,fa,y))
os.makedirs('data/f',exist_ok=True)
for fn in glob.glob('data/f/*.json'): os.remove(fn)
n=hit=0
for fn in sorted(glob.glob('data/t/*.json')):
    k=os.path.basename(fn)[:-5]; i,j=map(int,k.split('_'))
    P=pts.get((i,j))
    if not P: continue
    B=json.load(open(fn)); polys=[]
    for h10,rings in B:
        r=[(rings[0][q]/10,rings[0][q+1]/10) for q in range(0,len(rings[0]),2)]
        polys.append(Polygon(r) if len(r)>=3 else Point(r[0]))
    tree=STRtree(polys); got=collections.defaultdict(list)
    for x,z,fa,y in P:
        n+=1; pt=Point(x,z)
        c=[q for q in tree.query(pt,predicate='intersects')]
        if not c:
            q=tree.nearest(pt)
            if q is None or polys[q].distance(pt)>6: continue
            c=[q]
        got[int(c[0])].append((fa,y)); hit+=1
    out=[]
    for b,L in sorted(got.items()):
        fa=collections.Counter(a for a,_ in L).most_common(1)[0][0]
        ys=[y for a,y in L if a==fa and y]; out.append([b,fa,min(ys) if ys else 0])
    json.dump(out,open(f'data/f/{k}.json','w'),separators=(',',':'))
json.dump(sorted(os.path.basename(f)[:-5] for f in glob.glob('data/f/*_*.json')),open('data/f/index.json','w'))
print(f'{hit}/{n} fiches reliées à un bâtiment, {len(glob.glob("data/f/*.json"))} tuiles')
