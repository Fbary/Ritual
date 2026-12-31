// Ritual — modello del player: low poly faccettato (prismi a 6-8 lati, scatole smussate, cunei) al posto dei cubi.
// Stessa struttura di makeHumanoid: pivot di braccia (spalla 1.52) e gambe (anca 0.84) agli stessi punti, mano a -0.6
// sul braccio destro (il supporto "sword" delle armi): tutte le animazioni e le armi restano valide.
// Ogni pezzo (ginocchiera, stivale, mano) è figlio del suo arto e si muove rigido con lui, come prima.
import {lam} from '../render/world.js';
import {scene} from '../render/world.js';
import {bakeModel} from '../render/bake.js';

export const HERO_HIP = 0.84, HERO_SHOULDER = 1.52;
// snodo del gomito (foreL/foreR, figlio del braccio, sotto la spalla): si piega in avanti con rotation.x < 0; a 0 il braccio è
// quello di sempre (avambraccio, bracciale e mano sono figli dello snodo). Il supporto dell'arma (sword) è nella mano destra:
// HAND_Y sotto la spalla, cioè SWORD_Y sotto il gomito.
export const ELBOW = -0.29, HAND_Y = -0.6, SWORD_Y = HAND_Y - ELBOW;
// normali per faccia: ogni faccia piatta (Lambert r128 non ha flatShading), look a poligoni
export const flat = g => { g = g.toNonIndexed(); g.computeVertexNormals(); return g; };
// prisma a n lati con una faccia piatta davanti, rastremato (rt in alto, rb in basso); sx/sz lo allungano in larghezza/profondità
export function prismGeo(rt, rb, h, n, sx = 1, sz = 1) {
  const g = new THREE.CylinderGeometry(rt, rb, h, n, 1); g.rotateY(Math.PI / n); g.scale(sx, 1, sz); return flat(g);
}
// scatola smussata: ottagono schiacciato (spigoli verticali tagliati), rastremata (wt in alto, wb in basso)
export const cboxGeo = (wt, wb, h, d) => prismGeo(0.5, 0.5 * wb / wt, h, 8, wt / 0.924, d / 0.924);
// cuneo: la faccia alta si stringe in profondità (top) e si sposta (shift); punta del piede, ciocche
export function wedgeGeo(w, h, d, top = 0.5, shift = 0) {
  const g = new THREE.BoxGeometry(w, h, d), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) p.setZ(i, p.getZ(i) * top + shift);
  return flat(g);
}

// c: shirt, pants, skin, dark, hair (corpo) · guard, blade, fuller (spada) · accent, accentDark (spallaccio, il colore del giocatore)
export function makeHero(c) {
  const mats = [];
  const M = hex => { const m = lam(hex); mats.push(m); return m; };   // materiali del corpo: lampo da colpo e tinte degli stati
  const shirt = M(c.shirt), shirtDk = M(c.shirtDark), pants = M(c.pants), pantsLt = M(c.pantsLight), skin = M(c.skin), dark = M(c.dark),
    hair = M(c.hair), leather = M(c.leather), leatherDk = M(c.leatherDark), boot = M(c.boot), sole = M(c.sole), gold = M(c.guard),
    white = M(0xf4f1ea), accent = M(c.accent), accentDk = M(c.accentDark);
  const put = (parent, geo, mat, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m;
  };
  const pivot = (parent, x, y) => { const o = new THREE.Object3D(); o.position.set(x, y, 0); parent.add(o); return o; };
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const SH = HERO_SHOULDER, HIP = HERO_HIP;

  // ---------- busto: petto a cuneo (spalle larghe, vita stretta), cintura con fibbia, bacino, bandoliera ----------
  const chestH = 0.48, chestY = SH - 0.06 - chestH / 2, beltY = chestY - chestH / 2 - 0.05;
  put(body, cboxGeo(0.66, 0.5, chestH, 0.36), shirt, 0, chestY);
  put(body, cboxGeo(0.52, 0.52, 0.1, 0.34), leatherDk, 0, beltY);
  put(body, new THREE.BoxGeometry(0.12, 0.09, 0.04), gold, 0, beltY, 0.18);
  const pelvisTop = beltY - 0.05, pelvisBot = HIP + 0.16;
  put(body, cboxGeo(0.52, 0.48, pelvisTop - pelvisBot, 0.32), pantsLt, 0, (pelvisTop + pelvisBot) / 2);
  put(body, cboxGeo(0.3, 0.26, 0.2, 0.06), shirtDk, 0, chestY + 0.02, 0.18);               // pettorina
  put(body, new THREE.BoxGeometry(0.08, 0.62, 0.04), leather, 0, chestY, 0.19).rotation.z = 0.62;   // bandoliera
  put(body, cboxGeo(0.3, 0.3, 0.08, 0.3), shirtDk, 0, SH - 0.02);                          // colletto

  // ---------- testa faccettata, capelli a ciocche, occhi con un punto di luce, sopracciglia ----------
  const HS = 1.08, head = new THREE.Group(); head.position.y = SH + 0.3 * HS; head.scale.setScalar(HS); body.add(head);
  put(head, prismGeo(0.27, 0.22, 0.46, 8, 1, 0.98), skin);
  put(head, prismGeo(0.22, 0.12, 0.1, 8), skin, 0, -0.27);                                  // mento
  put(head, prismGeo(0.3, 0.29, 0.16, 8), hair, 0, 0.22, -0.01);                           // calotta
  put(head, prismGeo(0.29, 0.25, 0.3, 8, 1, 0.5), hair, 0, 0.04, -0.15);                   // nuca
  for (const [x, rz, s] of [[-0.15, 0.35, 1], [-0.02, -0.1, 1.15], [0.12, -0.4, 0.95]]) {  // frangia: tre ciocche a cuneo
    const f = put(head, wedgeGeo(0.14 * s, 0.15 * s, 0.07, 0.3, 0.02), hair, x, 0.17, 0.22); f.rotation.z = rz; f.rotation.x = -0.25;
  }
  for (const x of [-0.24, 0.24]) put(head, new THREE.BoxGeometry(0.07, 0.26, 0.2), hair, x, 0.04, -0.02);   // basette
  for (const [x, y, z, rx, rz] of [[-0.14, 0.3, -0.12, -0.7, 0.5], [0.12, 0.32, -0.16, -0.9, -0.4], [0, 0.24, -0.26, -1.2, 0]]) {   // ciuffi dietro
    put(head, prismGeo(0, 0.09, 0.24, 4), hair, x, y, z).rotation.set(rx, 0, rz);
  }
  const eyes = [], eyesX = [];
  for (const s of [-1, 1]) {
    const eye = new THREE.Group(); eye.position.set(s * 0.1, -0.02, 0.255); head.add(eye); eyes.push(eye);
    put(eye, new THREE.BoxGeometry(0.07, 0.11, 0.02), dark);
    put(eye, new THREE.BoxGeometry(0.03, 0.04, 0.021), white, 0.015, 0.03, 0.002);
    put(head, new THREE.BoxGeometry(0.11, 0.03, 0.02), dark, s * 0.1, 0.07, 0.25).rotation.z = s * 0.18;
    const xg = new THREE.Group(); xg.position.set(s * 0.1, -0.02, 0.256); xg.visible = false; head.add(xg); eyesX.push(xg);   // occhi da morto
    for (const r of [0.785, -0.785]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.032, 0.02), dark); b.rotation.z = r; xg.add(b); }
  }

  // ---------- braccia: spalla tonda, braccio, avambraccio sottile, bracciale, mano grande a blocco (centro a -0.62); gomito: ELBOW ----------
  const fores = [];
  const arm = (x, side) => {
    const p = pivot(body, x, SH);
    put(p, prismGeo(0.13, 0.12, 0.2, 6), shirt, 0, -0.04);                                   // spalla
    put(p, prismGeo(0.09, 0.075, 0.2, 6), shirt, 0, -0.2);                                   // braccio
    const f = pivot(p, 0, ELBOW); fores.push(f);
    put(f, prismGeo(0.085, 0.085, 0.07, 6), skin, 0, 0);                                      // gomito (giuntura)
    put(f, prismGeo(0.075, 0.06, 0.2, 6), skin, 0, -0.37 - ELBOW);                           // avambraccio
    put(f, prismGeo(0.1, 0.1, 0.1, 6), leather, 0, -0.5 - ELBOW);                            // bracciale
    put(f, cboxGeo(0.2, 0.2, 0.17, 0.2), leatherDk, 0, -0.62 - ELBOW);                        // mano (guanto)
    put(f, new THREE.BoxGeometry(0.21, 0.04, 0.21), leather, 0, -0.56 - ELBOW);              // nocche
    if (side < 0) {   // spallaccio viola sulla spalla libera (la sinistra)
      put(p, prismGeo(0.2, 0.16, 0.12, 6, 1, 0.9), accent, -0.03, 0.04).rotation.z = 0.35;
      put(p, prismGeo(0.16, 0.2, 0.06, 6, 1, 0.9), accentDk, -0.05, -0.05).rotation.z = 0.35;
    }
    return p;
  };
  const armL = arm(-0.43, -1), armR = arm(0.43, 1), [foreL, foreR] = fores;
  armR.rotation.order = 'YXZ';

  // ---------- gambe: coscia, ginocchio con ginocchiera sporgente, stinco che si allarga, stivale con risvolto e punta ----------
// Snodo del ginocchio (shinL/shinR, figlio della gamba): si piega solo all'indietro (rotation.x > 0); a 0 il modello è quello di sempre.
  const KNEE = -0.4;   // snodo del ginocchio, al centro del pezzo del ginocchio (resta sulla coscia, fa da giuntura)
  const shins = [];
  const leg = x => {
    const p = pivot(body, x, HIP);
    put(p, prismGeo(0.14, 0.115, 0.34, 6, 1, 1.05), pants, 0, -0.17);                          // coscia
    put(p, prismGeo(0.13, 0.125, 0.12, 6), pants, 0, KNEE);                                   // ginocchio
    put(p, cboxGeo(0.2, 0.16, 0.16, 0.1), shirt, 0, KNEE, 0.1).rotation.x = -0.15;             // ginocchiera
    const k = pivot(p, 0, KNEE); shins.push(k);                                               // stinco e stivale: dal ginocchio in giù
    put(k, prismGeo(0.105, 0.125, 0.26, 6), pants, 0, -0.56 - KNEE);                          // stinco
    put(k, cboxGeo(0.25, 0.27, 0.16, 0.28), boot, 0, -HIP + 0.14 - KNEE, 0.01);                // gambale
    put(k, cboxGeo(0.28, 0.27, 0.04, 0.3), boot, 0, -HIP + 0.235 - KNEE, 0.01);                // risvolto
    put(k, wedgeGeo(0.26, 0.12, 0.38, 0.55, 0.06), boot, 0, -HIP + 0.07 - KNEE, 0.08);         // piede
    put(k, new THREE.BoxGeometry(0.27, 0.03, 0.4), sole, 0, -HIP + 0.015 - KNEE, 0.08);        // suola
    return p;
  };
  const legL = leg(-0.16), legR = leg(0.16), [shinL, shinR] = shins;

  // ---------- spada (supporto "sword" a -0.6: le altre armi del player ci appendono la loro mesh) ----------
  const sword = new THREE.Group(); sword.position.y = SWORD_Y; foreR.add(sword);
  const swordMesh = new THREE.Group(); sword.add(swordMesh);
  const part = (w, h, d, mat, y) => put(swordMesh, new THREE.BoxGeometry(w, h, d), mat, 0, y);
  const grip = lam(0x3a2a1e), bladeMat = lam(c.blade), fullerMat = lam(c.fuller), guardMat = lam(c.guard);
  part(0.1, 0.08, 0.1, guardMat, 0.07);      // pomolo
  part(0.07, 0.24, 0.07, grip, -0.06);       // impugnatura
  part(0.42, 0.07, 0.12, guardMat, -0.21);   // guardia
  part(0.13, 0.92, 0.04, bladeMat, -0.7);    // lama
  part(0.07, 0.12, 0.035, bladeMat, -1.2);   // punta
  part(0.03, 0.86, 0.05, fullerMat, -0.69);  // sguscio
  g.scale.setScalar(1.35);
  scene.add(g);
  return bakeModel({g, body, head, legL, legR, shinL, shinR, armL, armR, foreL, foreR, sword, swordMesh, bladeMat, fullerMat, eyes, eyesX, mats});   // pezzi fusi per nodo (render/bake.js)
}
