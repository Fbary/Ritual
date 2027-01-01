// Ritual — base dei nemici: spawn, colpi subiti, morte, corpo a terra
// Ogni archetipo (Fighter, Archer, Knight, Slime, Sorcerer) estende Enemy e ridefinisce solo ciò che lo distingue:
// static STATES (IA: tabella di stati, core/StateMachine.js), animate() (pose), die() (stile della morte), blockHit() (parate), gli hook onSpawn / onHurt / onKilled / onFreeze.
// Il giro di ogni fotogramma (update, step) è qui, uguale per tutti.
import {EDGE, R} from '../../core.js';
import {game} from '../../core/game.js';
import {ease, lerpAngle} from '../../core/math.js';
import {BODY_R, FRICTION, HURT_STUN, KB} from '../../data/tuning/combat.js';
import {F_ACC, F_GONE} from '../../data/tuning/enemies.js';
import {BASH_KB, BASH_STUN} from '../../data/tuning/weapons.js';
import {BODIES} from '../../data/bodies.js';
import {byOf} from '../../combat/Hit.js';
import {Stats} from '../../combat/Stats.js';
import {StateMachine} from '../../core/StateMachine.js';
import {ARCHETYPES} from '../../data/archetypes.js';
import {makeSweep} from '../models.js';
import {PAL} from '../../data/palette.js';
import {Entity} from '../Entity.js';
import {P} from '../Player.js';
import {emitBlood, emitFountain} from '../../fx/blood.js';
import {CUT_GONE, _ax} from '../../fx/gore.js';
import {startAbsorb} from '../../progression/skull-charge.js';
import {charBody, crumble, restoreBody} from '../../fx/char.js';
const CHAR_HOLD = 0.14;   // s di corpo annerito e fermo prima di sbriciolarsi
export class Enemy extends Entity {
  constructor(type, model) {
    super(model);
    this.type = type;
    this.arch = ARCHETYPES[type];     // dati dell'archetipo (src/data/archetypes.js)
    this.stats = new Stats({dmg: this.arch.dmg ?? 1});   // danno dei suoi colpi (Hit)
    this.active = false;
    this.sweep = makeSweep(PAL.danger);   // il colpo nemico è rosso come il suo preavviso
    this.sm = new StateMachine(this, this.constructor.STATES, {key: 'ai', timer: 'aiT', name: type});   // IA: stato in e.ai, timer in e.aiT
    this._c = {dx: 0, dz: 0, dist: 1, toP: 0, blink: 0};   // contesto del fotogramma passato agli stati
  }
  // cambio di stato dell'IA (t: durata, al posto di quella dello stato)
  go(name, t) { this.sm.go(name, t); }
  // stato in cui si muove liberamente (dopo lo spawn, un colpo o il disgelo)
  get roamAi() { return 'approach'; }
  // attesa prima del primo attacco
  initialCd() { return 0.6 + Math.random() * 1.4; }
  get body() { return BODIES[this.arch.body || 'human']; }
  get size() { return this.arch.scale ?? 1; }
  get radius() { return this.arch.radius ?? BODY_R * this.size; }
  get hpFrac() { return Math.max(0, this.hp) / this.maxHp; }   // vita rimasta (0..1): per una barra della vita
  // stati che l'archetipo non accetta (arch.immune: id degli stati, es. 'frozen', 'stunned', o 'stun' per lo stordimento dei Bolt)
  rejects(status) { const im = this.arch.immune; return !!im && im.includes(typeof status === 'string' ? status : status.id); }
  absorbsArea() { return false; }   // un effetto ad area che non si para (Flame Storm): true se lo assorbe senza subirlo (bolla del Sorcerer)
  spawn(x, z) {
    const F = this;
    F.statuses.clear(); restoreBody(F);
    Object.assign(F, {active: true, charred: false, st: 'ground', hp: F.arch.hp, maxHp: F.arch.hp, phase: 0, ai: 'spawn', aiT: 0.55, cd: F.initialCd(),
                      atkT: -1, stun: 0, flash: 0.2, pop: 0, deadT: 0, hitId: -1, splat: false, hitBy: null, pushedBy: null, parries: [], infCd: {}, side: Math.random() < 0.5 ? 1 : -1});
    F.pos.set(x, 0, z); F.vel.set(0, 0, 0); F.setDeadEyes(false);
    F.yaw = Math.atan2(P.pos.x - x, P.pos.z - z);
    F.m.body.rotation.set(0, 0, 0); F.m.body.position.set(0, 0, 0); F.m.armR.rotation.set(0, 0, 0); F.m.armL.rotation.set(0, 0, 0);
    F.m.g.visible = true; F.m.head.visible = true; F.fount = 0; F.fountY = 0; F.splatAt = null; F.cut = false; F.shattered = false;
    if (F.cutHidden) { F.cutHidden.forEach(c => { c.visible = true; }); F.cutHidden = null; }
    this.onSpawn();
    if (this.arch.boss) game.events.emit('bossStart', {enemy: this});
  }
  onSpawn() {}
  // fasi legate alla vita (arch.phases: soglie decrescenti della vita rimasta, es. [0.5, 0.25]): passata una soglia, onPhase(n)
  // con n = 1, 2... e l'evento enemyPhase. Il comportamento di ogni fase lo decide l'archetipo
  checkPhase() {
    const th = this.arch.phases; if (!th) return;
    let n = 0; while (n < th.length && this.hpFrac <= th[n]) n++;
    while (this.phase < n) { this.phase++; this.onPhase(this.phase); game.events.emit('enemyPhase', {enemy: this, phase: this.phase}); }
  }
  onPhase(n) {}
  // un fotogramma (update.js), da vivo o da morto, finché il corpo resta in scena
  update(dt) {
    const e = this;
    if (e.st === 'ground') {
      e.statuses.update(dt);
      const c = e.statuses.controller();   // es. congelato: lo stato prende il posto dell'IA
      if (e.st !== 'ground') {}            // ucciso da uno stato in questo frame (bruciatura): niente IA, rimetterebbe su la mira
      else if (c) c.control(e, dt); else e.step(dt);
    } else if (e.st === 'dead') e.deadStep(dt);
    else e.fallStep(dt);
    if (e.st !== 'ground') {
      e.deadT += e.st === 'fall' ? dt : 0;
      if (e.deadT >= (e.cut || e.charred ? CUT_GONE : F_GONE)) { e.active = false; e.m.g.visible = false; }
      else if (e.shattered) e.m.g.visible = false;
    }
    if (e.st === 'ground' || e.deadT < (e.cut ? CUT_GONE - 0.3 : 0.9)) e.pop = Math.min(1, e.pop + dt * 4);
  }
  syncModel(dt) {
    const sw = this.sweep.mat;
    if (!this.active) { sw.opacity = 0; return; }
    super.syncModel(dt);
    sw.opacity = Math.max(0, sw.opacity - dt * 2.2);   // l'area del suo colpo svanisce
  }
  // IA e animazione a terra, un fotogramma: timer, player fuori gioco → 'idle', stordimento (solo attrito)
  // oppure lo stato corrente, poi movimento, camminata, animate() dell'archetipo, caduta dal bordo.
  // Uno stato con air: true (salto) va fino in fondo anche a player morto, si muove da sé e non cade dal bordo
  step(dt) {
    const e = this;
    e.cd -= dt; e.aiT -= dt;
    const c = e._c, dx = c.dx = P.pos.x - e.pos.x, dz = c.dz = P.pos.z - e.pos.z;
    c.dist = Math.hypot(dx, dz) || 0.001; c.toP = Math.atan2(dx, dz); c.blink = 0;
    if (game.state !== 'play' && e.ai !== 'idle' && !e.sm.def.air) e.go('idle');   // player morto o caduto: i nemici si fermano
    if (e.stun > 0) {                            // sbalzato: nessun controllo, solo attrito
      e.stun -= dt; e.brake(FRICTION, dt);
    } else e.sm.update(dt, c);
    const air = e.sm.def.air;
    if (!air) { e.pos.x += e.vel.x * dt; e.pos.z += e.vel.z * dt; }
    const sp = Math.hypot(e.vel.x, e.vel.z);
    const amt = e.animateWalk(e.stun > 0 ? 0 : sp, dt, e.walkSpeed);
    e.animate(dt, c, amt);
    if (!air && Math.hypot(e.pos.x, e.pos.z) > EDGE) e.startFall();
  }
  get walkSpeed() { return 1; }   // velocità di corsa piena per l'animazione della camminata
  animate(dt, c, amt) {}          // pose dell'archetipo (dopo movimento e camminata)
  brake(k, dt) { const f = Math.exp(-k * dt); this.vel.x *= f; this.vel.z *= f; }                    // frena
  turnTo(yaw, k, dt) { this.yaw = lerpAngle(this.yaw, yaw, 1 - Math.exp(-k * dt)); }                // si gira verso yaw
  // movimento verso (dx, dz): evita il bordo; vicino al ciglio toglie la componente verso l'esterno e spinge verso il centro
  steer(dx, dz, speed, dt) {
    const e = this;
    speed *= e.statuses.speed;   // rallentato (Freeze)
    const r = Math.hypot(e.pos.x, e.pos.z);
    if (r > R - 4 && r > 0.01) {
      const ox = e.pos.x / r, oz = e.pos.z / r, out = dx * ox + dz * oz;
      const w = Math.min(1, (r - (R - 4)) / 2.5);
      if (out > 0) { dx -= ox * out; dz -= oz * out; }
      dx -= ox * w; dz -= oz * w;
    }
    const l = Math.hypot(dx, dz);
    const tx = l > 0.001 ? dx / l * speed : 0, tz = l > 0.001 ? dz / l * speed : 0;
    const k = 1 - Math.exp(-F_ACC * dt);
    e.vel.x += (tx - e.vel.x) * k; e.vel.z += (tz - e.vel.z) * k;
  }
  // il nemico con lo scudo verso (sx, sz) para i colpi da quella direzione
  shieldBlocks(sx, sz) { return false; }
  // colpo andato a segno (vedi resolveHit): hit.dmg di danno, spinta kb × KB × arch.kbTaken, stordimento hit.stun / arch.stun
  hurt(hit) {
    const d = this, {kx, kz, kb = 1} = hit, dmg = hit.dmg ?? 1;
    if (hit.element === 'fire' && d.hp <= dmg) { d.charDeath(); return; }   // fuoco letale: annerito, niente sangue
    game.events.emit('enemyDamage', {enemy: d, hit});   // prima del danno: scarica lo stato Thunder (combat/status/Thunder.js)
    d.hp -= dmg;
    if (d.hp > 0) d.checkPhase();
    if (d.hp <= 0) {
      d.setDeadEyes(true);   // prima di staccare testa / busto: le copie hanno già le X
      const fz = d.statuses.get('frozen'); if (fz) fz.shatter(d, kx, kz);
      d.die(kx, kz);
      return;
    }
    const kt = d.arch.kbTaken ?? 1;
    d.vel.x = kx * KB * kb * kt; d.vel.z = kz * KB * kb * kt;
    d.flash = 0.14; d.atkT = -1; d.stun = hit.stun ?? d.arch.stun ?? HURT_STUN;
    emitBlood(d.pos.x, 1.6, d.pos.z, kx, kz, 10);
    if (d.m.bladeMat) d.m.bladeMat.emissive.setScalar(0);
    d.onHurt();
  }
  // chi lo ha colpito e chi lo ha spinto per ultimo (combat/Hit.js byOf): un colpo senza spinta (bruciatura, Bolt) mentre scivola
  // verso il bordo non toglie il merito della caduta a chi lo ha spinto
  credit(by, pushed) { this.hitBy = by; if (pushed) this.pushedBy = by; }
  // colpo d'elsa del player: nessun danno, sbalzato forte, perde l'attacco in corso (anche in guardia o dietro lo scudo)
  // force: moltiplicatore della spinta (colpo a terra del martello: più forte) · src: la mossa che spinge (combat/Hit.js byOf)
  shove(kx, kz, force = 1, src = null) {
    const d = this;
    d.credit(byOf(src), true);
    d.vel.x = kx * BASH_KB * force; d.vel.z = kz * BASH_KB * force;
    d.atkT = -1;   // niente lampo bianco: quello è il segno del danno inflitto
    if (d.m.bladeMat) d.m.bladeMat.emissive.setScalar(0);
    if (d.has('frozen')) return;                 // nel ghiaccio: scivola e basta
    d.stun = Math.max(d.stun, BASH_STUN);
    this.onShoved();
  }
  onShoved() { if (this.ai !== 'daze') { this.go(this.roamAi); this.cd = Math.max(this.cd, 0.9); } }
  // reazione a un colpo non letale
  onHurt() { if (this.ai !== 'daze') { this.go('approach'); this.cd = Math.max(this.cd, 1.2); } }
  // colpo letale: stile di morte dell'archetipo (di base: sbalzato all'indietro)
  die(kx, kz) {
    const d = this;
    d.vel.x = kx * KB * 1.25; d.vel.z = kz * KB * 1.25;
    d.flash = 0.14; d.atkT = -1; d.stun = 0.45;
    emitBlood(d.pos.x, 1.6, d.pos.z, kx, kz, 16);
    if (d.m.bladeMat) d.m.bladeMat.emissive.setScalar(0);
    d.kill(false);
  }
  // morte (fell: caduto dall'arena): conta l'uccisione e prepara i drop
  kill(fell) {
    const e = this;
    e.setDeadEyes(true);
    e.deadT = 0; e.atkT = -1;
    e.onKilled();
    if (!fell) e.st = 'dead';
    const by = fell ? e.pushedBy : e.hitBy;
    game.events.emit('enemyKilled', {enemy: e, fell, by});   // punteggio, drop
    if (e.arch.boss) game.events.emit('bossDefeated', {enemy: e, fell, by});
  }
  onKilled() {}
  // morte per bruciatura: annerito di colpo nella posa che aveva, poi si sbriciola in carbone (deadStep). Niente sangue
  charDeath() {
    const d = this;
    game.events.emit('enemyDamage', {enemy: d, hit: null});
    d.hp = 0; d.vel.set(0, 0, 0); d.atkT = -1; d.stun = 0; d.flash = 0; d.charred = true; d.splat = true;
    charBody(d);
    d.kill(false);
  }
  onFall() { this.kill(true); game.events.emit('enemyFell', {enemy: this, by: this.pushedBy}); }
  // congelato dall'Ice Storm: si interrompe ciò che stava facendo
  onFreeze() { if (this.m.bladeMat) this.m.bladeMat.emissive.setScalar(0); }
  // morto a terra: sbalzato, cade all'indietro, poi sparisce
  deadStep(dt) {
    const e = this;
    e.deadT += dt;
    if (e.charred) {   // carbone: posa bloccata, poi il mucchietto di pezzi neri (l'energia va comunque al teschio, senza macchia)
      if (!e.shattered && e.deadT >= CHAR_HOLD) {
        e.shattered = true; e.m.g.visible = false;
        crumble(e.pos.x, e.pos.z, e.body.ash[0], e.body.ash[1], CUT_GONE - CHAR_HOLD);
        startAbsorb(e.pos.x, e.pos.z, true, game.charged, e.arch.charge);
      }
      return;
    }
    const f = Math.exp(-FRICTION * dt); e.vel.x *= f; e.vel.z *= f;
    e.pos.x += e.vel.x * dt; e.pos.z += e.vel.z * dt;
    this.deadPose();
    const popAt = e.cut ? CUT_GONE - 0.3 : 0.9;
    if (e.deadT > popAt) e.pop = Math.max(0, 1 - (e.deadT - popAt) / 0.3);
    // il corpo tocca terra: macchia di sangue sotto il busto (non succede se cade dall'arena)
    if (e.fount > 0) {   // getto dal collo mozzato, segue il corpo che cade
      e.fount -= dt;
      const n = e.m.body.localToWorld(_ax.set(0, e.fountY || 1.6, 0));
      emitFountain(n.x, n.y, n.z, e.fount > 0.3 ? 3 : 1);
    }
    if (e.splatAt && !e.splat) {   // decapitato: la macchia nasce subito dove ha ricevuto il colpo
      e.splat = true;
      startAbsorb(e.splatAt[0], e.splatAt[1], false, game.charged, e.arch.charge, e.splatColor);
    }
    if (!e.splat && e.deadT >= 0.35) {
      e.splat = true;
      startAbsorb(e.pos.x - Math.sin(e.yaw) * 1.3, e.pos.z - Math.cos(e.yaw) * 1.3, false, game.charged, e.arch.charge, e.splatColor);  // teschio carico: la macchia resta e svanisce
    }
    if (Math.hypot(e.pos.x, e.pos.z) > EDGE) { e.st = 'fall'; e.tFall = 0; e.vel.y = 1; e.spin.set(0, 0, 0); }
  }
  deadPose() {
    const e = this;
    if (e.shattered) {
      // il modello è nascosto: i pezzi vivono da soli
    } else if (e.cut) {
      const u = Math.min(1, Math.max(0, e.deadT - 0.3) / 0.3);
      e.m.body.rotation.x = 1.45 * ease(u); e.m.body.position.y = 0;
    } else {
      const t = Math.min(1, e.deadT / 0.35);
      e.m.body.rotation.x = -1.45 * ease(t); e.m.body.position.y = 0.25 * ease(t);
      e.m.armR.rotation.y = 0; e.m.armL.rotation.x = e.m.armR.rotation.x = -2.8 * t;
    }
  }
}
