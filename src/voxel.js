// Ketje Rider — rendu « voxel » (skin.json "voxel"). Licence MIT, voir LICENSE.
// Tout ce qui donne l'aspect en petits blocs : textures en gros pixels (briques, pavés, dalles, tuiles),
// toits à deux pans, bord des quais, arbres en cubes, reflets dans l'eau, et autour du joueur seulement :
// corniches, cordons, appuis de fenêtre, linteaux, balcons et lampadaires.
import * as THREE from 'three';

// ---------- petits outils ----------
const hash=(a,b)=>{const s=Math.sin(a*127.1+b*311.7)*43758.5453;return s-Math.floor(s)};
const hexRGB=h=>{const c=new THREE.Color(h).getRGB({},THREE.SRGBColorSpace);return [c.r*255,c.g*255,c.b*255]};
function canvasTex(c,repeat=true){const t=new THREE.CanvasTexture(c);
  if(repeat)t.wrapS=t.wrapT=THREE.RepeatWrapping;
  t.colorSpace=THREE.SRGBColorSpace;t.magFilter=THREE.NearestFilter;t.minFilter=THREE.LinearMipmapLinearFilter;return t}
function make(w,h,draw){const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d',{willReadFrequently:true});draw(x,w,h);return c}
// teinte d'un pixel : brique ou pavé un peu plus clair ou plus foncé
const shadeAt=(d,i,f)=>{d[i]=Math.min(255,d[i]*f);d[i+1]=Math.min(255,d[i+1]*f);d[i+2]=Math.min(255,d[i+2]*f)};

// Réduit une texture de façade à n×n gros pixels, et donne à chaque « brique » (3 pixels sur 1) sa propre nuance.
// Les vitres (couleurs de skip) restent lisses pour garder les reflets.
export function pixelise(src,n,{skip=[],brique=0.09,grain=0.03,motif='brique'}={}){
  const c=make(n,n,(x)=>{x.imageSmoothingEnabled=true;x.imageSmoothingQuality='high';x.drawImage(src,0,0,n,n)});
  const x=c.getContext('2d',{willReadFrequently:true}), im=x.getImageData(0,0,n,n), d=im.data, G=skip.map(hexRGB);
  for(let y=0;y<n;y++)for(let k=0;k<n;k++){const i=(y*n+k)*4;
    if(G.some(q=>Math.abs(q[0]-d[i])+Math.abs(q[1]-d[i+1])+Math.abs(q[2]-d[i+2])<40))continue;
    // brique : 3 × 1 pixels, rangées décalées ; pierre : blocs de 8 × 4 ; lisse : juste un grain
    let f=1+grain*(hash(k,y+77)-.5);
    if(motif==='brique')f+=brique*(hash(Math.floor((k+(y&1)*1.5)/3),y)-.5);
    else if(motif==='pierre'){const r=y>>2;f+=brique*.6*(hash(Math.floor((k+(r&1)*4)/8),r)-.5)}
    shadeAt(d,i,f)}
  x.putImageData(im,0,0);return c}

// ---------- textures du sol (couvrent `taille` mètres, posées en coordonnées du monde) ----------
export function solTextures(V){
  const pav=V.paves||['#8d8478','#7d766c','#9a9183','#6f685f','#857a6c'], joint=V.joint||'#4e4842';
  // pavés : 12 × 12 pavés de 4 pixels + joint d'un pixel, une rangée sur deux décalée
  const paves=make(60,60,(x)=>{x.fillStyle=joint;x.fillRect(0,0,60,60);
    for(let r=0;r<12;r++)for(let q=0;q<13;q++){const ox=(q*5+(r&1)*2.5)%60|0,oy=r*5,h=hash(q,r);
      const base=new THREE.Color(pav[Math.floor(h*pav.length)]);base.multiplyScalar(.9+hash(r,q)*.2);
      x.fillStyle='#'+base.getHexString();
      for(const dx of [0,60])x.fillRect(ox-dx,oy,4,4);
      x.fillStyle='#ffffff22';x.fillRect(ox,oy,3,1);x.fillStyle='#00000026';x.fillRect(ox+1,oy+3,3,1)}});
  // asphalte : grain de gros pixels
  const asph=make(32,32,(x)=>{const im=x.createImageData(32,32);for(let i=0;i<32*32;i++){const v=200+hash(i,3)*55;im.data.set([v,v,v,255],i*4)}x.putImageData(im,0,0)});
  // dalles du trottoir : 4 × 4 dalles de 9 pixels + joint
  const dalles=make(40,40,(x)=>{x.fillStyle='#b9b4ac';x.fillRect(0,0,40,40);
    for(let r=0;r<4;r++)for(let q=0;q<4;q++){const v=228+hash(q+9,r)*27|0;x.fillStyle=`rgb(${v},${v},${v-4})`;x.fillRect(q*10,r*10,9,9);
      x.fillStyle='#ffffff30';x.fillRect(q*10,r*10,9,1)}});
  // tuiles / ardoises des toits (multipliées par la couleur du toit)
  const tuiles=make(16,16,(x)=>{const im=x.createImageData(16,16);
    for(let y=0;y<16;y++)for(let k=0;k<16;k++){const row=y>>2,col=(k+(row&1)*2)>>2;let v=(y&3)===3?150:215+hash(col,row)*40;im.data.set([v,v,v,255],(y*16+k)*4)}x.putImageData(im,0,0)});
  // pierre bleue des quais et des corniches
  const pierre=make(24,24,(x)=>{const im=x.createImageData(24,24);
    for(let y=0;y<24;y++)for(let k=0;k<24;k++){const b=Math.floor((k+(Math.floor(y/6)&1)*6)/12),r=Math.floor(y/6);let v=(y%6===5||(k+(r&1)*6)%12===11)?170:212+hash(b,r)*36+hash(k,y)*8;im.data.set([v,v,v,255],(y*24+k)*4)}x.putImageData(im,0,0)});
  return {paves:canvasTex(paves),asphalte:canvasTex(asph),dalles:canvasTex(dalles),tuiles:canvasTex(tuiles),pierre:canvasTex(pierre)};
}

// Texture posée selon la position dans le monde (x,z), `taille` mètres par répétition : pas besoin d'UV sur la géométrie.
export function texMonde(mat,tex,taille,{vertical=false}={}){
  mat.map=tex; const prev=mat.onBeforeCompile;
  mat.onBeforeCompile=(s,r)=>{if(prev)prev(s,r);
    s.uniforms.vxScale={value:1/taille};
    s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vxWP;')
      .replace('#include <project_vertex>','#include <project_vertex>\nvxWP=(modelMatrix*vec4(transformed,1.)).xyz;');
    s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vxWP;uniform float vxScale;')
      .replace('#include <map_fragment>',vertical
        ?`{vec3 nn=abs(normalize(cross(dFdx(vxWP),dFdy(vxWP))));vec2 uv=nn.y>.7?vxWP.xz:(nn.x>nn.z?vxWP.zy:vxWP.xy);diffuseColor*=texture2D(map,uv*vxScale);}`
        :`diffuseColor*=texture2D(map,vxWP.xz*vxScale);`)};
  const key=mat.customProgramCacheKey?mat.customProgramCacheKey.bind(mat):()=>'';
  mat.customProgramCacheKey=()=>key()+'vx'+taille+vertical;
  mat.needsUpdate=true; return mat;
}

// ---------- toit à deux pans sur les petits bâtiments presque rectangulaires ----------
// Renvoie {pans:[x,y,z…], pignons:[x,y,z…]} ou null. Le faîte suit le grand côté.
export function toitDeuxPans(ring,h,rnd,V){
  if(ring.length<4||ring.length>8||h>(V.toitsMaxHauteur??24))return null;
  let area=0;for(let k=0;k<ring.length;k++){const a=ring[k],b=ring[(k+1)%ring.length];area+=a.x*b.y-b.x*a.y}area=Math.abs(area)/2;
  let best=null;
  for(let k=0;k<ring.length;k++){const a=ring[k],b=ring[(k+1)%ring.length];const L=Math.hypot(b.x-a.x,b.y-a.y);if(L<2)continue;
    const ux=(b.x-a.x)/L,uz=(b.y-a.y)/L;let u0=1e9,u1=-1e9,v0=1e9,v1=-1e9;
    for(const p of ring){const u=p.x*ux+p.y*uz,v=-p.x*uz+p.y*ux;u0=Math.min(u0,u);u1=Math.max(u1,u);v0=Math.min(v0,v);v1=Math.max(v1,v)}
    const A=(u1-u0)*(v1-v0);if(!best||A<best.A)best={A,ux,uz,u0,u1,v0,v1}}
  if(!best||area/best.A<.86)return null;
  let {ux,uz,u0,u1,v0,v1}=best; if(u1-u0<v1-v0){[ux,uz]=[-uz,ux];[u0,u1,v0,v1]=[v0,v1,-u1,-u0]}
  const w=v1-v0; if(w>(V.toitsMaxLargeur??15)||w<3||u1-u0<3)return null;
  const rh=Math.min(w*(.38+rnd()*.2),6.5), P=(u,v,y)=>[u*ux-v*uz,y,u*uz+v*ux], vm=(v0+v1)/2;
  const A=P(u0,v0,h),B=P(u1,v0,h),C=P(u1,v1,h),D=P(u0,v1,h),E=P(u0,vm,h+rh),F=P(u1,vm,h+rh);
  // triangles orientés vers l'extérieur
  const pans=[...A,...E,...F, ...A,...F,...B, ...C,...F,...E, ...C,...E,...D], pignons=[...A,...D,...E, ...B,...F,...C];
  return {pans,pignons};
}

// ---------- bord de quai : une bordure de pierre sur le contour des plans d'eau ----------
export function bordQuai(w,larg=0.9,haut=0.22){
  const cnt=new Map(), K=(x,z)=>Math.round(x*10)+','+Math.round(z*10), out=[];
  const ek=(a,b)=>a<b?a+'|'+b:b+'|'+a;
  for(let k=0;k<w.length;k+=6)for(let e=0;e<3;e++){const i=k+e*2,j=k+((e+1)%3)*2;const key=ek(K(w[i],w[i+1]),K(w[j],w[j+1]));cnt.set(key,(cnt.get(key)||0)+1)}
  for(let k=0;k<w.length;k+=6)for(let e=0;e<3;e++){const i=k+e*2,j=k+((e+1)%3)*2,o=k+((e+2)%3)*2;
    if(cnt.get(ek(K(w[i],w[i+1]),K(w[j],w[j+1])))!==1)continue;
    const ax=w[i],az=w[i+1],bx=w[j],bz=w[j+1],L=Math.hypot(bx-ax,bz-az);if(L<.05)continue;
    let nx=-(bz-az)/L,nz=(bx-ax)/L; if(nx*(w[o]-ax)+nz*(w[o+1]-az)>0){nx=-nx;nz=-nz} // vers la terre
    const ex=(bx-ax)/L*.1,ez=(bz-az)/L*.1; // petit débord aux bouts pour fermer les angles
    const p=[[ax-ex,az-ez],[bx+ex,bz+ez],[bx+ex+nx*larg,bz+ez+nz*larg],[ax-ex+nx*larg,az-ez+nz*larg]];
    const y0=-.05,y1=haut,q=(a,b,c)=>out.push(...a,...b,...c);
    const T=p.map(([x,z])=>[x,y1,z]),B=p.map(([x,z])=>[x,y0,z]);
    q(T[0],T[2],T[1]);q(T[0],T[3],T[2]); // dessus
    q(B[0],B[1],T[1]);q(B[0],T[1],T[0]); // côté eau
    q(B[2],B[3],T[3]);q(B[2],T[3],T[2]);
  }
  return out;
}

// ---------- arbres en cubes ----------
export function couronneCubes(){
  // une boule de cubes un peu irrégulière (rayon ~1, mise à l'échelle par arbre)
  const g=[],add=(x,y,z,s)=>{const b=new THREE.BoxGeometry(s,s,s);b.translate(x,y,z);g.push(b)};
  for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++)for(let k=-2;k<=2;k++){const d=Math.hypot(i,j*1.1,k);
    if(d>2.35||(d>1.6&&hash(i*3+k,j+5)<.45)||(d<1.2&&(i||j||k)))continue; // creux au centre : pas de faces cachées inutiles
    add(i*.42,j*.42,k*.42,.46)}
  // fusion à la main (pas besoin des utilitaires de three)
  let n=0;for(const b of g)n+=b.index.count;
  const pos=new Float32Array(n*3),nor=new Float32Array(n*3),col=new Float32Array(n*3);let o=0,ci=0;
  for(const b of g){const P=b.attributes.position,N=b.attributes.normal,I=b.index;b.computeBoundingBox();
    // chaque cube a sa nuance ; plus sombre en bas et au cœur (occlusion), plus clair au sommet
    const cy=(b.boundingBox.min.y+b.boundingBox.max.y)/2,f=(.78+hash(ci++,7)*.3)*(.8+.25*Math.max(-1,Math.min(1,cy)));
    for(let k=0;k<I.count;k++){const v=I.getX(k);pos.set([P.getX(v),P.getY(v),P.getZ(v)],o);nor.set([N.getX(v),N.getY(v),N.getZ(v)],o);col.set([f,f,f],o);o+=3}b.dispose()}
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.BufferAttribute(pos,3));geo.setAttribute('normal',new THREE.BufferAttribute(nor,3));geo.setAttribute('color',new THREE.BufferAttribute(col,3));return geo;
}

// ---------- reflets dans l'eau : une seconde image vue depuis sous la surface ----------
export function reflets(renderer,scene,camera,eauMat,V){
  const rt=new THREE.WebGLRenderTarget(2,2,{type:THREE.HalfFloatType,samples:2});
  const cam=new THREE.PerspectiveCamera();cam.layers.set(0);
  const texMat=new THREE.Matrix4(),bias=new THREE.Matrix4().set(.5,0,0,.5, 0,.5,0,.5, 0,0,.5,.5, 0,0,0,1);
  const U={reflMap:{value:rt.texture},reflMat:{value:texMat},tps:{value:0},reflForce:{value:V.reflets??0.75},vague:{value:V.vagues??0.004}};
  eauMat.onBeforeCompile=s=>{Object.assign(s.uniforms,U);
    s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 rWP;').replace('#include <project_vertex>','#include <project_vertex>\nrWP=(modelMatrix*vec4(transformed,1.)).xyz;');
    s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 rWP;uniform sampler2D reflMap;uniform mat4 reflMat;uniform float tps,reflForce,vague;')
      .replace('#include <opaque_fragment>',`
      { // vaguelettes en gros pixels : la position est arrondie à 25 cm avant de calculer l'onde
        vec2 q=floor(rWP.xz*4.)/4.;
        vec2 wv=vec2(sin(q.y*1.7+tps*1.6)+sin(q.x*.9-q.y*.6+tps*1.1),cos(q.x*1.3-tps*1.3)+sin(q.y*.8+q.x*.4+tps*.9));
        vec4 p=reflMat*vec4(rWP,1.);vec2 uv=p.xy/p.w+wv*vague;
        vec3 r=texture2D(reflMap,uv).rgb;
        vec3 vdir=normalize(cameraPosition-rWP);float fr=.25+.75*pow(1.-max(vdir.y,0.),3.);
        float scint=step(.985,fract(sin(dot(q,vec2(12.99,78.23))+floor(tps*3.))*43758.5));
        outgoingLight=mix(outgoingLight,r*vec3(.82,.9,.98),reflForce*fr)+scint*.25*vec3(1.,.85,.6);
      }
      #include <opaque_fragment>`)};
  eauMat.customProgramCacheKey=()=>'eau-reflets';eauMat.needsUpdate=true;
  const dir=new THREE.Vector3(),up=new THREE.Vector3(),size=new THREE.Vector2();
  let scale=V.refletsResolution??0.5;
  return {
    resize(){renderer.getDrawingBufferSize(size);rt.setSize(Math.max(2,size.x*scale|0),Math.max(2,size.y*scale|0))},
    render(t,eaux){U.tps.value=t;
      // rien à refléter si aucune eau n'est à l'écran
      camera.updateMatrixWorld();const fr=new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
      if(!eaux.some(m=>m.parent&&fr.intersectsObject(m)))return;
      cam.copy(camera,false);cam.layers.set(0);
      camera.getWorldDirection(dir);up.set(0,1,0).applyQuaternion(camera.quaternion);
      cam.position.set(camera.position.x,-camera.position.y,camera.position.z);
      cam.up.set(up.x,-up.y,up.z);cam.lookAt(cam.position.x+dir.x,cam.position.y-dir.y,cam.position.z+dir.z);
      cam.updateMatrixWorld();cam.projectionMatrix.copy(camera.projectionMatrix);
      texMat.copy(bias).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
      const prev=renderer.getRenderTarget(),sh=renderer.shadowMap.autoUpdate;renderer.shadowMap.autoUpdate=false;
      renderer.setRenderTarget(rt);renderer.clear();renderer.render(scene,cam);renderer.setRenderTarget(prev);renderer.shadowMap.autoUpdate=sh;
    }};
}

// ---------- détails près du joueur ----------
// Construits seulement dans un rayon autour du joueur (skin voxel.rayon) et refaits quand il s'est assez déplacé.
// Chaque bâtiment chargé garde ses contours dans tile.vox = [{rs, h, col, seed}].
export function details(scene,K,V,{bloque}){
  const box=new THREE.BoxGeometry(1,1,1);
  const SM=(o)=>new THREE.MeshStandardMaterial({roughness:.95,metalness:0,...o});
  const pierre=new THREE.Color(V.pierre||'#e9e1cf'), fer=new THREE.Color(V.fer||'#22282a');
  const lampeCol=V.lampadaire||{};
  const kinds={
    pierre:{mat:SM({}),max:60000},          // corniches, cordons, appuis, linteaux, dalles de balcon (couleur par instance)
    fer:{mat:SM({color:fer,roughness:.6,metalness:.3}),max:50000}, // garde-corps
    mat:{mat:SM({color:lampeCol.mat||'#1f2a26',roughness:.55,metalness:.4}),max:6000},
    lanterne:{mat:SM({color:'#fff3d6',emissive:new THREE.Color(lampeCol.lumiere||'#ffc66b'),emissiveIntensity:lampeCol.intensite??1.6}),max:2000},
    bloc:{mat:SM({roughness:.7}),max:4000}  // bateaux et passants (couleur par instance)
  };
  for(const k of Object.values(kinds)){k.mesh=new THREE.InstancedMesh(box,k.mat,k.max);k.mesh.count=0;k.mesh.castShadow=true;k.mesh.receiveShadow=true;k.mesh.frustumCulled=false;
    k.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);scene.add(k.mesh)}
  kinds.pierre.mesh.setColorAt(0,pierre);kinds.bloc.mesh.setColorAt(0,pierre);kinds.lanterne.mesh.castShadow=false;
  const M=new THREE.Matrix4(),Q=new THREE.Quaternion(),S=new THREE.Vector3(),P=new THREE.Vector3(),Y=new THREE.Vector3(0,1,0),C=new THREE.Color();
  let n={};
  const put=(kind,x,y,z,ry,sx,sy,sz,col)=>{const k=kinds[kind];if(n[kind]>=k.max)return;
    Q.setFromAxisAngle(Y,ry);P.set(x,y,z);S.set(sx,sy,sz);M.compose(P,Q,S);k.mesh.setMatrixAt(n[kind],M);if(col)k.mesh.setColorAt(n[kind],col);n[kind]++};
  const inRing=(x,z,r)=>{let c=false;for(let i=0,j=r.length-1;i<r.length;j=i++){const a=r[i],b=r[j];if((a.y>z)!==(b.y>z)&&x<(b.x-a.x)*(z-a.y)/(b.y-a.y)+a.x)c=!c}return c};
  const inBld=(rs,x,z)=>inRing(x,z,rs[0])&&!rs.slice(1).some(r=>inRing(x,z,r));
  const RAY=V.rayon??170, BOUGE=V.refaireApres??45;
  let cx=1e9,cz=1e9,sig='';

  function batiment(b,rnd){
    const {rs,h}=b; if(h<3)return;
    const nf=Math.max(1,Math.round(h/3.3)), fh=h/nf;
    const pc=C.copy(b.col).lerp(pierre,.55).clone(), cordons=rnd()<.6, balcons=nf>1&&rnd()<(V.balcons??0.35), balEtage=1+Math.floor(rnd()*Math.max(1,nf-1));
    for(const ring of rs){let u=0;
      for(let k=0;k<ring.length;k++){const a=ring[k],bb=ring[(k+1)%ring.length];const L=Math.hypot(bb.x-a.x,bb.y-a.y);if(L<.01)continue;
        const u0=u;u+=L;if(L<1.2)continue;
        const tx=(bb.x-a.x)/L,tz=(bb.y-a.y)/L;let nx=tz,nz=-tx;
        const mx=(a.x+bb.x)/2,mz=(a.y+bb.y)/2; if(inBld(rs,mx+nx*.3,mz+nz*.3)){nx=-nx;nz=-nz}
        const ry=Math.atan2(-tz,tx); // le côté long de la boîte suit le mur
        const at=(s,off)=>[a.x+tx*s+nx*off,a.y+tz*s+nz*off];
        // corniche en haut du mur, deux marches
        if(h>5){let [x,z]=at(L/2,.2);put('pierre',x,h-.3,z,ry,L+.4,.6,.4,pc);[x,z]=at(L/2,.36);put('pierre',x,h-.08,z,ry,L+.7,.16,.3,pc)}
        // cordons entre les étages
        if(cordons)for(let f=1;f<nf;f++){const [x,z]=at(L/2,.07);put('pierre',x,f*fh+.02,z,ry,L,.16,.14,pc)}
        // une fenêtre tous les 4 m, alignée sur la texture (milieu de travée à 2 m)
        for(let s=Math.ceil((u0-2)/4)*4+2-u0;s<=L-1;s+=4){if(s<1)continue;
          for(let f=0;f<nf;f++){const y0=f*fh;
            let [x,z]=at(s,.1);put('pierre',x,y0+.15*fh-.05,z,ry,1.55,.1,.2,pc);
            [x,z]=at(s,.07);put('pierre',x,y0+.85*fh+.06,z,ry,1.7,.16,.14,pc);
            if(balcons&&f>=balEtage&&f<nf){ // balcon : dalle + garde-corps en fer
              const yb=y0+.15*fh-.12;[x,z]=at(s,.42);put('pierre',x,yb,z,ry,2,.12,.84,pc);
              [x,z]=at(s,.8);put('fer',x,yb+.95,z,ry,2,.06,.06);put('fer',x,yb+.18,z,ry,2,.05,.05);
              for(let q=-.75;q<=.76;q+=.5){[x,z]=at(s+q,.8);put('fer',x,yb+.56,z,ry,.04,.8,.04)}
              for(const e of [-1,1]){[x,z]=at(s+e*.98,.42);put('fer',x,yb+.95,z,ry,.06,.06,.78);put('fer',x,yb+.56,z,ry,.04,.8,.04)}
            }}}
      }}
  }
  function lampadaires(roads,x0,z0){
    const ecart=V.lampadaireEcart??26;
    for(const r of roads){const p=r.pts;let t=r.c*7.3%ecart,side=1;
      for(let i=0;i<p.length-2;i+=2){const ax=p[i],az=p[i+1],dx=p[i+2]-ax,dz=p[i+3]-az,L=Math.hypot(dx,dz);if(!L)continue;
        const ux=dx/L,uz=dz/L,off=r.w/2+1.5;
        for(;t<L;t+=ecart/2){side=-side;const x=ax+ux*t-uz*off*side,z=az+uz*t+ux*off*side;
          if(Math.hypot(x-x0,z-z0)>RAY||bloque(x,z))continue;
          put('mat',x,.3,z,0,.34,.6,.34);put('mat',x,2.5,z,0,.14,4.4,.14);put('mat',x,4.62,z,0,.3,.12,.3);
          put('lanterne',x,4.98,z,0,.36,.6,.36);put('mat',x,5.34,z,0,.5,.12,.5);put('mat',x,5.48,z,0,.2,.16,.2)}
        t-=L}}
  }
  // péniches amarrées : une par grand triangle d'eau (les canaux sont découpés en longs triangles), alignée sur son grand côté
  const COQUES=(V.bateaux||['#1d2b3a','#3a2420','#20302a','#2b2b30']).map(c=>new THREE.Color(c)), BLANC=new THREE.Color('#ece8df'), ROUGE=new THREE.Color('#b8322a'), VITRE=new THREE.Color('#2a3440'), BOIS=new THREE.Color('#6b4a32');
  function bateaux(w,x0,z0){const pris=[];let nb=0;
    const inTri=(px,pz,k)=>{const d=(i,j)=>(w[j]-w[i])*(pz-w[i+1])-(w[j+1]-w[i+1])*(px-w[i]);const a=d(k,k+2),b=d(k+2,k+4),c=d(k+4,k);return (a>=0&&b>=0&&c>=0)||(a<=0&&b<=0&&c<=0)};
    for(let k=0;k<w.length;k+=6)for(let e=0;e<3;e++){
      const i=k+e*2,j=k+((e+1)%3)*2,o=k+((e+2)%3)*2,L=Math.hypot(w[j]-w[i],w[j+1]-w[i+1]);if(L<26)continue;
      const ux=(w[j]-w[i])/L,uz=(w[j+1]-w[i+1])/L;let nx=-uz,nz=ux;if(nx*(w[o]-w[i])+nz*(w[o+1]-w[i+1])<0){nx=-nx;nz=-nz}
      // le long du quai, tous les ~70 m, une péniche amarrée à 3 m du bord (si elle tient dans l'eau)
      for(let t=14;t<L-14;t+=70){const bx=w[i]+ux*t+nx*3.2,bz=w[i+1]+uz*t+nz*3.2;
        if(Math.hypot(bx-x0,bz-z0)>RAY*1.4||nb>=(V.bateauxMax??10)||hash(Math.round(bx),Math.round(bz))>.6)continue;
        if(!inTri(bx+nx*2.4,bz+nz*2.4,k)||!inTri(bx+ux*11,bz+uz*11,k)||!inTri(bx-ux*11,bz-uz*11,k)||pris.some(([a,c])=>Math.hypot(a-bx,c-bz)<30))continue;
        pris.push([bx,bz]);nb++;
        const ry=Math.atan2(ux,uz),Lb=14+hash(bz,bx)*8,r=hash(bx,bz),coque=COQUES[Math.floor(r*COQUES.length)];
        const box=(f,sd,y,sx,sy,sz,c)=>put('bloc',bx+ux*f+nx*sd,y,bz+uz*f+nz*sd,ry,sx,sy,sz,c);
        box(0,0,.15,3.6,1.1,Lb,coque);box(0,0,.75,3.7,.12,Lb+.1,r<.5?ROUGE:BLANC);
        box(Lb/2-.4,0,.3,3,1.1,1.2,coque);                       // proue relevée
        box(-Lb/2+2.4,0,1.5,3,1.5,3.6,BLANC);box(-Lb/2+2.4,0,1.6,3.05,.5,3.2,VITRE);box(-Lb/2+3.1,0,2.6,2.2,.9,1.6,BLANC);box(-Lb/2+3.1,0,2.65,2.25,.4,1.3,VITRE);
        for(let q=0;q<3;q++)if(hash(q,r)>.35)box(-Lb/2+6+q*2.4,0,1.05,2.6,.7+hash(r,q)*.5,2,q%2?BOIS:BLANC.clone().multiplyScalar(.85));
      }}
  }
  // passants immobiles sur les trottoirs (quelques-uns autour du joueur)
  const PEAUX=['#e8c4a0','#c99872','#8d5a3c','#f0d2b6'].map(c=>new THREE.Color(c)), HABITS=['#2d4a7a','#b23a2e','#e0c04a','#3d6b45','#efe9df','#6a4a8a','#2a2a2e','#d9772f'].map(c=>new THREE.Color(c)), JAMBES=['#22262e','#3b4a66','#5a4a3a'].map(c=>new THREE.Color(c));
  function passants(roads,x0,z0){const ecart=V.passantsEcart??38;
    for(const r of roads){const p=r.pts;let t=(r.c*13.7)%ecart;
      for(let i=0;i<p.length-2;i+=2){const ax=p[i],az=p[i+1],dx=p[i+2]-ax,dz=p[i+3]-az,L=Math.hypot(dx,dz);if(!L)continue;
        const ux=dx/L,uz=dz/L;
        for(;t<L;t+=ecart*(.6+hash(t,i)*.8)){const h=hash(ax+t,az),side=h<.5?1:-1,off=r.w/2+1.9+h*.5;
          const x=ax+ux*t-uz*off*side,z=az+uz*t+ux*off*side;
          if(Math.hypot(x-x0,z-z0)>RAY*.8||bloque(x,z))continue;
          const ry=h*12.6,s=.9+hash(h,1)*.2,hab=HABITS[Math.floor(hash(h,2)*HABITS.length)];
          put('bloc',x,.42*s,z,ry,.42*s,.84*s,.24*s,JAMBES[Math.floor(hash(h,3)*JAMBES.length)]);
          put('bloc',x,1.12*s,z,ry,.5*s,.62*s,.28*s,hab);
          put('bloc',x,1.6*s,z,ry,.3*s,.3*s,.3*s,PEAUX[Math.floor(hash(h,4)*PEAUX.length)]);
          if(hash(h,5)<.4)put('bloc',x,1.79*s,z,ry,.32*s,.1*s,.32*s,hab)}
        t-=L}}
  }
  return function maj(x,z,tilesIt,roadsNear,force){
    const tiles=[...tilesIt], s=tiles.map(t=>t.i+'_'+t.j).join();
    if(!force&&Math.hypot(x-cx,z-cz)<BOUGE&&s===sig)return;
    cx=x;cz=z;sig=s;n={pierre:0,fer:0,mat:0,lanterne:0,bloc:0};
    for(const t of tiles){if(!t.vox)continue;
      for(const b of t.vox){const p=b.rs[0][0];if(Math.abs(p.x-x)>RAY+40||Math.abs(p.y-z)>RAY+40||Math.hypot(p.x-x,p.y-z)>RAY)continue;
        let seed=b.seed;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;batiment(b,rnd)}}
    lampadaires(roadsNear,x,z);
    passants(roadsNear,x,z);
    for(const t of tiles)if(t.eau)bateaux(t.eau,x,z);
    if(V.debug)console.log('voxel détails',JSON.stringify(n));
    for(const [k,v] of Object.entries(kinds)){v.mesh.count=n[k];v.mesh.instanceMatrix.needsUpdate=true;if(v.mesh.instanceColor)v.mesh.instanceColor.needsUpdate=true}
  };
}
