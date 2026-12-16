import pyarrow.parquet as pq, json, math, os, random, shapely
from shapely import from_wkb, prepared
from shapely.geometry import box, Point, Polygon, MultiPolygon
from shapely.ops import transform, unary_union
LAT0,LON0=50.8467,4.3525
KX=111320*math.cos(math.radians(LAT0)); KZ=110574
def proj(g): return shapely.transform(g, lambda c: __import__('numpy').column_stack(((c[:,0]-LON0)*KX, -(c[:,1]-LAT0)*KZ)))
W=json.load(open('data/world.json')); T=W['tile']
div=pq.read_table('sources/div.parquet').to_pylist()
region=[proj(from_wkb(r['geometry'])) for r in div if r['subtype']=='localadmin' and r['region']=='BE-BRU'][0].buffer(30)
PR=prepared.prep(region)
tiles={}
def tile(i,j): return tiles.setdefault((i,j),{'g0':[],'g1':[],'g2':[],'w':[],'t':[]})
def polys(g):
    if g.is_empty: return []
    if g.geom_type=='Polygon': return [g]
    if hasattr(g,'geoms'): return [p for x in g.geoms for p in polys(x)]
    return []
def add_area(g,key):
    g=g.simplify(0.8)
    if g.is_empty or not PR.intersects(g): return
    g=g.intersection(region)
    x0,z0,x1,z1=g.bounds
    for i in range(math.floor(x0/T),math.floor(x1/T)+1):
        for j in range(math.floor(z0/T),math.floor(z1/T)+1):
            part=g.intersection(box(i*T,j*T,(i+1)*T,(j+1)*T))
            for p in polys(part):
                if p.area<4: continue
                for t in shapely.constrained_delaunay_triangles(p).geoms:
                    tile(i,j)[key]+= [round(v,1) for c in list(t.exterior.coords)[:3] for v in c]
GREEN0={('park',None),('managed','grass'),('horticulture','garden'),('horticulture','flowerbed'),('agriculture','meadow'),('golf',None),('cemetery',None),('horticulture','allotments'),('recreation','playground')}
def gkey(st,cl):
    if st=='park' or st=='golf' or st=='cemetery': return 'g0'
    if (st,cl) in GREEN0: return 'g0'
    if st=='recreation' and cl in ('pitch','track'): return 'g2'
    return None
n=0
for r in pq.read_table('sources/landuse.parquet').to_pylist():
    k=gkey(r['subtype'],r['class'])
    if k: add_area(proj(from_wkb(r['geometry'])),k); n+=1
forests=[]
for r in pq.read_table('sources/land.parquet').to_pylist():
    st,cl=r['subtype'],r['class']; g=proj(from_wkb(r['geometry']))
    if st=='tree':
        if g.geom_type=='Point':
            if PR.contains(g): tile(math.floor(g.x/T),math.floor(g.y/T))['t']+=[round(g.x,1),round(g.y,1)]
        elif 'Line' in g.geom_type:
            L=g.length; d=4
            while d<L:
                p=g.interpolate(d)
                if PR.contains(p): tile(math.floor(p.x/T),math.floor(p.y/T))['t']+=[round(p.x,1),round(p.y,1)]
                d+=9
        continue
    if g.geom_type not in ('Polygon','MultiPolygon'): continue
    if st=='forest': add_area(g,'g1'); forests.append(g)
    elif st in ('grass','shrub','wetland'): add_area(g,'g0')
for r in pq.read_table('sources/water.parquet').to_pylist():
    g=proj(from_wkb(r['geometry']))
    if g.geom_type in ('Polygon','MultiPolygon'): add_area(g,'w')
# scatter trees in forests
random.seed(1)
F=unary_union(forests).intersection(region)
for p in polys(F):
    pp=prepared.prep(p.buffer(-2)); x0,z0,x1,z1=p.bounds
    x=x0
    while x<x1:
        z=z0
        while z<z1:
            q=Point(x+random.uniform(-5,5),z+random.uniform(-5,5))
            if pp.contains(q): tile(math.floor(q.x/T),math.floor(q.y/T))['t']+=[round(q.x,1),round(q.y,1)]
            z+=13
        x+=13
os.makedirs('data/g',exist_ok=True)
for f in os.listdir('data/g'): os.remove('data/g/'+f)
tot=0
for (i,j),d in tiles.items():
    json.dump(d,open(f'data/g/{i}_{j}.json','w'),separators=(',',':')); tot+=len(d['t'])//2
W['gtiles']=[[i,j] for (i,j) in tiles]
json.dump(W,open('data/world.json','w'),separators=(',',':'),ensure_ascii=False)
print('landuse',n,'tiles',len(tiles),'trees',tot)
