import pyarrow.parquet as pq, json, math, hashlib, os, shutil
from shapely import from_wkb, prepared
from shapely.geometry import LineString, Polygon, MultiPolygon, Point
from shapely.ops import substring, transform
LAT0,LON0=50.8467,4.3525
KX=111320*math.cos(math.radians(LAT0)); KZ=110574
def P(lon,lat,*a): return ((lon-LON0)*KX, -(lat-LAT0)*KZ)
def proj(g): return transform(lambda x,y,z=None:((x-LON0)*KX, -(y-LAT0)*KZ), g)
div=pq.read_table('sources/div.parquet').to_pylist()
region=[proj(from_wkb(r['geometry'])) for r in div if r['subtype']=='localadmin' and r['region']=='BE-BRU'][0]
communes=[(r['names']['primary'],proj(from_wkb(r['geometry']))) for r in div if r['subtype']=='locality' and r['region']=='BE-BRU']
print(region.geom_type, region.area/1e6, len(communes))
regB=region.buffer(30); prepR=prepared.prep(regB)
x0,z0,x1,z1=[round(v) for v in regB.bounds]
def rings_of(g, tol):
    g=g.simplify(tol); ps=g.geoms if g.geom_type=='MultiPolygon' else [g]
    return [[round(v) for c in p.exterior.coords for v in c] for p in ps]
DRIVE={'motorway':16,'trunk':14,'primary':12,'secondary':10,'tertiary':9,'unclassified':7,'residential':7,'living_street':6,'service':4.5,'pedestrian':7,'unknown':6}
CLS=list(DRIVE)
def removed_ranges(r):
    out=[]
    for f in r['road_flags'] or []:
        if 'is_tunnel' in f['values'] or 'is_indoor' in f['values']: out.append(f['between'] or [0,1])
    for l in r['level_rules'] or []:
        if l['value']<0: out.append(l['between'] or [0,1])
    return out
def keep_parts(line, rem):
    if not rem: return [line]
    rem=sorted(rem); parts=[]; cur=0
    for a,b in rem:
        if a>cur: parts.append((cur,a))
        cur=max(cur,b)
    if cur<1: parts.append((cur,1))
    L=line.length
    return [substring(line,a*L,b*L) for a,b in parts if (b-a)*L>2]
names=[]; nidx={}
def ni(n):
    if not n: return -1
    if n not in nidx: nidx[n]=len(names); names.append(n)
    return nidx[n]
roads=[]
for r in pq.read_table('sources/roads.parquet').to_pylist():
    if r['class'] not in DRIVE: continue
    if r['class']=='service' and not (r['names'] and r['names']['primary']): 
        pass
    g=proj(from_wkb(r['geometry']))
    if not prepR.intersects(g): continue
    for part in keep_parts(g, removed_ranges(r)):
        part=part.intersection(regB)
        for p in getattr(part,'geoms',[part]):
            if p.is_empty or p.geom_type!='LineString' or p.length<1: continue
            p=p.simplify(0.4)
            roads.append([CLS.index(r['class']), ni(r['names'] and r['names']['primary']), [round(v*10) for c in p.coords for v in c[:2]]])
T=1000
def hgt(r, poly):
    if r['height']: return r['height']
    if r['num_floors']: return r['num_floors']*3.3+1
    h=int(hashlib.md5(r['id'].encode()).hexdigest()[:6],16)/0xffffff
    a=poly.area
    if a<25: return 3+h*2
    if a<60: return 6+h*3
    if a<200: return 8+h*7
    return 10+h*8+min(a/500,10)
tiles={}
nb=0
for r in pq.read_table('sources/buildings.parquet').to_pylist():
    g=proj(from_wkb(r['geometry']))
    for pg in (g.geoms if isinstance(g,MultiPolygon) else [g]):
        if pg.geom_type!='Polygon' or pg.area<6: continue
        c=pg.centroid
        if not prepR.contains(c): continue
        pg=pg.simplify(0.2)
        if pg.is_empty or pg.geom_type!='Polygon': continue
        rings=[[round(v*10) for c in list(pg.exterior.coords)[:-1] for v in c[:2]]]+[[round(v*10) for c in list(i.coords)[:-1] for v in c[:2]] for i in pg.interiors]
        tiles.setdefault((math.floor(c.x/T),math.floor(c.y/T)),[]).append([round(hgt(r,pg)*10),rings]); nb+=1
shutil.rmtree('data/t',ignore_errors=True); os.makedirs('data/t')
for (i,j),b in tiles.items(): json.dump(b,open(f'data/t/{i}_{j}.json','w'),separators=(',',':'))
json.dump({'classes':CLS,'widths':[DRIVE[c] for c in CLS],'names':names,'roads':roads,'bounds':[x0,z0,x1,z1],'tile':T,
  'tiles':[[i,j] for (i,j) in tiles],'region':rings_of(region,8),'communes':[[n,rings_of(g,15)] for n,g in communes]},
  open('data/world.json','w'),separators=(',',':'),ensure_ascii=False)
print('roads',len(roads),'names',len(names),'buildings',nb,'tiles',len(tiles))
# addresses
g={}
for r in pq.read_table('sources/addresses.parquet').to_pylist():
    if not r['street'] or not r['number']: continue
    p=from_wkb(r['geometry']); x,z=P(p.x,p.y)
    if not (x0<x<x1 and z0<z<z1): continue
    lv=r['address_levels'] or []
    com=lv[-1]['value'] if lv else ''
    if not lv or lv[0]['value']!='BRU': continue
    d=g.setdefault((r['street'].strip(),com,r['postcode'] or ''),{})
    d.setdefault(r['number'].strip(),(round(x*10),round(z*10)))
out=[[s,c,pc,[v for n,(x,z) in d.items() for v in (n,x,z)]] for (s,c,pc),d in sorted(g.items())]
json.dump(out,open('data/addresses.json','w'),separators=(',',':'),ensure_ascii=False)
print('streets',len(out),'addresses',sum(len(o[3])//3 for o in out))
