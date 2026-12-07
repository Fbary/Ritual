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
import {HAMMER_IDLE, makeHammer, makeSweep, setHammerPose} from '../entities/models.js';
import {deflectArrows} from '../entities/enemies/Archer.js';
import {enemies} from '../entities/enemies/registry.js';
import {Attack} from './Attack.js';
import {Weapon} from './Weapon.js';

const TAU = Math.PI * 2;
// presa: a riposo la mano stringe il manico a metà (martello raccolto); nel giro il manico scorre nella mano
// e la testa arriva al raggio massimo, poi torna raccolto. Valore = spostamento del martello lungo il braccio
const GRIP = 0.4, SPIN_REACH = -0.78;
const SLIDE = [[0, GRIP], [HAMMER_SPIN_FROM / HAMMER_T, SPIN_REACH], [HAMMER_SPIN_TO / HAMMER_T, SPIN_REACH], [0.78, GRIP * 0.7], [1, GRIP]];
function slideAt(u) {
  let i = 0; while (i < SLIDE.length - 2 && u > SLIDE[i + 1][0]) i++;
  const A = SLIDE[i], B = SLIDE[i + 1], t = ease(Math.min(1, Math.max(0, (u - A[0]) / (B[0] - A[0]))));
  return A[1] + (B[1] - A[1]) * t;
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
// posa a braccia tese (colonne come HAMMER_IDLE in models.js; la torsione la dà spinAngle)
const SPIN_KEYS = [
  HAMMER_IDLE.slice(),
  [HAMMER_SPIN_FROM / HAMMER_T, -0.08, -0.12, 0, -0.35, 0.35, -1.35, -1.45, 0.9, 0.05, 0.75],    // carica sul fianco
  [HAMMER_SPIN_TO / HAMMER_T, -0.18, -0.14, 0, -0.4, 0.4, -1.4, -1.5, 0.9, 0.1, 0.75],           // fine del giro: il peso tira
  [0.75, -0.08, -0.1, 0, -0.3, 0.3, -1.0, -1.1, 0.9, -0.6, 0.75],                                // il martello ricade
  [1.00, ...HAMMER_IDLE.slice(1)],
];
function spinPose(m, u) {
  const k = SPIN_KEYS;
  let i = 0; while (i < k.length - 2 && u > k[i + 1][0]) i++;
  const A = k[i], B = k[i + 1], t = ease(Math.min(1, Math.max(0, (u - A[0]) / (B[0] - A[0]))));
  setHammerPose(m, j => A[j] + (B[j] - A[j]) * t);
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
  // impugnato a due mani, di traverso davanti al corpo
  idlePose(p, amt) {
    const b = Math.sin(p.walk) * 0.12 * amt;
    const body = [p.m.body.rotation.x, p.m.body.position.y, 0, p.m.legL.rotation.x, p.m.legR.rotation.x];   // dalla camminata
    setHammerPose(p.m, j => j >= 1 && j <= 5 ? body[j - 1] : j === 6 || j === 7 ? HAMMER_IDLE[j] + b : HAMMER_IDLE[j]);
  }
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
    this.pop = Math.max(0, this.pop - dt);
    this.bandMat.emissive.setRGB(0.05, 0.25, 0.45).multiplyScalar(this.ready ? 0.6 + this.pop * 4 : 0);
  }
}
