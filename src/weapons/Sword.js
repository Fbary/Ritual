// Ritual — la spada: fendente rapido davanti (danno) e colpo d'elsa (scatto in avanti, solo spinta).
// Grammatica della lama: azzurra = pronta, bianca = in ricarica.
import {game} from '../core/game.js';
import {PAL} from '../data/palette.js';
import {DEG} from '../core.js';
import {ACTIVE_T, AIM_RANGE, ATK_ARC, ATK_CD, ATK_RANGE, ATK_T, BACK_HIT_AT, BACK_T, BASH_ARC, BASH_DASH_AT, BASH_DASH_T, BASH_DASH_V, BASH_RANGE, BASH_T,
        COMBO_KB, FIN_BIG_KB, FIN_BIG_RANGE, FIN_CD, FIN_HIT_AT, FIN_KB, FIN_LUNGE, FIN_RANGE, FIN_T, FIN_W,
        GALE_ARC, GALE_FORCE, GALE_LEN, GALE_T, GUARD_ARC, GUARD_RANGE, HEAVY_IMPACT, HIT_AT, LONG_DASH, LUNGE, WIDE_ARC, WIDE_RANGE} from '../data/tuning.js';
import {Hit, resolveHit} from '../combat/Hit.js';
import {inArc, knockDir, showSweep} from '../combat.js';
import {backslashPose, bashPose, finisherPose, makeStab, makeSweep, slashPose} from '../entities/models.js';
import {makeRam, updateRam} from '../fx/ram.js';
import {makeGale} from '../fx/gale.js';
import {thrustDust} from '../fx/dust.js';
import {infusions} from '../combat/infusion.js';
import {crystalRect, frostSwing} from '../fx/frost.js';
import {areaTrail, swingTrail} from '../fx/swingTrail.js';
import {inRect} from './Spear.js';
import {Attack} from './Attack.js';
import {Weapon} from './Weapon.js';
import {SWORD_GRIP, SWORD_RUN_GRIP} from '../entities/guard.js';
import {runArm} from '../entities/run.js';
import {hitstop, shake} from '../core/juice.js';
import {enemies} from '../entities/enemies/pool.js';
import {deflectArrows} from '../entities/enemies/arrows.js';

// ---------- fendente e combo: arco davanti, danno; devia le frecce e incrocia le lame ----------
// Lo stesso attacco fa da primo colpo (fendente), secondo (rovescio) e terzo (chiusura: affondo rapido e frontale), secondo idx.
// Quanti colpi ci sono e quanto sono forti lo decide il livello del favor Sword (weapon.lv, 0..5):
//   1 fendente ampio · 2 + rovescio · 3 rovescio ampio · 4 + chiusura · 5 affondo più lungo con un'onda d'urto stretta davanti.
// Fendente e rovescio colpiscono un arco; la chiusura un rettangolo davanti, come l'affondo della lancia.
// I colpi con un seguito spingono poco (il nemico resta a portata); anche la chiusura spinge poco (meno di un fendente singolo): i primari fanno danno, a spingere via c'è il secondario.
const KINDS = ['slash', 'backslash', 'finisher'];
const SPEC = [
  {t: ATK_T, hitAt: HIT_AT, pose: slashPose},
  {t: BACK_T, hitAt: BACK_HIT_AT, pose: backslashPose},
  {t: FIN_T, hitAt: FIN_HIT_AT, pose: finisherPose},
];
const SWORD_RUN_TILT = 0.5;   // in corsa: lama inclinata in avanti (rad dalla verticale)
class SwordSlash extends Attack {
  constructor(weapon, idx = 0) {
    super(weapon, KINDS[idx]);
    this.idx = idx; this.spec = SPEC[idx];
    this.sweeps = {};   // impronte a terra per apertura e colore, create quando servono
    if (idx === 2) { this.stab = makeStab(PAL.player); this.stabW = makeStab(0xff3a24); this.cur = null; this.grow = 1; }   // impronta dell'affondo (normale, con la Furia)
  }
  get duration() { return this.spec.t; }
  get spentAt() { return 0.55; }
  get cooldown() { return this.idx === 2 ? FIN_CD : null; }
  get activeEnd() { return this.spec.hitAt + (ACTIVE_T - HIT_AT); }
  get hasNext() { return this.idx < this.weapon.steps - 1; }
  // portata e apertura rispetto alle statistiche del player (Furia compresa)
  get rangeMul() { const lv = this.weapon.lv; return [lv >= 1 ? WIDE_RANGE : 1, lv >= 3 ? WIDE_RANGE : 1, FIN_RANGE * (lv >= 5 ? FIN_BIG_RANGE : 1)][this.idx]; }
  get arcMul() { const lv = this.weapon.lv; return [lv >= 1 ? WIDE_ARC : 1, lv >= 3 ? WIDE_ARC : 1, 1][this.idx]; }
  get reach() { return this.weapon.owner.stats.get('atkRange') * this.rangeMul; }   // lunghezza dell'affondo (chiusura)
  get kb() { return this.hasNext ? COMBO_KB : this.idx === 2 ? (this.weapon.lv >= 5 ? FIN_BIG_KB : FIN_KB) : 1; }
  begin(p) {
    const l = this.idx === 2 ? FIN_LUNGE : LUNGE;
    p.vel.x += Math.sin(p.yaw) * l; p.vel.z += Math.cos(p.yaw) * l;
    this.weapon.chainStart(this);
  }
  step(p, prev, t) {
    const at = this.spec.hitAt;
    if (prev < at && t >= at) this.hit(p);
    if (t >= at && t <= this.activeEnd + 0.05) this.idx === 2 ? deflectArrows(this.reach + 0.6) : deflectArrows();   // finestra per deviare le frecce
  }
  pose(m, u) { this.spec.pose(m, u); }
  clashes(t) { return t <= this.activeEnd; }
  stop(p) { this.weapon.chainBroken = true; }   // interrotto (colpito, scontro di lame, bordo): la combo si spezza
  sweepFor(color, half) {
    const k = color + ':' + half;
    return this.sweeps[k] || (this.sweeps[k] = makeSweep(color, 1, half));
  }
  hit(p) {
    if (this.idx === 2) { this.thrust(p); return; }
    const rng = p.stats.get('atkRange') * this.rangeMul, arc = p.stats.get('atkArc') * this.arcMul;
    const s = this.sweepFor(p.has('wrath') ? 0xff3a24 : PAL.player, Math.round(arc / DEG));
    showSweep(p, s); s.g.scale.setScalar(rng / ATK_RANGE);
    // favor Infuse: scia che percorre l'area nel verso dello swing, una per elemento (gelo: con i cristalli che spuntano al suo passaggio; tuono: con le saette)
    // (fendente: da sinistra a destra del player, angolo che scende; rovescio: al contrario)
    const mode = this.idx === 0 ? -1 : 1;
    for (const el of infusions(this)) {
      if (el === 'frost') frostSwing(p, rng, arc, mode);
      else swingTrail(p, rng, arc, mode, el);   // 'fire' o 'spark'
    }
    let hit = false;
    for (const d of enemies) {
      if (!d.active || d.st !== 'ground' || d.hitId === game.atkId || !inArc(p, d, rng, arc)) continue;
      d.hitId = game.atkId;
      const [kx, kz] = knockDir(p, d);
      if (resolveHit(new Hit(p, d, kx, kz, {kb: this.kb, src: this})) === 'hit') hit = true;   // altrimenti parato (scudo, guardia, scontro di lame)
    }
    if (hit) { hitstop(0.07); shake(0.22); game.events.emit('hitLanded'); }
  }
  // chiusura: affondo frontale, rettangolo davanti lungo reach (l'impronta schizza in avanti fino alla punta); al livello 5 l'onda d'urto
  thrust(p) {
    const len = this.reach, w = FIN_W;
    const s = this.cur = p.has('wrath') ? this.stabW : this.stab;
    showSweep(p, s); s.mat.opacity = 0.85; s.g.scale.set(w, 1, len * 0.4); this.grow = 0; this.len = len;
    for (const el of infusions(this)) {   // favor Infuse: la scia dell'elemento avanza dal player alla punta (gelo: con i cristalli ai lati e in punta)
      const t = areaTrail({x: p.pos.x, z: p.pos.z, yaw: p.yaw, shape: 'rect', len, w, pal: el});
      if (el === 'frost') crystalRect(p, len, w, t);
    }
    let hit = false;
    for (const d of enemies) {
      if (!d.active || d.st !== 'ground' || d.hitId === game.atkId || !inRect(p, d, len, w)) continue;
      d.hitId = game.atkId;
      const [kx, kz] = knockDir(p, d);
      if (resolveHit(new Hit(p, d, kx, kz, {kb: this.kb, src: this})) === 'hit') hit = true;
    }
    thrustDust(p.pos.x, p.pos.z, p.yaw, len, w);   // polvere all'impatto
    if (this.weapon.lv >= 5) this.weapon.gale.fire(p);
    if (hit) { hitstop(0.11); shake(0.4); game.events.emit('hitLanded'); }
  }
  update(p, dt) {
    for (const s of Object.values(this.sweeps)) s.mat.opacity = Math.max(0, s.mat.opacity - dt * 2.2);
    if (!this.stab) return;
    if (this.grow < 1 && this.cur) { this.grow = Math.min(1, this.grow + dt / 0.06); this.cur.g.scale.z = this.len * (0.4 + 0.6 * this.grow); }
    this.stab.mat.opacity = Math.max(0, this.stab.mat.opacity - dt * 2.2);
    this.stabW.mat.opacity = Math.max(0, this.stabW.mat.opacity - dt * 2.2);
  }
  reset(p) {
    for (const s of Object.values(this.sweeps)) s.mat.opacity = 0;
    if (this.stab) { this.stab.mat.opacity = 0; this.stabW.mat.opacity = 0; this.grow = 1; }
  }
}

// ---------- colpo d'elsa: spada rovesciata, scatto in avanti, il corpo travolge chi ha davanti ----------
// Nessun danno, ignora parate e scudi, spinge forte e interrompe l'attacco del nemico.
// Lo scatto prosegue anche dopo l'impatto (chi viene colpito vola via più veloce).
// Favor Pommel (weapon.bashLv, 0..3): 1 scatto più lungo · 2 spinta più forte · 3 arco ampio davanti che travolge e respinge le frecce.
class PommelBash extends Attack {
  constructor(weapon) {
    super(weapon, 'bash');
    this.ram = makeRam(weapon.owner.m.g);   // fronte d'urto davanti al corpo
    this.arc = makeSweep(PAL.player, GUARD_RANGE / ATK_RANGE, GUARD_ARC / DEG);   // arco del livello 3
    this.dashT = 0; this.dx = 0; this.dz = 1;
  }
  get lv() { return this.weapon.bashLv; }
  get dashT0() { return BASH_DASH_T * (this.lv >= 1 ? LONG_DASH : 1); }
  get duration() { return BASH_T + this.dashT0 - BASH_DASH_T; }
  get spentAt() { return 0.4; }
  get releaseAt() { return BASH_DASH_AT; }   // bagliore della secondaria: lampo all'impugnatura quando scatta
  begin(p) { p.vel.x *= 0.3; p.vel.z *= 0.3; }   // si pianta, poi scatta
  step(p, prev, t) {
    if (prev < BASH_DASH_AT && t >= BASH_DASH_AT) { this.dashT = this.dashT0; this.dx = Math.sin(p.yaw); this.dz = Math.cos(p.yaw); this.ram.burst = 0.6; }
    if (this.dashT > 0) {
      this.hit(p);
      if (this.lv >= 3) { showSweep(p, this.arc); this.arc.mat.opacity = 0.6; deflectArrows(GUARD_RANGE + 0.6, GUARD_ARC + 15 * DEG); }
    }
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
      const big = this.lv >= 3;
      if (!d.active || d.st !== 'ground' || d.hitId === game.atkId || !inArc(p, d, big ? GUARD_RANGE : BASH_RANGE, big ? GUARD_ARC : BASH_ARC)) continue;
      d.hitId = game.atkId;
      const [kx, kz] = knockDir(p, d);
      d.shove(kx, kz, this.lv >= 2 ? HEAVY_IMPACT : 1); hit = true;
    }
    if (hit) {
      this.ram.pop = 1;
      hitstop(0.08); shake(0.3); game.events.emit('shoveLanded', {attack: this});
    }
  }
  update(p, dt) { updateRam(this.ram, dt, this.dashT > 0); if (this.dashT <= 0) this.arc.mat.opacity = Math.max(0, this.arc.mat.opacity - dt * 2.2); }
  reset(p) { this.dashT = 0; this.arc.mat.opacity = 0; }
}

const BLADE_READY = new THREE.Color(PAL.player), BLADE_COOL = new THREE.Color(0xe4ebf0);
const FULLER_READY = new THREE.Color(PAL.playerDark), FULLER_COOL = new THREE.Color(0xb9c4cc);
export class Sword extends Weapon {
  get grip() { return SWORD_GRIP; }   // guardia media (entities/guard.js)
  get runGrip() { return SWORD_RUN_GRIP; }
  // in corsa (p.run) la mano destra pompa come la sinistra e il polso tiene la lama inclinata in avanti di SWORD_RUN_TILT
  // dalla verticale, qualunque sia l'angolo di braccio e avambraccio: niente lama che ondeggia verso la testa
  idlePose(p, amt) {
    p.idleSwordPose(amt);
    const a = p.run, m = p.m; if (!a) return;
    m.armR.rotation.x += (runArm(-Math.sin(p.walk)) - m.armR.rotation.x) * a; m.armR.rotation.y *= 1 - a;
    const want = -Math.PI + SWORD_RUN_TILT - (m.body.rotation.x + m.armR.rotation.x + m.foreR.rotation.x);
    m.sword.rotation.x += (want - m.sword.rotation.x) * a;
  }
  // scia della lama sui colpi della combo (non sul colpo d'elsa)
  trailTip(a) { return this.combo.includes(a) ? {obj: this.owner.m.sword, tip: -1.28, base: -0.3, width: 0.4} : null; }
  get lv() { return this.levels.primary; }   // livello del favor Sword (0..5)
  set lv(v) { this.levels.primary = v; }
  get bashLv() { return this.levels.secondary; }   // livello del favor Pommel (0..3)
  set bashLv(v) { this.levels.secondary = v; }
  constructor(owner) {
    super(owner, 'sword', {cooldown: ATK_CD, stats: {atkRange: ATK_RANGE, atkArc: ATK_ARC, aimRange: AIM_RANGE}});
    this.slashes = [0, 1, 2].map(i => new SwordSlash(this, i));
    this.attacks.primary = this.slashes[0];
    this.attacks.backslash = this.slashes[1]; this.attacks.finisher = this.slashes[2];   // (in attacks: update e reset)
    this.attacks.secondary = new PommelBash(this);
    this.gale = makeGale({arc: GALE_ARC, len: GALE_LEN, t: GALE_T, force: GALE_FORCE});   // onda della chiusura al massimo
    this.pop = 0;   // lampo della lama quando torna pronta
    this.combo = this.slashes;
  }
  // colpi della combo sbloccati: 1, 2 (livello 2) o 3 (livello 4)
  get steps() { return this.lv >= 4 ? 3 : this.lv >= 2 ? 2 : 1; }
  show(on) { this.owner.m.swordMesh.visible = on; }
  reset(p) { super.reset(p); this.gale.reset(); }
  setReady(ready) {
    super.setReady(ready);
    const m = this.owner.m;
    m.bladeMat.color.copy(ready ? BLADE_READY : BLADE_COOL);
    m.fullerMat.color.copy(ready ? FULLER_READY : FULLER_COOL);
    if (ready) this.pop = 0.25;
  }
  update(p, dt) {
    super.update(p, dt);
    this.gale.update(dt);
    this.pop = Math.max(0, this.pop - dt);
    p.m.bladeMat.emissive.setRGB(0.05, 0.25, 0.45).multiplyScalar(this.ready ? 0.6 + this.pop * 4 : 0);   // lama pronta: brilla
  }
}
