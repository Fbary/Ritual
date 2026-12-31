// Ritual — la lancia: affondo lungo e stretto (danno) e, tenendo premuto, il giavellotto d'energia (solo spinta).
// Combo del primario: affondo → raffica → spazzata con danno (il player resta fermo; al livello 5 rincula, travolge chi è dietro e manda l'onda).
// Rispetto alla spada: colpisce più lontano ma bisogna mirare; la sua mobilità porta fuori dalla mischia, non dentro.
// Grammatica della punta: azzurra = pronta, bianca = in ricarica.
import {game} from '../core/game.js';
import {ease} from '../core/math.js';
import {PAL} from '../data/palette.js';
import {DEG} from '../core.js';
import {ARROW_REFLECT_BACK, ACTIVE_T, ATK_CD, ATK_RANGE, ATK_T, FLURRY_ARC, FLURRY_KB, FLURRY_RANGE, FLURRY_STEP,
        FLURRY_TICK_EVERY, HIT_AT, JAV_ARROW_R, JAV_BURST_FORCE, JAV_BURST_R, JAV_BURST_T, JAV_FORCE, JAV_HOME_ARC, JAV_PIERCE_FORCE, JAV_R, JAV_RANGE, JAV_SPEED, LUNGE, SPEAR_AIM, SPEAR_COMBO_KB, SPEAR_RANGE, SPEAR_WIDTH,
        SWEEP_STRIKE_CD, SWEEP_STRIKE_KB,
        SWEEP_ARC, SWEEP_GALE_ARC, SWEEP_GALE_FORCE, SWEEP_GALE_LEN, SWEEP_GALE_T, SWEEP_HIT_AT, SWEEP_HIT_END, SWEEP_RANGE, SWEEP_T, JAV_RECOIL_T, JAV_RECOIL_V, THROW_AT, THROW_CD, THROW_T} from '../data/tuning.js';
import {makeGale} from '../fx/gale.js';
import {arcDust} from '../fx/dust.js';
import {spearStrike} from '../fx/spearFx.js';
import {Hit, resolveHit} from '../combat/Hit.js';
import {inArc, knockDir, showSweep} from '../combat.js';
import {makeSpear, makeStab, makeSweep, spearSweepPose, spearThrowPose, thrustPose} from '../entities/models.js';
import {scene} from '../render/world.js';
import {angDiff} from '../core/math.js';
import {infusions} from '../combat/infusion.js';
import {areaTrail, swingTrail} from '../fx/swingTrail.js';
import {crystal, crystalRect, frostSwing} from '../fx/frost.js';
import {stun} from '../combat/status/Stunned.js';
import {Attack} from './Attack.js';
import {Weapon} from './Weapon.js';
import {hitstop, shake} from '../core/juice.js';
import {enemies} from '../entities/enemies/pool.js';
import {emitSparks} from '../fx/sparks.js';
import {arrows, backDir, deflectArrows, turnArrow} from '../entities/enemies/arrows.js';

// "b" è nel rettangolo davanti ad "a": lungo len, largo 2·halfW (un filo anche dietro, per chi è addosso)
export function inRect(a, b, len, halfW) {
  const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, s = Math.sin(a.yaw), c = Math.cos(a.yaw);
  const f = dx * s + dz * c, l = dx * c - dz * s, r = b.reach;   // r: bersaglio più grande del normale
  return f >= -0.3 - r && f <= len + r && Math.abs(l) <= halfW + r;
}

// presa: la mano stringe la lancia a metà (gruppo spostato in su lungo l'asse). Negli attacchi la lancia scorre
// nella mano e si allunga: nell'affondo la punta arriva in fondo all'impronta a terra, poi torna compatta.
const GRIP = 1.15;
// porto in corsa (vedi Spear.idlePose): braccio (scarto, oscillazione), gomito, angolo della lancia rispetto al busto eretto, in fuori
const SPEAR_RUN = {arm: -0.1, swing: 0.3, elbow: 0.45, angle: -1.75, out: -0.2};
const THRUST_REACH = -0.22, SWEEP_REACH = 0.1;
const LONG_REACH = -0.7;   // affondo lungo (favor): la mano scorre verso il fondo dell'asta   // spostamento a lancia distesa (affondo / spazzata)
// [u, spostamento]: interpolati con ease
const THRUST_SLIDE = [[0, GRIP], [0.14, GRIP + 0.2], [0.3, THRUST_REACH], [0.62, THRUST_REACH], [1, GRIP]];
const LONG_SLIDE = [[0, GRIP], [0.14, GRIP + 0.2], [0.3, LONG_REACH], [0.62, LONG_REACH], [1, GRIP]];
const SWEEP_SLIDE = [[0, GRIP], [0.14, GRIP], [0.4, SWEEP_REACH], [0.68, SWEEP_REACH], [1, GRIP]];
const THROW_SLIDE = [[0, GRIP], [0.18, GRIP + 0.35], [0.3, GRIP + 0.35], [0.4, THRUST_REACH], [0.66, THRUST_REACH], [1, GRIP]];   // giavellotto: arretrata sopra la spalla, poi scagliata
function slideAt(keys, u) {
  let i = 0; while (i < keys.length - 2 && u > keys[i + 1][0]) i++;
  const A = keys[i], B = keys[i + 1], t = ease(Math.min(1, Math.max(0, (u - A[0]) / (B[0] - A[0]))));
  return A[1] + (B[1] - A[1]) * t;
}

// Favor Spear (0..5, valori in data/weaponLevels.js): 1 affondo più lungo · 2 + raffica · 3 raffica più lunga · 4 + spazzata con danno · 5 la spazzata rincula, travolge e manda l'onda.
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
  get tier() { return this.weapon.tier('primary').thrust; }   // {range, long}
  get reach() { return this.owner.stats.get('atkRange') * this.tier.range; }
  get owner() { return this.weapon.owner; }
  begin(p) { p.vel.x += Math.sin(p.yaw) * LUNGE; p.vel.z += Math.cos(p.yaw) * LUNGE; this.weapon.chainStart(this); }
  step(p, prev, t) {
    if (prev < HIT_AT && t >= HIT_AT) { this.hit(p); spearStrike(); }   // onda d'aria e scintille in punta
    if (t >= HIT_AT && t <= ACTIVE_T + 0.05) deflectArrows(this.reach + 0.6);
  }
  pose(m, u) { thrustPose(m, u); this.weapon.slide = slideAt(this.tier.long ? LONG_SLIDE : THRUST_SLIDE, u); }
  get clashes() { const t = this.p.atkT; return t <= ACTIVE_T; }
  stop(p) { this.weapon.chainBreak(); }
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
    if (hit) { hitstop(0.07); shake(0.22); game.events.emit('hitLanded'); }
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

// ---------- spazzata (terzo colpo della combo, livello 4): arco largo davanti, danno; il player resta fermo ----------
// Al livello 5 del favor Spear manda anche un'onda d'urto in avanti, frontale e più stretta dell'arco (spinge, niente danno).
class SpearSweep extends Attack {
  constructor(weapon) {
    super(weapon, 'sweepStrike');
    this.sweep = makeSweep(PAL.playerLight, SWEEP_RANGE / 3.2, SWEEP_ARC / (Math.PI / 180));
    this.gale = makeGale({arc: SWEEP_GALE_ARC, len: SWEEP_GALE_LEN, t: SWEEP_GALE_T, force: SWEEP_GALE_FORCE, r0: SWEEP_RANGE * 0.6});
  }
  get big() { return this.weapon.tier('primary').sweepStrike.gale; }   // onda in avanti
  get duration() { return SWEEP_T; }
  get spentAt() { return 0.4; }
  get cooldown() { return SWEEP_STRIKE_CD; }
  get moveScale() { return 0; }
  begin(p) { p.vel.set(0, 0, 0); this.weapon.chainStart(this); }   // fermo sul posto
  step(p, prev, t) {
    if (prev < SWEEP_HIT_AT && t >= SWEEP_HIT_AT) {
      showSweep(p, this.sweep); if (this.big) { this.gale.fire(p); this.sweep.mat.opacity = 0.95; }
      arcDust(p.pos.x, p.pos.z, p.yaw, SWEEP_RANGE, SWEEP_ARC);   // polvere lungo l'arco
      for (const el of infusions(this)) {   // favor Infuse: scia lungo l'arco, nel verso della lancia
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
  stop(p) { this.weapon.chainBreak(); }
  get clashes() { const t = this.p.atkT; return t >= SWEEP_HIT_AT && t <= SWEEP_HIT_END; }
  hit(p) {
    let hit = false;
    for (const d of enemies) {
      if (!d.active || d.st !== 'ground' || d.hitId === game.atkId || !inArc(p, d, SWEEP_RANGE, SWEEP_ARC)) continue;
      d.hitId = game.atkId;
      const [kx, kz] = knockDir(p, d);
      if (resolveHit(new Hit(p, d, kx, kz, {kb: SWEEP_STRIKE_KB, src: this})) === 'hit') hit = true;   // danno (o parato)
    }
    if (hit) {
      this.sweep.mat.opacity = 0.95;
      hitstop(0.08); shake(0.3); game.events.emit('hitLanded');
    }
  }
  update(p, dt) { this.sweep.mat.opacity = Math.max(0, this.sweep.mat.opacity - dt * 2.2); this.gale.update(dt); }
  reset(p) { this.sweep.mat.opacity = 0; this.gale.reset(); }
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
  get tier() { return this.weapon.tier('primary').flurry; }   // {t, jabs}
  get duration() { return this.tier.t; }
  get jabs() { return this.tier.jabs; }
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
  get clashes() { const t = this.p.atkT; return t >= 0.05 && t <= this.duration - 0.1; }
  stop(p) { this.weapon.chainBreak(); }
  jab(p, last) {
    showSweep(p, this.sweep); this.sweep.mat.opacity = 0.8; spearStrike();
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
    if (hit) { hitstop(0.035); shake(0.14); game.events.emit('hitLanded'); }
  }
  update(p, dt) { this.sweep.mat.opacity = Math.max(0, this.sweep.mat.opacity - dt * 5); }
  reset(p) { this.sweep.mat.opacity = 0; }
}

// ---------- giavellotto (secondario, tenendo premuto): una lancia d'energia azzurra parte in avanti velocissima; quella vera resta in mano ----------
// Solo spinta, come il colpo d'elsa: nessun danno, ignora parate e scudi, interrompe l'attacco del nemico; respinge le frecce che tocca.
// Lancio da fermo, vola dritto per JAV_RANGE (anche sopra il vuoto oltre il bordo); al lancio il player si gira verso il nemico più allineato entro JAV_HOME_ARC.
// Favor Javelin (0..3, valori in data/weaponLevels.js): base si ferma sul primo e lo spinge · 1 il primo resta stordito (JAV_STUN)
// · 2 trapassa: il primo spinto e stordito, gli altri sulla linea spinti · 3 a fine volo esplode in un'onda circolare (chi è già stato spinto non la subisce).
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
  g.scale.set(2.9, 2.9, 1.4); g.visible = false; scene.add(g);   // un po' più spesso: si legge la linea che spinge
  return {g, mat, trail, on: false, t: 0, dx: 0, dz: 1, hits: new Set()};
}
class SpearThrow extends Attack {
  constructor(weapon) {
    super(weapon, 'javelin');
    this.jav = makeJavelin();
    this.recoilT = 0; this.dx = 0; this.dz = -1;
    this.burst = makeGale({arc: Math.PI, len: JAV_BURST_R, t: JAV_BURST_T, force: JAV_BURST_FORCE, r0: 0.4, radial: true});   // livello 3
  }
  get tier() { return this.weapon.tier('secondary'); }   // {stun, pierce, burst}
  get duration() { return THROW_T; }
  get spentAt() { return 0.45; }
  get cooldown() { return THROW_CD; }
  get moveScale() { return 0; }
  get releaseAt() { return THROW_AT; }   // bagliore della secondaria (fx/secondaryFlare.js): carica nella mano, lampo al lancio
  begin(p) { p.vel.set(0, 0, 0); this.aim(p); }   // da fermo
  step(p, prev, t) {
    if (prev < THROW_AT && t >= THROW_AT) {
      this.aim(p); this.fire(p);
      this.recoilT = JAV_RECOIL_T; this.dx = -Math.sin(p.yaw); this.dz = -Math.cos(p.yaw);   // lancia in avanti e rincula all'indietro
    }
  }
  // rinculo: uno scatto della mossa (arrivando al bordo si barcolla invece di cadere dritti); parte forte e si smorza
  get driving() { return this.recoilT > 0; }
  drive(p, dt) {
    if (this.recoilT <= 0) return false;
    const k = this.recoilT / JAV_RECOIL_T;
    this.recoilT -= dt;
    const v = JAV_RECOIL_V * (0.45 + 0.55 * k);
    p.vel.x = this.dx * v; p.vel.z = this.dz * v;
    return true;
  }
  stop(p) { this.recoilT = 0; }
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
  // alza la lancia sopra la spalla e la scaglia (diverso dall'affondo: si capisce che non è un colpo); la mano la tiene arretrata
  pose(m, u) { spearThrowPose(m, u); this.weapon.slide = slideAt(THROW_SLIDE, u); }
  fire(p) {
    const j = this.jav;
    j.dx = Math.sin(p.yaw); j.dz = Math.cos(p.yaw); j.t = 0; j.on = true; j.hits.clear();
    j.x0 = p.pos.x; j.z0 = p.pos.z;
    j.g.position.set(p.pos.x + j.dx * 1.2, 1.35, p.pos.z + j.dz * 1.2); j.g.rotation.set(0, p.yaw, 0); j.g.visible = true; j.trail.scale.y = 0.01;
    shake(0.2);
  }
  update(p, dt) {
    this.burst.update(dt);
    const j = this.jav;
    if (!j.on) return;
    j.t += dt;
    const pos = j.g.position;
    const x0 = pos.x, z0 = pos.z, done = Math.hypot(x0 - j.x0, z0 - j.z0);
    const step = Math.max(0, Math.min(JAV_SPEED * dt, JAV_RANGE - done));   // non oltre la gittata
    pos.x += j.dx * step; pos.z += j.dz * step;
    j.trail.scale.y = Math.min(4, j.t * JAV_SPEED);
    // segmento percorso in questo frame (è veloce: si controlla tutto il tratto, non solo il punto d'arrivo)
    const near = (px, pz, r) => {
      const t = Math.max(0, Math.min(step, (px - x0) * j.dx + (pz - z0) * j.dz));
      return Math.hypot(px - (x0 + j.dx * t), pz - (z0 + j.dz * t)) < r;
    };
    // in ordine di distanza lungo il volo: il primo toccato è davvero il primo sulla linea
    const along = d => (d.pos.x - x0) * j.dx + (d.pos.z - z0) * j.dz;
    const met = enemies.filter(d => d.active && d.st === 'ground' && !j.hits.has(d) && near(d.pos.x, d.pos.z, JAV_R + d.reach)).sort((a, b) => along(a) - along(b));
    let pushed = false, firstHit = false, stop = false;
    for (const d of met) {
      const first = j.hits.size === 0; firstHit = firstHit || first;
      j.hits.add(d);
      d.shove(j.dx, j.dz, first ? JAV_FORCE : JAV_PIERCE_FORCE); pushed = true;
      if (first && this.tier.stun) stun(d, this.tier.stun);
      if (!this.tier.pierce) { stop = true; break; }   // senza trapasso si ferma al primo
    }
    for (const a of arrows) {
      if (!a.on || a.fall || a.deflected || !near(a.g.position.x, a.g.position.z, JAV_ARROW_R)) continue;
      turnArrow(a, ARROW_REFLECT_BACK ? backDir(a) : Math.atan2(j.dx, j.dz));
    }
    if (pushed) {   // fermo immagine solo sul primo: attraversando la fila il giavellotto non si inceppa
      if (firstHit) hitstop(0.06);
      shake(0.3); game.events.emit('shoveLanded', {attack: this});
    }
    if (stop) emitSparks(pos.x, pos.y, pos.z, 12);
    if (stop || done + step >= JAV_RANGE - 1e-6) {
      j.on = false; j.g.visible = false;
      if (!stop && this.tier.burst) {   // fine del volo: onda circolare; chi è già stato spinto dal giavellotto non la subisce
        this.burst.fire({pos: {x: pos.x, z: pos.z}, yaw: 0});
        for (const d of j.hits) this.burst.hits.add(d);
        emitSparks(pos.x, pos.y, pos.z, 18); shake(0.35);
      }
    }
  }
  reset(p) { this.recoilT = 0; this.jav.on = false; this.jav.g.visible = false; this.burst.reset(); }
}

const HEAD_READY = new THREE.Color(PAL.player), HEAD_COOL = new THREE.Color(0xe4ebf0);
export class Spear extends Weapon {
  get lv() { return this.levels.primary; }   // livello del favor Spear (0..5)
  set lv(v) { this.setLevel('primary', v); }
  get javLv() { return this.levels.secondary; }   // livello del favor Javelin (0..3)
  set javLv(v) { this.setLevel('secondary', v); }
  constructor(owner) {
    super(owner, 'spear', {cooldown: ATK_CD, stats: {atkRange: SPEAR_RANGE, atkWidth: SPEAR_WIDTH, aimRange: SPEAR_AIM}});
    this.headMat = new THREE.MeshLambertMaterial({color: PAL.player, flatShading: true});
    this.mesh = makeSpear(this.headMat); owner.m.sword.add(this.mesh);
    this.slide = GRIP; this.mesh.position.y = GRIP;
    this.attacks.primary = new SpearThrust(this);
    this.attacks.flurry = new SpearFlurry(this); this.attacks.sweepStrike = new SpearSweep(this);
    this.attacks.secondary = new SpearThrow(this);   // giavellotto
    this.combo = [this.attacks.primary, this.attacks.flurry, this.attacks.sweepStrike];
    this.pop = 0;
  }
  // nastro in punta solo sulla spazzata (affondo e raffica sono dritti: linee di velocità e onda in punta, fx/spearFx.js)
  trailTip(a) { return a === this.attacks.sweepStrike ? {obj: this.mesh, tip: -2.4, base: -1.6, width: 1} : null; }
  show(on) { this.mesh.visible = on; }
  // in corsa (p.run): braccio quasi disteso lungo il fianco che oscilla poco, gomito appena piegato; il polso tiene la lancia
  // ferma, inclinata con la punta avanti un po' più alta del fondo, un po' in fuori: l'asta non passa mai per braccio e fianco
  idlePose(p, amt) {
    p.idleSwordPose(amt);
    const a = p.run, m = p.m;
    if (!a) { if (this.runOut) { m.sword.rotation.z = 0; this.runOut = false; } return; }
    const armX = SPEAR_RUN.arm + Math.sin(p.walk) * SPEAR_RUN.swing;   // indietro quando la gamba destra è avanti (braccia opposte alle gambe)
    m.armR.rotation.x += (armX - m.armR.rotation.x) * a; m.armR.rotation.y *= 1 - a;
    m.foreR.rotation.x = -SPEAR_RUN.elbow * a;
    const want = SPEAR_RUN.angle - (m.body.rotation.x + m.armR.rotation.x + m.foreR.rotation.x);
    m.sword.rotation.x += (want - m.sword.rotation.x) * a;
    m.sword.rotation.z = SPEAR_RUN.out * a; this.runOut = true;
  }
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
