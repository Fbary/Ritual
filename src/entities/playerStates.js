// Ritual — cosa fa il player a ogni fotogramma: una tabella di stati (core/StateMachine.js), come l'IA dei nemici.
//   free    gioca: si muove, attacca, si volta (le fasi di una mossa stanno nell'arma: weapons/Attack.js)
//   arming  scena di presa dell'arma (progression/Arming.js): comandi fermi
//   teeter  in bilico sul bordo: solo lo stick, per salvarsi
//   dead    ucciso: vola via e sbatte a terra (lo avvia player-health.js)
//   fall    oltre il bordo: cade nel vuoto
// Lo stato corrente è P.act e si cambia solo con P.go(nome). st è dove si trova, e finisce in P.st: 'ground' | 'dead' | 'fall',
// quello che guardano nemici, pickup ed effetti (come e.st / e.ai nei nemici). Uno stato nuovo (preso da un boss...) è una riga qui.
// Lo stordimento (P.stun) non è uno stato ma un timer, come nei nemici: si sovrappone alla mossa in corso.
// La macchina si attacca a P da qui, non da Player.js: gli stati usano moduli che a loro volta importano P.
import {ACC_K, DEC_K, EDGE, MAX_SPEED, R} from '../core.js';
import {playerAttack} from '../combat.js';
import {game} from '../core/game.js';
import {shake, slowmo} from '../core/juice.js';
import {ease, lerpAngle} from '../core/math.js';
import {StateMachine} from '../core/StateMachine.js';
import {FRICTION} from '../data/tuning/combat.js';
import {TEETER_BACK, TEETER_OUT_RATE, TEETER_SAVE, TEETER_T} from '../data/tuning/player.js';
import {emitBlood} from '../fx/blood.js';
import {emitPebbles} from '../fx/debris.js';
import {deathBloodStep} from '../fx/deathBlood.js';
import {gameOver} from '../game.js';
import {levelUp, startAbsorb} from '../progression/skull-charge.js';
import {camTarget} from '../render/camera.js';
import {CENTER_TOUCH_R} from '../render/skull.js';
import {deathJoints, headOnFloor, headReset} from './death.js';
import {guardClear, guardPost, guardPre} from './guard.js';
import {HERO_HIP} from './hero.js';
import {P} from './Player.js';
const TEETER_R = R - 0.3;   // dove si resta in bilico: piedi sulla pietra, busto sporto sul vuoto
const outward = p => { const r = Math.hypot(p.pos.x, p.pos.z); return [p.pos.x / r, p.pos.z / r, r]; };   // direzione verso il vuoto

// ---------- free ----------
// stick → velocità: la mossa può comandarla (scatti), un colpo subìto toglie il controllo per un attimo
function move(p, dt, ix, iz) {
  if (p.driveAttack(dt)) return;               // la mossa comanda la velocità (es. scatto del colpo d'elsa): niente sterzo
  if (p.stun > 0) {
    p.stun -= dt;
    const f = Math.exp(-FRICTION * dt); p.vel.x *= f; p.vel.z *= f;
    return;
  }
  const moving = ix || iz, max = MAX_SPEED * p.moveScale, k = 1 - Math.exp(-(moving ? ACC_K : DEC_K) * dt);
  p.vel.x += (ix * max - p.vel.x) * k; p.vel.z += (iz * max - p.vel.z) * k;
  if (!moving && Math.hypot(p.vel.x, p.vel.z) < 0.05) p.vel.x = p.vel.z = 0;
}
function shieldPose(p, dt) {
  p.m.armL.rotation.x = -1.0;                  // braccio che regge lo scudo
  p.shFlash -= dt;
  p.shieldMat.emissive.setScalar(p.shFlash > 0 ? 0.85 : 0);
}
function freeStep(p, dt, {ix, iz}) {
  // combo (spada potenziata): un colpo concatenato non aspetta il cooldown
  if (game.armed && game.atkBuf > 0 && (game.atkCd <= 0 || p.weapon.chainOpen?.(p)) && p.stun <= 0) { game.atkBuf = 0; playerAttack(game.atkSlot, ix, iz); }
  move(p, dt, ix, iz);
  p.pos.x += p.vel.x * dt; p.pos.z += p.vel.z * dt;

  const sp = Math.hypot(p.vel.x, p.vel.z);
  if (p.atkT < 0 && p.stun <= 0 && sp > 0.3) p.yaw = lerpAngle(p.yaw, Math.atan2(p.vel.x, p.vel.z), 1 - Math.exp(-12 * dt));
  else if (p.attacking && p.stun <= 0 && (ix || iz)) p.attack.steer(p, dt, ix, iz);   // alcune mosse si lasciano orientare
  const amt = p.animateWalk(p.stun > 0 ? 0 : sp, dt, MAX_SPEED);
  const posed = p.atkT >= 0 && p.attackStep(dt);   // (uno scontro di lame può aver interrotto la mossa)
  if (!posed) p.weapon.idlePose(p, amt);
  else p.m.foreL.rotation.x = p.m.foreR.rotation.x = 0;   // le mosse partono a gomiti tesi (la corsa resta alle gambe)
  guardPost(p, dt, game.armed && p.atkT < 0 && p.stun <= 0 ? 1 : 0, amt);   // in guardia a riposo e camminando, non durante le mosse
  if (p.shieldHp > 0) shieldPose(p, dt);
  if (p.stun > 0) p.m.body.rotation.x = -0.3;
  if (game.charged && game.state === 'play' && !game.merchant.coversSkull && Math.hypot(p.pos.x, p.pos.z) < CENTER_TOUCH_R) levelUp();   // col mercante il teschio è coperto
  if (Math.hypot(p.pos.x, p.pos.z) > EDGE) p.reachEdge();
}

// ---------- teeter ----------
function teeterEnter(p) {
  const [ox, oz, r] = outward(p);
  p.teeterT = 0; p.teeterLeft = TEETER_T; p.teeterR = r; p.stun = 0; p.atkT = -1;
  p.vel.set(0, 0, 0);
  emitPebbles(p.pos.x, p.pos.z, ox, oz, 7);
  shake(0.1);
  if (game.slowmo <= 0) slowmo(0.22, 0.45);   // un battito sospeso: "oh no"
  game.events.emit('playerTeeter', {player: p});
}
// (ix, iz) = stick. Verso l'interno: salvo. Verso il vuoto: la finestra scade prima. Fermo: la finestra scade e cade.
function teeterStep(p, dt, {ix, iz}) {
  const [ox, oz, r] = outward(p), push = ix * ox + iz * oz;   // push: > 0 verso il vuoto, < 0 verso l'interno
  if (-push > TEETER_SAVE) recover(p, ox, oz);
  else {
    p.teeterT += dt;
    p.teeterLeft -= dt * (push > TEETER_SAVE ? TEETER_OUT_RATE : 1);
    if (p.teeterLeft <= 0) { p.vel.set(ox * 3.5, 0, oz * 3.5); p.startFall(); return; }
    if (Math.random() < dt * 6) emitPebbles(p.pos.x, p.pos.z, ox, oz, 1);
    p.vel.set(0, 0, 0);
    const nr = TEETER_R + (r - TEETER_R) * Math.exp(-20 * dt);   // scivola indietro sul ciglio (niente scatto)
    p.pos.x = ox * nr; p.pos.z = oz * nr; p.teeterR = nr;
    p.yaw = lerpAngle(p.yaw, Math.atan2(ox, oz), 1 - Math.exp(-14 * dt));   // guarda il vuoto
    teeterPose(p.m, p.teeterT, 1 - p.teeterLeft / TEETER_T);
  }
  guardPost(p, dt, 0, 0);
}
// ritorno in equilibrio: piccolo balzo verso l'interno, controllo restituito subito
function recover(p, ox, oz) {
  p.go('free');
  p.vel.set(-ox * TEETER_BACK, 0, -oz * TEETER_BACK);
  p.pos.x -= ox * 0.05; p.pos.z -= oz * 0.05;
  game.events.emit('playerSteadied');
}
// busto sporto sul vuoto che ondeggia sempre di più, braccia a mulinello, una gamba sollevata a contrappeso
function teeterPose(m, t, k) {
  const a = Math.min(1, t / 0.08);                       // entra in posa in un lampo
  const wob = 0.12 + 0.18 * k;                           // più passa il tempo, più l'equilibrio è precario
  m.body.rotation.x = a * (0.35 + 0.25 * k + Math.sin(t * 13) * wob);
  m.body.rotation.z = a * Math.sin(t * 8.5) * (0.1 + 0.15 * k);
  m.body.rotation.y = 0; m.body.position.y = 0;
  const spin = t * (16 + 10 * k);                        // mulinello che accelera
  m.armR.rotation.y = 0;
  m.armR.rotation.x = -1.4 - spin; m.armL.rotation.x = -1.4 - spin + Math.PI;
  m.legL.rotation.x = 0.15 + Math.sin(t * 13) * 0.1;     // piede piantato sul ciglio
  m.legR.rotation.x = a * (-0.9 - 0.3 * k);              // l'altra gamba all'indietro, a contrappeso
  m.sword.rotation.x = -1.3;
}

// ---------- dead ----------
// senza cuori: sbalzato all'indietro, vola, sbatte a terra e rimbalza
function deadStep(p, dt) {
  p.deadT += dt;
  const air = p.pos.y > 0;
  p.vel.y -= 25 * dt;
  p.pos.addScaledVector(p.vel, dt);
  if (p.pos.y <= 0) {
    p.pos.y = 0;
    if (p.vel.y < -3) {                             // impatto col pavimento
      if (!p.landed) { startAbsorb(p.pos.x, p.pos.z, false, true); shake(0.35); }
      p.landed++;
      emitBlood(p.pos.x, 0.4, p.pos.z, p.vel.x, p.vel.z, p.landed === 1 ? 14 : 5);
      p.vel.y *= -0.3;
    } else p.vel.y = 0;
    const f = Math.exp(-7 * dt); p.vel.x *= f; p.vel.z *= f;
  }
  deathBloodStep(p);
  deadPose(p, air, ease(Math.min(1, p.deadT / 0.3)));
  deathJoints(p, air);                            // ginocchia e gomiti: scalciano in volo, cedono all'impatto, a terra restano piegati
  if (p.cut) cutHalf(p, dt, ease(Math.min(1, p.deadT / 0.3)));
  headOnFloor(p.m);                               // la nuca resta sul pavimento invece di entrarci
  camTarget.x += (p.pos.x - camTarget.x) * (1 - Math.exp(-8 * dt));
  camTarget.z += (p.pos.z - camTarget.z) * (1 - Math.exp(-8 * dt));
  if (Math.hypot(p.pos.x, p.pos.z) > EDGE) { p.pos.y = Math.max(p.pos.y, 0); p.startFall(); }
  else if (game.state === 'fall' && p.deadT > 2.2) gameOver('Defeated');
}
// in volo: si ribalta all'indietro con gli arti scomposti; a terra: steso, braccia e gambe aperte
function deadPose({m, deadT: t}, air, e) {
  m.body.rotation.x = -1.55 * e - (air ? Math.sin(t * 9) * 0.15 : 0);
  m.body.rotation.z = air ? Math.sin(t * 7) * 0.25 : 0.12;
  m.body.position.y = 0.25 * e;
  m.armL.rotation.set(-2.5 + (air ? Math.sin(t * 20) * 0.5 : 0), 0, -0.9);
  m.armR.rotation.set(-2.2 + (air ? Math.cos(t * 18) * 0.5 : 0), 0, 1.1);
  m.legL.rotation.set(air ? Math.sin(t * 16) * 0.6 : 0.15, 0, -0.35);
  m.legR.rotation.set(air ? -Math.sin(t * 16) * 0.6 : -0.1, 0, 0.3);
}
// diviso all'anca: il busto ruota attorno al taglio (non ai piedi che non ha più) e a terra si appoggia al pavimento
const _hip = new THREE.Vector3(), _hipR = new THREE.Vector3();
function cutHalf(p, dt, e) {
  const m = p.m;
  _hip.set(0, HERO_HIP, 0); _hipR.copy(_hip).applyEuler(m.body.rotation);
  m.body.position.set(_hip.x - _hipR.x, _hip.y - _hipR.y - (HERO_HIP - 0.28) * e, _hip.z - _hipR.z);
  p.bleedT -= dt;
  if (p.deadT < 1.4 && p.bleedT <= 0) {           // perde sangue dal taglio mentre vola e appena atterrato
    p.bleedT = 0.035; m.body.localToWorld(_hipR.set(0, HERO_HIP, 0));
    emitBlood(_hipR.x, Math.max(0.3, _hipR.y), _hipR.z, -p.vel.x * 0.3, -p.vel.z * 0.3, 2);
  }
}

// ---------- tabella ----------
const STATES = {
  free: {st: 'ground', update: freeStep},
  arming: {st: 'ground', update(p, dt) { game.arming.update(dt); guardPost(p, dt, 0, 0); }},
  teeter: {st: 'ground', enter: teeterEnter, update: teeterStep,
    exit(p, to) { p.teeterT = -1; if (to === 'free') { p.m.body.rotation.z = 0; p.m.legR.rotation.x = 0; } }},
  dead: {st: 'dead', enter(p) { p.deadT = 0; p.landed = 0; p.deadLand = -1; }, update: deadStep},
  fall: {st: 'fall',
    enter(p) { guardClear(p); p.m.body.position.y = 0; game.state = 'fall'; if (p.deadT <= 0) game.events.emit('playerFell', {player: p}); },
    update(p, dt) {
      p.fallStep(dt);
      if (game.state === 'fall' && p.tFall > 1.0) gameOver(p.deadT > 0 ? 'Defeated' : 'You fell');   // ucciso e sbalzato giù dal bordo: resta una sconfitta
    }},
};
P.sm = new StateMachine(P, STATES, {key: 'act', timer: 'actT', name: 'player'});
P.go('free');

// un fotogramma (update.js): prepara le giunture, fa girare lo stato, poi il lampeggio da invulnerabile
export function updatePlayer(dt) {
  const mv = game.input.move(), stick = {ix: mv.x, iz: mv.z}, m = P.m;
  if (game.merchant.locked) { stick.ix = stick.iz = 0; game.atkBuf = 0; }   // arrivo del mercante: comandi fermi
  P.pop = Math.min(1, P.pop + dt * 4);
  m.shinL.rotation.x = m.shinR.rotation.x = 0;   // ginocchia tese: solo la camminata le piega (Player.animateWalk)
  m.foreL.rotation.x = m.foreR.rotation.x = 0;   // gomiti tesi: solo la corsa e il porto dell'arma li piegano
  headReset(m);                                  // testa al suo posto: solo da steso a terra si sposta (headOnFloor)
  if (P.st === 'ground') {
    game.tAlive += dt;
    game.atkCd -= dt; game.atkBuf -= dt;
    guardPre(P);   // guardia (entities/guard.js): via gli scarti del fotogramma prima, poi la posa, poi di nuovo la guardia
  }
  P.sm.update(dt, stick);

  if (P.inv > 0) P.inv -= dt;
  const blinkOn = P.st !== 'ground' || P.inv <= 0 || Math.floor(P.inv * 14) % 2 === 0;
  // colpo parato: lampeggia solo lo scudo; colpo subito: lampeggia tutto il personaggio
  m.g.visible = P.invShield ? true : blinkOn;
  P.shieldG.visible = P.shieldHp > 0 && (!P.invShield || blinkOn);
}
