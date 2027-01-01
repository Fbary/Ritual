// Morte del player con ginocchia e gomiti: in volo gli arti si agitano scomposti, all'impatto le giunture cedono e
// rimbalzano, a terra resta un ginocchio alzato (che poi si affloscia di lato) e le braccia piegate sul pavimento.
// Tagliato a metà: le gambe rimaste cedono in ginocchio con i piedi a terra, poi si accasciano all'indietro.
// DEATH_S: intensità delle pieghe (0.55 = "leggere", scelta fra le preview; 1 = "marcate")
export const DEATH_S = 0.55;
const SOLE = -0.44;   // suola, in coordinate dello stinco
// pose a terra delle braccia (Euler ZYX): ruotate sul proprio asse perché il gomito si pieghi sul piano del pavimento;
// la sinistra sopra la testa col gomito piegato verso la testa, la destra aperta col gomito morbido
const ARM_L = new THREE.Euler(-0.25, 1.57, -2.05, 'ZYX'), ARM_R = new THREE.Euler(-0.2, -1.57, 1.2, 'ZYX');
const ELBOW_L = 1.35, ELBOW_R = 0.5;
const sm = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
const _v = new THREE.Vector3(), _qL = new THREE.Quaternion().setFromEuler(ARM_L), _qR = new THREE.Quaternion().setFromEuler(ARM_R);

// ginocchio che porta la suola all'altezza y0 (bisezione fra 0 e 2.4)
function plantKnee(m, sh, y0) {
  let lo = 0, hi = 2.4;
  for (let i = 0; i < 14; i++) {
    sh.rotation.x = (lo + hi) / 2; m.g.updateWorldMatrix(true, true);
    if (sh.localToWorld(_v.set(0, SOLE, 0)).y > y0) lo = sh.rotation.x; else hi = sh.rotation.x;
  }
  return sh.rotation.x;
}

// dopo la posa base della morte (playerStates.js): ginocchia e gomiti. P.deadLand: tempo del primo contatto col pavimento (-1 in volo)
export function deathJoints(P, air, s = DEATH_S) {
  const m = P.m, T = P.deadT;
  if (!air && P.deadLand < 0 && T > 0.05) P.deadLand = T;
  if (P.deadLand < 0) {
    // in volo: ginocchia che si piegano e scalciano, gomiti che si flettono mentre le braccia sbattono
    const e = sm(T / 0.15);
    m.shinL.rotation.x = (0.9 + 0.5 * Math.sin(T * 16 + 1)) * s * e;
    m.shinR.rotation.x = (0.9 + 0.5 * Math.sin(T * 16 + 2.6)) * s * e;
    m.foreL.rotation.x = -(0.7 + 0.5 * Math.sin(T * 20 + 0.5)) * s * e;
    m.foreR.rotation.x = -(0.7 + 0.5 * Math.cos(T * 18 + 1)) * s * e;
    return;
  }
  const u = T - P.deadLand;
  const flop = Math.exp(-u * 7) * Math.sin(u * 14) * 0.5;   // all'impatto ginocchia e gomiti cedono e rimbalzano
  const e = sm(u / 0.35), fall = sm((u - 0.5) / 0.9);       // posa a terra; poi il ginocchio alzato si affloscia di lato
  // gamba sinistra: ginocchio alzato col piede a terra, che poi cade di lato
  m.legL.rotation.x += -0.95 * s * e;
  m.legL.rotation.z -= 0.75 * s * fall * e;
  const kPlant = Math.min(2.2, plantKnee(m, m.shinL, 0.04));
  m.shinL.rotation.x = (kPlant * e + 0.9 * s * (1 - e)) * (1 - 0.35 * fall) + flop * s;
  // gamba destra: distesa, appena piegata
  m.shinR.rotation.x = 0.25 * s + 0.9 * s * (1 - e) + flop * s * 0.6;
  m.armL.quaternion.slerp(_qL, e); m.armR.quaternion.slerp(_qR, e);
  m.foreL.rotation.x = -(ELBOW_L * s * e + 0.7 * s * (1 - e)) - flop * s;
  m.foreR.rotation.x = -(ELBOW_R * s * e + 0.7 * s * (1 - e)) - flop * s * 0.6;
}

// indici di cosce e stinchi nel modello del player, per ritrovarli nella copia delle gambe tagliate (fx/gore.js launchTop)
export const legRig = m => ({li: m.body.children.indexOf(m.legL), ri: m.body.children.indexOf(m.legR), si: m.legL.children.indexOf(m.shinL), s: DEATH_S});

// gambe tagliate (t: pezzo di fx/gore.js con t.crumple = legRig(...)), dopo la caduta all'indietro di updateTops
export function crumpleLegs(t, over) {
  if (over) return;
  const {li, ri, si, s} = t.crumple, b = t.g.children[0], L = b.children[li], R = b.children[ri];
  const sL = L.children[si], sR = R.children[si];
  // cedono in ginocchio (i piedi restano a terra), poi il moncone si accascia all'indietro sui polpacci
  const e1 = sm((t.t - 0.04) / 0.3), e2 = sm((t.t - 0.42) / 0.45);
  sL.rotation.x = 1.65 * s * e1; sR.rotation.x = 1.65 * s * 0.9 * e1;
  L.rotation.x = -0.12 * s * e1 - 0.5 * s * e2; R.rotation.x = 0.05 * s * e1 - 0.35 * s * e2;
  t.tip.rotation.x = Math.min(t.tip.rotation.x, 0.08 + 1.15 * e2);
  // appoggio: il punto più basso (suole, ginocchia, taglio) resta sul pavimento
  t.w.updateMatrixWorld(true);
  let low = 9;
  for (const [o, y] of [[sL, SOLE], [sR, SOLE], [sL, 0], [sR, 0], [L, 0.06], [R, 0.06]]) low = Math.min(low, o.localToWorld(_v.set(0, y, 0)).y);
  if (low < 0.03 || t.t > 0.2) { t.w.position.y += 0.03 - low; t.v.y = Math.max(0, t.v.y); }
}

// testa sul pavimento: da steso la nuca (più profonda del busto) entrerebbe nel pavimento; la testa scivola verso l'alto
// (in coordinate del busto) quanto basta perché il suo punto più basso resti a HEAD_FLOOR. Da playerStates.js, dopo la posa di morte.
const HEAD_FLOOR = 0.01;
let headPts = null, headY0 = 0;
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _m = new THREE.Matrix4();
export function headOnFloor(m) {
  const h = m.head;
  if (!headPts) {   // vertici della testa nelle sue coordinate (una volta)
    headY0 = h.position.y; headPts = []; h.updateWorldMatrix(true, true);
    const inv = _m.copy(h.matrixWorld).invert();
    h.traverse(o => { if (!o.isMesh) return; const p = o.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) headPts.push(_a.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld).applyMatrix4(inv).clone()); });
  }
  h.position.set(0, headY0, 0); h.updateWorldMatrix(true, false);
  let low = Infinity;
  for (const p of headPts) low = Math.min(low, _a.copy(p).applyMatrix4(h.matrixWorld).y);
  if (low >= HEAD_FLOOR) return 0;
  // spostamento verso l'alto nel mondo, riportato nelle coordinate del busto
  m.body.worldToLocal(_a.set(0, 0, 0)); m.body.worldToLocal(_b.set(0, HEAD_FLOOR - low, 0));
  h.position.add(_b.sub(_a));
  return HEAD_FLOOR - low;
}
export function headReset(m) { if (headPts) m.head.position.set(0, headY0, 0); }
