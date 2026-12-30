// Ritual — il player: modello, scudo raccolto, arma impugnata (vedi src/weapons/), barcollamento sul bordo
// player: colori neutri; l'azzurro è dell'arma pronta e di ciò che è suo
import {PAL} from '../data/palette.js';
import {game} from '../core/game.js';
import {angDiff, lerpAngle} from '../core/math.js';
import {KB_PLAYER, MAGNET_R, SHIELD_BACK_ARC, SHIELD_COLOR, SHIELD_GUARD_ARC, SHIELD_WORN, STUN_PLAYER,
        TEETER_BACK, TEETER_MAX_V, TEETER_OUT_RATE, TEETER_SAVE, TEETER_SHOVE, TEETER_T} from '../data/tuning.js';
import {EDGE, R} from '../core.js';
const TEETER_R = R - 0.3;   // dove si resta in bilico: piedi sulla pietra, busto sporto sul vuoto
import {emitPebbles} from '../fx/debris.js';
import {Stats} from '../combat/Stats.js';
import {makeShield} from './models.js';
import {HERO_HIP, makeHero} from './hero.js';
import {Entity} from './Entity.js';
import {emitBlood} from '../fx/blood.js';
import {INVULN, damagePlayer} from '../player-health.js';
import {emitSparks} from '../combat.js';
import {shardMat} from './enemies/Knight.js';
import {guardClear} from './guard.js';
import {RUN_ARM, RUN_BK, RUN_BOB, RUN_FW, RUN_LEAN, RUN_POSES, RUN_STRIDE} from '../data/tuning.js';
import {stepDust} from '../fx/dust.js';
export const P_SHIELD_MAX = 3;   // scudo massimo di partenza (il favor Shield lo alza: P.shieldMax)
const TAU = Math.PI * 2;
class Player extends Entity {
  constructor() {
    super(makeHero({shirt: 0x8b9199, shirtDark: 0x6f757d, pants: 0x1b1c1f, pantsLight: 0x34363b, skin: 0xf3b9a6, dark: 0x1b1c1f, hair: 0x15161a,
                    leather: 0x5a4334, leatherDark: 0x3a2b22, boot: 0x2c2e33, sole: 0x141518,
                    guard: 0xd9a441, blade: PAL.player, fuller: PAL.playerDark, accent: PAL.player, accentDark: PAL.playerDark}));
    // scudo (raccolto da un Knight): tenuto davanti come il Knight, para i colpi frontali
    this.shieldHp = 0; this.shFlash = 0; this.shieldMax = P_SHIELD_MAX;
    this.shieldMat = new THREE.MeshLambertMaterial({color: 0xa889f5, flatShading: true});
    this.shieldG = makeShield(this.shieldMat); this.shieldG.position.set(-0.08, 1.3, 0.52); this.shieldG.rotation.x = -0.45;
    this.shieldG.visible = false; this.m.body.add(this.shieldG);
    this.shieldBack = false;   // con un'arma a due mani lo scudo va sulla schiena
    this.teeterT = -1; this.teeterLeft = 0;
    // statistiche: il base lo danno l'arma (portata, ampiezza, mira) e i power-up (magnete), i favor aggiungono modificatori
    this.stats = new Stats({magnet: MAGNET_R});
    this.weapon = null;   // impugnata con equip() (main.js)
    this.attack = null;   // mossa in corso (valida se atkT >= 0)
  }

  // ---------- arma e mosse ----------
  equip(weapon) {
    if (this.weapon && this.weapon !== weapon) this.weapon.show(false);
    this.weapon = weapon; weapon.equip(this); weapon.show(true);
    this.mountShield(weapon.twoHanded);
  }
  // scudo davanti (para quasi tutto tranne le spalle) o sulla schiena (para solo da dietro)
  mountShield(back) {
    this.shieldBack = back;
    if (back) { this.shieldG.position.set(0, 1.35, -0.42); this.shieldG.rotation.set(0.12, Math.PI, 0); }
    else { this.shieldG.position.set(-0.08, 1.3, 0.52); this.shieldG.rotation.set(-0.45, 0, 0); }
  }
  // slot: 'primary' / 'secondary'; p.yaw è già orientato verso il bersaglio
  startAttack(slot) {
    const a = this.weapon.attack(slot);
    this.attack = a; this.atkT = 0;
    game.atkCd = game.atkCdMax = a.cooldown ?? this.weapon.cooldown; game.atkId++; a.swing = (a.swing || 0) + 1;   // swing: esecuzione della mossa (Thunder)
    a.begin(this);
    game.events.emit('attackStarted', {attack: a});
  }
  // avanza la mossa in corso; false se è stata interrotta prima di mettersi in posa (es. scontro di lame)
  attackStep(dt) {
    const a = this.attack, prev = this.atkT;
    this.atkT += dt;
    a.step(this, prev, this.atkT);
    if (this.atkT < 0) return false;
    const u = Math.min(1, this.atkT / a.duration);
    a.pose(this.m, u);
    if (u >= a.spentAt && this.weapon.ready) this.weapon.setReady(false);   // colpo eseguito: arma in ricarica
    if (this.atkT >= a.duration) { this.atkT = -1; this.m.body.rotation.x = 0; }
    return true;
  }
  get attacking() { return this.atkT >= 0 && !!this.attack; }
  get moveScale() { return this.attacking ? this.attack.moveScale : 1; }
  get bladeActive() { return this.attacking && this.attack.clashes(this.atkT); }   // può incrociare le lame nemiche
  get attackDriving() { return this.attacking && this.attack.driving; }
  driveAttack(dt) { return this.attacking && this.attack.drive(this, dt); }
  stopAttackMotion() { if (this.attack) this.attack.stop(this); }
  // mossa spezzata (scontro di lame): niente posa, arma in ricarica
  interruptAttack() { this.stopAttackMotion(); this.atkT = -1; this.weapon.setReady(false); }
  // corsa a scatti (sostituisce la camminata di Entity): fase continua sulla distanza percorsa, posa mostrata a scatti
  // (RUN_POSES per ciclo, sfalsate di 45°: nessuna posa a gambe unite); a ogni appoggio uno sbuffo di polvere dietro il piede
  animateWalk(sp, dt, max) {
    const m = this.m, amt = Math.min(1, sp / max), prev = this.run || 0;
    this.run = prev + dt * sp * TAU / RUN_STRIDE;
    const q = TAU / RUN_POSES, o = Math.PI / 4, ph = Math.floor((this.run - o) / q + 1e-6) * q + o;
    const s = Math.sin(ph), leg = a => (a > 0 ? -RUN_FW : -RUN_BK) * a * amt;
    const aL = leg(s), aR = leg(-s);
    m.legL.rotation.x = aL; m.legR.rotation.x = aR;
    m.armL.rotation.x = s * RUN_ARM * amt; m.armR.rotation.x = -s * RUN_ARM * amt;
    // il bacino scende quanto serve perché la gamba dietro tocchi terra, più un piccolo rimbalzo
    m.body.position.y = (RUN_BOB * Math.abs(Math.cos(ph)) - HERO_HIP * (1 - Math.cos(Math.max(aL, aR))) * 0.85) * amt;
    m.body.rotation.x = RUN_LEAN * amt;
    this.walk = ph;   // le pose a riposo delle armi oscillano col passo (a scatti anche loro)
    if (amt > 0.5 && Math.floor(this.run / Math.PI) !== Math.floor(prev / Math.PI))
      stepDust(this.pos.x, this.pos.z, this.yaw, Math.floor(this.run / Math.PI) % 2 ? 1 : -1);
    return amt;
  }
  onFall() { guardClear(this); this.teeterT = -1; this.m.body.position.y = 0; game.state = 'fall'; if (this.deadT <= 0) game.events.emit('playerFell', {player: this}); }

  // ---------- barcollamento sul bordo ----------
  // superato il ciglio: se non ci si arriva troppo veloci, si resta in bilico per TEETER_T invece di cadere
  reachEdge() {
    const r = Math.hypot(this.pos.x, this.pos.z), ox = this.pos.x / r, oz = this.pos.z / r;
    const dashing = this.attackDriving; this.stopAttackMotion();   // il proprio scatto non fa cadere dritti
    if (!dashing && this.vel.x * ox + this.vel.z * oz > TEETER_MAX_V) return this.startFall();
    this.teeterT = 0; this.teeterLeft = TEETER_T; this.teeterR = Math.hypot(this.pos.x, this.pos.z); this.stun = 0; this.atkT = -1;
    this.vel.set(0, 0, 0);
    emitPebbles(this.pos.x, this.pos.z, ox, oz, 7);
    game.shake = Math.max(game.shake, 0.1);
    if (game.slowmo <= 0) { game.slowmo = 0.22; game.slowScale = 0.45; }   // un battito sospeso: "oh no"
    game.events.emit('playerTeeter', {player: this});
  }
  get teetering() { return this.teeterT >= 0; }
  // (ix, iz) = stick. Verso l'interno: salvo. Verso il vuoto: la finestra scade prima. Fermo: la finestra scade e cade.
  teeterStep(dt, ix, iz) {
    const r = Math.hypot(this.pos.x, this.pos.z), ox = this.pos.x / r, oz = this.pos.z / r;
    const push = ix * ox + iz * oz;                       // > 0 verso il vuoto, < 0 verso l'interno
    if (-push > TEETER_SAVE) return this.recover(ox, oz);
    this.teeterT += dt;
    this.teeterLeft -= dt * (push > TEETER_SAVE ? TEETER_OUT_RATE : 1);
    if (this.teeterLeft <= 0) { this.vel.set(ox * 3.5, 0, oz * 3.5); return this.startFall(); }
    if (Math.random() < dt * 6) emitPebbles(this.pos.x, this.pos.z, ox, oz, 1);
    this.vel.set(0, 0, 0);
    const nr = TEETER_R + (r - TEETER_R) * Math.exp(-20 * dt);   // scivola indietro sul ciglio (niente scatto)
    this.pos.x = ox * nr; this.pos.z = oz * nr; this.teeterR = nr;
    this.yaw = lerpAngle(this.yaw, Math.atan2(ox, oz), 1 - Math.exp(-14 * dt));   // guarda il vuoto
    this.teeterPose(this.teeterT, 1 - this.teeterLeft / TEETER_T);
  }
  // in bilico: busto sporto sul vuoto che ondeggia sempre di più, braccia a mulinello, una gamba sollevata a contrappeso
  teeterPose(t, k) {
    const m = this.m, a = Math.min(1, t / 0.08);          // entra in posa in un lampo
    const wob = 0.12 + 0.18 * k;                           // più passa il tempo, più l'equilibrio è precario
    m.body.rotation.x = a * (0.35 + 0.25 * k + Math.sin(t * 13) * wob);
    m.body.rotation.z = a * Math.sin(t * 8.5) * (0.1 + 0.15 * k);
    m.body.rotation.y = 0; m.body.position.y = 0;
    const spin = t * (16 + 10 * k);                        // mulinello che accelera
    m.armR.rotation.y = 0;
    m.armR.rotation.x = -1.4 - spin; m.armL.rotation.x = -1.4 - spin + Math.PI;
    m.legL.rotation.x = 0.15 + Math.sin(t * 13) * 0.1;     // piede piantato sul ciglio
    m.legR.rotation.x = a * (-0.9 - 0.3 * k);              // l'altra gamba all'indietro, a contrappeso
    m.sword.rotation.x = -1.3;
  }
  // ritorno in equilibrio: piccolo balzo verso l'interno, controllo restituito subito
  recover(ox, oz) {
    this.teeterT = -1;
    this.vel.set(-ox * TEETER_BACK, 0, -oz * TEETER_BACK);
    this.pos.x -= ox * 0.05; this.pos.z -= oz * 0.05;
    this.m.body.rotation.z = 0; this.m.legR.rotation.x = 0;
    game.events.emit('playerSteadied');
  }
  // dopo le collisioni tra corpi: un nemico che lo spinge verso il vuoto di più di TEETER_SHOVE in un colpo lo butta giù
  holdEdge() {
    if (!this.teetering || this.st !== 'ground') return;
    const r = Math.hypot(this.pos.x, this.pos.z), ox = this.pos.x / r, oz = this.pos.z / r;
    if (r > this.teeterR + TEETER_SHOVE) { this.vel.set(ox * 3, 0, oz * 3); return this.startFall(); }
  }
  // un colpo mentre si è in bilico (anche parato dallo scudo) butta giù; se la spinta va verso l'interno, rimette in piedi
  knockedOffEdge(kx, kz) {
    if (!this.teetering) return false;
    if (this.st !== 'ground') { this.teeterT = -1; return false; }   // ucciso: ci pensa la morte
    const r = Math.hypot(this.pos.x, this.pos.z), ox = this.pos.x / r, oz = this.pos.z / r;
    if (kx * ox + kz * oz < -0.2) { this.teeterT = -1; this.m.body.rotation.z = 0; this.m.legR.rotation.x = 0; return false; }
    this.vel.set(kx * KB_PLAYER, 0, kz * KB_PLAYER);
    this.startFall();
    return true;
  }
  // furia: i colpi rimbalzano, nessun effetto
  shrugOff({kx, kz}) {
    emitSparks(this.pos.x - kx * 0.6, 1.5, this.pos.z - kz * 0.6, 8); game.shake = Math.max(game.shake, 0.08);
  }
  // uno scudo in più (fino a shieldMax): ricompare se era rotto
  gainShield(n = 1) {
    if (this.shieldHp >= this.shieldMax) return false;
    this.shieldHp = Math.min(this.shieldMax, this.shieldHp + n); this.shieldG.visible = true; this.shFlash = 0.25;
    this.shieldMat.color.setHex(SHIELD_COLOR).lerp(SHIELD_WORN, 1 - this.shieldHp / this.shieldMax);
    game.hud.renderShields(); game.hud.shieldGain();
    return true;
  }
  // scudo di nuovo pieno (raccolto da terra, favor Shield)
  refillShield() {
    this.shieldHp = this.shieldMax; this.shieldG.visible = true; this.shieldMat.color.setHex(SHIELD_COLOR); this.shFlash = 0.25;
    game.hud.renderShields(); game.hud.shieldGain();
  }
  // colpo frontale con lo scudo in mano: lo assorbe lo scudo (k = direzione della spinta, l'attacco arriva da -k)
  blockHit({kx, kz}) {
    const from = Math.atan2(-kx, -kz);   // direzione da cui arriva il colpo
    const guarded = this.shieldBack ? angDiff(this.yaw + Math.PI, from) < SHIELD_BACK_ARC : angDiff(this.yaw, from) < SHIELD_GUARD_ARC;
    if (!(this.shieldHp > 0 && guarded)) return false;
    this.stopAttackMotion();
    this.shieldHp--; this.shFlash = 0.16; this.inv = INVULN; this.invShield = true;
    this.vel.x = kx * KB_PLAYER * 0.6; this.vel.z = kz * KB_PLAYER * 0.6;
    this.shieldMat.color.setHex(SHIELD_COLOR).lerp(SHIELD_WORN, 1 - this.shieldHp / this.shieldMax);
    const fx = this.pos.x + Math.sin(from) * 0.9, fz = this.pos.z + Math.cos(from) * 0.9;
    emitSparks(fx, 1.6, fz, 16);
    game.hitstop = 0.06; game.shake = 0.16;
    if (this.shieldHp <= 0) { this.shieldG.visible = false; emitBlood(fx, 1.3, fz, -kx, -kz, 14, shardMat); }
    game.hud.renderShields(this.shieldHp);
    game.events.emit('playerBlocked');
    this.knockedOffEdge(kx, kz);
    return true;
  }
  // colpo subito: perde un cuore
  hurt(hit) {
    const {kx, kz} = hit;
    this.stopAttackMotion();
    this.vel.x = kx * KB_PLAYER; this.vel.z = kz * KB_PLAYER;
    this.stun = STUN_PLAYER; this.flash = 0.12;
    emitBlood(this.pos.x, 1.6, this.pos.z, kx, kz, 7);
    game.hitstop = 0.04; game.shake = 0.14;
    this.inv = INVULN; this.invShield = false; damagePlayer(hit);
    game.events.emit('playerHurt');
    this.knockedOffEdge(kx, kz);
  }
}
export const P = new Player();
