// Ketje Rider — chantiers routiers réels (Bruxelles Mobilité) et mission « Les frites refroidissent ».
// Données : data/chantiers.json, écrit par tools/fetch_chantiers.py (voir DONNEES-CHANTIERS.md).
// Le fichier peut manquer ou ne contenir aucun chantier actif : le jeu tourne alors normalement, sans chantiers.
// Seule une fermeture complète annoncée par la source (« Les deux directions fermées ») pose des barrières
// qui arrêtent la voiture ; les autres chantiers sont seulement signalés (cônes et panneau).

export function initChantiers(ctx){
  const {THREE,scene,data,skin,statics,gkey,CC,getSt,carS,car,teleport,pin,bandeau,$}=ctx;
  const S={cone:'#ff6a13',barriere:'#d4161c',panneau:'#d4161c',feu:'#ffae00',minicarte:'#ff6a13',
    titre:'Les frites refroidissent',demo:'Chantier de démonstration',...(skin||{})};
  const vide={step(){},drawMini(){},actifs:[],mission:null};
  if(!data||!Array.isArray(data.chantiers)){const b=$('#mbtn');if(b)b.style.display='none';return vide}

  const now=Date.now(), quand=s=>s?Date.parse(s):NaN;
  const actif=c=>!c.demo&&!(quand(c.debut)>now)&&!(quand(c.fin)<now);
  const jour=s=>s?new Date(s).toLocaleDateString('fr-BE',{day:'numeric',month:'long',year:'numeric'}):'';

  // ---------- modèles ----------
  const tex=(w,h,draw)=>{const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;return t};
  const L=c=>new THREE.MeshLambertMaterial({color:c});
  const M_CONE=L(S.cone), M_BLANC=L('#f4f4f4'), M_NOIR=L('#202020'), M_POTEAU=L('#8a8f96');
  const CONE=new THREE.ConeGeometry(0.24,0.78,12); CONE.translate(0,0.43,0);
  const BANDE=new THREE.CylinderGeometry(0.15,0.19,0.14,12); BANDE.translate(0,0.5,0);
  const SOCLE=new THREE.BoxGeometry(0.5,0.05,0.5); SOCLE.translate(0,0.025,0);
  const rayures=tex(256,64,(g,w,h)=>{g.fillStyle='#fff';g.fillRect(0,0,w,h);g.fillStyle=S.barriere;for(let x=-h;x<w+h;x+=64){g.beginPath();g.moveTo(x,h);g.lineTo(x+32,h);g.lineTo(x+32+h,0);g.lineTo(x+h,0);g.fill()}});
  const M_BARR=new THREE.MeshLambertMaterial({map:rayures});
  const PLANCHE=new THREE.BoxGeometry(2.3,0.32,0.08);
  const PIED=new THREE.BoxGeometry(0.08,1.15,0.6); PIED.translate(0,0.575,0);
  // panneau triangulaire « travaux » (pictogramme dessiné) + plaque texte
  const triangle=tex(256,232,(g,w,h)=>{
    const tri=(m)=>{g.beginPath();g.moveTo(w/2,m);g.lineTo(w-m*1.15,h-m*0.6);g.lineTo(m*1.15,h-m*0.6);g.closePath()};
    g.fillStyle=S.panneau;tri(4);g.fill();g.fillStyle='#fff';tri(34);g.fill();
    g.fillStyle='#111';g.strokeStyle='#111';g.lineCap='round';g.lineWidth=11;
    g.beginPath();g.arc(118,108,11,0,7);g.fill();                                 // tête
    g.beginPath();g.moveTo(122,124);g.lineTo(140,160);g.stroke();                 // corps penché
    g.beginPath();g.moveTo(140,160);g.lineTo(124,194);g.moveTo(140,160);g.lineTo(158,192);g.stroke(); // jambes
    g.beginPath();g.moveTo(126,134);g.lineTo(98,162);g.stroke();                  // bras + pelle
    g.lineWidth=6;g.beginPath();g.moveTo(104,140);g.lineTo(80,192);g.stroke();
    g.beginPath();g.moveTo(66,196);g.lineTo(96,196);g.lineTo(86,182);g.closePath();g.fill();
    g.beginPath();g.moveTo(150,196);g.quadraticCurveTo(176,150,196,196);g.fill(); // tas de terre
  });
  const plaque=txt=>tex(256,72,(g,w,h)=>{g.fillStyle='#fff';g.fillRect(0,0,w,h);g.strokeStyle=S.panneau;g.lineWidth=8;g.strokeRect(4,4,w-8,h-8);
    g.fillStyle='#111';let f=40;do{g.font=`bold ${f}px Arial`;f-=2}while(g.measureText(txt).width>w-28);g.textAlign='center';g.textBaseline='middle';g.fillText(txt,w/2,h/2+2)});
  const M_TRI=new THREE.MeshBasicMaterial({map:triangle,transparent:true,side:THREE.DoubleSide});
  const M_TRAVAUX=new THREE.MeshBasicMaterial({map:plaque('TRAVAUX')}), M_BARREE=new THREE.MeshBasicMaterial({map:plaque('ROUTE BARRÉE')});
  const M_DEMO=new THREE.MeshBasicMaterial({map:plaque('DÉMO · FICTIF')});
  // feu orange clignotant, sans brouillard : on le voit de loin
  const M_FEU=new THREE.MeshBasicMaterial({color:S.feu,fog:false}), M_FEU_OFF=new THREE.MeshBasicMaterial({color:'#5a3a00',fog:false});
  const FEU=new THREE.SphereGeometry(0.32,12,8);

  function panneau(g,x,z,ry,ferme,demo){
    const p=new THREE.Group(); p.position.set(x,0,z); p.rotation.y=ry; g.add(p);
    const m=(geo,mat,px,py,pz)=>{const o=new THREE.Mesh(geo,mat);o.position.set(px,py,pz);o.castShadow=true;p.add(o);return o};
    m(new THREE.CylinderGeometry(0.06,0.06,4.2,8),M_POTEAU,0,2.1,0);
    m(new THREE.PlaneGeometry(1.9,1.72),M_TRI,0,3.55,0.08);
    m(new THREE.PlaneGeometry(1.9,0.53),ferme?M_BARREE:M_TRAVAUX,0,2.35,0.08);
    if(demo)m(new THREE.PlaneGeometry(1.9,0.53),M_DEMO,0,1.75,0.08);
    const f=m(FEU,M_FEU,0,4.6,0); f.castShadow=false; return f;
  }

  // ---------- pose des chantiers ----------
  const chantiers=data.chantiers.map(c=>{
    const g=new THREE.Group(); g.visible=false; scene.add(g);
    const Z=c.zone, n=Z.length/2, w=c.w||8, feux=[];
    const P=k=>[Z[2*k],Z[2*k+1]];
    const dir=k=>{const a=P(Math.max(0,k-1)),b=P(Math.min(n-1,k+1));const dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz)||1;return [dx/l,dz/l]};
    // cônes le long d'une ligne parallèle à l'axe (décalage o, positif = à droite dans le sens de la zone)
    const cones=[];
    const ligne=(o,pas)=>{let acc=0;for(let k=0;k<n-1;k++){const a=P(k),b=P(k+1),[dx,dz]=dir(k),seg=Math.hypot(b[0]-a[0],b[1]-a[1]);
      for(;acc<=seg;acc+=pas){const t=acc/seg;cones.push([a[0]+(b[0]-a[0])*t-dz*o, a[1]+(b[1]-a[1])*t+dx*o])}acc-=seg}};
    if(c.ferme||c.impact==='fermeture'){ligne(w/2-0.6,3);ligne(-(w/2-0.6),3)}
    else if(c.impact==='hors-chaussee')ligne(w/2+0.6,4);
    else{ligne(w/2-0.6,4);ligne(w*0.05,3)}        // une bande neutralisée côté droit
    if(cones.length){
      const im=[CONE,BANDE,SOCLE].map((geo,i)=>{const m=new THREE.InstancedMesh(geo,[M_CONE,M_BLANC,M_NOIR][i],cones.length);m.castShadow=i===0;return m});
      const M=new THREE.Matrix4(); cones.forEach(([x,z],i)=>{M.makeTranslation(x,0,z);for(const m of im)m.setMatrixAt(i,M)});
      for(const m of im){m.computeBoundingSphere();g.add(m)}
    }
    // panneaux aux deux bouts, côté droit, tournés vers la circulation qui arrive
    const [d0x,d0z]=dir(0),[d1x,d1z]=dir(n-1), a=P(0), b=P(n-1), off=w/2+1.4;
    feux.push(panneau(g,a[0]-d0x*6-d0z*off,a[1]-d0z*6+d0x*off,Math.atan2(-d0x,-d0z),c.ferme,c.demo));
    feux.push(panneau(g,b[0]+d1x*6+d1z*off,b[1]+d1z*6-d1x*off,Math.atan2(d1x,d1z),c.ferme,c.demo));
    // barrières en travers + collisions (fermeture complète confirmée seulement)
    let col=null;
    if(c.ferme&&c.barrages){
      col={grid:new Map(),edges:null,x0:1e9,z0:1e9,x1:-1e9,z1:-1e9}; const E=[];
      const edge=(ax,az,bx,bz)=>{const id=E.length/5;E.push(ax,az,bx,bz,1.15);
        col.x0=Math.min(col.x0,ax-3,bx-3);col.z0=Math.min(col.z0,az-3,bz-3);col.x1=Math.max(col.x1,ax+3,bx+3);col.z1=Math.max(col.z1,az+3,bz+3);
        const i0=Math.floor(Math.min(ax,bx)/CC),i1=Math.floor(Math.max(ax,bx)/CC),j0=Math.floor(Math.min(az,bz)/CC),j1=Math.floor(Math.max(az,bz)/CC);
        for(let p=i0;p<=i1;p++)for(let q=j0;q<=j1;q++){const k=gkey(p,q);const l=col.grid.get(k);l?l.push(id):col.grid.set(k,[id])}};
      for(const [x,z,h,ga,dr] of c.barrages){                // de façade à façade : ga à gauche, dr à droite de l'axe
        const px=Math.cos(h),pz=-Math.sin(h);                 // perpendiculaire à la route
        edge(x-px*ga,z-pz*ga,x+px*dr,z+pz*dr);
        const nb=Math.max(1,Math.round((ga+dr)/2.4));
        for(let k=0;k<nb;k++){const t=-ga+(k+0.5)*(ga+dr)/nb, bx=x+px*t, bz=z+pz*t;
          const b=new THREE.Group(); b.position.set(bx,0,bz); b.rotation.y=h; g.add(b);
          for(const y of [0.62,1.0]){const p=new THREE.Mesh(PLANCHE,M_BARR);p.position.y=y;p.castShadow=true;b.add(p)}
          for(const u of [-1.0,1.0]){const p=new THREE.Mesh(PIED,M_NOIR);p.position.x=u;b.add(p)}
          if(k%2===0){const f=new THREE.Mesh(FEU,M_FEU);f.scale.setScalar(0.45);f.position.y=1.32;b.add(f);feux.push(f)}
        }
      }
      col.edges=new Float32Array(E);
    }
    const cx=Z.reduce((s,v,i)=>i%2?s:s+v,0)/n, cz=Z.reduce((s,v,i)=>i%2?s+v:s,0)/n;
    return {...c,g,col,feux,cx,cz,on:false,vu:false};
  });

  function allume(c,on){
    if(c.on===on)return; c.on=on;
    if(c.col){const i=statics.indexOf(c.col); if(on&&i<0)statics.push(c.col); if(!on&&i>=0)statics.splice(i,1)}
    if(!on)c.g.visible=false;
  }
  for(const c of chantiers)allume(c,actif(c));

  // ---------- mission « Les frites refroidissent » ----------
  const chronoEl=$('#chrono'), mbtn=$('#mbtn');
  const cornet=new THREE.Group(); cornet.visible=false; car.add(cornet);
  {const co=new THREE.Mesh(new THREE.ConeGeometry(0.32,0.7,14),L('#f4f1ea'));co.rotation.x=Math.PI;co.position.y=1.95;cornet.add(co);
    const fr=new THREE.BoxGeometry(0.07,0.42,0.07),j=L('#f2c230');for(let k=0;k<9;k++){const a=k/9*6.28,r=k?0.17:0;const f=new THREE.Mesh(fr,j);f.position.set(Math.cos(a)*r,2.42+(k%3)*0.04,Math.sin(a)*r);f.rotation.set((k%3-1)*0.2,0,(k%2-.5)*0.3);cornet.add(f)}
    cornet.position.z=-0.3}
  let mis=null;
  const court=n=>(n||'').split(' - ')[0];
  const mmss=t=>{t=Math.max(0,Math.ceil(t));return Math.floor(t/60)+':'+String(t%60).padStart(2,'0')};
  function choisitMission(){
    const m=data.mission, c=m&&chantiers.find(k=>k.id===m.chantier);
    if(c&&actif(c))return {m,c,demo:false};
    const d=data.missionDemo, cd=d&&chantiers.find(k=>k.id===d.chantier);
    return cd?{m:d,c:cd,demo:true}:null;
  }
  function lanceMission(){
    if(mis)return finMission(null);
    const ch=choisitMission();
    if(!ch){bandeau('Pas de mission aujourd\'hui','Aucun chantier ne convient et pas de chantier de démonstration');return}
    const {m,c,demo}=ch;
    if(demo)allume(c,true);
    teleport(m.depart[0],m.depart[1],m.depart[2]);
    pin.position.set(m.arrivee[0],0,m.arrivee[1]); pin.visible=true;
    mis={...ch,t:m.chrono,arret:0}; cornet.visible=true; c.vu=true;
    chronoEl.classList.add('on'); mbtn.classList.add('on'); mbtn.textContent='✖ Abandonner';
    bandeau('🍟 '+S.titre+' ! Livre le cornet '+court(m.rueArrivee)+' en '+mmss(m.chrono),
      (demo?S.demo+' : ':'Chantier réel : ')+court(c.rue)+' fermée, trouve un détour');
  }
  function finMission(ok){
    if(!mis)return; const {c,demo,t}=mis;
    if(ok===true)bandeau('Livré ! Les frites sont encore chaudes 🔥','Il restait '+mmss(t)+(demo?' · '+S.demo.toLowerCase():''));
    else if(ok===false)bandeau('Trop tard… les frites sont froides 🥶','Le client voulait ses frites chaudes, fieu');
    else if(ok==='heli')bandeau('Mission annulée','Livrer en hélico, c\'est tricher !');
    if(demo)allume(c,false);
    mis=null; cornet.visible=false; pin.visible=false; chronoEl.classList.remove('on','urgent'); mbtn.classList.remove('on'); mbtn.textContent='🍟 Livraison';
  }
  if(mbtn){mbtn.addEventListener('click',()=>{lanceMission();mbtn.blur()}); if(!data.mission&&!data.missionDemo)mbtn.style.display='none'}
  addEventListener('keydown',e=>{if(e.target.tagName!=='INPUT'&&e.code==='KeyM')lanceMission()});

  let frame=0;
  function step(dt){
    const st=getSt();
    if(++frame%30===0)for(const c of chantiers)c.g.visible=c.on&&Math.hypot(c.cx-st.x,c.cz-st.z)<1100;
    const clign=Math.floor(performance.now()/450)%2===0;
    for(const c of chantiers)if(c.g.visible)for(const f of c.feux)f.material=clign?M_FEU:M_FEU_OFF;
    // fiche du chantier quand on passe à côté (une fois)
    if(st===carS&&frame%10===0)for(const c of chantiers){if(!c.on)continue;const d=Math.hypot(c.cx-st.x,c.cz-st.z);
      if(d>120){c.vu=false;continue} if(d<45&&!c.vu&&!mis){c.vu=true;
        bandeau('🚧 '+(c.demo?S.demo:'Travaux')+' · '+court(c.rue),(c.consequences||[]).slice(0,2).join(' · ')+(c.fin?' · jusqu\'au '+jour(c.fin):''))}}
    if(!mis)return;
    if(st!==carS)return finMission('heli');
    mis.t-=dt;
    chronoEl.textContent='🍟 '+mmss(mis.t)+' · '+court(mis.m.rueArrivee);
    chronoEl.classList.toggle('urgent',mis.t<20);
    const d=Math.hypot(mis.m.arrivee[0]-st.x,mis.m.arrivee[1]-st.z);
    if(d<14&&Math.abs(st.v)<4)return finMission(true);
    if(mis.t<=0)finMission(false);
  }
  function drawMini(mx,px1,rad,st){
    mx.font='14px sans-serif';mx.textAlign='center';mx.textBaseline='middle';
    for(const c of chantiers){if(!c.on||Math.abs(c.cx-st.x)>rad||Math.abs(c.cz-st.z)>rad)continue;
      mx.save();mx.translate(c.cx,c.cz);mx.scale(px1,px1);mx.fillStyle=c.ferme?S.barriere:S.minicarte;mx.strokeStyle='#fff';mx.lineWidth=2.5;
      mx.beginPath();mx.moveTo(0,-12);mx.lineTo(11,8);mx.lineTo(-11,8);mx.closePath();mx.fill();mx.stroke();
      mx.fillStyle='#fff';mx.font='bold 13px Arial';mx.fillText('!',0,2);mx.restore()}
  }
  // pour les tests et la console
  window.ketjeChantiers={chantiers,data,get mission(){return mis},get voiture(){return getSt()},teleport,allume,lanceMission,finMission};
  return {step,drawMini,actifs:chantiers.filter(c=>c.on)};
}
