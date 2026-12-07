// Ritual — il player: modello, scudo raccolto, scia del fendente, colore della lama
// player: colori neutri. Grammatica della spada: azzurra = pronta, bianca = in ricarica
import {PAL} from '../data/palette.js';
import {game} from '../core/game.js';
import {angDiff, lerpAngle} from '../core/math.js';
import {AIM_RANGE, ATK_ARC, ATK_RANGE, KB_PLAYER, MAGNET_R, SHIELD_COLOR, SHIELD_GUARD_ARC, SHIELD_WORN, STUN_PLAYER,
        TEETER_BACK, TEETER_MAX_V, TEETER_OUT_RATE, TEETER_SAVE, TEETER_SHOVE, TEETER_T} from '../data/tuning.js';
import {EDGE, R} from '../core.js';
const TEETER_R = R - 0.3;   // dove si resta in bilico: piedi sulla pietra, busto sporto sul vuoto
import {emitPebbles} from '../fx/debris.js';
import {makeRam, updateRam} from '../fx/ram.js';
import {Stats} from '../combat/Stats.js';
import {makeHumanoid, makeShield, makeSweep} from './models.js';
import {Entity} from './Entity.js';
import {emitBlood} from '../fx/blood.js';
import {INVULN, damagePlayer} from '../player-health.js';
import {emitSparks} from '../combat.js';
import {shardMat} from './enemies/Knight.js';
export const P_SHIELD_MAX = 3;
export const WRATH_RANGE = 1.4, WRATH_ARC = 1.3;   // furia: fendente più ampio
class Player extends Entity {
  constructor() {
    super(makeHumanoid({shirt: 0x8b9199, pants: 0x1b1c1f, skin: 0xf3b9a6, dark: 0x1b1c1f, hair: 0x15161a,
                        guard: 0xd9a441, blade: PAL.player, fuller: PAL.playerDark}));
    // scudo (raccolto da un Knight): tenuto davanti come il Knight, para i colpi frontali
    this.shieldHp = 0; this.shFlash = 0;
    this.shieldMat = new THREE.MeshLambertMaterial({color: 0x6cbcf0, flatShading: true});
    this.shieldG = makeShield(this.shieldMat); this.shieldG.position.set(-0.08, 1.3, 0.52); this.shieldG.rotation.x = -0.45;
    this.shieldG.visible = false; this.m.body.add(this.shieldG);
    this.sweep = makeSweep(PAL.player);
    this.sweepW = makeSweep(0xff3a24, WRATH_RANGE, 60 * WRATH_ARC);
    this.ram = makeRam(this.m.g);   // colpo d'elsa: fronte d'urto davanti al corpo
    this.atkKind = 'slash'; this.dashT = 0; this.dashX = 0; this.dashZ = 1;
    // statistiche del fendente e del magnete: il base lo danno i parametri e i power-up, i favor aggiungono modificatori
    this.teeterT = -1; this.teeterLeft = 0;
    this.stats = new Stats({atkRange: ATK_RANGE, atkArc: ATK_ARC, aimRange: AIM_RANGE, magnet: MAGNET_R});
  }
  onFall() { this.teeterT = -1; this.m.body.position.y = 0; game.state = 'fall'; if (this.deadT <= 0) game.events.emit('playerFell', {player: this}); }

  // ---------- barcollamento sul bordo ----------
  // superato il ciglio: se non ci si arriva troppo veloci, si resta in bilico per TEETER_T invece di cadere
  reachEdge() {
    const r = Math.hypot(this.pos.x, this.pos.z), ox = this.pos.x / r, oz = this.pos.z / r;
    const dashing = this.dashT > 0; this.dashT = 0;
    if (!dashing && this.vel.x * ox + this.vel.z * oz > TEETER_MAX_V) return this.startFall();
    this.teeterT = 0; this.teeterLeft = TEETER_T; this.teeterR = Math.hypot(this.pos.x, this.pos.z); this.stun = 0; this.atkT = -1;
    this.vel.set(0, 0, 0);
    emitPebbles(this.pos.x, this.pos.z, ox, oz, 7);
    game.shake = Math.max(game.shake, 0.1);
    if (game.slowmo <= 0) { game.slowmo = 0.22; game.slowScale = 0.45; }   // un battito sospeso: "oh no"
    game.events.emit('playerTeeter', {player: this});
  }
  get teetering() { return this.teeterT >= 0; }
  ramStep(dt) { updateRam(this.ram, dt, this.dashT > 0); }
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
  // colpo frontale con lo scudo in mano: lo assorbe lo scudo (k = direzione della spinta, l'attacco arriva da -k)
  blockHit({kx, kz}) {
    if (!(this.shieldHp > 0 && angDiff(this.yaw, Math.atan2(-kx, -kz)) < SHIELD_GUARD_ARC)) return false;
    this.dashT = 0;
    this.shieldHp--; this.shFlash = 0.16; this.inv = INVULN; this.invShield = true;
    this.vel.x = kx * KB_PLAYER * 0.6; this.vel.z = kz * KB_PLAYER * 0.6;
    this.shieldMat.color.setHex(SHIELD_COLOR).lerp(SHIELD_WORN, 1 - this.shieldHp / P_SHIELD_MAX);
    const fx = this.pos.x + Math.sin(this.yaw) * 0.9, fz = this.pos.z + Math.cos(this.yaw) * 0.9;
    emitSparks(fx, 1.6, fz, 16);
    game.hitstop = 0.06; game.shake = 0.16;
    if (this.shieldHp <= 0) { this.shieldG.visible = false; emitBlood(fx, 1.3, fz, -kx, -kz, 14, shardMat); }
    game.hud.renderShields(this.shieldHp);
    game.events.emit('playerBlocked');
    this.knockedOffEdge(kx, kz);
    return true;
  }
  // colpo subito: perde un cuore
  hurt({kx, kz}) {
    this.dashT = 0;
    this.vel.x = kx * KB_PLAYER; this.vel.z = kz * KB_PLAYER;
    this.stun = STUN_PLAYER; this.flash = 0.12;
    emitBlood(this.pos.x, 1.6, this.pos.z, kx, kz, 7);
    game.hitstop = 0.04; game.shake = 0.14;
    this.inv = INVULN; this.invShield = false; damagePlayer();
    game.events.emit('playerHurt');
    this.knockedOffEdge(kx, kz);
  }
}
export const P = new Player();
const BLADE_READY = new THREE.Color(PAL.player), BLADE_COOL = new THREE.Color(0xe4ebf0);
const FULLER_READY = new THREE.Color(PAL.playerDark), FULLER_COOL = new THREE.Color(0xb9c4cc);
export let bladeReady = true; game.bladePop = 0;
export function setBlade(ready) {
  bladeReady = ready;
  P.m.bladeMat.color.copy(ready ? BLADE_READY : BLADE_COOL);
  P.m.fullerMat.color.copy(ready ? FULLER_READY : FULLER_COOL);
  if (ready) game.bladePop = 0.25;
}
