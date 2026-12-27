// Ritual — la lancia: affondo lungo e stretto (danno) e spazzata che spinge via e fa rinculare (solo spinta).
// Combo del primario: affondo → raffica → spazzata con danno (il player resta fermo; al livello 5 rincula, travolge chi è dietro e manda l'onda).
// Rispetto alla spada: colpisce più lontano ma bisogna mirare; la sua mobilità porta fuori dalla mischia, non dentro.
// Grammatica della punta: azzurra = pronta, bianca = in ricarica.
import {game} from '../core/game.js';
import {ease} from '../core/math.js';
import {PAL} from '../data/palette.js';
import {DEG, R} from '../core.js';
import {ARROW_REFLECT_BACK, ACTIVE_T, ATK_CD, ATK_RANGE, ATK_T, FLURRY_ARC, FLURRY_JABS, FLURRY_KB, FLURRY_LONG_JABS, FLURRY_LONG_T, FLURRY_RANGE, FLURRY_STEP, FLURRY_T,
        FLURRY_TICK_EVERY, HIT_AT, JAV_ARROW_R, JAV_HOME_ARC, JAV_KB, JAV_LIFE, JAV_R, JAV_SPEED, LUNGE, RECOIL_AT, RECOIL_T, RECOIL_V, SPEAR_AIM, SPEAR_COMBO_KB, SPEAR_LONG, SPEAR_RANGE, SPEAR_WIDTH,
        RECOIL_RAM_ARC, RECOIL_RAM_FORCE, RECOIL_RAM_RANGE, RECOIL_STRONG_T, RECOIL_STRONG_V, SWEEP_STRIKE_CD, SWEEP_STRIKE_KB,
        SWEEP_ARC, SWEEP_GALE_FORCE, SWEEP_GALE_LEN, SWEEP_GALE_T, SWEEP_HIT_AT, SWEEP_HIT_END, SWEEP_RANGE, SWEEP_T, THROW_AT, THROW_CD, THROW_T} from '../data/tuning.js';
import {makeRam, updateRam} from '../fx/ram.js';
import {makeGale} from '../fx/gale.js';
import {Hit, resolveHit} from '../combat/Hit.js';
import {emitSparks, inArc, knockDir, showSweep} from '../combat.js';
import {makeSpear, makeStab, makeSweep, spearSweepPose, thrustPose} from '../entities/models.js';
import {arrows, backDir, deflectArrows, turnArrow} from '../entities/enemies/Archer.js';
import {scene} from '../render/world.js';
import {angDiff} from '../core/math.js';
import {enemies} from '../entities/enemies/registry.js';
import {infusions} from '../combat/infusion.js';
import {emitPuff} from '../fx/fire.js';
import {areaTrail, swingTrail} from '../fx/swingTrail.js';
import {crystal, crystalRect, frostSwing} from '../fx/frost.js';
import {infuseFx, scaled} from '../fx/infuseFx.js';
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
const THRUST_REACH = -0.22, SWEEP_REACH = 0.1;
const LONG_REACH = -0.7;   // affondo lungo (favor): la mano scorre verso il fondo dell'asta   // spostamento a lancia distesa (affondo / spazzata)
// [u, spostamento]: interpolati con ease
const THRUST_SLIDE = [[0, GRIP], [0.14, GRIP + 0.2], [0.3, THRUST_REACH], [0.62, THRUST_REACH], [1, GRIP]];
const LONG_SLIDE = [[0, GRIP], [0.14, GRIP + 0.2], [0.3, LONG_REACH], [0.62, LONG_REACH], [1, GRIP]];
const SWEEP_SLIDE = [[0, GRIP], [0.14, GRIP], [0.4, SWEEP_REACH], [0.68, SWEEP_REACH], [1, GRIP]];
function slideAt(keys, u) {
  let i = 0; while (i < keys.length - 2 && u > keys[i + 1][0]) i++;
  const A = keys[i], B = keys[i + 1], t = ease(Math.min(1, Math.max(0, (u - A[0]) / (B[0] - A[0]))));
  return A[1] + (B[1] - A[1]) * t;
}

// Favor Spear (weapon.lv, 0..5): 1 affondo più lungo · 2 + raffica · 3 raffica più lunga · 4 + spazzata con danno · 5 la spazzata rincula, travolge e manda l'onda.
// Combo come la spada (vedi Weapon): affondo → raffica → spazzata; i colpi con un seguito spingono poco.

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
  get reach() { return this.owner.stats.get('atkRange') * (this.weapon.lv >= 1 ? SPEAR_LONG : 1); }
  get owner() { return this.weapon.owner; }
  begin(p) { p.vel.x += Math.sin(p.yaw) * LUNGE; p.vel.z += Math.cos(p.yaw) * LUNGE; this.weapon.chainStart(this); }
  step(p, prev, t) {
    if (prev < HIT_AT && t >= HIT_AT) this.hit(p);
    if (t >= HIT_AT && t <= ACTIVE_T + 0.05) deflectArrows(this.reach + 0.6);
  }
  pose(m, u) { thrustPose(m, u); this.weapon.slide = slideAt(this.weapon.lv >= 1 ? LONG_SLIDE : THRUST_SLIDE, u); }
  clashes(t) { return t <= ACTIVE_T; }
  stop(p) { this.weapon.chainBroken = true; }
  hit(p) {
    const len = this.reach, w = p.stats.get('atkWidth'), kb = this.weapon.steps > 1 ? SPEAR_COMBO_KB : 1;
    const s = this.cur = p.has('wrath') ? this.stabW : this.stab;
    showSweep(p, s); s.mat.opacity = 0.85; s.g.scale.set(w, 1, len * 0.4); this.grow = 0; this.len = len;
    for (const el of infusions(this)) {   // favor Infuse: la scia dell'elemento avanza dal player alla punta (gelo: con i cristalli che spuntano al suo passaggio)
      const s = areaTrail({x: p.pos.x, z: p.pos.z, yaw: p.yaw, shape: 'rect', len, w, pal: el});
      if (el === 'frost') crystalRect(p, len, w, s);
    }
    let hit = false;
    for (const d of enemies) {
      if (!d.active || d.st !== 'ground' || d.hitId === game.atkId || !inRect(p, d, len, w)) continue;
      d.hitId = game.atkId;
      const [kx, kz] = knockDir(p, d);
      if (resolveHit(new Hit(p, d, kx, kz, {kb, src: this})) === 'hit') hit = true;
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
// Favor Sweep (weapon.sweepLv, 0..3): 1 rinculo più forte e lungo · 2 il rinculo travolge chi è dietro (spinta leggera, come il colpo d'elsa)
// · 3 la spazzata diventa un'onda che corre in avanti.
// La stessa mossa fa da terzo colpo della combo del primario (combo = true, kind 'sweepStrike'): fa danno (Hit, infusa) e il player resta fermo;
// al livello 5 del favor Spear ha tutto il livello 3 del favor Sweep (rinculo lungo, travolge chi è dietro, onda in avanti).
class SpearSweep extends Attack {
  constructor(weapon, combo = false) {
    super(weapon, combo ? 'sweepStrike' : 'sweep');
    this.combo = combo;
    this.sweep = makeSweep(PAL.playerLight, SWEEP_RANGE / 3.2, SWEEP_ARC / (Math.PI / 180));
    this.recoilT = 0; this.dx = 0; this.dz = -1;
    this.ram = makeRam(weapon.owner.m.g); this.ram.g.rotation.y = Math.PI; this.ram.g.position.z = -0.2;   // fronte d'urto sulla schiena
    this.gale = makeGale({arc: SWEEP_ARC, len: SWEEP_GALE_LEN, t: SWEEP_GALE_T, force: SWEEP_GALE_FORCE, r0: SWEEP_RANGE * 0.6});
  }
  get lv() { return this.combo ? (this.weapon.lv >= 5 ? 3 : 0) : this.weapon.sweepLv; }   // potenziamenti della spazzata (come il favor Sweep)
  get recoils() { return !this.combo || this.lv >= 3; }   // la spazzata della combo rincula solo al livello 5
  get cooldown() { return this.combo ? SWEEP_STRIKE_CD : null; }
  get recoilT0() { return RECOIL_T * (this.lv >= 1 ? RECOIL_STRONG_T : 1); }
  get recoilV() { return RECOIL_V * (this.lv >= 1 ? RECOIL_STRONG_V : 1); }
  get duration() { return SWEEP_T; }
  get spentAt() { return 0.4; }
  get moveScale() { return this.combo && !this.recoils ? 0 : 0.2; }
  begin(p) {
    if (this.combo) { p.vel.set(0, 0, 0); this.weapon.chainStart(this); }   // terzo colpo: fermo sul posto
    else { p.vel.x *= 0.3; p.vel.z *= 0.3; }
  }
  step(p, prev, t) {
    if (this.recoils && prev < RECOIL_AT && t >= RECOIL_AT) { this.recoilT = this.recoilT0; this.dx = -Math.sin(p.yaw); this.dz = -Math.cos(p.yaw); if (this.lv >= 2) this.ram.burst = 0.6; }
    if (prev < SWEEP_HIT_AT && t >= SWEEP_HIT_AT) {
      showSweep(p, this.sweep); if (this.lv >= 3) { this.gale.fire(p); this.sweep.mat.opacity = 0.95; }
      for (const el of infusions(this)) {   // favor Infuse (solo la spazzata della combo): scia lungo l'arco, nel verso della lancia
        if (el === 'frost') frostSwing(p, SWEEP_RANGE, SWEEP_ARC, -1);
        else swingTrail(p, SWEEP_RANGE, SWEEP_ARC, -1, el);
      }
    }
    if (t >= SWEEP_HIT_AT && prev <= SWEEP_HIT_END) {
      this.hit(p);
      deflectArrows(SWEEP_RANGE + 0.6, SWEEP_ARC + 15 * Math.PI / 180);   // l'arco è largo: respinge le frecce meglio del fendente
    }
  }
  pose(m, u) { spearSweepPose(m, u); this.weapon.slide = slideAt(SWEEP_SLIDE, u); }
  get driving() { return this.recoilT > 0; }
  drive(p, dt) {
    if (this.recoilT <= 0) return false;
    const k = this.recoilT / this.recoilT0;   // parte forte e si smorza
    this.recoilT -= dt;
    const v = this.recoilV * (0.45 + 0.55 * k);
    p.vel.x = this.dx * v; p.vel.z = this.dz * v;
    if (this.lv >= 2) this.ramHit(p);
    return true;
  }
  stop(p) { this.recoilT = 0; if (this.combo) this.weapon.chainBroken = true; }
  clashes(t) { return this.combo && t >= SWEEP_HIT_AT && t <= SWEEP_HIT_END; }
  // rinculo al livello 2: chi è dietro (nel verso del rinculo) viene travolto e spinto via, leggermente
  ramHit(p) {
    const back = Math.atan2(this.dx, this.dz);
    let hit = false;
    for (const d of enemies) {
      if (!d.active || d.st !== 'ground' || d.ramId === game.atkId) continue;
      const dx = d.pos.x - p.pos.x, dz = d.pos.z - p.pos.z, dist = Math.hypot(dx, dz);
      if (dist > RECOIL_RAM_RANGE || angDiff(back, Math.atan2(dx, dz)) > RECOIL_RAM_ARC) continue;
      d.ramId = game.atkId;
      let kx = this.dx * 0.5 + dx / (dist || 1) * 0.5, kz = this.dz * 0.5 + dz / (dist || 1) * 0.5; const l = Math.hypot(kx, kz) || 1;
      d.shove(kx / l, kz / l, RECOIL_RAM_FORCE); hit = true;
    }
    if (hit) { this.ram.pop = 1; game.hitstop = Math.max(game.hitstop, 0.06); game.shake = Math.max(game.shake, 0.22); game.events.emit('shoveLanded', {attack: this}); }
  }
  hit(p) {
    let hit = false;
    for (const d of enemies) {
      if (!d.active || d.st !== 'ground' || d.hitId === game.atkId || !inArc(p, d, SWEEP_RANGE, SWEEP_ARC)) continue;
      d.hitId = game.atkId;
      const [kx, kz] = knockDir(p, d);
      if (!this.combo) { d.shove(kx, kz); hit = true; }   // secondario: solo spinta
      else if (resolveHit(new Hit(p, d, kx, kz, {kb: SWEEP_STRIKE_KB, src: this})) === 'hit') hit = true;   // combo: danno (o parato)
    }
    if (hit) {
      this.sweep.mat.opacity = 0.95;
      game.hitstop = Math.max(game.hitstop, 0.08); game.shake = Math.max(game.shake, 0.3);
      game.events.emit(this.combo ? 'hitLanded' : 'shoveLanded', {attack: this});
    }
  }
  update(p, dt) { this.sweep.mat.opacity = Math.max(0, this.sweep.mat.opacity - dt * 2.2); updateRam(this.ram, dt, this.lv >= 2 && this.recoilT > 0); this.gale.update(dt); }
  reset(p) { this.recoilT = 0; this.sweep.mat.opacity = 0; this.gale.reset(); }
}

// ---------- raffica (secondo colpo): affondi rapidissimi in un arco molto stretto davanti ----------
// Un'area di danno vestita da affondi: si vede un affondo per volta, ma il danno arriva ogni FLURRY_TICK_EVERY affondi
// (4 affondi = 2 colpi, 6 = 3), altrimenti scudi e vita dei Knight spariscono in un attimo.
class SpearFlurry extends Attack {
  constructor(weapon) {
    super(weapon, 'flurry');
    this.sweep = makeSweep(PAL.player, FLURRY_RANGE / ATK_RANGE, FLURRY_ARC / DEG);
    this.n = 0;
  }
  get long() { return this.weapon.lv >= 3; }
  get duration() { return this.long ? FLURRY_LONG_T : FLURRY_T; }
  get jabs() { return this.long ? FLURRY_LONG_JABS : FLURRY_JABS; }
  get spentAt() { return 0.8; }
  get moveScale() { return 0.2; }
  // istante del colpo i-esimo: distribuiti tra l'ingresso e l'uscita della posa
  jabAt(i) { const a = 0.07, b = this.duration - 0.12; return a + (b - a) * i / Math.max(1, this.jabs - 1); }
  begin(p) { p.vel.x = Math.sin(p.yaw) * FLURRY_STEP; p.vel.z = Math.cos(p.yaw) * FLURRY_STEP; this.weapon.chainStart(this); this.n = 0; }
  step(p, prev, t) {
    while (this.n < this.jabs && t >= this.jabAt(this.n)) { this.jab(p, this.n === this.jabs - 1); this.n++; }
    if (t >= 0.07 && t <= this.duration - 0.08) deflectArrows(FLURRY_RANGE + 0.6, FLURRY_ARC + 10 * DEG);
  }
  pose(m, u) {
    const t = u * this.duration, d = this.duration;
    if (t < 0.07) thrustPose(m, 0.3 * t / 0.07);
    else if (t > d - 0.12) thrustPose(m, 0.62 + 0.38 * (t - (d - 0.12)) / 0.12);
    else thrustPose(m, 0.45);
    // la lancia scatta avanti e indietro nella mano a ogni affondo
    let s = GRIP;
    if (t >= 0.04 && t <= d - 0.06) {
      const per = (this.jabAt(1) - this.jabAt(0)) || 0.1, ph = ((t - this.jabAt(0) + per * 0.5) / per) % 1;
      s = THRUST_REACH + (0.75 - THRUST_REACH) * Math.abs(Math.cos(Math.PI * Math.max(0, ph)));
    } else if (t > d - 0.06) s = GRIP;
    this.weapon.slide = s;
  }
  clashes(t) { return t >= 0.05 && t <= this.duration - 0.1; }
  stop(p) { this.weapon.chainBroken = true; }
  jab(p, last) {
    showSweep(p, this.sweep); this.sweep.mat.opacity = 0.8;
    for (const el of infusions(this)) {
      // una scia corta per affondo, dal player verso la punta
      areaTrail({x: p.pos.x, z: p.pos.z, yaw: p.yaw, shape: 'sector', r: FLURRY_RANGE, half: FLURRY_ARC, inner: 0.2, mode: 'radial', pal: el, sweep: 0.07, fade: 0.6});
      if (el === 'frost') { const a = p.yaw + (Math.random() * 2 - 1) * FLURRY_ARC, ox = Math.sin(a), oz = Math.cos(a), rr = FLURRY_RANGE * 0.9;   // un cristallo per affondo
        crystal(p.pos.x + ox * rr, p.pos.z + oz * rr, 0, 0.6, ox, oz); }
    }
    if ((this.n + 1) % FLURRY_TICK_EVERY) return;   // affondo solo visivo
    game.atkId++;   // ogni colpo di danno è a sé: lo stesso nemico può essere colpito più volte
    const kb = last && this.weapon.steps < 3 ? 1 : FLURRY_KB;
    let hit = false;
    for (const d of enemies) {
      if (!d.active || d.st !== 'ground' || d.hitId === game.atkId || !inArc(p, d, FLURRY_RANGE, FLURRY_ARC)) continue;
      d.hitId = game.atkId;
      const [kx, kz] = knockDir(p, d);
      if (resolveHit(new Hit(p, d, kx, kz, {kb, src: this})) === 'hit') hit = true;
    }
    if (hit) { game.hitstop = Math.max(game.hitstop, 0.035); game.shake = Math.max(game.shake, 0.14); game.events.emit('hitLanded'); }
  }
  update(p, dt) { this.sweep.mat.opacity = Math.max(0, this.sweep.mat.opacity - dt * 5); }
  reset(p) { this.sweep.mat.opacity = 0; }
}

// ---------- giavellotto: NON IN USO (era il terzo colpo della combo; tenuto per dopo, per rimetterlo: attacks.javelin e combo nel costruttore di Spear) ----------
// Una lancia d'energia azzurra parte in avanti velocissima; quella vera resta in mano.
// Colpisce il primo nemico (livello 5: trapassa e colpisce tutti quelli che incontra), respinge le frecce che tocca. Vola sempre dritto.
function makeJavelin() {
  const mat = new THREE.MeshBasicMaterial({color: PAL.player, transparent: true, opacity: 0.95, depthWrite: false});
  const core = new THREE.MeshBasicMaterial({color: PAL.playerLight, transparent: true, opacity: 0.95, depthWrite: false});
  const tmat = new THREE.MeshBasicMaterial({color: PAL.player, transparent: true, opacity: 0.45, depthWrite: false, side: THREE.DoubleSide});
  const g = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 2.6), mat); shaft.position.z = -0.4; g.add(shaft);
  const inner = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 2.5), core); inner.position.z = -0.4; g.add(inner);
  const head = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.7, 4), mat); head.rotation.x = Math.PI / 2; head.position.z = 1.2; g.add(head);
  const tgeo = new THREE.PlaneGeometry(0.22, 1); tgeo.translate(0, 0.5, 0);   // scia: parte dalla coda e si allunga all'indietro
  const trail = new THREE.Mesh(tgeo, tmat); trail.rotation.x = Math.PI / 2; trail.position.z = -1.7; g.add(trail);
  g.scale.set(2.4, 2.4, 1.4); g.visible = false; scene.add(g);
  return {g, mat, trail, on: false, t: 0, dx: 0, dz: 1, hits: new Set()};
}
class SpearThrow extends Attack {
  constructor(weapon) {
    super(weapon, 'javelin');
    this.jav = makeJavelin();
  }
  get duration() { return THROW_T; }
  get spentAt() { return 0.45; }
  get cooldown() { return THROW_CD; }
  get moveScale() { return 0.2; }
  begin(p) { p.vel.x *= 0.3; p.vel.z *= 0.3; this.weapon.chainStart(this); this.aim(p); }
  step(p, prev, t) { if (prev < THROW_AT && t >= THROW_AT) { this.aim(p); this.fire(p); } }
  // mira assistita leggera: il player si gira verso il nemico più allineato entro JAV_HOME_ARC (anche lontano);
  // il giavellotto poi vola sempre dritto
  aim(p) {
    let best = JAV_HOME_ARC, yaw = null;
    for (const d of enemies) {
      if (!d.active || d.st !== 'ground') continue;
      const a = Math.atan2(d.pos.x - p.pos.x, d.pos.z - p.pos.z), diff = angDiff(p.yaw, a);
      if (diff < best) { best = diff; yaw = a; }
    }
    if (yaw !== null) p.yaw = yaw;
  }
  // un affondo più ampio e deciso: la lancia d'energia parte dalla punta nel momento del colpo
  pose(m, u) { thrustPose(m, Math.min(1, u * 0.95)); this.weapon.slide = slideAt(THRUST_SLIDE, u); }
  stop(p) { this.weapon.chainBroken = true; }
  fire(p) {
    const j = this.jav;
    j.dx = Math.sin(p.yaw); j.dz = Math.cos(p.yaw); j.t = 0; j.on = true; j.hits.clear();
    j.g.position.set(p.pos.x + j.dx * 1.2, 1.35, p.pos.z + j.dz * 1.2); j.g.rotation.set(0, p.yaw, 0); j.g.visible = true; j.trail.scale.y = 0.01;
    game.shake = Math.max(game.shake, 0.2);
  }
  update(p, dt) {
    const j = this.jav;
    if (!j.on) return;
    j.t += dt;
    const pos = j.g.position;
    const x0 = pos.x, z0 = pos.z, step = JAV_SPEED * dt;
    pos.x += j.dx * step; pos.z += j.dz * step;
    j.trail.scale.y = Math.min(4, j.t * JAV_SPEED);
    for (const el of infusions(this)) {   // scia dell'elemento dietro il giavellotto (gradino dell'infusa: fx/infuseFx.js)
      const F = infuseFx(el);
      for (let i = scaled(2, F.count); i > 0; i--) emitPuff(el, j.g.position.x - j.dx * Math.random() * 2, 1.35 + (Math.random() - 0.5) * 0.4, j.g.position.z - j.dz * Math.random() * 2, -j.dx * 2, 1.5, -j.dz * 2, 0.32 * F.life, 0.4 * F.size, F.alpha);
    }
    // segmento percorso in questo frame (è veloce: si controlla tutto il tratto, non solo il punto d'arrivo)
    const near = (px, pz, r) => {
      const t = Math.max(0, Math.min(step, (px - x0) * j.dx + (pz - z0) * j.dz));
      return Math.hypot(px - (x0 + j.dx * t), pz - (z0 + j.dz * t)) < r;
    };
    let hit = false, stop = false;
    for (const d of enemies) {
      if (!d.active || d.st !== 'ground' || j.hits.has(d) || !near(d.pos.x, d.pos.z, JAV_R)) continue;
      j.hits.add(d); game.atkId++; d.hitId = game.atkId;
      const r = resolveHit(new Hit(p, d, j.dx, j.dz, {kb: JAV_KB, src: this}));
      if (r === 'skip') continue;   // già raggiunto da un Bolt di questo lancio: lo attraversa
      if (r === 'hit') hit = true;
      if (this.weapon.lv < 5 || r !== 'hit') { stop = true; break; }   // senza trapasso (o se parato) si ferma al primo
    }
    for (const a of arrows) {
      if (!a.on || a.fall || a.deflected || !near(a.g.position.x, a.g.position.z, JAV_ARROW_R)) continue;
      turnArrow(a, ARROW_REFLECT_BACK ? backDir(a) : Math.atan2(j.dx, j.dz));
    }
    if (hit) { game.hitstop = Math.max(game.hitstop, 0.07); game.shake = Math.max(game.shake, 0.3); game.events.emit('hitLanded'); }
    if (stop) emitSparks(pos.x, pos.y, pos.z, 12);
    if (stop || j.t > JAV_LIFE || Math.hypot(pos.x, pos.z) > R + 2) { j.on = false; j.g.visible = false; }
  }
  reset(p) { this.jav.on = false; this.jav.g.visible = false; }
}

const HEAD_READY = new THREE.Color(PAL.player), HEAD_COOL = new THREE.Color(0xe4ebf0);
export class Spear extends Weapon {
  constructor(owner) {
    super(owner, 'spear', {cooldown: ATK_CD, stats: {atkRange: SPEAR_RANGE, atkWidth: SPEAR_WIDTH, aimRange: SPEAR_AIM}});
    this.headMat = new THREE.MeshLambertMaterial({color: PAL.player, flatShading: true});
    this.mesh = makeSpear(this.headMat); owner.m.sword.add(this.mesh);
    this.slide = GRIP; this.mesh.position.y = GRIP;
    this.attacks.primary = new SpearThrust(this);
    this.attacks.flurry = new SpearFlurry(this); this.attacks.sweepStrike = new SpearSweep(this, true);   // (giavellotto non in uso: SpearThrow)
    this.attacks.secondary = new SpearSweep(this);
    this.combo = [this.attacks.primary, this.attacks.flurry, this.attacks.sweepStrike];
    this.lv = 0;   // livello del favor Spear (0..5)
    this.sweepLv = 0;   // livello del favor Sweep (0..3)
    this.pop = 0;
  }
  get steps() { return this.lv >= 4 ? 3 : this.lv >= 2 ? 2 : 1; }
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
