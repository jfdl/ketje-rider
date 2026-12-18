// Ketje Rider — garage (tuning de la voiture) et façade de l'autoradio. Licence MIT, voir LICENSE.
// Livrées : skin.json "garage.livrees" (couleur, motif, néons, jantes, aileron, sono). Motifs dessinés ici sur des canvas :
// eclair, bandes, flammes, tricolore, damier. Le joueur peut aussi tout régler à la main ; son choix est gardé dans localStorage.

const MOTIFS={'':'Aucun',eclair:'Éclair',bandes:'Bandes de course',flammes:'Flammes',tricolore:'Tricolore',damier:'Damier'};

// ---------- dessin des motifs ----------
// Chaque motif est décrit en coordonnées (u = de l'avant vers l'arrière, v = en travers), de 0 à 1.
// "cote" = flanc de la voiture (long et bas), "dessus" = capot / toit / coffre.
function drawMotif(g,W,H,kind,surf,col,R){
  const P=surf==='cote'?(u,v)=>[u*W,v*H]:(u,v)=>[v*W,(1-u)*H];      // sur le dessus, l'avant est en bas de l'image
  const poly=(pts,fill,stroke)=>{g.beginPath();pts.forEach(([u,v],i)=>{const [x,y]=P(u,v);i?g.lineTo(x,y):g.moveTo(x,y)});g.closePath();
    g.fillStyle=fill;g.fill();if(stroke){g.lineWidth=Math.max(3,W/180);g.strokeStyle=stroke;g.lineJoin='miter';g.stroke()}};
  const sombre='#0d0f14cc';
  if(kind==='eclair'){
    if(surf==='cote')poly([[0.03,0.60],[0.40,0.22],[0.45,0.45],[0.97,0.16],[0.62,0.74],[0.56,0.52]],col,sombre);
    else if(surf==='capot')poly([[0.02,0.47],[0.50,0.66],[0.50,0.52],[0.98,0.70],[0.55,0.30],[0.55,0.44]],col,sombre);
  }else if(kind==='bandes'){
    if(surf==='cote'){poly([[0,0.24],[1,0.24],[1,0.42],[0,0.42]],col);poly([[0,0.50],[1,0.50],[1,0.56],[0,0.56]],col)}
    else{poly([[0,0.30],[1,0.30],[1,0.44],[0,0.44]],col);poly([[0,0.56],[1,0.56],[1,0.70],[0,0.70]],col)}
  }else if(kind==='tricolore'){
    const T=['#111111','#fdda24','#ef3340'];
    if(surf==='cote')T.forEach((c,k)=>poly([[0,0.30+k*0.08],[1,0.30+k*0.08],[1,0.38+k*0.08],[0,0.38+k*0.08]],c));
    else T.forEach((c,k)=>poly([[0,0.38+k*0.08],[1,0.38+k*0.08],[1,0.46+k*0.08],[0,0.46+k*0.08]],c));
  }else if(kind==='damier'){
    if(surf==='cote'){const n=40;for(let i=0;i<n;i++)for(let j=0;j<3;j++)if((i+j)%2)poly([[i/n,0.34+j*0.06],[(i+1)/n,0.34+j*0.06],[(i+1)/n,0.40+j*0.06],[i/n,0.40+j*0.06]],col)}
    else if(surf==='capot'){const n=8;for(let i=0;i<n;i++)for(let j=0;j<2;j++)if((i+j)%2)poly([[j*0.12,i/n*0.5+0.25],[(j+1)*0.12,i/n*0.5+0.25],[(j+1)*0.12,(i+1)/n*0.5+0.25],[j*0.12,(i+1)/n*0.5+0.25]],col)}
  }else if(kind==='flammes'){
    if(surf!=='cote'&&surf!=='capot')return;
    const len=surf==='cote'?0.55:0.75, pts=[];
    // bord avant plein, puis des langues de feu qui partent vers l'arrière
    if(surf==='cote'){pts.push([0,0.12],[0,0.98]);const n=6;for(let k=0;k<n;k++){const v=0.98-(k+0.5)*(0.86/n);pts.push([0.06+R()*0.05,v+0.07],[len*(0.6+R()*0.4),v],[0.08+R()*0.08,v-0.06])}pts.push([0.04,0.12])}
    else{pts.push([0,0.02]);const n=7;for(let k=0;k<n;k++){const v=0.02+(k+0.5)*(0.96/n);pts.push([0.05+R()*0.05,v-0.06],[len*(0.5+R()*0.5),v],[0.05+R()*0.06,v+0.06])}pts.push([0,0.98])}
    const [x0,y0]=P(0,0.5),[x1,y1]=P(len,0.5), gr=g.createLinearGradient(x0,y0,x1,y1);
    gr.addColorStop(0,'#fff27a');gr.addColorStop(0.35,col);gr.addColorStop(1,'#d01b10');
    poly(pts,gr,sombre);
  }
}
function motifTexture(THREE,kind,surf,col,flip){
  const W=surf==='cote'?1024:512, H=surf==='cote'?152:surf==='capot'?400:512;
  const c=document.createElement('canvas');c.width=W;c.height=H;const g=c.getContext('2d');
  let s=7;const R=()=>(s=(s*16807)%2147483647)/2147483647;
  drawMotif(g,W,H,kind,surf,col,R);
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;
  if(flip){t.wrapS=THREE.RepeatWrapping;t.repeat.x=-1;t.offset.x=1}
  return t;
}

export function setupGarage({THREE,car,coffre,K,radio,$}){
  const G=K.garage||{}, LIV=G.livrees||[];
  const paint=car.userData.paint;
  const base={nom:'D’origine',carrosserie:K.voiture.carrosserie,motif:'',couleurMotif:'#ffffff',neon:'',jantes:'#9aa0a8',aileron:false,sono:false};
  const presets=[base,...LIV.map(l=>({...base,aileron:true,sono:true,...l}))];
  let cfg; try{cfg=JSON.parse(localStorage.getItem('ketje-garage'))}catch(e){}
  if(!cfg||typeof cfg!=='object')cfg={...(presets[1]||base),preset:presets[1]?1:0};
  cfg={...base,...cfg};

  // ---- pièces ----
  const std=(c,r=.35,m=.3)=>new THREE.MeshStandardMaterial({color:c,roughness:r,metalness:m});
  const decals=new THREE.Group(); car.add(decals);
  const decalMat=()=>new THREE.MeshStandardMaterial({transparent:true,roughness:.35,metalness:.1,emissive:'#ffffff',emissiveIntensity:.22,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2,depthWrite:false});
  const plane=(w,h,mat,parent,x,y,z,rx,ry)=>{const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),mat);m.position.set(x,y,z);m.rotation.set(rx,ry,0);parent.add(m);return m};
  const dR=plane(4.06,0.6,decalMat(),decals,0.893,0.62,0,0,Math.PI/2);    // flanc droit (avant = gauche de l'image)
  const dL=plane(4.06,0.6,decalMat(),decals,-0.893,0.62,0,0,-Math.PI/2);  // flanc gauche (image retournée)
  const dH=plane(1.7,1.25,decalMat(),decals,0,0.934,1.4,-Math.PI/2,0);    // capot
  const dT=plane(1.56,1.86,decalMat(),decals,0,1.542,-0.25,-Math.PI/2,0); // toit
  const lid=coffre.piv.children[0]; lid.material=paint;
  const dC=plane(1.7,0.8,decalMat(),lid,0,0.026,0,-Math.PI/2,0);          // coffre (suit le couvercle)

  // jantes
  const rimMat=std(cfg.jantes,.25,.85), hubMat=std('#2a2d33',.5,.4);
  const rimG=new THREE.CylinderGeometry(0.2,0.2,0.27,16); rimG.rotateZ(Math.PI/2);
  const hubG=new THREE.CylinderGeometry(0.07,0.07,0.28,10); hubG.rotateZ(Math.PI/2);
  const spokeG=new THREE.BoxGeometry(0.275,0.34,0.035);
  for(const w of car.userData.wheels){w.add(new THREE.Mesh(rimG,rimMat));w.add(new THREE.Mesh(hubG,hubMat));
    for(let k=0;k<3;k++){const sp=new THREE.Mesh(spokeG,hubMat);sp.rotation.x=k*Math.PI/3;w.add(sp)}}

  // aileron
  const wing=new THREE.Group(); car.add(wing); const dark=std('#16181d',.5,.4);
  for(const x of [-0.6,0.6]){const p=new THREE.Mesh(new THREE.BoxGeometry(0.05,0.6,0.09),dark);p.position.set(x,1.22,-1.95);wing.add(p)}
  const blade=new THREE.Mesh(new THREE.BoxGeometry(1.72,0.045,0.34),paint);blade.position.set(0,1.53,-1.97);blade.rotation.x=-0.1;blade.castShadow=true;wing.add(blade);
  for(const x of [-0.87,0.87]){const e=new THREE.Mesh(new THREE.BoxGeometry(0.025,0.17,0.38),dark);e.position.set(x,1.53,-1.97);wing.add(e)}

  // néons sous la caisse
  const glowC=document.createElement('canvas');glowC.width=128;glowC.height=256;{const g=glowC.getContext('2d');g.filter='blur(14px)';g.fillStyle='#fff';g.beginPath();g.roundRect(26,26,76,204,30);g.fill()}
  const glowMat=new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(glowC),transparent:true,blending:THREE.AdditiveBlending,depthWrite:false});
  const glow=plane(2.5,5.0,glowMat,car,0,0.05,0,-Math.PI/2,0); glow.renderOrder=2;

  // sono dans le coffre ouvert : caisson, 2 gros caissons de basse, tweeters, néon autour
  const sono=new THREE.Group(); car.add(sono);
  const moquette=std('#1a1a1f',.95,0), chrome=std('#d8dde3',.15,1), cone=std('#202226',.7,.1);
  const add=(geo,mat,x,y,z,p=sono)=>{const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);m.castShadow=true;p.add(m);return m};
  add(new THREE.BoxGeometry(1.62,0.012,0.72),moquette,0,0.937,-1.66);
  add(new THREE.BoxGeometry(1.5,0.42,0.4),moquette,0,1.147,-1.65);
  const ledMat=new THREE.MeshBasicMaterial({color:'#ffffff'});
  add(new THREE.BoxGeometry(1.5,0.018,0.018),ledMat,0,1.352,-1.852); add(new THREE.BoxGeometry(1.5,0.018,0.018),ledMat,0,0.945,-1.852);
  add(new THREE.BoxGeometry(0.018,0.42,0.018),ledMat,0.745,1.147,-1.852); add(new THREE.BoxGeometry(0.018,0.42,0.018),ledMat,-0.745,1.147,-1.852);
  const subs=[];
  const coneG=new THREE.ConeGeometry(0.155,0.08,28,1,true); coneG.rotateX(Math.PI/2);
  const capG=new THREE.SphereGeometry(0.055,16,8,0,Math.PI*2,0,Math.PI/2); capG.rotateX(-Math.PI/2);
  for(const x of [-0.4,0.4]){
    const ring=add(new THREE.TorusGeometry(0.168,0.022,10,32),chrome,x,1.147,-1.858); ring.castShadow=false;
    const g=new THREE.Group(); g.position.set(x,1.147,-1.815); sono.add(g);
    const c=new THREE.Mesh(coneG,cone);c.material.side=THREE.DoubleSide;g.add(c);
    const cap=new THREE.Mesh(capG,chrome);cap.position.z=0.04;cap.scale.z=0.6;g.add(cap);
    subs.push(g);
  }
  for(const y of [1.235,1.06]){add(new THREE.TorusGeometry(0.045,0.01,8,20),chrome,0,y,-1.856);add(new THREE.SphereGeometry(0.035,12,8),cone,0,y,-1.85).scale.z=0.5}
  {const c=document.createElement('canvas');c.width=256;c.height=48;const g=c.getContext('2d');g.fillStyle='#fff';g.font='italic 900 30px "Helvetica Neue",Arial,sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillText('KETJE BASS',128,26);
    const lab=plane(0.24,0.045,new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(c),transparent:true,color:'#ffffff'}),sono,0,1.31,-1.853,0,Math.PI);lab.userData.label=true;sono.userData.label=lab}

  // ---- application de la config ----
  function apply(){
    paint.color.set(cfg.carrosserie);
    const k=cfg.motif, col=cfg.couleurMotif;
    for(const [m,surf,flip] of [[dR,'cote',false],[dL,'cote',true],[dH,'capot',false],[dT,'toit',false],[dC,'coffre',false]]){
      if(m.material.map){m.material.map.dispose();m.material.map=m.material.emissiveMap=null}
      m.visible=!!k&&!(surf==='toit'&&!['bandes','tricolore'].includes(k))&&!(surf==='coffre'&&!['bandes','tricolore'].includes(k));
      if(m.visible){m.material.map=m.material.emissiveMap=motifTexture(THREE,k,surf,col,flip);m.material.needsUpdate=true}
    }
    rimMat.color.set(cfg.jantes||'#9aa0a8');
    wing.visible=!!cfg.aileron; sono.visible=!!cfg.sono; if(!cfg.sono&&!coffre.casse)coffre.piv.rotation.x=0;
    glow.visible=!!cfg.neon; const n=cfg.neon||'#ffffff'; glowMat.color.set(n); ledMat.color.set(n); sono.userData.label.material.color.set(n);
    localStorage.setItem('ketje-garage',JSON.stringify(cfg));
    renderGarage();
  }

  // ---- panneaux ----
  const gp=$('#garage'), rp=$('#radio');
  const open=p=>{const was=p.classList.contains('on');gp.classList.remove('on');rp.classList.remove('on');$('#gbtn').classList.remove('on');$('#rbtn').classList.remove('on');
    if(!was){p.classList.add('on');(p===gp?$('#gbtn'):$('#rbtn')).classList.add('on')}};
  $('#gbtn').onclick=e=>{open(gp);e.currentTarget.blur()}; $('#rbtn').onclick=e=>{open(rp);e.currentTarget.blur()};
  gp.innerHTML=`<h3>🎨 Garage</h3><div class="liv"></div>
    <details><summary>Sur mesure</summary><div class="perso">
      <label>Carrosserie <input type="color" data-k="carrosserie"></label>
      <label>Motif <select data-k="motif">${Object.entries(MOTIFS).map(([k,v])=>`<option value="${k}">${v}</option>`).join('')}</select></label>
      <label>Couleur du motif <input type="color" data-k="couleurMotif"></label>
      <label>Jantes <input type="color" data-k="jantes"></label>
      <label>Néons <input type="color" data-k="neon"></label></div></details>
    <div class="opts"><label><input type="checkbox" data-k="sono"> Sono dans le coffre</label><label><input type="checkbox" data-k="neonOn"> Néons sous la caisse</label><label><input type="checkbox" data-k="aileron"> Aileron</label></div>`;
  const liv=gp.querySelector('.liv');
  presets.forEach((p,i)=>{const b=document.createElement('button');b.type='button';b.title=p.nom;
    b.innerHTML=`<i style="background:${p.carrosserie}">${p.motif==='eclair'?'<s style="color:'+p.couleurMotif+'">⚡</s>':p.motif==='flammes'?'🔥':p.motif==='bandes'?'<u style="background:'+p.couleurMotif+'"></u>':p.motif==='tricolore'?'<u class="be"></u>':p.motif==='damier'?'🏁':''}</i><span>${p.nom}</span>`;
    b.onclick=()=>{cfg={...p,preset:i};apply()}; liv.append(b)});
  let lastNeon=cfg.neon||'#33e0ff';
  gp.querySelectorAll('[data-k]').forEach(el=>{el.addEventListener('input',()=>{const k=el.dataset.k;
    if(k==='neonOn'){cfg.neon=el.checked?lastNeon:''}
    else if(k==='neon'){cfg.neon=lastNeon=el.value}
    else cfg[k]=el.type==='checkbox'?el.checked:el.value;
    cfg.preset=-1; apply()})});
  function renderGarage(){
    liv.querySelectorAll('button').forEach((b,i)=>b.classList.toggle('sel',cfg.preset===i));
    gp.querySelectorAll('[data-k]').forEach(el=>{const k=el.dataset.k;
      if(k==='neonOn')el.checked=!!cfg.neon; else if(k==='neon')el.value=cfg.neon||lastNeon;
      else if(el.type==='checkbox')el.checked=!!cfg[k]; else el.value=cfg[k]||(el.type==='color'?'#ffffff':'')});
  }

  // autoradio
  rp.innerHTML=`<div class="lcd"><div class="l1"><b class="rn"></b><span class="rf"></span></div><div class="l2"><span class="rt"></span></div></div>
    <div class="ctl"><button type="button" data-a="prev" title="Morceau précédent">⏮</button><button type="button" data-a="toggle" class="pp" title="Lecture / pause">▶</button><button type="button" data-a="next" title="Morceau suivant">⏭</button>
    <input type="range" min="0" max="1" step="0.01" class="vol" aria-label="Volume" title="Volume"></div>
    <div class="st"></div><ol class="tl"></ol>
    <label class="add">➕ Ajouter mes morceaux<input type="file" accept="audio/*" multiple hidden></label>`;
  const stEl=rp.querySelector('.st');
  radio.stations.forEach((s,i)=>{const b=document.createElement('button');b.type='button';b.innerHTML=`${s.nom}<small>${s.freq}</small>`;
    b.onclick=()=>{radio.setStation(i);if(!radio.on)radio.play()};stEl.append(b)});
  rp.querySelectorAll('[data-a]').forEach(b=>b.onclick=()=>{radio[b.dataset.a]();b.blur()});
  const vol=rp.querySelector('.vol'); vol.value=radio.vol; vol.oninput=()=>radio.setVolume(+vol.value);
  rp.querySelector('input[type=file]').onchange=e=>{radio.addFiles(e.target.files);e.target.value=''};
  const tl=rp.querySelector('.tl');
  function renderRadio(){
    const s=radio.station;
    rp.querySelector('.rn').textContent=s.nom; rp.querySelector('.rf').textContent=s.type==='synth'?s.freq+' FM':s.freq;
    const rt=rp.querySelector('.rt'); rt.textContent=radio.on?radio.titre:(s.slogan||radio.titre); rt.parentElement.classList.toggle('defile',rt.textContent.length>26);
    rp.querySelector('.pp').textContent=radio.on?'⏸':'▶';
    stEl.querySelectorAll('button').forEach((b,i)=>b.classList.toggle('sel',i===radio.si));
    tl.innerHTML=''; (s.type==='direct'?[]:s.morceaux).forEach((m,k)=>{const li=document.createElement('li');li.textContent=m;li.classList.toggle('sel',k===radio.ti&&radio.on);li.onclick=()=>radio.pickTrack(k);tl.append(li)});
    tl.hidden=s.type==='direct'; rp.querySelector('.add').hidden=s.type!=='fichiers';
    $('#rbtn').textContent=radio.on?'📻 '+s.nom:'📻 Radio';
  }
  radio.onChange(renderRadio); renderRadio();

  addEventListener('keydown',e=>{if(/INPUT|SELECT|TEXTAREA/.test(e.target.tagName))return;
    if(e.code==='KeyG')open(gp); else if(e.code==='KeyN')radio.nextStation(); else if(e.code==='KeyM'){if(radio.on)radio.next();else radio.play()}
    else if(e.code==='Escape'){gp.classList.remove('on');rp.classList.remove('on');$('#gbtn').classList.remove('on');$('#rbtn').classList.remove('on')}});

  apply();

  // ---- animation : la sono bat au rythme des basses ----
  let t=0;
  return {update(dt){
    t+=dt; const b=radio.level(dt);
    if(cfg.sono){
      coffre.piv.rotation.x=Math.max(coffre.piv.rotation.x,1.35+b*0.04);   // coffre grand ouvert pour montrer la sono
      for(const s of subs){s.scale.z=1+b*1.6;s.position.z=-1.815-b*0.025}
      const n=cfg.neon||'#ffffff'; ledMat.color.set(n).multiplyScalar(0.45+b*0.9);
    }
    if(cfg.neon)glowMat.opacity=radio.on?0.7+b*0.3:0.8+Math.sin(t*2)*0.1;
  }};
}
