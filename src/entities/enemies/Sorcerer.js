// Ritual — Sorcerer: ranged magico, bianco e rosso (sacerdote della luce, nemico del campione dell'oscurità). Sempre in cast: piantato prepara una sfera d'energia tra le mani (linea di mira
// come l'arciere), la scaglia, fa qualche passo per riposizionarsi allontanandosi, e ricomincia.
// Lo protegge uno scudo a bolla: il primo colpo (qualunque: anche spinta, giavellotto, freccia o sfera respinta) lo dissolve
// senza danno e lui si teletrasporta lontano dal player; la bolla si riforma dopo SO_SHIELD_T. Congelato, la bolla non lo salva.
// Il colpo che rompe la bolla non lascia niente: né danno, né spinta, né stati (stordimento, gelo...). Per SO_WARD secondi dopo
// la rottura ignora tutto (le mosse che dopo il colpo spingono o stordiscono, es. martello e giavellotto, lo troverebbero già senza bolla).
import {DANGER_GLOW, PAL} from '../../data/palette.js';
import {EDGE, R} from '../../core.js';
import {game} from '../../core/game.js';
import {ease, lerpAngle} from '../../core/math.js';
import {AIM_LEN, FRICTION, ORB_DEFLECT, ORB_HIT_R, ORB_SPEED, SO_CAST, SO_FAR, SO_LOCK, SO_LOOSE, SO_NEAR,
  SO_RANGE, SO_SHIELD_R, SO_SHIELD_T, SO_SPEED, SO_STEP_T, SO_TP_DIST, SO_TP_RECOVER, SO_WARD} from '../../data/tuning.js';
import {Hit, resolveHit} from '../../combat/Hit.js';
import {scene} from '../../render/world.js';
import {makeFoe} from '../foes.js';
import {P} from '../Player.js';
import {emitPuff} from '../../fx/fire.js';
import {Enemy} from './Enemy.js';
import {CUT_Y, launchPiece, launchTop} from '../../fx/gore.js';
import {emitBlood} from '../../fx/blood.js';
import {hitstop, setImpact, shake} from '../../core/juice.js';
import {system} from '../../core/systems.js';
import {enemies} from './pool.js';
import {emitSparks} from '../../fx/sparks.js';

const MODEL_S = 1.35;   // scala del modello (la bolla è figlia del modello)
const BUBBLE = 0xfffaf6, BUBBLE_EDGE = 0xffd2ca;   // bolla di luce bianca, spigoli appena rosati
const BUBBLE_A = 0.18;                               // opacità del bianco dentro la bolla
const ORB_CORE = 0xff2a2a, ORB_GLOW = 0xffffff;     // sfera: nucleo rosso, alone bianco
export class Sorcerer extends Enemy {
  constructor() {
    super('sorcerer', makeFoe('sorcerer'));
    // linea di mira a terra durante il cast (rossa: preavviso)
    this.aim = new THREE.Group();
    const lm = new THREE.Mesh(new THREE.PlaneGeometry(0.22, AIM_LEN), new THREE.MeshBasicMaterial({color: PAL.danger, transparent: true, opacity: 0, depthWrite: false}));
    lm.rotation.x = -Math.PI / 2; lm.position.set(0, 0.03, AIM_LEN / 2 + 0.8);
    this.aim.add(lm); this.aimMat = lm.material; this.aim.visible = false; scene.add(this.aim);
    // scudo a bolla: sfera sfaccettata traslucida con gli spigoli chiari
    const r = SO_SHIELD_R / MODEL_S, geo = new THREE.IcosahedronGeometry(r, 1);
    const b = this.bubble = new THREE.Group(); b.position.y = 1.2; this.m.g.add(b);
    this.bubbleMat = new THREE.MeshBasicMaterial({color: BUBBLE, transparent: true, opacity: BUBBLE_A, depthWrite: false, side: THREE.DoubleSide});
    this.edgeMat = new THREE.LineBasicMaterial({color: BUBBLE_EDGE, transparent: true, opacity: 0.5, depthWrite: false});
    b.add(new THREE.Mesh(geo, this.bubbleMat));
    b.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo), this.edgeMat));
    b.renderOrder = 2;
  }
  get roamAi() { return 'step'; }
  initialCd() { return 0; }
  onSpawn() {
    const e = this;
    e.ai = 'spawn'; e.bubbleOn = true; e.bubbleT = 0; e.bubbleK = 1; e.tpT = 0; e.wardUntil = -1; e.m.orb.visible = false;
    e.bubble.visible = true; e.bubble.scale.setScalar(1); e.squash = null; e.m.hat.visible = true;
  }
  hideAim() { this.aim.visible = false; this.m.orb.visible = false; }
  onHurt() { this.ai = 'step'; this.aiT = 0.8; this.hideAim(); }
  onKilled() { this.hideAim(); this.bubble.visible = false; }
  onFall() { this.bubble.visible = false; this.hideAim(); super.onFall(); }
  onFreeze() { super.onFreeze(); this.hideAim(); }
  get bubbleUp() { return this.bubbleOn && !this.has('frozen'); }
  get warded() { return game.tAlive < this.wardUntil; }   // appena rotta la bolla: niente lo tocca
  get magicWard() { return this.warded || !!this.bubbleUp; }
  // la bolla para tutto ciò che si può parare...
  blockHit(hit) { if (this.warded) return true; if (!this.bubbleUp) return false; this.popBubble(); return true; }
  // ...e anche i colpi imparabili (furia, colpo a terra): non c'è danno, solo la bolla che scoppia
  hurt(hit) { if (this.warded) return; if (this.bubbleUp) { this.popBubble(); return; } super.hurt(hit); }
  shove(kx, kz, force = 1) { if (this.warded) return; if (this.bubbleUp) { this.popBubble(); return; } super.shove(kx, kz, force); }
  rejects(status) { return this.warded || super.rejects(status); }
  // tempesta di fuoco (un'area che non si para): con la bolla su, la bolla scoppia e lui non brucia
  absorbsArea() { if (!this.bubbleUp) return false; this.popBubble(); return true; }   // nessuno stato nel colpo che rompe la bolla (StatusSet.add)
  popBubble() {
    const e = this;
    e.bubbleOn = false; e.bubbleT = SO_SHIELD_T; e.hideAim();
    e.wardUntil = game.tAlive + SO_WARD;
    e.statuses.remove('stunned');   // si porta via anche uno stordimento di prima
    const x = e.pos.x, z = e.pos.z;
    emitSparks(x, 1.6, z, 26); bubblePop(x, z); arcaneBurst(x, z, 30);
    hitstop(0.06); shake(0.14);
    game.events.emit('sorcererShield', {enemy: e});
    e.teleport();
  }
  // si teletrasporta lontano dal player: il punto più lontano fra alcuni a caso nell'arena, tra SO_TP_DIST[0] e [1] dal player
  teleport() {
    const e = this;
    let best = null, bs = -1e9;
    for (let i = 0; i < 40; i++) {
      const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * (R - 5), x = Math.sin(a) * r, z = Math.cos(a) * r;
      const d = Math.hypot(x - P.pos.x, z - P.pos.z);
      let sc = d > SO_TP_DIST[1] ? SO_TP_DIST[1] - (d - SO_TP_DIST[1]) * 2 : d;   // il più lontano possibile, senza passare il massimo
      if (Math.hypot(x - e.pos.x, z - e.pos.z) < 5) sc -= 20;                       // non a due passi da dov'era
      for (const n of enemies) if (n !== e && n.active && Math.hypot(n.pos.x - x, n.pos.z - z) < 2.5) sc -= 10;
      if (sc > bs) { bs = sc; best = [x, z]; }
    }
    e.pos.set(best[0], 0, best[1]); e.vel.set(0, 0, 0);
    e.ai = 'appear'; e.aiT = SO_TP_RECOVER; e.stun = 0; e.tpT = 0.3; e.atkT = -1;
    e.yaw = Math.atan2(P.pos.x - e.pos.x, P.pos.z - e.pos.z);
    arcaneBurst(e.pos.x, e.pos.z, 16);
  }
  // ultimo colpo: tagliato a metà come il Fighter (la gonna della tunica resta con le gambe, il busto vola via),
  // il cappello schizza in alto e ricade dritto sulla tesa; sangue e macchia a terra come gli altri
  die(kx, kz) {
    const d = this;
    d.hideAim(); d.bubble.visible = false;
    d.vel.set(0, 0, 0); d.flash = 0.14; d.atkT = -1;
    const hat = launchPiece(d.m.hat, kx, kz, 0.05, false, 0.55, true);
    hat.v.y += 3; hat.w.multiplyScalar(0.7);
    emitBlood(d.pos.x, 1.3, d.pos.z, kx, kz, 14);
    d.fount = 0.45; d.fountY = CUT_Y; d.splatAt = [d.pos.x, d.pos.z]; d.cut = true;
    hitstop(0.1); shake(0.3);
    d.kill(false);
    launchTop(d, kx, kz);
  }
  step(dt) {
    const e = this, m = e.m;
    e.aiT -= dt;
    const dx = P.pos.x - e.pos.x, dz = P.pos.z - e.pos.z, dist = Math.hypot(dx, dz) || 0.001, toP = Math.atan2(dx, dz);
    const brake = k => { const f = Math.exp(-k * dt); e.vel.x *= f; e.vel.z *= f; };
    if (game.state !== 'play' && e.ai !== 'idle') { e.ai = 'idle'; e.hideAim(); }
    if (e.ai === 'idle' && e.stun <= 0) brake(6);
    else if (e.stun > 0) { e.stun -= dt; brake(FRICTION); }
    else if (e.ai === 'spawn') {
      brake(5); e.yaw = lerpAngle(e.yaw, toP, 1 - Math.exp(-4 * dt));
      if (e.aiT <= 0) this.startStep(0.4 + Math.random() * 0.6);
    } else if (e.ai === 'appear') {   // appena ricomparso: si orienta, poi torna a lanciare
      brake(8); e.yaw = lerpAngle(e.yaw, toP, 1 - Math.exp(-8 * dt));
      if (e.aiT <= 0) this.startCast();
    } else if (e.ai === 'step') {
      // pochi passi per riposizionarsi: si allontana se il player è vicino, si avvicina se è troppo lontano, se no di lato
      const ux = dx / dist, uz = dz / dist, tx = -uz * e.side, tz = ux * e.side;
      let mx, mz, sp = SO_SPEED;
      if (dist < SO_NEAR) { mx = -ux + tx * 0.4; mz = -uz + tz * 0.4; }
      else if (dist > SO_FAR) { mx = ux + tx * 0.3; mz = uz + tz * 0.3; sp *= 0.8; }
      else { mx = -ux * 0.4 + tx; mz = -uz * 0.4 + tz; sp *= 0.6; }
      e.steer(mx, mz, sp, dt);
      e.yaw = lerpAngle(e.yaw, toP, 1 - Math.exp(-8 * dt));
      if (e.aiT <= 0) { if (dist < SO_RANGE) this.startCast(); else e.aiT = 0.5; }
    } else if (e.ai === 'cast') {
      brake(8);
      if (e.aiT > SO_LOCK) { e.yaw = lerpAngle(e.yaw, toP, 1 - Math.exp(-10 * dt)); e.tx = P.pos.x; e.tz = P.pos.z; }
      if (e.aiT <= 0) { shootOrb(e); e.ai = 'loose'; e.aiT = SO_LOOSE; }
    } else if (e.ai === 'loose') {
      brake(8);
      if (e.aiT <= 0) this.startStep(SO_STEP_T[0] + Math.random() * (SO_STEP_T[1] - SO_STEP_T[0]));
    }
    e.pos.x += e.vel.x * dt; e.pos.z += e.vel.z * dt;
    const sp = Math.hypot(e.vel.x, e.vel.z);
    e.animateWalk(e.stun > 0 ? 0 : sp, dt, SO_SPEED);
    m.body.rotation.y = 0; m.body.rotation.z = 0;
    // posa del cast: mani avanti e vicine, la sfera cresce fra le mani
    let t = 0;
    const casting = e.ai === 'cast' && e.stun <= 0;
    if (casting) t = ease(Math.min(1, (SO_CAST - e.aiT) / 0.3));
    else if (e.ai === 'loose') t = Math.max(0, e.aiT / SO_LOOSE);
    if (t > 0) {
      m.armL.rotation.x = m.armR.rotation.x = -1.2 * t; m.armL.rotation.z = 0.38 * t; m.armR.rotation.z = -0.38 * t; m.armR.rotation.y = 0;
      m.body.rotation.x = -0.06 * t;
    } else { m.armL.rotation.z = -0.12; m.armR.rotation.z = 0.12; }
    if (e.stun > 0) m.body.rotation.x = -0.35;
    const u = casting ? Math.min(1, (SO_CAST - e.aiT) / SO_CAST) : 0;
    m.orb.visible = casting;
    const blink = casting && e.aiT < 0.35 && Math.floor(e.aiT / 0.06) % 2 === 0;
    if (casting) {
      m.orb.scale.setScalar(0.25 + 0.75 * u + Math.sin(game.tAlive * 30) * 0.04);
      m.orbGlow.color.setHex(blink ? PAL.danger : ORB_GLOW); m.orbGlow.opacity = 0.2 + 0.25 * u;   // preavviso: l'alone lampeggia rosso
    }
    e.aim.visible = casting;
    if (casting) {
      e.aim.position.set(e.pos.x, 0, e.pos.z); e.aim.rotation.y = e.yaw;
      e.aimMat.opacity = e.aiT < 0.35 ? (blink ? 0.75 : 0.25) : 0.12 + 0.3 * u;
    }
    this.animBubble(dt);
    if (Math.hypot(e.pos.x, e.pos.z) > EDGE) e.startFall();
  }
  startStep(T) { const e = this; e.ai = 'step'; e.aiT = T; e.side = Math.random() < 0.5 ? 1 : -1; e.hideAim(); }
  startCast() { const e = this; e.ai = 'cast'; e.aiT = SO_CAST; }
  // bolla: si riforma dopo SO_SHIELD_T (cresce con un tremolio), a riposo pulsa piano; ricomparsa dopo il teletrasporto
  animBubble(dt) {
    const e = this;
    if (!e.bubbleOn) { e.bubbleT -= dt; if (e.bubbleT <= 0) { e.bubbleOn = true; arcaneBurst(e.pos.x, e.pos.z, 8); } }
    e.bubbleK += ((e.bubbleOn ? 1 : 0) - e.bubbleK) * (1 - Math.exp(-(e.bubbleOn ? 6 : 30) * dt));
    const k = e.bubbleK, pulse = 1 + Math.sin(game.tAlive * 3 + e.side) * 0.03;
    e.bubble.visible = k > 0.02;
    e.bubble.scale.setScalar(Math.max(0.01, k * pulse));
    const flick = e.bubbleOn && k < 0.95 && Math.random() < 0.4 ? 0.4 : 1;
    e.bubbleMat.opacity = BUBBLE_A * flick; e.edgeMat.opacity = 0.5 * flick;
    // ricomparsa dal teletrasporto: stretto e allungato, poi torna normale (e.squash: la scala la applica update.js)
    if (e.tpT > 0) { e.tpT = Math.max(0, e.tpT - dt); e.squash = [1 - e.tpT * 1.2, 1 + e.tpT * 2]; }
    else e.squash = null;
  }
}
// nuvola di particelle bianche e rosse (teletrasporto, bolla che scoppia o si riforma)
// la bolla che scoppia: frammenti bianchi e rosati che partono dal suo guscio verso l'esterno
function bubblePop(x, z) {
  const r = SO_SHIELD_R, cy = 1.2 * MODEL_S;
  for (let i = 0; i < 44; i++) {
    const a = Math.random() * Math.PI * 2, c = Math.random() * 2 - 1, s = Math.sqrt(1 - c * c);
    const ox = Math.sin(a) * s, oy = c, oz = Math.cos(a) * s, sp = 3 + Math.random() * 3;
    emitPuff('arcane', x + ox * r, Math.max(0.15, cy + oy * r * 0.9), z + oz * r, ox * sp, oy * sp * 0.6 + 0.6, oz * sp, 0.5 + Math.random() * 0.25, 0.3 + Math.random() * 0.12);
  }
}
function arcaneBurst(x, z, n) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, r = Math.random() * 0.8, sp = 1 + Math.random() * 2;
    emitPuff('arcane', x + Math.sin(a) * r, 0.3 + Math.random() * 2, z + Math.cos(a) * r, Math.sin(a) * sp, 0.8 + Math.random() * 1.5, Math.cos(a) * sp, 0.6, 0.22);
  }
}

// ---------- sfere d'energia ----------
export const orbs = [];
function makeOrb() {
  const g = new THREE.Group();
  const coreMat = new THREE.MeshBasicMaterial({color: ORB_CORE}), glowMat = new THREE.MeshBasicMaterial({color: ORB_GLOW, transparent: true, opacity: 0.4, depthWrite: false});   // non additivo: sulla sabbia chiara sbiancherebbe
  g.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 0), coreMat));
  const glow = new THREE.Mesh(new THREE.IcosahedronGeometry(0.72, 1), glowMat); g.add(glow);
  g.visible = false; scene.add(g);
  return {g, glow, coreMat, glowMat, v: new THREE.Vector3(), on: false};
}
function shootOrb(e) {
  let o = orbs.find(k => !k.on);
  if (!o) { o = makeOrb(); orbs.push(o); }
  e.m.g.updateMatrixWorld(true);
  const p = e.m.orb.getWorldPosition(new THREE.Vector3());
  let dx = (e.tx ?? P.pos.x) - p.x, dz = (e.tz ?? P.pos.z) - p.z;
  const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
  Object.assign(o, {on: true, t: 0, deflected: false, owner: e, x0: p.x, z0: p.z, puffT: 0});
  o.v.set(dx * ORB_SPEED, 0, dz * ORB_SPEED);
  o.g.position.set(p.x, 1.6, p.z); o.g.visible = true;
  o.coreMat.color.setHex(ORB_CORE); o.glowMat.color.setHex(ORB_GLOW);
  e.m.orb.visible = false;
}
// Le armi del player non respingono le sfere (nessun attacco fisico riflette l'energia): turnOrb resta per eventuali poteri
// magici futuri. Rimandata: torna al mittente (verso dove si trova ora), più veloce, viola, e colpisce i nemici
const toOwner = o => { const w = o.owner; return w && w.active && w.st === 'ground' ? Math.atan2(w.pos.x - o.g.position.x, w.pos.z - o.g.position.z) : Math.atan2(-o.v.x, -o.v.z); };
export function turnOrb(o, dir = toOwner(o)) {
  o.deflected = true; o.t = 0;
  o.v.set(Math.sin(dir) * ORB_SPEED * ORB_DEFLECT, 0, Math.cos(dir) * ORB_SPEED * ORB_DEFLECT);
  o.coreMat.color.setHex(PAL.playerLight); o.glowMat.color.setHex(PAL.player);
  emitSparks(o.g.position.x, o.g.position.y, o.g.position.z, 14);
  hitstop(0.06); shake(0.16);
  game.events.emit('arrowDeflected');
}
function orbBurst(o) {
  const p = o.g.position, pal = o.deflected ? 'wisp' : 'arcane';
  for (let i = 0; i < 18; i++) { const a = Math.random() * Math.PI * 2, sp = 1.5 + Math.random() * 3.5; emitPuff(pal, p.x, p.y, p.z, Math.sin(a) * sp, Math.random() * 2.5, Math.cos(a) * sp, 0.45, 0.28); }
  o.on = false; o.g.visible = false;
}
export function updateOrbs(dt) {
  for (const o of orbs) {
    if (!o.on) continue;
    o.t += dt;
    const p = o.g.position;
    p.addScaledVector(o.v, dt);
    if (Math.hypot(p.x, p.z) > R + 1 || o.t > 10) { o.on = false; o.g.visible = false; continue; }
    const sp = Math.hypot(o.v.x, o.v.z) || 1, vx = o.v.x / sp, vz = o.v.z / sp;
    o.glow.scale.setScalar(1 + Math.sin(o.t * 24) * 0.12); o.g.rotation.y += dt * 6;
    if ((o.puffT -= dt) <= 0) {   // scia di particelle lungo il percorso: restano quasi ferme dove passa e si spengono piano
      o.puffT = 0.018;
      for (let i = 0; i < 2; i++) {
        const a = Math.random() * Math.PI * 2, r = Math.random() * 0.4;
        emitPuff(o.deflected ? 'wisp' : 'orbTrail', p.x - vx * 0.35 + Math.sin(a) * r, p.y + (Math.random() - 0.5) * 0.5, p.z - vz * 0.35 + Math.cos(a) * r,
          Math.sin(a) * 0.4 - vx * 0.6, 0.15, Math.cos(a) * 0.4 - vz * 0.6, 0.75, 0.26);
      }
    }
    if (!o.deflected) {
      if (P.st === 'ground' && P.inv <= 0 && Math.hypot(P.pos.x - p.x, P.pos.z - p.z) < ORB_HIT_R) {
        resolveHit(new Hit(o.owner, P, vx, vz, {ranged: true}));
        orbBurst(o);
      }
    } else {
      for (const n of enemies) {
        if (!n.active || n.st !== 'ground' || Math.hypot(n.pos.x - p.x, n.pos.z - p.z) > ORB_HIT_R + 0.2 + n.reach) continue;
        resolveHit(new Hit(null, n, vx, vz, {ranged: true, from: [p.x - vx * 3, p.z - vz * 3]}));
        setImpact(0.07, 0.22);
        orbBurst(o);
        break;
      }
    }
  }
}
export function resetOrbs() { for (const o of orbs) { o.on = false; o.g.visible = false; } }
// registro dei sistemi (core/systems.js): aggiornamento e pulizia a ogni nuova partita
system({name: 'orbs', phase: 'projectiles', order: 20, update: updateOrbs, reset: resetOrbs});
