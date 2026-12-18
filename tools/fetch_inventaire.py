# Télécharge l'Inventaire du patrimoine architectural (urban.brussels, WFS) dans sources/inventaire.json
import json, urllib.request
B=("https://gis.urban.brussels/geoserver/ows?service=WFS&version=2.0.0&request=GetFeature"
   "&typeNames=URBAN_DCH_IBH:Irismonument_inventory&outputFormat=application/json&srsName=EPSG:4326"
   "&propertyName=GEOMETRY,ID_BATI_DMS,STYLE_FR,BULT,TYPO_FR,STREET_FR,NUMBER,NOM_FR,URL_FR&sortBy=ID_BATI_DMS&count=10000")
F=[]
while True:
    d=json.load(urllib.request.urlopen(f"{B}&startIndex={len(F)}",timeout=300))
    F+=d['features']; print(len(F),'/',d['numberMatched'])
    if not d['features'] or len(F)>=d['numberMatched']: break
json.dump(F,open('sources/inventaire.json','w'))
