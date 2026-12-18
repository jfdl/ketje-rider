// Ketje Rider — autoradio. Licence MIT, voir LICENSE.
// Trois sortes de stations :
//  - « synth » : des morceaux originaux générés en direct avec la Web Audio API (aucun fichier, aucun droit d'auteur) ;
//  - « direct » : de vraies radios belges en streaming (si le flux répond) ;
//  - « fichiers » : ta propre playlist, avec les fichiers audio de ton appareil (rien n'est envoyé nulle part).
// La radio expose level() (0…1, l'énergie des basses) pour faire vibrer les haut-parleurs de la sono.

// ---------- stations ----------
export const STATIONS=[
  {id:'fritkot',nom:'Fritkot FM',freq:'88.1',genre:'eurodance',type:'synth',slogan:'La radio qui sent la friture',
   morceaux:['Mitraillette Turbo','Sauce Andalouse','Fricadelle Express','Double Cuisson','Cornet Géant']},
  {id:'manneken',nom:'Radio Manneken',freq:'94.5',genre:'funk',type:'synth',slogan:'Le groove qui fait pipi partout',
   morceaux:['Petit Pisseur Funk','Gaufre de Liège Groove','Boulevard Anspach Disco','Ketje Boogie','Zinneke Strut']},
  {id:'tour',nom:'Techno Tour & Taxis',freq:'101.3',genre:'techno',type:'synth',slogan:'Boum boum jusqu’au canal',
   morceaux:['Ring 0','Tunnel Léopold II','Port de Bruxelles','Canal Acid','Petite Ceinture']},
  {id:'chicon',nom:'Chicon Chill',freq:'106.8',genre:'lofi',type:'synth',slogan:'Pour rouler sous la drache',
   morceaux:['Pluie sur le Sablon','Café au Châtelain','Parc de Bruxelles','Dimanche à Flagey','Drache Nationale']},
  {id:'stubru',nom:'Studio Brussel',freq:'en direct',type:'direct',url:'https://icecast.vrtcdn.be/stubru-high.mp3'},
  {id:'mnm',nom:'MNM',freq:'en direct',type:'direct',url:'https://icecast.vrtcdn.be/mnm-high.mp3'},
  {id:'untz',nom:'StuBru UNTZ',freq:'en direct',type:'direct',url:'https://icecast.vrtcdn.be/stubru_untz-high.mp3'},
  {id:'radio1',nom:'Radio 1',freq:'en direct',type:'direct',url:'https://icecast.vrtcdn.be/radio1-high.mp3'},
  {id:'perso',nom:'Ma playlist',freq:'USB',type:'fichiers',morceaux:[]},
];

// ---------- petit synthé ----------
const rng=seed=>()=>{seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const hz=m=>440*Math.pow(2,(m-69)/12);
const SCALES={minor:[0,2,3,5,7,8,10],dorian:[0,2,3,5,7,9,10],major:[0,2,4,5,7,9,11],phryg:[0,1,3,5,7,8,10]};
const pat=s=>[...s].map(c=>c==='x'?1:c==='o'?0.55:0);

// Un genre = tempo, gamme, enchaînement d'accords (degrés), motifs de batterie et façon de jouer.
const GENRES={
  eurodance:{bpm:[138,142],scale:['minor'],prog:[[0,5,2,6],[0,6,5,4],[5,6,0,0],[0,3,5,4]],swing:0,
    kick:'x...x...x...x...',snare:'....x.......x...',hat:'..x...x...x...x.',chh:'x.x.x.x.x.x.x.x.',
    bass:'octave',lead:'arp',pad:true,leadWave:'square',bassWave:'sawtooth',bars:64},
  funk:{bpm:[106,114],scale:['dorian','minor'],prog:[[0,0,3,3],[0,3,0,4],[0,6,5,3]],swing:0.08,
    kick:'x..x..x...x.o...',snare:'....x..o....x...',hat:'',chh:'xoxoxoxoxoxoxoxo',
    bass:'slap',lead:'stabs',pad:false,leadWave:'square',bassWave:'square',bars:56},
  techno:{bpm:[126,130],scale:['phryg','minor'],prog:[[0,0,0,0],[0,0,6,0],[0,0,5,6]],swing:0,
    kick:'x...x...x...x...',snare:'....x.......x...',hat:'..x...x...x...x.',chh:'xxxxxxxxxxxxxxxx',
    bass:'acid',lead:'blips',pad:false,leadWave:'square',bassWave:'sawtooth',bars:64},
  lofi:{bpm:[78,86],scale:['dorian','major'],prog:[[0,5,1,4],[1,4,0,5],[3,2,1,4]],swing:0.16,
    kick:'x.....x..x......',snare:'....x.......x...',hat:'',chh:'x.x.x.x.x.x.x.x.',
    bass:'roots',lead:'keys',pad:true,leadWave:'triangle',bassWave:'triangle',bars:40},
};
// Structure par blocs de 8 mesures : quels instruments jouent.
const PLAN={i:{k:1,h:1,s:0,b:1,p:1,l:0},a:{k:1,h:1,s:1,b:1,p:1,l:0},b:{k:1,h:1,s:1,b:1,p:1,l:1},
            r:{k:0,h:0,s:0,b:0,p:1,l:1},o:{k:1,h:1,s:0,b:1,p:1,l:0}};

function makeSong(genre,seed){
  const G=GENRES[genre], R=rng(seed*7919+genre.length*131);
  const pick=a=>a[Math.floor(R()*a.length)];
  const bpm=Math.round(G.bpm[0]+R()*(G.bpm[1]-G.bpm[0]));
  const root=(genre==='techno'?33:36)+Math.floor(R()*7);            // tonique (basse)
  const scale=SCALES[pick(G.scale)], prog=pick(G.prog);
  const deg=(d,oct=0)=>root+12*oct+scale[((d%7)+7)%7]+12*Math.floor(d/7);
  // deux motifs de mélodie de 16 pas (degrés relatifs à l'accord, ou -99 = silence)
  const motif=()=>{const m=[];let d=0;const dens=genre==='lofi'?0.3:genre==='funk'?0.35:0.55;
    for(let s=0;s<16;s++){if(R()<dens||(genre==='eurodance'&&s%2===0&&R()<0.6)){d+=pick([-2,-1,0,1,1,2,3,-3]);d=Math.max(-3,Math.min(8,d));m.push(d)}else m.push(-99)}return m};
  const A=motif(), B=motif();
  const acidSteps=[...Array(16)].map(()=>({on:R()<0.7,up:R()<0.25,acc:R()<0.3,slide:R()<0.2,d:pick([0,0,0,3,5,7,-2])}));
  const blocks=Math.round(G.bars/8);
  const plan=genre==='lofi'?['i','a','b','b','r','o']:['i','a','b','b','r','b','a','o'];
  while(plan.length<blocks)plan.splice(plan.length-1,0,'b'); plan.length=blocks;
  return {G,genre,bpm,root,scale,prog,deg,A,B,acidSteps,plan,bars:blocks*8,R,swing:G.swing,
    kick:pat(G.kick),snare:pat(G.snare),hat:pat(G.hat),chh:pat(G.chh)};
}

export class Radio{
  constructor(){
    this.stations=STATIONS.map(s=>({...s,morceaux:[...(s.morceaux||[])]}));
    const saved=JSON.parse(localStorage.getItem('ketje-radio')||'{}');
    this.si=Math.max(0,this.stations.findIndex(s=>s.id===saved.station)); this.ti=0;
    this.vol=saved.vol??0.7; this.on=false; this.status=''; this.files=[]; this.listeners=[];
    this._lvl=0; this._fake=0;
  }
  get station(){return this.stations[this.si]}
  get titre(){const s=this.station;if(s.type==='direct')return this.status||'En direct';if(s.type==='fichiers')return this.files.length?this.files[this.ti].name.replace(/\.[^.]+$/,''):'Ajoute tes morceaux (MP3…)';return s.morceaux[this.ti]}
  onChange(f){this.listeners.push(f)}
  _emit(){localStorage.setItem('ketje-radio',JSON.stringify({station:this.station.id,vol:this.vol}));for(const f of this.listeners)f(this)}
  _init(){
    if(this.ctx)return;
    const C=this.ctx=new (window.AudioContext||window.webkitAudioContext)();
    this.out=C.createGain(); this.out.gain.value=this.vol;
    this.an=C.createAnalyser(); this.an.fftSize=256; this.an.smoothingTimeConstant=0.6; this.fbuf=new Uint8Array(this.an.frequencyBinCount);
    this.out.connect(this.an); this.an.connect(C.destination);
    this.comp=C.createDynamicsCompressor(); this.comp.threshold.value=-14; this.comp.ratio.value=4; this.comp.connect(this.out);
    this.bus=C.createGain(); this.bus.gain.value=0.8; this.bus.connect(this.comp);
    // écho pour le lead
    this.dly=C.createDelay(1); this.fb=C.createGain(); this.fb.gain.value=0.32; this.dlyOut=C.createGain(); this.dlyOut.gain.value=0.35;
    this.dly.connect(this.fb); this.fb.connect(this.dly); this.dly.connect(this.dlyOut); this.dlyOut.connect(this.bus);
    const n=C.sampleRate, buf=C.createBuffer(1,n,n), d=buf.getChannelData(0); for(let i=0;i<n;i++)d[i]=Math.random()*2-1; this.noiseBuf=buf;
    // lecteur des fichiers perso (même origine : passe par l'analyseur) et lecteur des radios en direct (hors Web Audio : pas besoin de CORS)
    this.fileEl=new Audio(); this.fileEl.addEventListener('ended',()=>this.next());
    C.createMediaElementSource(this.fileEl).connect(this.out);
    this.liveEl=new Audio(); this.liveEl.preload='none';
    this.liveEl.addEventListener('playing',()=>{this.status='En direct';this._emit()});
    this.liveEl.addEventListener('waiting',()=>{this.status='Connexion…';this._emit()});
    this.liveEl.addEventListener('error',()=>{if(this.on&&this.station.type==='direct'){this.status='Station injoignable';this._emit()}});
    document.addEventListener('visibilitychange',()=>{if(!this.ctx)return;
      if(document.hidden&&this.station.type==='synth')C.suspend(); else if(this.on)C.resume()});
  }
  // ---- commandes ----
  toggle(){this.on?this.stop():this.play()}
  play(){this._init();this.ctx.resume();this.on=true;this._start();this._emit()}
  stop(){this.on=false;this._halt();this._emit()}
  setStation(i){this.si=(i+this.stations.length)%this.stations.length;this.ti=0;if(this.on){this._halt();this._start()}this._emit()}
  nextStation(){if(!this.on){this.play();return}this.setStation(this.si+1)}
  next(){const n=this._count();if(n){this.ti=(this.ti+1)%n;if(this.on){this._halt();this._start()}}this._emit()}
  prev(){const n=this._count();if(n){this.ti=(this.ti-1+n)%n;if(this.on){this._halt();this._start()}}this._emit()}
  pickTrack(k){this.ti=k;if(!this.on)this.play();else{this._halt();this._start();this._emit()}}
  setVolume(v){this.vol=v;if(this.out)this.out.gain.value=v;if(this.liveEl)this.liveEl.volume=v;this._emit()}
  addFiles(list){
    for(const f of list)if(/^audio\//.test(f.type)||/\.(mp3|m4a|aac|ogg|oga|opus|wav|flac)$/i.test(f.name))this.files.push({name:f.name,url:URL.createObjectURL(f)});
    const s=this.stations.find(s=>s.type==='fichiers'); s.morceaux=this.files.map(f=>f.name.replace(/\.[^.]+$/,''));
    this.si=this.stations.indexOf(s); if(!this.on)this.play(); else{this._halt();this._start();this._emit()}
  }
  _count(){const s=this.station;return s.type==='fichiers'?this.files.length:s.type==='synth'?s.morceaux.length:0}
  // énergie des basses, 0…1 (lissée)
  level(dt=0.016){
    let v=0;
    if(this.on&&this.an&&this.station.type!=='direct'){this.an.getByteFrequencyData(this.fbuf);v=(this.fbuf[1]+this.fbuf[2]+this.fbuf[3])/(3*255);v=Math.max(0,(v-0.35)/0.6)}
    else if(this.on&&this.station.type==='direct'&&this.status==='En direct'){this._fake+=dt*2.05;const p=this._fake%1;v=Math.exp(-p*7)*0.9} // pas d'accès au son d'un flux externe : on bat à ~123 bpm
    this._lvl+=(v-this._lvl)*(v>this._lvl?0.7:0.25); return Math.min(1,this._lvl);
  }
  _halt(){
    clearInterval(this.timer); this.timer=null; this.song=null;
    if(this.fileEl){this.fileEl.pause()} if(this.liveEl){this.liveEl.pause();this.liveEl.removeAttribute('src');this.liveEl.load()}
    if(this.bus){const old=this.bus;old.gain.setTargetAtTime(0,this.ctx.currentTime,0.03);setTimeout(()=>old.disconnect(),400);
      this.bus=this.ctx.createGain();this.bus.gain.value=0.8;this.bus.connect(this.comp);this.dlyOut.disconnect();this.dlyOut.connect(this.bus)}
  }
  _start(){
    const s=this.station; this.status='';
    if(s.type==='direct'){this.status='Connexion…';this.liveEl.src=s.url;this.liveEl.volume=this.vol;this.liveEl.play().catch(()=>{this.status='Station injoignable';this._emit()});return}
    if(s.type==='fichiers'){if(!this.files.length)return;this.fileEl.src=this.files[this.ti].url;this.fileEl.play().catch(()=>{});return}
    const seed=this.stations.indexOf(s)*100+this.ti+1;
    this.song=makeSong(s.genre,seed); this.step=0; this.t0=this.ctx.currentTime+0.08; this.nextT=this.t0;
    this.dly.delayTime.value=60/this.song.bpm*0.75;
    this.timer=setInterval(()=>this._tick(),25); this._tick();
  }
  _tick(){
    const C=this.ctx, S=this.song; if(!S)return;
    const sp=60/S.bpm/4;
    if(this.nextT<C.currentTime-0.25){const miss=Math.ceil((C.currentTime-this.nextT)/sp);this.step+=miss;this.nextT+=miss*sp} // onglet ralenti : on saute les pas en retard plutôt que de les jouer tous d'un coup
    while(this.nextT<C.currentTime+1.0){
      const bar=Math.floor(this.step/16);
      if(bar>=S.bars){this.next();return}                       // fin du morceau : le suivant de la playlist
      const s16=this.step%16, t=this.nextT+(s16%2?S.swing*sp*2:0);
      this._play(S,bar,s16,t,sp);
      this.step++; this.nextT+=sp;
    }
  }
  // ---- instruments ----
  _env(g,t,a,peak,dec){g.gain.setValueAtTime(0.0001,t);g.gain.linearRampToValueAtTime(peak,t+a);g.gain.exponentialRampToValueAtTime(0.0001,t+a+dec)}
  _kick(t,v){const C=this.ctx,o=C.createOscillator(),g=C.createGain();o.frequency.setValueAtTime(160,t);o.frequency.exponentialRampToValueAtTime(42,t+0.12);
    this._env(g,t,0.003,v,0.38);o.connect(g);g.connect(this.bus);o.start(t);o.stop(t+0.45)}
  _noise(t,v,type,f,q,dec,dest=this.bus){const C=this.ctx,n=C.createBufferSource(),fl=C.createBiquadFilter(),g=C.createGain();n.buffer=this.noiseBuf;n.loop=true;
    fl.type=type;fl.frequency.value=f;fl.Q.value=q;this._env(g,t,0.002,v,dec);n.connect(fl);fl.connect(g);g.connect(dest);n.start(t,Math.random()*0.5);n.stop(t+dec+0.05)}
  _snare(t,v,soft){this._noise(t,v*(soft?0.45:0.6),'bandpass',soft?2400:1800,0.8,soft?0.12:0.2);
    const C=this.ctx,o=C.createOscillator(),g=C.createGain();o.type='triangle';o.frequency.setValueAtTime(200,t);o.frequency.exponentialRampToValueAtTime(140,t+0.08);this._env(g,t,0.002,v*0.35,0.1);o.connect(g);g.connect(this.bus);o.start(t);o.stop(t+0.15)}
  _hat(t,v,open){this._noise(t,v*0.3,'highpass',7500,0.7,open?0.22:0.045)}
  _tone(t,m,dur,wave,v,cut,q=1,dest=this.bus,env){const C=this.ctx,o=C.createOscillator(),f=C.createBiquadFilter(),g=C.createGain();
    o.type=wave;o.frequency.setValueAtTime(hz(m),t);f.type='lowpass';f.Q.value=q;
    if(env){f.frequency.setValueAtTime(cut*env,t);f.frequency.exponentialRampToValueAtTime(cut,t+Math.min(dur,0.25))}else f.frequency.value=cut;
    g.gain.setValueAtTime(0.0001,t);g.gain.linearRampToValueAtTime(v,t+0.006);g.gain.setValueAtTime(v,t+dur*0.7);g.gain.exponentialRampToValueAtTime(0.0001,t+dur+0.04);
    o.connect(f);f.connect(g);g.connect(dest);o.start(t);o.stop(t+dur+0.08);return o}
  _pad(t,ms,dur,v,cut){const C=this.ctx,f=C.createBiquadFilter(),g=C.createGain();f.type='lowpass';f.frequency.value=cut;
    g.gain.setValueAtTime(0.0001,t);g.gain.linearRampToValueAtTime(v,t+Math.min(0.4,dur*0.3));g.gain.setValueAtTime(v,t+dur*0.8);g.gain.linearRampToValueAtTime(0.0001,t+dur);
    f.connect(g);g.connect(this.bus);
    for(const m of ms)for(const det of [-7,7]){const o=C.createOscillator();o.type='sawtooth';o.frequency.value=hz(m);o.detune.value=det;o.connect(f);o.start(t);o.stop(t+dur+0.05)}}
  _play(S,bar,s,t,sp){
    const G=S.G, blk=S.plan[Math.floor(bar/8)]||'a', P=PLAN[blk], R=S.R, last=bar%8===7, fill=last&&s>=12;
    const ch=S.prog[bar%4];                                       // degré de l'accord de la mesure
    const chord=[S.deg(ch,1),S.deg(ch+2,1),S.deg(ch+4,1)].concat(S.genre==='lofi'?[S.deg(ch+6,1)]:[]);
    // batterie
    if(P.k&&S.kick[s]&&!(blk==='o'&&bar>=S.bars-2))this._kick(t,0.9*S.kick[s]);
    if(P.k&&S.genre==='techno'&&s===14&&bar%4===3)this._kick(t,0.5);
    if(P.s&&S.snare[s])this._snare(t,S.genre==='lofi'?0.55:0.8,S.genre==='lofi');
    if(P.s&&S.genre==='funk'&&S.snare[s]===0&&s%4===3&&R()<0.25)this._snare(t,0.3,true);
    if(fill&&P.s&&S.genre!=='lofi')this._snare(t,0.35+0.1*(s-12),false);
    if(P.h){if(S.hat[s])this._hat(t,1,true); if(S.chh[s])this._hat(t,S.chh[s]*(S.genre==='lofi'?0.7:1),false)}
    if(S.genre==='lofi'&&s===0)this._noise(t,0.03,'bandpass',3000,0.4,60/S.bpm*4);   // craquement de vinyle
    // basse
    if(P.b){const r=S.deg(ch,0);
      if(G.bass==='octave'&&s%2===1)this._tone(t,r+(s%4===3?12:0),sp*0.9,G.bassWave,0.32,900,4,this.bus,3);
      if(G.bass==='slap'){const hit=[1,0,0,1,0,0,1,0,0,0,1,0,1,0,1,0][s];if(hit)this._tone(t,r+(s===6||s===14?12:0)+(s===12?7:0),sp*1.6,G.bassWave,0.3,1400,3,this.bus,2.5)}
      if(G.bass==='acid'){const a=S.acidSteps[s];if(a.on){const m=S.root+a.d+(a.up?12:0);const cut=380+300*Math.sin(bar/8*Math.PI*2/4+s/16)+(a.acc?500:0);
        this._tone(t,m,sp*(a.slide?1.9:0.8),G.bassWave,a.acc?0.3:0.22,Math.max(180,cut),14,this.bus,4)}
        if(s%4===2)this._tone(t,S.root-12,sp*1.5,'sine',0.25,200)}
      if(G.bass==='roots'&&(s===0||s===10||(s===7&&R()<0.4)))this._tone(t,r+(s===10?7:0),sp*(s===0?6:3),G.bassWave,0.42,600)}
    // nappe / accords
    if(P.p&&G.pad&&s===0)this._pad(t,chord,sp*16,S.genre==='lofi'?0.05:0.045,S.genre==='lofi'?1100:1800);
    if(P.p&&S.genre==='lofi'&&(s===0||s===6||s===10))for(const m of chord)this._tone(t+Math.random()*0.02,m+12,sp*3,'triangle',0.05,2200);
    if(P.b&&G.lead==='stabs'&&[2,6,11,14].includes(s)&&(s!==11||bar%2))for(const m of chord)this._tone(t,m+12,sp*0.6,'sawtooth',0.05,2600,1,this.bus,1.5);
    // lead
    if(P.l){
      const mot=(bar%8<4?S.A:S.B), d=mot[s];
      if(G.lead==='arp'){const m=chord[(s+(bar%2?1:0))%3]+12;if(s%2===0||d!==-99)this._tone(t,m+(s%4===2?12:0),sp*0.85,'square',0.07,3200,1,this.dly);
        this._tone(t,m,sp*0.8,'square',0.06,3000)}
      else if(d!==-99){const m=S.deg(ch+d,2), dur=sp*(G.lead==='keys'?2.5:G.lead==='blips'?0.5:1.4);
        if(G.lead==='blips'){if(s%3===0)this._tone(t,S.deg(d,3),dur,'square',0.05,4000,2,this.dly)}
        else{this._tone(t,m,dur,G.leadWave,G.lead==='keys'?0.09:0.08,G.lead==='keys'?2400:3500,1);this._tone(t,m,dur,G.leadWave,0.04,3000,1,this.dly)}}
    }
  }
}
