// Ritual — modelli: slime, scudo, armi, scia del fendente, pose d'attacco (gli umanoidi sono in hero.js e foes.js)
import {DEG} from '../core.js';
import {ease} from '../core/math.js';
import {lam, scene} from '../render/world.js';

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
