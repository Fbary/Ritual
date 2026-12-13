// Ritual — il martello: grande, a due mani.
// Primario: il giro a 360°. Carica sul fianco, poi il player ruota su sé stesso con il martello a braccia tese e colpisce
// tutto attorno. Stesso danno e regole di spada e lancia (parry, scudi, scontro di lame, frecce), ma lento e con una
// spinta più forte: va fatto al momento giusto.
// Secondario (tenuto): colpo a terra. Area circolare davanti, danno che non si para (scudo: colpiti scudo e Knight),
// spinta fortissima.
// Due mani: lo scudo va sulla schiena (vedi Player.mountShield).
// Favor Hammer (weapon.lv, 0..5): 1 giro più ampio · 2 + swing frontale (spinta più forte) · 3 swing più ampio
// · 4 + ariete frontale (affondo largo che spinge fortissimo) · 5 ariete più largo; se colpisce ridà uno scudo.
// Grammatica della testa: fasce azzurre = pronto, bianche = in ricarica.
import {game} from '../core/game.js';
import {ease} from '../core/math.js';
import {PAL} from '../data/palette.js';
import {HAMMER_AIM, HAMMER_CD, HAMMER_COMBO_KB, HAMMER_KB, HAMMER_R, HAMMER_SPIN_FROM, HAMMER_SPIN_TO, HAMMER_T, HAMMER_WIDE,
        HRAM_BIG_W, HRAM_CD, HRAM_FORCE, HRAM_HIT_AT, HRAM_LEN, HRAM_LUNGE, HRAM_T, HRAM_W,
        HSWING_ARC, HSWING_KB, HSWING_LUNGE, HSWING_T, HSWING_WIDE_ARC, HSWING_WIDE_RANGE,
        STOMP_CD, STOMP_FORCE, STOMP_HIT_AT, STOMP_R, STOMP_REACH, STOMP_T, STOMP_TURN} from '../data/tuning.js';
import {Hit, resolveHit} from '../combat/Hit.js';
import {emitSparks, inArc, knockDir, showSweep} from '../combat.js';
import {makeHammer, makeImpact, makeStab, makeSweep, setHammerPose} from '../entities/models.js';
import {inRect} from './Spear.js';
import {deflectArrows} from '../entities/enemies/Archer.js';
import {enemies} from '../entities/enemies/registry.js';
import {emitPebbles} from '../fx/debris.js';
import {Attack} from './Attack.js';
import {Weapon} from './Weapon.js';

const TAU = Math.PI * 2;
// Presa (spostamento del martello lungo il braccio): a riposo le mani stanno vicine a metà manico davanti al petto,
// martello di traverso con la testa in alto sopra la spalla destra e il pomo in basso verso il ginocchio sinistro.
// Nel giro le mani scorrono fino al pomo e la testa arriva al raggio massimo; poi torna raccolto.
const GRIP = 0.35, SPIN_REACH = -0.8;
// riposo: mano destra davanti al petto, martello puntato in alto, verso destra e un po' avanti (spazio del busto)
const IDLE_ARM_X = -1.1, IDLE_ARM_Y = -1.0;
const IDLE_DIR = new THREE.Vector3(0.55, 0.8, 0.3).normalize();
const ARM_LEN = 0.6;      // dalla spalla alla mano (unità del modello)
const DOWN = new THREE.Vector3(0, -1, 0), _d = new THREE.Vector3(), _q = new THREE.Quaternion(), _v = new THREE.Vector3();
const _p0 = new THREE.Vector3(), _ax = new THREE.Vector3();
// orienta l'arma nella mano: dir nello spazio del busto (il braccio destro è figlio diretto del busto)
function aimInBody(m, dir) {
  _d.copy(dir).applyQuaternion(_q.copy(m.armR.quaternion).invert());
  m.sword.quaternion.setFromUnitVectors(DOWN, _d);
}
function idleArms(m, bob = 0) {
  m.armR.rotation.set(IDLE_ARM_X + bob, IDLE_ARM_Y, 0);
  aimInBody(m, IDLE_DIR);
}
// la mano sinistra sul manico: cerca sul manico il punto a distanza ARM_LEN dalla spalla sinistra (così la mano lo tocca),
// il più vicino possibile a "pref" (distanza dalla mano destra verso la testa; negativa = verso il pomo), poi ci punta il braccio.
// slide: spostamento del martello, per restare dentro il manico
function gripLeft(m, pref, slide) {
  m.g.updateMatrixWorld(true);
  _p0.set(0, 0, 0); m.sword.localToWorld(_p0); m.body.worldToLocal(_p0);                       // mano destra
  _ax.set(0, -1, 0); m.sword.localToWorld(_ax); m.body.worldToLocal(_ax); _ax.sub(_p0).normalize();   // verso la testa
  const S = m.armL.position;
  const ox = _p0.x - S.x, oy = _p0.y - S.y, oz = _p0.z - S.z;
  const b = _ax.x * ox + _ax.y * oy + _ax.z * oz, c = ox * ox + oy * oy + oz * oz - ARM_LEN * ARM_LEN, disc = b * b - c;
  let t;
  if (disc >= 0) { const r = Math.sqrt(disc), t1 = -b - r, t2 = -b + r; t = Math.abs(t1 - pref) < Math.abs(t2 - pref) ? t1 : t2; }
  else t = -b;                                                                                // troppo lontano: il punto più vicino
  t = Math.max(-(0.85 + slide) + 0.08, Math.min(1.37 - slide - 0.08, t));                     // dentro il manico
  const dx = ox + _ax.x * t, dy = oy + _ax.y * t, dz = oz + _ax.z * t, l = Math.hypot(dx, dy, dz) || 1;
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
// presa della sinistra (vedi gripLeft): a riposo sotto la destra, verso il pomo; nel giro davanti, verso la testa
const LEFT_IDLE = -0.3;
const LEFT = [[0, LEFT_IDLE], [U1, 0.5], [U2, 0.5], [0.75, 0.1], [1, LEFT_IDLE]];
function tableAt(T, u) {
  let i = 0; while (i < T.length - 2 && u > T[i + 1][0]) i++;
  const A = T[i], B = T[i + 1], t = ease(Math.min(1, Math.max(0, (u - A[0]) / (B[0] - A[0]))));
  return A[1] + (B[1] - A[1]) * t;
}
const slideAt = u => tableAt(SLIDE, u);
function applyKey(m, k) {
  if (k === 'idle') {
    m.body.rotation.x = 0; m.body.position.y = 0; m.legL.rotation.x = 0; m.legR.rotation.x = 0;
    idleArms(m);
  } else setHammerPose(m, j => k[j]);
}
const snap = m => ({bx: m.body.rotation.x, ry: m.body.rotation.y, by: m.body.position.y, lL: m.legL.rotation.x, lR: m.legR.rotation.x,
  aR: m.armR.quaternion.clone(), sw: m.sword.quaternion.clone()});
function spinPose(m, u) {
  keyedPose(SPIN_KEYS, m, u);
  m.body.rotation.y = spinAngle(u * HAMMER_T);
}
function keyedPose(k, m, u) {
  let i = 0; while (i < k.length - 2 && u > k[i + 1][0]) i++;
  const t = ease(Math.min(1, Math.max(0, (u - k[i][0]) / (k[i + 1][0] - k[i][0]))));
  applyKey(m, k[i][1]); const A = snap(m);
  applyKey(m, k[i + 1][1]); const B = snap(m);
  const l = (a, b) => a + (b - a) * t;
  m.body.rotation.x = l(A.bx, B.bx); m.body.position.y = l(A.by, B.by);
  m.legL.rotation.x = l(A.lL, B.lL); m.legR.rotation.x = l(A.lR, B.lR);
  m.armR.quaternion.slerpQuaternions(A.aR, B.aR, t); m.sword.quaternion.slerpQuaternions(A.sw, B.sw, t);
  m.body.rotation.y = l(A.ry, B.ry);
}
// colpo a terra: martello sopra e dietro la testa (carica, tenuta un attimo), poi giù di schianto davanti
const S1 = 0.22, S2 = 0.36, SI = STOMP_HIT_AT / STOMP_T;
const STOMP_KEYS = [
  [0, 'idle'],
  [S1, [S1, -0.2, 0.00, 0.20, -0.25, 0.20, -2.5, -2.6, 1.3, -0.9, -0.5]],     // carica: martello sopra la testa
  [S2, [S2, -0.27, 0.02, 0.24, -0.3, 0.24, -2.65, -2.75, 1.3, -0.95, -0.5]],  // tiene, si inarca ancora un po'
  [SI, [SI, 0.38, -0.15, 0.00, -0.75, 0.55, -0.85, -0.95, 0.9, -0.72, 0.85]], // impatto
  [0.72, [0.72, 0.36, -0.14, 0.00, -0.72, 0.52, -0.85, -0.95, 0.9, -0.74, 0.85]],   // tiene: il peso si sente
  [1, 'idle'],
];
const STOMP_SLIDE_HIT = -0.25;
const STOMP_SLIDE = [[0, GRIP], [S1, 0], [S2, 0], [SI, STOMP_SLIDE_HIT], [0.72, STOMP_SLIDE_HIT], [1, GRIP]];
const STOMP_LEFT = [[0, LEFT_IDLE], [S1, 0.4], [SI, 0.4], [0.72, 0.4], [1, LEFT_IDLE]];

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
  range(p) { return p.stats.get('atkRange') * (this.weapon.lv >= 1 ? HAMMER_WIDE : 1); }
  begin(p) { p.vel.x *= 0.4; p.vel.z *= 0.4; this.yaw0 = p.yaw; this.hitAny = false; this.weapon.chainStart(this); }
  step(p, prev, t) {
    if (prev < HAMMER_SPIN_FROM && t >= HAMMER_SPIN_FROM) {
      const s = p.has('wrath') ? this.ringW : this.ring;
      showSweep(p, s); s.g.scale.setScalar(this.range(p) / 3.2);
    }
    if (t >= HAMMER_SPIN_FROM && prev <= HAMMER_SPIN_TO) {
      this.hit(p, swept(Math.min(t, HAMMER_SPIN_TO)));
      deflectArrows(this.range(p) + 0.6, Math.PI);   // tutto attorno
    }
  }
  stop(p) { this.weapon.chainBroken = true; }
  pose(m, u) { spinPose(m, u); this.weapon.slide = slideAt(u); this.weapon.left = tableAt(LEFT, u); }
  clashes(t) { return t >= HAMMER_SPIN_FROM && t <= HAMMER_SPIN_TO; }
  // colpisce chi è entro il raggio e già raggiunto dal martello nel giro (sw = angolo spazzato finora)
  hit(p, sw = TAU + OVER) {
    const r = this.range(p), kb = this.weapon.steps > 1 ? HAMMER_COMBO_KB : HAMMER_KB;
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
      if (resolveHit(new Hit(p, d, kx, kz, {kb})) === 'hit') {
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

// ---------- colpo a terra (secondario) ----------
// Danno come gli altri colpi, ma non si para: guardia e parry non lo fermano, e sullo scudo del Knight colpisce sia
// lo scudo sia lui. Spinta fortissima, interrompe l'attacco del nemico. Area circolare decentrata in avanti.
// Niente frecce respinte né scontro di lame.
class HammerStomp extends Attack {
  constructor(weapon) {
    super(weapon, 'stomp');
    this.fx = makeImpact(PAL.player);
  }
  get duration() { return STOMP_T; }
  get cooldown() { return STOMP_CD; }
  get spentAt() { return 0.45; }
  get moveScale() { return 0.1; }
  begin(p) { p.vel.x *= 0.3; p.vel.z *= 0.3; }
  step(p, prev, t) { if (prev < STOMP_HIT_AT && t >= STOMP_HIT_AT) this.hit(p); }
  // durante la carica lo stick gira ancora il player, piano (fermo sul posto): si aggiusta la mira del colpo
  steer(p, dt, ix, iz) {
    if (p.atkT >= STOMP_HIT_AT) return;
    const d = Math.atan2(Math.sin(Math.atan2(ix, iz) - p.yaw), Math.cos(Math.atan2(ix, iz) - p.yaw)), m = STOMP_TURN * dt;
    p.yaw += Math.max(-m, Math.min(m, d));
  }
  pose(m, u) { keyedPose(STOMP_KEYS, m, u); this.weapon.slide = tableAt(STOMP_SLIDE, u); this.weapon.left = tableAt(STOMP_LEFT, u); }
  center(p) { return [p.pos.x + Math.sin(p.yaw) * STOMP_REACH, p.pos.z + Math.cos(p.yaw) * STOMP_REACH]; }
  hit(p) {
    const [cx, cz] = this.center(p);
    const f = this.fx; f.g.position.set(cx, 0, cz); f.g.visible = true; f.t = 0;
    // il colpo a terra si sente anche a vuoto
    for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; emitPebbles(cx + Math.sin(a) * 0.6, cz + Math.cos(a) * 0.6, Math.sin(a), Math.cos(a), 2); }
    game.shake = Math.max(game.shake, 0.45);
    let hit = false;
    for (const d of enemies) {
      if (!d.active || d.st !== 'ground' || d.hitId === game.atkId) continue;
      const dx = d.pos.x - cx, dz = d.pos.z - cz, dist = Math.hypot(dx, dz);
      if (dist > STOMP_R) continue;
      d.hitId = game.atkId;
      // spinta: via dal player (non dal centro dell'area: chi è addosso al player non deve essere tirato verso di lui),
      // con un po' di avanti per chi sta davanti
      const fwx = Math.sin(p.yaw), fwz = Math.cos(p.yaw);
      const px = d.pos.x - p.pos.x, pz = d.pos.z - p.pos.z, pd = Math.hypot(px, pz);
      let kx = pd > 0.01 ? px / pd : fwx, kz = pd > 0.01 ? pz / pd : fwz;
      if (kx * fwx + kz * fwz > 0) { kx += fwx * 0.3; kz += fwz * 0.3; }
      const l = Math.hypot(kx, kz) || 1;
      kx /= l; kz /= l;
      if (d.shieldBlocks && d.shieldBlocks(p.pos.x, p.pos.z)) d.shieldHit(kx, kz);   // lo scudo prende il colpo, ma passa
      if (resolveHit(new Hit(p, d, kx, kz, {unblockable: true})) === 'hit') hit = true;
      if (d.active && d.st === 'ground') d.shove(kx, kz, STOMP_FORCE);              // la spinta del colpo a terra
    }
    if (hit) { game.hitstop = Math.max(game.hitstop, 0.1); game.shake = Math.max(game.shake, 0.5); game.events.emit('hitLanded'); }
  }
  update(p, dt) {
    const f = this.fx;
    if (!f.g.visible) return;
    f.t += dt;
    f.disc.mesh.scale.setScalar(STOMP_R);
    f.disc.mat.opacity = 0.6 * Math.max(0, 1 - f.t / 0.3);
    f.ring.mesh.scale.setScalar(STOMP_R * (0.5 + 0.55 * ease(Math.min(1, f.t / 0.4))));
    f.ring.mat.opacity = 0.95 * Math.max(0, 1 - f.t / 0.55);
    if (f.t > 0.55) f.g.visible = false;
  }
  reset(p) { this.fx.g.visible = false; }
}

// ---------- swing frontale (secondo colpo della combo, favor livello 2) ----------
// Il martello a braccia tese spazza un arco davanti, da destra a sinistra: danno e spinta più forte del giro.
const SW1 = 0.3, SW2 = 0.55, SWING_WIND = -1.3, SWING_TO = 1.3;
const SWING_KEYS = [
  [0, 'idle'],
  [SW1, [SW1, -0.06, -0.12, 0, -0.35, 0.35, -1.35, -1.45, 0.9, 0.05, 0.75]],
  [SW2, [SW2, -0.16, -0.14, 0, -0.45, 0.4, -1.4, -1.5, 0.9, 0.1, 0.75]],
  [0.8, [0.8, -0.08, -0.1, 0, -0.3, 0.3, -1.0, -1.1, 0.9, -0.6, 0.75]],
  [1, 'idle'],
];
const SWING_SLIDE = [[0, GRIP], [SW1, SPIN_REACH], [SW2, SPIN_REACH], [0.8, GRIP * 0.5 + SPIN_REACH * 0.5], [1, GRIP]];
const SWING_LEFT = [[0, LEFT_IDLE], [SW1, 0.5], [SW2, 0.5], [0.8, 0.1], [1, LEFT_IDLE]];
function swingAngle(u) {
  if (u < SW1) return SWING_WIND * ease(u / SW1);
  if (u < SW2) { const s = (u - SW1) / (SW2 - SW1); return SWING_WIND + (SWING_TO - SWING_WIND) * s * s * (3 - 2 * s); }
  return SWING_TO * (1 - ease((u - SW2) / (1 - SW2)));
}
const SWING_HIT_U = (SW1 + SW2) / 2;   // il martello passa davanti
class HammerSwing extends Attack {
  constructor(weapon) { super(weapon, 'hswing'); this.sweeps = {}; }
  get duration() { return HSWING_T; }
  get spentAt() { return 0.55; }
  get moveScale() { return 0.15; }
  get hasNext() { return this.weapon.steps > 2; }
  get hitAt() { return SWING_HIT_U * HSWING_T; }
  range(p) { return p.stats.get('atkRange') * (this.weapon.lv >= 3 ? HSWING_WIDE_RANGE : 1); }
  get arc() { return this.weapon.lv >= 3 ? HSWING_WIDE_ARC : HSWING_ARC; }
  begin(p) { p.vel.x = Math.sin(p.yaw) * HSWING_LUNGE; p.vel.z = Math.cos(p.yaw) * HSWING_LUNGE; this.weapon.chainStart(this); }
  step(p, prev, t) {
    if (prev < this.hitAt && t >= this.hitAt) this.hit(p);
    if (t >= this.hitAt - 0.06 && t <= this.hitAt + 0.08) deflectArrows(this.range(p) + 0.6, this.arc + 15 * Math.PI / 180);
  }
  pose(m, u) { keyedPose(SWING_KEYS, m, u); m.body.rotation.y = swingAngle(u); this.weapon.slide = tableAt(SWING_SLIDE, u); this.weapon.left = tableAt(SWING_LEFT, u); }
  clashes(t) { return Math.abs(t - this.hitAt) < 0.08; }
  stop(p) { this.weapon.chainBroken = true; }
  hit(p) {
    const r = this.range(p), arc = this.arc, color = p.has('wrath') ? 0xff3a24 : PAL.player, k = color + ':' + arc;
    const s = this.sweeps[k] || (this.sweeps[k] = makeSweep(color, 1, Math.round(arc * 180 / Math.PI)));
    showSweep(p, s); s.g.scale.setScalar(r / 3.2);
    const kb = this.hasNext ? HAMMER_COMBO_KB : HSWING_KB;
    let hit = false;
    for (const d of enemies) {
      if (!d.active || d.st !== 'ground' || d.hitId === game.atkId || !inArc(p, d, r, arc)) continue;
      d.hitId = game.atkId;
      const [kx, kz] = knockDir(p, d);
      if (resolveHit(new Hit(p, d, kx, kz, {kb})) === 'hit') hit = true;
    }
    if (hit) { game.hitstop = Math.max(game.hitstop, 0.08); game.shake = Math.max(game.shake, 0.35); game.events.emit('hitLanded'); }
  }
  update(p, dt) { for (const s of Object.values(this.sweeps)) s.mat.opacity = Math.max(0, s.mat.opacity - dt * 2.2); }
  reset(p) { for (const s of Object.values(this.sweeps)) s.mat.opacity = 0; }
}

// ---------- ariete frontale (terzo colpo della combo, favor livello 4) ----------
// Affondo con la testa del martello: rettangolo davanti come l'affondo della lancia, ma più largo; danno e spinta fortissima.
// Livello 5: più largo, e se colpisce qualcuno ridà uno scudo.
const R1 = 0.3, RI = HRAM_HIT_AT / HRAM_T;
const RAM_KEYS = [
  [0, 'idle'],
  [R1, [R1, -0.18, -0.08, 0.35, -0.2, 0.35, -1.1, -1.2, 0.9, -0.05, 0.75]],   // carica: martello raccolto al fianco, peso indietro
  [RI, [RI, 0.3, -0.16, 0, -0.85, 0.6, -1.5, -1.6, 0.9, 0.05, 0.75]],         // affondo: testa avanti, braccia distese
  [0.72, [0.72, 0.26, -0.15, 0, -0.8, 0.55, -1.45, -1.55, 0.9, 0.05, 0.75]],
  [1, 'idle'],
];
const RAM_SLIDE = [[0, GRIP], [R1, GRIP], [RI, SPIN_REACH], [0.72, SPIN_REACH], [1, GRIP]];
const RAM_LEFT = [[0, LEFT_IDLE], [R1, 0.4], [RI, 0.5], [0.72, 0.5], [1, LEFT_IDLE]];
class HammerRam extends Attack {
  constructor(weapon) {
    super(weapon, 'hram');
    this.stab = makeStab(PAL.player); this.stabW = makeStab(0xff3a24);
    this.cur = null; this.grow = 1; this.len = HRAM_LEN;
  }
  get duration() { return HRAM_T; }
  get cooldown() { return HRAM_CD; }
  get spentAt() { return 0.45; }
  get moveScale() { return 0.1; }
  get width() { return this.weapon.lv >= 5 ? HRAM_BIG_W : HRAM_W; }
  begin(p) { p.vel.x *= 0.3; p.vel.z *= 0.3; this.weapon.chainStart(this); }
  step(p, prev, t) {
    if (prev < R1 * HRAM_T && t >= R1 * HRAM_T) { p.vel.x = Math.sin(p.yaw) * HRAM_LUNGE; p.vel.z = Math.cos(p.yaw) * HRAM_LUNGE; }
    if (prev < HRAM_HIT_AT && t >= HRAM_HIT_AT) this.hit(p);
    if (t >= HRAM_HIT_AT && t <= HRAM_HIT_AT + 0.1) deflectArrows(HRAM_LEN + 0.6, 40 * Math.PI / 180);
  }
  pose(m, u) { keyedPose(RAM_KEYS, m, u); this.weapon.slide = tableAt(RAM_SLIDE, u); this.weapon.left = tableAt(RAM_LEFT, u); }
  clashes(t) { return t >= HRAM_HIT_AT - 0.04 && t <= HRAM_HIT_AT + 0.1; }
  stop(p) { this.weapon.chainBroken = true; }
  hit(p) {
    const len = HRAM_LEN, w = this.width;
    const s = this.cur = p.has('wrath') ? this.stabW : this.stab;
    showSweep(p, s); s.mat.opacity = 0.85; s.g.scale.set(w, 1, len * 0.4); this.grow = 0;
    let hit = false;
    for (const d of enemies) {
      if (!d.active || d.st !== 'ground' || d.hitId === game.atkId || !inRect(p, d, len, w)) continue;
      d.hitId = game.atkId;
      const [kx, kz] = knockDir(p, d);
      if (resolveHit(new Hit(p, d, kx, kz)) === 'hit') hit = true;
      if (d.active && d.st === 'ground') d.shove(kx, kz, HRAM_FORCE);   // spinta fortissima, anche se parato
    }
    if (hit) {
      game.hitstop = Math.max(game.hitstop, 0.11); game.shake = Math.max(game.shake, 0.45); game.events.emit('hitLanded');
      if (this.weapon.lv >= 5 && p.gainShield()) emitSparks(p.pos.x, 1.6, p.pos.z, 14);
    }
  }
  update(p, dt) {
    if (this.grow < 1 && this.cur) { this.grow = Math.min(1, this.grow + dt / 0.08); this.cur.g.scale.z = this.len * (0.4 + 0.6 * this.grow); }
    this.stab.mat.opacity = Math.max(0, this.stab.mat.opacity - dt * 2.2);
    this.stabW.mat.opacity = Math.max(0, this.stabW.mat.opacity - dt * 2.2);
  }
  reset(p) { this.stab.mat.opacity = 0; this.stabW.mat.opacity = 0; this.grow = 1; }
}

const BAND_READY = new THREE.Color(PAL.player), BAND_COOL = new THREE.Color(0xe4ebf0);
export class Hammer extends Weapon {
  constructor(owner) {
    super(owner, 'hammer', {cooldown: HAMMER_CD, stats: {atkRange: HAMMER_R, aimRange: HAMMER_AIM}});
    this.twoHanded = true;
    this.bandMat = new THREE.MeshLambertMaterial({color: PAL.player});
    this.mesh = makeHammer(this.bandMat); owner.m.sword.add(this.mesh);
    this.slide = GRIP; this.mesh.position.y = GRIP; this.left = LEFT_IDLE;
    this.attacks.primary = new HammerSpin(this);
    this.attacks.secondary = new HammerStomp(this);
    this.attacks.swing = new HammerSwing(this);
    this.attacks.ram = new HammerRam(this);
    this.combo = [this.attacks.primary, this.attacks.swing, this.attacks.ram];
    this.lv = 0;   // favor Hammer
    this.pop = 0;
  }
  get steps() { return this.lv >= 4 ? 3 : this.lv >= 2 ? 2 : 1; }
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
    if (!(p.attacking && p.attack.weapon === this)) {
      const k = Math.exp(-18 * dt);
      this.slide = GRIP + (this.slide - GRIP) * k; this.left = LEFT_IDLE + (this.left - LEFT_IDLE) * k;
    }
    this.mesh.position.y = this.slide;
    if (p.st === 'ground' && !p.teetering) gripLeft(p.m, this.left, this.slide);   // la sinistra sempre sul manico (non mentre barcolla o muore)
    this.pop = Math.max(0, this.pop - dt);
    this.bandMat.emissive.setRGB(0.05, 0.25, 0.45).multiplyScalar(this.ready ? 0.6 + this.pop * 4 : 0);
  }
}
