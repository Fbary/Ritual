// Ritual — Archer: tiene le distanze, mira a lungo, scocca frecce lente che si possono deviare
import {DANGER_GLOW, PAL} from '../../data/palette.js';
import {ease} from '../../core/math.js';
import {AIM_LEN, A_AIM, A_CD, A_FAR, A_LOCK, A_LOOSE, A_NEAR, A_RANGE, A_SPEED} from '../../data/tuning/enemies.js';
import {scene} from '../../render/world.js';
import {makeFoe} from '../foes.js';
import {P} from '../Player.js';
import {emitBlood} from '../../fx/blood.js';
import {launchHead} from '../../fx/gore.js';
import {Enemy} from './Enemy.js';
import {hitstop, shake} from '../../core/juice.js';
import {shootArrow} from './arrows.js';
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
  onHurt() { this.go('move'); this.cd = Math.max(this.cd, 1.2); this.hideAim(); }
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
  get walkSpeed() { return A_SPEED; }
  // pose: arco alzato quanto dice lo stato (draw: 0 a riposo .. 1 in mira); in mira la linea a terra e la freccia incoccata
  animate(dt) {
    const e = this, m = e.m, st = STATES[e.ai], t = st.draw ? st.draw(e) : 0;
    m.body.rotation.y = 0; m.body.rotation.z = 0;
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
  }
}
// IA dell'Archer (core/StateMachine.js): spawn → move → aim → loose → move. Colpito o spinto: move
const STATES = {
  idle: { update(e, dt) { e.brake(6, dt); } },   // player morto o caduto: fermo
  spawn: {   // appena comparso: si gira verso il player
    then: 'move',
    update(e, dt, c) { e.vel.multiplyScalar(0.8); e.turnTo(c.toP, 4, dt); },
  },
  move: {   // vuole stare lontano: scappa se il player si avvicina, si riavvicina solo se è troppo lontano
    update(e, dt, c) {
      const {dist} = c, ux = c.dx / dist, uz = c.dz / dist, tx = -uz * e.side, tz = ux * e.side;
      let mx, mz, sp = A_SPEED;
      if (dist < A_NEAR) { mx = -ux + tx * 0.35; mz = -uz + tz * 0.35; }
      else if (dist > A_FAR) { mx = ux; mz = uz; sp *= 0.7; }
      else { mx = tx; mz = tz; sp *= 0.35; }
      e.steer(mx, mz, sp, dt);
      if (Math.random() < dt * 0.25) e.side *= -1;
      e.turnTo(c.toP, 8, dt);      // arretra guardando il bersaglio
      if (e.cd <= 0 && dist < A_RANGE) return 'aim';
    },
  },
  aim: {   // anticipation: piantato, arco alzato, linea di mira. Negli ultimi istanti la mira si blocca
    t: A_AIM, then: 'loose',
    update(e, dt, c) {
      e.brake(8, dt);
      if (e.aiT > A_LOCK) { e.turnTo(c.toP, 10, dt); e.tx = P.pos.x; e.tz = P.pos.z; }
    },
    draw: e => ease(Math.min(1, (A_AIM - e.aiT) / 0.25)),
  },
  loose: {   // scocca, poi abbassa l'arco
    t: A_LOOSE,
    enter(e) { shootArrow(e); e.cd = A_CD[0] + Math.random() * (A_CD[1] - A_CD[0]); },
    update(e, dt) {
      e.brake(8, dt);
      if (e.aiT <= 0) { e.side = Math.random() < 0.5 ? 1 : -1; return 'move'; }
    },
    draw: e => Math.max(0, e.aiT / A_LOOSE),
  },
};
Archer.STATES = STATES;
