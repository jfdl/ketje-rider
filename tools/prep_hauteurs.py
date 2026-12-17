# Remplace la hauteur des bâtiments de data/t/ par la hauteur mesurée par urban.brussels (sources/hauteurs/, voir fetch_hauteurs.py).
# Pour chaque bâtiment : 70e centile des pixels sous son empreinte. Si moins d'un quart de l'empreinte est couvert,
# on garde la hauteur d'Overture. À lancer après prep19.py (les index des bâtiments ne changent pas, data/f/ reste valable).
import json, glob, os, math
import numpy as np
from PIL import Image, ImageDraw
T=2000
imgs={}
def img(i,j):
    if (i,j) not in imgs:
        fn=f'sources/hauteurs/{i}_{j}.png'
        if os.path.exists(fn):
            a=np.array(Image.open(fn).convert('RGBA')); imgs[(i,j)]=np.where((a[...,3]>0)&(a[...,0]<255),a[...,0],0).astype(np.uint8)
        else: imgs[(i,j)]=None
    return imgs[(i,j)]
def crop(x0,z0,x1,z1):
    out=np.zeros((z1-z0,x1-x0),np.uint8)
    for i in range(math.floor(x0/T),math.floor((x1-1)/T)+1):
        for j in range(math.floor(z0/T),math.floor((z1-1)/T)+1):
            a=img(i,j)
            if a is None: continue
            ax0,az0=max(x0,i*T),max(z0,j*T); ax1,az1=min(x1,(i+1)*T),min(z1,(j+1)*T)
            out[az0-z0:az1-z0,ax0-x0:ax1-x0]=a[az0-j*T:az1-j*T,ax0-i*T:ax1-i*T]
    return out
n=chg=0; diffs=[]
for fn in sorted(glob.glob('data/t/*.json')):
    B=json.load(open(fn))
    for b in B:
        h10,rings=b[0],b[1]; r=rings[0]; xs=[v/10 for v in r[0::2]]; zs=[v/10 for v in r[1::2]]
        x0,z0,x1,z1=math.floor(min(xs)),math.floor(min(zs)),math.ceil(max(xs))+1,math.ceil(max(zs))+1
        n+=1; c=crop(x0,z0,x1,z1)
        m=Image.new('L',(x1-x0,z1-z0),0); ImageDraw.Draw(m).polygon([(x-x0,z-z0) for x,z in zip(xs,zs)],fill=1)
        m=np.array(m,bool); v=c[m]
        if not m.sum() or (v>0).sum()<.25*m.sum(): continue
        h=float(np.percentile(v[v>0],70)); h=max(2.5,h)
        diffs.append(h-h10/10); b[0]=round(h*10); chg+=1
    json.dump(B,open(fn,'w'),separators=(',',':'))
d=np.array(diffs); print(f'{chg}/{n} hauteurs remplacées ; écart moyen {d.mean():+.1f} m, médiane |écart| {np.median(abs(d)):.1f} m')
