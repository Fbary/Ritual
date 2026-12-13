// Ritual — la spada: fendente rapido davanti (danno) e colpo d'elsa (scatto in avanti, solo spinta).
// Grammatica della lama: azzurra = pronta, bianca = in ricarica.
import {game} from '../core/game.js';
import {PAL} from '../data/palette.js';
import {DEG} from '../core.js';
import {angDiff} from '../core/math.js';
import {ACTIVE_T, AIM_RANGE, ATK_ARC, ATK_CD, ATK_RANGE, ATK_T, BACK_HIT_AT, BACK_T, BASH_ARC, BASH_DASH_AT, BASH_DASH_T, BASH_DASH_V, BASH_RANGE, BASH_T,
        COMBO_AT, COMBO_GRACE, COMBO_KB, FIN_ARC, FIN_BIG_KB, FIN_BIG_RANGE, FIN_CD, FIN_HIT_AT, FIN_KB, FIN_LUNGE, FIN_RANGE, FIN_T,
        GALE_ARC, GALE_FORCE, GALE_LEN, GALE_T, GUARD_ARC, GUARD_RANGE, HEAVY_IMPACT, HIT_AT, LONG_DASH, LUNGE, WIDE_ARC, WIDE_RANGE} from '../data/tuning.js';
import {Hit, resolveHit} from '../combat/Hit.js';
import {inArc, knockDir, showSweep} from '../combat.js';
import {backslashPose, bashPose, finisherPose, makeSweep, slashPose} from '../entities/models.js';
import {scene} from '../render/world.js';
import {deflectArrows} from '../entities/enemies/Archer.js';
import {enemies} from '../entities/enemies/registry.js';
import {makeRam, updateRam} from '../fx/ram.js';
import {Attack} from './Attack.js';
import {Weapon} from './Weapon.js';

// ---------- fendente e combo: arco davanti, danno; devia le frecce e incrocia le lame ----------
// Lo stesso attacco fa da primo colpo (fendente), secondo (rovescio) e terzo (chiusura dall'alto), secondo idx.
// Quanti colpi ci sono e quanto sono forti lo decide il livello del favor Sword (weapon.lv, 0..5):
//   1 fendente ampio · 2 + rovescio · 3 rovescio ampio · 4 + chiusura · 5 chiusura più ampia con onda d'urto.
// I colpi con un seguito spingono poco (il nemico resta a portata); la chiusura spinge molto.
const KINDS = ['slash', 'backslash', 'finisher'];
const SPEC = [
  {t: ATK_T, hitAt: HIT_AT, pose: slashPose},
  {t: BACK_T, hitAt: BACK_HIT_AT, pose: backslashPose},
  {t: FIN_T, hitAt: FIN_HIT_AT, pose: finisherPose},
];
class SwordSlash extends Attack {
  constructor(weapon, idx = 0) {
    super(weapon, KINDS[idx]);
    this.idx = idx; this.spec = SPEC[idx];
    this.sweeps = {};   // impronte a terra per apertura e colore, create quando servono
  }
  get duration() { return this.spec.t; }
  get spentAt() { return 0.55; }
  get cooldown() { return this.idx === 2 ? FIN_CD : null; }
  get activeEnd() { return this.spec.hitAt + (ACTIVE_T - HIT_AT); }
  get hasNext() { return this.idx < this.weapon.steps - 1; }
  // portata e apertura rispetto alle statistiche del player (Furia compresa)
  get rangeMul() { const lv = this.weapon.lv; return [lv >= 1 ? WIDE_RANGE : 1, lv >= 3 ? WIDE_RANGE : 1, FIN_RANGE * (lv >= 5 ? FIN_BIG_RANGE : 1)][this.idx]; }
  get arcMul() { const lv = this.weapon.lv; return [lv >= 1 ? WIDE_ARC : 1, lv >= 3 ? WIDE_ARC : 1, FIN_ARC][this.idx]; }
  get kb() { return this.hasNext ? COMBO_KB : this.idx === 2 ? (this.weapon.lv >= 5 ? FIN_BIG_KB : FIN_KB) : 1; }
  begin(p) {
    const l = this.idx === 2 ? FIN_LUNGE : LUNGE;
    p.vel.x += Math.sin(p.yaw) * l; p.vel.z += Math.cos(p.yaw) * l;
    this.weapon.chainStart(this);
  }
  step(p, prev, t) {
    const at = this.spec.hitAt;
    if (prev < at && t >= at) this.hit(p);
    if (t >= at && t <= this.activeEnd + 0.05) deflectArrows();   // finestra per deviare le frecce
  }
  pose(m, u) { this.spec.pose(m, u); }
  clashes(t) { return t <= this.activeEnd; }
  stop(p) { this.weapon.chainBroken = true; }   // interrotto (colpito, scontro di lame, bordo): la combo si spezza
  sweepFor(color, half) {
    const k = color + ':' + half;
    return this.sweeps[k] || (this.sweeps[k] = makeSweep(color, 1, half));
  }
  hit(p) {
    const rng = p.stats.get('atkRange') * this.rangeMul, arc = p.stats.get('atkArc') * this.arcMul;
    const s = this.sweepFor(p.has('wrath') ? 0xff3a24 : PAL.player, Math.round(arc / DEG));
    showSweep(p, s); s.g.scale.setScalar(rng / ATK_RANGE);
    let hit = false;
    for (const d of enemies) {
      if (!d.active || d.st !== 'ground' || d.hitId === game.atkId || !inArc(p, d, rng, arc)) continue;
      d.hitId = game.atkId;
      const [kx, kz] = knockDir(p, d);
      if (resolveHit(new Hit(p, d, kx, kz, {kb: this.kb})) === 'hit') hit = true;   // altrimenti parato (scudo, guardia, scontro di lame)
    }
    const fin = this.idx === 2;
    if (fin && this.weapon.lv >= 5) this.weapon.gale.fire(p);
    if (hit) { game.hitstop = Math.max(game.hitstop, fin ? 0.11 : 0.07); game.shake = Math.max(game.shake, fin ? 0.4 : 0.22); game.events.emit('hitLanded'); }
  }
  update(p, dt) { for (const s of Object.values(this.sweeps)) s.mat.opacity = Math.max(0, s.mat.opacity - dt * 2.2); }
  reset(p) { for (const s of Object.values(this.sweeps)) s.mat.opacity = 0; }
}

// ---------- onda d'urto della chiusura al massimo: una folata che corre in avanti e spinge via chi incontra (niente danno) ----------
function makeGale() {
  const mat = new THREE.MeshBasicMaterial({color: 0x7fd0ff, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide});
  const half = GALE_ARC / DEG;
  const mesh = new THREE.Mesh(new THREE.RingGeometry(0.78, 1, 24, 1, (-90 - half) * DEG, 2 * half * DEG), mat);
  mesh.rotation.x = -Math.PI / 2; mesh.position.y = 0.07;
  const g = new THREE.Group(); g.add(mesh); g.visible = false; scene.add(g);
  return {
    g, mat, t: -1, x: 0, z: 0, yaw: 0, hits: new Set(),
    fire(p) { this.t = 0; this.x = p.pos.x; this.z = p.pos.z; this.yaw = p.yaw; this.hits.clear(); g.position.set(this.x, 0, this.z); g.rotation.y = this.yaw; g.visible = true; this.r = 1.2; },
    update(dt) {
      if (this.t < 0) return;
      this.t += dt;
      const u = Math.min(1, this.t / GALE_T), r0 = this.r, r = this.r = 1.2 + (GALE_LEN - 1.2) * (1 - (1 - u) * (1 - u));
      g.scale.setScalar(r); mat.opacity = 0.9 * (1 - u * u);
      const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
      for (const d of enemies) {
        if (!d.active || d.st !== 'ground' || this.hits.has(d)) continue;
        const dx = d.pos.x - this.x, dz = d.pos.z - this.z, dist = Math.hypot(dx, dz);
        if (dist > r + 0.6 || dist < r0 - 1.2 || angDiff(this.yaw, Math.atan2(dx, dz)) > GALE_ARC + 0.15) continue;
        this.hits.add(d);
        let kx = fx + dx / (dist || 1) * 0.4, kz = fz + dz / (dist || 1) * 0.4; const l = Math.hypot(kx, kz); kx /= l; kz /= l;
        d.shove(kx, kz, GALE_FORCE);
        game.events.emit('shoveLanded', {attack: null});
      }
      if (u >= 1) { this.t = -1; g.visible = false; mat.opacity = 0; }
    },
    reset() { this.t = -1; g.visible = false; mat.opacity = 0; },
  };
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
      game.hitstop = Math.max(game.hitstop, 0.08); game.shake = Math.max(game.shake, 0.3); game.events.emit('shoveLanded', {attack: this});
    }
  }
  update(p, dt) { updateRam(this.ram, dt, this.dashT > 0); if (this.dashT <= 0) this.arc.mat.opacity = Math.max(0, this.arc.mat.opacity - dt * 2.2); }
  reset(p) { this.dashT = 0; this.arc.mat.opacity = 0; }
}

const BLADE_READY = new THREE.Color(PAL.player), BLADE_COOL = new THREE.Color(0xe4ebf0);
const FULLER_READY = new THREE.Color(PAL.playerDark), FULLER_COOL = new THREE.Color(0xb9c4cc);
export class Sword extends Weapon {
  constructor(owner) {
    super(owner, 'sword', {cooldown: ATK_CD, stats: {atkRange: ATK_RANGE, atkArc: ATK_ARC, aimRange: AIM_RANGE}});
    this.slashes = [0, 1, 2].map(i => new SwordSlash(this, i));
    this.attacks.primary = this.slashes[0];
    this.attacks.backslash = this.slashes[1]; this.attacks.finisher = this.slashes[2];   // (in attacks: update e reset)
    this.attacks.secondary = new PommelBash(this);
    this.gale = makeGale();
    this.pop = 0;   // lampo della lama quando torna pronta
    this.lv = 0;    // livello del favor Sword (0..5)
    this.bashLv = 0; // livello del favor Pommel (0..3)
    this.chainIdx = -1; this.chainT = 0; this.chainBroken = false; this.wasSlash = false;
  }
  // colpi della combo sbloccati: 1, 2 (livello 2) o 3 (livello 4)
  get steps() { return this.lv >= 4 ? 3 : this.lv >= 2 ? 2 : 1; }
  chainStart(a) { this.chainIdx = a.idx; this.chainT = 0; this.chainBroken = false; }
  // si può concatenare adesso? durante un colpo dopo COMBO_AT, oppure entro COMBO_GRACE dalla sua fine
  // (vale anche per il tenuto: il colpo d'elsa chiude la combo al posto del colpo successivo)
  chainOpen(p) {
    if (this.chainIdx < 0 || this.chainIdx >= this.steps - 1 || this.chainBroken || p.stun > 0) return false;
    const a = p.attacking ? p.attack : null;
    if (a) return a instanceof SwordSlash && a.weapon === this && p.atkT >= a.duration * COMBO_AT;
    return this.chainT > 0;
  }
  attack(slot) {
    if (slot !== 'primary') return super.attack(slot);
    return this.chainOpen(this.owner) ? this.slashes[this.chainIdx + 1] : this.slashes[0];
  }
  show(on) { this.owner.m.swordMesh.visible = on; }
  reset(p) { super.reset(p); this.gale.reset(); this.chainIdx = -1; this.chainT = 0; this.wasSlash = false; }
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
    // fine naturale di un colpo della combo: si apre la finestra breve per il colpo successivo
    const slash = p.attacking && p.attack instanceof SwordSlash;
    if (this.wasSlash && !slash && !(p.attacking && p.attack)) this.chainT = this.chainBroken ? 0 : COMBO_GRACE;
    else if (!slash) this.chainT = Math.max(0, this.chainT - dt);
    if (p.attacking && !slash) this.chainIdx = -1;   // un'altra mossa (colpo d'elsa) chiude la combo
    this.wasSlash = slash;
    this.pop = Math.max(0, this.pop - dt);
    p.m.bladeMat.emissive.setRGB(0.05, 0.25, 0.45).multiplyScalar(this.ready ? 0.6 + this.pop * 4 : 0);   // lama pronta: brilla
  }
}
