// Ritual — il player: modello, scudo raccolto, scia del fendente, colore della lama
// player: colori neutri. Grammatica della spada: azzurra = pronta, bianca = in ricarica
import {PAL} from '../data/palette.js';
import {game} from '../core/game.js';
import {angDiff} from '../core/math.js';
import {AIM_RANGE, ATK_ARC, ATK_RANGE, KB_PLAYER, MAGNET_R, SHIELD_COLOR, SHIELD_GUARD_ARC, SHIELD_WORN, STUN_PLAYER} from '../data/tuning.js';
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
    // statistiche del fendente e del magnete: il base lo danno i parametri e i power-up, i favor aggiungono modificatori
    this.stats = new Stats({atkRange: ATK_RANGE, atkArc: ATK_ARC, aimRange: AIM_RANGE, magnet: MAGNET_R});
  }
  onFall() { game.state = 'fall'; }
  // furia: i colpi rimbalzano, nessun effetto
  shrugOff({kx, kz}) {
    emitSparks(this.pos.x - kx * 0.6, 1.5, this.pos.z - kz * 0.6, 8); game.shake = Math.max(game.shake, 0.08);
  }
  // colpo frontale con lo scudo in mano: lo assorbe lo scudo (k = direzione della spinta, l'attacco arriva da -k)
  blockHit({kx, kz}) {
    if (!(this.shieldHp > 0 && angDiff(this.yaw, Math.atan2(-kx, -kz)) < SHIELD_GUARD_ARC)) return false;
    this.shieldHp--; this.shFlash = 0.16; this.inv = INVULN; this.invShield = true;
    this.vel.x = kx * KB_PLAYER * 0.6; this.vel.z = kz * KB_PLAYER * 0.6;
    this.shieldMat.color.setHex(SHIELD_COLOR).lerp(SHIELD_WORN, 1 - this.shieldHp / P_SHIELD_MAX);
    const fx = this.pos.x + Math.sin(this.yaw) * 0.9, fz = this.pos.z + Math.cos(this.yaw) * 0.9;
    emitSparks(fx, 1.6, fz, 16);
    game.hitstop = 0.06; game.shake = 0.16;
    if (this.shieldHp <= 0) { this.shieldG.visible = false; emitBlood(fx, 1.3, fz, -kx, -kz, 14, shardMat); }
    game.hud.renderShields(this.shieldHp);
    game.events.emit('playerBlocked');
    return true;
  }
  // colpo subito: perde un cuore
  hurt({kx, kz}) {
    this.vel.x = kx * KB_PLAYER; this.vel.z = kz * KB_PLAYER;
    this.stun = STUN_PLAYER; this.flash = 0.12;
    emitBlood(this.pos.x, 1.6, this.pos.z, kx, kz, 7);
    game.hitstop = 0.04; game.shake = 0.14;
    this.inv = INVULN; this.invShield = false; damagePlayer();
    game.events.emit('playerHurt');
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
