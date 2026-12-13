// Ritual — modelli a cubi: umanoidi, slime, scudo, scia del fendente, posa del fendente
import {DEG} from '../core.js';
import {ease} from '../core/math.js';
import {lam, scene} from '../render/world.js';

// ---------- personaggi (umanoidi a cubi) ----------
function limb(w, h, d, mat, y) {
  const pivot = new THREE.Object3D();
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.y = -h / 2; m.castShadow = true;
  pivot.add(m); pivot.position.y = y;
  return pivot;
}
const HEAD_Y = 1.82;
export function makeHumanoid(c) {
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
  // mano destra: "sword" è il supporto dell'arma impugnata (il "polso", sword.rotation.x, la inclina avanti);
  // l'arma prosegue l'asse del braccio (-y). Dentro: la spada (swordMesh); le armi del player ci appendono la loro mesh
  const sword = new THREE.Group(); sword.position.y = -0.6; armR.add(sword);
  const swordMesh = new THREE.Group(); sword.add(swordMesh);
  const part = (w, h, d, mat, y) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.y = y; m.castShadow = true; swordMesh.add(m); return m;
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
  return {g, body, head, legL, legR, armL, armR, sword, swordMesh, bladeMat, fullerMat, eyes: [eyeL, eyeR], eyesX, mats: [shirt, pants, skin, dark, ...extraMats]};
}
// slime: blob verdino desaturato, denso e informe. Gli arti "finti" (Object3D vuoti) tengono compatibile il codice comune
export const SLIME_COLOR = 0x8fa77f, SLIME_EYE = 0x1c2618;   // verde desaturato, occhi scuri
export const gooMat = new THREE.MeshLambertMaterial({color: 0x7c9670, flatShading: true});
export function makeSlime() {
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
// scudo a "goccia": sopra squadrato, sotto a punta (tavola azzurra su una sagoma di bordo più grande)
let shieldRim;
export function makeShield(mat) {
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
export function makeSweep(color, rs = 1, half = 60) {
  const g = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({color, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide});
  const mesh = new THREE.Mesh(new THREE.RingGeometry(0.9 * rs, 3.2 * rs, 24, 1, (-90 - half) * DEG, 2 * half * DEG), mat);
  mesh.rotation.x = -Math.PI / 2; mesh.position.y = 0.05;
  g.add(mesh); scene.add(g);
  return {g, mat};
}
// colpo d'elsa (u: 0..1): non un affondo di lama ma una spallata.
// Carica: la spada si rovescia subito (lama indietro lungo l'avambraccio), il busto ruota indietro e si raccoglie.
// Impatto: busto basso e inclinato in avanti, gambe in affondo (sinistra avanti, destra indietro),
// spalla destra che spinge, pomolo davanti al petto, braccio sinistro indietro a contrappeso. Tenuto un attimo, poi rientra.
// Il corpo ruota attorno ai piedi: le gambe compensano l'inclinazione del busto (angolo a terra = lean + gamba).
const BASH_KEYS = [
  // u     lean  drop   twist  legF   legB  armR.x armR.y wrist  armL
  [0.00, 0.12, 0.00,  0.00, 0.00, 0.00, -0.35, 0.00, -1.30, 0.00],
  [0.20, 0.22, -0.05, 0.50, -0.30, 0.15, -0.55, 0.45, 2.75, 0.15],   // carica: raccolto, spalla indietro, spada già rovesciata
  [0.34, 0.55, -0.13, -0.40, -1.05, 0.10, -1.05, -0.15, 2.75, 0.75],  // impatto: basso, avanti, affondo
  [0.62, 0.50, -0.12, -0.32, -1.00, 0.12, -1.00, -0.10, 2.75, 0.70],  // tiene la posa
  [1.00, 0.12, 0.00,  0.00, 0.00, 0.00, -0.35, 0.00, -1.30, 0.00],
];
export function bashPose(m, u) { keyPose(BASH_KEYS, m, u); }
// affondo di lancia (u: 0..1). Carica: spalla destra indietro, lancia ritirata lungo il fianco, la sinistra guida.
// Colpo: busto avanti, gamba sinistra in affondo, braccio teso, lancia orizzontale. armR.y compensa la torsione del busto
// così che la punta resti sulla linea di mira.
const THRUST_KEYS = [
  // u     lean  drop   twist  legF   legB  armR.x armR.y wrist  armL
  [0.00, 0.00, 0.00,  0.00, 0.00, 0.00, -0.35, 0.00, -1.30, 0.00],
  [0.14, -0.04, -0.04, 0.45, -0.25, 0.20, 0.15, -0.45, -1.70, -0.70],   // carica
  [0.30, 0.38, -0.12, -0.35, -0.90, 0.40, -1.50, 0.22, -0.42, 0.55],    // colpo: tutto il corpo dietro la punta
  [0.62, 0.34, -0.11, -0.30, -0.85, 0.38, -1.45, 0.20, -0.45, 0.50],    // tiene
  [1.00, 0.00, 0.00,  0.00, 0.00, 0.00, -0.35, 0.00, -1.30, 0.00],
];
export function thrustPose(m, u) { keyPose(THRUST_KEYS, m, u); }
// spazzata di lancia (u: 0..1): la lancia caricata sul fianco destro, poi un ampio arco orizzontale da destra a sinistra
// mentre il corpo si sbilancia all'indietro (il rinculo): busto indietro, gamba davanti tesa, dietro piegata a reggere.
const SWEEP_KEYS = [
  // u     lean  drop   twist  legF   legB  armR.x armR.y wrist  armL
  [0.00, 0.00, 0.00,  0.00, 0.00, 0.00, -0.35, 0.00, -1.30, 0.00],
  [0.14, 0.08, -0.05, 0.80, -0.30, 0.20, -1.35, 0.70, 0.05, 0.35],    // carica sul fianco
  [0.40, -0.24, -0.10, -0.75, -0.70, 0.45, -1.45, -0.60, 0.20, -0.50],  // spazzata finita, sbilanciato indietro
  [0.68, -0.20, -0.09, -0.65, -0.65, 0.40, -1.40, -0.55, 0.15, -0.45],  // tiene
  [1.00, 0.00, 0.00,  0.00, 0.00, 0.00, -0.35, 0.00, -1.30, 0.00],
];
export function spearSweepPose(m, u) { keyPose(SWEEP_KEYS, m, u); }
// lancia nella mano (supporto m.sword): asta di legno lungo -y, puntale in cima, punta azzurra (pronta) in fondo.
// La mano la stringe a metà: è Spear a far scorrere il gruppo lungo l'asse (position.y) per allungarla negli attacchi
export function makeSpear(headMat) {
  const g = new THREE.Group();
  const wood = new THREE.MeshLambertMaterial({color: 0x7a5230, flatShading: true});
  const gold = new THREE.MeshLambertMaterial({color: 0xd9a441, flatShading: true});
  const part = (geo, mat, y) => { const m = new THREE.Mesh(geo, mat); m.position.y = y; m.castShadow = true; g.add(m); return m; };
  part(new THREE.BoxGeometry(0.075, 2.55, 0.075), wood, -0.55);       // asta: da +0.72 a -1.82
  part(new THREE.BoxGeometry(0.11, 0.1, 0.11), gold, 0.74);           // puntale
  part(new THREE.BoxGeometry(0.12, 0.08, 0.12), gold, -1.82);         // ghiera
  part(new THREE.BoxGeometry(0.1, 0.16, 0.1), gold, -0.08);           // impugnatura fasciata
  const head = part(new THREE.ConeGeometry(0.15, 0.55, 4), headMat, -2.13);   // punta (il cono guarda +y: lo si gira)
  head.rotation.x = Math.PI; head.scale.z = 0.4;
  part(new THREE.BoxGeometry(0.2, 0.05, 0.05), headMat, -1.88);       // alette
  const tip = new THREE.Object3D(); tip.position.y = -2.4; g.add(tip);   // punta: per misurare dove arriva
  g.userData.tip = tip;
  g.visible = false;
  return g;
}
// martello a due mani (supporto m.sword, mano destra in alto sul manico): manico lungo -y, testa in fondo
// con l'asse lungo su z, così nel colpo dall'alto in basso è la faccia a battere a terra. Fasce azzurre = pronto
export function makeHammer(bandMat) {
  const g = new THREE.Group();
  const wood = new THREE.MeshLambertMaterial({color: 0x6b4428});
  const gold = new THREE.MeshLambertMaterial({color: 0xd9a441});
  const steel = new THREE.MeshLambertMaterial({color: 0x8d969e});
  const box = (w, h, d, mat, y, z = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(0, y, z); m.castShadow = true; g.add(m); return m; };
  box(0.1, 2.22, 0.1, wood, -0.26);             // manico: da +0.85 a -1.37 (le mani ci scorrono: vedi Hammer)
  box(0.14, 0.1, 0.14, gold, 0.86);             // pomo
  box(0.13, 0.12, 0.13, gold, -1.3);            // collare sotto la testa
  box(0.46, 0.44, 0.8, steel, -1.55);           // testa
  box(0.5, 0.48, 0.08, bandMat, -1.55, 0.3);    // fasce
  box(0.5, 0.48, 0.08, bandMat, -1.55, -0.3);
  box(0.38, 0.36, 0.06, bandMat, -1.55, 0.42);  // facce di battuta
  box(0.38, 0.36, 0.06, bandMat, -1.55, -0.42);
  const head = new THREE.Object3D(); head.position.y = -1.55; g.add(head);
  g.userData.head = head;
  g.visible = false;
  return g;
}
// pose del martello a due mani (il giro a 360° sta in weapons/Hammer.js)
// Righe: [u, lean, drop, twist, legF, legB, armR.x, armL.x, mani al centro (rad), wrist, polso di lato]
// Le braccia ruotano verso il centro (armR.y = -v, armL.y = +v, ordine YXZ), il polso di lato (sword.rotation.z)
// riporta la testa in asse. Il braccio sinistro poi lo rimette sul manico Hammer (gripLeft).
// v(j): valore della colonna j (vedi sopra)
export function setHammerPose(m, v) {
  m.body.rotation.x = v(1); m.body.position.y = v(2); m.body.rotation.y = v(3);
  m.legL.rotation.x = v(4); m.legR.rotation.x = v(5);
  m.armR.rotation.set(v(6), -v(8), 0); m.armL.rotation.set(v(7), v(8), 0);   // z a 0: dopo uno slerp può restare un mezzo giro
  m.sword.rotation.set(v(9), 0, v(10));
}
// impronta di un impatto a terra (per un futuro colpo a terra del martello): disco pieno che sparisce subito e anello che si allarga (raggio 1, scalato al raggio vero)
export function makeImpact(color) {
  const g = new THREE.Group(); g.visible = false; scene.add(g);
  const mk = geo => { const m = new THREE.MeshBasicMaterial({color, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide});
    const mesh = new THREE.Mesh(geo, m); mesh.rotation.x = -Math.PI / 2; g.add(mesh); return {mesh, mat: m}; };
  const disc = mk(new THREE.CircleGeometry(1, 40)), ring = mk(new THREE.RingGeometry(0.86, 1, 48));
  disc.mesh.position.y = 0.05; ring.mesh.position.y = 0.06;
  return {g, disc, ring, t: 9};
}
// impronta a terra dell'affondo: una lama lunga e stretta che si allunga davanti (misure unitarie, scalate a len / halfW)
export function makeStab(color) {
  const sh = new THREE.Shape();
  const pts = [[-0.55, 0.08], [-1, 0.28], [-1, 0.84], [0, 1.03], [1, 0.84], [1, 0.28], [0.55, 0.08]];
  sh.moveTo(pts[0][0], pts[0][1]); for (const [x, y] of pts.slice(1)) sh.lineTo(x, y);
  const mat = new THREE.MeshBasicMaterial({color, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide});
  const mesh = new THREE.Mesh(new THREE.ShapeGeometry(sh), mat);
  mesh.rotation.x = Math.PI / 2;   // y della forma → +z (davanti)
  const g = new THREE.Group(); g.add(mesh); mesh.position.y = 0.05; scene.add(g);
  return {g, mat};
}
// pose a keyframe del player (colpo d'elsa, mosse della lancia): righe [u, lean, drop, twist, legF, legB, armR.x, armR.y, wrist, armL]
// interpolate con ease tra una riga e la successiva
export function keyPose(keys, m, u) {
  let i = 0; while (i < keys.length - 2 && u > keys[i + 1][0]) i++;
  const A = keys[i], B = keys[i + 1], t = ease(Math.min(1, Math.max(0, (u - A[0]) / (B[0] - A[0]))));
  const v = k => A[k] + (B[k] - A[k]) * t;
  m.body.rotation.x = v(1); m.body.position.y = v(2); m.body.rotation.y = v(3);
  m.legL.rotation.x = v(4); m.legR.rotation.x = v(5);
  m.armR.rotation.x = v(6); m.armR.rotation.y = v(7); m.sword.rotation.x = v(8); m.armL.rotation.x = v(9);
}
// rovescio (secondo colpo della combo, u: 0..1): lo specchio del fendente, la lama torna da sinistra a destra
export function backslashPose(m, u) {
  let ay, ax, wr, by;
  if (u < 0.2) { const t = ease(u / 0.2); ay = -1.4 * t; ax = -0.35 - 1.15 * t; wr = -1.3 * (1 - t); by = -0.5 * t; }
  else if (u < 0.55) { const t = ease((u - 0.2) / 0.35); ay = -1.4 + 3.0 * t; ax = -1.5; wr = 0; by = -0.5 + 1.0 * t; }
  else { const t = ease((u - 0.55) / 0.45); ay = 1.6 * (1 - t); ax = -1.5 + 1.15 * t; wr = -1.3 * t; by = 0.5 * (1 - t); }
  m.armR.rotation.y = ay; m.armR.rotation.x = ax; m.sword.rotation.x = wr;
  m.body.rotation.y = by; m.armL.rotation.x = 0.5; m.body.rotation.x = 0.18;
}
// chiusura della combo (u: 0..1): fendente dall'alto. Spada alzata sopra la testa, poi giù in avanti con tutto il corpo in affondo
const FINISHER_KEYS = [
  // u     lean  drop   twist legF  legB  armR.x armR.y wrist  armL
  [0.00, 0.18, 0.00,  0.00, 0.00, 0.00, -0.35, 0.00, -1.30, 0.50],
  [0.36, -0.14, -0.03, 0.10, 0.15, -0.10, -2.85, 0.10, -0.55, -0.70],   // carica: spada sopra la testa
  [0.48, 0.42, -0.15, -0.05, -0.90, 0.42, -1.10, 0.00, 0.05, 0.55],      // colpo
  [0.72, 0.38, -0.13, -0.05, -0.85, 0.40, -1.15, 0.00, 0.00, 0.50],      // tiene
  [1.00, 0.18, 0.00,  0.00, 0.00, 0.00, -0.35, 0.00, -1.30, 0.50],
];
export function finisherPose(m, u) { keyPose(FINISHER_KEYS, m, u); }
// posa del fendente, condivisa da player e nemici con la spada (u: 0..1)
export function slashPose(m, u) {
  let ay, ax, wr, by;
  if (u < 0.2) { const t = ease(u / 0.2); ay = 1.5 * t; ax = -0.35 - 1.15 * t; wr = -1.3 * (1 - t); by = 0.45 * t; }
  else if (u < 0.55) { const t = ease((u - 0.2) / 0.35); ay = 1.5 - 3.0 * t; ax = -1.5; wr = 0; by = 0.45 - 0.9 * t; }
  else { const t = ease((u - 0.55) / 0.45); ay = -1.5 * (1 - t); ax = -1.5 + 1.15 * t; wr = -1.3 * t; by = -0.45 * (1 - t); }
  m.armR.rotation.y = ay; m.armR.rotation.x = ax; m.sword.rotation.x = wr;
  m.body.rotation.y = by; m.armL.rotation.x = 0.5; m.body.rotation.x = 0.18;
}
