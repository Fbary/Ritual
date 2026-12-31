// Ritual — Fighter (brigante): si avvicina, para i colpi in guardia, fendente con preavviso
import {DANGER_GLOW, PAL} from '../../data/palette.js';
import {game} from '../../core/game.js';
import {ease, lerpAngle} from '../../core/math.js';
import {ACTIVE_T, ATK_ARC, ATK_RANGE, ATK_T, F_CD, F_ORBIT, F_RECOVER, F_RETREAT, F_SPEED, F_TRIGGER, F_WINDUP, F_WINDUP_FAST, F_DAZE, HIT_AT, LUNGE} from '../../data/tuning.js';
import {Hit, resolveHit} from '../../combat/Hit.js';
import {slashPose} from '../models.js';
import {makeFoe} from '../foes.js';
import {P} from '../Player.js';
import {emitBlood} from '../../fx/blood.js';
import {CUT_Y, launchTop} from '../../fx/gore.js';
import {clash, inArc, knockDir, parry, showSweep} from '../../combat.js';
import {Enemy} from './Enemy.js';
import {hitstop, shake} from '../../core/juice.js';
const starGeo = new THREE.OctahedronGeometry(0.16, 0), starMat = new THREE.MeshBasicMaterial({color: 0xffd23a});
export class Fighter extends Enemy {
  constructor() {
    // gambe verde scuro, busto verde chiaro, cappuccio verde, spada bianca
    super('fighter', makeFoe('fighter'));
    // stelline dello stordimento: girano sopra la testa
    this.stars = new THREE.Group(); this.stars.position.y = 2.45; this.stars.visible = false;
    for (let k = 0; k < 4; k++) {
      const st = new THREE.Mesh(starGeo, starMat), a = k / 4 * Math.PI * 2;
      st.position.set(Math.cos(a) * 0.55, (k % 2) * 0.12, Math.sin(a) * 0.55); this.stars.add(st);
    }
    this.m.body.add(this.stars);
  }
  // in guardia: parry; con la lama attiva: scontro di lame
  blockHit(hit) {
    if (hit.ranged) return false;
    if (this.ai === 'windup') { parry(this); return true; }
    if (this.ai === 'attack' && this.atkT >= 0 && this.atkT <= ACTIVE_T) { clash(this); return true; }
    return false;
  }
  // ultimo colpo: tagliato a metà, il busto vola via, le gambe restano
  die(kx, kz) {
    const d = this;
    d.vel.set(0, 0, 0); d.flash = 0.14; d.atkT = -1;
    emitBlood(d.pos.x, 1.3, d.pos.z, kx, kz, 14);
    d.fount = 0.45; d.fountY = CUT_Y; d.splatAt = [d.pos.x, d.pos.z]; d.cut = true;
    hitstop(0.1); shake(0.3);
    d.kill(false);
    launchTop(d, kx, kz);
  }
  onKilled() { this.stars.visible = false; }
  onFreeze() { super.onFreeze(); this.stars.visible = false; }
  get walkSpeed() { return F_SPEED; }
  // pose: il fendente finché dura (atkT), altrimenti quella dello stato, altrimenti la camminata con la spada bassa
  animate(dt, c, amt) {
    const e = this, m = e.m;
    m.body.rotation.z = 0;
    e.stars.visible = e.ai === 'daze';
    if (e.stars.visible) e.stars.rotation.y += dt * 6;
    const pose = STATES[e.ai].pose;
    if (e.atkT >= 0) slashPose(m, Math.min(1, e.atkT / ATK_T));
    else if (pose) pose(e, m);
    else {
      e.idleSwordPose(amt);
      m.armR.rotation.x = 0.1 + Math.sin(e.walk) * 0.2 * amt; m.sword.rotation.x = -0.85;
    }
    if (e.stun > 0) { m.body.rotation.x = -0.35; m.armL.rotation.x = -1.2; }
    if (c.blink) m.bladeMat.emissive.copy(DANGER_GLOW); else m.bladeMat.emissive.setScalar(0);   // anticipation: la lama lampeggia di rosso
    m.bladeMat.color.setHex(c.blink ? PAL.danger : 0xeef2f5);
  }
}
const drag = (e, k, dt) => { const f = Math.exp(-k * dt); e.vel.x *= f; e.vel.z *= f; };   // frenata
const turn = (e, yaw, k, dt) => { e.yaw = lerpAngle(e.yaw, yaw, 1 - Math.exp(-k * dt)); };
// IA del Fighter (core/StateMachine.js): spawn → approach → windup → attack → recover → retreat → approach.
// Parato in guardia due volte: daze (combat.js parry); scontro di lame: retreat (combat.js clash); colpito o spinto: approach (Enemy)
const STATES = {
  idle: {   // player morto o caduto: fermo
    enter(e) { e.atkT = -1; },
    update(e, dt) { drag(e, 6, dt); },
  },
  spawn: {   // appena comparso: si gira verso il player
    then: 'approach',
    update(e, dt, c) { e.vel.multiplyScalar(0.8); turn(e, c.toP, 4, dt); },
  },
  approach: {   // si avvicina e, a distanza, parte la guardia; in ricarica gira attorno al player
    update(e, dt, c) {
      const {dx, dz, dist} = c;
      let next = null;
      if (e.cd <= 0) {
        e.steer(dx, dz, F_SPEED, dt);
        if (dist < F_TRIGGER) next = 'windup';
      } else {
        const tx = -dz / dist * e.side, tz = dx / dist * e.side, radial = (dist - F_ORBIT) * 0.6;
        e.steer(tx + dx / dist * radial, tz + dz / dist * radial, F_SPEED * 0.6, dt);
        if (Math.random() < dt * 0.3) e.side *= -1;
      }
      if (Math.hypot(e.vel.x, e.vel.z) > 0.5) turn(e, e.cd <= 0 ? Math.atan2(e.vel.x, e.vel.z) : c.toP, 10, dt);
      return next;
    },
  },
  windup: {   // anticipation: si pianta, spada dritta davanti che lampeggia, segue il player con lo sguardo (qui para: blockHit)
    t: F_WINDUP, then: 'attack',
    update(e, dt, c) {
      drag(e, 7, dt); turn(e, c.toP, 8, dt);
      c.blink = Math.floor((F_WINDUP - e.aiT) / (e.aiT < F_WINDUP_FAST ? 0.06 : 0.16)) % 2 === 0 ? 1 : 0;
    },
    pose(e, m) {   // spada dritta, verticale davanti al volto
      const t = ease(Math.max(0, Math.min(1, (F_WINDUP - e.aiT) / 0.08)));
      m.armR.rotation.y = -0.35 * t; m.armR.rotation.x = -1.25 * t;
      m.sword.rotation.x = -1.85 * t; m.body.rotation.y = 0; m.body.rotation.x = -0.08;
      m.armL.rotation.x = -0.9 * t;
    },
  },
  attack: {   // fendente con affondo; direzione bloccata: il player può schivare di lato
    enter(e) {
      e.atkT = 0; e.cd = F_CD; e.didHit = false;
      e.vel.x += Math.sin(e.yaw) * LUNGE; e.vel.z += Math.cos(e.yaw) * LUNGE;
    },
    update(e, dt) {
      drag(e, 5, dt);
      const prev = e.atkT; e.atkT += dt;
      if (prev < HIT_AT && e.atkT >= HIT_AT) {
        showSweep(e);
        const pActive = P.st === 'ground' && P.bladeActive;   // la mossa del player ha la lama attiva (l'elsa no)
        if (pActive && inArc(e, P, ATK_RANGE, ATK_ARC) && inArc(P, e, ATK_RANGE, ATK_ARC)) {
          clash(e);                                    // anche il player sta colpendo: le lame si incontrano (→ retreat)
        } else if (P.st === 'ground' && P.inv <= 0 && inArc(e, P, ATK_RANGE - 0.2, ATK_ARC)) {
          const [kx, kz] = knockDir(e, P);
          resolveHit(new Hit(e, P, kx, kz));
        }
      }
      if (e.atkT >= ATK_T) return 'recover';
    },
  },
  recover: {   // lama appoggiata a terra: fermo e totalmente scoperto
    t: F_RECOVER,
    enter(e) { e.atkT = -1; },
    update(e, dt) {
      drag(e, 14, dt);
      if (e.aiT <= 0) { e.side = Math.random() < 0.5 ? 1 : -1; return 'retreat'; }
    },
    pose(e, m) {   // lama ferma a terra, sul lato dove ha finito il fendente
      m.armR.rotation.y = -0.55; m.armR.rotation.x = -0.45; m.sword.rotation.x = -0.45;
      m.body.rotation.y = -0.3; m.body.rotation.x = 0.28; m.armL.rotation.x = 0.4;
      m.legL.rotation.x = 0.35; m.legR.rotation.x = -0.25;
    },
  },
  daze: {   // stordito dalle parate: fermo, guardia abbassata, stelline sulla testa; poi una ritirata più corta
    t: F_DAZE,
    enter(e) { e.atkT = -1; },
    update(e, dt) {
      drag(e, 6, dt);
      if (e.aiT <= 0) { e.go('retreat', F_RETREAT * 0.7); e.cd = Math.max(e.cd, 1); e.side = Math.random() < 0.5 ? 1 : -1; }
    },
    pose(e, m) {
      const w = Math.sin(game.tAlive * 5);
      m.armR.rotation.y = 0; m.armR.rotation.x = 0.25; m.sword.rotation.x = -0.4;
      m.armL.rotation.x = 0.2; m.body.rotation.y = 0;
      m.body.rotation.z = w * 0.12; m.body.rotation.x = 0.1 + Math.cos(game.tAlive * 5) * 0.06;
    },
  },
  retreat: {   // si allontana in diagonale, poi riapproccia
    t: F_RETREAT, then: 'approach',
    update(e, dt, c) {
      const ax = -c.dx / c.dist, az = -c.dz / c.dist, tx = -az * e.side, tz = ax * e.side;
      e.steer(ax + tx * 0.7, az + tz * 0.7, F_SPEED * 0.9, dt);
      if (Math.hypot(e.vel.x, e.vel.z) > 0.5) turn(e, Math.atan2(e.vel.x, e.vel.z), 10, dt);
    },
  },
};
Fighter.STATES = STATES;
