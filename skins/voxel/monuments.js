// Modèles 3D des monuments du skin de base « voxel » (communs à Jour et Nuit).
// Chaque fonction reçoit un objet `ctx` :
//   ctx.THREE     la bibliothèque three.js
//   ctx.g         le groupe (THREE.Group) déjà placé à la position du monument (L.x, L.z) et tourné de L.ry
//   ctx.L         l'entrée de data/monuments.json (x, z, ry, name, et vos propres champs)
//   ctx.put(parent, geometrie, materiau, x, y, z)  ajoute un mesh avec ombres, renvoie le mesh
//   ctx.tube(parent, vecA, vecB, rayon, materiau)  cylindre entre deux points
//   ctx.box2(g, x, z, ry, demiLargeur, demiProfondeur, hauteur)  boîte de collision (coordonnées monde)
//   ctx.stone(couleur)  raccourci pour un MeshLambertMaterial
//   ctx.renderer, ctx.scene, ctx.skin (le skin.json fusionné), ctx.cache (objet partagé entre monuments)
// Pour un nouveau type de monument : ajoutez une fonction ici et une entrée {"t":"montype",...}
// dans data/monuments.json (ou dans "monumentsEnPlus" de votre skin.json).
export default {
  atomium(ctx){
    const {THREE,g,L,put,tube,box2,stone,renderer,cache,skin}=ctx;
      // sky-like environment so the steel reflects something
      if(!cache.envTex){const es=new THREE.Scene();const sg=new THREE.SphereGeometry(50,32,16);
        const col=[];const P=sg.attributes.position;for(let i=0;i<P.count;i++){const y=P.getY(i)/50;const c=y>0?new THREE.Color(skin.ciel).lerp(new THREE.Color('#6f9fd0'),y):new THREE.Color('#a39c8c').lerp(new THREE.Color('#55504a'),-y);col.push(c.r,c.g,c.b)}
        sg.setAttribute('color',new THREE.Float32BufferAttribute(col,3));es.add(new THREE.Mesh(sg,new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.BackSide})));
        const pm=new THREE.PMREMGenerator(renderer);cache.envTex=pm.fromScene(es,0.02).texture;pm.dispose()}
      const mkTex=(top)=>{const W=2048,H=1024;const c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d');
        const m=document.createElement('canvas');m.width=W;m.height=H;const y=m.getContext('2d');
        y.fillStyle='rgb(0,28,240)';y.fillRect(0,0,W,H);x.fillStyle='#c4c9cf';x.fillRect(0,0,W,H);
        const rows=14;let rnd=7;const r=()=>(rnd=(rnd*16807)%2147483647)/2147483647;
        for(let i=0;i<rows;i++){const y0=i*H/rows,y1=(i+1)*H/rows;const lat=Math.abs((i+.5)/rows-.5)*Math.PI;const n=Math.max(6,Math.round(48*Math.cos(lat)));
          for(let k=0;k<n*2;k++){const u0=Math.floor(k/2)*W/n, u1=u0+W/n, off=(i%2)*W/n/2;const up=k%2===0;
            x.beginPath();if(up){x.moveTo(u0+off,y1);x.lineTo(u1+off,y1);x.lineTo((u0+u1)/2+off,y0)}else{x.moveTo((u0+u1)/2+off,y0);x.lineTo((u0+u1)/2+W/n+off,y0);x.lineTo(u1+off,y1)}x.closePath();
            const g=200+Math.floor(r()*28);x.fillStyle=`rgb(${g},${g+4},${g+9})`;x.fill();x.strokeStyle='#8d949b';x.lineWidth=2;x.stroke();
            if(off){x.save();x.translate(-W,0);x.fill();x.stroke();x.restore()}}}
        // tiny round dots at the panel joints (all spheres)
        for(let i=0;i<=rows;i++){const yy=i*H/rows;const lat=Math.abs(Math.min(i,rows-1)+.5-rows/2)/rows*Math.PI;const n=Math.max(6,Math.round(48*Math.cos(lat)));const off=(i%2)*W/n/2;
          for(let k=0;k<=n;k++){const xx=k*W/n+off;x.fillStyle='#6f767d';x.beginPath();x.arc(xx,yy,3.2,0,7);x.fill();x.fillStyle='#f4f6f8';x.beginPath();x.arc(xx-1,yy-1,1.3,0,7);x.fill()}}
        if(top){ // band of tall windows just below the equator + thin upper row, with mullions
          const n=64,bw=W/n;const win=(y0,h)=>{x.fillStyle='#1b2733';x.fillRect(0,y0,W,h);y.fillStyle='rgb(0,15,30)';y.fillRect(0,y0,W,h);
            for(let k=0;k<n;k++){x.fillStyle='rgba(255,255,255,.10)';x.fillRect(k*bw+4,y0+3,bw*.35,h*.45)}
            x.fillStyle='#e3e7eb';y.fillStyle='rgb(0,28,240)';x.fillRect(0,y0-5,W,5);x.fillRect(0,y0+h,W,5);y.fillRect(0,y0-5,W,5);y.fillRect(0,y0+h,W,5);
            for(let k=0;k<n;k++){x.fillRect(k*bw-2.5,y0,5,h);y.fillRect(k*bw-2.5,y0,5,h)}};
          win(H*0.525,H*0.085); win(H*0.625,H*0.03)}

        const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=renderer.capabilities.getMaxAnisotropy();
        const mt=new THREE.CanvasTexture(m);return {t,mt}};
      const A=mkTex(false), Bt=mkTex(true);
      const sphMat=new THREE.MeshStandardMaterial({map:A.t,metalnessMap:A.mt,roughnessMap:A.mt,metalness:1,roughness:1,envMap:cache.envTex,envMapIntensity:1.35});
      const topMat=new THREE.MeshStandardMaterial({map:Bt.t,metalnessMap:Bt.mt,roughnessMap:Bt.mt,metalness:1,roughness:1,envMap:cache.envTex,envMapIntensity:1.35});
      const tubeTex=(()=>{const c=document.createElement('canvas');c.width=64;c.height=256;const x=c.getContext('2d');x.fillStyle='#cfd4d9';x.fillRect(0,0,64,256);
        for(let i=0;i<256;i+=4){x.fillStyle=`rgba(120,128,136,${0.05+((i*37)%7)/60})`;x.fillRect(0,i,64,2)}
        x.fillStyle='#1d2a36';for(let i=20;i<256;i+=64){x.beginPath();x.ellipse(32,i,3.5,5,0,0,7);x.fill()}
        const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(3,6);t.colorSpace=THREE.SRGBColorSpace;return t})();
      const S=new THREE.MeshStandardMaterial({map:tubeTex,metalness:.85,roughness:.3,envMap:cache.envTex});
      const s=48, q=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1,1,1).normalize(),new THREE.Vector3(0,1,0));
      const C=new THREE.Vector3(0,s*Math.sqrt(3)/2+12,0), pts=[];
      for(const a of [-1,1])for(const b of [-1,1])for(const c of [-1,1])pts.push(new THREE.Vector3(a,b,c).multiplyScalar(s/2).applyQuaternion(q).add(C));
      const sph=new THREE.SphereGeometry(9,32,20);
      const topY=Math.max(...pts.map(p=>p.y));
      for(const p of [...pts,C])put(g,sph,p.y===topY?topMat:sphMat,p.x,p.y,p.z).rotation.y=p.x*0.37;
      { // platform + Belgian flag on the top sphere
        const tp=pts.find(p=>p.y===topY);const ty=tp.y+9;
        put(g,new THREE.CylinderGeometry(2.4,2.8,0.5,16),S,tp.x,ty-0.1,tp.z);
        put(g,new THREE.CylinderGeometry(0.09,0.09,6,6),S,tp.x,ty+3,tp.z);
        const fc=['#111111','#f6d21b','#e1271d'];for(let i=0;i<3;i++)put(g,new THREE.BoxGeometry(0.9,1.9,0.05),new THREE.MeshLambertMaterial({color:fc[i],side:THREE.DoubleSide}),tp.x+0.5+i*0.9,ty+5,tp.z);
      }
      for(let i=0;i<8;i++){tube(g,pts[i],C,1.6,S);for(let j=i+1;j<8;j++){const d=pts[i].distanceTo(pts[j]);if(Math.abs(d-s)<1)tube(g,pts[i],pts[j],1.6,S)}}
      const low=pts.filter(p=>p.y<C.y-5&&p.y>15);
      for(const p of low){const out=new THREE.Vector3(p.x,0,p.z).normalize();for(const sd of [-1,1]){const side=new THREE.Vector3(-out.z,0,out.x).multiplyScalar(sd*4);const foot=new THREE.Vector3(p.x*1.35,0,p.z*1.35).add(side);tube(g,p,foot,1.1,S);box2(g,L.x+foot.x,L.z+foot.z,0,1.4,1.4,200)}}
      put(g,new THREE.CylinderGeometry(3,3,12,16),S,0,6,0); box2(g,L.x,L.z,0,3,3,200);
  },
  tower(ctx){
    const {THREE,g,L,put,tube,box2,stone,renderer,cache,skin}=ctx;
      const st=stone('#9c8762'), dk=stone('#6f6046');
      put(g,new THREE.BoxGeometry(12,40,12),st,0,20,0);
      let y=40; for(const [r,h] of [[6.2,14],[5.2,12],[4.2,10],[3.2,8]]){put(g,new THREE.CylinderGeometry(r*.92,r,h,8),st,0,y+h/2,0);put(g,new THREE.CylinderGeometry(r+.4,r+.4,0.8,8),dk,0,y+h,0);y+=h}
      put(g,new THREE.ConeGeometry(2.6,9,8),dk,0,y+4.5,0); put(g,new THREE.BoxGeometry(0.8,2.6,0.8),new THREE.MeshStandardMaterial({color:'#e2b84a',metalness:.8,roughness:.3}),0,y+10.3,0);
      for(const sx of [-1,1])for(const sz of [-1,1])put(g,new THREE.ConeGeometry(.9,5,6),dk,sx*5.6,42.5,sz*5.6);
      box2(g,L.x,L.z,L.ry,6,6,200);
  },
  manneken(ctx){
    const {THREE,g,L,put,tube,box2,stone,renderer,cache,skin}=ctx;
      const br=new THREE.MeshStandardMaterial({color:'#6b4e2e',metalness:.6,roughness:.4});
      put(g,new THREE.BoxGeometry(1.2,1.6,1.2),stone('#8d877c'),0,0.8,0); put(g,new THREE.CapsuleGeometry(0.16,0.3,4,8),br,0,1.95,0); put(g,new THREE.SphereGeometry(0.13,10,8),br,0,2.32,0);
      const rail=stone('#2b2b2b'); for(let k=0;k<12;k++){const a=k/12*Math.PI*2;put(g,new THREE.CylinderGeometry(.04,.04,1.1,5),rail,Math.cos(a)*2.2,.55,Math.sin(a)*2.2)}
      put(g,new THREE.TorusGeometry(2.2,.05,4,24),rail,0,1.1,0).rotation.x=Math.PI/2; box2(g,L.x,L.z,0,2.3,2.3,3);
  },
  flag(ctx){
    const {THREE,g,L,put,tube,box2,stone,renderer,cache,skin}=ctx;
      put(g,new THREE.CylinderGeometry(.12,.12,8,8),stone('#dddddd'),0,L.y+4,0);
      [['#111111',-1],['#f5d000',0],['#e5232f',1]].forEach(([c,i])=>{const m=put(g,new THREE.PlaneGeometry(1.2,2.6),new THREE.MeshLambertMaterial({color:c,side:THREE.DoubleSide}),0.6+i*1.2+1.2,L.y+6.6,0)});
  },
  arch(ctx){
    const {THREE,g,L,put,tube,box2,stone,renderer,cache,skin}=ctx;
      const st=stone('#cfc4ae'), br=new THREE.MeshStandardMaterial({color:'#4d6b5a',metalness:.5,roughness:.5});
      const W=L.w||58,D=16,H=36,PX=[-W/2+3.5,-W*0.2,W*0.2,W/2-3.5];
      for(const x of PX)put(g,new THREE.BoxGeometry(7,H-6,D),st,x,(H-6)/2,0);
      put(g,new THREE.BoxGeometry(W,6,D+1),st,0,H-3,0); put(g,new THREE.BoxGeometry(W*0.55,5,D*0.8),st,0,H+2.5,0);
      put(g,new THREE.BoxGeometry(14,4,4),br,0,H+7,0); for(const x of [-5,-1.7,1.7,5])put(g,new THREE.BoxGeometry(1.4,4.5,5),br,x,H+8.5,3);
      put(g,new THREE.BoxGeometry(2,7,2),br,0,H+11,-1);
      for(const x of PX)box2(g,L.x+Math.cos(L.ry)*x,L.z-Math.sin(L.ry)*x,L.ry,3.5,D/2,200);
  },
  basilica(ctx){
    const {THREE,g,L,put,tube,box2,stone,renderer,cache,skin}=ctx;
      const br=stone('#b98c66'), cu=new THREE.MeshStandardMaterial({color:'#5f9c86',metalness:.3,roughness:.5});
      // local z = long axis
      put(g,new THREE.BoxGeometry(34,36,L.L*0.92),br,0,18,0); put(g,new THREE.BoxGeometry(L.W*0.95,32,30),br,0,16,0);
      put(g,new THREE.CylinderGeometry(19,19,26,24),br,0,49,0); const d=put(g,new THREE.SphereGeometry(19,28,16,0,Math.PI*2,0,Math.PI/2),cu,0,62,0); d.scale.y=1.25;
      put(g,new THREE.CylinderGeometry(2.5,3.2,6,10),cu,0,88,0); put(g,new THREE.BoxGeometry(.6,4,.6),stone('#e2d8b0'),0,93,0);
      for(const sx of [-1,1]){put(g,new THREE.BoxGeometry(10,62,10),br,sx*12,31,L.L*0.42);put(g,new THREE.ConeGeometry(6.5,10,4),cu,sx*12,67,L.L*0.42).rotation.y=Math.PI/4}
      // keep the original footprint for collision (hidden building)
  },
  justice(ctx){
    const {THREE,g,L,put,tube,box2,stone,renderer,cache,skin}=ctx;
      const st=stone('#b8ae9b'), au=new THREE.MeshStandardMaterial({color:'#d4ad45',metalness:.85,roughness:.28,emissive:'#3a2a00'});
      put(g,new THREE.BoxGeometry(46,20,46),st,0,L.y+10,0);
      for(let k=0;k<16;k++){const a=k/16*Math.PI*2;put(g,new THREE.CylinderGeometry(.9,.9,16,8),st,Math.cos(a)*19.5,L.y+28,Math.sin(a)*19.5)}
      put(g,new THREE.CylinderGeometry(18,18,16,24),st,0,L.y+28,0); put(g,new THREE.CylinderGeometry(20.5,20.5,2,24),st,0,L.y+37,0);
      const d=put(g,new THREE.SphereGeometry(17,28,16,0,Math.PI*2,0,Math.PI/2),au,0,L.y+38,0); d.scale.y=1.6;
      put(g,new THREE.CylinderGeometry(3,3,8,12),st,0,L.y+69,0); put(g,new THREE.ConeGeometry(3.4,6,12),au,0,L.y+76,0); put(g,new THREE.SphereGeometry(.9,10,8),au,0,L.y+80,0);
  },
};
