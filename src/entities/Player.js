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
  }
  onFall() { state = 'fall'; }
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
