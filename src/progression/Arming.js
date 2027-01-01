// Ritual — inizio partita: il player senz'arma, la scelta al primo tocco del teschio e la cinematica di presa.
// Dopo la scelta: gambe larghe e piantate, braccio teso verso il cielo, l'arma scende dentro un raggio di luce e
// arriva in mano (impatto, le ginocchia cedono sotto il peso), un attimo tenuto, poi la posa da gioco; da lì, il conto alla rovescia della prima ondata.
import {MAX_SPEED} from '../core.js';
import {game} from '../core/game.js';
import {ease} from '../core/math.js';
import {PAL} from '../data/palette.js';
import {FIRST_WAVE_DELAY} from '../data/waves.js';
import {getWeapon, showWeaponUI} from '../data/weapons.js';
import {P} from '../entities/Player.js';
import {HERO_HIP, SWORD_Y} from '../entities/hero.js';
import {scene} from '../render/world.js';
import {emitEnergy, resetCharge} from './skull-charge.js';
import {hitstop, shake} from '../core/juice.js';
import {add, strikeLight} from '../fx/glow.js';
import {emitSparks} from '../fx/sparks.js';

const RAISE_T = 0.24;      // il braccio sale al cielo
const FALL_AT = 0.12;      // l'arma inizia a scendere (mentre il braccio sale)
const FALL_T = 0.5;        // discesa: accelera come se cadesse
const FALL_H = 9;          // da quanto in alto arriva (unità del modello, ×1.35 nel mondo)
const HOLD_T = 0.6;        // posa tenuta dopo la presa
const LOWER_T = 0.32;      // ritorno alla posa da gioco
const CATCH_AT = FALL_AT + FALL_T, END_AT = CATCH_AT + HOLD_T + LOWER_T;
const CINE_ZOOM = 0.72;    // la camera si avvicina durante la scena
// ginocchia: appena piegate mentre l'arma scende, cedono di colpo alla presa (il peso dell'arma), poi si rialza piano;
// tornano tese con la posa da gioco. Cosce avanti di metà piega, bacino giù quanto serve a tenere i piedi piantati.
const KNEE_PRE = 0.2, KNEE_HIT = 0.95, KNEE_HOLD = 0.35, KNEE_DROP_T = 0.07, KNEE_RISE_T = 0.35;
const THIGH = 0.4;         // dall'anca allo snodo del ginocchio (hero.js)

// posa "arma al cielo": [parte, proprietà, valore]. base null = la dà la posa da gioco (idle) di questo frame;
// un numero = valore a riposo per ciò che l'idle non tocca
const RAISE = [
  ['body', 'position', 'y', -0.07, null], ['body', 'rotation', 'x', -0.1, null], ['body', 'rotation', 'y', 0, null],
  ['legL', 'rotation', 'x', 0, null], ['legR', 'rotation', 'x', 0, null],
  ['legL', 'rotation', 'z', -0.3, 0], ['legR', 'rotation', 'z', 0.3, 0],          // gambe larghe e piantate
  ['armR', 'rotation', 'x', -2.95, null], ['armR', 'rotation', 'y', 0, null], ['armR', 'rotation', 'z', 0.1, 0],   // braccio teso in alto
  ['armL', 'rotation', 'x', 0.15, null], ['armL', 'rotation', 'z', -0.45, 0],     // l'altro braccio aperto, in basso
  ['head', 'rotation', 'x', -0.4, 0],                                             // sguardo al cielo
  ['sword', 'rotation', 'x', 0, null], ['sword', 'rotation', 'y', 0, null], ['sword', 'rotation', 'z', 0, null],   // arma dritta verso l'alto
];
const smooth = x => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
function kneeAt(t) {
  let k = KNEE_PRE * smooth((t - 0.2) / 0.4);
  if (t >= CATCH_AT) {
    const d = t - CATCH_AT;
    k = d < KNEE_DROP_T ? KNEE_PRE + (KNEE_HIT - KNEE_PRE) * smooth(d / KNEE_DROP_T)
      : KNEE_HOLD + (KNEE_HIT - KNEE_HOLD) * (1 - smooth((d - KNEE_DROP_T) / KNEE_RISE_T));
  }
  return k * (1 - smooth((t - (END_AT - LOWER_T)) / LOWER_T));
}
const _sole = new THREE.Vector3(), _sc = new THREE.Vector3();
function applyKnees(m, k) {
  m.legL.rotation.x -= k * 0.5; m.legR.rotation.x -= k * 0.5;
  m.shinL.rotation.x = k; m.shinR.rotation.x = k;
  // piedi piantati: il bacino si sposta finché la suola più bassa tocca terra (anche la posa con le gambe larghe da sola
  // li faceva entrare nel pavimento)
  m.g.updateMatrixWorld(true);
  const y = s => s.localToWorld(_sole.set(0, -(HERO_HIP - THIGH), 0)).y;
  const low = Math.min(y(m.shinL), y(m.shinR)) - m.g.getWorldPosition(_sole).y;
  m.body.parent.getWorldScale(_sc);
  m.body.position.y -= low / _sc.y;
}
function applyRaise(m, w) {
  for (const [part, kind, axis, v, base] of RAISE) {
    const o = m[part][kind], b = base === null ? o[axis] : base;
    o[axis] = b + (v - b) * w;
  }
}

// raggio di luce dal cielo alla mano, e onda a terra alla presa
const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 40, 12, 1, true),
  add(new THREE.MeshBasicMaterial({color: PAL.player, opacity: 0, side: THREE.DoubleSide})));
shaft.visible = false; scene.add(shaft);
const core = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 40, 8, 1, true),
  add(new THREE.MeshBasicMaterial({color: PAL.playerLight, opacity: 0, side: THREE.DoubleSide})));
shaft.add(core);
const wave = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 48), add(new THREE.MeshBasicMaterial({color: PAL.player, side: THREE.DoubleSide})));
wave.rotation.x = -Math.PI / 2; wave.visible = false; scene.add(wave);
const _hand = new THREE.Vector3();

export class Arming {
  constructor() { this.t = 0; this.waveT = 9; }
  get on() { return P.act === 'arming'; }   // la scena è uno stato del player (entities/playerStates.js)
  // nuova partita: senz'arma, niente attacchi né pulsante d'attacco
  reset() {
    this.waveT = 9; shaft.visible = false; wave.visible = false;
    game.armed = false; document.body.classList.add('unarmed');
    // l'arma della partita prima (martello, lancia) lascerebbe la sua posa: si torna alla spada di partenza, non impugnata
    if (P.weapon && P.weapon.id !== 'sword') { const w = getWeapon('sword', P); P.equip(w); w.reset(P); }
    P.m.sword.visible = false; P.m.sword.position.y = SWORD_Y;
    P.m.head.rotation.x = 0; P.m.legL.rotation.z = P.m.legR.rotation.z = 0; P.m.armL.rotation.z = P.m.armR.rotation.z = 0;
  }
  // si apre la scelta dell'arma: comunque sia stato toccato il teschio, il player si ferma rivolto alla camera,
  // così la posa della scena si vede sempre allo stesso modo (la scheda lo copre mentre si gira)
  prepare() {
    P.yaw = 0; P.vel.set(0, 0, 0); P.atkT = -1;
    P.m.g.rotation.y = 0;
  }
  // scelta fatta (def: scheda di data/weapons.js): impugna l'arma e parte la scena
  start(def) {
    this.def = def; this.t = 0; this.caught = false;
    const w = getWeapon(def.id, P);
    P.equip(w); w.reset(P); showWeaponUI(def.id);
    P.vel.set(0, 0, 0); P.atkT = -1; P.go('arming');
    P.m.sword.visible = true; P.m.sword.position.y = SWORD_Y - FALL_H;
    shaft.visible = true; shaft.material.opacity = 0; core.material.opacity = 0;
    game.camZoomTo = CINE_ZOOM;
    game.events.emit('weaponChosen', {weapon: w});
  }
  // al posto del controllo del player finché dura la scena
  update(dt) {
    const t = this.t += dt, m = P.m;
    P.vel.set(0, 0, 0);
    P.animateWalk(0, dt, MAX_SPEED); P.weapon.idlePose(P, 0);    // base: posa da gioco
    const w = t < RAISE_T ? ease(t / RAISE_T) : t < END_AT - LOWER_T ? 1 : 1 - ease(Math.min(1, (t - (END_AT - LOWER_T)) / LOWER_T));
    applyRaise(m, w);
    applyKnees(m, kneeAt(t));
    // l'arma scende: parte lenta e accelera fino alla mano
    const u = Math.min(1, Math.max(0, (t - FALL_AT) / FALL_T));
    m.sword.position.y = SWORD_Y - FALL_H * (1 - u * u);
    // raggio di luce sopra la mano
    m.g.updateMatrixWorld(true);
    m.foreR.localToWorld(_hand.set(0, SWORD_Y, 0));
    shaft.position.set(_hand.x, _hand.y + 20, _hand.z);
    if (!this.caught) {
      const k = Math.min(1, t / 0.2);
      shaft.material.opacity = 0.18 * k + 0.12 * u; core.material.opacity = 0.35 * k + 0.4 * u;
    } else {
      const f = Math.max(0, 1 - (t - CATCH_AT) / 0.45);
      shaft.material.opacity = 0.5 * f; core.material.opacity = 0.9 * f;
      shaft.scale.set(1 + 1.5 * f, 1, 1 + 1.5 * f);
      if (f <= 0) shaft.visible = false;
    }
    if (!this.caught && t >= CATCH_AT) this.catch();
    if (t >= END_AT) this.finish();
  }
  // l'arma arriva in mano: impatto
  catch() {
    this.caught = true;
    P.weapon.setReady(true);
    emitSparks(_hand.x, _hand.y, _hand.z, 22);
    strikeLight.color.setHex(PAL.player); strikeLight.intensity = 3;   // lampo azzurro: è il potere del player
    emitEnergy(P.pos.x, P.pos.z, 50, 1.2, 10);
    hitstop(0.1); shake(0.4);
    game.camZoomTo = CINE_ZOOM * 0.92;
    this.waveT = 0; wave.position.set(P.pos.x, 0.06, P.pos.z); wave.visible = true;
    game.hud.banner(this.def.name + '!');
    game.events.emit('weaponCaught', {weapon: P.weapon});
  }
  finish() {
    P.go('free'); shaft.visible = false;
    applyRaise(P.m, 0);
    game.armed = true; document.body.classList.remove('unarmed');
    game.camZoomTo = 1;
    game.waves.begin(FIRST_WAVE_DELAY);
  }
  // onda a terra della presa (anche a scena finita)
  updateFx(dt) {
    if (this.waveT >= 0.7) return;
    this.waveT += dt; const u = Math.min(1, this.waveT / 0.7);
    wave.scale.setScalar(1 + ease(u) * 7); wave.material.opacity = 0.9 * (1 - u);
    if (u >= 1) wave.visible = false;
  }
  // per i test: arma in mano subito, senza scena
  skip(id = 'sword') {
    resetCharge();
    this.start({id, name: ''});
    P.go('free'); shaft.visible = false;
    P.m.sword.position.y = SWORD_Y; P.weapon.setReady(true);
    applyRaise(P.m, 0);
    game.armed = true; document.body.classList.remove('unarmed');
    game.camZoomTo = game.camZoom = 1;
    game.waves.begin(FIRST_WAVE_DELAY);
  }
}
