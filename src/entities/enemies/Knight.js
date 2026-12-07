// Ritual — Knight: lento, gira piano, scudo sempre davanti
// lo scudo para i colpi frontali; il corpo si colpisce solo in recovery o alle spalle
import {DANGER_GLOW, PAL} from '../../data/palette.js';
import {EDGE} from '../../core.js';
import {game} from '../../core/game.js';
import {angDiff, ease, lerpAngle} from '../../core/math.js';
import {ATK_ARC, ATK_RANGE, ATK_T, FRICTION, F_WINDUP_FAST, HIT_AT, K_ATK_T, K_CD, K_GUARD_ARC, K_HOLD, K_RECOVER, K_SHIELD_HP, K_SPEED, K_SPEED_BROKEN, K_TRIGGER, K_TURN_BROKEN, K_TURN_FAST, K_TURN_SNAP, K_TURN_STEP, K_WINDUP, LUNGE, PARRY_KB, PARRY_STAGGER, SHIELD_COLOR, SHIELD_WORN} from '../../data/tuning.js';
import {Hit, resolveHit} from '../../combat/Hit.js';
import {lam} from '../../render/world.js';
import {makeHumanoid, makeShield, slashPose} from '../models.js';
import {P} from '../Player.js';
import {emitBlood} from '../../fx/blood.js';
import {splitKnight} from '../../fx/gore.js';
import {emitSparks, inArc, knockDir, showSweep} from '../../combat.js';
import {Enemy} from './Enemy.js';
export const shardMat = new THREE.MeshLambertMaterial({color: SHIELD_COLOR, flatShading: true});
export class Knight extends Enemy {
  constructor() {
    // armatura argentata, elmo chiuso con pennacchio azzurro, spada e grande scudo azzurrino
    super('knight', makeHumanoid({shirt: 0xb8c0c8, pants: 0x6e7781, skin: 0xd6dde3, dark: 0x2a3038, helm: 0xc9d0d7, plume: 0x4fb8ff,
                                  guard: 0x9aa4ad, blade: 0xeef2f5, fuller: 0xc3ccd3}));
    // scudo agganciato al busto, sempre davanti
    this.shieldMat = lam(SHIELD_COLOR);
    const sg = makeShield(this.shieldMat); sg.position.set(-0.08, 1.3, 0.52); this.m.body.add(sg);
    this.shieldG = sg;
  }
  onSpawn() {                                        // scudo nuovo
    const F = this;
    F.shield = true; F.shieldHp = K_SHIELD_HP; F.shFlash = 0; F.shieldT = 0; F.turnT = K_TURN_STEP * Math.random(); F.snap = 0;
    F.shieldG.visible = true; F.shieldMat.color.setHex(SHIELD_COLOR);
  }
  shieldBlocks(sx, sz) {
    const d = this;
    if (!d.shield || d.ai === 'recover') return false;   // in recovery è scoperto
    return angDiff(d.yaw, Math.atan2(sx - d.pos.x, sz - d.pos.z)) < K_GUARD_ARC;
  }
  // colpo d'elsa sullo scudo: lo scudo non si consuma, ma il colpo lo sbilancia lo stesso
  shove(kx, kz) {
    if (this.shieldBlocks(P.pos.x, P.pos.z)) { emitSparks(this.pos.x + Math.sin(this.yaw) * 0.9, 1.6, this.pos.z + Math.cos(this.yaw) * 0.9, 10); this.shFlash = 0.12; }
    super.shove(kx, kz);
  }
  blockHit(hit) {
    if (!this.shieldBlocks(hit.from[0], hit.from[1])) return false;
    this.shieldHit(hit.kx, hit.kz);
    return true;
  }
  // colpo parato dallo scudo: lo scudo si consuma e alla fine si rompe
  shieldHit(kx, kz) {
    const d = this;
    const px = d.pos.x + Math.sin(d.yaw) * 0.9, pz = d.pos.z + Math.cos(d.yaw) * 0.9;
    emitSparks(px, 1.6, pz, 16);
    d.vel.x = kx * PARRY_KB; d.vel.z = kz * PARRY_KB;           // spinto indietro come nel parry
    if (d.ai !== 'attack') { d.stun = Math.max(d.stun, PARRY_STAGGER); d.aiT = Math.max(d.aiT, PARRY_STAGGER + 0.3); }
    d.shFlash = 0.16; d.shieldHp--;
    d.shieldMat.color.setHex(SHIELD_COLOR).lerp(SHIELD_WORN, 1 - d.shieldHp / K_SHIELD_HP);   // si consuma a ogni colpo
    P.vel.x *= 0.3; P.vel.z *= 0.3;
    game.hitstop = 0.075; game.shake = 0.2;
    game.events.emit('shieldHit');
    if (d.shieldHp <= 0) {                                       // scudo distrutto
      d.shield = false; d.shieldG.visible = false;
      emitSparks(px, 1.4, pz, 30);
      emitBlood(px, 1.3, pz, kx, kz, 18, shardMat);
      game.hitstop = 0.1; game.shake = 0.3;
    }
  }
  // ultimo colpo: tagliato a metà, le metà volano via divergenti; rallentatore e onda d'urto
  die(kx, kz) {
    const d = this;
    d.vel.set(0, 0, 0); d.flash = 0.2; d.atkT = -1;
    d.splatAt = [d.pos.x, d.pos.z]; d.shattered = true;
    d.kill(false);           // prima: se lo scudo è intatto viene nascosto (cade come oggetto)
    splitKnight(d, kx, kz);
  }
  onKilled() { if (this.shield) this.shieldG.visible = false; }   // lo scudo intatto cade a terra come oggetto
  step(dt) {
    const e = this;
    const m = e.m;
    e.cd -= dt; e.aiT -= dt;
    const dx = P.pos.x - e.pos.x, dz = P.pos.z - e.pos.z, dist = Math.hypot(dx, dz) || 0.001;
    const toP = Math.atan2(dx, dz);
    const speed = e.shield ? K_SPEED : K_SPEED_BROKEN;
    // rotazione: con lo scudo a scatti (resta fermo, poi si gira di colpo verso il player), senza scudo continua
    const face = () => {
      if (!e.shield) { e.yaw = lerpAngle(e.yaw, toP, 1 - Math.exp(-K_TURN_BROKEN * dt)); return; }
      e.turnT -= dt;
      if (e.turnT <= 0) { e.turnT = K_TURN_STEP; e.snap = K_TURN_SNAP; }
      if (e.snap > 0) { e.snap -= dt; e.yaw = lerpAngle(e.yaw, toP, 1 - Math.exp(-K_TURN_FAST * dt)); }
    };
    let blink = 0;
    if (game.state !== 'play' && e.ai !== 'idle') { e.ai = 'idle'; e.atkT = -1; }
    if (e.ai === 'idle' && e.stun <= 0) {
      const f = Math.exp(-6 * dt); e.vel.x *= f; e.vel.z *= f;
    } else if (e.stun > 0) {
      e.stun -= dt;
      const f = Math.exp(-FRICTION * dt); e.vel.x *= f; e.vel.z *= f;
    } else if (e.ai === 'spawn') {
      e.vel.multiplyScalar(0.8);
      e.yaw = lerpAngle(e.yaw, toP, 1 - Math.exp(-4 * dt));
      if (e.aiT <= 0) e.ai = 'approach';
    } else if (e.ai === 'approach') {
      // avanza verso il player (in ricarica si ferma a breve distanza); lo sguardo lo segue lentamente
      if (e.cd <= 0 || dist > K_HOLD + 0.6) {
        if (e.shield) {
          // avanza solo nella direzione in cui guarda, e solo se è rivolto verso il player:
          // più è girato altrove, più rallenta (oltre ~70° si ferma e aspetta lo scatto)
          const al = Math.max(0, Math.cos(angDiff(e.yaw, toP)) - 0.35) / 0.65;
          e.steer(Math.sin(e.yaw), Math.cos(e.yaw), speed * al, dt);
        } else e.steer(dx, dz, speed, dt);
      }
      else { const f = Math.exp(-6 * dt); e.vel.x *= f; e.vel.z *= f; }
      face();
      if (e.cd <= 0 && dist < K_TRIGGER && angDiff(e.yaw, toP) < 0.6) { e.ai = 'windup'; e.aiT = K_WINDUP; }
    } else if (e.ai === 'windup') {
      const f = Math.exp(-7 * dt); e.vel.x *= f; e.vel.z *= f;
      if (!e.shield) face();                  // con lo scudo, in anticipation la direzione resta bloccata
      blink = Math.floor((K_WINDUP - e.aiT) / (e.aiT < F_WINDUP_FAST ? 0.06 : 0.16)) % 2 === 0 ? 1 : 0;
      if (e.aiT <= 0) {
        e.ai = 'attack'; e.atkT = 0; e.cd = K_CD;
        e.vel.x += Math.sin(e.yaw) * LUNGE * 0.7; e.vel.z += Math.cos(e.yaw) * LUNGE * 0.7;
      }
    } else if (e.ai === 'attack') {
      const f = Math.exp(-5 * dt); e.vel.x *= f; e.vel.z *= f;
      const hitAt = K_ATK_T * HIT_AT / ATK_T, prev = e.atkT; e.atkT += dt;
      if (prev < hitAt && e.atkT >= hitAt) {
        showSweep(e);
        if (P.st === 'ground' && P.inv <= 0 && inArc(e, P, ATK_RANGE - 0.2, ATK_ARC)) { const [kx, kz] = knockDir(e, P); resolveHit(new Hit(e, P, kx, kz)); }
      }
      if (e.atkT >= K_ATK_T) { e.atkT = -1; e.ai = 'recover'; e.aiT = K_RECOVER; }
    } else if (e.ai === 'recover') {
      const f = Math.exp(-14 * dt); e.vel.x *= f; e.vel.z *= f;
      if (e.aiT <= 0) e.ai = 'approach';
    }
    e.pos.x += e.vel.x * dt; e.pos.z += e.vel.z * dt;
    const sp = Math.hypot(e.vel.x, e.vel.z);
    const amt = e.animateWalk(e.stun > 0 ? 0 : sp, dt, K_SPEED);
    m.body.rotation.z = 0;
    if (e.atkT >= 0) slashPose(m, Math.min(1, e.atkT / K_ATK_T));
    else if (e.ai === 'windup') {
      const t = ease(Math.max(0, Math.min(1, (K_WINDUP - e.aiT) / 0.1)));
      m.armR.rotation.y = -0.35 * t; m.armR.rotation.x = -1.25 * t;
      m.sword.rotation.x = -1.85 * t; m.body.rotation.y = 0; m.body.rotation.x = -0.08;
    } else if (e.ai === 'recover') {
      m.armR.rotation.y = -0.55; m.armR.rotation.x = -0.45; m.sword.rotation.x = -0.45;
      m.body.rotation.y = -0.3; m.body.rotation.x = 0.28;
      m.legL.rotation.x = 0.35; m.legR.rotation.x = -0.25;
    } else {
      e.idleSwordPose(amt);
      m.armR.rotation.x = 0.1 + Math.sin(e.walk) * 0.2 * amt; m.sword.rotation.x = -0.85;
    }
    // scudo: tenuto davanti; in recovery si abbassa di lato (scoperto)
    if (e.shield) {
      m.armL.rotation.x = -1.0;
      e.shieldT += ((e.ai === 'recover' ? 1 : 0) - e.shieldT) * Math.min(1, dt * 12);
      const sg = e.shieldG;
      // protetto: davanti, inclinato all'indietro per mostrare la faccia; scoperto: si apre verso l'esterno
      const u = e.shieldT;
      sg.rotation.x = -0.45 * (1 - u) + 0.2 * u; sg.rotation.y = -1.25 * u;
      sg.position.set(-0.08 - 0.5 * u, 1.3 - 0.2 * u, 0.52 - 0.35 * u);
      e.shFlash -= dt;
      e.shieldMat.emissive.setScalar(e.shFlash > 0 ? 0.85 : 0);
    }
    if (e.stun > 0) m.body.rotation.x = -0.35;
    if (blink) m.bladeMat.emissive.copy(DANGER_GLOW); else m.bladeMat.emissive.setScalar(0);   // anticipation: la lama lampeggia di rosso
    m.bladeMat.color.setHex(blink ? PAL.danger : 0xeef2f5);
    if (Math.hypot(e.pos.x, e.pos.z) > EDGE) e.startFall();
  }
}
