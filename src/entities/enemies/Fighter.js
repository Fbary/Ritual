// Ritual — Fighter (brigante): si avvicina, para i colpi in guardia, fendente con preavviso
import {DANGER_GLOW, PAL} from '../../data/palette.js';
import {EDGE} from '../../core.js';
import {game} from '../../core/game.js';
import {ease, lerpAngle} from '../../core/math.js';
import {ACTIVE_T, ATK_ARC, ATK_RANGE, ATK_T, FRICTION, F_CD, F_ORBIT, F_RECOVER, F_RETREAT, F_SPEED, F_TRIGGER, F_WINDUP, F_WINDUP_FAST, HIT_AT, LUNGE} from '../../data/tuning.js';
import {Hit, resolveHit} from '../../combat/Hit.js';
import {makeHumanoid, slashPose} from '../models.js';
import {P} from '../Player.js';
import {emitBlood} from '../../fx/blood.js';
import {CUT_Y, launchTop} from '../../fx/gore.js';
import {clash, inArc, knockDir, parry, showSweep} from '../../combat.js';
import {Enemy} from './Enemy.js';
const starGeo = new THREE.OctahedronGeometry(0.16, 0), starMat = new THREE.MeshBasicMaterial({color: 0xffd23a});
export class Fighter extends Enemy {
  constructor() {
    // gambe verde scuro, busto verde chiaro, cappuccio verde, spada bianca
    super('fighter', makeHumanoid({shirt: 0x86c96a, pants: 0x2d5a2b, skin: 0xd6dde3, dark: 0x22302a, hood: 0x4f8f3f,
                                   guard: 0x8d969e, blade: 0xeef2f5, fuller: 0xc3ccd3}));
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
    game.hitstop = Math.max(game.hitstop, 0.1); game.shake = Math.max(game.shake, 0.3);
    d.kill(false);
    launchTop(d, kx, kz);
  }
  onKilled() { this.stars.visible = false; }
  onFreeze() { super.onFreeze(); this.stars.visible = false; }
  step(dt) {
    const e = this;
    const m = e.m;
    e.cd -= dt; e.aiT -= dt;
    const dx = P.pos.x - e.pos.x, dz = P.pos.z - e.pos.z, dist = Math.hypot(dx, dz) || 0.001;
    const toP = Math.atan2(dx, dz);
    let blink = 0;

    if (game.state !== 'play' && e.ai !== 'idle') {   // player morto o caduto: i nemici si fermano
      e.ai = 'idle'; e.atkT = -1;
    }
    if (e.ai === 'idle' && e.stun <= 0) {
      const f = Math.exp(-6 * dt); e.vel.x *= f; e.vel.z *= f;
    } else if (e.stun > 0) {                       // sbalzato: nessun controllo, solo attrito
      e.stun -= dt;
      const f = Math.exp(-FRICTION * dt); e.vel.x *= f; e.vel.z *= f;
    } else if (e.ai === 'spawn') {
      e.vel.multiplyScalar(0.8);
      e.yaw = lerpAngle(e.yaw, toP, 1 - Math.exp(-4 * dt));
      if (e.aiT <= 0) e.ai = 'approach';
    } else if (e.ai === 'approach') {
      if (e.cd <= 0) {
        e.steer(dx, dz, F_SPEED, dt);
        if (dist < F_TRIGGER) { e.ai = 'windup'; e.aiT = F_WINDUP; }
      } else {
        // in ricarica: gira attorno al player a distanza
        const tx = -dz / dist * e.side, tz = dx / dist * e.side, radial = (dist - F_ORBIT) * 0.6;
        e.steer(tx + dx / dist * radial, tz + dz / dist * radial, F_SPEED * 0.6, dt);
        if (Math.random() < dt * 0.3) e.side *= -1;
      }
      if (Math.hypot(e.vel.x, e.vel.z) > 0.5) e.yaw = lerpAngle(e.yaw, e.cd <= 0 ? Math.atan2(e.vel.x, e.vel.z) : toP, 1 - Math.exp(-10 * dt));
    } else if (e.ai === 'windup') {
      // anticipation: si pianta, spada dritta davanti che lampeggia, segue il player con lo sguardo
      const f = Math.exp(-7 * dt); e.vel.x *= f; e.vel.z *= f;
      e.yaw = lerpAngle(e.yaw, toP, 1 - Math.exp(-8 * dt));
      blink = Math.floor((F_WINDUP - e.aiT) / (e.aiT < F_WINDUP_FAST ? 0.06 : 0.16)) % 2 === 0 ? 1 : 0;
      if (e.aiT <= 0) {
        e.ai = 'attack'; e.atkT = 0; e.cd = F_CD; e.didHit = false;
        e.vel.x += Math.sin(e.yaw) * LUNGE; e.vel.z += Math.cos(e.yaw) * LUNGE;
      }
    } else if (e.ai === 'attack') {
      // direzione bloccata durante il fendente: il player può schivare di lato
      const f = Math.exp(-5 * dt); e.vel.x *= f; e.vel.z *= f;
      const prev = e.atkT; e.atkT += dt;
      if (prev < HIT_AT && e.atkT >= HIT_AT) {
        showSweep(e);
        const pActive = P.st === 'ground' && P.atkT >= 0 && P.atkT <= ACTIVE_T && P.atkKind !== 'bash';   // l'elsa non incrocia le lame
        if (pActive && inArc(e, P, ATK_RANGE, ATK_ARC) && inArc(P, e, ATK_RANGE, ATK_ARC)) {
          clash(e);                                    // anche il player sta colpendo: le lame si incontrano
        } else if (P.st === 'ground' && P.inv <= 0 && inArc(e, P, ATK_RANGE - 0.2, ATK_ARC)) {
          const [kx, kz] = knockDir(e, P);
          resolveHit(new Hit(e, P, kx, kz));
        }
      }
      if (e.ai === 'attack' && e.atkT >= ATK_T) { e.atkT = -1; e.ai = 'recover'; e.aiT = F_RECOVER; }
    } else if (e.ai === 'daze') {
      // stordito: fermo, guardia abbassata, stelline sulla testa
      const f = Math.exp(-6 * dt); e.vel.x *= f; e.vel.z *= f;
      if (e.aiT <= 0) { e.ai = 'retreat'; e.aiT = F_RETREAT * 0.7; e.cd = Math.max(e.cd, 1); e.side = Math.random() < 0.5 ? 1 : -1; }
    } else if (e.ai === 'recover') {
      // recovery: fermo, lama appoggiata a terra. Totalmente scoperto
      const f = Math.exp(-14 * dt); e.vel.x *= f; e.vel.z *= f;
      if (e.aiT <= 0) { e.ai = 'retreat'; e.aiT = F_RETREAT; e.side = Math.random() < 0.5 ? 1 : -1; }
    } else if (e.ai === 'retreat') {
      // si allontana in diagonale, poi riapproccia
      const ax = -dx / dist, az = -dz / dist, tx = -az * e.side, tz = ax * e.side;
      e.steer(ax + tx * 0.7, az + tz * 0.7, F_SPEED * 0.9, dt);
      if (Math.hypot(e.vel.x, e.vel.z) > 0.5) e.yaw = lerpAngle(e.yaw, Math.atan2(e.vel.x, e.vel.z), 1 - Math.exp(-10 * dt));
      if (e.aiT <= 0) e.ai = 'approach';
    }

    e.pos.x += e.vel.x * dt; e.pos.z += e.vel.z * dt;
    const sp = Math.hypot(e.vel.x, e.vel.z);
    const amt = e.animateWalk(e.stun > 0 ? 0 : sp, dt, F_SPEED);
    m.body.rotation.z = 0;
    e.stars.visible = e.ai === 'daze';
    if (e.stars.visible) e.stars.rotation.y += dt * 6;
    if (e.atkT >= 0) slashPose(m, Math.min(1, e.atkT / ATK_T));
    else if (e.ai === 'windup') {
      // spada dritta, verticale davanti al volto
      const t = ease(Math.max(0, Math.min(1, (F_WINDUP - e.aiT) / 0.08)));
      m.armR.rotation.y = -0.35 * t; m.armR.rotation.x = -1.25 * t;
      m.sword.rotation.x = -1.85 * t; m.body.rotation.y = 0; m.body.rotation.x = -0.08;
      m.armL.rotation.x = -0.9 * t;
    } else if (e.ai === 'daze') {
      const w = Math.sin(game.tAlive * 5);
      m.armR.rotation.y = 0; m.armR.rotation.x = 0.25; m.sword.rotation.x = -0.4;
      m.armL.rotation.x = 0.2; m.body.rotation.y = 0;
      m.body.rotation.z = w * 0.12; m.body.rotation.x = 0.1 + Math.cos(game.tAlive * 5) * 0.06;
    } else if (e.ai === 'recover') {
      // lama ferma a terra, sul lato dove ha finito il fendente
      m.armR.rotation.y = -0.55; m.armR.rotation.x = -0.45; m.sword.rotation.x = -0.45;
      m.body.rotation.y = -0.3; m.body.rotation.x = 0.28; m.armL.rotation.x = 0.4;
      m.legL.rotation.x = 0.35; m.legR.rotation.x = -0.25;
    } else {
      // camminata: spada abbassata, punta verso terra davanti
      e.idleSwordPose(amt);
      m.armR.rotation.x = 0.1 + Math.sin(e.walk) * 0.2 * amt; m.sword.rotation.x = -0.85;
    }
    if (e.stun > 0) { m.body.rotation.x = -0.35; m.armL.rotation.x = -1.2; }
    if (blink) m.bladeMat.emissive.copy(DANGER_GLOW); else m.bladeMat.emissive.setScalar(0);   // anticipation: la lama lampeggia di rosso
    m.bladeMat.color.setHex(blink ? PAL.danger : 0xeef2f5);
    if (Math.hypot(e.pos.x, e.pos.z) > EDGE) e.startFall();
  }
}
