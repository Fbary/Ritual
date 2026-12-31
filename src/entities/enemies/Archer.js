// Ritual — Archer: tiene le distanze, mira a lungo, scocca frecce lente che si possono deviare
import {DANGER_GLOW, PAL} from '../../data/palette.js';
import {EDGE, GRAV, R} from '../../core.js';
import {game} from '../../core/game.js';
import {angDiff, ease, lerpAngle} from '../../core/math.js';
import {AIM_LEN, ARROW_DEFLECT, ARROW_HIT_R, ARROW_SPEED, A_AIM, A_CD, A_FAR, A_LOCK, A_LOOSE, A_NEAR, A_RANGE, A_SPEED, DEFLECT_ARC, DEFLECT_SWING, ARROW_REFLECT_BACK, FRICTION} from '../../data/tuning.js';
import {Hit, resolveHit} from '../../combat/Hit.js';
import {lam, scene} from '../../render/world.js';
import {makeFoe} from '../foes.js';
import {P} from '../Player.js';
import {emitBlood} from '../../fx/blood.js';
import {launchHead} from '../../fx/gore.js';
import {emitSparks} from '../../combat.js';
import {Enemy} from './Enemy.js';
import {enemies} from './registry.js';
import {hitstop, setImpact, shake} from '../../core/juice.js';
import {system} from '../../core/systems.js';
export class Archer extends Enemy {
  constructor() {
    // stessi colori del Fighter, senza cappuccio, capelli biondi, arco marrone
    super('archer', makeFoe('archer'));
    // linea di mira a terra durante l'anticipation
    this.aim = new THREE.Group();
    const lm = new THREE.Mesh(new THREE.PlaneGeometry(0.18, AIM_LEN), new THREE.MeshBasicMaterial({color: PAL.danger, transparent: true, opacity: 0, depthWrite: false}));
    lm.rotation.x = -Math.PI / 2; lm.position.set(0, 0.03, AIM_LEN / 2 + 0.8);
    this.aim.add(lm); this.aimMat = lm.material; this.aim.visible = false; scene.add(this.aim);
  }
  get roamAi() { return 'move'; }
  initialCd() { return A_CD[0] * 0.5 + Math.random() * A_CD[0]; }
  onSpawn() { this.m.bow.rotation.set(0, 0, 0); }
  hideAim() { this.aim.visible = false; this.m.nock.visible = false; }
  onHurt() { this.ai = 'move'; this.cd = Math.max(this.cd, 1.2); this.hideAim(); }
  // ultimo colpo: testa mozzata, il corpo resta sul posto
  die(kx, kz) {
    const d = this;
    d.vel.set(0, 0, 0); d.flash = 0.14; d.atkT = -1;
    launchHead(d, kx, kz);
    emitBlood(d.pos.x, 2.3, d.pos.z, kx, kz, 12);
    d.fount = 0.75; d.splatAt = [d.pos.x, d.pos.z];
    hitstop(0.1); shake(0.3);
    d.kill(false);
  }
  onKilled() { this.hideAim(); }
  onFreeze() { super.onFreeze(); this.hideAim(); }
  step(dt) {
    const e = this;
    const m = e.m;
    e.cd -= dt; e.aiT -= dt;
    const dx = P.pos.x - e.pos.x, dz = P.pos.z - e.pos.z, dist = Math.hypot(dx, dz) || 0.001;
    const toP = Math.atan2(dx, dz);
    if (game.state !== 'play' && e.ai !== 'idle') e.ai = 'idle';
    if (e.ai === 'idle' && e.stun <= 0) {
      const f = Math.exp(-6 * dt); e.vel.x *= f; e.vel.z *= f;
    } else if (e.stun > 0) {
      e.stun -= dt;
      const f = Math.exp(-FRICTION * dt); e.vel.x *= f; e.vel.z *= f;
    } else if (e.ai === 'spawn') {
      e.vel.multiplyScalar(0.8);
      e.yaw = lerpAngle(e.yaw, toP, 1 - Math.exp(-4 * dt));
      if (e.aiT <= 0) e.ai = 'move';
    } else if (e.ai === 'move') {
      // vuole stare lontano: scappa se il player si avvicina, si riavvicina solo se è troppo lontano
      const ux = dx / dist, uz = dz / dist, tx = -uz * e.side, tz = ux * e.side;
      let mx, mz, sp = A_SPEED;
      if (dist < A_NEAR) { mx = -ux + tx * 0.35; mz = -uz + tz * 0.35; }
      else if (dist > A_FAR) { mx = ux; mz = uz; sp *= 0.7; }
      else { mx = tx; mz = tz; sp *= 0.35; }
      e.steer(mx, mz, sp, dt);
      if (Math.random() < dt * 0.25) e.side *= -1;
      e.yaw = lerpAngle(e.yaw, toP, 1 - Math.exp(-8 * dt));      // arretra guardando il bersaglio
      if (e.cd <= 0 && dist < A_RANGE) { e.ai = 'aim'; e.aiT = A_AIM; }
    } else if (e.ai === 'aim') {
      // anticipation: piantato, arco alzato, linea di mira. Negli ultimi istanti la mira si blocca
      const f = Math.exp(-8 * dt); e.vel.x *= f; e.vel.z *= f;
      if (e.aiT > A_LOCK) { e.yaw = lerpAngle(e.yaw, toP, 1 - Math.exp(-10 * dt)); e.tx = P.pos.x; e.tz = P.pos.z; }
      if (e.aiT <= 0) { shootArrow(e); e.ai = 'loose'; e.aiT = A_LOOSE; e.cd = A_CD[0] + Math.random() * (A_CD[1] - A_CD[0]); }
    } else if (e.ai === 'loose') {
      const f = Math.exp(-8 * dt); e.vel.x *= f; e.vel.z *= f;
      if (e.aiT <= 0) { e.ai = 'move'; e.side = Math.random() < 0.5 ? 1 : -1; }
    }
    e.pos.x += e.vel.x * dt; e.pos.z += e.vel.z * dt;
    const sp = Math.hypot(e.vel.x, e.vel.z);
    e.animateWalk(e.stun > 0 ? 0 : sp, dt, A_SPEED);
    m.body.rotation.y = 0; m.body.rotation.z = 0;
    // pose: arco alzato in mira (t = 0..1)
    let t = 0;
    if (e.ai === 'aim') t = ease(Math.min(1, (A_AIM - e.aiT) / 0.25));
    else if (e.ai === 'loose') t = Math.max(0, e.aiT / A_LOOSE);
    if (t > 0) {
      m.armL.rotation.x = -1.5 * t; m.bow.rotation.x = 1.5 * t; m.armL.rotation.z = -0.35 * (1 - t);
      m.armR.rotation.y = -0.9 * t; m.armR.rotation.x = -1.35 * t;
      m.legL.rotation.x = 0.25 * t; m.legR.rotation.x = -0.2 * t; m.body.rotation.x = -0.05;
    } else { m.bow.rotation.x = 0.25; m.armR.rotation.y = 0; m.armL.rotation.z = -0.35; m.armL.rotation.x *= 0.5; }
    if (e.stun > 0) { m.body.rotation.x = -0.35; }
    const aiming = e.ai === 'aim' && e.stun <= 0;
    m.nock.visible = aiming && t > 0.5;
    const blink = aiming && e.aiT < 0.35 && Math.floor(e.aiT / 0.06) % 2 === 0;
    if (blink) m.nockMat.emissive.copy(DANGER_GLOW); else m.nockMat.emissive.setScalar(0);
    e.aim.visible = aiming;
    if (aiming) {
      e.aim.position.set(e.pos.x, 0, e.pos.z); e.aim.rotation.y = e.yaw;
      e.aimMat.opacity = e.aiT < 0.35 ? (blink ? 0.75 : 0.25) : 0.12 + 0.3 * (1 - e.aiT / A_AIM);
    }
    if (Math.hypot(e.pos.x, e.pos.z) > EDGE) e.startFall();
  }
}

// ---------- frecce ----------
export const arrows = [];
const ARROW_SHAFT = 0x7a4a26, TRAIL_OP = 0.6, TRAIL_GAP = 0.78;   // TRAIL_GAP: la scia inizia dietro le penne
// sfumatura della scia: piena vicino alla freccia, sparisce in coda (alphaMap legge il canale verde)
let fadeTex = null;
function trailFade() {
  if (fadeTex) return fadeTex;
  const c = document.createElement('canvas'); c.width = 1; c.height = 64;
  const x = c.getContext('2d'), gr = x.createLinearGradient(0, 0, 0, 64);
  gr.addColorStop(0, '#000'); gr.addColorStop(0.5, '#555'); gr.addColorStop(1, '#fff');   // in alto nel canvas (v=1, +y locale) = coda trasparente
  x.fillStyle = gr; x.fillRect(0, 0, 1, 64);
  return (fadeTex = new THREE.CanvasTexture(c));
}
function setTrail(a, len) { a.trail.scale.y = len; a.trail.position.z = -TRAIL_GAP - len / 2; }
function makeArrow() {
  const g = new THREE.Group(), shaftMat = lam(ARROW_SHAFT), fletchMat = lam(0xffffff);
  g.rotation.order = 'YXZ'; g.scale.setScalar(1.3);
  const pc = (w, h, d, mat, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.z = z; m.castShadow = true; g.add(m); return m; };
  pc(0.07, 0.07, 1.2, shaftMat, 0);
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.32, 8), lam(0xb7c2cb));   // punta conica
  tip.rotation.x = Math.PI / 2; tip.position.z = 0.76; tip.castShadow = true; g.add(tip);
  pc(0.03, 0.22, 0.26, fletchMat, -0.5); pc(0.22, 0.03, 0.26, fletchMat, -0.5);
  // scia: separata dalla freccia (parte dietro le penne), sfumata fino a sparire e assottigliata in coda
  const trailMat = new THREE.MeshBasicMaterial({color: PAL.danger, transparent: true, opacity: TRAIL_OP, depthWrite: false, side: THREE.DoubleSide, alphaMap: trailFade()});
  const tg = new THREE.PlaneGeometry(0.16, 1, 1, 6), tp = tg.attributes.position;
  for (let i = 0; i < tp.count; i++) tp.setX(i, tp.getX(i) * (1 - 0.7 * (tp.getY(i) + 0.5)));   // assottigliata in coda (+y locale = indietro)
  const trail = new THREE.Mesh(tg, trailMat);
  trail.rotation.x = -Math.PI / 2; g.add(trail);
  scene.add(g);
  return {g, shaftMat, fletchMat, trail, trailMat, v: new THREE.Vector3(), on: false};
}
function shootArrow(e) {
  let a = arrows.find(k => !k.on);
  if (!a) { a = makeArrow(); arrows.push(a); }
  // parte dalla mano con l'arco (a sinistra dell'arciere), verso il punto mirato
  const c = Math.cos(e.yaw), s = Math.sin(e.yaw), lx = -0.57, lz = 1.1;
  const x = e.pos.x + lx * c + lz * s, z = e.pos.z - lx * s + lz * c;
  let dx = (e.tx ?? P.pos.x) - x, dz = (e.tz ?? P.pos.z) - z;
  const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
  Object.assign(a, {on: true, t: 0, fall: false, deflected: false, owner: e, x0: x, z0: z});   // x0, z0: da dove è partita
  a.v.set(dx * ARROW_SPEED, 0, dz * ARROW_SPEED);
  a.g.position.set(x, 1.9, z); a.g.rotation.set(0, Math.atan2(dx, dz), 0); a.g.visible = true;
  a.shaftMat.color.setHex(ARROW_SHAFT); a.fletchMat.color.setHex(0xffffff);
  a.shaftMat.emissive.setScalar(0); a.trailMat.color.setHex(PAL.danger); a.trailMat.opacity = TRAIL_OP;
  setTrail(a, 2.8);
}
// il fendente del player intercetta le frecce in volo e le rilancia, molto più veloci
// (range / arc: dove intercetta; di base la portata dell'arma)
export function deflectArrows(range = P.stats.get('atkRange') + 0.6, arc = DEFLECT_ARC) {
  for (const a of arrows) {
    if (!a.on || a.fall || a.deflected) continue;
    const dx = a.g.position.x - P.pos.x, dz = a.g.position.z - P.pos.z, d = Math.hypot(dx, dz);
    if (d > range || angDiff(P.yaw, Math.atan2(dx, dz)) > arc) continue;
    if (ARROW_REFLECT_BACK) { turnArrow(a, backDir(a)); continue; }
    // rimbalzo a specchio sull'arco del fendente: la superficie è la curva attorno al player,
    // quindi la normale nel punto d'impatto è radiale (dal player verso la freccia)
    const nx = dx / (d || 1), nz = dz / (d || 1), vn = a.v.x * nx + a.v.z * nz;
    let rx = a.v.x, rz = a.v.z;
    if (vn < 0) { rx -= 2 * vn * nx; rz -= 2 * vn * nz; }   // in arrivo: riflessa
    else { rx += nx * vn; rz += nz * vn; }                 // già in uscita (di striscio): prosegue allontanandosi
    // effetto dello swing: la lama spazza da destra a sinistra e "taglia" la freccia in quel verso
    // (tangente all'arco nel punto d'impatto)
    const rl = Math.hypot(rx, rz) || 1;
    rx = rx / rl - nz * DEFLECT_SWING; rz = rz / rl + nx * DEFLECT_SWING;
    turnArrow(a, Math.atan2(rx, rz));
  }
}
// direzione di ritorno: esattamente all'indietro sulla sua traiettoria, verso il punto da cui è partita
export const backDir = a => Math.atan2(-a.v.x, -a.v.z);
// freccia respinta: diventa del player (azzurra), riparte molto più veloce nella direzione dir
export function turnArrow(a, dir) {
  a.deflected = true; a.t = 0;
  a.v.set(Math.sin(dir) * ARROW_SPEED * ARROW_DEFLECT, 0, Math.cos(dir) * ARROW_SPEED * ARROW_DEFLECT);
  a.g.rotation.y = dir;
  a.shaftMat.color.setHex(PAL.player); a.fletchMat.color.setHex(PAL.playerDark);
  a.shaftMat.emissive.setRGB(0.05, 0.25, 0.45);
  a.trailMat.color.setHex(PAL.player); a.trailMat.opacity = 0.75;
  setTrail(a, 4.2);
  emitSparks(a.g.position.x, a.g.position.y, a.g.position.z, 14);
  hitstop(0.06); shake(0.16);
  game.events.emit('arrowDeflected');
}
export function updateArrows(dt) {
  for (const a of arrows) {
    if (!a.on) continue;
    a.t += dt;
    const p = a.g.position;
    if (a.fall) {                                  // uscita dall'arena: precipita nel vuoto
      a.v.y -= GRAV * 0.6 * dt; p.addScaledVector(a.v, dt);
      a.g.rotation.x = Math.min(1.2, a.g.rotation.x + dt * 1.5);
      if (p.y < -40) { a.on = false; a.g.visible = false; }
      continue;
    }
    p.addScaledVector(a.v, dt);
    if (Math.hypot(p.x, p.z) > R + 1 || a.t > 10) { a.fall = true; a.trail.visible = false; continue; }
    a.trail.visible = true;
    const vx = a.v.x, vz = a.v.z, sp = Math.hypot(vx, vz) || 1;
    if (!a.deflected) {
      if (P.st === 'ground' && P.inv <= 0 && Math.hypot(P.pos.x - p.x, P.pos.z - p.z) < ARROW_HIT_R) {
        resolveHit(new Hit(a.owner, P, vx / sp, vz / sp, {ranged: true}));
        a.on = false; a.g.visible = false;
      }
    } else {
      for (const n of enemies) {
        if (!n.active || n.st !== 'ground' || Math.hypot(n.pos.x - p.x, n.pos.z - p.z) > ARROW_HIT_R + 0.2) continue;
        resolveHit(new Hit(null, n, vx / sp, vz / sp, {ranged: true, from: [p.x - vx / sp * 3, p.z - vz / sp * 3]}));   // come una spadata del player
        setImpact(0.07, 0.22);
        a.on = false; a.g.visible = false;
        break;
      }
    }
  }
}
// registro dei sistemi (core/systems.js): aggiornamento e pulizia a ogni nuova partita
system({name: 'arrows', phase: 'projectiles', order: 10, update: updateArrows, reset() { for (const a of arrows) { a.on = false; a.g.visible = false; } }});
