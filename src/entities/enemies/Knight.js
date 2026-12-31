// Ritual — Knight: lento, gira piano, scudo sempre davanti
// lo scudo para i colpi frontali; il corpo si colpisce solo in recovery o alle spalle
import {DANGER_GLOW, PAL} from '../../data/palette.js';
import {game} from '../../core/game.js';
import {angDiff, ease} from '../../core/math.js';
import {ATK_ARC, ATK_RANGE, ATK_T, HIT_AT, LUNGE, PARRY_KB, PARRY_STAGGER} from '../../data/tuning/combat.js';
import {SHIELD_COLOR, SHIELD_WORN} from '../../data/tuning/player.js';
import {F_WINDUP_FAST, K_ATK_T, K_CD, K_GUARD_ARC, K_HOLD, K_RECOVER, K_SHIELD_HP, K_SPEED, K_SPEED_BROKEN, K_TRIGGER,
  K_TURN_BROKEN, K_TURN_FAST, K_TURN_SNAP, K_TURN_STEP, K_WINDUP} from '../../data/tuning/enemies.js';
import {Hit, resolveHit} from '../../combat/Hit.js';
import {lam} from '../../render/world.js';
import {makeShield, shardMat, slashPose} from '../models.js';
import {makeFoe} from '../foes.js';
import {P} from '../Player.js';
import {emitBlood} from '../../fx/blood.js';
import {splitKnight} from '../../fx/gore.js';
import {inArc, knockDir, showSweep} from '../../combat.js';
import {Enemy} from './Enemy.js';
import {setImpact} from '../../core/juice.js';
import {emitSparks} from '../../fx/sparks.js';
export class Knight extends Enemy {
  constructor() {
    // armatura argentata, elmo chiuso con pennacchio azzurro, spada e grande scudo azzurrino
    super('knight', makeFoe('knight'));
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
  shove(kx, kz, force, src) {
    if (this.shieldBlocks(P.pos.x, P.pos.z)) { emitSparks(this.pos.x + Math.sin(this.yaw) * 0.9, 1.6, this.pos.z + Math.cos(this.yaw) * 0.9, 10); }
    super.shove(kx, kz, force, src);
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
    setImpact(0.075, 0.2);
    game.events.emit('shieldHit');
    if (d.shieldHp <= 0) {                                       // scudo distrutto
      d.shield = false; d.shieldG.visible = false;
      emitSparks(px, 1.4, pz, 30);
      emitBlood(px, 1.3, pz, kx, kz, 18, shardMat);
      setImpact(0.1, 0.3);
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
  get walkSpeed() { return K_SPEED; }
  // rotazione: con lo scudo a scatti (resta fermo, poi si gira di colpo verso il player), senza scudo continua
  face(yaw, dt) {
    const e = this;
    if (!e.shield) { e.turnTo(yaw, K_TURN_BROKEN, dt); return; }
    e.turnT -= dt;
    if (e.turnT <= 0) { e.turnT = K_TURN_STEP; e.snap = K_TURN_SNAP; }
    if (e.snap > 0) { e.snap -= dt; e.turnTo(yaw, K_TURN_FAST, dt); }
  }
  // pose: il fendente finché dura (atkT), altrimenti quella dello stato, altrimenti la camminata con la spada bassa; poi lo scudo
  animate(dt, c, amt) {
    const e = this, m = e.m;
    m.body.rotation.z = 0;
    const pose = STATES[e.ai].pose;
    if (e.atkT >= 0) slashPose(m, Math.min(1, e.atkT / K_ATK_T));
    else if (pose) pose(e, m);
    else {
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
    if (c.blink) m.bladeMat.emissive.copy(DANGER_GLOW); else m.bladeMat.emissive.setScalar(0);   // anticipation: la lama lampeggia di rosso
    m.bladeMat.color.setHex(c.blink ? PAL.danger : 0xeef2f5);
  }
}
const HIT_T = K_ATK_T * HIT_AT / ATK_T;   // istante del colpo dentro il fendente (più lento di quello del Fighter)
// IA del Knight (core/StateMachine.js): spawn → approach → windup → attack → recover (scoperto) → approach.
// Colpito o spinto: approach (Enemy)
const STATES = {
  idle: {   // player morto o caduto: fermo
    enter(e) { e.atkT = -1; },
    update(e, dt) { e.brake(6, dt); },
  },
  spawn: {   // appena comparso: si gira verso il player
    then: 'approach',
    update(e, dt, c) { e.vel.multiplyScalar(0.8); e.turnTo(c.toP, 4, dt); },
  },
  approach: {   // avanza verso il player (in ricarica si ferma a breve distanza); lo sguardo lo segue lentamente
    update(e, dt, c) {
      const speed = e.shield ? K_SPEED : K_SPEED_BROKEN;
      if (e.cd > 0 && c.dist <= K_HOLD + 0.6) e.brake(6, dt);
      else if (e.shield) {
        // avanza solo nella direzione in cui guarda, e solo se è rivolto verso il player:
        // più è girato altrove, più rallenta (oltre ~70° si ferma e aspetta lo scatto)
        const al = Math.max(0, Math.cos(angDiff(e.yaw, c.toP)) - 0.35) / 0.65;
        e.steer(Math.sin(e.yaw), Math.cos(e.yaw), speed * al, dt);
      } else e.steer(c.dx, c.dz, speed, dt);
      e.face(c.toP, dt);
      if (e.cd <= 0 && c.dist < K_TRIGGER && angDiff(e.yaw, c.toP) < 0.6) return 'windup';
    },
  },
  windup: {   // anticipation: spada dritta che lampeggia; con lo scudo la direzione resta bloccata
    t: K_WINDUP, then: 'attack',
    update(e, dt, c) {
      e.brake(7, dt);
      if (!e.shield) e.face(c.toP, dt);
      c.blink = Math.floor((K_WINDUP - e.aiT) / (e.aiT < F_WINDUP_FAST ? 0.06 : 0.16)) % 2 === 0 ? 1 : 0;
    },
    pose(e, m) {
      const t = ease(Math.max(0, Math.min(1, (K_WINDUP - e.aiT) / 0.1)));
      m.armR.rotation.y = -0.35 * t; m.armR.rotation.x = -1.25 * t;
      m.sword.rotation.x = -1.85 * t; m.body.rotation.y = 0; m.body.rotation.x = -0.08;
    },
  },
  attack: {   // fendente con un affondo più corto; direzione bloccata
    enter(e) {
      e.atkT = 0; e.cd = K_CD;
      e.vel.x += Math.sin(e.yaw) * LUNGE * 0.7; e.vel.z += Math.cos(e.yaw) * LUNGE * 0.7;
    },
    update(e, dt) {
      e.brake(5, dt);
      const prev = e.atkT; e.atkT += dt;
      if (prev < HIT_T && e.atkT >= HIT_T) {
        showSweep(e);
        if (P.st === 'ground' && P.inv <= 0 && inArc(e, P, ATK_RANGE - 0.2, ATK_ARC)) { const [kx, kz] = knockDir(e, P); resolveHit(new Hit(e, P, kx, kz)); }
      }
      if (e.atkT >= K_ATK_T) return 'recover';
    },
  },
  recover: {   // lama a terra e scudo di lato: qui il corpo è scoperto (shieldBlocks)
    t: K_RECOVER, then: 'approach',
    enter(e) { e.atkT = -1; },
    update(e, dt) { e.brake(14, dt); },
    pose(e, m) {
      m.armR.rotation.y = -0.55; m.armR.rotation.x = -0.45; m.sword.rotation.x = -0.45;
      m.body.rotation.y = -0.3; m.body.rotation.x = 0.28;
      m.legL.rotation.x = 0.35; m.legR.rotation.x = -0.25;
    },
  },
};
Knight.STATES = STATES;
