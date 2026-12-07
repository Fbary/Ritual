// Ritual — il martello: grande, a due mani. Un solo colpo per ora: il giro a 360°. Carica sul fianco, poi il player
// ruota su sé stesso con il martello a braccia tese e colpisce tutto attorno. Stesso danno e regole di spada e lancia
// (parry, scudi, scontro di lame, frecce), ma lento e con una spinta più forte: va fatto al momento giusto.
// Due mani: lo scudo va sulla schiena (vedi Player.mountShield).
// Grammatica della testa: fasce azzurre = pronto, bianche = in ricarica.
import {game} from '../core/game.js';
import {ease} from '../core/math.js';
import {PAL} from '../data/palette.js';
import {HAMMER_AIM, HAMMER_CD, HAMMER_KB, HAMMER_R, HAMMER_SPIN_FROM, HAMMER_SPIN_TO, HAMMER_T} from '../data/tuning.js';
import {Hit, resolveHit} from '../combat/Hit.js';
import {showSweep} from '../combat.js';
import {makeHammer, makeSweep, setHammerPose} from '../entities/models.js';
import {deflectArrows} from '../entities/enemies/Archer.js';
import {enemies} from '../entities/enemies/registry.js';
import {Attack} from './Attack.js';
import {Weapon} from './Weapon.js';

const TAU = Math.PI * 2;
// Presa (spostamento del martello lungo il braccio): a riposo la destra sta in alto sul manico, vicino al pomo,
// la sinistra più in basso, martello di traverso davanti al corpo con la testa bassa a sinistra.
// Nel giro le mani scorrono fino al pomo e la testa arriva al raggio massimo; poi torna raccolto.
const GRIP = -0.3, SPIN_REACH = -0.8;
const LEFT_GRIP = 0.55;   // la sinistra stringe il manico così più in basso della destra (unità del modello)
// riposo: braccio destro un po' avanti, martello puntato verso il basso, avanti e a sinistra (spazio del busto)
const IDLE_ARM_X = -0.35, IDLE_ARM_Y = 0.15;
const IDLE_DIR = new THREE.Vector3(-0.7, -0.62, 0.85).normalize();
const DOWN = new THREE.Vector3(0, -1, 0), _d = new THREE.Vector3(), _q = new THREE.Quaternion(), _v = new THREE.Vector3();
// orienta l'arma nella mano: dir nello spazio del busto (il braccio destro è figlio diretto del busto)
function aimInBody(m, dir) {
  _d.copy(dir).applyQuaternion(_q.copy(m.armR.quaternion).invert());
  m.sword.quaternion.setFromUnitVectors(DOWN, _d);
}
function idleArms(m, bob = 0) {
  m.armR.rotation.set(IDLE_ARM_X + bob, IDLE_ARM_Y, 0);
  aimInBody(m, IDLE_DIR);
}
// il braccio sinistro punta al manico, LEFT_GRIP sotto la mano destra (il braccio è un solo segmento: basta mirare)
function gripLeft(m) {
  m.g.updateMatrixWorld(true);
  _v.set(0, -LEFT_GRIP, 0); m.sword.localToWorld(_v); m.body.worldToLocal(_v);
  const s = m.armL.position, dx = _v.x - s.x, dy = _v.y - s.y, dz = _v.z - s.z, l = Math.hypot(dx, dy, dz) || 1;
  m.armL.rotation.set(-Math.acos(Math.max(-1, Math.min(1, -dy / l))), Math.atan2(dx, dz), 0);   // ordine YXZ
}

// angolo del corpo (body.rotation.y) nel tempo: carica verso un fianco, giro completo più un po' di slancio, rientro.
// Il martello punta dove guarda il busto: è anche la direzione in cui colpisce in quel momento.
const WIND = 0.9, OVER = 0.5;
function spinAngle(t) {
  if (t < HAMMER_SPIN_FROM) return WIND * ease(t / HAMMER_SPIN_FROM);
  if (t < HAMMER_SPIN_TO) { const s = (t - HAMMER_SPIN_FROM) / (HAMMER_SPIN_TO - HAMMER_SPIN_FROM); return WIND - (TAU + OVER) * s * s * (3 - 2 * s); }
  const k = ease(Math.min(1, (t - HAMMER_SPIN_TO) / (HAMMER_T - HAMMER_SPIN_TO)));
  return (WIND - OVER) * (1 - k);   // a giro finito: WIND - OVER (= WIND - TAU - OVER, stesso orientamento), poi torna a 0
}
const swept = t => t < HAMMER_SPIN_TO ? WIND - spinAngle(t) : TAU + OVER;   // quanto ha già spazzato (0 → TAU + OVER)
// pose chiave: 'idle' (riposo) o una riga per setHammerPose (models.js); la torsione la dà spinAngle.
// Tra una e l'altra si interpolano le rotazioni dei giunti (quaternioni), così riposo e giro si fondono.
const U1 = HAMMER_SPIN_FROM / HAMMER_T, U2 = HAMMER_SPIN_TO / HAMMER_T;
const SPIN_KEYS = [
  [0, 'idle'],
  [U1, [U1, -0.08, -0.12, 0, -0.35, 0.35, -1.35, -1.45, 0.9, 0.05, 0.75]],   // carica sul fianco, braccia tese
  [U2, [U2, -0.18, -0.14, 0, -0.4, 0.4, -1.4, -1.5, 0.9, 0.1, 0.75]],        // fine del giro: il peso tira
  [0.75, [0.75, -0.08, -0.1, 0, -0.3, 0.3, -1.0, -1.1, 0.9, -0.6, 0.75]],    // il martello ricade
  [1, 'idle'],
];
const SLIDE = [[0, GRIP], [U1, SPIN_REACH], [U2, SPIN_REACH], [0.75, GRIP * 0.5 + SPIN_REACH * 0.5], [1, GRIP]];
function slideAt(u) {
  let i = 0; while (i < SLIDE.length - 2 && u > SLIDE[i + 1][0]) i++;
  const A = SLIDE[i], B = SLIDE[i + 1], t = ease(Math.min(1, Math.max(0, (u - A[0]) / (B[0] - A[0]))));
  return A[1] + (B[1] - A[1]) * t;
}
function applyKey(m, k) {
  if (k === 'idle') {
    m.body.rotation.x = 0; m.body.position.y = 0; m.legL.rotation.x = 0; m.legR.rotation.x = 0;
    idleArms(m);
  } else setHammerPose(m, j => k[j]);
}
const snap = m => ({bx: m.body.rotation.x, by: m.body.position.y, lL: m.legL.rotation.x, lR: m.legR.rotation.x,
  aR: m.armR.quaternion.clone(), sw: m.sword.quaternion.clone()});
function spinPose(m, u) {
  const k = SPIN_KEYS;
  let i = 0; while (i < k.length - 2 && u > k[i + 1][0]) i++;
  const t = ease(Math.min(1, Math.max(0, (u - k[i][0]) / (k[i + 1][0] - k[i][0]))));
  applyKey(m, k[i][1]); const A = snap(m);
  applyKey(m, k[i + 1][1]); const B = snap(m);
  const l = (a, b) => a + (b - a) * t;
  m.body.rotation.x = l(A.bx, B.bx); m.body.position.y = l(A.by, B.by);
  m.legL.rotation.x = l(A.lL, B.lL); m.legR.rotation.x = l(A.lR, B.lR);
  m.armR.quaternion.slerpQuaternions(A.aR, B.aR, t); m.sword.quaternion.slerpQuaternions(A.sw, B.sw, t);
  m.body.rotation.y = spinAngle(u * HAMMER_T);
}

// ---------- giro a 360° ----------
class HammerSpin extends Attack {
  constructor(weapon) {
    super(weapon, 'spin');
    this.ring = makeSweep(PAL.player, 1, 180);   // anello completo attorno al player (scalato al raggio)
    this.ringW = makeSweep(0xff3a24, 1, 180);    // con la Furia
    this.yaw0 = 0; this.hitAny = false;
  }
  get duration() { return HAMMER_T; }
  get spentAt() { return 0.45; }
  get moveScale() { return 0.15; }   // il peso del martello: quasi fermi
  begin(p) { p.vel.x *= 0.4; p.vel.z *= 0.4; this.yaw0 = p.yaw; this.hitAny = false; }
  step(p, prev, t) {
    if (prev < HAMMER_SPIN_FROM && t >= HAMMER_SPIN_FROM) {
      const r = p.stats.get('atkRange'), s = p.has('wrath') ? this.ringW : this.ring;
      showSweep(p, s); s.g.scale.setScalar(r / 3.2);
    }
    if (t >= HAMMER_SPIN_FROM && prev <= HAMMER_SPIN_TO) {
      this.hit(p, swept(Math.min(t, HAMMER_SPIN_TO)));
      deflectArrows(p.stats.get('atkRange') + 0.6, Math.PI);   // tutto attorno
    }
  }
  pose(m, u) { spinPose(m, u); this.weapon.slide = slideAt(u); }
  clashes(t) { return t >= HAMMER_SPIN_FROM && t <= HAMMER_SPIN_TO; }
  // colpisce chi è entro il raggio e già raggiunto dal martello nel giro (sw = angolo spazzato finora)
  hit(p, sw = TAU + OVER) {
    const r = p.stats.get('atkRange');
    for (const d of enemies) {
      if (!d.active || d.st !== 'ground' || d.hitId === game.atkId) continue;
      const dx = d.pos.x - p.pos.x, dz = d.pos.z - p.pos.z, dist = Math.hypot(dx, dz);
      if (dist > r) continue;
      const rel = Math.atan2(dx, dz) - this.yaw0;
      const need = ((WIND - rel) % TAU + TAU) % TAU;   // quanto deve girare il martello per arrivarci
      if (need > sw) continue;
      d.hitId = game.atkId;
      // spinta: via dal player, un po' nel verso del giro
      const ox = dist > 0.01 ? dx / dist : Math.sin(p.yaw), oz = dist > 0.01 ? dz / dist : Math.cos(p.yaw);
      let kx = ox * 0.85 - oz * 0.35, kz = oz * 0.85 + ox * 0.35;
      const l = Math.hypot(kx, kz); kx /= l; kz /= l;
      if (resolveHit(new Hit(p, d, kx, kz, {kb: HAMMER_KB})) === 'hit') {
        if (!this.hitAny) game.events.emit('hitLanded');
        this.hitAny = true;
        game.hitstop = Math.max(game.hitstop, 0.06); game.shake = Math.max(game.shake, 0.3);
      }
    }
  }
  update(p, dt) {
    this.ring.mat.opacity = Math.max(0, this.ring.mat.opacity - dt * 2.2);
    this.ringW.mat.opacity = Math.max(0, this.ringW.mat.opacity - dt * 2.2);
  }
  reset(p) { this.ring.mat.opacity = 0; this.ringW.mat.opacity = 0; }
}

const BAND_READY = new THREE.Color(PAL.player), BAND_COOL = new THREE.Color(0xe4ebf0);
export class Hammer extends Weapon {
  constructor(owner) {
    super(owner, 'hammer', {cooldown: HAMMER_CD, stats: {atkRange: HAMMER_R, aimRange: HAMMER_AIM}});
    this.twoHanded = true;
    this.bandMat = new THREE.MeshLambertMaterial({color: PAL.player});
    this.mesh = makeHammer(this.bandMat); owner.m.sword.add(this.mesh);
    this.slide = GRIP; this.mesh.position.y = GRIP;
    this.attacks.primary = new HammerSpin(this);   // niente secondario: tenendo premuto parte lo stesso colpo
    this.pop = 0;
  }
  show(on) {
    const m = this.owner.m;
    this.mesh.visible = on;
    m.armL.rotation.order = on ? 'YXZ' : 'XYZ';   // il braccio sinistro si chiude sul manico come il destro
    if (!on) { m.armL.rotation.y = 0; m.armR.rotation.y = 0; m.sword.rotation.z = 0; }
  }
  // impugnato a due mani, di traverso davanti al corpo (busto e gambe: dalla camminata)
  idlePose(p, amt) { p.m.body.rotation.y = 0; idleArms(p.m, Math.sin(p.walk) * 0.1 * amt); }
  setReady(ready) {
    super.setReady(ready);
    this.bandMat.color.copy(ready ? BAND_READY : BAND_COOL);
    if (ready) this.pop = 0.25;
  }
  update(p, dt) {
    super.update(p, dt);
    // fuori dal giro (anche se interrotto) il martello torna raccolto
    if (!(p.attacking && p.attack.weapon === this)) this.slide = GRIP + (this.slide - GRIP) * Math.exp(-18 * dt);
    this.mesh.position.y = this.slide;
    if (p.st === 'ground' && !p.teetering) gripLeft(p.m);   // la sinistra sempre sul manico (non mentre barcolla o muore)
    this.pop = Math.max(0, this.pop - dt);
    this.bandMat.emissive.setRGB(0.05, 0.25, 0.45).multiplyScalar(this.ready ? 0.6 + this.pop * 4 : 0);
  }
}
