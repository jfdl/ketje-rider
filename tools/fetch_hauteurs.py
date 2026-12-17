# Télécharge les hauteurs de toits d'urban.brussels (couche WMS URBAN_DCC_ER:Building_height, calculée sur UrbIS 3D).
# Le WFS refuse cette couche, alors on la fait dessiner par le WMS avec un style qui code la hauteur dans le rouge :
# rouge = hauteur en mètres (milieu du pan de toit : moyenne entre son point le plus haut et le plus bas, au-dessus du sol).
# Résultat : sources/hauteurs/{i}_{j}.png, images de 2000 px couvrant 2 km x 2 km (1 px ≈ 1 m), en EPSG:4326.
import os, math, json, urllib.request, urllib.parse, sys
LAT0,LON0=50.8467,4.3525
KX=111320*math.cos(math.radians(LAT0)); KZ=110574
SLD='''<StyledLayerDescriptor version="1.0.0" xmlns="http://www.opengis.net/sld" xmlns:ogc="http://www.opengis.net/ogc"><NamedLayer><Name>URBAN_DCC_ER:Building_height</Name><UserStyle><FeatureTypeStyle><Rule><PolygonSymbolizer><Fill><CssParameter name="fill"><ogc:Function name="Interpolate"><ogc:Div><ogc:Add><ogc:PropertyName>ROOF_HEIGHT_MAX</ogc:PropertyName><ogc:Sub><ogc:PropertyName>ROOF_Z_MIN</ogc:PropertyName><ogc:PropertyName>GROUND_Z_MEAN</ogc:PropertyName></ogc:Sub></ogc:Add><ogc:Literal>2</ogc:Literal></ogc:Div><ogc:Literal>0</ogc:Literal><ogc:Literal>#000000</ogc:Literal><ogc:Literal>255</ogc:Literal><ogc:Literal>#ff0000</ogc:Literal><ogc:Literal>color</ogc:Literal></ogc:Function></CssParameter></Fill></PolygonSymbolizer></Rule></FeatureTypeStyle></UserStyle></NamedLayer></StyledLayerDescriptor>'''
S=2000; T=2000
x0,z0,x1,z1=json.load(open('data/world.json'))['bounds']
os.makedirs('sources/hauteurs',exist_ok=True)
for i in range(math.floor(x0/T),math.ceil(x1/T)):
    for j in range(math.floor(z0/T),math.ceil(z1/T)):
        fn=f'sources/hauteurs/{i}_{j}.png'
        if os.path.exists(fn): continue
        lon0,lon1=LON0+i*T/KX,LON0+(i+1)*T/KX; lat1,lat0=LAT0-j*T/KZ,LAT0-(j+1)*T/KZ
        q=dict(service='WMS',version='1.1.1',request='GetMap',layers='URBAN_DCC_ER:Building_height',srs='EPSG:4326',
               bbox=f'{lon0},{lat0},{lon1},{lat1}',width=S,height=S,format='image/png',transparent='true',
               format_options='antialias:none',sld_body=SLD)
        d=urllib.request.urlopen('https://gis.urban.brussels/geoserver/ows',data=urllib.parse.urlencode(q).encode(),timeout=600).read()
        if not d.startswith(b'\x89PNG'): sys.exit(f'{fn}: {d[:300]}')
        open(fn,'wb').write(d); print(fn,len(d))
