// Ritual — guardia del player: a riposo e camminando non sta più eretto come un manichino, ma in una posa pronta all'attacco.
// Due livelli sopra la posa di ogni fotogramma (camminata + posa a riposo dell'arma, o la posa della mossa):
// - STANCE, comune a tutte le armi: gambe aperte e sfalsate, bacino abbassato quanto serve perché i piedi restino a terra,
//   busto inclinato in avanti e un po' ruotato, testa che compensa e guarda avanti; camminando si allenta (GUARD_WALK_LOOSEN);
//   ginocchia piegate (knee, cosce in avanti di kneeThigh × la piega): il bacino scende di quanto serve al piede più basso (coscia + stinco);
// - impugnatura, propria dell'arma (Weapon.grip; null: la presa di sempre): scarti di braccio dell'arma, braccio libero e lama.
// In corsa (P.run, entities/run.js) STANCE si scioglie del tutto e l'impugnatura passa a Weapon.runGrip (se c'è).
// Il peso (P.guard, 0..1) scende in un lampo quando parte una mossa (le mosse partono dalla posa eretta di sempre) e risale
// a fine mossa: si entra e si esce dalle mosse senza scatti. Fuori dal gioco armato (senz'arma, scena di presa, in bilico) è 0.
// Canali additivi (camminata e pose li riscrivono quasi sempre): lo scarto del fotogramma prima si toglie prima della posa
// (guardPre), così non si accumula neanche dove nessuno li riscrive. Canali solo della guardia (z di gambe e impugnatura,
// testa): assegnati.
import {ease} from '../core/math.js';
import {HERO_HIP} from './hero.js';

export const STANCE = {splay: 0.15, stagL: -0.24, stagR: 0.2, lean: 0.14, twist: -0.2, headTwist: 0.9, headLean: 0.7, knee: 0.6, kneeThigh: 0.5};
const THIGH = 0.4;   // dall'anca allo snodo del ginocchio (hero.js); il resto fino a terra è lo stinco
export const GUARD_WALK_LOOSEN = 0.6;          // camminando la guardia si allenta del 60%
export const GUARD_IN_T = 0.25, GUARD_OUT_T = 0.07;   // rientro in guardia a fine mossa · uscita all'inizio di una mossa
// impugnatura della spada (guardia media): lama in avanti e in su con la punta verso il centro, braccia aperte
export const SWORD_GRIP = {armR: {x: -0.2, z: 0.3}, armL: {x: -0.2, z: -0.45}, sword: {x: -0.3, z: -0.22}};
// in corsa: braccia lungo i fianchi e lama un po' in fuori, lontana dalla testa (l'inclinazione in avanti: Sword.idlePose)
export const SWORD_RUN_GRIP = {armR: {x: 0, z: 0.08}, armL: {x: 0, z: -0.08}, sword: {x: 0, z: 0.5}};
const ADD = ['lLx', 'lRx', 'by', 'bx', 'bry', 'aRx', 'aLx', 'sx'];
const zero = () => Object.fromEntries(ADD.map(k => [k, 0]));

function channels(m) {
  return {
    lLx: [m.legL.rotation, 'x'], lRx: [m.legR.rotation, 'x'], by: [m.body.position, 'y'], bx: [m.body.rotation, 'x'],
    bry: [m.body.rotation, 'y'], aRx: [m.armR.rotation, 'x'], aLx: [m.armL.rotation, 'x'], sx: [m.sword.rotation, 'x'],
  };
}
// prima della posa del fotogramma: toglie gli scarti additivi messi l'ultima volta
export function guardPre(P) {
  if (!P.gOff) { P.gOff = zero(); P.guard = 0; }
  const ch = channels(P.m);
  for (const k of ADD) { const [o, a] = ch[k]; o[a] -= P.gOff[k]; P.gOff[k] = 0; }
}
// dopo la posa: aggiorna il peso verso target (1: in guardia) e applica stance e impugnatura; amt: intensità della camminata
export function guardPost(P, dt, target, amt) {
  if (P.st !== 'ground') return guardClear(P);   // (in bilico è appena caduto)
  if (!P.gOff) { P.gOff = zero(); P.guard = 0; }
  P.guard = target > P.guard ? Math.min(target, P.guard + dt / GUARD_IN_T) : Math.max(target, P.guard - dt / GUARD_OUT_T);
  // fuori dalla guardia da più di un fotogramma: non tocca niente (le pose come la presa dell'arma tengono gambe larghe e testa)
  const idle = P.guard === 0 && !P.gripOn, was = P.gIdle; P.gIdle = idle;
  if (idle && was) return;
  const r = P.run || 0;   // in corsa (entities/run.js) la guardia si scioglie del tutto e l'impugnatura passa a quella da corsa
  const w = ease(P.guard), k = w * (1 - GUARD_WALK_LOOSEN * amt) * (1 - r), S = STANCE, m = P.m, off = P.gOff;
  const kn = S.knee * k, th = -kn * S.kneeThigh;   // piega delle ginocchia e cosce in avanti
  // altezza dell'anca sul piede di una gamba (angolo della coscia a, ginocchio kn, apertura laterale splay)
  // (il busto inclinato di bx porta con sé le gambe: l'anca gira attorno ai piedi e le cosce si inclinano di bx in più)
  const bx = S.lean * k, reach = a => (THIGH * Math.cos(a + bx) + (HERO_HIP - THIGH) * Math.cos(a + bx + kn)) * Math.cos(S.splay * k);
  const add = {lLx: S.stagL * k + th, lRx: S.stagR * k + th, by: Math.max(reach(S.stagL * k + th), reach(S.stagR * k + th)) - HERO_HIP * Math.cos(bx),
    bx, bry: S.twist * k, aRx: 0, aLx: 0, sx: 0};
  m.shinL.rotation.x += kn; m.shinR.rotation.x += kn;   // (azzerate a ogni fotogramma in playerStates.js: solo camminata e guardia le piegano)
  m.legL.rotation.z = -S.splay * k; m.legR.rotation.z = S.splay * k;
  m.head.rotation.y = -S.twist * k * S.headTwist; m.head.rotation.x = -S.lean * k * S.headLean;
  const g = P.weapon && P.weapon.grip, rg = P.weapon && P.weapon.runGrip;
  if (g) {
    const v = (p, ax) => rg && r ? g[p][ax] + (rg[p][ax] - g[p][ax]) * r : g[p][ax];
    add.aRx = v('armR', 'x') * w; add.aLx = v('armL', 'x') * w; add.sx = v('sword', 'x') * w;
    m.armR.rotation.z = v('armR', 'z') * w; m.armL.rotation.z = v('armL', 'z') * w; m.sword.rotation.z = v('sword', 'z') * w;
    P.gripOn = true;
  } else if (P.gripOn) { m.armR.rotation.z = m.armL.rotation.z = m.sword.rotation.z = 0; P.gripOn = false; }   // cambio d'arma
  const ch = channels(m);
  for (const key of ADD) { const [o, a] = ch[key]; o[a] += add[key]; off[key] = add[key]; }
}
// fuori dalla guardia per sempre (morte, caduta, nuova partita): toglie tutto, peso a 0
export function guardClear(P) {
  if (P.gOff) guardPre(P);
  P.guard = 0;
  const m = P.m;
  m.legL.rotation.z = m.legR.rotation.z = 0; m.head.rotation.set(0, 0, 0);
  if (P.gripOn) { m.armR.rotation.z = m.armL.rotation.z = m.sword.rotation.z = 0; P.gripOn = false; }
}
