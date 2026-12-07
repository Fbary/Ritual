// Ritual — la spada: fendente rapido davanti (danno) e colpo d'elsa (scatto in avanti, solo spinta).
// Grammatica della lama: azzurra = pronta, bianca = in ricarica.
import {game} from '../core/game.js';
import {PAL} from '../data/palette.js';
import {ACTIVE_T, AIM_RANGE, ATK_ARC, ATK_CD, ATK_RANGE, ATK_T, BASH_ARC, BASH_DASH_AT, BASH_DASH_T, BASH_DASH_V, BASH_RANGE, BASH_T,
        HIT_AT, LUNGE, WRATH_ARC, WRATH_RANGE} from '../data/tuning.js';
import {Hit, resolveHit} from '../combat/Hit.js';
import {inArc, knockDir, showSweep} from '../combat.js';
import {bashPose, makeSweep, slashPose} from '../entities/models.js';
import {deflectArrows} from '../entities/enemies/Archer.js';
import {enemies} from '../entities/enemies/registry.js';
import {makeRam, updateRam} from '../fx/ram.js';
import {Attack} from './Attack.js';
import {Weapon} from './Weapon.js';

// ---------- fendente: arco davanti, danno; devia le frecce e incrocia le lame ----------
class SwordSlash extends Attack {
  constructor(weapon) {
    super(weapon, 'slash');
    this.sweep = makeSweep(PAL.player);                                   // scia azzurra a terra
    this.sweepW = makeSweep(0xff3a24, WRATH_RANGE, 60 * WRATH_ARC);       // con la Furia: più ampia e rossa
  }
  get duration() { return ATK_T; }
  get spentAt() { return 0.55; }
  begin(p) { p.vel.x += Math.sin(p.yaw) * LUNGE; p.vel.z += Math.cos(p.yaw) * LUNGE; }
  step(p, prev, t) {
    if (prev < HIT_AT && t >= HIT_AT) this.hit(p);
    if (t >= HIT_AT && t <= ACTIVE_T + 0.05) deflectArrows();   // finestra per deviare le frecce
  }
  pose(m, u) { slashPose(m, u); }
  clashes(t) { return t <= ACTIVE_T; }
  hit(p) {
    showSweep(p, p.has('wrath') ? this.sweepW : this.sweep);
    let hit = false;
    const rng = p.stats.get('atkRange'), arc = p.stats.get('atkArc');
    for (const d of enemies) {
      if (!d.active || d.st !== 'ground' || d.hitId === game.atkId || !inArc(p, d, rng, arc)) continue;
      d.hitId = game.atkId;
      const [kx, kz] = knockDir(p, d);
      if (resolveHit(new Hit(p, d, kx, kz)) === 'hit') hit = true;   // altrimenti parato (scudo, guardia, scontro di lame)
    }
    if (hit) { game.hitstop = Math.max(game.hitstop, 0.07); game.shake = Math.max(game.shake, 0.22); game.events.emit('hitLanded'); }
  }
  update(p, dt) {
    this.sweep.mat.opacity = Math.max(0, this.sweep.mat.opacity - dt * 2.2);
    this.sweepW.mat.opacity = Math.max(0, this.sweepW.mat.opacity - dt * 2.2);
  }
  reset(p) { this.sweep.mat.opacity = 0; this.sweepW.mat.opacity = 0; }
}

// ---------- colpo d'elsa: spada rovesciata, scatto in avanti, il corpo travolge chi ha davanti ----------
// Nessun danno, ignora parate e scudi, spinge forte e interrompe l'attacco del nemico.
// Lo scatto prosegue anche dopo l'impatto (chi viene colpito vola via più veloce).
class PommelBash extends Attack {
  constructor(weapon) {
    super(weapon, 'bash');
    this.ram = makeRam(weapon.owner.m.g);   // fronte d'urto davanti al corpo
    this.dashT = 0; this.dx = 0; this.dz = 1;
  }
  get duration() { return BASH_T; }
  get spentAt() { return 0.4; }
  begin(p) { p.vel.x *= 0.3; p.vel.z *= 0.3; }   // si pianta, poi scatta
  step(p, prev, t) {
    if (prev < BASH_DASH_AT && t >= BASH_DASH_AT) { this.dashT = BASH_DASH_T; this.dx = Math.sin(p.yaw); this.dz = Math.cos(p.yaw); this.ram.burst = 0.6; }
    if (this.dashT > 0) this.hit(p);
  }
  pose(m, u) { bashPose(m, u); }
  get driving() { return this.dashT > 0; }
  drive(p, dt) {
    if (this.dashT <= 0) return false;
    this.dashT -= dt;
    p.vel.x = this.dx * BASH_DASH_V; p.vel.z = this.dz * BASH_DASH_V;
    return true;
  }
  stop(p) { this.dashT = 0; }
  hit(p) {
    let hit = false;
    for (const d of enemies) {
      if (!d.active || d.st !== 'ground' || d.hitId === game.atkId || !inArc(p, d, BASH_RANGE, BASH_ARC)) continue;
      d.hitId = game.atkId;
      const [kx, kz] = knockDir(p, d);
      d.shove(kx, kz); hit = true;
    }
    if (hit) {
      this.ram.pop = 1;
      game.hitstop = Math.max(game.hitstop, 0.08); game.shake = Math.max(game.shake, 0.3); game.events.emit('shoveLanded', {attack: this});
    }
  }
  update(p, dt) { updateRam(this.ram, dt, this.dashT > 0); }
  reset(p) { this.dashT = 0; }
}

const BLADE_READY = new THREE.Color(PAL.player), BLADE_COOL = new THREE.Color(0xe4ebf0);
const FULLER_READY = new THREE.Color(PAL.playerDark), FULLER_COOL = new THREE.Color(0xb9c4cc);
export class Sword extends Weapon {
  constructor(owner) {
    super(owner, 'sword', {cooldown: ATK_CD, stats: {atkRange: ATK_RANGE, atkArc: ATK_ARC, aimRange: AIM_RANGE}});
    this.attacks.primary = new SwordSlash(this);
    this.attacks.secondary = new PommelBash(this);
    this.pop = 0;   // lampo della lama quando torna pronta
  }
  show(on) { this.owner.m.swordMesh.visible = on; }
  setReady(ready) {
    super.setReady(ready);
    const m = this.owner.m;
    m.bladeMat.color.copy(ready ? BLADE_READY : BLADE_COOL);
    m.fullerMat.color.copy(ready ? FULLER_READY : FULLER_COOL);
    if (ready) this.pop = 0.25;
  }
  update(p, dt) {
    super.update(p, dt);
    this.pop = Math.max(0, this.pop - dt);
    p.m.bladeMat.emissive.setRGB(0.05, 0.25, 0.45).multiplyScalar(this.ready ? 0.6 + this.pop * 4 : 0);   // lama pronta: brilla
  }
}
