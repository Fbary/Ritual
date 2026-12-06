// Ritual — modelli a cubi (umanoidi, slime), player, pool dei nemici, sweep
// (script classico: condivide lo scope globale con gli altri file di src/, caricati in ordine da index.html)

// ---------- personaggi (umanoidi a cubi) ----------
function limb(w, h, d, mat, y) {
  const pivot = new THREE.Object3D();
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.y = -h / 2; m.castShadow = true;
  pivot.add(m); pivot.position.y = y;
  return pivot;
}
const HEAD_Y = 1.82;
function makeHumanoid(c) {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const shirt = lam(c.shirt), pants = lam(c.pants), skin = lam(c.skin), dark = lam(c.dark);
  const box = (w, h, d, mat, x, y, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z); m.castShadow = true; body.add(m); return m;
  };
  box(0.62, 0.72, 0.36, shirt, 0, 1.2, 0);
  const head = new THREE.Group(); head.position.y = HEAD_Y; body.add(head);
  const hbox = (w, h, d, mat, x, y, z) => { const m = box(w, h, d, mat, x, y - HEAD_Y, z); head.add(m); return m; };
  hbox(0.46, 0.46, 0.46, skin, 0, 1.82, 0);
  if (c.hair) {                                    // capelli: calotta + nuca
    const hair = lam(c.hair);
    hbox(0.5, 0.14, 0.5, hair, 0, 2.08, -0.01);
    hbox(0.5, 0.3, 0.1, hair, 0, 1.9, -0.22);
  }
  if (c.hood) {                                    // cappuccio da brigante: lascia scoperto solo il volto
    const hood = lam(c.hood);
    box(0.56, 0.14, 0.56, hood, 0, 2.11, -0.01);      // calotta
    box(0.07, 0.52, 0.54, hood, -0.265, 1.86, -0.01); // lati
    box(0.07, 0.52, 0.54, hood, 0.265, 1.86, -0.01);
    box(0.56, 0.56, 0.08, hood, 0, 1.86, -0.27);      // nuca
    box(0.56, 0.09, 0.07, hood, 0, 2.02, 0.255);      // bordo sulla fronte
    box(0.72, 0.12, 0.46, hood, 0, 1.6, 0);           // mantellina sulle spalle
    const tip = box(0.2, 0.2, 0.26, hood, 0, 2.02, -0.36); // punta che ricade dietro
    tip.rotation.x = 0.5;
  }
  const extraMats = [];
  if (c.helm) {                                    // elmo che copre tutta la testa, visiera a T, pennacchio
    const helm = lam(c.helm), slit = lam(0x1b1f24), plume = lam(c.plume);
    extraMats.push(helm);
    box(0.54, 0.54, 0.54, helm, 0, 1.84, 0);
    box(0.36, 0.06, 0.02, slit, 0, 1.88, 0.275);
    box(0.06, 0.2, 0.02, slit, 0, 1.78, 0.275);
    box(0.58, 0.07, 0.58, helm, 0, 1.6, 0);          // gorgiera
    box(0.09, 0.24, 0.46, plume, 0, 2.22, -0.02);    // pennacchio
    box(0.09, 0.18, 0.22, plume, 0, 2.12, -0.3);
  }
  const eyeL = hbox(0.07, 0.09, 0.02, dark, -0.1, 1.84, 0.235);
  const eyeR = hbox(0.07, 0.09, 0.02, dark, 0.1, 1.84, 0.235);
  const eyesX = [-0.1, 0.1].map(x => {             // occhi da morto: due X (nascoste finché è vivo)
    const xg = new THREE.Group(); xg.position.set(x, 1.84 - HEAD_Y, 0.236); xg.visible = false; head.add(xg);
    for (const r of [0.785, -0.785]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.032, 0.02), dark); b.rotation.z = r; xg.add(b); }
    return xg;
  });
  const legL = limb(0.24, 0.84, 0.26, pants, 0.84); legL.position.x = -0.16; body.add(legL);
  const legR = limb(0.24, 0.84, 0.26, pants, 0.84); legR.position.x = 0.16; body.add(legR);
  const armL = limb(0.18, 0.66, 0.2, shirt, 1.52); armL.position.x = -0.42; body.add(armL);
  const armR = limb(0.18, 0.66, 0.2, shirt, 1.52); armR.position.x = 0.42; body.add(armR);
  armR.rotation.order = 'YXZ';
  if (c.bow) {
    // arco sempre in mano (sinistra): flettenti verso l'avanti, corda dietro. bow.rotation.x = "polso"
    const bow = new THREE.Group(); bow.position.y = -0.6; armL.add(bow);
    const wood = lam(0x8a5228), dk = lam(0x4a2c16), str = lam(0xf1ead8);
    const bp = (w, h, d, mat, y, z, rx, parent) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(0, y, z); m.rotation.x = rx || 0; m.castShadow = true; (parent || bow).add(m); return m;
    };
    bp(0.12, 0.24, 0.13, dk, 0, 0.02);                                        // impugnatura
    bp(0.11, 0.4, 0.11, wood, 0.28, -0.04, -0.3); bp(0.11, 0.4, 0.11, wood, -0.28, -0.04, 0.3);   // flettenti
    bp(0.09, 0.24, 0.09, wood, 0.56, -0.18, -0.75); bp(0.09, 0.24, 0.09, wood, -0.56, -0.18, 0.75); // punte
    bp(0.025, 1.3, 0.025, str, 0, -0.25);                                     // corda
    // freccia incoccata: visibile solo in mira (lungo l'asse z dell'arco = avanti quando è alzato)
    const nock = new THREE.Group(); bow.add(nock); nock.visible = false;
    const nockMat = lam(0x7a4a26);   // stesso legno scuro delle frecce in volo
    bp(0.045, 0.045, 1.0, nockMat, 0, 0.22, 0, nock);
    const ntip = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.24, 8), lam(0xb7c2cb));   // punta conica anche sulla freccia incoccata
    ntip.rotation.x = Math.PI / 2; ntip.position.set(0, 0, 0.84); nock.add(ntip);
    bp(0.02, 0.16, 0.2, lam(0xe8e8e8), 0, -0.18, 0, nock);
    bow.scale.setScalar(1.45);                 // arco ingombrante: si legge a colpo d'occhio
    // faretra sulla schiena, in diagonale, con le penne delle frecce che spuntano
    const quiver = new THREE.Group(); quiver.position.set(0.1, 1.28, -0.3); quiver.rotation.z = -0.4; body.add(quiver);
    bp(0.26, 0.78, 0.2, wood, 0, 0, 0, quiver);
    bp(0.3, 0.08, 0.24, dk, 0, 0.36, 0, quiver);              // bordo
    bp(0.3, 0.06, 0.24, dk, 0, -0.2, 0, quiver);              // fascia
    const feather = lam(0xe8e8e8);
    for (const [x, z, h] of [[-0.06, 0.03, 0.2], [0.05, -0.03, 0.26], [0.0, 0.05, 0.16]]) bp(0.05, h, 0.05, feather, 0, 0.4 + h / 2, z, quiver).position.x = x;
    g.scale.setScalar(1.35);
    scene.add(g);
    return {g, body, head, legL, legR, armL, armR, bow, nock, nockMat, eyes: [eyeL, eyeR], eyesX, mats: [shirt, pants, skin, dark, ...extraMats]};
  }
  // spada nella mano: la lama prosegue l'asse del braccio, il "polso" (sword.rotation.x) la inclina avanti
  const sword = new THREE.Group(); sword.position.y = -0.6; armR.add(sword);
  const part = (w, h, d, mat, y) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.y = y; m.castShadow = true; sword.add(m); return m;
  };
  const gold = lam(c.guard), grip = lam(0x3a2a1e);
  const bladeMat = lam(c.blade), fullerMat = lam(c.fuller);
  part(0.1, 0.08, 0.1, gold, 0.07);          // pomolo
  part(0.07, 0.24, 0.07, grip, -0.06);       // impugnatura
  part(0.42, 0.07, 0.12, gold, -0.21);       // guardia
  part(0.13, 0.92, 0.04, bladeMat, -0.7);    // lama
  part(0.07, 0.12, 0.035, bladeMat, -1.2);   // punta
  part(0.03, 0.86, 0.05, fullerMat, -0.69);  // sguscio
  g.scale.setScalar(1.35);
  scene.add(g);
  return {g, body, head, legL, legR, armL, armR, sword, bladeMat, fullerMat, eyes: [eyeL, eyeR], eyesX, mats: [shirt, pants, skin, dark, ...extraMats]};
}
function makeEntity(model) {
  return {m: model, pos: new THREE.Vector3(), vel: new THREE.Vector3(), yaw: 0, walk: 0,
          st: 'ground', tFall: 0, spin: new THREE.Vector3(), flash: 0, hitId: -1, pop: 1,
          atkT: -1, stun: 0};
}
// slime: blob azzurro denso e informe. Gli arti "finti" (Object3D vuoti) tengono compatibile il codice comune
const SLIME_COLOR = 0x46b4e6, SLIME_EYE = 0x0d2733;
const gooMat = new THREE.MeshLambertMaterial({color: 0x3fa6db, flatShading: true});
function makeSlime() {
  const g = new THREE.Group(), body = new THREE.Group(), jel = new THREE.Group(); g.add(body); body.add(jel);
  const mat = new THREE.MeshLambertMaterial({color: SLIME_COLOR, flatShading: true});
  // cupola morbida: base larga e piatta, nessuna punta; solo un'ondulazione leggera per l'aspetto "informe"
  const geo = new THREE.IcosahedronGeometry(0.62, 2);
  const pos = geo.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const n = 1 + 0.045 * Math.sin(v.x * 6.1 + v.z * 2.7) + 0.035 * Math.cos(v.z * 5.3 - v.x * 1.9);
    v.x *= n * 1.12; v.z *= n * 1.12;
    v.y = v.y < 0 ? v.y * 0.3 : v.y * 0.92 * n;
    v.y += 0.2;
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  const blob = new THREE.Mesh(geo, mat); blob.castShadow = true; jel.add(blob);
  const bump = new THREE.Mesh(new THREE.IcosahedronGeometry(0.2, 1), mat); bump.scale.y = 0.7; bump.position.set(0.3, 0.68, -0.2); jel.add(bump);
  const drip = new THREE.Mesh(new THREE.IcosahedronGeometry(0.15, 1), mat); drip.scale.y = 0.6; drip.position.set(-0.6, 0.06, 0.12); jel.add(drip);
  // occhi grandi sulla parte alta del lato rivolto alla camera, sporgenti: sempre visibili dalla 3/4
  const eyeMat = new THREE.MeshLambertMaterial({color: SLIME_EYE});
  const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.2, 0.08), eyeMat);
  eyeL.position.set(-0.18, 0.62, 0.5); eyeL.rotation.x = -0.55; jel.add(eyeL);
  const eyeR = eyeL.clone(); eyeR.position.x = 0.18; jel.add(eyeR);
  const d = () => new THREE.Object3D();
  g.scale.setScalar(1.35); scene.add(g);
  return {g, body, jel, eyeMat, eyes: [eyeL, eyeR], head: d(), legL: d(), legR: d(), armL: d(), armR: d(), sword: d(), mats: [mat]};   // occhi fuori da mats: il flash da colpo non copre il lampeggio
}
// player: colori neutri. Grammatica della spada: azzurra = pronta, bianca = in ricarica
const P = makeEntity(makeHumanoid({shirt: 0x8b9199, pants: 0x1b1c1f, skin: 0xf3b9a6, dark: 0x1b1c1f, hair: 0x15161a,
                                   guard: 0xd9a441, blade: 0x3db5ff, fuller: 0x1f86d1}));
// scudo del player (raccolto da un Knight): tenuto davanti come il Knight, para i colpi frontali
const P_SHIELD_MAX = 3;
P.shieldHp = 0; P.shFlash = 0;
P.shieldMat = new THREE.MeshLambertMaterial({color: 0x6cbcf0, flatShading: true});
P.shieldG = makeShield(P.shieldMat); P.shieldG.position.set(-0.08, 1.3, 0.52); P.shieldG.rotation.x = -0.45;
P.shieldG.visible = false; P.m.body.add(P.shieldG);
const BLADE_READY = new THREE.Color(0x3db5ff), BLADE_COOL = new THREE.Color(0xe4ebf0);
const FULLER_READY = new THREE.Color(0x1f86d1), FULLER_COOL = new THREE.Color(0xb9c4cc);
let bladeReady = true, bladePop = 0;
function setBlade(ready) {
  bladeReady = ready;
  P.m.bladeMat.color.copy(ready ? BLADE_READY : BLADE_COOL);
  P.m.fullerMat.color.copy(ready ? FULLER_READY : FULLER_COOL);
  if (ready) bladePop = 0.25;
}
// nemico archetipo Fighter (brigante): gambe verde scuro, busto verde chiaro, cappuccio verde, spada bianca
const enemies = [];
const starGeo = new THREE.OctahedronGeometry(0.16, 0), starMat = new THREE.MeshBasicMaterial({color: 0xffd23a});
function getEnemy(type) {   // riusa un nemico inattivo dello stesso tipo, altrimenti ne crea uno nuovo
  let e = enemies.find(x => !x.active && x.type === type);
  if (!e && type === 'knight') {
    // Knight: armatura argentata, elmo chiuso con pennacchio azzurro, spada e grande scudo azzurrino
    e = makeEntity(makeHumanoid({shirt: 0xb8c0c8, pants: 0x6e7781, skin: 0xd6dde3, dark: 0x2a3038, helm: 0xc9d0d7, plume: 0x4fb8ff,
                                 guard: 0x9aa4ad, blade: 0xeef2f5, fuller: 0xc3ccd3}));
    e.type = 'knight';
    e.sweep = makeSweep(0xffffff);
    // scudo agganciato al busto, sempre davanti
    e.shieldMat = lam(SHIELD_COLOR);
    const sg = makeShield(e.shieldMat); sg.position.set(-0.08, 1.3, 0.52); e.m.body.add(sg);
    e.shieldG = sg;
    enemies.push(e);
  }
  if (!e && type === 'slime') {
    e = makeEntity(makeSlime());
    e.type = 'slime';
    e.sweep = makeSweep(0xffffff);
    enemies.push(e);
  }
  if (!e && type === 'archer') {
    // Archer: stessi colori del Fighter, senza cappuccio, capelli biondi, arco marrone
    e = makeEntity(makeHumanoid({shirt: 0x86c96a, pants: 0x2d5a2b, skin: 0xd6dde3, dark: 0x22302a, hair: 0xe8c45a, bow: true}));
    e.type = 'archer';
    e.sweep = makeSweep(0xffffff);
    // linea di mira a terra durante l'anticipation
    e.aim = new THREE.Group();
    const lm = new THREE.Mesh(new THREE.PlaneGeometry(0.18, AIM_LEN), new THREE.MeshBasicMaterial({color: 0xe0202c, transparent: true, opacity: 0, depthWrite: false}));
    lm.rotation.x = -Math.PI / 2; lm.position.set(0, 0.03, AIM_LEN / 2 + 0.8);
    e.aim.add(lm); e.aimMat = lm.material; e.aim.visible = false; scene.add(e.aim);
    enemies.push(e);
  }
  if (!e) {
    e = makeEntity(makeHumanoid({shirt: 0x86c96a, pants: 0x2d5a2b, skin: 0xd6dde3, dark: 0x22302a, hood: 0x4f8f3f,
                                 guard: 0x8d969e, blade: 0xeef2f5, fuller: 0xc3ccd3}));
    e.type = 'fighter';
    e.sweep = makeSweep(0xffffff);
    // stelline dello stordimento: girano sopra la testa
    e.stars = new THREE.Group(); e.stars.position.y = 2.45; e.stars.visible = false;
    for (let k = 0; k < 4; k++) {
      const st = new THREE.Mesh(starGeo, starMat), a = k / 4 * Math.PI * 2;
      st.position.set(Math.cos(a) * 0.55, (k % 2) * 0.12, Math.sin(a) * 0.55); e.stars.add(st);
    }
    e.m.body.add(e.stars);
    enemies.push(e);
  }
  return e;
}

// scudo a "goccia": sopra squadrato, sotto a punta (tavola azzurra su una sagoma di bordo più grande)
var shieldRim;   // var: makeShield serve già al player, prima di questa riga
function makeShield(mat) {
  shieldRim = shieldRim || lam(0x8d969e);
  const sg = new THREE.Group();
  const sp = (w, h, d, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), shieldRim); m.position.set(x, y, z); m.castShadow = true; sg.add(m); };
  const heater = (w, top, mid, tip) => {
    const sh = new THREE.Shape();
    sh.moveTo(-w, top); sh.lineTo(w, top); sh.lineTo(w, mid); sh.lineTo(0, tip); sh.lineTo(-w, mid); sh.closePath();
    return sh;
  };
  const plate = (shape, depth, m2, z) => {
    const g = new THREE.ExtrudeGeometry(shape, {depth, bevelEnabled: false}); g.translate(0, 0, -depth / 2);
    const m = new THREE.Mesh(g, m2); m.position.z = z; m.castShadow = true; sg.add(m);
  };
  plate(heater(0.5, 0.58, 0.02, -0.72), 0.08, shieldRim, -0.02);   // bordo
  plate(heater(0.43, 0.51, 0.02, -0.6), 0.08, mat, 0.02);         // tavola
  sp(0.22, 0.22, 0.08, 0, 0.12, 0.08);                            // umbone
  sp(0.07, 0.95, 0.03, 0, 0.0, 0.07); sp(0.62, 0.07, 0.03, 0, 0.3, 0.07);   // croce
  return sg;
}
// scia del fendente (feedback visivo), una per personaggio
function makeSweep(color, rs = 1, half = 60) {
  const g = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({color, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide});
  const mesh = new THREE.Mesh(new THREE.RingGeometry(0.9 * rs, 3.2 * rs, 24, 1, (-90 - half) * DEG, 2 * half * DEG), mat);
  mesh.rotation.x = -Math.PI / 2; mesh.position.y = 0.05;
  g.add(mesh); scene.add(g);
  return {g, mat};
}
P.sweep = makeSweep(0x3db5ff);
const WRATH_RANGE = 1.4, WRATH_ARC = 1.3;   // furia: fendente più ampio
P.sweepW = makeSweep(0xff3a24, WRATH_RANGE, 60 * WRATH_ARC);
