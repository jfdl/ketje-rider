import pyarrow.dataset as ds, pyarrow.fs as fs, pyarrow.compute as pc, pyarrow.parquet as pq, sys, os
import os; os.makedirs("sources", exist_ok=True)
# Accès anonyme au bucket public d'Overture Maps. Variables optionnelles : HTTPS_PROXY, CA_BUNDLE (certificat d'un proxy).
_kw={}
if os.environ.get('CA_BUNDLE'): _kw['tls_ca_file_path']=os.environ['CA_BUNDLE']
if os.environ.get('HTTPS_PROXY'): _kw['proxy_options']=os.environ['HTTPS_PROXY']
s3=fs.S3FileSystem(anonymous=True, region='us-west-2', **_kw)
R='overturemaps-us-west-2/release/2026-11-18.0'
W,S,E,N=4.235,50.760,4.485,50.915
F=lambda k: pc.field(('bbox',k))
bb=(F('xmin')<E)&(F('xmax')>W)&(F('ymin')<N)&(F('ymax')>S)
def get(path, cols, extra, out):
    d=ds.dataset(f'{R}/{path}/', filesystem=s3, format='parquet')
    f=bb if extra is None else bb&extra
    t=d.to_table(columns=cols, filter=f); pq.write_table(t,out); print(out,t.num_rows,flush=True)
w=sys.argv[1]
if w=='div': get('theme=divisions/type=division_area',['id','subtype','class','names','country','region','geometry'],pc.field('country')=='BE','sources/div.parquet')
if w=='roads': get('theme=transportation/type=segment',['id','class','names','geometry','road_flags','level_rules'],pc.field('subtype')=='road','sources/roads.parquet')
if w=='bld': get('theme=buildings/type=building',['id','height','num_floors','geometry'],None,'sources/buildings.parquet')
if w=='addr': get('theme=addresses/type=address',['street','number','postcode','address_levels','geometry'],pc.field('country')=='BE','sources/addresses.parquet')
if w=='landuse': get('theme=base/type=land_use',['subtype','class','geometry'],None,'sources/landuse.parquet')
if w=='land': get('theme=base/type=land',['subtype','class','geometry'],None,'sources/land.parquet')
if w=='water': get('theme=base/type=water',['subtype','class','geometry'],None,'sources/water.parquet')
