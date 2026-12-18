// Ketje Rider — moteur du jeu (three.js). Licence MIT, voir LICENSE.
// Les couleurs, textures et modèles des monuments viennent du dossier skins/ : voir SKINS.md.
import * as THREE from 'three';
import {initChantiers} from './chantiers.js';
import {creePoney,stepPoney,animePoney} from './poney.js';
import {Radio} from './radio.js';
import {setupGarage} from './tuning.js';
{
const $=s=>document.querySelector(s);
const bar=$('#bar i'), lt=$('#lt'), busy=$('#busy');

// Réessaie si la connexion est coupée (petit serveur local, réseau mobile…) ; une 404 échoue tout de suite.
async function getJSON(url, onBytes, tries=4){
  for(let a=1;;a++){
    try{
      const r=await fetch(url);
      if(!r.ok){const e=new Error(url+' '+r.status);e.fatal=r.status<500;throw e}
      if(!onBytes)return await r.json();
      const rd=r.body.getReader(); const parts=[]; let n=0;
      for(;;){const {done,value}=await rd.read(); if(done)break; parts.push(value); n+=value.length; onBytes(n);}
      const buf=new Uint8Array(n); let o=0; for(const p of parts){buf.set(p,o);o+=p.length}
      return JSON.parse(new TextDecoder().decode(buf));
    }catch(e){
      if(e.fatal||a>=tries)throw e;
      console.warn('Nouvel essai',a,url,e.message);
      await new Promise(r=>setTimeout(r,300*a));
    }
  }
}

// ---------- skins ----------
// Le skin de base est « voxel » (skins/voxel/skin.json, complet). « nuit » et les autres skins
// (dossier skins/<nom>/) sont fusionnés par-dessus : il suffit d'y mettre ce qu'on change.
// Le joueur ne choisit que l'ambiance : Jour (voxel) ou Nuit.
async function loadSkin(){
  const merge=(a,b)=>{if(Array.isArray(b)||typeof b!=='object'||b===null)return b;const o={...a};for(const k in b)o[k]=(k in o)?merge(o[k],b[k]):b[k];return o};
  const BASE='voxel';
  let want=(new URLSearchParams(location.search).get('skin')||localStorage.getItem('ketje-skin')||BASE).replace(/[^\w-]/g,'');
  if(want==='classique')want=BASE; // ancien skin par défaut, retiré
  const base=await getJSON(`skins/${BASE}/skin.json`);
  let skin=base,name=BASE,own={};
  if(want!==BASE){try{own=await getJSON(`skins/${want}/skin.json`);skin=merge(base,own);name=want}catch(e){console.warn('Skin introuvable :',want,e)}}
  const builders={...(await import(`../skins/${BASE}/monuments.js`)).default};
  if(name!==BASE&&own.monuments){
    try{Object.assign(builders,(await import(`../skins/${name}/${own.monuments}`)).default)}catch(e){console.warn('monuments.js du skin',e)}}
  // menu Jour / Nuit
  const sel=$('#skin'); if(sel){getJSON('skins/index.json').then(list=>{for(const n of list){const o=document.createElement('option');o.value=n.id||n;o.textContent=n.nom||n;sel.append(o)}
      if(![...sel.options].some(o=>o.value===name)){const o=document.createElement('option');o.value=o.textContent=name;sel.append(o)}sel.value=name}).catch(()=>{});
    sel.onchange=()=>{localStorage.setItem('ketje-skin',sel.value);const u=new URL(location);if(sel.value===BASE)u.searchParams.delete('skin');else u.searchParams.set('skin',sel.value);location.href=u}}
  return {skin,builders,name};
}
const R=await getJSON('data/world.json',n=>{bar.style.width=Math.min(70,n/2.25e6*70)+'%';lt.textContent='Chargement des rues… '+(n/1e6).toFixed(1)+' Mo'});
Object.assign(R,await getJSON('data/monuments.json'));
const FRITS=await getJSON('data/fritkots.json').catch(()=>[]); // [[nom,x,z]] depuis OpenStreetMap (tools/fetch_fritkots.py)
const CHANTIERS=await getJSON('data/chantiers.json',null,2).catch(()=>null); // chantiers réels (tools/fetch_chantiers.py) ; facultatif
// ---------- skin ----------
const {skin:K,builders:BUILD,name:SKIN}=await loadSkin();
if(K.monumentsEnPlus)R.landmarks=[...R.landmarks,...K.monumentsEnPlus];
for(const [k,v] of Object.entries(K.interface||{})){const css={accent:'--accent',encre:'--ink',fondChargement:'--load'}[k];if(css)document.documentElement.style.setProperty(css,v)}
lt.textContent='Chargement du premier quartier…';

// ---------- renderer / scene ----------
// Qualité d'image : ?qualite=basse|normale|haute (ou le menu en bas). « auto » commence en haute et baisse la résolution si ça rame.
const QUAL_OPT=(new URLSearchParams(location.search).get('qualite')||localStorage.getItem('ketje-qualite')||'auto').replace(/[^a-z]/g,'');
const QUAL=['basse','normale','haute'].includes(QUAL_OPT)?QUAL_OPT:(matchMedia('(pointer:coarse)').matches?'normale':'haute');
const QP={basse:{pr:1,ombre:1024,zone:70},normale:{pr:Math.min(devicePixelRatio,2),ombre:2048,zone:90},haute:{pr:Math.min(Math.max(devicePixelRatio*1.5,1.5),2),ombre:4096,zone:120}}[QUAL];
const L=K.lumiere;
// rendu « voxel » (skin.json "voxel") : textures en gros pixels, détails autour du joueur, reflets dans l'eau. Voir src/voxel.js
const VOX=K.voxel&&K.voxel.actif!==false?K.voxel:null, VX=VOX?await import('./voxel.js'):null, VPIX=VOX&&(VOX.pixels??48);
const canvas=$('#gl');
const renderer=new THREE.WebGLRenderer({canvas,antialias:true,logarithmicDepthBuffer:true,powerPreference:'high-performance'});
let pixelRatio=QP.pr; renderer.setPixelRatio(pixelRatio);
renderer.shadowMap.enabled=true; renderer.shadowMap.type=THREE.PCFSoftShadowMap;
renderer.toneMapping=THREE.ACESFilmicToneMapping; renderer.toneMappingExposure=L.exposition;
const ANISO=Math.min(QUAL==='basse'?4:16,renderer.capabilities.getMaxAnisotropy());
const scene=new THREE.Scene();
const SKY=new THREE.Color(K.ciel), HORIZON=new THREE.Color(L.horizon||K.ciel);
scene.background=HORIZON; scene.fog=new THREE.Fog(HORIZON,K.brouillard[0],K.brouillard[1]);
const camera=new THREE.PerspectiveCamera(62,1,0.3,2500);
// soleil : hauteur au-dessus de l'horizon et azimut (0 = nord, 90 = est, 180 = sud, 270 = ouest), en degrés
const SUNDIR=(()=>{const h=(L.soleilHauteur??40)*Math.PI/180, a=(L.soleilAzimut??225)*Math.PI/180;
  return new THREE.Vector3(Math.sin(a)*Math.cos(h),Math.sin(h),-Math.cos(a)*Math.cos(h)).normalize()})();
// ciel en dégradé (horizon → zénith) avec le halo du soleil ; il sert aussi de lumière d'ambiance et de reflet (environnement)
const skyMat=new THREE.ShaderMaterial({depthWrite:false,depthTest:false,side:THREE.BackSide,fog:false,
  uniforms:{zen:{value:SKY},hor:{value:HORIZON},sol:{value:new THREE.Color(L.sol)},sunC:{value:new THREE.Color(L.soleil)},sunDir:{value:SUNDIR},halo:{value:L.haloSoleil??1}},
  vertexShader:`varying vec3 vDir;void main(){vDir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`uniform vec3 zen,hor,sol,sunC,sunDir;uniform float halo;varying vec3 vDir;
    void main(){vec3 d=normalize(vDir);float h=d.y;
      vec3 c=h>0.?mix(hor,zen,pow(h,.4)):mix(hor,sol,smoothstep(0.,.25,-h));
      float s=max(dot(d,sunDir),0.);c+=sunC*halo*(pow(s,6.)*.18+pow(s,64.)*.35+smoothstep(.9994,.9997,s)*4.);
      gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`});
const skyDome=new THREE.Mesh(new THREE.SphereGeometry(2000,48,24),skyMat);
skyDome.renderOrder=-1e9; skyDome.frustumCulled=false; skyDome.onBeforeRender=(r,s,cam)=>skyDome.position.copy(cam.position);
scene.add(skyDome);
{ // l'environnement = le même ciel, flouté : il éclaire et se reflète dans les vitres, la carrosserie et l'eau
  const es=new THREE.Scene(); const d=new THREE.Mesh(new THREE.SphereGeometry(10,48,24),skyMat.clone()); d.material.uniforms.halo.value=0; d.material.uniforms.zen.value=SKY.clone().lerp(HORIZON,.45); es.add(d);
  const pm=new THREE.PMREMGenerator(renderer); scene.environment=pm.fromScene(es,0.03,0.1,100).texture; pm.dispose();
  scene.environmentIntensity=L.environnement??0.8;
}
scene.add(new THREE.HemisphereLight(L.ciel,L.sol,L.intensite));
const sun=new THREE.DirectionalLight(L.soleil,L.soleilIntensite);
sun.castShadow=true; sun.shadow.mapSize.set(QP.ombre,QP.ombre);
const SHZ=QP.zone; Object.assign(sun.shadow.camera,{left:-SHZ,right:SHZ,top:SHZ,bottom:-SHZ,near:1,far:700});
sun.shadow.bias=-0.0003; sun.shadow.normalBias=3*2*QP.zone/QP.ombre; sun.shadow.radius=3;
scene.add(sun,sun.target);
// la zone d'ombre suit la voiture par pas d'un texel : les bords des ombres ne scintillent plus
const SUN_U=new THREE.Vector3().crossVectors(new THREE.Vector3(0,1,0),SUNDIR).normalize(), SUN_V=new THREE.Vector3().crossVectors(SUNDIR,SUN_U), sunC=new THREE.Vector3();
function placeSun(x,y,z){const tx=2*SHZ/QP.ombre;sunC.set(x,y,z);
  const a=Math.round(sunC.dot(SUN_U)/tx)*tx, b=Math.round(sunC.dot(SUN_V)/tx)*tx, c=sunC.dot(SUNDIR);
  sunC.copy(SUN_U).multiplyScalar(a).addScaledVector(SUN_V,b).addScaledVector(SUNDIR,c);
  sun.target.position.copy(sunC); sun.position.copy(sunC).addScaledVector(SUNDIR,350)}
{ // menu de qualité d'image
  const q=$('#qual'); if(q){q.value=['basse','normale','haute'].includes(QUAL_OPT)?QUAL_OPT:'auto';
    q.onchange=()=>{localStorage.setItem('ketje-qualite',q.value);const u=new URL(location);u.searchParams.delete('qualite');location.href=u}}}
// halo autour des lumières (fenêtres la nuit, phares…) : seulement si le skin le demande
let composer=null;
const HALO=L.halo||0;
if(HALO>0&&QUAL!=='basse'){
  const [{EffectComposer},{RenderPass},{UnrealBloomPass},{OutputPass}]=await Promise.all(['EffectComposer','RenderPass','UnrealBloomPass','OutputPass'].map(n=>import(`three/addons/postprocessing/${n}.js`)));
  composer=new EffectComposer(renderer,new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType,samples:4}));
  composer.addPass(new RenderPass(scene,camera));
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(256,256),HALO,0.3,L.haloSeuil??0.85));
  composer.addPass(new OutputPass());
}
// ombre douce au pied des murs (occlusion ambiante simplifiée) et fenêtres allumées la nuit
const AO_H=L.ombrePied??3.5, AO_K=L.ombrePiedForce??0.45, LIT=L.fenetresAllumees||0;
function wallShader(m){m.onBeforeCompile=s=>{
  s.uniforms.aoK={value:AO_K};s.uniforms.lit={value:LIT};
  s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vWP;').replace('#include <worldpos_vertex>','#include <worldpos_vertex>\nvWP=(modelMatrix*vec4(transformed,1.)).xyz;');
  s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vWP;uniform float aoK,lit;')
    .replace('#include <map_fragment>',`#include <map_fragment>\ndiffuseColor.rgb*=1.-aoK*(1.-smoothstep(0.,${AO_H.toFixed(2)},vWP.y));`)
    .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
      #ifdef USE_EMISSIVEMAP
      {vec2 cell=floor(vMapUv)+floor(vWP.xz/37.);float r=fract(sin(dot(cell,vec2(12.9898,78.233)))*43758.5453);totalEmissiveRadiance*=step(r,lit)*(.6+.8*fract(r*91.7));}
      #endif`)};
  m.customProgramCacheKey=()=>'wall'+AO_H;return m}
// texture de reflets : les vitres sont lisses (elles reflètent le ciel), le reste est mat
function glossFrom(c,glassCols){const x=c.getContext('2d',{willReadFrequently:true}),d=x.getImageData(0,0,c.width,c.height),G=glassCols.map(h=>{const k=new THREE.Color(h).getRGB({},THREE.SRGBColorSpace);return [k.r*255,k.g*255,k.b*255]});
  const o=document.createElement('canvas');o.width=c.width;o.height=c.height;const ox=o.getContext('2d'),od=ox.createImageData(c.width,c.height);
  const e=document.createElement('canvas');e.width=c.width;e.height=c.height;const ex=e.getContext('2d'),ed=ex.createImageData(c.width,c.height);
  for(let i=0;i<d.data.length;i+=4){const r=d.data[i],g=d.data[i+1],b=d.data[i+2];
    const isG=G.some(q=>Math.abs(q[0]-r)+Math.abs(q[1]-g)+Math.abs(q[2]-b)<30);
    od.data[i]=od.data[i+1]=od.data[i+2]=isG?28:235;od.data[i+3]=255;
    ed.data[i]=ed.data[i+1]=ed.data[i+2]=isG?255:0;ed.data[i+3]=255}
  ox.putImageData(od,0,0);ex.putImageData(ed,0,0);
  const mk=cv=>{const t=new THREE.CanvasTexture(cv);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=ANISO;return t};
  const em=mk(e);return {rough:mk(o),emis:em}}
function wallMaterial(tex,glass){const g=glass?glossFrom(tex.image,glass):null;
  const m=new THREE.MeshStandardMaterial({map:tex,vertexColors:true,side:THREE.DoubleSide,roughness:1,metalness:0,roughnessMap:g&&g.rough,
    emissiveMap:g&&LIT?g.emis:null,emissive:LIT?new THREE.Color(L.fenetresCouleur||'#ffd28a'):0x000000,emissiveIntensity:L.fenetresIntensite??1.4});
  return wallShader(m)}
const ground=new THREE.Mesh(new THREE.PlaneGeometry(30000,30000),new THREE.MeshLambertMaterial({color:K.sol}));
if(VX)VX.texMonde(ground.material,VX.solTextures(VOX).dalles,1.2);
if(VOX&&new URLSearchParams(location.search).has('debug'))VOX.debug=true;
ground.rotation.x=-Math.PI/2; ground.position.y=-0.08; ground.receiveShadow=true; scene.add(ground);
const [bx0,bz0,bx1,bz1]=R.bounds, T=R.tile;
const gkey=(i,j)=>i*100000+j;

// ---------- roads (all in memory, meshes built per tile) ----------
const roads=R.roads.map(([c,n,p])=>{const pts=[];for(let i=0;i<p.length;i+=2)pts.push(p[i]/10,p[i+1]/10);return {c,n,w:R.widths[c],pts}});
const PED=R.classes.indexOf('pedestrian'), SRV=R.classes.indexOf('service');
const MAJ=new Set(['motorway','trunk','primary','secondary','tertiary'].map(c=>R.classes.indexOf(c)));
const roadsByTile=new Map();
for(const r of roads){const k=gkey(Math.floor(r.pts[0]/T),Math.floor(r.pts[1]/T));const l=roadsByTile.get(k);l?l.push(r):roadsByTile.set(k,[r])}
function flatGeo(pos){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));const n=new Float32Array(pos.length);for(let i=1;i<n.length;i+=3)n[i]=1;g.setAttribute('normal',new THREE.BufferAttribute(n,3));return g}
function ribbon(pos,list,widthFn,y){
  const push=(x,z)=>pos.push(x,y,z);
  for(const r of list){
    const w=widthFn(r)/2; if(w<=0)continue; const p=r.pts;
    for(let i=0;i<p.length-2;i+=2){
      const ax=p[i],az=p[i+1],bx=p[i+2],bz=p[i+3];
      const L=Math.hypot(bx-ax,bz-az)||1; const nx=-(bz-az)/L*w,nz=(bx-ax)/L*w;
      push(ax+nx,az+nz);push(bx+nx,bz+nz);push(bx-nx,bz-nz);
      push(ax+nx,az+nz);push(bx-nx,bz-nz);push(ax-nx,az-nz);
    }
    const seg=w>4?14:10;
    for(let i=0;i<p.length;i+=2){const x=p[i],z=p[i+1];
      for(let k=0;k<seg;k++){const a=k/seg*Math.PI*2,b=(k+1)/seg*Math.PI*2;push(x,z);push(x+Math.cos(b)*w,z+Math.sin(b)*w);push(x+Math.cos(a)*w,z+Math.sin(a)*w);}}
  }
  return pos;
}
function dashes(pos,list){
  const y=0.08,hw=0.09;
  for(const r of list){ if(!MAJ.has(r.c))continue; const p=r.pts; let t=0;
    for(let i=0;i<p.length-2;i+=2){
      const ax=p[i],az=p[i+1],dx=p[i+2]-ax,dz=p[i+3]-az,L=Math.hypot(dx,dz); if(!L)continue;
      const ux=dx/L,uz=dz/L,nx=-uz*hw,nz=ux*hw;
      for(let s=(9-t%9)%9; s<L; s+=9){const e=Math.min(L,s+3.2);const x0=ax+ux*s,z0=az+uz*s,x1=ax+ux*e,z1=az+uz*e;
        pos.push(x0+nx,y,z0+nz,x1+nx,y,z1+nz,x1-nx,y,z1-nz,x0+nx,y,z0+nz,x1-nx,y,z1-nz,x0-nx,y,z0-nz);}
      t+=L;
    }
  }
  return pos;
}
const flatMat=(color,off,rough=.92)=>new THREE.MeshStandardMaterial({color,roughness:rough,metalness:0,polygonOffset:true,polygonOffsetFactor:-off,polygonOffsetUnits:-off*4});
const M_SIDE=flatMat(K.routes.trottoir,1), M_PED=flatMat(K.routes.pieton,2), M_ROAD=flatMat(K.routes.chaussee,3,.82), M_DASH=flatMat(K.routes.marquage,4,.7);
// en voxel : pavés dans les rues, asphalte sur les grands axes, dalles sur les trottoirs
const VT=VX&&VX.solTextures(VOX);
const M_MAJ=VX?VX.texMonde(flatMat(VOX.asphalte||'#5a5b60',3.5,.82),VT.asphalte,2.5):M_ROAD;
if(VX){VX.texMonde(M_ROAD,VT.paves,1.8);VX.texMonde(M_PED,VT.paves,1.8);VX.texMonde(M_SIDE,VT.dalles,1.2)}

// ---------- buildings ----------
const winTex=(()=>{const F=K.fenetres;let t;
  if(F.image){t=new THREE.TextureLoader().load(`skins/${SKIN}/${F.image}`)}
  else{const c=document.createElement('canvas');c.width=c.height=512;const x=c.getContext('2d');x.scale(4,4);
  x.fillStyle=F.mur;x.fillRect(0,0,128,128);
  x.fillStyle=F.socle;x.fillRect(0,118,128,10);
  x.fillStyle=F.cadre;x.fillRect(34,22,60,84);
  x.fillStyle=F.vitre;x.fillRect(40,28,48,74);
  x.fillStyle=F.reflet;x.fillRect(40,28,48,20);
  x.fillStyle=F.cadre;x.fillRect(62,28,4,74);
  t=new THREE.CanvasTexture(VX?VX.pixelise(c,VPIX,{skip:[F.vitre,F.reflet]}):c);if(VX)t.magFilter=THREE.NearestFilter}
  t.wrapS=t.wrapT=THREE.RepeatWrapping;t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=ANISO;return t})();
const WALLS=K.batiments.murs.map(c=>new THREE.Color(c));
const ROOFS=K.batiments.toits.map(c=>new THREE.Color(c)), ROOF_TILE=new THREE.Color(K.batiments.toitsTuiles);
const wallMat=wallMaterial(winTex,K.fenetres.image?null:[K.fenetres.vitre,K.fenetres.reflet]);
const roofMat=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.85});
if(VX)VX.texMonde(roofMat,VT.tuiles,1.2);
// ---------- façades par style (Inventaire du patrimoine, urban.brussels) ----------
// data/f/{i}_{j}.json = [[index du bâtiment, style, année], …]. Chaque style a des variantes de couleurs (skin.json "facades")
// et une texture dessinée ici : une case = une travée de 4 m sur un étage.
const FAC=K.facades||{}, FAC_ON=FAC.actif!==false;
const FAC_MOTIF={eclectique:'brique',neoflamand:'brique',moderniste:'lisse',beton:'lisse',pittoresque:'lisse'};
const FAC_KEYS=['neoclassique','eclectique','artnouveau','artdeco','moderniste','beauxarts','neoflamand','beton','pittoresque'];
const hasF=new Set(FAC_ON?(await getJSON('data/f/index.json').catch(()=>[])).map(k=>{const [a,b]=k.split('_').map(Number);return gkey(a,b)}):[]);
const facadeMats=(()=>{if(!FAC_ON)return[];
  const S=256, shade=(c,f)=>{const o=new THREE.Color(c);o.multiplyScalar(f);return '#'+o.getHexString()};
  const P=FAC.pierre||'#ece5d6', V=FAC.vitre||'#3d4752', RF=FAC.reflet||'#65717e', CA=FAC.cadre||'#efeae0', FE=FAC.fer||'#2c3e35', AC=FAC.accent||'#c9a24a', BO=FAC.bois||'#4a3326';
  const glass=(x,a,b,w,h,f=CA,t=6)=>{x.fillStyle=f;x.fillRect(a-t,b-t,w+2*t,h+2*t);x.fillStyle=V;x.fillRect(a,b,w,h);x.fillStyle=RF;x.fillRect(a,b,w,h*.28)};
  const bricks=(x,m)=>{x.strokeStyle=shade(m,.82);x.lineWidth=1;for(let y=0;y<S;y+=8){x.beginPath();x.moveTo(0,y+.5);x.lineTo(S,y+.5);x.stroke();for(let k=(y/8)%2*12;k<S;k+=24){x.beginPath();x.moveTo(k+.5,y);x.lineTo(k+.5,y+8);x.stroke()}}};
  const arch=(x,a,b,w,h,c)=>{x.fillStyle=c;x.beginPath();x.moveTo(a,b+h);x.lineTo(a,b+w/2);x.arc(a+w/2,b+w/2,w/2,Math.PI,0);x.lineTo(a+w,b+h);x.closePath();x.fill()};
  const D={
    neoclassique(x,m){x.fillStyle=shade(m,.9);x.fillRect(0,0,S,14);x.fillStyle=shade(m,1.04);x.fillRect(0,14,S,4);
      x.fillStyle=P;x.fillRect(70,40,116,186);glass(x,82,52,92,162,CA,4);x.fillStyle=CA;x.fillRect(125,52,6,162);x.fillRect(82,104,92,5);
      x.fillStyle=shade(P,.9);x.fillRect(64,226,128,10);x.fillStyle=shade(m,.93);x.fillRect(0,250,S,6)},
    eclectique(x,m){bricks(x,m);x.fillStyle=P;x.fillRect(0,0,S,16);x.fillRect(0,238,S,8);
      x.fillRect(72,36,112,196);x.fillStyle=shade(P,.88);x.fillRect(66,30,124,16);x.fillStyle=P;x.fillRect(118,24,20,26);
      glass(x,84,52,88,166,CA,3);x.fillStyle=CA;x.fillRect(125,52,6,166);x.fillRect(84,100,88,5)},
    artnouveau(x,m){x.fillStyle=AC;x.fillRect(0,0,S,26);x.strokeStyle=FE;x.lineWidth=3;x.beginPath();for(let k=0;k<S;k+=32){x.moveTo(k,22);x.quadraticCurveTo(k+16,-4,k+32,22)}x.stroke();
      x.fillStyle=shade(m,.85);x.fillRect(0,26,S,4);arch(x,68,40,120,190,P);arch(x,80,52,96,170,V);x.fillStyle=RF;x.fillRect(80,100,96,30);
      x.strokeStyle=CA;x.lineWidth=4;x.beginPath();x.moveTo(128,52);x.lineTo(128,222);x.moveTo(80,104);x.quadraticCurveTo(128,84,176,104);x.stroke();
      x.strokeStyle=FE;x.lineWidth=3;x.strokeRect(60,196,136,40);x.beginPath();for(let k=68;k<196;k+=16){x.moveTo(k,236);x.bezierCurveTo(k-6,220,k+14,212,k+8,196)}x.stroke()},
    artdeco(x,m){x.fillStyle=shade(m,.9);x.fillRect(0,0,22,S);x.fillRect(S-22,0,22,S);x.fillStyle=P;
      for(let k=0;k<3;k++)x.fillRect(84+k*10,4+k*8,88-k*20,8);x.fillRect(22,0,S-44,4);
      glass(x,58,40,58,190,CA,4);glass(x,140,40,58,190,CA,4);x.fillStyle=CA;for(const a of [58,140]){x.fillRect(a,96,58,4);x.fillRect(a,150,58,4)}},
    moderniste(x,m){x.fillStyle=V;x.fillRect(0,70,S,112);x.fillStyle=RF;x.fillRect(0,70,S,30);x.fillStyle='#2a2f35';for(let k=0;k<S;k+=64)x.fillRect(k,70,4,112);
      x.fillRect(0,70,S,3);x.fillRect(0,179,S,3);x.fillStyle=shade(m,.8);x.fillRect(0,240,S,16);x.fillStyle=shade(m,1.05);x.fillRect(0,236,S,4)},
    beauxarts(x,m){x.strokeStyle=shade(m,.85);x.lineWidth=2;for(let y=0;y<S;y+=32){x.beginPath();x.moveTo(0,y+1);x.lineTo(S,y+1);x.stroke()}
      arch(x,70,30,116,174,shade(m,1.06));arch(x,82,42,92,162,V);x.fillStyle=RF;x.fillRect(82,88,92,26);x.fillStyle=P;x.fillRect(118,26,20,30);
      x.fillStyle=CA;x.fillRect(125,60,6,144);x.fillStyle=P;x.fillRect(64,204,128,8);x.fillRect(64,240,128,8);for(let k=70;k<190;k+=14)x.fillRect(k,212,7,28)},
    neoflamand(x,m){bricks(x,m);x.fillStyle=P;for(const y of [0,64,128,192])x.fillRect(0,y,S,10);
      x.fillStyle=P;x.fillRect(74,34,108,196);glass(x,84,44,88,176,P,2);x.fillStyle=P;x.fillRect(124,44,8,176);x.fillRect(84,108,88,8);
      x.strokeStyle=shade(V,1.5);x.lineWidth=1;for(let a=84;a<172;a+=11){x.beginPath();x.moveTo(a+.5,44);x.lineTo(a+.5,220);x.stroke()}for(let b=44;b<220;b+=14){x.beginPath();x.moveTo(84,b+.5);x.lineTo(172,b+.5);x.stroke()}},
    beton(x,m){x.strokeStyle=shade(m,.78);x.lineWidth=2;x.strokeRect(1,1,S-2,S-2);x.beginPath();x.moveTo(0,128);x.lineTo(S,128);x.stroke();
      x.fillStyle=shade(m,.6);x.fillRect(40,52,176,12);glass(x,46,64,164,140,'#30353b',3);x.fillStyle='#30353b';x.fillRect(126,64,4,140)},
    pittoresque(x,m){x.fillStyle=BO;for(const [a,b] of [[0,0],[0,246]])x.fillRect(a,b,S,10);for(const a of [0,60,196,S-10])x.fillRect(a,0,10,S);
      x.strokeStyle=BO;x.lineWidth=9;x.beginPath();x.moveTo(10,246);x.lineTo(60,140);x.moveTo(206,140);x.lineTo(S-10,246);x.stroke();
      glass(x,98,70,60,96,'#ffffff',5);x.fillStyle=FE;x.fillRect(70,64,24,108);x.fillRect(162,64,24,108);x.fillStyle='#ffffff';x.fillRect(125,70,5,96)}
  };
  return FAC_KEYS.map(k=>(((FAC.styles||{})[k])||['#dddddd']).map(m=>{
    const c=document.createElement('canvas');c.width=c.height=S*2;const x=c.getContext('2d');x.scale(2,2);x.fillStyle=m;x.fillRect(0,0,S,S);D[k](x,m);
    const t=new THREE.CanvasTexture(VX?VX.pixelise(c,VPIX,{skip:[V,RF],motif:FAC_MOTIF[k]||'pierre'}):c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=ANISO;
    if(VX)t.magFilter=THREE.NearestFilter;
    return wallMaterial(t,[V,RF])}))})();
const FAC_TINT=new THREE.Color(FAC.teinte||'#ffffff');
const CC=16; // collision cell
const HIDE=R.hide||[], TINT=R.tint||[];
const PALS=Object.fromEntries(Object.entries(K.palettes).map(([k,v])=>[k,v.map(c=>new THREE.Color(c))]));
function buildTile(i,j,[B,G,FS]){
  const sty=new Map((FS||[]).map(([b,f,y])=>[b,f])), fw=new Map();
  const tile={i,j,meshes:[],grid:new Map(),edges:null,x0:i*T-60,z0:j*T-60,x1:(i+1)*T+60,z1:(j+1)*T+60};
  const edges=[];
  const addEdge=(ax,az,bx,bz,eh)=>{const id=edges.length/5;edges.push(ax,az,bx,bz,eh);
    const i0=Math.floor(Math.min(ax,bx)/CC),i1=Math.floor(Math.max(ax,bx)/CC),j0=Math.floor(Math.min(az,bz)/CC),j1=Math.floor(Math.max(az,bz)/CC);
    for(let a=i0;a<=i1;a++)for(let b=j0;b<=j1;b++){const k=gkey(a,b);const l=tile.grid.get(k);l?l.push(id):tile.grid.set(k,[id])}};
  let seed=(i*7919+j*104729)>>>0||1; const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
  const w=[],wu=[],wc=[],r=[],rcs=[],gp=[],gpc=[];
  for(let bi=0;bi<B.length;bi++){const [h10,rings]=B[bi];
    const h=h10/10; const rs=rings.map(q=>{const v=[];for(let k=0;k<q.length;k+=2)v.push(new THREE.Vector2(q[k]/10,q[k+1]/10));return v});
    let col=WALLS[Math.floor(rnd()*WALLS.length)], rc=h<9&&rnd()<.4?ROOF_TILE:ROOFS[Math.floor(rnd()*ROOFS.length)];
    const p0=rs[0][0]; let hid=null;
    for(const hd of HIDE)if(Math.hypot(p0.x-hd[0],p0.y-hd[1])<hd[2]){hid=hd;break}
    if(hid){if(hid[3])for(const ring of rs)for(let k=0;k<ring.length;k++){const a=ring[k],b=ring[(k+1)%ring.length];addEdge(a.x,a.y,b.x,b.y,h)}continue}
    for(const tn of TINT)if(Math.hypot(p0.x-tn[0],p0.y-tn[1])<tn[2]){const pal=PALS[tn[3]];if(!pal)break;col=pal[Math.floor(rnd()*pal.length)];if(tn[3]==='gp')rc=ROOFS[1%ROOFS.length];break}
    const vScale=Math.max(1,Math.round(h/3.3))/h;
    let W=w,WU=wu,WC=wc; const fs=sty.get(bi);
    if(fs&&facadeMats[fs-1]&&!TINT.some(tn=>Math.hypot(p0.x-tn[0],p0.y-tn[1])<tn[2])){const vs=facadeMats[fs-1],v=Math.floor(rnd()*vs.length),key=(fs-1)*16+v;
      let g=fw.get(key);if(!g)fw.set(key,g={mat:vs[v],w:[],wu:[],wc:[]});W=g.w;WU=g.wu;WC=g.wc;
      const f=.9+rnd()*.1;col=new THREE.Color(FAC_TINT.r*f,FAC_TINT.g*f,FAC_TINT.b*f);if(fs===9&&h<12)rc=ROOF_TILE}
    if(VX)(tile.vox||=[]).push({rs,h,col,seed:(bi*7919+i*104723+j*31)%2147483646+1});
    for(const ring of rs){ let u=0;
      for(let k=0;k<ring.length;k++){
        const a=ring[k],b=ring[(k+1)%ring.length]; const L=a.distanceTo(b); if(L<0.01)continue;
        addEdge(a.x,a.y,b.x,b.y,h);
        const u0=u/4,u1=(u+L)/4; u+=L; const v1=h*vScale;
        W.push(a.x,0,a.y,b.x,0,b.y,b.x,h,b.y, a.x,0,a.y,b.x,h,b.y,a.x,h,a.y);
        WU.push(u0,0,u1,0,u1,v1, u0,0,u1,v1,u0,v1);
        for(let q=0;q<6;q++)WC.push(col.r,col.g,col.b);
      }}
    const o=rs[0], holes=rs.slice(1); let tris; try{tris=THREE.ShapeUtils.triangulateShape(o,holes)}catch(e){tris=[]}
    const all=o.concat(...holes);
    for(let t of tris){const a=all[t[0]],b=all[t[1]],c=all[t[2]];if((b.y-a.y)*(c.x-a.x)-(b.x-a.x)*(c.y-a.y)<0)t=[t[0],t[2],t[1]];for(const idx of t){const p=all[idx];r.push(p.x,h,p.y);rcs.push(rc.r,rc.g,rc.b)}}
    if(VX&&!holes.length){const tt=VX.toitDeuxPans(o,h,rnd,VOX);if(tt){ // toit à deux pans + pignons dans la couleur du mur
      gp.push(...tt.pans);for(let q=0;q<tt.pans.length/3;q++)gpc.push(rc.r,rc.g,rc.b);
      W.push(...tt.pignons);for(let q=0;q<6;q++){WU.push(.04,.5);WC.push(col.r,col.g,col.b)}}}
  }
  if(w.length){
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(w,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(wu,2));g.setAttribute('color',new THREE.Float32BufferAttribute(wc,3));g.computeVertexNormals();
    const m=new THREE.Mesh(g,wallMat);m.castShadow=m.receiveShadow=true;tile.meshes.push(m);
  }
  for(const {mat,w:fw2,wu:fu,wc:fc} of fw.values()){
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(fw2,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(fu,2));g.setAttribute('color',new THREE.Float32BufferAttribute(fc,3));g.computeVertexNormals();
    const m=new THREE.Mesh(g,mat);m.castShadow=m.receiveShadow=true;tile.meshes.push(m);
  }
  if(r.length){
    const gr=flatGeo(r);gr.setAttribute('color',new THREE.Float32BufferAttribute(rcs,3));
    const mr=new THREE.Mesh(gr,roofMat);mr.castShadow=mr.receiveShadow=true;tile.meshes.push(mr);
  }
  if(gp.length){
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(gp,3));g.setAttribute('color',new THREE.Float32BufferAttribute(gpc,3));g.computeVertexNormals();
    const m=new THREE.Mesh(g,roofMat);m.castShadow=m.receiveShadow=true;tile.meshes.push(m);
  }
  const rl=roadsByTile.get(gkey(i,j))||[];
  if(rl.length){
    const cars=rl.filter(r=>r.c!==PED), peds=rl.filter(r=>r.c===PED);
    const add=(pos,mat,order)=>{if(!pos.length)return;const m=new THREE.Mesh(flatGeo(pos),mat);m.receiveShadow=true;m.renderOrder=order;tile.meshes.push(m)};
    add(ribbon([],rl,r=>r.c===SRV?r.w+1.5:r.w+5,0.02),M_SIDE,1);
    add(ribbon([],peds,r=>r.w,0.04),M_PED,2);
    if(M_MAJ===M_ROAD)add(ribbon([],cars,r=>r.w,0.06),M_ROAD,3);
    else{add(ribbon([],cars.filter(r=>!MAJ.has(r.c)),r=>r.w,0.06),M_ROAD,3);add(ribbon([],cars.filter(r=>MAJ.has(r.c)),r=>r.w,0.065),M_MAJ,3)}
    add(dashes([],cars),M_DASH,4);
  }
  if(G){
    const tri=(arr,y)=>{const pos=[];for(let k=0;k<arr.length;k+=6){let ax=arr[k],az=arr[k+1],bx=arr[k+2],bz=arr[k+3],cx=arr[k+4],cz=arr[k+5];
      if((bz-az)*(cx-ax)-(bx-ax)*(cz-az)<0){[bx,cx]=[cx,bx];[bz,cz]=[cz,bz]}pos.push(ax,y,az,bx,y,bz,cx,y,cz)}return pos};
    const addF=(arr,mat,y,order)=>{if(!arr||!arr.length)return;const m=new THREE.Mesh(flatGeo(tri(arr,y)),mat);m.receiveShadow=true;m.renderOrder=order;tile.meshes.push(m);return m};
    addF(G.g1,M_FOREST,-0.02,0); addF(G.g0,M_GRASS,-0.01,0); addF(G.g2,M_PITCH,0.0,0);
    const eau=addF(G.w,M_WATER,0.01,0); if(eau&&REFL){eau.layers.set(1);EAUX.push(eau)} // l'eau ne se reflète pas elle-même
    if(VX&&G.w&&G.w.length)tile.eau=G.w;
    if(VX&&G.w&&G.w.length){const q=VX.bordQuai(G.w);if(q.length){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(q,3));g.computeVertexNormals();
      const m=new THREE.Mesh(g,M_QUAI);m.castShadow=m.receiveShadow=true;tile.meshes.push(m)}}
    const t=G.t; const n=t.length/2;
    if(n){
      const tr=new THREE.InstancedMesh(TRUNK,bark2,n), cr=new THREE.InstancedMesh(CROWN,crownMat,n);
      const M=new THREE.Matrix4(), q=new THREE.Quaternion(), sc=new THREE.Vector3(), p=new THREE.Vector3(), c=new THREE.Color();
      for(let k=0;k<n;k++){const x=t[k*2],z=t[k*2+1];const r=Math.abs(Math.sin(x*12.9898+z*78.233)*43758.5453)%1;const s=0.75+r*0.6;
        q.setFromAxisAngle(UPV,r*6.28);
        p.set(x,0,z);sc.set(s,s*(0.9+r*0.4),s);M.compose(p,q,sc);tr.setMatrixAt(k,M);
        p.set(x,5.6*s,z);sc.set(3*s,3.3*s,3*s);M.compose(p,q,sc);cr.setMatrixAt(k,M);
        {const f=K.nature.feuillage;c.setHSL(f.teinte[0]+r*f.teinte[1],f.saturation[0]+r*f.saturation[1],f.luminosite[0]+r*f.luminosite[1])}cr.setColorAt(k,c);
        addEdge(x-0.35,z-0.35,x+0.35,z-0.35,8);addEdge(x+0.35,z-0.35,x+0.35,z+0.35,8);addEdge(x+0.35,z+0.35,x-0.35,z+0.35,8);addEdge(x-0.35,z+0.35,x-0.35,z-0.35,8);}
      tr.castShadow=cr.castShadow=true; cr.receiveShadow=true; tr.computeBoundingSphere(); cr.computeBoundingSphere(); tile.meshes.push(tr,cr);
    }
  }
  tile.edges=new Float32Array(edges);
  for(const m of tile.meshes)scene.add(m);
  return tile;
}
const tileSet=new Set(R.tiles.map(([i,j])=>gkey(i,j)));
const hasG=new Set((R.gtiles||[]).map(([i,j])=>gkey(i,j))); for(const k of hasG)tileSet.add(k);
const SM=(color,roughness=1)=>new THREE.MeshStandardMaterial({color,roughness,metalness:0});
const M_GRASS=SM(K.nature.pelouse), M_FOREST=SM(K.nature.foret), M_PITCH=SM(K.nature.terrain,.95);
const M_WATER=new THREE.MeshStandardMaterial({color:K.nature.eau,roughness:.08,metalness:.1,envMapIntensity:1.6});
const M_QUAI=VX&&VX.texMonde(new THREE.MeshStandardMaterial({color:VOX.quai||'#cfc8bb',roughness:.9,side:THREE.DoubleSide}),VT.pierre,1.6,{vertical:true});
// reflets des façades dans le canal (pas en qualité basse)
const REFL=VX&&QUAL!=='basse'&&VOX.reflets!==0?VX.reflets(renderer,scene,camera,M_WATER,VOX):null, EAUX=[];
if(REFL)camera.layers.enable(1);
const TRUNK=new THREE.CylinderGeometry(0.18,0.28,3.6,6); TRUNK.translate(0,1.8,0);
const CROWN=VX?VX.couronneCubes():new THREE.IcosahedronGeometry(1,1); const UPV=new THREE.Vector3(0,1,0);
const bark2=SM(K.nature.tronc), crownMat=SM('#ffffff',.9);
if(VX)crownMat.vertexColors=true;
const fetchTile=t=>Promise.all([hasB.has(t.k)?getJSON(`data/t/${t.i}_${t.j}.json`):[],hasG.has(t.k)?getJSON(`data/g/${t.i}_${t.j}.json`):null,hasF.has(t.k)?getJSON(`data/f/${t.i}_${t.j}.json`).catch(()=>[]):[]]);
for(const k of roadsByTile.keys())tileSet.add(k);
const loaded=new Map(), pending=new Set(), buildQ=[];
let inflight=0;
function wantTiles(x,z,rad){
  const out=[]; const i0=Math.floor((x-rad)/T),i1=Math.floor((x+rad)/T),j0=Math.floor((z-rad)/T),j1=Math.floor((z+rad)/T);
  for(let i=i0;i<=i1;i++)for(let j=j0;j<=j1;j++){const k=gkey(i,j);if(!tileSet.has(k))continue;
    const dx=Math.max(i*T-x,0,x-(i+1)*T),dz=Math.max(j*T-z,0,z-(j+1)*T);const d=Math.hypot(dx,dz);if(d<=rad)out.push({i,j,k,d})}
  return out.sort((a,b)=>a.d-b.d);
}
const hasB=new Set(R.tiles.map(([i,j])=>gkey(i,j)));
function pump(){
  const want=wantTiles(st.x,st.z,1000);
  for(const t of want){
    if(loaded.has(t.k)||pending.has(t.k))continue;
    if(inflight>=3)break;
    pending.add(t.k);inflight++;
    fetchTile(t).then(B=>{buildQ.push({...t,B})}).catch(()=>{pending.delete(t.k)}).finally(()=>inflight--);
  }
  for(const [k,tile] of loaded){
    const cx=(tile.i+.5)*T,cz=(tile.j+.5)*T;
    if(Math.hypot(cx-st.x,cz-st.z)>1900){for(const m of tile.meshes){scene.remove(m);m.geometry.dispose()}loaded.delete(k)}
  }
  busy.style.display=want.slice(0,4).some(t=>!loaded.has(t.k))?'block':'none';
}
// détails autour du joueur (voxel) : corniches, balcons, lampadaires…
const DET=VX&&VOX.details!==false?VX.details(scene,K,VOX,{bloque:(x,z)=>pushOut(x,z,0,.8).hit}):null;
function roadsNear(x,z){const out=[],ci=Math.floor(x/T),cj=Math.floor(z/T),RR=(VOX.rayon??170)+20;
  for(let a=ci-1;a<=ci+1;a++)for(let b=cj-1;b<=cj+1;b++)for(const r of roadsByTile.get(gkey(a,b))||[]){if(r.c===PED||r.c===SRV)continue;
    const p=r.pts;for(let k=0;k<p.length;k+=2)if(Math.abs(p[k]-x)<RR&&Math.abs(p[k+1]-z)<RR){out.push(r);break}}
  return out}
function buildOne(){
  if(!buildQ.length)return;
  buildQ.sort((a,b)=>Math.hypot((a.i+.5)*T-st.x,(a.j+.5)*T-st.z)-Math.hypot((b.i+.5)*T-st.x,(b.j+.5)*T-st.z));
  const t=buildQ.shift(); pending.delete(t.k); if(loaded.has(t.k))return;
  loaded.set(t.k,buildTile(t.i,t.j,t.B));
}

// ---------- street names lookup ----------
const sgrid=new Map(), SC=30;
roads.forEach((r,ri)=>{const p=r.pts;for(let i=0;i<p.length-2;i+=2){
  const i0=Math.floor(Math.min(p[i],p[i+2])/SC),i1=Math.floor(Math.max(p[i],p[i+2])/SC),j0=Math.floor(Math.min(p[i+1],p[i+3])/SC),j1=Math.floor(Math.max(p[i+1],p[i+3])/SC);
  for(let a=i0;a<=i1;a++)for(let b=j0;b<=j1;b++){const k=gkey(a,b);let l=sgrid.get(k);if(!l)sgrid.set(k,l=[]);l.push(ri,i)}}});
function segDist(px,pz,ax,az,bx,bz){const dx=bx-ax,dz=bz-az,L2=dx*dx+dz*dz;let t=L2?((px-ax)*dx+(pz-az)*dz)/L2:0;t=Math.max(0,Math.min(1,t));const x=ax+dx*t,z=az+dz*t;return [Math.hypot(px-x,pz-z),x,z,dx,dz]}
function nearestRoad(x,z,filter,rc=1){
  let best=null,bd=1e9; const i=Math.floor(x/SC),j=Math.floor(z/SC);
  for(let a=i-rc;a<=i+rc;a++)for(let b=j-rc;b<=j+rc;b++){const l=sgrid.get(gkey(a,b));if(!l)continue;
    for(let k=0;k<l.length;k+=2){const r=roads[l[k]];if(filter&&!filter(r))continue;const p=r.pts,s=l[k+1];const d=segDist(x,z,p[s],p[s+1],p[s+2],p[s+3]);if(d[0]<bd){bd=d[0];best={r,d}}}}
  return best&&{...best,dist:bd};
}
// communes
const communes=R.communes.map(([name,polys])=>({name:name.split(' - ')[0],polys:polys.map(p=>{const a=[];for(let i=0;i<p.length;i+=2)a.push(p[i],p[i+1]);return a})}));
function inPoly(x,z,p){let c=false;for(let i=0,j=p.length-2;i<p.length;j=i,i+=2){const xi=p[i],zi=p[i+1],xj=p[j],zj=p[j+1];if((zi>z)!==(zj>z)&&x<(xj-xi)*(z-zi)/(zj-zi)+xi)c=!c}return c}
const communeAt=(x,z)=>communes.find(c=>c.polys.some(p=>inPoly(x,z,p)))?.name||'Bruxelles';

const statics=[];
// ---------- landmarks ----------
if(R.landmarks){
    const stone=c=>new THREE.MeshLambertMaterial({color:c});
  const lmCol={grid:new Map(),x0:1e9,z0:1e9,x1:-1e9,z1:-1e9}, led=[];
  const ledge=(ax,az,bx,bz,eh)=>{const id=led.length/5;led.push(ax,az,bx,bz,eh);lmCol.x0=Math.min(lmCol.x0,ax,bx)-5;lmCol.z0=Math.min(lmCol.z0,az,bz)-5;lmCol.x1=Math.max(lmCol.x1,ax,bx)+5;lmCol.z1=Math.max(lmCol.z1,az,bz)+5;
    const i0=Math.floor(Math.min(ax,bx)/CC),i1=Math.floor(Math.max(ax,bx)/CC),j0=Math.floor(Math.min(az,bz)/CC),j1=Math.floor(Math.max(az,bz)/CC);
    for(let a=i0;a<=i1;a++)for(let b=j0;b<=j1;b++){const k=gkey(a,b);const l=lmCol.grid.get(k);l?l.push(id):lmCol.grid.set(k,[id])}};
  const box2=(g,x,z,ry,hw,hd,eh)=>{const c=Math.cos(ry),s=Math.sin(ry);const P=[[-hw,-hd],[hw,-hd],[hw,hd],[-hw,hd]].map(([u,v])=>[x+u*c+v*s,z-u*s+v*c]);for(let i=0;i<4;i++)ledge(P[i][0],P[i][1],P[(i+1)%4][0],P[(i+1)%4][1],eh)};
  const put=(parent,geo,mat,x,y,z)=>{const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);m.castShadow=m.receiveShadow=true;parent.add(m);return m};
  const tube=(parent,a,b,r,mat)=>{const d=new THREE.Vector3().subVectors(b,a);const m=new THREE.Mesh(new THREE.CylinderGeometry(r,r,d.length(),12),mat);m.position.copy(a).addScaledVector(d,.5);m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),d.clone().normalize());m.castShadow=true;parent.add(m)};
  const ctx={THREE,renderer,scene,R,skin:K,put,tube,box2,stone,cache:R};
  for(const L of R.landmarks){
    const g=new THREE.Group(); g.position.set(L.x,0,L.z); g.rotation.y=L.ry||0; scene.add(g);
    const fn=BUILD[L.t]; if(!fn){console.warn('Monument inconnu dans le skin :',L.t);continue}
    try{fn({...ctx,g,L})}catch(e){console.error('Monument',L.t,e)}
  }
  lmCol.edges=new Float32Array(led); statics.push(lmCol);
}

// ---------- car ----------
const car=new THREE.Group(); scene.add(car);
{
  const paint=new THREE.MeshStandardMaterial({color:K.voiture.carrosserie,roughness:.62,metalness:0,envMap:scene.environment,envMapIntensity:.12});
  const dark=new THREE.MeshStandardMaterial({color:K.voiture.sombre,roughness:.6});
  const glass=new THREE.MeshStandardMaterial({color:K.voiture.vitres,roughness:.1,metalness:.6});
  const light=new THREE.MeshBasicMaterial({color:K.voiture.phares}), rear=new THREE.MeshBasicMaterial({color:K.voiture.feuxArriere});
  const box=(w,h,l,m,x,y,z)=>{const b=new THREE.Mesh(new THREE.BoxGeometry(w,h,l),m);b.position.set(x,y,z);b.castShadow=true;car.add(b);return b};
  car.userData.paint=paint;
  box(1.78,0.62,4.1,paint,0,0.62,0);
  box(1.56,0.55,2.0,glass,0,1.2,-0.25);
  box(1.6,0.08,1.9,paint,0,1.5,-0.25);
  box(1.8,0.25,0.15,dark,0,0.42,2.08); box(1.8,0.25,0.15,dark,0,0.42,-2.08);
  box(0.35,0.14,0.05,light,0.62,0.74,2.06); box(0.35,0.14,0.05,light,-0.62,0.74,2.06);
  box(0.35,0.12,0.05,rear,0.64,0.76,-2.06); box(0.35,0.12,0.05,rear,-0.64,0.76,-2.06);
  const wg=new THREE.CylinderGeometry(0.34,0.34,0.26,18); wg.rotateZ(Math.PI/2);
  car.userData.wheels=[[0.82,1.3],[-0.82,1.3],[0.82,-1.3],[-0.82,-1.3]].map(([x,z])=>{const w=new THREE.Mesh(wg,dark);w.position.set(x,0.34,z);w.castShadow=true;w.rotation.order='YXZ';car.add(w);return w});
  // phares qui éclairent la route (skins de nuit : lumiere.phares > 0)
  if(L.phares){const sp=new THREE.SpotLight(K.voiture.phares,L.phares,70,0.42,0.6,1.2);sp.position.set(0,0.75,2.2);sp.target.position.set(0,0,11);car.add(sp,sp.target)}
}
const MAINS=new Set(['primary','secondary','tertiary'].map(c=>R.classes.indexOf(c)));
const carS={x:0,z:0,y:0,h:0,v:0,steer:0}; let st=carS;
const heS={x:0,z:0,y:0,h:0,v:0,vx:0,vz:0,vy:0,rot:0,heli:true};
const poS={x:0,z:0,y:0,h:0,v:0,vy:0,poney:true}; let poEtat={air:false,turn:0,lift:0};
function placeOnRoad(x,z,filter,faceX,faceZ){
  let best=null; for(let rc=1;!best&&rc<40;rc*=2)best=nearestRoad(x,z,filter,rc);
  if(!best)return;
  const [,rx,rz,dx,dz]=best.d; let h=Math.atan2(dx,dz);
  if(faceX!==undefined&&Math.sin(h)*(faceZ-rz)-Math.cos(h)*(faceX-rx)<0)h+=Math.PI;
  Object.assign(carS,{x:rx,z:rz,h,v:0,steer:0}); camInit=false; if(st!==carS){st=carS;majMode()}
}
// départ : ?pos=x,z (mètres depuis la Grand-Place, x vers l'est, z vers le sud), et en option ,x2,z2 = point vers lequel regarder
// mode photo : ?photo=x,y,z,cx,cy,cz fixe la caméra en (x,y,z) et la tourne vers (cx,cy,cz) (pour comparer des rendus)
const PHOTO=(new URLSearchParams(location.search).get('photo')||'').split(',').map(Number).filter(Number.isFinite);
if(PHOTO.length===6)document.body.classList.add('photo');
const POS=(new URLSearchParams(location.search).get('pos')||'').split(',').map(Number).filter(Number.isFinite);
const spawn=()=>POS.length>=2?placeOnRoad(POS[0],POS[1],r=>r.c!==PED,POS[2],POS[3]):placeOnRoad(280,130,r=>MAINS.has(r.c));

// ---------- input ----------
const keys={};
const map={ArrowUp:'up',KeyW:'up',KeyZ:'up',ArrowDown:'down',KeyS:'down',ArrowLeft:'left',KeyA:'left',KeyQ:'left',ArrowRight:'right',KeyD:'right',Space:'brake'};
let camMode=0, camInit=false;
addEventListener('keydown',e=>{if(/INPUT|SELECT|TEXTAREA/.test(e.target.tagName))return;const k=map[e.code];if(k){keys[k]=1;e.preventDefault()} if(e.code==='KeyC')camMode=(camMode+1)%3; if(e.code==='KeyH')toggleHeli(); if(e.code==='KeyP')togglePoney(); if(e.code==='ShiftLeft'||e.code==='ShiftRight'||e.code==='KeyX'){keys.sink=1;e.preventDefault()} if(e.code==='KeyR'){spawn();pin.visible=false}});
addEventListener('keyup',e=>{const k=map[e.code];if(k)keys[k]=0; if(e.code==='ShiftLeft'||e.code==='ShiftRight'||e.code==='KeyX')keys.sink=0});
$('#hbtn').addEventListener('click',()=>{toggleHeli();$('#hbtn').blur()});
$('#pbtn').addEventListener('click',()=>{togglePoney();$('#pbtn').blur()});
addEventListener('blur',()=>{for(const k in keys)keys[k]=0});
if(matchMedia('(pointer:coarse)').matches)document.body.classList.add('touch');
document.querySelectorAll('.tc button').forEach(b=>{const k=b.dataset.k;
  const on=e=>{e.preventDefault();keys[k]=1;b.classList.add('on')}, off=e=>{e.preventDefault();keys[k]=0;b.classList.remove('on')};
  b.addEventListener('pointerdown',on);b.addEventListener('pointerup',off);b.addEventListener('pointercancel',off);b.addEventListener('pointerleave',off);});
addEventListener('touchstart',()=>document.body.classList.add('touch'),{once:true});

// ---------- physics ----------
function pushOut(px,pz,py=0,RAD=1.0){
  let hit=false,nx=0,nz=0; const i=Math.floor(px/CC),j=Math.floor(pz/CC);
  for(const tile of [...loaded.values(),...statics]){
    if(px<tile.x0||px>tile.x1||pz<tile.z0||pz>tile.z1)continue;
    const E=tile.edges; const seen=new Set();
    for(let a=i-1;a<=i+1;a++)for(let b=j-1;b<=j+1;b++){const l=tile.grid.get(gkey(a,b));if(!l)continue;
      for(const id of l){if(seen.has(id))continue;seen.add(id);const o=id*5;if(E[o+4]<py)continue;
        const [d,x,z]=segDist(px,pz,E[o],E[o+1],E[o+2],E[o+3]);
        if(d<RAD){let ox,oz;if(d){const k=(RAD-d)/d;ox=(px-x)*k;oz=(pz-z)*k}else{ox=RAD;oz=0}px+=ox;pz+=oz;nx+=ox;nz+=oz;hit=true}}}
  }
  return {px,pz,hit,nx,nz};
}
function step(dt){
  const up=keys.up?1:0, dn=keys.down?1:0, br=keys.brake?1:0;
  const steerIn=(keys.left?1:0)-(keys.right?1:0);
  const maxSteer=0.6/(1+Math.abs(st.v)*0.06);
  st.steer+=(steerIn*maxSteer-st.steer)*Math.min(1,dt*8);
  let a=0;
  if(up) a=st.v<-0.5?16:9*(1-st.v/26);
  if(dn) a=st.v>0.5?-16:-6*(1+st.v/8);
  if(br) a=-Math.sign(st.v)*20;
  a-=st.v*0.08+Math.sign(st.v)*0.6*(!up&&!dn?1:0);
  const nv=st.v+a*dt; st.v=(br||(!up&&!dn))&&Math.sign(nv)!==Math.sign(st.v)?0:nv;
  st.h+=st.v*Math.tan(st.steer)/2.6*dt;
  const fx=Math.sin(st.h),fz=Math.cos(st.h);
  let x=st.x+fx*st.v*dt, z=st.z+fz*st.v*dt;
  for(let it=0;it<2;it++){
    let any=false;
    for(const off of [1.35,-1.35]){
      const r=pushOut(x+fx*off,z+fz*off); if(r.hit){x+=r.px-(x+fx*off);z+=r.pz-(z+fz*off);any=true;
        const L=Math.hypot(r.nx,r.nz)||1; const dot=(fx*r.nx+fz*r.nz)/L*Math.sign(st.v);
        if(dot<-0.3)st.v*=0.4; else st.v*=0.985;}
    }
    if(!any)break;
  }
  st.x=Math.max(bx0,Math.min(bx1,x)); st.z=Math.max(bz0,Math.min(bz1,z));
  car.position.set(st.x,0,st.z); car.rotation.y=st.h;
  const ws=car.userData.wheels; for(const w of ws)w.rotation.x+=st.v*dt/0.34;
  ws[0].rotation.y=ws[1].rotation.y=st.steer;
}

// ---------- helicopter ----------
const heli=new THREE.Group(); heli.visible=false; scene.add(heli);
{
  const H=K.helicoptere, body=new THREE.MeshStandardMaterial({color:H.carrosserie,roughness:.4,metalness:.3}), dark=new THREE.MeshStandardMaterial({color:H.sombre,roughness:.6}), glass=new THREE.MeshStandardMaterial({color:H.vitres,roughness:.05,metalness:.5,transparent:true,opacity:.75}), white=new THREE.MeshLambertMaterial({color:H.derive});
  const m=(g,mat,x,y,z)=>{const o=new THREE.Mesh(g,mat);o.position.set(x,y,z);o.castShadow=true;heli.add(o);return o};
  const cab=m(new THREE.SphereGeometry(1.4,20,14),body,0,1.9,0.4); cab.scale.set(1,0.95,1.6);
  const bub=m(new THREE.SphereGeometry(1.15,20,14,0,Math.PI*2,0,Math.PI/2),glass,0,2.0,1.4); bub.rotation.x=Math.PI/2.4; bub.scale.set(1,1,0.9);
  const boom=m(new THREE.CylinderGeometry(0.22,0.38,5.2,10),body,0,2.25,-3.2); boom.rotation.x=Math.PI/2;
  m(new THREE.BoxGeometry(0.12,1.4,0.9),white,0,2.8,-5.6);
  m(new THREE.BoxGeometry(1.6,0.08,0.5),body,0,2.3,-5.2);
  for(const x of [-0.95,0.95]){const sk=m(new THREE.CylinderGeometry(0.07,0.07,3.6,8),dark,x,0.12,0.3);sk.rotation.x=Math.PI/2;
    for(const z of [-0.7,1.2]){m(new THREE.CylinderGeometry(0.05,0.05,0.9,6),dark,x*0.8,0.55,z)}}
  m(new THREE.CylinderGeometry(0.12,0.12,0.6,8),dark,0,3.35,0.3);
  const rotor=new THREE.Group(); rotor.position.set(0,3.65,0.3); heli.add(rotor);
  for(const a of [0,Math.PI/2]){const b=new THREE.Mesh(new THREE.BoxGeometry(10.5,0.06,0.32),dark);b.rotation.y=a;b.castShadow=true;rotor.add(b)}
  const tail=new THREE.Group(); tail.position.set(0.12,2.9,-5.75); heli.add(tail);
  for(const a of [0,Math.PI/2]){const b=new THREE.Mesh(new THREE.BoxGeometry(0.04,1.5,0.14),dark);b.rotation.x=a;tail.add(b)}
  heli.userData={rotor,tail};
}
// Changer de monture : voiture, hélicoptère ou poney. Rappeler le mode en cours ramène à la voiture,
// garée où on l'a laissée (ou déplacée sur la route la plus proche si on s'en est éloigné).
function changeMode(vers){
  if(st===heS&&casseHeli&&casseHeli.chute)return; // pas d'échappatoire pendant la chute
  const de=st; if(vers===de)vers=carS; if(vers===de)return;
  if(vers===carS){st=carS; if(Math.hypot(carS.x-de.x,carS.z-de.z)>15)placeOnRoad(de.x,de.z,r=>r.c!==PED);}
  else{ // la nouvelle monture apparaît à côté de la voiture, ou là où on est
    const x=de===carS?carS.x+Math.cos(carS.h)*4:de.x, z=de===carS?carS.z-Math.sin(carS.h)*4:de.z;
    Object.assign(vers,{x,z,y:de===carS?0:de.y,h:de.h,v:0,vy:0}); if(vers===heS)Object.assign(heS,{vx:0,vz:0});
    st=vers;
  }
  camInit=false; majMode();
}
function majMode(){
  heli.visible=st===heS; poney.visible=st===poS;
  document.body.classList.toggle('flying',st===heS); document.body.classList.toggle('poney',st===poS);
  $('#hbtn').textContent=st===heS?'🚗 Voiture':'🚁 Hélicoptère';
  $('#pbtn').textContent=st===poS?'🚗 Voiture':'🐴 '+PO.nom;
}
const toggleHeli=toCar=>changeMode(toCar?carS:heS), togglePoney=()=>changeMode(poS);

// ---------- poney ailé ----------
const PO=K.poney, poney=creePoney(PO); poney.visible=false; scene.add(poney); $('#pbtn').textContent='🐴 '+PO.nom;
function stepPo(dt){poEtat=stepPoney(poS,dt,keys,PO,pushOut,[bx0,bx1,bz0,bz1])}
function stepHeli(dt){
  const s=heS, fwd=(keys.up?1:0)-(keys.down?1:0), turn=(keys.left?1:0)-(keys.right?1:0), lift=(keys.brake||keys.rise?1:0)-(keys.sink?1:0);
  s.vy+=((lift*9)-s.vy)*Math.min(1,dt*2.5);
  const air=s.y>0.3;
  s.rot+=((air||lift>0?1:0.15)-s.rot)*Math.min(1,dt*1.8);
  if(air){
    s.h+=turn*1.1*dt;
    const fx=Math.sin(s.h),fz=Math.cos(s.h);
    s.vx+=fx*fwd*14*dt; s.vz+=fz*fwd*14*dt;
    const k=Math.exp(-dt*0.55); s.vx*=k; s.vz*=k;
  }else{s.vx*=0.8;s.vz*=0.8; s.h+=turn*0.4*dt*s.rot;}
  s.y=Math.max(0,Math.min(450,s.y+s.vy*dt*(s.rot>0.6||s.vy<0?1:0)));
  if(s.y===0&&s.vy<0)s.vy=0;
  let x=s.x+s.vx*dt, z=s.z+s.vz*dt;
  const r=pushOut(x,z,s.y+0.2,4.2); if(r.hit){x=r.px;z=r.pz;const L=Math.hypot(r.nx,r.nz)||1,nx=r.nx/L,nz=r.nz/L,d=s.vx*nx+s.vz*nz;if(d<0){s.vx-=d*nx*1.4;s.vz-=d*nz*1.4}}
  s.x=Math.max(bx0,Math.min(bx1,x)); s.z=Math.max(bz0,Math.min(bz1,z));
  const fx=Math.sin(s.h),fz=Math.cos(s.h); const vf=s.vx*fx+s.vz*fz, vs=s.vx*fz-s.vz*fx;
  s.v=Math.hypot(s.vx,s.vz);
  heli.position.set(s.x,s.y,s.z); heli.rotation.set(0,s.h,0);
  heli.rotateX(Math.max(-.3,Math.min(.3,vf*0.012+fwd*0.08*(air?1:0)))); heli.rotateZ(Math.max(-.35,Math.min(.35,-vs*0.02-turn*0.12*(air?1:0))));
  heli.userData.rotor.rotation.y+=dt*28*s.rot; heli.userData.tail.rotation.x+=dt*40*s.rot;
}

// ---------- camera ----------
const camPos=new THREE.Vector3(), tmp=new THREE.Vector3(), look=new THREE.Vector3();
function updateCam(dt){
  const fx=Math.sin(st.h),fz=Math.cos(st.h), H=st===heS, y=st.y;
  if(st===poS&&camMode<2){ // poney : caméra derrière, ou dans les yeux du poney
    if(camMode===0){tmp.set(st.x-fx*7,y+3.2,st.z-fz*7);
      if(!camInit){camPos.copy(tmp);camInit=true}
      camPos.lerp(tmp,1-Math.exp(-dt*4)); camPos.y=Math.max(camPos.y,1.2);
      camera.position.copy(camPos); look.set(st.x+fx*4,y+1.6,st.z+fz*4); camera.lookAt(look);
    }else{camera.position.set(st.x+fx*1.45,y+2.15,st.z+fz*1.45); look.set(st.x+fx*12,y+1.4-(y>0.1?3:0),st.z+fz*12); camera.lookAt(look);}
  }else if(camMode===0&&H){
    tmp.set(st.x-fx*16,y+6.5,st.z-fz*16);
    if(!camInit){camPos.copy(tmp);camInit=true}
    camPos.lerp(tmp,1-Math.exp(-dt*3)); camPos.y=Math.max(camPos.y,1.5);
    camera.position.copy(camPos); look.set(st.x+fx*8,y+1,st.z+fz*8); camera.lookAt(look);
  }else if(camMode===1&&H){
    camera.position.set(st.x+fx*1.6,y+2.1,st.z+fz*1.6); look.set(st.x+fx*20,y-3,st.z+fz*20); camera.lookAt(look);
  }else if(camMode===0){
    tmp.set(st.x-fx*7.5,3.4,st.z-fz*7.5);
    if(!camInit){camPos.copy(tmp);camInit=true}
    camPos.lerp(tmp,1-Math.exp(-dt*5));
    camera.position.copy(camPos); look.set(st.x+fx*4,1.2,st.z+fz*4); camera.lookAt(look);
  }else if(camMode===1){
    camera.position.set(st.x+fx*0.2,1.35,st.z+fz*0.2); look.set(st.x+fx*10,1.2,st.z+fz*10); camera.lookAt(look);
  }else{
    camera.position.set(st.x-fx*25,y+70,st.z-fz*25); look.set(st.x+fx*10,y,st.z+fz*10); camera.lookAt(look);
  }
  if(PHOTO.length===6){camera.position.set(PHOTO[0],PHOTO[1],PHOTO[2]);camera.lookAt(PHOTO[3],PHOTO[4],PHOTO[5])}
  placeSun(st.x,0,st.z);
}

// ---------- address search ----------
const norm=t=>t.normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const pin=new THREE.Group();{const m=new THREE.MeshBasicMaterial({color:K.interface.accent});const c=new THREE.Mesh(new THREE.ConeGeometry(2.2,6,16),m);c.rotation.x=Math.PI;c.position.y=3;const b=new THREE.Mesh(new THREE.SphereGeometry(3,20,14),m);b.position.y=8;pin.add(c,b);pin.visible=false;scene.add(pin)}
let pinH=0, streets=null, addrLoading=null;
function loadAddresses(){
  if(addrLoading)return addrLoading;
  return addrLoading=getJSON('data/addresses.json').then(A=>{
    streets=A.map(([name,com,pc,flat])=>({name,com,pc,n:norm(name),flat}));
    const byN=new Map(); for(const s of streets){const l=byN.get(s.n);l?l.push(s):byN.set(s.n,[s])}
    const firstRoad=new Map(); roads.forEach(r=>{if(r.n>=0&&!firstRoad.has(r.n))firstRoad.set(r.n,r)});
    R.names.forEach((nm,ni)=>{
      const parts=nm.split(' - '); const hit=parts.map(p=>byN.get(norm(p))).find(Boolean);
      if(hit){const all=norm(nm);for(const s of hit)if(!s.n.includes(all))s.n=all;return}
      const r=firstRoad.get(ni); if(!r)return; const p=r.pts,k=Math.floor(p.length/4)*2;
      streets.push({name:nm,com:communeAt(p[k],p[k+1]),pc:'',n:norm(nm),flat:['',Math.round(p[k]*10),Math.round(p[k+1]*10)]});
    });
    if(qEl.value)update();
  }).catch(()=>{addrLoading=null});
}
function search(q){
  q=norm(q); if(q.length<2||!streets)return [];
  const words=q.split(' '); let num=null; const rest=[];
  for(const w of words){ if(num===null&&/^\d+[a-z]?$/.test(w))num=w; else rest.push(w); }
  if(!rest.length)return [];
  const out=[];
  for(const s of streets){
    if(!rest.every(w=>s.n.includes(w)||(s.com&&norm(s.com).includes(w))))continue;
    const sc=(s.n.startsWith(rest[0])?0:1)+(` ${s.n} `.includes(` ${rest.join(' ')} `)?0:1)+s.n.length/200;
    out.push({s,sc});
  }
  if(num)for(const o of out){const f=o.s.flat;for(let i=0;i<f.length;i+=3)if(norm(f[i])===num){o.sc-=3;break}}
  out.sort((a,b)=>a.sc-b.sc);
  return out.slice(0,7).map(({s})=>{
    const f=s.flat; let hit=null;
    if(num){ for(let i=0;i<f.length;i+=3)if(norm(f[i])===num){hit=i;break}
      if(hit===null){let bd=1e9;const nv=parseInt(num);for(let i=0;i<f.length;i+=3){const d=Math.abs(parseInt(f[i])-nv);if(d<bd){bd=d;hit=i}}} }
    else hit=Math.floor(f.length/6)*3;
    return {label:s.name+(num&&f[hit]?' '+f[hit]:''),sub:[s.pc,s.com].filter(Boolean).join(' '),x:f[hit+1]/10,z:f[hit+2]/10};
  });
}
function goTo(x,z){
  placeOnRoad(x,z,r=>r.c!==PED,x,z);
  pin.position.set(x,0,z); pin.visible=true; pinH=0; pump();
}
const qEl=$('#q'), sugEl=$('#sug'); let results=[], sel=0;
function renderSug(){sugEl.innerHTML='';results.forEach((r,i)=>{const b=document.createElement('button');b.type='button';if(i===sel)b.className='sel';b.append(r.label);const sm=document.createElement('small');sm.textContent=r.sub;b.append(sm);b.onclick=()=>pick(i);sugEl.append(b)});
  const msg=!streets&&qEl.value.trim()?'Chargement des adresses…':qEl.value.trim().length>2&&!results.length?'Aucune adresse trouvée':'';
  if(msg){const b=document.createElement('button');b.type='button';b.disabled=true;b.textContent=msg;sugEl.append(b)}}
const MON=(R.landmarks||[]).map(L=>({label:L.name,sub:'Monument',x:L.x,z:L.z}));
const FRK=FRITS.map(([n,x,z])=>({label:n||'Fritkot',sub:'Fritkot',x,z})); // « fritkot » dans la recherche : les plus proches d'abord
function update(){const q=norm(qEl.value);
  const fr=q?FRK.filter(f=>norm(f.label+' fritkot friterie frituur').includes(q)).sort((a,b)=>Math.hypot(a.x-st.x,a.z-st.z)-Math.hypot(b.x-st.x,b.z-st.z)):[];
  results=q?[...MON.filter(m=>norm(m.label).includes(q)),...fr,...search(qEl.value)].slice(0,8):MON;sel=0;renderSug()}
function pick(i){const r=results[i];if(!r)return;goTo(r.x,r.z);qEl.value=r.label;results=[];sugEl.innerHTML='';qEl.blur()}
qEl.addEventListener('focus',()=>{loadAddresses();update()});
qEl.addEventListener('input',update);
qEl.addEventListener('keydown',e=>{if(e.key==='ArrowDown'){sel=Math.min(results.length-1,sel+1);renderSug();e.preventDefault()}else if(e.key==='ArrowUp'){sel=Math.max(0,sel-1);renderSug();e.preventDefault()}else if(e.key==='Escape'){results=[];sugEl.innerHTML='';qEl.blur()}});
$('#find').addEventListener('submit',e=>{e.preventDefault();pick(sel)});
qEl.addEventListener('blur',()=>setTimeout(()=>{if(document.activeElement!==qEl){results=[];sugEl.innerHTML=''}},200));

// ---------- cabine de la place Poelaert (clin d'œil à Dikkenek) ----------
// Une cabine téléphonique sur la place Poelaert ; en s'approchant, Claudy y raconte son carjacking.
const CAB=K.poelaert;
const cabine=(()=>{if(!CAB)return null;
  const P0={x:24,z:999}, nr=nearestRoad(P0.x,P0.z,r=>r.c!==PED,4); let x=P0.x,z=P0.z,ry=0;
  if(nr){const [,rx,rz,dx,dz]=nr.d, L=Math.hypot(dx,dz)||1, o=nr.r.w/2+2.6; x=rx-dz/L*o; z=rz+dx/L*o; ry=Math.atan2(dx,dz)}
  const g=new THREE.Group(); g.position.set(x,0,z); g.rotation.y=ry; scene.add(g);
  const frame=new THREE.MeshLambertMaterial({color:CAB.couleur}), glass=new THREE.MeshStandardMaterial({color:'#bfe0ef',transparent:true,opacity:.35,roughness:.1});
  const add=(geo,mat,x,y,z)=>{const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);m.castShadow=true;g.add(m);return m};
  for(const [px,pz] of [[-.55,-.55],[.55,-.55],[-.55,.55],[.55,.55]])add(new THREE.BoxGeometry(.1,2.3,.1),frame,px,1.15,pz);
  add(new THREE.BoxGeometry(1.3,.22,1.3),frame,0,2.4,0); add(new THREE.BoxGeometry(1.2,.12,1.2),frame,0,.06,0);
  for(const [w,d,px,pz] of [[1.1,.03,0,-.55],[.03,1.1,-.55,0],[.03,1.1,.55,0]])add(new THREE.BoxGeometry(w,1.9,d),glass,px,1.2,pz);
  add(new THREE.BoxGeometry(.3,.45,.12),new THREE.MeshLambertMaterial({color:'#2a2a2a'}),0,1.4,-.47);
  // panneau « TÉLÉPHONE » sur les 4 faces du toit
  const c=document.createElement('canvas');c.width=256;c.height=48;const x2=c.getContext('2d');x2.fillStyle=CAB.couleur;x2.fillRect(0,0,256,48);x2.fillStyle='#fff';x2.font='bold 30px Arial';x2.textAlign='center';x2.textBaseline='middle';x2.fillText('TÉLÉPHONE',128,26);
  const sign=new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(c)});
  for(let k=0;k<4;k++){const m=new THREE.Mesh(new THREE.PlaneGeometry(1.26,.22),sign);m.rotation.y=k*Math.PI/2;m.position.set(Math.sin(k*Math.PI/2)*.66,2.4,Math.cos(k*Math.PI/2)*.66);g.add(m)}
  // icône 📞 qui flotte au-dessus, visible de loin
  const ic=document.createElement('canvas');ic.width=ic.height=128;const i2=ic.getContext('2d');i2.fillStyle=K.interface.accent;i2.beginPath();i2.arc(64,64,60,0,7);i2.fill();i2.font='72px sans-serif';i2.textAlign='center';i2.textBaseline='middle';i2.fillText('📞',64,70);
  const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:new THREE.CanvasTexture(ic),depthTest:false}));sp.scale.set(3,3,1);sp.renderOrder=10;sp.position.set(x,6,z);scene.add(sp);
  return {x,z,cx:P0.x,cz:P0.z,sp,t:0,vu:false,timers:[]};
})();
const appelEl=$('#appel');
function stopAppel(){if(!cabine)return;cabine.timers.forEach(clearTimeout);cabine.timers=[];appelEl.classList.remove('on')}
function lanceAppel(){
  stopAppel(); appelEl.innerHTML=''; const h=document.createElement('b'); h.textContent=CAB.titre; appelEl.append(h);
  const box=document.createElement('div'); appelEl.append(box); appelEl.classList.add('on');
  let t=600; CAB.repliques.forEach(l=>{cabine.timers.push(setTimeout(()=>{const p=document.createElement('p');p.textContent=l;box.append(p);while(box.children.length>3)box.firstChild.remove()},t)); t+=Math.max(1800,l.length*55)});
  cabine.timers.push(setTimeout(()=>appelEl.classList.remove('on'),t+3500));
}
if(cabine)appelEl.addEventListener('click',stopAppel);
function stepCabine(dt){
  if(!cabine)return; cabine.t+=dt; cabine.sp.position.y=6+Math.sin(cabine.t*2.5)*.4;
  const d=Math.hypot(st.x-cabine.cx,st.z-cabine.cz); // distance au centre de la place
  if(!cabine.vu&&d<75&&(st===carS||st.y<60)){cabine.vu=true;lanceAppel()}
  else if(cabine.vu&&d>220){cabine.vu=false;stopAppel()} // on peut revenir l'écouter
}

// ---------- nids de poule ----------
// Générés au hasard mais toujours aux mêmes endroits (graine = tronçon de rue), seulement autour du joueur.
// Rouler dessus en voiture rapporte des points ; un nid déjà « pris » ne rapporte plus rien.
const NID={densite:1/45, pts:10, rayon:160, max:1500};
const nidHit=new Set(); let nids=[], nidSegs=new Set(), nidCx=1e9, nidCz=1e9, score=0, nbNids=0, nidT=0;
const rng=seed=>()=>{seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const nidGeo=(()=>{ // disque irrégulier, centre plus sombre
  const r=rng(42), N=14, pos=[0,0,0], col=[.55,.55,.55], idx=[];
  for(let k=0;k<N;k++){const a=k/N*Math.PI*2, d=.75+r()*.35; pos.push(Math.cos(a)*d,0,Math.sin(a)*d); col.push(1,1,1); idx.push(0,1+(k+1)%N,1+k)}
  const g=new THREE.BufferGeometry(); g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3)); g.setAttribute('color',new THREE.Float32BufferAttribute(col,3)); g.setIndex(idx); g.computeVertexNormals(); return g})();
const nidMat=flatMat('#ffffff',5); nidMat.vertexColors=true;
const nidMesh=new THREE.InstancedMesh(nidGeo,nidMat,NID.max); nidMesh.count=0; nidMesh.receiveShadow=true; nidMesh.renderOrder=5; nidMesh.frustumCulled=false; scene.add(nidMesh);
const NID_PRIS=new THREE.Color(K.routes.nidDePouleRebouche), NID_OK=new THREE.Color(K.routes.nidDePoule);
function nidsFor(ri,i){ // nids d'un tronçon (route ri, point i)
  const r=roads[ri], p=r.pts, ax=p[i],az=p[i+1],bx=p[i+2],bz=p[i+3], L=Math.hypot(bx-ax,bz-az); if(L<2)return [];
  const g=rng(ri*7919+i*131+1), n=Math.floor(L*NID.densite+g()), out=[], ux=(bx-ax)/L, uz=(bz-az)/L, lat=Math.max(0,r.w/2-0.9);
  for(let k=0;k<n;k++){const t=g()*L, o=(g()*2-1)*lat, rad=.45+g()*.6;
    out.push({id:ri+':'+i+':'+k, x:ax+ux*t-uz*o, z:az+uz*t+ux*o, r:rad, sx:rad*(.8+g()*.4), sz:rad*(.8+g()*.4), a:g()*6.28})}
  return out;
}
const _m=new THREE.Matrix4(), _q=new THREE.Quaternion(), _v=new THREE.Vector3(), _s=new THREE.Vector3(), _e=new THREE.Euler();
function refreshNids(){ // recalcule la liste quand le joueur s'est assez déplacé
  if(Math.hypot(st.x-nidCx,st.z-nidCz)<40)return; nidCx=st.x; nidCz=st.z;
  const c=Math.ceil(NID.rayon/SC), i=Math.floor(st.x/SC), j=Math.floor(st.z/SC), segs=new Set(); nids=[];
  for(let a=i-c;a<=i+c;a++)for(let b=j-c;b<=j+c;b++){const l=sgrid.get(gkey(a,b));if(!l)continue;
    for(let k=0;k<l.length;k+=2){const ri=l[k],pi=l[k+1],key=ri*4096+pi; if(segs.has(key)||roads[ri].c===PED)continue; segs.add(key);
      for(const h of nidsFor(ri,pi))if(nids.length<NID.max&&Math.hypot(h.x-st.x,h.z-st.z)<NID.rayon+30)nids.push(h)}}
  nids.forEach((h,k)=>{_m.compose(_v.set(h.x,0.09,h.z),_q.setFromEuler(_e.set(0,h.a,0)),_s.set(h.sx,1,h.sz));nidMesh.setMatrixAt(k,_m);nidMesh.setColorAt(k,nidHit.has(h.id)?NID_PRIS:NID_OK)});
  nidMesh.count=nids.length; nidMesh.instanceMatrix.needsUpdate=true; if(nidMesh.instanceColor)nidMesh.instanceColor.needsUpdate=true;
}
const scoreEl=$('#score'), popEl=$('#pop');
let nbAvions=0, scoreHeli=0; // l'hélico a son propre compteur : il n'abîme pas la voiture
const plur=(n,m)=>n+' '+m+(n>1?'s':'');
function showScore(){
  let h='🚗 '+score+' <small>pts · '+plur(nbNids,'nid')+' de poule</small>';
  if(st===heS||scoreHeli||nbAvions){const d=casseHeli?casseHeli.n:0;
    h+='<br>🚁 '+scoreHeli+' <small>pts · '+plur(nbAvions,'avion')+' évité'+(nbAvions>1?'s':'')+(d?' · état '+'💥'.repeat(d)+'▫️'.repeat(Math.max(0,5-d)):'')+'</small>'}
  scoreEl.innerHTML=h;
}
function popup(txt,ms=1100){const d=document.createElement('div');d.textContent=txt;d.style.animationDuration=ms+'ms';popEl.append(d);setTimeout(()=>d.remove(),ms)}
function stepNids(dt){
  refreshNids();
  if(st===carS&&Math.abs(st.v)>1.5)nids.forEach((h,k)=>{
    if(nidHit.has(h.id)||Math.hypot(h.x-st.x,h.z-st.z)>h.r+1.0)return;
    nidHit.add(h.id); const avant=score; score+=NID.pts; nbNids++; showScore(); popup('+'+NID.pts+' 🕳️'); bravo(avant,score);
    nidMesh.setColorAt(k,NID_PRIS); nidMesh.instanceColor.needsUpdate=true;
    nidT=0.35; st.v*=0.9; coffre.choc=true; // secousse et petite perte de vitesse
  });
  // secousse de la voiture (après step(), qui remet la position à plat)
  if(nidT>0){nidT=Math.max(0,nidT-dt); const k=nidT/0.35, w=Math.sin(nidT*60)*k;
    car.position.y=-0.12*k+0.06*w; car.rotation.x=0.05*w; car.rotation.z=0.04*Math.cos(nidT*47)*k}
  else if(st===carS){car.rotation.x=car.rotation.z=0}
}
showScore();

// ---------- coffre qui ne ferme plus ----------
// Le couvercle du coffre est articulé à l'avant (près de la lunette arrière). Fermé et verrouillé au début ;
// passé K.coffre.points, la serrure lâche : les trous et les freinages l'ouvrent, il rebondit sans se refermer.
const COF=K.coffre;
const coffre=(()=>{
  const piv=new THREE.Group(); piv.position.set(0,0.935,-1.25); car.add(piv);
  const lid=new THREE.Mesh(new THREE.BoxGeometry(1.74,0.05,0.84),new THREE.MeshStandardMaterial({color:K.voiture.carrosserie,roughness:.62,metalness:0,envMap:scene.environment,envMapIntensity:.12}));
  lid.position.set(0,0,-0.42); lid.castShadow=true; piv.add(lid);
  return {piv,a:0,w:0,casse:false,v0:0};
})();
function stepCoffre(dt,choc){
  const c=coffre;
  if(COF&&!c.casse&&score>=(c.seuil??COF.points)){c.casse=true;setTimeout(()=>popup(COF.message,3000),700);c.w=5}
  if(!c.casse){c.v0=st.v;return}
  const acc=(st.v-c.v0)/Math.max(dt,1e-3); c.v0=st.v;           // décélération = le couvercle part vers l'avant et s'ouvre
  if(choc)c.w+=4+Math.random()*3;                                 // nid de poule : gros coup
  let f=-9*Math.cos(c.a)                                           // la gravité le referme
        +Math.max(0,-acc)*0.6*Math.sign(st.v||1)                  // freinage
        +(Math.random()-.5)*Math.abs(st.v)*0.9;                    // vibrations de la route
  c.w+=f*dt; c.w*=Math.exp(-1.2*dt); c.a+=c.w*dt;
  if(c.a<0){c.a=0;c.w=-c.w*0.55;if(c.w<0.4)c.w=0}                  // claque et rebondit : la serrure ne tient plus
  if(c.a>1.25){c.a=1.25;c.w=-c.w*0.3}                              // butée grande ouverte
  c.piv.rotation.x=c.a;
}

// ---------- pare-chocs arrière qui se décroche ----------
// Passé K.parechoc.points, le pare-chocs arrière ne tient plus que d'un côté : il pend, ballotte,
// et chaque nid de poule le fait descendre un peu plus, jusqu'à traîner par terre.
const PAR=K.parechoc;
const parechoc=(()=>{
  const m=car.children.find(o=>o.isMesh&&o.position.z<-2&&Math.abs(o.position.y-0.42)<0.01); if(!m)return null;
  const piv=new THREE.Group(); piv.position.set(-0.9,0.42,-2.08); car.add(piv);
  car.remove(m); m.position.set(0.9,0,0); piv.add(m);
  return {piv,a:0,w:0,cible:0,casse:false};
})();
function stepParechoc(dt,choc){
  const p=parechoc; if(!p)return;
  if(PAR&&!p.casse&&score>=(p.seuil??PAR.points)){p.casse=true;p.cible=0.06;p.w=2;setTimeout(()=>popup(PAR.message,3000),700)}
  if(!p.casse)return;
  if(choc){p.cible=Math.min(0.19,p.cible+0.025);p.w+=1.5+Math.random()*1.5}  // chaque trou l'arrache un peu plus
  p.w+=((p.cible-p.a)*60+(Math.random()-.5)*Math.abs(st.v)*1.5)*dt;           // ressort mou + vibrations
  p.w*=Math.exp(-3*dt); p.a+=p.w*dt;
  if(p.a>0.19){p.a=0.19;p.w=-p.w*0.2}                                            // touche la route
  if(p.a<-0.03){p.a=-0.03;p.w=-p.w*0.3}                                          // cogne la carrosserie
  p.piv.rotation.z=-p.a;
}

// ---------- phare arrière qui pend par les fils ----------
// Passé K.phare.points, le feu arrière droit se décroche : il pend au bout de ses fils (pendule)
// et se balance avec les accélérations, les virages et les nids de poule. Il reste allumé.
const PHA=K.phare;
const phare=(()=>{
  const m=car.children.find(o=>o.isMesh&&o.position.z<-2&&o.position.x>0.5&&Math.abs(o.position.y-0.76)<0.01); if(!m)return null;
  return {m,piv:null,L:0.3,th:0,thw:0,ph:0,phw:0,v0:0,h0:0,casse:false};
})();
function decrochePhare(p){
  const {m}=p, y=m.position.y, x=m.position.x;
  const trou=new THREE.Mesh(new THREE.BoxGeometry(.33,.1,.03),new THREE.MeshBasicMaterial({color:'#050505'})); trou.position.copy(m.position); car.add(trou); p.trou=trou; p.pos0=m.position.clone();
  p.piv=new THREE.Group(); p.piv.position.set(x,y-0.02,-2.2); car.add(p.piv);
  car.remove(m); m.position.set(0,-p.L,0); p.piv.add(m);
  const fil=new THREE.MeshBasicMaterial({color:'#111'});
  for(const dx of [-.06,.06]){const f=new THREE.Mesh(new THREE.BoxGeometry(.012,p.L,.012),fil);f.position.set(dx,-p.L/2+0.03,0);p.piv.add(f)}
  p.thw=3; p.phw=2;
}
function stepPhare(dt,choc){
  const p=phare; if(!p)return;
  if(PHA&&!p.casse&&score>=(p.seuil??PHA.points)){p.casse=true;decrochePhare(p);setTimeout(()=>popup(PHA.message,3000),700)}
  if(!p.casse){p.v0=st.v;p.h0=st.h;return}
  const acc=(st.v-p.v0)/Math.max(dt,1e-3), lat=st.v*(st.h-p.h0)/Math.max(dt,1e-3); p.v0=st.v; p.h0=st.h;
  const g=9.8/p.L, n=Math.abs(st.v)*0.25;
  if(choc){p.thw+=2+Math.random()*3;p.phw+=(Math.random()-.5)*8}
  p.thw+=(-g*Math.sin(p.th)+acc/p.L*Math.cos(p.th)*0.5+(Math.random()-.5)*n)*dt;   // avant / arrière
  p.phw+=(-g*Math.sin(p.ph)-lat/p.L*Math.cos(p.ph)*0.5+(Math.random()-.5)*n)*dt;   // gauche / droite (virages)
  const k=Math.exp(-1.2*dt); p.thw*=k; p.phw*=k; p.th+=p.thw*dt; p.ph+=p.phw*dt;
  if(p.th<0){p.th=0;p.thw=-p.thw*0.4}            // cogne contre la carrosserie
  if(p.th>1.3){p.th=1.3;p.thw=-p.thw*0.4}
  p.ph=Math.max(-1,Math.min(1,p.ph));
  p.piv.rotation.set(p.th,0,p.ph);
}


// ---------- garage (tuning) et autoradio : voir src/tuning.js et src/radio.js ----------
const radio=new Radio();
const garage=setupGarage({THREE,car,coffre,K,radio,$});

// ---------- avions à éviter (en hélicoptère) ----------
// En vol au-dessus des toits, des avions de ligne traversent Bruxelles, dans l'axe de Zaventem.
// Ils visent la trajectoire de l'hélico : chaque avion évité rapporte des points (plus s'il est frôlé),
// un avion touché en retire et secoue l'hélico.
const AV=K.avions;
const ZAV={x:9270,z:-6050};                                   // aéroport de Zaventem dans les coordonnées du jeu
const AVC={altMin:30, delai:[5,9], max:3, vitesse:[70,85], T:11, frole:45, evite:130};
const avions=[]; let avT=3, avChoc=0, avMode=false; const alerteEl=$('#alerte');
const avMod=(()=>{ // un avion de ligne simplifié (≈ 38 m), modèle partagé
  if(!AV)return null;
  const blanc=new THREE.MeshLambertMaterial({color:AV.carrosserie}), bande=new THREE.MeshLambertMaterial({color:AV.bande}), gris=new THREE.MeshLambertMaterial({color:'#8a9099'}), vitre=new THREE.MeshBasicMaterial({color:'#1b2633'});
  const g=new THREE.Group(), m=(geo,mat,x,y,z,rx=0,ry=0,rz=0)=>{const o=new THREE.Mesh(geo,mat);o.position.set(x,y,z);o.rotation.set(rx,ry,rz);g.add(o);return o};
  const fus=new THREE.CylinderGeometry(2,2,30,16); fus.rotateX(Math.PI/2); m(fus,blanc,0,0,0);
  const nez=new THREE.SphereGeometry(2,16,10,0,Math.PI*2,0,Math.PI/2); nez.rotateX(Math.PI/2); nez.scale(1,1,1.8); m(nez,blanc,0,0,15);
  const queue=new THREE.ConeGeometry(2,8,16); queue.rotateX(-Math.PI/2); m(queue,blanc,0,0.4,-19);
  m(new THREE.BoxGeometry(0.2,0.6,30),bande,2.0,0.3,0); m(new THREE.BoxGeometry(0.2,0.6,30),bande,-2.0,0.3,0);
  m(new THREE.BoxGeometry(0.1,0.5,1.4),vitre,1.3,1.0,15.6,0,0.5,0); m(new THREE.BoxGeometry(0.1,0.5,1.4),vitre,-1.3,1.0,15.6,0,-0.5,0);
  const aile=new THREE.BoxGeometry(16,0.4,4.5); m(aile,blanc,9,-0.8,1,0,0.35,-0.05); m(aile,blanc,-9,-0.8,1,0,-0.35,0.05);
  const st2=new THREE.BoxGeometry(6,0.25,2.4); m(st2,blanc,3.2,0.8,-19,0,0.3,0); m(st2,blanc,-3.2,0.8,-19,0,-0.3,0);
  m(new THREE.BoxGeometry(0.4,6,3.6),bande,0,3.6,-19.5,-0.35,0,0);
  const mot=new THREE.CylinderGeometry(0.9,0.8,3.4,12); mot.rotateX(Math.PI/2); m(mot,gris,6,-1.9,3); m(mot,gris,-6,-1.9,3);
  g.traverse(o=>{if(o.isMesh)o.castShadow=true});
  return g;
})();
function lanceAvion(){
  const s=heS, sp=AVC.vitesse[0]+Math.random()*(AVC.vitesse[1]-AVC.vitesse[0]);
  // cible : là où sera l'hélico dans T secondes, décalée un peu ; altitude proche de la sienne
  const tx=s.x+s.vx*AVC.T+(Math.random()-.5)*24, tz=s.z+s.vz*AVC.T+(Math.random()-.5)*24, ty=Math.max(40,s.y+(Math.random()-.5)*10);
  let a=Math.atan2(ZAV.x-tx,ZAV.z-tz)+(Math.random()-.5)*0.6; if(Math.random()<.5)a+=Math.PI; // vers ou depuis Zaventem
  const dx=Math.sin(a), dz=Math.cos(a), vy=(Math.random()-.5)*3;
  const o=avMod.clone(); o.rotation.order='YXZ'; o.rotation.y=a; o.rotation.x=-vy/sp; scene.add(o);
  avions.push({o, x:tx-dx*sp*AVC.T, z:tz-dz*sp*AVC.T, y:ty-vy*AVC.T, dx, dz, vy, sp, dmin:1e9, passe:false, touche:false, t:0});
}
function heliDansAvion(p){ // hélico dans le repère de l'avion : fuselage, ailes, dérive (+ marge pour le rotor)
  const rx=heS.x-p.x, ry=heS.y+1.5-p.y, rz=heS.z-p.z, lz=rx*p.dx+rz*p.dz, lx=rx*p.dz-rz*p.dx;
  return (Math.abs(lz)<21&&Math.hypot(lx,ry)<6.5)||(Math.abs(lz-1)<6&&Math.abs(lx)<20&&Math.abs(ry+0.8)<4)||(Math.abs(lz+19)<5&&Math.abs(lx)<4&&ry>0&&ry<11);
}
const pioche=l=>l[Math.floor(Math.random()*l.length)];
function stepAvions(dt){
  if(!avMod)return;
  const enVol=st===heS&&heS.y>AVC.altMin&&!casseHeli.chute;
  if((st===heS)!==avMode){avMode=st===heS;showScore()}
  if(enVol&&avions.length<AVC.max&&(avT-=dt)<=0){avT=AVC.delai[0]+Math.random()*(AVC.delai[1]-AVC.delai[0]);lanceAvion()}
  for(let i=avions.length-1;i>=0;i--){const p=avions[i];
    p.t+=dt; p.x+=p.dx*p.sp*dt; p.z+=p.dz*p.sp*dt; p.y+=p.vy*dt; p.o.position.set(p.x,p.y,p.z);
    if(st===heS&&!p.passe){
      const d=Math.hypot(heS.x-p.x,heS.y-p.y,heS.z-p.z); p.dmin=Math.min(p.dmin,d);
      if(!p.touche&&!casseHeli.chute&&d<40&&heliDansAvion(p)){p.touche=true; const avant=scoreHeli; scoreHeli=Math.max(0,scoreHeli-AV.penalite);
        const msg=abimeHeli(); showScore(); popup((avant>scoreHeli?'-'+(avant-scoreHeli)+' ':'')+'💥 '+msg,2600);
        heS.vy=-10; heS.vx+=p.dx*12; heS.vz+=p.dz*12; avChoc=0.6}
      if((heS.x-p.x)*p.dx+(heS.z-p.z)*p.dz<-25){p.passe=true; // l'avion est passé
        if(!p.touche&&p.dmin<AVC.evite){const fr=p.dmin<AVC.frole, pts=fr?AV.pointsFrole:AV.pointsEvite, avant=score;
          scoreHeli+=pts; nbAvions++; showScore(); popup('+'+pts+' ✈️ '+pioche(fr?AV.messages.frole:AV.messages.evite),2200)}}
    }
    if(p.t>2*AVC.T+6){scene.remove(p.o);avions.splice(i,1)}
  }
  if(!enVol&&st!==heS)avT=3;
  // alerte : l'avion le plus menaçant (pas encore passé, à moins de 6 s), avec sa direction
  let men=null, tmin=6;
  if(st===heS&&heS.y>AVC.altMin*0.5)for(const p of avions){if(p.passe||p.touche)continue;const rx=heS.x-p.x,rz=heS.z-p.z,t=(rx*p.dx+rz*p.dz)/p.sp;if(t>0&&t<tmin){tmin=t;men=p}}
  if(men){const rx=men.x-heS.x,rz=men.z-heS.z,b=Math.atan2(rx,rz)-heS.h,a=Math.atan2(Math.sin(b),Math.cos(b)),dy=men.y-heS.y;
    const cote=Math.abs(a)<0.6?'devant':Math.abs(a)>2.5?'derrière':a>0?'à gauche':'à droite', haut=dy>6?', plus haut':dy<-6?', plus bas':', à ton altitude';
    alerteEl.textContent='✈️ Avion '+cote+haut+' !'; alerteEl.classList.add('on'); alerteEl.classList.toggle('urgent',tmin<2.5)}
  else alerteEl.classList.remove('on');
  if(avChoc>0){avChoc=Math.max(0,avChoc-dt);const k=avChoc/0.6;heli.rotateZ(Math.sin(avChoc*45)*0.25*k);heli.rotateX(Math.cos(avChoc*37)*0.15*k)}
}

// ---------- l'hélico se casse petit à petit ----------
// Chaque avion touché ajoute un dégât : 1 fumée, 2 patin qui pend, 3 rotor de queue arraché (l'hélico tourne),
// 4 moteur en feu (il peine à monter), 5 panne totale : il tombe, s'écrase, puis le garagiste le répare.
const casseHeli=(()=>{
  const ch=heli.children, skid=ch.find(o=>o.isMesh&&o.geometry.type==='CylinderGeometry'&&o.position.x>0.9&&o.position.y<0.2);
  let piv=null; if(skid){piv=new THREE.Group();piv.position.set(skid.position.x,skid.position.y,skid.position.z+1.8);heli.add(piv);}
  const tail=heli.userData.tail;
  return {n:0,skid,piv,tail,tailPos:tail.position.clone(),debris:null,sk:0,skw:0,chute:false,sol:0,fum:0,feu:0,rot:1};
})();
// fumée et flammes : petites sprites réutilisées
const fumTex=(()=>{const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d'),r=g.createRadialGradient(32,32,2,32,32,30);r.addColorStop(0,'#fff');r.addColorStop(1,'#fff0');g.fillStyle=r;g.fillRect(0,0,64,64);return new THREE.CanvasTexture(c)})();
const fum=[], _w=new THREE.Vector3();
function bouffee(feu){
  let p=fum.find(f=>!f.on); if(!p){if(fum.length>=160)return; const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:fumTex,transparent:true,depthWrite:false}));scene.add(sp);p={sp};fum.push(p)}
  heli.localToWorld(_w.set((Math.random()-.5)*.4,feu?2.7:2.9,-1.3));
  const n=casseHeli.n; p.on=true; p.t=0; p.feu=feu; p.max=feu?0.5:1.6+Math.random();
  p.sp.position.copy(_w); p.v=new THREE.Vector3((Math.random()-.5)*1.5,feu?1.5:2+Math.random(),(Math.random()-.5)*1.5);
  p.sp.material.color.set(feu?(Math.random()<.5?'#ffb020':'#ff5010'):n>=4?'#1a1a1a':n>=2?'#444':'#777'); p.sp.material.blending=feu?THREE.AdditiveBlending:THREE.NormalBlending; p.sp.visible=true;
}
function abimeHeli(){
  const c=casseHeli; c.n=Math.min(5,c.n+1); const D=AV.degats||[];
  if(c.n===2&&c.piv&&c.skid){heli.remove(c.skid);c.skid.position.set(0,0,-1.8);c.piv.add(c.skid);c.skw=-3}
  if(c.n===3&&c.tail.parent===heli){heli.remove(c.tail);c.tail.position.copy(c.tailPos);heli.localToWorld(c.tail.position);c.tail.quaternion.copy(heli.quaternion);scene.add(c.tail);
    c.debris={o:c.tail,v:new THREE.Vector3(heS.vx+(Math.random()-.5)*6,4,heS.vz+(Math.random()-.5)*6)}}
  if(c.n===5)c.chute=true;
  return D[c.n-1]||'Touché !';
}
function repareHeli(){
  const c=casseHeli; c.n=0; c.chute=false; c.sol=0; c.rot=1; c.vf=0; c.sk=0; c.skw=0;
  if(c.skid&&c.skid.parent===c.piv){c.piv.remove(c.skid);c.skid.position.set(c.piv.position.x,c.piv.position.y,c.piv.position.z-1.8);c.skid.rotation.set(Math.PI/2,0,0);heli.add(c.skid);c.piv.rotation.x=0}
  if(c.tail.parent!==heli){c.tail.parent&&c.tail.parent.remove(c.tail);c.tail.position.copy(c.tailPos);c.tail.rotation.set(0,0,0);heli.add(c.tail)}
  c.debris=null; heS.rot=1; showScore(); popup('🔧 '+(AV.reparation||'Réparé !'),3000);
}
function stepCasseHeli(dt){
  const c=casseHeli;
  // morceaux qui tombent (rotor de queue)
  if(c.debris){const d=c.debris;d.v.y-=9.8*dt;d.o.position.addScaledVector(d.v,dt);d.o.rotation.x+=dt*9;d.o.rotation.z+=dt*5;if(d.o.position.y<0.2){d.o.position.y=0.2;d.v.set(0,0,0)}}
  // fumée / flammes
  const vis=heli.visible&&c.n>0;
  if(vis){c.fum+=dt*[0,8,12,16,24,28][c.n];while(c.fum>1){c.fum--;bouffee(false)} if(c.n>=4){c.feu+=dt*18;while(c.feu>1){c.feu--;bouffee(true)}}}
  for(const p of fum){if(!p.on)continue;p.t+=dt;const k=p.t/p.max;if(k>=1){p.on=false;p.sp.visible=false;continue}
    p.sp.position.addScaledVector(p.v,dt);const sc=p.feu?0.8+k*0.8:1.2+k*(c.n>=4?6:4.5);p.sp.scale.set(sc,sc,1);p.sp.material.opacity=(p.feu?0.95:0.75)*(1-k*k)}
  if(st!==heS||c.n===0)return;
  // patin qui pend et ballotte
  if(c.n>=2&&c.piv){c.skw+=((-0.55-c.sk)*25+(Math.random()-.5)*heS.v*2)*dt;c.skw*=Math.exp(-2*dt);c.sk+=c.skw*dt;c.piv.rotation.x=c.sk}
  const air=heS.y>0.3;
  // plus de rotor de queue : l'hélico tourne tout seul
  if(c.n>=3&&air&&!c.chute)heS.h+=0.7*dt;
  // moteur en feu : il peine à tenir l'altitude
  if(c.n===4&&air)heS.vy-=5*dt;
  // panne totale : le rotor s'arrête et l'hélico tombe
  if(c.chute){
    if(air){heS.rot=Math.max(0.15,heS.rot-dt*0.5);c.vf=(c.vf||4)+9*dt;heS.vy=-c.vf;heS.h+=1.8*dt} // chute libre, même en tirant sur le manche
    else{ if(c.sol===0){c.sol=0.001;heS.vx=heS.vz=0;scoreHeli=Math.max(0,scoreHeli-(AV.penaliteCrash||0));showScore();popup('💥 '+(AV.crash||'Crash !'),3000);
        for(let k=0;k<40;k++)bouffee(k%2===0)}
      c.sol+=dt; heS.rot=0; if(c.sol>4)repareHeli()}
  }
}

// ---------- fritkots : les baraques à frites réparent la voiture ----------
// Positions réelles (OpenStreetMap, data/fritkots.json). S'arrêter devant une baraque en voiture répare
// une pièce cassée (la dernière cassée d'abord) ; chaque fritkot ne répare qu'une fois.
// La pièce réparée retient de nouveau autant de points que la première fois avant de lâcher.
const FK=K.fritkot;
const fritkots=(()=>{
  if(!FK||!FRITS.length)return [];
  const tex=(w,h,draw)=>{const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t};
  const enseigne=tex(512,96,(g,w,h)=>{g.fillStyle=FK.enseigne;g.fillRect(0,0,w,h);g.fillStyle=FK.texte;g.font='bold 72px Arial';g.textAlign='center';g.textBaseline='middle';g.fillText(FK.etiquette.toUpperCase(),w/2,h/2+4)});
  const store=tex(128,64,(g,w,h)=>{for(let i=0;i<8;i++){g.fillStyle=i%2?'#fff':FK.auvent;g.fillRect(i*16,0,16,h)}});
  const L=c=>new THREE.MeshLambertMaterial({color:c});
  const t=new THREE.Group(), m=(geo,mat,x,y,z,rx=0)=>{const o=new THREE.Mesh(geo,mat);o.position.set(x,y,z);o.rotation.x=rx;o.castShadow=true;t.add(o);return o};
  m(new THREE.BoxGeometry(3.4,2.7,2.6),L(FK.murs),0,1.35,0);
  m(new THREE.BoxGeometry(2.6,1.0,0.05),L('#1d2229'),0,1.55,1.31);                       // guichet
  m(new THREE.BoxGeometry(2.9,0.12,0.5),L('#b9b2a4'),0,1.0,1.5);                          // comptoir
  m(new THREE.BoxGeometry(3.5,0.05,1.1),new THREE.MeshLambertMaterial({map:store}),0,2.35,1.75,0.35); // auvent rayé
  const sign=new THREE.MeshBasicMaterial({map:enseigne});
  m(new THREE.BoxGeometry(3.6,0.75,0.2),[L(FK.enseigne),L(FK.enseigne),L(FK.enseigne),L(FK.enseigne),sign,sign],0,3.1,0);
  // cornet géant sur le toit
  const cornet=m(new THREE.ConeGeometry(0.75,1.6,14),L(FK.cornet),0,4.1,0,Math.PI); cornet.position.y=4.25;
  const frite=new THREE.BoxGeometry(0.14,0.9,0.14), jaune=L('#f2c230');
  for(let k=0;k<9;k++){const a=k/9*6.28,r=k?0.4:0;const f=m(frite,jaune,Math.cos(a)*r,5.2+(k%3)*0.08,Math.sin(a)*r);f.rotation.set((Math.random()-.5)*.4,0,(Math.random()-.5)*.4)}
  return FRITS.map(([nom,x,z])=>{
    let px=x,pz=z,ry=0; const nr=nearestRoad(x,z,null,3);
    if(nr&&nr.dist<70){const [,rx,rz,dx,dz]=nr.d, Ld=Math.hypot(dx,dz)||1, nx=-dz/Ld, nz=dx/Ld, cote=((x-rx)*nx+(z-rz)*nz)>=0?1:-1, o=nr.r.w/2+2.8;
      px=rx+nx*cote*o; pz=rz+nz*cote*o; ry=Math.atan2(-nx*cote,-nz*cote)}      // sur le trottoir, guichet vers la rue
    const g=t.clone(); g.position.set(px,0,pz); g.rotation.y=ry; g.visible=false; scene.add(g);
    return {nom,x:px,z:pz,g,utilise:false,vu:false,arret:0};
  });
})();
function repareUnePiece(){ // la dernière pièce cassée d'abord ; renvoie son nom ou null
  if(phare&&phare.casse){const p=phare;p.casse=false;p.piv.remove(p.m);car.remove(p.piv);car.remove(p.trou);p.m.position.copy(p.pos0);car.add(p.m);
    p.th=p.thw=p.ph=p.phw=0;p.seuil=score+PHA.points;return 'phare'}
  if(parechoc&&parechoc.casse){const p=parechoc;p.casse=false;p.a=p.w=p.cible=0;p.piv.rotation.z=0;p.seuil=score+PAR.points;return 'parechoc'}
  if(coffre.casse){const c=coffre;c.casse=false;c.a=c.w=0;c.piv.rotation.x=0;c.seuil=score+COF.points;return 'coffre'}
  return null;
}
let fkFrame=0;
function stepFritkots(dt){
  if(!fritkots.length)return;
  if(++fkFrame%30===0)for(const f of fritkots)f.g.visible=Math.hypot(f.x-st.x,f.z-st.z)<900;
  if(st!==carS)return;
  for(const f of fritkots){
    const d=Math.hypot(f.x-st.x,f.z-st.z);
    if(d>60){f.vu=false;f.arret=0;continue}
    if(d>14||f.vu)continue;
    if(Math.abs(st.v)<2.5)f.arret+=dt; else f.arret=0;
    if(f.arret<0.8)continue;                                    // il faut vraiment s'arrêter
    f.vu=true; const sous='🍟 '+FK.etiquette+(f.nom&&f.nom!==FK.etiquette?' · '+f.nom:'');
    if(f.utilise){bandeau(FK.dejaVenu,sous);continue}
    const piece=repareUnePiece();
    if(piece){f.utilise=true;bandeau(FK.reparations[piece],sous)} else bandeau(FK.rien,sous);
  }
}

// ---------- circulation : des voitures qu'on peut bloquer… ou percuter ----------
// Des voitures suivent les rues autour du joueur (côté droit de la chaussée) et tournent au hasard aux carrefours.
// Elles freinent devant un obstacle : se mettre en travers les bloque, et toute la file klaxonne.
// Les percuter trop vite = accident : tête-à-queue, feux de détresse, fumée et voix off (skin.json "circulation").
const CIR=K.circulation;
const son=(()=>{ // petits sons synthétisés (WebAudio) ; K coupe les bruitages
  let ctx=null, muet=localStorage.getItem('ketje-muet')==='1';
  const go=()=>{if(!ctx){try{ctx=new (window.AudioContext||window.webkitAudioContext)()}catch(e){}}if(ctx&&ctx.state==='suspended')ctx.resume()};
  addEventListener('keydown',e=>{go();if(e.code==='KeyK'&&e.target.tagName!=='INPUT'){muet=!muet;localStorage.setItem('ketje-muet',muet?'1':'0');popup(muet?'🔇 Bruitages coupés':'🔊 Bruitages remis');if(muet&&window.speechSynthesis)speechSynthesis.cancel()}});
  addEventListener('pointerdown',go);
  const env=(g,t,a,v,d)=>{g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(v,t+a);g.gain.setValueAtTime(v,t+d-0.04);g.gain.linearRampToValueAtTime(0,t+d)};
  return {
    get muet(){return muet},
    klaxon(vol){if(muet||!ctx||vol<=0.02)return;const t0=ctx.currentTime;
      for(const [t,d] of [[0,0.16],[0.22,0.34]]){const g=ctx.createGain(),f=ctx.createBiquadFilter();f.type='lowpass';f.frequency.value=1800;g.connect(f).connect(ctx.destination);env(g,t0+t,0.015,0.09*vol,d);
        for(const hz of [392,494]){const o=ctx.createOscillator();o.type='square';o.frequency.value=hz;o.connect(g);o.start(t0+t);o.stop(t0+t+d)}}},
    crash(vol=1){if(muet||!ctx)return;const t0=ctx.currentTime,n=ctx.sampleRate*0.8|0,b=ctx.createBuffer(1,n,ctx.sampleRate),d=b.getChannelData(0);
      for(let i=0;i<n;i++)d[i]=(Math.random()*2-1)*Math.exp(-i/n*6);
      const s=ctx.createBufferSource(),f=ctx.createBiquadFilter(),g=ctx.createGain();s.buffer=b;f.type='lowpass';f.frequency.value=2200;g.gain.value=0.5*vol;s.connect(f).connect(g).connect(ctx.destination);s.start(t0);
      const o=ctx.createOscillator(),g2=ctx.createGain();o.frequency.setValueAtTime(90,t0);o.frequency.exponentialRampToValueAtTime(35,t0+0.35);g2.gain.setValueAtTime(0.6*vol,t0);g2.gain.exponentialRampToValueAtTime(0.001,t0+0.4);o.connect(g2).connect(ctx.destination);o.start(t0);o.stop(t0+0.45);
      for(let k=0;k<3;k++){const m=ctx.createOscillator(),g3=ctx.createGain(),t=t0+0.05+k*0.11;m.type='triangle';m.frequency.value=1200+Math.random()*1800;g3.gain.setValueAtTime(0.06*vol,t);g3.gain.exponentialRampToValueAtTime(0.001,t+0.25);m.connect(g3).connect(ctx.destination);m.start(t);m.stop(t+0.26)}},
    voix(V){if(muet||!V)return;
      if(V.audio){const a=new Audio(`skins/${SKIN}/${V.audio}`);a.play().catch(()=>{});return}
      if(!window.speechSynthesis)return; speechSynthesis.cancel();
      const u=new SpeechSynthesisUtterance(V.dire||V.texte), lang=V.langue||'nl-BE', vs=speechSynthesis.getVoices(), L=v=>v.lang.replace('_','-');
      u.lang=lang; u.voice=vs.find(v=>L(v)===lang)||vs.find(v=>L(v).startsWith(lang.slice(0,2)))||null; u.rate=V.debit||1; u.pitch=V.hauteur||1; speechSynthesis.speak(u)}
  };
})();
if(window.speechSynthesis)speechSynthesis.getVoices(); // Chrome charge la liste des voix en différé
const trafic=(()=>{
  if(!CIR||CIR.actif===false)return null;
  const N=Math.max(0,Math.min(150,CIR.nombre??40)); if(!N)return null;
  const VMAX={motorway:25,trunk:20,primary:14,secondary:13,tertiary:12}; // m/s
  const ok=new Set(R.classes.map((c,i)=>i).filter(i=>i!==PED&&i!==SRV));
  // carrefours : chaque sommet de rue, indexé par sa position (les rues sont découpées aux intersections)
  const nk=(x,z)=>Math.round(x*10)*1e6+Math.round(z*10), nodes=new Map();
  roads.forEach((r,ri)=>{if(!ok.has(r.c))return;const p=r.pts;for(let v=0;v<p.length/2;v++){const k=nk(p[2*v],p[2*v+1]),l=nodes.get(k);l?l.push(ri,v):nodes.set(k,[ri,v])}});
  // modèle : 4 maillages instanciés (carrosserie colorée par voiture, vitres, pneus et pare-chocs, feux)
  const merge=parts=>{const pos=[],nor=[],col=[];
    for(const [g0,x,y,z,c] of parts){const g=g0.toNonIndexed();g.translate(x,y,z);pos.push(...g.attributes.position.array);nor.push(...g.attributes.normal.array);
      const cc=new THREE.Color(c||'#ffffff');for(let i=0;i<g.attributes.position.count;i++)col.push(cc.r,cc.g,cc.b)}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(nor,3));g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));return g};
  const B=(w,h,l)=>new THREE.BoxGeometry(w,h,l), wg=new THREE.CylinderGeometry(0.33,0.33,0.24,12); wg.rotateZ(Math.PI/2);
  const V=K.voiture, mk=(geo,mat)=>{const m=new THREE.InstancedMesh(geo,mat,N);m.frustumCulled=false;m.castShadow=true;scene.add(m);return m};
  const body=mk(merge([[B(1.76,0.6,4.0),0,0.62,0],[B(1.58,0.08,1.9),0,1.46,-0.2]]),new THREE.MeshStandardMaterial({roughness:.4,metalness:.3}));
  const glass=mk(merge([[B(1.54,0.52,1.96),0,1.18,-0.2]]),new THREE.MeshStandardMaterial({color:V.vitres,roughness:.1,metalness:.6}));
  const dark=mk(merge([[B(1.78,0.24,0.14),0,0.42,2.03],[B(1.78,0.24,0.14),0,0.42,-2.03],...[[0.8,1.28],[-0.8,1.28],[0.8,-1.28],[-0.8,-1.28]].map(([x,z])=>[wg,x,0.33,z])]),new THREE.MeshLambertMaterial({color:V.sombre}));
  const feux=mk(merge([[B(0.34,0.13,0.05),0.6,0.74,2.01,V.phares],[B(0.34,0.13,0.05),-0.6,0.74,2.01,V.phares],[B(0.34,0.12,0.05),0.62,0.76,-2.01,V.feuxArriere],[B(0.34,0.12,0.05),-0.62,0.76,-2.01,V.feuxArriere]]),new THREE.MeshBasicMaterial({vertexColors:true}));
  feux.castShadow=false;
  const COLS=(CIR.couleurs||['#ffffff']).map(c=>new THREE.Color(c)), BLANC=new THREE.Color('#ffffff'), ORANGE=new THREE.Color('#ffa000'), ETEINT=new THREE.Color('#3a3a3a');
  const cars=[]; for(let n=0;n<N;n++){cars.push({id:n,etat:'off',x:0,z:0,h:0,rx:0,rz:0,rh:0,v:0,col:COLS[n%COLS.length],sc:1});body.setColorAt(n,cars[n].col);feux.setColorAt(n,BLANC)}
  return {cars,nodes,nk,ok,VMAX,body,glass,dark,feux,meshes:[body,glass,dark,feux],BLANC,ORANGE,ETEINT,COLS};
})();
const JOUEUR={joueur:true};
let nbAccidents=0, klaxT=0, accT=0;
function poseVoiture(c){ // position sur le tronçon courant, décalée sur la bande de droite
  const p=roads[c.ri].pts,a=c.k,b=c.k+c.dir,ax=p[2*a],az=p[2*a+1],dx=p[2*b]-ax,dz=p[2*b+1]-az,L=Math.hypot(dx,dz)||1,ux=dx/L,uz=dz/L,s=Math.min(c.s,L);
  c.L=L; c.x=ax+ux*s-uz*c.off; c.z=az+uz*s+ux*c.off; c.h=Math.atan2(ux,uz);
}
function surRoute(c,ri,k,dir,s){const r=roads[ri];c.ri=ri;c.k=k;c.dir=dir;c.s=s;c.vmax=(trafic.VMAX[R.classes[r.c]]||9)*c.f;c.off=Math.min(r.w/4,3.5)}
function apparait(c,rmin,rmax){
  const T2=trafic;
  for(let t=0;t<25;t++){
    const a=Math.random()*6.283, d=rmin+Math.random()*(rmax-rmin), x=st.x+Math.sin(a)*d, z=st.z+Math.cos(a)*d;
    const l=sgrid.get(gkey(Math.floor(x/SC),Math.floor(z/SC))); if(!l)continue;
    const e=2*Math.floor(Math.random()*l.length/2), ri=l[e], k=l[e+1]/2, r=roads[ri]; if(!T2.ok.has(r.c))continue;
    const p=r.pts, L=Math.hypot(p[2*k+2]-p[2*k],p[2*k+3]-p[2*k+1]); if(L<2)continue;
    const dir=Math.random()<.5?1:-1; c.f=0.85+Math.random()*0.25;
    surRoute(c,ri,dir>0?k:k+1,dir,Math.random()*L); poseVoiture(c);
    if(Math.hypot(c.x-carS.x,c.z-carS.z)<20)continue;
    if(T2.cars.some(o=>o!==c&&o.etat!=='off'&&Math.hypot(o.x-c.x,o.z-c.z)<12))continue;
    Object.assign(c,{etat:'roule',v:c.vmax*0.7,rx:c.x,rz:c.z,rh:c.h,bloque:0,bj:0,ghost:0,klax:0.5+Math.random()*2,par:null,t:0,sc:0.92+Math.random()*0.16,
      col:T2.COLS[Math.floor(Math.random()*T2.COLS.length)]});
    T2.body.setColorAt(c.id,c.col); T2.body.instanceColor.needsUpdate=true; T2.feux.setColorAt(c.id,T2.BLANC); T2.feux.instanceColor.needsUpdate=true;
    return true;
  }
  c.etat='off'; return false;
}
function avanceVoiture(c,ds){
  const T2=trafic; c.s+=ds;
  for(let g=0;c.s>=c.L&&g<8;g++){
    c.s-=c.L; const r=roads[c.ri], p=r.pts, n=p.length/2, b=c.k+c.dir, fin=b===0||b===n-1;
    const ux=(p[2*b]-p[2*c.k])/c.L, uz=(p[2*b+1]-p[2*c.k+1])/c.L, l=T2.nodes.get(T2.nk(p[2*b],p[2*b+1]));
    let opts=[];
    if(l&&l.length>2&&(fin||Math.random()<0.35)){
      for(let q=0;q<l.length;q+=2){const rj=l[q],v=l[q+1];if(rj===c.ri)continue;const pj=roads[rj].pts,nj=pj.length/2;
        for(const d of [1,-1]){const w=v+d;if(w<0||w>=nj)continue;const dx=pj[2*w]-pj[2*v],dz=pj[2*w+1]-pj[2*v+1],Lw=Math.hypot(dx,dz)||1;
          if((dx*ux+dz*uz)/Lw>-0.5)opts.push([rj,v,d])}}}           // pas de demi-tour aux carrefours
    if(opts.length){const [rj,v,d]=opts[Math.floor(Math.random()*opts.length)];surRoute(c,rj,v,d,c.s)}
    else if(fin){c.k=b;c.dir=-c.dir}                                // impasse : demi-tour
    else c.k=b;
    poseVoiture(c);
  }
  poseVoiture(c);
}
function barriereDevant(x,z){ // collisions fixes hors bâtiments (barrières de chantier, monuments)
  const i=Math.floor(x/CC),j=Math.floor(z/CC);
  for(const t of statics){if(x<t.x0||x>t.x1||z<t.z0||z>t.z1||!t.edges)continue;const E=t.edges;
    for(let a=i-1;a<=i+1;a++)for(let b=j-1;b<=j+1;b++){const l=t.grid.get(gkey(a,b));if(!l)continue;
      for(const id of l){const o=id*5;if(segDist(x,z,E[o],E[o+1],E[o+2],E[o+3])[0]<2.2)return true}}}
  return false;
}
function fumeeVoiture(x,z,n){
  for(let i=0;i<n;i++){let p=fum.find(f=>!f.on);
    if(!p){if(fum.length>=160)return;const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:fumTex,transparent:true,depthWrite:false}));scene.add(sp);p={sp};fum.push(p)}
    p.on=true;p.t=0;p.feu=false;p.max=1+Math.random()*1.2;p.sp.position.set(x+(Math.random()-.5)*2,0.7,z+(Math.random()-.5)*2);
    p.v=new THREE.Vector3((Math.random()-.5)*2,1.2+Math.random(),(Math.random()-.5)*2);p.sp.material.color.set('#8c8782');p.sp.material.blending=THREE.NormalBlending;p.sp.visible=true}
}
function accident(c,nx,nz,choc,vpx,vpz){
  const fx=Math.sin(c.h),fz=Math.cos(c.h);
  c.etat='epave'; c.t=0; c.vx=fx*c.v*0.4-nx*choc*0.7+vpx*0.35; c.vz=fz*c.v*0.4-nz*choc*0.7+vpz*0.35; c.w=(Math.random()<.5?-1:1)*(1.5+choc*0.25); c.v=0;
  carS.v*=0.25; nidT=0.35; coffre.choc=true;                       // la Ketje encaisse aussi
  fumeeVoiture((c.x+carS.x)/2,(c.z+carS.z)/2,8);
  if(accT>0)return;                                               // pas de voix en rafale
  accT=2.5; nbAccidents++; son.crash(Math.min(1,0.4+choc/15));
  const V=CIR.voix||{}; setTimeout(()=>son.voix(V),350);
  bandeau(V.texte||'Accident !','💥 '+(CIR.accident||'Accident')+' n°'+nbAccidents);
}
const _tm=new THREE.Matrix4(), _tq=new THREE.Quaternion(), _tv=new THREE.Vector3(), _ts=new THREE.Vector3(), _tz=new THREE.Matrix4().makeScale(0,0,0);
function stepTrafic(dt){
  if(!trafic)return; const cars=trafic.cars; klaxT-=dt; accT-=dt;
  for(const c of cars){ // (ré)apparitions autour du joueur
    if(c.etat==='off'){if(Math.random()<0.15)apparait(c,25,320);continue}
    const d=Math.hypot(c.x-st.x,c.z-st.z);
    if(c.etat==='roule'&&d>420)apparait(c,180,340);
    else if(c.etat==='epave'&&(c.t>45||(c.t>15&&d>70)))apparait(c,180,340); // dépanneuse
  }
  // conduite : chaque voiture freine pour ce qui est devant elle, dans sa file (dont la Ketje, même garée)
  for(const c of cars){ if(c.etat!=='roule')continue;
    const fx=Math.sin(c.h),fz=Math.cos(c.h); let gap=1e9,par=null;
    const test=(o,x,z)=>{const rx=x-c.x,rz=z-c.z,av=rx*fx+rz*fz;if(av<=0||av>=gap||av>35)return;if(Math.abs(rx*fz-rz*fx)<2.1){gap=av;par=o}};
    test(JOUEUR,carS.x,carS.z);
    if(c.ghost<=0)for(const o of cars)if(o!==c&&o.etat!=='off')test(o,o.x,o.z);
    const want=Math.min(c.vmax,Math.max(0,(gap-6.5)*0.9));
    c.v+=want>c.v?Math.min(want-c.v,3.5*dt):Math.max(want-c.v,-12*dt);
    c.par=c.v<0.8?par:null;
    if(c.par&&c.par!==JOUEUR){if((c.bloque+=dt)>4){c.ghost=2.5;c.bloque=0}}else c.bloque=0;   // deux voitures nez à nez : l'une finit par passer
    c.ghost-=dt;
    if(c.v>1&&(c.bar=(c.bar||0)-dt)<=0){c.bar=0.25;                 // rue barrée (chantier) devant : demi-tour
      if(barriereDevant(c.x+fx*7,c.z+fz*7)){const a=c.k;c.k=a+c.dir;c.dir=-c.dir;c.s=Math.max(0,c.L-c.s);c.v*=0.3;poseVoiture(c);continue}}
    avanceVoiture(c,c.v*dt);
  }
  // épaves : glissent en tournant, butent sur les murs
  for(const c of cars){ if(c.etat!=='epave')continue; c.t+=dt;
    c.x+=c.vx*dt; c.z+=c.vz*dt; c.h+=c.w*dt; const k=Math.exp(-2.2*dt); c.vx*=k; c.vz*=k; c.w*=Math.exp(-2.5*dt);
    const r=pushOut(c.x,c.z,0,1.6); if(r.hit){c.x=r.px;c.z=r.pz;c.vx*=0.3;c.vz*=0.3}
    if(c.t<3&&Math.random()<dt*6)fumeeVoiture(c.x,c.z,1);
  }
  // qui est bloqué par le joueur, directement ou dans la file ? ils klaxonnent
  const bl=new Set();
  for(let pass=0;pass<5;pass++)for(const c of cars)if(c.etat==='roule'&&c.par&&!bl.has(c)&&(c.par===JOUEUR||bl.has(c.par)))bl.add(c);
  for(const c of cars){
    if(!bl.has(c)){c.bj=0;continue}
    c.bj+=dt; if(c.bj<1.2||(c.klax-=dt)>0)continue;
    c.klax=1.5+Math.random()*2.5; const d=Math.hypot(c.x-st.x,c.z-st.z); son.klaxon(1-d/150);
    if(d<45&&klaxT<=0&&CIR.klaxons&&CIR.klaxons.length){popup('📯 '+pioche(CIR.klaxons),1600);klaxT=3}
  }
  if(st===carS){const n=bl.size, B=CIR.bloquees;
    if(n&&B){alerteEl.textContent='🚗 '+(n>1?B[1]:B[0]).replace('{n}',n);alerteEl.classList.add('on');alerteEl.classList.toggle('urgent',n>=5)}
    else{alerteEl.classList.remove('on','urgent')}}
  // contacts avec la Ketje : on pousse, et trop vite c'est l'accident
  if(st===carS){const pfx=Math.sin(carS.h),pfz=Math.cos(carS.h), VACC=(CIR.vitesseAccident??18)/3.6;
    for(const c of cars){ if(c.etat==='off'||Math.abs(c.x-carS.x)>7||Math.abs(c.z-carS.z)>7)continue;
      const cfx=Math.sin(c.h),cfz=Math.cos(c.h); let px=0,pz=0,hit=false;
      for(const a of [1.35,-1.35])for(const b of [1.35,-1.35]){const dx=carS.x+pfx*a-c.x-cfx*b,dz=carS.z+pfz*a-c.z-cfz*b,d=Math.hypot(dx,dz);
        if(d<2){const k=(2-d)/(d||1);px+=dx*k;pz+=dz*k;hit=true}}
      if(!hit)continue;
      const L=Math.hypot(px,pz)||1,nx=px/L,nz=pz/L, vpx=pfx*carS.v,vpz=pfz*carS.v, vcx=c.etat==='roule'?cfx*c.v:c.vx, vcz=c.etat==='roule'?cfz*c.v:c.vz;
      const choc=-((vpx-vcx)*nx+(vpz-vcz)*nz);
      if(c.etat==='roule'){carS.x+=px;carS.z+=pz}else{carS.x+=px/2;carS.z+=pz/2;c.x-=px/2;c.z-=pz/2;if(choc>0){c.vx-=nx*choc*0.6;c.vz-=nz*choc*0.6;c.w+=(Math.random()-.5)*choc*0.3}}
      if(choc>VACC&&c.etat==='roule')accident(c,nx,nz,choc,vpx,vpz);
      else if(choc>0&&(pfx*nx+pfz*nz)*Math.sign(carS.v)<-0.3)carS.v*=0.6;
    }
    car.position.x=carS.x; car.position.z=carS.z;
  }
  // affichage
  const T2=trafic, clign=(performance.now()/350|0)%2;
  for(const c of cars){
    if(c.etat==='roule'){const k=1-Math.exp(-dt*10);c.rx+=(c.x-c.rx)*k;c.rz+=(c.z-c.rz)*k;const dh=Math.atan2(Math.sin(c.h-c.rh),Math.cos(c.h-c.rh));c.rh+=dh*(1-Math.exp(-dt*8))}
    else{c.rx=c.x;c.rz=c.z;c.rh=c.h}
    if(c.etat==='off')_tm.copy(_tz); else _tm.compose(_tv.set(c.rx,0,c.rz),_tq.setFromAxisAngle(UPV,c.rh),_ts.setScalar(c.sc));
    for(const m of T2.meshes)m.setMatrixAt(c.id,_tm);
    if(c.etat==='epave')T2.feux.setColorAt(c.id,clign?T2.ORANGE:T2.ETEINT);
  }
  for(const m of T2.meshes)m.instanceMatrix.needsUpdate=true; T2.feux.instanceColor.needsUpdate=true;
}

// ---------- bestioles : fricadelles volantes, chicons volants, moules qui se promènent ----------
// Pour le plaisir : elles apparaissent autour du joueur et sont remplacées quand on s'en éloigne.
// Fricadelles et chicons volent entre les toits : on les attrape en hélico (ou en voiture, quand une fricadelle
// passe en rase-mottes). Les moules marchent sur les trottoirs, claquent des coquilles et s'enfuient en sautant
// quand la voiture fonce sur elles. Couleurs, nombre et messages dans le skin (bestioles) ; "bestioles": null les retire.
const BE=K.bestioles||{};
const bestioles=[], beAttrape={fricadelle:0,chicon:0};
const beFab=(()=>{
  const mats=new Map(), L=(c,o={})=>{const k=c+JSON.stringify(o);if(!mats.has(k))mats.set(k,new THREE.MeshLambertMaterial({color:c,...o}));return mats.get(k)};
  const ombre=o=>{o.castShadow=true;return o};
  const fab={};
  if(BE.fricadelle){const F=BE.fricadelle;
    const gCorps=new THREE.CapsuleGeometry(0.42,2.2,6,14), gGrill=new THREE.TorusGeometry(0.435,0.045,5,16,Math.PI), gSauce=new THREE.BoxGeometry(0.5,0.1,0.13);
    const aile=new THREE.Shape(); aile.moveTo(0,-0.25); aile.quadraticCurveTo(0.9,-0.55,1.9,-0.15); aile.lineTo(1.55,0.05); aile.lineTo(1.75,0.22); aile.lineTo(1.25,0.3); aile.lineTo(1.35,0.45); aile.quadraticCurveTo(0.6,0.55,0,0.3); aile.closePath();
    const gAile=new THREE.ShapeGeometry(aile); gAile.rotateX(-Math.PI/2);
    fab.fricadelle=()=>{const g=new THREE.Group();
      const c=ombre(new THREE.Mesh(gCorps,L(F.viande))); c.rotation.x=Math.PI/2; g.add(c);
      for(let k=-2;k<=2;k++){const r=new THREE.Mesh(gGrill,L(F.grille));r.position.z=k*0.48;r.rotation.y=0.35;g.add(r)}
      for(let k=0;k<6;k++){const s=new THREE.Mesh(gSauce,L(F.sauce));s.position.set(0,0.43,-1.0+k*0.4);s.rotation.y=k%2?0.6:-0.6;g.add(s)}
      const ailes=[-1,1].map(cote=>{const p=new THREE.Group();p.position.set(cote*0.3,0.18,0.1);p.scale.x=cote;
        p.add(new THREE.Mesh(gAile,L(F.ailes,{side:THREE.DoubleSide})));g.add(p);return p});
      g.scale.setScalar(1.3); return {o:g,ailes};
    };
  }
  if(BE.chicon){const C=BE.chicon;
    const prof=[[0.001,0],[0.3,0.02],[0.46,0.35],[0.5,0.8],[0.44,1.4],[0.3,1.95],[0.12,2.3],[0.001,2.42]].map(([r,y])=>new THREE.Vector2(r,y));
    const gCorps=new THREE.LatheGeometry(prof,18), cb=new THREE.Color(C.blanc), cp=new THREE.Color(C.pointe), pos=gCorps.attributes.position, col=new Float32Array(pos.count*3);
    for(let i=0;i<pos.count;i++){const t=Math.min(1,Math.max(0,(pos.getY(i)-1.3)/1.0)), c=cb.clone().lerp(cp,t*t); col.set([c.r,c.g,c.b],i*3)}
    gCorps.setAttribute('color',new THREE.BufferAttribute(col,3));
    const gFeuille=new THREE.SphereGeometry(1,10,8); gFeuille.scale(0.26,1.05,0.1);
    const gPale=new THREE.SphereGeometry(1,12,6); gPale.scale(1.1,0.05,0.28); gPale.translate(1.15,0,0);
    const gEoeil=new THREE.SphereGeometry(0.1,10,8), gPup=new THREE.SphereGeometry(0.05,8,6);
    fab.chicon=()=>{const g=new THREE.Group(), b=new THREE.Group(); g.add(b); b.position.y=-1.2;
      b.add(ombre(new THREE.Mesh(gCorps,L('#ffffff',{vertexColors:true}))));
      for(let k=0;k<5;k++){const a=k/5*6.283,f=new THREE.Mesh(gFeuille,L(C.feuilles));f.position.set(Math.cos(a)*0.4,1.05,Math.sin(a)*0.4);f.rotation.set(Math.sin(a)*0.12,-a+Math.PI/2,-Math.cos(a)*0.12);b.add(f)}
      for(const x of [-0.17,0.17]){const e=new THREE.Mesh(gEoeil,L('#ffffff'));e.position.set(x,1.25,0.43);const p=new THREE.Mesh(gPup,L('#111111'));p.position.set(0,0,0.07);e.add(p);b.add(e)}
      const rotor=new THREE.Group(); rotor.position.y=2.45; b.add(rotor);
      for(let k=0;k<3;k++){const p=new THREE.Mesh(gPale,L(C.pointe,{side:THREE.DoubleSide}));p.rotation.y=k/3*6.283;rotor.add(p)}
      g.scale.setScalar(1.4); return {o:g,corps:b,rotor};
    };
  }
  if(BE.moule){const M=BE.moule;
    const gCoq=new THREE.SphereGeometry(1,18,10,0,Math.PI*2,0,Math.PI/2); gCoq.scale(0.5,0.3,1); gCoq.translate(0,0,1);
    // forme de moule : plus pointue à l'avant de la charnière
    {const p=gCoq.attributes.position;for(let i=0;i<p.count;i++){const z=p.getZ(i),k=0.55+0.45*Math.min(1,z/1.2);p.setX(i,p.getX(i)*k)}gCoq.computeVertexNormals()}
    const gChair=new THREE.SphereGeometry(1,14,8); gChair.scale(0.42,0.13,0.88); gChair.translate(0,0,1);
    const gPatte=new THREE.CylinderGeometry(0.05,0.035,0.55,6); gPatte.translate(0,-0.275,0);
    const gPied=new THREE.SphereGeometry(0.08,8,6); gPied.scale(1,0.5,1.6);
    const gEoeil=new THREE.SphereGeometry(0.11,10,8), gPup=new THREE.SphereGeometry(0.055,8,6);
    fab.moule=()=>{const g=new THREE.Group(), b=new THREE.Group(); b.position.set(0,0.62,-1); g.add(b);
      const coq=L(M.coquille,{side:THREE.DoubleSide});
      const bas=ombre(new THREE.Mesh(gCoq,coq)); bas.scale.y=-1; b.add(bas);
      b.add(new THREE.Mesh(gChair,L(M.chair)));
      const haut=new THREE.Group(); b.add(haut); haut.add(ombre(new THREE.Mesh(gCoq,coq)));
      const nacre=new THREE.Mesh(gCoq,L(M.nacre)); nacre.scale.set(0.93,0.9,0.97); nacre.position.z=0.03; haut.add(nacre); // reflet nacré visible quand elle s'ouvre
      for(const x of [-0.15,0.15]){const e=new THREE.Mesh(gEoeil,L('#ffffff'));e.position.set(x,0.06,1.85);const p=new THREE.Mesh(gPup,L('#111111'));p.position.set(0,0.01,0.08);e.add(p);b.add(e)}
      const pattes=[];
      for(const [x,z] of [[-0.25,0.55],[0.25,0.55],[-0.25,1.4],[0.25,1.4]]){const p=new THREE.Group();p.position.set(x,-0.08,z);
        p.add(new THREE.Mesh(gPatte,L(M.pattes)));const pied=new THREE.Mesh(gPied,L(M.pattes));pied.position.set(0,-0.55,0.05);p.add(pied);b.add(p);pattes.push(p)}
      g.scale.setScalar(1.3); return {o:g,haut,pattes,corps:b};
    };
  }
  return fab;
})();
function bePlace(b,init){ // nouvelle position autour du joueur
  const a=Math.random()*6.283, dmin=init?20:70, d=dmin+Math.random()*((b.type==='moule'?150:200)-dmin), H=st===heS?Math.max(0,st.y):0;
  b.x=st.x+Math.cos(a)*d; b.z=st.z+Math.sin(a)*d; b.h=Math.random()*6.283; b.t=Math.random()*10; b.etat=null; b.vx=b.vz=b.vy=0;
  if(b.type==='moule'){
    let nr=null; for(let k=0;k<6&&!(nr&&nr.dist<60);k++){const a2=Math.random()*6.283;if(k){b.x=st.x+Math.cos(a2)*d;b.z=st.z+Math.sin(a2)*d}nr=nearestRoad(b.x,b.z,r=>r.c!==PED,3)}
    if(!nr||nr.dist>60){b.o.visible=false;b.attente=0.5;return}
    const [,rx,rz,dx,dz]=nr.d, Ld=Math.hypot(dx,dz)||1, nx=-dz/Ld, nz=dx/Ld, cote=Math.random()<0.5?1:-1, o=nr.r.w/2+1.3;
    b.x=rx+nx*cote*o; b.z=rz+nz*cote*o; b.h=Math.atan2(dx,dz)+(Math.random()<0.5?Math.PI:0); b.y=0; b.reste=12+Math.random()*25; b.sp=0.9+Math.random()*0.6;
  }else{
    const bas=b.type==='fricadelle'&&Math.random()<0.35;                                         // certaines en rase-mottes
    b.y0=bas?2.2+Math.random()*1.8:(b.type==='chicon'?12:7)+Math.random()*28+H*0.6; b.y=b.y0;
    b.sp=(b.type==='chicon'?5:8)+Math.random()*5; b.vire=0;
  }
  b.o.visible=true; b.attente=0;
}
if(beFab)for(const type of ['fricadelle','chicon','moule'])for(let k=0;k<(beFab[type]?BE[type].nombre||0:0);k++){
  const b={type,...beFab[type]()}; scene.add(b.o); bePlace(b,true); bestioles.push(b)}
const beMsg=l=>l[Math.floor(Math.random()*l.length)];
function stepBestioles(dt){
  const Hy=st!==carS?st.y+1.5:1, enVoiture=st===carS; // poney ailé : attrape aussi en vol
  for(const b of bestioles){
    if(b.attente>0){if((b.attente-=dt)<=0)bePlace(b);continue}
    b.t+=dt; const d=Math.hypot(b.x-st.x,b.z-st.z);
    if(d>260){bePlace(b);continue}
    if(b.type==='moule'){
      if(b.etat){ // en l'air : fuite ou envolée
        b.vy-=20*dt; b.x+=b.vx*dt; b.z+=b.vz*dt; b.y+=b.vy*dt; b.corps.rotation.x+=b.spin*dt;
        b.haut.rotation.x=0;
        if(b.y<=0){b.y=0;b.etat=null;b.corps.rotation.x=0;b.reste=10+Math.random()*20}
      }else{
        const v=Math.abs(carS.v), dc=Math.hypot(b.x-carS.x,b.z-carS.z);
        if(enVoiture&&dc<2.6&&v>2){ // percutée : elle s'envole
          const fx=Math.sin(carS.h)*Math.sign(carS.v),fz=Math.cos(carS.h)*Math.sign(carS.v);
          b.etat='vol'; b.vy=9+v*0.25; b.vx=fx*v*0.7+(b.x-carS.x); b.vz=fz*v*0.7+(b.z-carS.z); b.spin=(Math.random()<0.5?-1:1)*(10+v*0.3);
          popup('🦪 '+beMsg(BE.moule.ecrase),2200);
        }else if(enVoiture&&dc<11&&v>4){ // elle voit la voiture arriver : saut de côté
          const ax=b.x-carS.x,az=b.z-carS.z,La=Math.hypot(ax,az)||1;
          b.etat='saut'; b.vy=7; b.vx=ax/La*5; b.vz=az/La*5; b.spin=0; b.h=Math.atan2(ax,az);
        }else{
          b.x+=Math.sin(b.h)*b.sp*dt; b.z+=Math.cos(b.h)*b.sp*dt; b.reste-=b.sp*dt;
          if(b.reste<0){b.h+=Math.PI*(0.6+Math.random()*0.8);b.reste=12+Math.random()*25}
          b.haut.rotation.x=-(0.12+0.3*Math.max(0,Math.sin(b.t*2.6)));                 // claque des coquilles
          b.corps.position.y=0.62+Math.abs(Math.sin(b.t*7))*0.06;
          b.pattes.forEach((p,k)=>p.rotation.x=Math.sin(b.t*7+(k%2^(k>>1))*Math.PI)*0.6);
        }
      }
      b.o.position.set(b.x,b.y,b.z); b.o.rotation.y=b.h; continue;
    }
    // volants
    if(Math.random()<dt*0.5)b.vire=(Math.random()-0.5)*1.2;
    let vire=b.vire; if(d>200){const a=Math.atan2(st.x-b.x,st.z-b.z)-b.h;vire=Math.atan2(Math.sin(a),Math.cos(a))*0.8} // reste dans le coin
    b.h+=vire*dt; b.x+=Math.sin(b.h)*b.sp*dt; b.z+=Math.cos(b.h)*b.sp*dt;
    b.y=b.y0+Math.sin(b.t*1.3)*(b.y0<5?0.6:2.5);
    b.o.position.set(b.x,b.y,b.z); b.o.rotation.set(0,b.h,0);
    if(b.type==='fricadelle'){const f=Math.sin(b.t*13);b.ailes[0].rotation.z=b.ailes[1].rotation.z=f*0.75;b.o.rotation.z=-vire*0.5;b.o.position.y+=f*0.12}
    else{b.rotor.rotation.y+=dt*22;b.corps.rotation.x=0.25+Math.sin(b.t*2)*0.08;b.corps.rotation.z=Math.sin(b.t*1.7)*0.12}
    // attrapée ?
    const r=st===heS?4.2:3.2, dd=Math.hypot(b.x-st.x,b.y-Hy,b.z-st.z);
    if(dd<r){const n=++beAttrape[b.type], E=b.type==='fricadelle'?'🌭':'🥬';
      popup(E+' '+beMsg(BE[b.type].attrape)+' ('+n+')',2400); b.o.visible=false; b.attente=1.5}
  }
}

// ---------- félicitations par paliers ----------
// Paliers et phrases dans le skin (felicitations) ; au-delà du dernier palier, une phrase au hasard tous les N points.
const FEL=K.felicitations, bravoEl=$('#bravo'); let bravoT=null;
function bravo(avant,apres){
  if(!FEL)return; let txt=null, pal=0;
  for(const p of FEL.paliers||[])if(avant<p.points&&apres>=p.points){txt=p.phrase;pal=p.points}
  const E=FEL.ensuite, der=Math.max(0,...(FEL.paliers||[]).map(p=>p.points));
  if(!txt&&E&&E.tous>0&&E.phrases?.length&&apres>der){const k=Math.floor((apres-der)/E.tous);
    if(k>Math.floor((avant-der)/E.tous)&&k>0){pal=der+k*E.tous;txt=E.phrases[Math.floor(Math.random()*E.phrases.length)]}}
  if(!txt)return;
  bandeau(txt,pal+' points');
}
function bandeau(txt,sous){
  bravoEl.innerHTML=''; const b=document.createElement('b'); b.textContent=txt; const sm=document.createElement('small'); sm.textContent=sous;
  bravoEl.append(b,sm); bravoEl.classList.remove('on'); void bravoEl.offsetWidth; bravoEl.classList.add('on');
  clearTimeout(bravoT); bravoT=setTimeout(()=>bravoEl.classList.remove('on'),4200);
}

// ---------- chantiers réels et mission « Les frites refroidissent » (src/chantiers.js) ----------
const chantiers=initChantiers({THREE,scene,data:CHANTIERS,skin:K.chantiers,statics,gkey,CC,getSt:()=>st,carS,car,pin,bandeau,$,
  teleport(x,z,h){if(st===heS)toggleHeli(true);Object.assign(carS,{x,z,h,v:0,steer:0});camInit=false;$('#hbtn').textContent='🚁 Hélicoptère';pump()}});

// ---------- minimap ----------
const mm=$('#mini'), mx=mm.getContext('2d');
const MZ0=1.1, MZMIN=0.3; let MZ=MZ0; // px per metre, dézoome avec la vitesse et l'altitude
function drawMini(com){
  const W=mm.width; mx.save(); mx.clearRect(0,0,W,W);
  // zoom cible : plus on va vite (ou plus on vole haut), plus on voit loin ; lissé pour éviter les à-coups
  const want=Math.max(MZMIN,MZ0/(1+Math.abs(st.v)/20+(st!==carS?Math.max(0,st.y)/120:0)));
  MZ+=(want-MZ)*0.08;
  mx.beginPath(); mx.arc(W/2,W/2,W/2,0,7); mx.clip();
  mx.fillStyle=K.minicarte.fond; mx.fillRect(0,0,W,W);
  mx.translate(W/2,W/2); mx.scale(MZ,MZ); mx.translate(-st.x,-st.z); // nord en haut
  const rad=W/2/MZ*Math.SQRT2+20, c=Math.ceil(rad/SC), i=Math.floor(st.x/SC), j=Math.floor(st.z/SC);
  const seen=new Set(); mx.lineCap=mx.lineJoin='round';
  const segs=[];
  for(let a=i-c;a<=i+c;a++)for(let b=j-c;b<=j+c;b++){const l=sgrid.get(gkey(a,b));if(!l)continue;for(let k=0;k<l.length;k+=2){const key=l[k]*4096+l[k+1];if(seen.has(key))continue;seen.add(key);segs.push(l[k],l[k+1])}}
  const px1=1/MZ; // 1 pixel écran en mètres : garde les routes lisibles quand on dézoome
  for(const pass of [0,1]){
    for(let k=0;k<segs.length;k+=2){const r=roads[segs[k]],s=segs[k+1],p=r.pts;
      mx.strokeStyle=pass?(r.c===PED?K.minicarte.pieton:K.minicarte.route):K.minicarte.bordure; mx.lineWidth=Math.max(3*px1,r.w*1.3)+(pass?0:2.5*px1);
      mx.beginPath();mx.moveTo(p[s],p[s+1]);mx.lineTo(p[s+2],p[s+3]);mx.stroke()}
  }
  for(const p of avions){mx.save();mx.translate(p.x,p.z);mx.rotate(Math.PI-Math.atan2(p.dx,p.dz));mx.scale(px1,px1);mx.fillStyle=K.minicarte.avion;mx.strokeStyle='#fff';mx.lineWidth=2;mx.beginPath();mx.moveTo(0,-13);mx.lineTo(9,9);mx.lineTo(0,4);mx.lineTo(-9,9);mx.closePath();mx.fill();mx.stroke();mx.restore()}
  if(fritkots.length){mx.font='bold 13px "Helvetica Neue",Arial,sans-serif';mx.textAlign='center';mx.textBaseline='middle';
    for(const f of fritkots){if(Math.abs(f.x-st.x)>rad||Math.abs(f.z-st.z)>rad)continue;mx.save();mx.translate(f.x,f.z);mx.scale(px1,px1);
      mx.globalAlpha=f.utilise?0.45:1;mx.fillStyle=K.fritkot.enseigne;mx.strokeStyle='#fff';mx.lineWidth=2.5;mx.beginPath();mx.arc(0,0,11,0,7);mx.fill();mx.stroke();
      mx.font='14px sans-serif';mx.fillText('🍟',0,1);
      if(MZ>0.5){mx.font='bold 13px "Helvetica Neue",Arial,sans-serif';mx.lineWidth=4;mx.strokeStyle=K.minicarte.fond;mx.fillStyle=K.minicarte.texte;mx.strokeText(K.fritkot.etiquette,0,21);mx.fillText(K.fritkot.etiquette,0,21)}
      mx.restore()}}
  chantiers.drawMini(mx,px1,rad,st);
  mx.fillStyle=K.minicarte.nid; for(const h of nids)if(!nidHit.has(h.id)){mx.beginPath();mx.arc(h.x,h.z,Math.max(h.r,2.5*px1),0,7);mx.fill()}
  if(trafic)for(const c of trafic.cars){if(c.etat==='off'||Math.abs(c.x-st.x)>rad||Math.abs(c.z-st.z)>rad)continue; // voitures
    mx.save();mx.translate(c.rx,c.rz);mx.rotate(-c.rh);const w=Math.max(2,4*px1);mx.fillStyle=c.etat==='epave'?'#ff9a00':'#'+c.col.getHexString();mx.strokeStyle='#14181f';mx.lineWidth=px1;
    mx.fillRect(-w/2,-w,w,2*w);mx.strokeRect(-w/2,-w,w,2*w);mx.restore()}
  if(pin.visible){mx.fillStyle=K.interface.accent;mx.beginPath();mx.arc(pin.position.x,pin.position.z,6*px1,0,7);mx.fill()}
  mx.restore();
  // flèche du joueur : la carte reste fixe, c'est la flèche qui tourne (avant = sin h, cos h)
  mx.save(); mx.translate(W/2,W/2); mx.rotate(Math.PI-st.h);
  mx.fillStyle=K.interface.accent; mx.strokeStyle='#fff'; mx.lineWidth=3;
  mx.beginPath(); mx.moveTo(0,-14); mx.lineTo(10,10); mx.lineTo(0,5); mx.lineTo(-10,10); mx.closePath(); mx.fill(); mx.stroke();
  mx.restore();
  // repère nord et nom de la commune
  mx.font='bold 22px "Helvetica Neue",Arial,sans-serif'; mx.textAlign='center'; mx.textBaseline='middle';
  mx.lineWidth=5; mx.strokeStyle=K.minicarte.fond; mx.fillStyle=K.minicarte.texte;
  mx.strokeText('N',W/2,22); mx.fillText('N',W/2,22);
  if(com){let f=26;do{mx.font=`bold ${f}px "Helvetica Neue",Arial,sans-serif`;f-=2}while(f>14&&mx.measureText(com).width>W*0.7);
    mx.strokeText(com,W/2,W-44); mx.fillText(com,W/2,W-44)}
}

// ---------- start ----------
function resize(){const w=innerWidth,h=innerHeight;renderer.setPixelRatio(pixelRatio);renderer.setSize(w,h,false);if(composer){composer.setPixelRatio(pixelRatio);composer.setSize(w,h)}if(REFL)REFL.resize();camera.aspect=w/h;camera.updateProjectionMatrix()}
addEventListener('resize',resize); resize();
spawn();
{ // load the first tiles before showing the city
  const first=wantTiles(st.x,st.z,600);
  let done=0;
  // une tuile qui échoue malgré les essais ne bloque pas le démarrage : pump() la redemandera en jeu
  await Promise.all(first.map(t=>fetchTile(t).then(B=>{loaded.set(t.k,buildTile(t.i,t.j,B))}).catch(e=>console.warn('Tuile',t.i,t.j,e)).finally(()=>{done++;bar.style.width=(70+done/first.length*30)+'%'})));
}
const spEl=$('#speed'), stEl=$('#street'); let lastName='', lastCom='', frame=0, com='Bruxelles';
let last=performance.now(); const perf={t:0,n:-60};
function loop(now){
  const dt=Math.min(0.05,(now-last)/1000); last=now;
  const n=Math.ceil(dt/0.01); for(let i=0;i<n;i++){if(st===heS)stepHeli(dt/n);else if(st===poS)stepPo(dt/n);else step(dt/n);}
  if(st===poS)animePoney(poney,poS,dt,poEtat);
  stepNids(dt); stepCabine(dt); stepCoffre(dt,coffre.choc); stepParechoc(dt,coffre.choc); stepPhare(dt,coffre.choc); coffre.choc=false; stepAvions(dt); stepCasseHeli(dt); stepFritkots(dt); stepBestioles(dt); garage.update(dt); chantiers.step(dt);
  stepTrafic(dt);
  updateCam(dt);
  if(pin.visible){pinH+=dt;pin.position.y=24+Math.sin(pinH*3)*1.5;pin.rotation.y=pinH}
  if(DET&&frame%10===5)DET(st.x,st.z,loaded.values(),roadsNear(st.x,st.z));
  if(REFL){if(frame%60===0)for(let k=EAUX.length-1;k>=0;k--)if(!EAUX[k].parent)EAUX.splice(k,1);REFL.render(now/1000,EAUX)}
  if(composer)composer.render(); else renderer.render(scene,camera);
  frame++;
  // qualité « auto » : si l'image rame, on baisse un peu la résolution
  perf.t+=dt;perf.n++;if(perf.n===120){if(QUAL_OPT==='auto'&&perf.t/perf.n>1/38&&pixelRatio>1){pixelRatio=Math.max(1,pixelRatio-.25);resize();console.info('Résolution réduite :',pixelRatio)}perf.t=perf.n=0}
  if(frame%20===0)pump();
  if(frame%2===0)buildOne();
  if(frame%3===0){
    drawMini(com);
    spEl.innerHTML=Math.round(Math.abs(st.v)*3.6)+' <small>km/h'+(st===heS||(st===poS&&st.y>0.5)?' · '+Math.round(st.y)+' m':'')+'</small>';
    if(frame%30===0)com=communeAt(st.x,st.z);
    const nr=nearestRoad(st.x,st.z,r=>r.n>=0);
    const name=nr&&nr.dist<18?R.names[nr.r.n]:lastName;
    if(name!==lastName||com!==lastCom){lastName=name;lastCom=com;stEl.textContent='';stEl.append(name||'…');const s=document.createElement('small');s.textContent=com;stEl.append(s)}
  }
  requestAnimationFrame(loop);
}
$('#load').remove();
if(DET)DET(st.x,st.z,loaded.values(),roadsNear(st.x,st.z),true);
pump();
requestAnimationFrame(loop);
}
