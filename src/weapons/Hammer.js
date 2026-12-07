// Ritual — il martello: grande, a due mani. Un solo colpo per ora: carica sopra la testa e schianto a terra davanti,
// area d'impatto circolare. Stesso danno e regole di spada e lancia (parry, scudi, scontro di lame, frecce),
// ma lento e con una spinta più forte. Due mani: lo scudo va sulla schiena (vedi Player.mountShield).
// Grammatica della testa: fasce azzurre = pronto, bianche = in ricarica.
import {game} from '../core/game.js';
import {ease} from '../core/math.js';
import {PAL} from '../data/palette.js';
import {HAMMER_AIM, HAMMER_CD, HAMMER_HIT_AT, HAMMER_KB, HAMMER_R, HAMMER_REACH, HAMMER_T} from '../data/tuning.js';
import {Hit, resolveHit} from '../combat/Hit.js';
import {HAMMER_IDLE, hammerPose, makeHammer, makeImpact, setHammerPose} from '../entities/models.js';
import {deflectArrows} from '../entities/enemies/Archer.js';
import {enemies} from '../entities/enemies/registry.js';
import {emitPebbles} from '../fx/debris.js';
import {Attack} from './Attack.js';
import {Weapon} from './Weapon.js';

const CLASH_FROM = HAMMER_HIT_AT - 0.12, CLASH_TO = HAMMER_HIT_AT + 0.04;   // il martello in discesa incrocia le lame
const DEFLECT_TO = HAMMER_HIT_AT + 0.1;

// ---------- colpo a terra ----------
class HammerSlam extends Attack {
  constructor(weapon) {
    super(weapon, 'slam');
    this.fx = makeImpact(PAL.player);
    this.fxW = makeImpact(0xff3a24);   // con la Furia
    this.cur = this.fx; this.r = HAMMER_R;
  }
  get duration() { return HAMMER_T; }
  get spentAt() { return 0.45; }
  get moveScale() { return 0.15; }   // il peso del martello: quasi fermi
  begin(p) { p.vel.x *= 0.4; p.vel.z *= 0.4; }
  step(p, prev, t) {
    if (prev < HAMMER_HIT_AT && t >= HAMMER_HIT_AT) this.hit(p);
    if (t >= HAMMER_HIT_AT && t <= DEFLECT_TO) deflectArrows(HAMMER_REACH + p.stats.get('atkRange') + 0.3, 55 * Math.PI / 180);
  }
  pose(m, u) { hammerPose(m, u); }
  clashes(t) { return t >= CLASH_FROM && t <= CLASH_TO; }
  // centro dell'impatto
  center(p) { return [p.pos.x + Math.sin(p.yaw) * HAMMER_REACH, p.pos.z + Math.cos(p.yaw) * HAMMER_REACH]; }
  hit(p) {
    const [cx, cz] = this.center(p), r = p.stats.get('atkRange');
    const fx = this.cur = p.has('wrath') ? this.fxW : this.fx;
    fx.g.position.set(cx, 0, cz); fx.g.visible = true; fx.t = 0; this.r = r;
    // il colpo a terra si sente anche a vuoto
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; emitPebbles(cx + Math.sin(a) * 0.5, cz + Math.cos(a) * 0.5, Math.sin(a), Math.cos(a), 2); }
    game.shake = Math.max(game.shake, 0.34);
    const fwx = Math.sin(p.yaw), fwz = Math.cos(p.yaw);
    let hit = false;
    for (const d of enemies) {
      if (!d.active || d.st !== 'ground' || d.hitId === game.atkId) continue;
      const dx = d.pos.x - cx, dz = d.pos.z - cz, dist = Math.hypot(dx, dz);
      if (dist > r) continue;
      d.hitId = game.atkId;
      // spinta: verso fuori dal punto d'impatto, sempre un po' in avanti
      let kx = fwx * 0.5 + (dist > 0.01 ? dx / dist : fwx) * 0.5, kz = fwz * 0.5 + (dist > 0.01 ? dz / dist : fwz) * 0.5;
      const l = Math.hypot(kx, kz) || 1; kx /= l; kz /= l;
      if (resolveHit(new Hit(p, d, kx, kz, {kb: HAMMER_KB})) === 'hit') hit = true;
    }
    if (hit) { game.hitstop = Math.max(game.hitstop, 0.09); game.shake = Math.max(game.shake, 0.42); game.events.emit('hitLanded'); }
    game.events.emit('groundSlam', {attack: this, hit});
  }
  update(p, dt) {
    for (const f of [this.fx, this.fxW]) {
      if (!f.g.visible) continue;
      f.t += dt;
      const r = this.r;
      f.disc.mesh.scale.setScalar(r);
      f.disc.mat.opacity = 0.7 * Math.max(0, 1 - f.t / 0.28);
      f.ring.mesh.scale.setScalar(r * (0.55 + 0.6 * ease(Math.min(1, f.t / 0.4))));
      f.ring.mat.opacity = 0.95 * Math.max(0, 1 - f.t / 0.5);
      if (f.t > 0.5) f.g.visible = false;
    }
  }
  reset(p) { this.fx.g.visible = false; this.fxW.g.visible = false; }
}

const BAND_READY = new THREE.Color(PAL.player), BAND_COOL = new THREE.Color(0xe4ebf0);
export class Hammer extends Weapon {
  constructor(owner) {
    super(owner, 'hammer', {cooldown: HAMMER_CD, stats: {atkRange: HAMMER_R, aimRange: HAMMER_AIM}});
    this.twoHanded = true;
    this.bandMat = new THREE.MeshLambertMaterial({color: PAL.player});
    this.mesh = makeHammer(this.bandMat); owner.m.sword.add(this.mesh);
    this.attacks.primary = new HammerSlam(this);   // niente secondario: tenendo premuto parte lo stesso colpo
    this.pop = 0;
  }
  show(on) {
    const m = this.owner.m;
    this.mesh.visible = on;
    m.armL.rotation.order = on ? 'YXZ' : 'XYZ';   // il braccio sinistro si chiude sul manico come il destro
    if (!on) { m.armL.rotation.y = 0; m.armR.rotation.y = 0; m.sword.rotation.z = 0; }
  }
  // impugnato a due mani, di traverso davanti al corpo
  idlePose(p, amt) {
    const b = Math.sin(p.walk) * 0.12 * amt;
    const body = [p.m.body.rotation.x, p.m.body.position.y, 0, p.m.legL.rotation.x, p.m.legR.rotation.x];   // dalla camminata
    setHammerPose(p.m, j => j >= 1 && j <= 5 ? body[j - 1] : j === 6 || j === 7 ? HAMMER_IDLE[j] + b : HAMMER_IDLE[j]);
  }
  setReady(ready) {
    super.setReady(ready);
    this.bandMat.color.copy(ready ? BAND_READY : BAND_COOL);
    if (ready) this.pop = 0.25;
  }
  update(p, dt) {
    super.update(p, dt);
    this.pop = Math.max(0, this.pop - dt);
    this.bandMat.emissive.setRGB(0.05, 0.25, 0.45).multiplyScalar(this.ready ? 0.6 + this.pop * 4 : 0);
  }
}
