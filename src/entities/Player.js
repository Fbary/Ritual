// Ritual — il player: modello, scudo raccolto, scia del fendente, colore della lama
// player: colori neutri. Grammatica della spada: azzurra = pronta, bianca = in ricarica
const P_SHIELD_MAX = 3;
const WRATH_RANGE = 1.4, WRATH_ARC = 1.3;   // furia: fendente più ampio
class Player extends Entity {
  constructor() {
    super(makeHumanoid({shirt: 0x8b9199, pants: 0x1b1c1f, skin: 0xf3b9a6, dark: 0x1b1c1f, hair: 0x15161a,
                        guard: 0xd9a441, blade: 0x3db5ff, fuller: 0x1f86d1}));
    // scudo (raccolto da un Knight): tenuto davanti come il Knight, para i colpi frontali
    this.shieldHp = 0; this.shFlash = 0;
    this.shieldMat = new THREE.MeshLambertMaterial({color: 0x6cbcf0, flatShading: true});
    this.shieldG = makeShield(this.shieldMat); this.shieldG.position.set(-0.08, 1.3, 0.52); this.shieldG.rotation.x = -0.45;
    this.shieldG.visible = false; this.m.body.add(this.shieldG);
    this.sweep = makeSweep(0x3db5ff);
    this.sweepW = makeSweep(0xff3a24, WRATH_RANGE, 60 * WRATH_ARC);
    // statistiche del fendente e del magnete: il base lo danno i parametri e i power-up, i favor aggiungono modificatori
    this.stats = new Stats({atkRange: ATK_RANGE, atkArc: ATK_ARC, aimRange: AIM_RANGE, magnet: MAGNET_R});
  }
  onFall() { state = 'fall'; }
  // furia: i colpi rimbalzano, nessun effetto
  shrugOff({kx, kz}) {
    emitSparks(this.pos.x - kx * 0.6, 1.5, this.pos.z - kz * 0.6, 8); shake = Math.max(shake, 0.08);
  }
  // colpo frontale con lo scudo in mano: lo assorbe lo scudo (k = direzione della spinta, l'attacco arriva da -k)
  blockHit({kx, kz}) {
    if (!(this.shieldHp > 0 && angDiff(this.yaw, Math.atan2(-kx, -kz)) < SHIELD_GUARD_ARC)) return false;
    this.shieldHp--; this.shFlash = 0.16; this.inv = INVULN; this.invShield = true;
    this.vel.x = kx * KB_PLAYER * 0.6; this.vel.z = kz * KB_PLAYER * 0.6;
    this.shieldMat.color.setHex(SHIELD_COLOR).lerp(SHIELD_WORN, 1 - this.shieldHp / P_SHIELD_MAX);
    const fx = this.pos.x + Math.sin(this.yaw) * 0.9, fz = this.pos.z + Math.cos(this.yaw) * 0.9;
    emitSparks(fx, 1.6, fz, 16);
    hitstop = 0.06; shake = 0.16;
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
    hitstop = 0.04; shake = 0.14;
    this.inv = INVULN; this.invShield = false; damagePlayer();
    game.events.emit('playerHurt');
  }
}
const P = new Player();
const BLADE_READY = new THREE.Color(0x3db5ff), BLADE_COOL = new THREE.Color(0xe4ebf0);
const FULLER_READY = new THREE.Color(0x1f86d1), FULLER_COOL = new THREE.Color(0xb9c4cc);
let bladeReady = true, bladePop = 0;
function setBlade(ready) {
  bladeReady = ready;
  P.m.bladeMat.color.copy(ready ? BLADE_READY : BLADE_COOL);
  P.m.fullerMat.color.copy(ready ? FULLER_READY : FULLER_COOL);
  if (ready) bladePop = 0.25;
}
