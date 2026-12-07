// Ritual — la lancia: affondo lungo e stretto (danno) e spazzata che spinge via e fa rinculare (solo spinta).
// Rispetto alla spada: colpisce più lontano ma bisogna mirare; la sua mobilità porta fuori dalla mischia, non dentro.
// Grammatica della punta: azzurra = pronta, bianca = in ricarica.
import {game} from '../core/game.js';
import {ease} from '../core/math.js';
import {PAL} from '../data/palette.js';
import {ACTIVE_T, ATK_CD, ATK_T, HIT_AT, LUNGE, RECOIL_AT, RECOIL_T, RECOIL_V, SPEAR_AIM, SPEAR_RANGE, SPEAR_WIDTH,
        SWEEP_ARC, SWEEP_HIT_AT, SWEEP_HIT_END, SWEEP_RANGE, SWEEP_T} from '../data/tuning.js';
import {Hit, resolveHit} from '../combat/Hit.js';
import {inArc, knockDir, showSweep} from '../combat.js';
import {makeSpear, makeStab, makeSweep, spearSweepPose, thrustPose} from '../entities/models.js';
import {deflectArrows} from '../entities/enemies/Archer.js';
import {enemies} from '../entities/enemies/registry.js';
import {Attack} from './Attack.js';
import {Weapon} from './Weapon.js';

// "b" è nel rettangolo davanti ad "a": lungo len, largo 2·halfW (un filo anche dietro, per chi è addosso)
export function inRect(a, b, len, halfW) {
  const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, s = Math.sin(a.yaw), c = Math.cos(a.yaw);
  const f = dx * s + dz * c, l = dx * c - dz * s;
  return f >= -0.3 && f <= len && Math.abs(l) <= halfW;
}

// presa: la mano stringe la lancia a metà (gruppo spostato in su lungo l'asse). Negli attacchi la lancia scorre
// nella mano e si allunga: nell'affondo la punta arriva in fondo all'impronta a terra, poi torna compatta.
const GRIP = 1.15;
const THRUST_REACH = -0.22, SWEEP_REACH = 0.1;   // spostamento a lancia distesa (affondo / spazzata)
// [u, spostamento]: interpolati con ease
const THRUST_SLIDE = [[0, GRIP], [0.14, GRIP + 0.2], [0.3, THRUST_REACH], [0.62, THRUST_REACH], [1, GRIP]];
const SWEEP_SLIDE = [[0, GRIP], [0.14, GRIP], [0.4, SWEEP_REACH], [0.68, SWEEP_REACH], [1, GRIP]];
function slideAt(keys, u) {
  let i = 0; while (i < keys.length - 2 && u > keys[i + 1][0]) i++;
  const A = keys[i], B = keys[i + 1], t = ease(Math.min(1, Math.max(0, (u - A[0]) / (B[0] - A[0]))));
  return A[1] + (B[1] - A[1]) * t;
}

// ---------- affondo: rettangolo lungo davanti, danno; stesse regole del fendente (parry, scudi, scontro di lame, frecce) ----------
class SpearThrust extends Attack {
  constructor(weapon) {
    super(weapon, 'thrust');
    this.stab = makeStab(PAL.player);
    this.stabW = makeStab(0xff3a24);   // con la Furia
    this.cur = null; this.grow = 1;
  }
  get duration() { return ATK_T; }
  get spentAt() { return 0.55; }
  begin(p) { p.vel.x += Math.sin(p.yaw) * LUNGE; p.vel.z += Math.cos(p.yaw) * LUNGE; }
  step(p, prev, t) {
    if (prev < HIT_AT && t >= HIT_AT) this.hit(p);
    if (t >= HIT_AT && t <= ACTIVE_T + 0.05) deflectArrows();
  }
  pose(m, u) { thrustPose(m, u); this.weapon.slide = slideAt(THRUST_SLIDE, u); }
  clashes(t) { return t <= ACTIVE_T; }
  hit(p) {
    const len = p.stats.get('atkRange'), w = p.stats.get('atkWidth');
    const s = this.cur = p.has('wrath') ? this.stabW : this.stab;
    showSweep(p, s); s.mat.opacity = 0.85; s.g.scale.set(w, 1, len * 0.4); this.grow = 0; this.len = len;
    let hit = false;
    for (const d of enemies) {
      if (!d.active || d.st !== 'ground' || d.hitId === game.atkId || !inRect(p, d, len, w)) continue;
      d.hitId = game.atkId;
      const [kx, kz] = knockDir(p, d);
      if (resolveHit(new Hit(p, d, kx, kz)) === 'hit') hit = true;
    }
    if (hit) { game.hitstop = Math.max(game.hitstop, 0.07); game.shake = Math.max(game.shake, 0.22); game.events.emit('hitLanded'); }
  }
  update(p, dt) {
    if (this.grow < 1 && this.cur) {   // l'impronta schizza in avanti fino alla punta
      this.grow = Math.min(1, this.grow + dt / 0.07);
      this.cur.g.scale.z = this.len * (0.4 + 0.6 * this.grow);
    }
    this.stab.mat.opacity = Math.max(0, this.stab.mat.opacity - dt * 2.2);
    this.stabW.mat.opacity = Math.max(0, this.stabW.mat.opacity - dt * 2.2);
  }
  reset(p) { this.stab.mat.opacity = 0; this.stabW.mat.opacity = 0; this.grow = 1; }
}

// ---------- spazzata: arco largo davanti che spinge via, il player rincula all'indietro ----------
// Come il colpo d'elsa: nessun danno, ignora parate e scudi, interrompe l'attacco del nemico.
// Il rinculo è uno scatto della mossa: arrivando al bordo si barcolla invece di cadere dritti.
class SpearSweep extends Attack {
  constructor(weapon) {
    super(weapon, 'sweep');
    this.sweep = makeSweep(PAL.playerLight, SWEEP_RANGE / 3.2, SWEEP_ARC / (Math.PI / 180));
    this.recoilT = 0; this.dx = 0; this.dz = -1;
  }
  get duration() { return SWEEP_T; }
  get spentAt() { return 0.4; }
  get moveScale() { return 0.2; }
  begin(p) { p.vel.x *= 0.3; p.vel.z *= 0.3; }
  step(p, prev, t) {
    if (prev < RECOIL_AT && t >= RECOIL_AT) { this.recoilT = RECOIL_T; this.dx = -Math.sin(p.yaw); this.dz = -Math.cos(p.yaw); }
    if (prev < SWEEP_HIT_AT && t >= SWEEP_HIT_AT) showSweep(p, this.sweep);
    if (t >= SWEEP_HIT_AT && prev <= SWEEP_HIT_END) {
      this.hit(p);
      deflectArrows(SWEEP_RANGE + 0.6, SWEEP_ARC + 15 * Math.PI / 180);   // l'arco è largo: respinge le frecce meglio del fendente
    }
  }
  pose(m, u) { spearSweepPose(m, u); this.weapon.slide = slideAt(SWEEP_SLIDE, u); }
  get driving() { return this.recoilT > 0; }
  drive(p, dt) {
    if (this.recoilT <= 0) return false;
    const k = this.recoilT / RECOIL_T;   // parte forte e si smorza
    this.recoilT -= dt;
    const v = RECOIL_V * (0.45 + 0.55 * k);
    p.vel.x = this.dx * v; p.vel.z = this.dz * v;
    return true;
  }
  stop(p) { this.recoilT = 0; }
  hit(p) {
    let hit = false;
    for (const d of enemies) {
      if (!d.active || d.st !== 'ground' || d.hitId === game.atkId || !inArc(p, d, SWEEP_RANGE, SWEEP_ARC)) continue;
      d.hitId = game.atkId;
      const [kx, kz] = knockDir(p, d);
      d.shove(kx, kz); hit = true;
    }
    if (hit) {
      this.sweep.mat.opacity = 0.95;
      game.hitstop = Math.max(game.hitstop, 0.08); game.shake = Math.max(game.shake, 0.3); game.events.emit('shoveLanded', {attack: this});
    }
  }
  update(p, dt) { this.sweep.mat.opacity = Math.max(0, this.sweep.mat.opacity - dt * 2.2); }
  reset(p) { this.recoilT = 0; this.sweep.mat.opacity = 0; }
}

const HEAD_READY = new THREE.Color(PAL.player), HEAD_COOL = new THREE.Color(0xe4ebf0);
export class Spear extends Weapon {
  constructor(owner) {
    super(owner, 'spear', {cooldown: ATK_CD, stats: {atkRange: SPEAR_RANGE, atkWidth: SPEAR_WIDTH, aimRange: SPEAR_AIM}});
    this.headMat = new THREE.MeshLambertMaterial({color: PAL.player, flatShading: true});
    this.mesh = makeSpear(this.headMat); owner.m.sword.add(this.mesh);
    this.slide = GRIP; this.mesh.position.y = GRIP;
    this.attacks.primary = new SpearThrust(this);
    this.attacks.secondary = new SpearSweep(this);
    this.pop = 0;
  }
  show(on) { this.mesh.visible = on; }
  setReady(ready) {
    super.setReady(ready);
    this.headMat.color.copy(ready ? HEAD_READY : HEAD_COOL);
    if (ready) this.pop = 0.25;
  }
  update(p, dt) {
    super.update(p, dt);
    // fuori dagli attacchi (anche se interrotti) la lancia torna alla presa a metà
    if (!(p.attacking && p.attack.weapon === this)) this.slide = GRIP + (this.slide - GRIP) * Math.exp(-18 * dt);
    this.mesh.position.y = this.slide;
    this.pop = Math.max(0, this.pop - dt);
    this.headMat.emissive.setRGB(0.05, 0.25, 0.45).multiplyScalar(this.ready ? 0.6 + this.pop * 4 : 0);
  }
}
