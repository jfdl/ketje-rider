// Ketje Rider — Pralinette, le poney ailé (modèle, animation et déplacement). Licence MIT.
// Couleurs et réglages : clé "poney" du skin.json (voir SKINS.md).
import * as THREE from 'three';

// Tube effilé (mèche de crinière, queue) : rayon r0 au départ, r1 au bout.
function meche(points, r0, r1, mat, seg = 24) {
  const c = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
  const R = 8, g = new THREE.TubeGeometry(c, seg, 1, R, false), P = g.attributes.position;
  for (let i = 0; i <= seg; i++) {
    const t = i / seg, ctr = c.getPointAt(t), r = r0 + (r1 - r0) * t * t * (3 - 2 * t);
    for (let j = 0; j <= R; j++) {
      const k = i * (R + 1) + j;
      P.setXYZ(k, ctr.x + (P.getX(k) - ctr.x) * r, ctr.y + (P.getY(k) - ctr.y) * r, ctr.z + (P.getZ(k) - ctr.z) * r);
    }
  }
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat); m.castShadow = true; return m;
}

// Marque sur la croupe : une gaufre de Bruxelles et deux étincelles.
function texMarque(P) {
  const S = 256, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const x = cv.getContext('2d');
  x.translate(S / 2, S / 2); x.rotate(-0.25);
  const w = 120, h = 150, r = 22;
  x.fillStyle = P.marque; x.strokeStyle = P.marqueTrait; x.lineWidth = 9;
  x.beginPath(); x.roundRect(-w / 2, -h / 2, w, h, r); x.fill(); x.stroke();
  x.lineWidth = 7;
  for (let i = 1; i < 4; i++) { const a = -w / 2 + i * w / 4; x.beginPath(); x.moveTo(a, -h / 2 + 6); x.lineTo(a, h / 2 - 6); x.stroke(); }
  for (let i = 1; i < 5; i++) { const b = -h / 2 + i * h / 5; x.beginPath(); x.moveTo(-w / 2 + 6, b); x.lineTo(w / 2 - 6, b); x.stroke(); }
  x.setTransform(1, 0, 0, 1, 0, 0);
  const etoile = (cx, cy, R) => {
    x.fillStyle = P.etincelle; x.beginPath();
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, q = i % 2 ? R * 0.32 : R; x.lineTo(cx + Math.sin(a) * q, cy - Math.cos(a) * q); }
    x.closePath(); x.fill();
  };
  etoile(206, 52, 40); etoile(46, 214, 28);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

export function creePoney(P) {
  const g = new THREE.Group(), corps = new THREE.Group(); g.add(corps);
  const std = (c, r = 0.55) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: 0 });
  const robe = std(P.robe, 0.42), crin = std(P.criniere, 0.38), crin2 = std(P.criniereClair, 0.38),
    sabot = std(P.sabots, 0.35), aile = std(P.ailes, 0.5), interieur = std(P.oreilles, 0.6);
  const put = (par, geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; par.add(m); return m; };

  // corps (avant = +z, comme la voiture)
  const tronc = put(corps, new THREE.CapsuleGeometry(0.42, 0.85, 8, 20), robe, 0, 1.08, -0.05);
  tronc.rotation.x = Math.PI / 2; tronc.scale.set(0.9, 1, 1);
  put(corps, new THREE.SphereGeometry(0.43, 20, 14), robe, 0, 1.12, 0.42).scale.set(0.88, 1, 0.9);
  put(corps, new THREE.SphereGeometry(0.44, 20, 14), robe, 0, 1.12, -0.5).scale.set(0.95, 1, 0.9);

  // marque sur les deux flancs de la croupe : bout de cylindre collé à la robe
  const tex = texMarque(P), mm = new THREE.MeshStandardMaterial({ map: tex, transparent: true, alphaTest: 0.3, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2 });
  for (const s of [1, -1]) {
    const geo = new THREE.CylinderGeometry(0.432, 0.432, 0.46, 16, 1, true, Math.PI / 2 - 0.55, 1.1);
    const m = new THREE.Mesh(geo, mm); m.rotation.x = Math.PI / 2; m.position.set(0, 1.1, -0.48);
    m.scale.set(s * 0.97, 1, 1.02); // le miroir (x < 0) est géré par three.js
    corps.add(m);
  }

  // cou et tête (gros yeux, façon jouet)
  const cou = new THREE.Group(); cou.position.set(0, 1.3, 0.55); corps.add(cou);
  put(cou, new THREE.CylinderGeometry(0.2, 0.27, 0.62, 14), robe, 0, 0.24, 0.1).rotation.x = 0.42;
  const tete = new THREE.Group(); tete.position.set(0, 0.6, 0.28); cou.add(tete);
  put(tete, new THREE.SphereGeometry(0.4, 22, 16), robe, 0, 0, 0).scale.set(0.92, 0.95, 1);
  put(tete, new THREE.SphereGeometry(0.27, 20, 14), robe, 0, -0.14, 0.33).scale.set(0.95, 0.82, 1);
  const narine = std(P.sabots, 0.7);
  for (const s of [1, -1]) put(tete, new THREE.SphereGeometry(0.03, 8, 6), narine, s * 0.1, -0.12, 0.58);
  const bouche = put(tete, new THREE.TorusGeometry(0.08, 0.012, 6, 16, Math.PI * 0.8), narine, 0, -0.25, 0.53);
  bouche.rotation.set(0.25, 0, Math.PI * 1.1);
  const blanc = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.2 }),
    iris = new THREE.MeshStandardMaterial({ color: P.yeux, roughness: 0.25 }),
    noir = new THREE.MeshStandardMaterial({ color: '#1a1420', roughness: 0.2 }),
    brille = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const yeux = [];
  for (const s of [1, -1]) {
    const o = new THREE.Group(); o.position.set(s * 0.25, 0.06, 0.24); o.rotation.y = s * 0.62; tete.add(o);
    put(o, new THREE.SphereGeometry(0.13, 18, 14), blanc, 0, 0, 0).scale.set(1, 1.25, 0.55);
    put(o, new THREE.SphereGeometry(0.09, 16, 12), iris, 0, -0.01, 0.045).scale.set(1, 1.2, 0.5);
    put(o, new THREE.SphereGeometry(0.05, 12, 10), noir, 0, -0.01, 0.075).scale.set(1, 1.2, 0.5);
    put(o, new THREE.SphereGeometry(0.022, 8, 6), brille, s * -0.03, 0.04, 0.095);
    const cil = put(o, new THREE.TorusGeometry(0.12, 0.012, 4, 12, Math.PI * 0.7), noir, 0, 0.02, 0.05);
    cil.rotation.z = Math.PI * 0.15; cil.scale.set(1, 1.3, 1);
    yeux.push(o);
  }
  for (const s of [1, -1]) {
    const o = new THREE.Group(); o.position.set(s * 0.2, 0.34, -0.05); o.rotation.set(-0.15, 0, -s * 0.3); tete.add(o);
    put(o, new THREE.ConeGeometry(0.09, 0.26, 10), robe, 0, 0.12, 0);
    put(o, new THREE.ConeGeometry(0.05, 0.18, 8), interieur, 0, 0.1, 0.04);
  }

  // crinière : mèches ondulées violettes, rabattues sur le côté droit, et une mèche sur le front
  const crins = new THREE.Group(); tete.add(crins);
  put(crins, new THREE.SphereGeometry(0.3, 16, 12), crin, 0.02, 0.24, -0.1).scale.set(1.05, 0.7, 1.1);
  crins.add(meche([[0, 0.36, 0.05], [0.12, 0.33, 0.28], [0.26, 0.16, 0.36], [0.3, -0.02, 0.3], [0.24, -0.08, 0.22]], 0.12, 0.03, crin2));
  crins.add(meche([[-0.05, 0.36, 0.02], [-0.18, 0.3, 0.22], [-0.3, 0.12, 0.25], [-0.27, 0.0, 0.18]], 0.09, 0.025, crin));
  const nuque = new THREE.Group(); cou.add(nuque);
  // arête sur le dessus du cou (visible des deux côtés), puis les mèches qui tombent à droite
  nuque.add(meche([[0, 0.78, 0.12], [0, 0.6, -0.04], [0, 0.38, -0.16], [0, 0.15, -0.27], [0, 0.04, -0.32]], 0.13, 0.1, crin));
  for (let i = 0; i < 3; i++) {
    const y = 0.74 - i * 0.2, z = 0.08 - i * 0.12, l = 0.34 + i * 0.04, m = i % 2 ? crin2 : crin;
    nuque.add(meche([[0.03, y, z - 0.04], [0.2, y - 0.02, z - 0.1], [0.28, y - l * 0.45, z - 0.04], [0.24, y - l * 0.8, z - 0.1], [0.3, y - l, z - 0.06], [0.34, y - l * 0.88, z]], 0.12, 0.03, m));
  }

  // queue : grande boucle ondulée qui finit en crochet
  const queue = new THREE.Group(); queue.position.set(0, 1.28, -0.88); corps.add(queue);
  queue.add(meche([[0, 0, 0], [0, 0.05, -0.25], [0.02, -0.15, -0.5], [-0.05, -0.5, -0.6], [0.04, -0.85, -0.55], [0, -1.05, -0.72], [0.02, -0.98, -0.92], [0.02, -0.84, -0.9]], 0.15, 0.04, crin, 40));
  queue.add(meche([[0.05, 0, 0], [0.12, -0.05, -0.28], [0.14, -0.35, -0.48], [0.1, -0.65, -0.48], [0.16, -0.86, -0.42]], 0.09, 0.025, crin2, 28));

  // ailes : plumes en éventail, sur des pivots aux épaules
  const ailes = [];
  for (const s of [1, -1]) {
    const pv = new THREE.Group(); pv.position.set(s * 0.32, 1.42, 0.2); pv.scale.x = s; corps.add(pv);
    const base = put(pv, new THREE.SphereGeometry(0.16, 12, 10), aile, 0.08, 0, 0); base.scale.set(1.2, 0.6, 1);
    [[0.78, 0.1], [0.68, -0.15], [0.56, -0.4], [0.44, -0.65]].forEach(([l, a], k) => {
      const p = put(pv, new THREE.SphereGeometry(0.5, 14, 8), aile, 0, 0, 0);
      p.scale.set(l, 0.05, 0.13); p.rotation.y = a; p.position.set(Math.cos(a) * l * 0.9 + 0.08, 0.02 - k * 0.012, -Math.sin(a) * l * 0.9);
    });
    ailes.push(pv);
  }

  // pattes : pivot à l'épaule / à la hanche, sabot en bas
  const pattes = [];
  for (const [x, z, av] of [[0.2, 0.42, 1], [-0.2, 0.42, 1], [0.2, -0.52, 0], [-0.2, -0.52, 0]]) {
    const pv = new THREE.Group(); pv.position.set(x, 1.0, z); corps.add(pv);
    put(pv, new THREE.CylinderGeometry(0.13, 0.1, 0.45, 12), robe, 0, -0.16, 0);
    const bas = new THREE.Group(); bas.position.y = -0.42; pv.add(bas);
    put(bas, new THREE.SphereGeometry(0.105, 12, 8), robe, 0, 0, 0);
    put(bas, new THREE.CylinderGeometry(0.095, 0.1, 0.48, 12), robe, 0, -0.22, 0);
    put(bas, new THREE.CylinderGeometry(0.12, 0.13, 0.12, 14), sabot, 0, -0.5, 0.01);
    pattes.push({ pv, bas, av });
  }

  g.userData = { corps, cou, tete, queue, nuque, ailes, pattes, ph: 0, flap: 0, t: 0, ouv: 0 };
  return g;
}

// Pas de simulation : s = {x,z,y,h,v,vy}, k = touches, P = skin.poney, col(x,z,y,rayon) = pushOut du moteur.
export function stepPoney(s, dt, k, P, col, borne) {
  const fwd = (k.up ? 1 : 0) - (k.down ? 1 : 0), turn = (k.left ? 1 : 0) - (k.right ? 1 : 0),
    lift = (k.brake || k.rise ? 1 : 0) - (k.sink ? 1 : 0), air = s.y > 0.02;
  const vise = air ? (fwd > 0 ? P.vitesseVol : fwd < 0 ? 3 : P.vitesseVol * 0.55) : (fwd > 0 ? P.vitesseGalop : fwd < 0 ? -2.5 : 0);
  const acc = Math.abs(vise) > Math.abs(s.v) ? 7 : 10;
  s.v += Math.max(-acc * dt, Math.min(acc * dt, vise - s.v));
  s.h += turn * (air ? 1.3 : 2.2 / (1 + Math.abs(s.v) * 0.05)) * dt;
  // ailes : on bat des ailes pour monter, on plane doucement sinon
  let vv = lift > 0 ? P.montee : lift < 0 ? -9 : (air ? -P.plane : 0);
  if (s.y >= P.plafond && vv > 0) vv = 0;
  s.vy += (vv - s.vy) * Math.min(1, dt * 3);
  s.y = Math.max(0, Math.min(P.plafond + 1, s.y + s.vy * dt));
  if (s.y === 0 && s.vy < 0) s.vy = 0;
  const fx = Math.sin(s.h), fz = Math.cos(s.h);
  let x = s.x + fx * s.v * dt, z = s.z + fz * s.v * dt;
  const r = col(x, z, s.y + 0.3, 0.9);
  if (r.hit) { x = r.px; z = r.pz; const L = Math.hypot(r.nx, r.nz) || 1; if ((fx * r.nx + fz * r.nz) / L * Math.sign(s.v) < -0.3) s.v *= 0.5; }
  s.x = Math.max(borne[0], Math.min(borne[1], x)); s.z = Math.max(borne[2], Math.min(borne[3], z));
  return { fwd, turn, lift, air: s.y > 0.02 };
}

// Animation : galop au sol, pattes repliées et battements d'ailes en vol.
export function animePoney(g, s, dt, e) {
  const u = g.userData, air = e.air, vit = Math.abs(s.v);
  u.t += dt;
  const amp = air ? 0 : Math.min(1, vit / 5);
  u.ph += dt * (air ? 0 : 3 + vit * 0.85) * Math.sign(s.v || 1);
  const sur = (a, b) => a + (b - a) * Math.min(1, dt * 8);
  for (const p of u.pattes) {
    // galop : les deux avant ensemble, les deux arrière en décalé (un peu décalés entre gauche et droite)
    const d = (p.av ? 0 : Math.PI * 0.9) + (p.pv.position.x > 0 ? 0.35 : 0), sn = Math.sin(u.ph + d);
    const cible = air ? (p.av ? -1.0 : 0.9) : sn * 0.75 * amp;
    const genou = air ? (p.av ? 1.4 : -0.6) : (p.av ? Math.max(0, -Math.cos(u.ph + d)) * 1.2 * amp : -Math.max(0, Math.cos(u.ph + d)) * 0.7 * amp);
    p.pv.rotation.x = sur(p.pv.rotation.x, cible); p.bas.rotation.x = sur(p.bas.rotation.x, genou);
  }
  const bond = air ? 0 : Math.abs(Math.sin(u.ph)) * 0.12 * amp;
  u.corps.position.y = sur(u.corps.position.y, bond + (air ? Math.sin(u.t * 2) * 0.05 : 0));
  u.corps.rotation.x = sur(u.corps.rotation.x, air ? -Math.max(-0.35, Math.min(0.35, s.vy * 0.05)) : Math.cos(u.ph) * 0.06 * amp);
  u.cou.rotation.x = sur(u.cou.rotation.x, air ? 0.12 : Math.sin(u.ph + 0.8) * 0.1 * amp - 0.04);
  u.queue.rotation.x = sur(u.queue.rotation.x, air ? 0.75 : 0.35 * amp + Math.sin(u.t * 1.3) * 0.06);
  u.queue.rotation.y = Math.sin(u.t * (air ? 6 : 2.2)) * (air ? 0.25 : 0.15);
  u.nuque.rotation.z = Math.sin(u.t * 3 + 1) * 0.05 + (air ? 0.12 : 0.05 * amp);
  // ailes : repliées au sol (petit frémissement), grandes ouvertes en vol
  u.ouv = sur(u.ouv, air || e.lift > 0 ? 1 : 0);
  const rythme = e.lift > 0 ? 14 : air ? 4 : 0, ampA = e.lift > 0 ? 0.75 : air ? 0.22 : 0;
  u.flap += dt * rythme;
  const frem = air ? 0 : Math.sin(u.t * 9) * 0.04 * Math.min(1, vit / 6);
  u.ailes.forEach((w, i) => { const sd = i ? -1 : 1;
    w.rotation.y = sd * (1 - u.ouv) * 1.5;
    w.rotation.z = sd * ((1 - u.ouv) * -0.12 + u.ouv * (0.15 + Math.sin(u.flap) * ampA) + frem);
  });
  // en vol : le poney penche dans les virages
  g.rotation.set(0, s.h, 0); if (air) g.rotateZ(-e.turn * 0.25);
  g.position.set(s.x, s.y, s.z);
}
