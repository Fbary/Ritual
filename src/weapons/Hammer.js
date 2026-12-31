// Ritual — il martello: grande, a due mani.
// Primario (tocco): colpo a terra. Carica sopra la testa e schianto davanti: area circolare decentrata in avanti, danno e
// regole come gli altri primari (parata, scudo); spinta fortissima se parato, ridotta se va a segno. Lento: fa tutto il tempismo.
// Secondario (tenuto): il giro a 360°. Nessun danno, come il colpo d'elsa e la spazzata: spinge via tutto attorno, respinge
// le frecce e ci si muove mentre si gira.
// Due mani: lo scudo va sulla schiena (vedi Player.mountShield).
// Favor Hammer (0..5, valori in data/weaponLevels.js): 1 area più grande · 2 + una scossa più avanti (0.2 s dopo, più piccola) · 3 scossa più grande
// · 4 + una seconda scossa ancora più avanti · 5 seconda scossa più grande (le scosse restano più piccole della prima area).
// Le scosse contano come secondo e terzo colpo per le infusioni (Infuse Flame / Ice / Thunder).
// Favor Spin (0..3, valori in data/weaponLevels.js): 1 giro più ampio · 2 due giri di fila · 3 tre giri di fila (tutti con la stessa pressione).
// Grammatica della testa: fasce azzurre = pronto, bianche = in ricarica.
import {game} from '../core/game.js';
import {R} from '../core.js';
import {ease} from '../core/math.js';
import {PAL} from '../data/palette.js';
import {HAMMER_AIM, HAMMER_CD, HAMMER_R, HSPIN_END, HSPIN_FORCE, HSPIN_MOVE, HSPIN_REV,
        STOMP_CD, STOMP_FORCE, STOMP_HIT_AT, STOMP_HIT_KB, STOMP_REACH, STOMP_T, STOMP_TURN,
        STOMP_CRACK, STOMP_WAVE_DELAY, STOMP_WAVE_STEP} from '../data/tuning.js';
import {Hit, resolveHit} from '../combat/Hit.js';
import {infusions} from '../combat/infusion.js';
import {areaTrail} from '../fx/swingTrail.js';
import {crystalRing} from '../fx/frost.js';
import {makeHammer, makeImpact, setHammerPose} from '../entities/models.js';
import {ELBOW, HERO_HIP, HERO_SHOULDER} from '../entities/hero.js';
import {runArm, runElbow} from '../entities/run.js';
import {emitPebbles} from '../fx/debris.js';
import {makeSpinTrail} from '../fx/spinTrail.js';
import {makeCrack} from '../fx/crack.js';
import {slamDust} from '../fx/dust.js';
import {Attack} from './Attack.js';
import {Weapon} from './Weapon.js';
import {hitstop, shake} from '../core/juice.js';
import {enemies} from '../entities/enemies/pool.js';
import {deflectArrows} from '../entities/enemies/arrows.js';

const TAU = Math.PI * 2;
// Presa (spostamento del martello lungo il braccio): a riposo le mani stanno vicine a metà manico davanti al petto,
// martello di traverso con la testa in alto sopra la spalla destra e il pomo in basso verso il ginocchio sinistro.
// Nel giro le mani scorrono fino al pomo e la testa arriva al raggio massimo; poi torna raccolto.
const GRIP = 0.35, SPIN_REACH = -0.8;
// riposo: mano destra davanti al petto, martello puntato in alto, verso destra e un po' avanti (spazio del busto)
const IDLE_ARM_X = -1.1, IDLE_ARM_Y = -1.0;
const IDLE_DIR = new THREE.Vector3(0.55, 0.8, 0.3).normalize();
const ARM_LEN = 0.6;      // dalla spalla alla mano (unità del modello)
const DOWN = new THREE.Vector3(0, -1, 0), _d = new THREE.Vector3(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _q2 = new THREE.Quaternion();
// in spalla, in corsa (vedi Hammer.idlePose): mano destra (altezza, avanti nel busto), punto della spalla dove poggia il manico
// (busto), scorrimento del martello nella mano (meno di GRIP: la presa più verso la testa)
const HAM_RUN = {hand: [1.5, 0.3], shoulder: [0.48, 1.68, -0.3], slide: -0.3};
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

// presa della sinistra (vedi gripLeft): a riposo sotto la destra, verso il pomo; nel giro davanti, verso la testa
const LEFT_IDLE = -0.3;
function tableAt(T, u) {
  let i = 0; while (i < T.length - 2 && u > T[i + 1][0]) i++;
  const A = T[i], B = T[i + 1], t = ease(Math.min(1, Math.max(0, (u - A[0]) / (B[0] - A[0]))));
  return A[1] + (B[1] - A[1]) * t;
}
function applyKey(m, k) {
  if (k === 'idle') {
    m.body.rotation.x = 0; m.body.position.y = 0; m.legL.rotation.x = 0; m.legR.rotation.x = 0;
    idleArms(m);
  } else setHammerPose(m, j => k[j]);
}
const snap = m => ({bx: m.body.rotation.x, ry: m.body.rotation.y, by: m.body.position.y, lL: m.legL.rotation.x, lR: m.legR.rotation.x,
  aR: m.armR.quaternion.clone(), sw: m.sword.quaternion.clone()});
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
// ginocchia nel colpo a terra: appena piegate nella carica, in affondo all'impatto (avanti la sinistra, dietro la destra),
// restano giù finché la mossa tiene il peso, poi si rialzano. Il piede avanti resta a terra, quello dietro sulle punte (stompKnees).
const STOMP_KNEE_L = [[0, 0], [S1, 0.35], [S2, 0.4], [SI, 1.0], [0.72, 0.95], [1, 0]];
const STOMP_KNEE_R = [[0, 0], [S1, 0.3], [S2, 0.35], [SI, 0.8], [0.72, 0.75], [1, 0]];
const THIGH = 0.4, SHIN = HERO_HIP - THIGH, STOMP_LIFT = 0.08;   // dall'anca al ginocchio, dal ginocchio a terra (hero.js)
function stompKnees(m, u) {
  const kL = tableAt(STOMP_KNEE_L, u), kR = tableAt(STOMP_KNEE_R, u), bx = m.body.rotation.x;
  m.shinL.rotation.x = kL; m.shinR.rotation.x = kR;
  // altezza dell'anca sul piede (il busto inclinato porta con sé le gambe)
  const reach = (a, k) => THIGH * Math.cos(a + bx) + SHIN * Math.cos(a + bx + k);
  const rL = reach(m.legL.rotation.x, kL), rR = reach(m.legR.rotation.x, kR), H = HERO_HIP * Math.cos(bx);
  m.body.position.y = Math.min(m.body.position.y, Math.max(rL, rR) - H);   // il bacino scende almeno fino al piede più basso
  const T = H + m.body.position.y, w = Math.min(1, (kL + kR) / 0.3);   // senza piega la posa resta quella di sempre
  const solve = (f, lo, hi) => { for (let i = 0; i < 14; i++) { const mid = (lo + hi) / 2; if (f(mid)) lo = mid; else hi = mid; } return (lo + hi) / 2; };
  const best = k => -bx - k / 2;   // coscia e stinco simmetrici attorno alla verticale: la gamba arriva più in basso
  const [front, back] = rL > rR ? [[m.legL, m.shinL], [m.legR, m.shinR]] : [[m.legR, m.shinR], [m.legL, m.shinL]];
  // gamba avanti: se il piede andrebbe sotto terra (la posa del colpo abbassa il bacino) il ginocchio si piega di più
  { const [leg, shin] = front, a = leg.rotation.x, k0 = shin.rotation.x;
    if (reach(a, k0) > T) shin.rotation.x = k0 + (solve(x => reach(a, x) > T, k0, 2.2) - k0) * w; }
  // gamba dietro: il piede può staccarsi di poco (STOMP_LIFT, sulle punte dell'affondo); oltre, la coscia va verso la
  // verticale tenendo la piega, e se non basta si distende anche il ginocchio
  { const [leg, shin] = back, a0 = leg.rotation.x, k0 = shin.rotation.x, Tb = T - STOMP_LIFT;
    let a = a0, k = k0;
    if (reach(a0, k0) < Tb) {
      if (reach(best(k0), k0) >= Tb) a = solve(x => reach(x, k0) < Tb, a0, best(k0));
      else { k = solve(x => reach(best(x), x) < Tb, k0, 0); a = best(k); }
    }
    leg.rotation.x = a0 + (a - a0) * w; shin.rotation.x = k0 + (k - k0) * w; }
}
const STOMP_SLIDE_HIT = -0.25;
const STOMP_SLIDE = [[0, GRIP], [S1, 0], [S2, 0], [SI, STOMP_SLIDE_HIT], [0.72, STOMP_SLIDE_HIT], [1, GRIP]];
const STOMP_LEFT = [[0, LEFT_IDLE], [S1, 0.4], [SI, 0.4], [0.72, 0.4], [1, LEFT_IDLE]];

// ---------- colpo a terra (primario) ----------
// Danno e regole come gli altri colpi (parata, guardia, scudo). Se parato o preso dallo scudo la spinta è fortissima: il
// nemico vola via e perde l'attacco; se va a segno (danno) la spinta è ridotta (STOMP_HIT_KB). Area circolare decentrata in avanti. Niente frecce respinte né scontro di lame.
// Le scosse (favor Hammer) arrivano una dopo l'altra più avanti: ognuna è un colpo nuovo (secondo e terzo per le infusioni).
class HammerStomp extends Attack {
  constructor(weapon) {
    super(weapon, 'stomp');
    this.fxs = [makeImpact(PAL.player), makeImpact(PAL.player), makeImpact(PAL.player)];   // un'impronta per area
    this.cracks = [makeCrack(), makeCrack(), makeCrack()];   // e una crepa che resta a terra
    this.waves = [];   // scosse in arrivo: {t, cx, cz, ox, oz, fx, fz, i, r}
    this.hitIdx = 0;   // quale colpo sta colpendo (0 = l'area, 1 e 2 = le scosse): lo legge infusion.js
  }
  get tier() { return this.weapon.tier('primary'); }   // {radius, waves: [raggio di ogni scossa]}
  get duration() { return STOMP_T; }
  get cooldown() { return STOMP_CD; }
  get spentAt() { return 0.45; }
  get moveScale() { return 0.1; }
  begin(p) { p.vel.x *= 0.3; p.vel.z *= 0.3; }
  // durante la carica lo stick gira ancora il player, piano (fermo sul posto): si aggiusta la mira del colpo
  steer(p, dt, ix, iz) {
    if (!this.phases.def.turn) return;
    const d = Math.atan2(Math.sin(Math.atan2(ix, iz) - p.yaw), Math.cos(Math.atan2(ix, iz) - p.yaw)), m = STOMP_TURN * dt;
    p.yaw += Math.max(-m, Math.min(m, d));
  }
  pose(m, u) { keyedPose(STOMP_KEYS, m, u); stompKnees(m, u); this.weapon.slide = tableAt(STOMP_SLIDE, u); this.weapon.left = tableAt(STOMP_LEFT, u); }
  center(p) { return [p.pos.x + Math.sin(p.yaw) * STOMP_REACH, p.pos.z + Math.cos(p.yaw) * STOMP_REACH]; }
  // impatto: la prima area subito, poi le scosse in avanti una dopo l'altra (STOMP_WAVE_DELAY)
  hit(p) {
    const [cx, cz] = this.center(p), fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
    const {radius, waves} = this.tier;
    this.burst(cx, cz, radius, p.pos.x, p.pos.z, fx, fz, 0, game.atkId, p);
    waves.forEach((r, k) => {
      const i = k + 1, d = STOMP_REACH + STOMP_WAVE_STEP * i;
      this.waves.push({t: STOMP_WAVE_DELAY * i, cx: p.pos.x + fx * d, cz: p.pos.z + fz * d, ox: p.pos.x, oz: p.pos.z, fx, fz, i, r});
    });
  }
  // un'area di danno circolare: spinta via da (ox, oz) con un po' di avanti (fortissima se parato, ridotta se a segno)
  burst(cx, cz, r, ox, oz, fwx, fwz, i, id, p) {
    this.hitIdx = i;
    const f = this.fxs[i]; f.g.position.set(cx, 0, cz); f.g.visible = true; f.t = 0; f.r = r;
    if (Math.hypot(cx, cz) <= R) this.cracks[i].show(cx, cz, r * STOMP_CRACK);   // la crepa solo se sotto il centro c'è terra (le onde nel vuoto restano)
    // il colpo a terra si sente anche a vuoto
    for (let k = 0; k < 10; k++) { const a = k / 10 * TAU; emitPebbles(cx + Math.sin(a) * 0.6, cz + Math.cos(a) * 0.6, Math.sin(a), Math.cos(a), 2); }
    slamDust(cx, cz, r, i ? 0.7 : 1);   // corona di polvere, sbuffi sul bordo e sassi (anche sulle scosse)
    // favor Infuse: la scia dell'elemento si allarga dal centro dell'impatto fino al bordo dell'area (gelo: con i cristalli che spuntano al suo passaggio)
    for (const el of infusions(this)) {
      const s = areaTrail({x: cx, z: cz, yaw: Math.atan2(fwx, fwz), shape: 'sector', r, half: Math.PI, inner: 0, mode: 'radial', pal: el, sweep: 0.12});
      if (el === 'frost') crystalRing(cx, cz, r, Math.round(6 + r * 1.6), s);
    }
    shake(i ? 0.35 : 0.45);
    let hit = false;
    for (const d of enemies) {
      if (!d.active || d.st !== 'ground' || d.hitId === id) continue;
      const dx = d.pos.x - cx, dz = d.pos.z - cz, dist = Math.hypot(dx, dz);
      if (dist > r + d.reach) continue;
      d.hitId = id;
      // spinta: via dal player (non dal centro dell'area: chi è addosso al player non deve essere tirato verso di lui),
      // con un po' di avanti per chi sta davanti
      const px = d.pos.x - ox, pz = d.pos.z - oz, pd = Math.hypot(px, pz);
      let kx = pd > 0.01 ? px / pd : fwx, kz = pd > 0.01 ? pz / pd : fwz;
      if (kx * fwx + kz * fwz > 0) { kx += fwx * 0.3; kz += fwz * 0.3; }
      const l = Math.hypot(kx, kz) || 1;
      kx /= l; kz /= l;
      const res = resolveHit(new Hit(p, d, kx, kz, {src: this}));
      if (res === 'hit') hit = true;
      // parato o sullo scudo: la spinta fortissima sfonda la guardia · a segno (danno): spinta ridotta
      if (d.active && d.st === 'ground') d.shove(kx, kz, STOMP_FORCE * (res === 'blocked' ? 1 : STOMP_HIT_KB), this);
    }
    if (hit) { hitstop(0.1); shake(0.5); game.events.emit('hitLanded'); }
  }
  update(p, dt) {
    // le scosse arrivano anche a mossa finita (ognuna colpisce di nuovo chi trova: è un'altra botta)
    for (let k = this.waves.length - 1; k >= 0; k--) {
      const w = this.waves[k];
      if ((w.t -= dt) > 0) continue;
      this.waves.splice(k, 1);
      this.burst(w.cx, w.cz, w.r, w.ox, w.oz, w.fx, w.fz, w.i, {}, p);   // id nuovo: chi era già stato colpito prende un'altra botta
    }
    for (const c of this.cracks) c.update(dt);
    for (const f of this.fxs) {
      if (!f.g.visible) continue;
      f.t += dt;
      f.disc.mesh.scale.setScalar(f.r);
      f.disc.mat.opacity = 0.6 * Math.max(0, 1 - f.t / 0.3);
      f.ring.mesh.scale.setScalar(f.r * (0.5 + 0.55 * ease(Math.min(1, f.t / 0.4))));
      f.ring.mat.opacity = 0.95 * Math.max(0, 1 - f.t / 0.55);
      if (f.t > 0.55) f.g.visible = false;
    }
  }
  reset(p) { super.reset(p); for (const f of this.fxs) f.g.visible = false; for (const c of this.cracks) c.reset(); this.waves.length = 0; }
}
// turn: lo stick gira ancora il player (steer) · trail: il nastro sulla testa del martello
HammerStomp.PHASES = {
  raise:   {until: 0.2, then: 'swing', turn: true},
  swing:   {until: STOMP_HIT_AT, then: 'impact', turn: true, trail: true},
  impact:  {until: STOMP_HIT_AT + 0.03, then: 'recover', trail: true, enter: a => a.hit(a.p)},
  recover: {},
};

// ---------- giro a 360° (secondario) ----------
// Parte senza carica, con le braccia che si tendono subito; 1, 2 o 3 giri di fila (favor Spin) con la stessa pressione.
// Nessun danno: a ogni passaggio della testa chi è entro il raggio viene spinto via (un po' nel verso del giro) e perde
// l'attacco. Respinge le frecce tutto attorno e ci si muove mentre si gira. La scia a terra (fx/spinTrail) segue la testa.
const SPIN_ROW = [0, -0.18, -0.14, 0, -0.4, 0.4, -1.4, -1.5, 0.9, 0.1, 0.75];    // braccia tese, il peso tira
const FALL_ROW = [0, -0.08, -0.1, 0, -0.3, 0.3, -1.0, -1.1, 0.9, -0.6, 0.75];    // il martello ricade
const SPIN_IN = 0.08;   // s per tendere le braccia
class HammerSpin extends Attack {
  constructor(weapon) {
    super(weapon, 'spin');
    this.trail = makeSpinTrail(PAL.player);
    this.yaw0 = 0; this.passes = new Map(); this.n = 1; this.mk(1);
  }
  get tier() { return this.weapon.tier('secondary'); }   // {range, spins}
  // tabelle della posa per n giri (le soglie dipendono dalla durata)
  mk(n) {
    this.n = n;
    const T = n * HSPIN_REV + HSPIN_END, uIn = SPIN_IN / T, uTo = n * HSPIN_REV / T, uFall = (n * HSPIN_REV + HSPIN_END * 0.5) / T;
    this.keys = [[0, 'idle'], [uIn, SPIN_ROW], [uTo, SPIN_ROW], [uFall, FALL_ROW], [1, 'idle']];
    this.slideT = [[0, GRIP], [uIn, SPIN_REACH], [uTo, SPIN_REACH], [uFall, GRIP * 0.5 + SPIN_REACH * 0.5], [1, GRIP]];
    this.leftT = [[0, LEFT_IDLE], [uIn, 0.5], [uTo, 0.5], [uFall, 0.1], [1, LEFT_IDLE]];
  }
  get to() { return this.n * HSPIN_REV; }
  get total() { return this.n * TAU; }
  get duration() { return this.to + HSPIN_END; }
  get spentAt() { return 0.45; }
  get moveScale() { return HSPIN_MOVE; }
  get releaseAt() { return 0; }   // bagliore della secondaria: parte senza carica, lampo all'impugnatura appena inizia a girare
  // torsione del busto (dove punta il martello rispetto a yaw0), in senso orario: parte già lanciato e rallenta alla fine
  angle(t) { if (t >= this.to) return 0; const s = t / this.to; return -this.total * s * (1.5 - 0.5 * s); }
  range(p) { return p.stats.get('atkRange') * this.tier.range; }
  begin(p) {
    p.vel.x *= 0.4; p.vel.z *= 0.4; this.yaw0 = p.yaw; this.passes.clear();
    if (this.n !== this.tier.spins) this.mk(this.tier.spins);
    this.trail.mat.uniforms.color.value.setHex(p.has('wrath') ? 0xff3a24 : PAL.player);
  }
  get spinning() { return this.phase === 'spin'; }
  // un frame di giro: scia, spinta e frecce
  turn(p, t) {
    const sw = Math.min(this.total, -this.angle(Math.min(t, this.to - 1e-6))), r = this.range(p);
    this.trail.set(p.pos.x, p.pos.z, r, this.yaw0 - sw, sw);
    this.shove(p, sw, r);
    deflectArrows(r + 0.6, Math.PI);   // tutto attorno
  }
  pose(m, u) {
    keyedPose(this.keys, m, u); m.body.rotation.y = this.angle(u * this.duration);
    this.weapon.slide = tableAt(this.slideT, u); this.weapon.left = tableAt(this.leftT, u);
  }
  // spinge chi è entro il raggio a ogni passaggio della testa (sw = angolo spazzato finora)
  shove(p, sw, r) {
    let hit = false;
    for (const d of enemies) {
      if (!d.active || d.st !== 'ground') continue;
      const dx = d.pos.x - p.pos.x, dz = d.pos.z - p.pos.z, dist = Math.hypot(dx, dz);
      if (dist > r + d.reach) continue;
      const need = ((this.yaw0 - Math.atan2(dx, dz)) % TAU + TAU) % TAU;   // quanto deve girare il martello per arrivarci
      if (need > sw) continue;
      const passes = Math.floor((sw - need) / TAU) + 1;
      if (passes <= (this.passes.get(d) || 0)) continue;
      this.passes.set(d, passes);
      // via dal player, un po' nel verso del giro
      const ox = dist > 0.01 ? dx / dist : Math.sin(p.yaw), oz = dist > 0.01 ? dz / dist : Math.cos(p.yaw);
      let kx = ox * 0.85 - oz * 0.35, kz = oz * 0.85 + ox * 0.35;
      const l = Math.hypot(kx, kz); d.shove(kx / l, kz / l, HSPIN_FORCE, this); hit = true;
    }
    if (hit) { hitstop(0.04); shake(0.22); game.events.emit('shoveLanded', {attack: this}); }
  }
  update(p, dt) {
    if (this.spinning && p.attacking && p.attack === this) return;
    this.trail.fade(dt);
  }
  reset(p) { super.reset(p); this.trail.reset(); this.passes.clear(); }
}
HammerSpin.PHASES = {
  begin:   {until: 0, then: 'spin'},
  spin:    {stop: 'hurt', trail: true, update: (a, dt, {p, prev, t}) => { if (prev > a.to) return 'recover'; a.turn(p, t); }},   // compreso il frame che attraversa la fine del giro
  hurt:    {until: 0, then: 'spin'},   // colpito: la scia sfuma; se è ancora in piedi il giro riprende al frame dopo
  recover: {},
};

const BAND_READY = new THREE.Color(PAL.player), BAND_COOL = new THREE.Color(0xe4ebf0);
export class Hammer extends Weapon {
  get lv() { return this.levels.primary; }   // livello del favor Hammer: colpo a terra (0..5)
  set lv(v) { this.setLevel('primary', v); }
  get spinLv() { return this.levels.secondary; }   // livello del favor Spin: giro (0..3)
  set spinLv(v) { this.setLevel('secondary', v); }
  constructor(owner) {
    super(owner, 'hammer', {cooldown: HAMMER_CD, stats: {atkRange: HAMMER_R, aimRange: HAMMER_AIM}});
    this.twoHanded = true;
    this.bandMat = new THREE.MeshLambertMaterial({color: PAL.player});
    this.mesh = makeHammer(this.bandMat); owner.m.sword.add(this.mesh);
    this.slide = GRIP; this.mesh.position.y = GRIP; this.left = LEFT_IDLE;
    this.attacks.primary = new HammerStomp(this);
    this.attacks.secondary = new HammerSpin(this);
    this.pop = 0;
  }
  // nastro sulla testa (senza scintille: l'arma pesante va di polvere): nell'abbattuta del colpo a terra e mentre gira
  trailTip(a) {
    return a.trails ? {obj: this.mesh, tip: -1.85, base: -1.25, width: 1, sparks: false} : null;
  }
  show(on) {
    const m = this.owner.m;
    this.mesh.visible = on;
    m.armL.rotation.order = on ? 'YXZ' : 'XYZ';   // il braccio sinistro si chiude sul manico come il destro
    if (!on) { m.armL.rotation.y = 0; m.armR.rotation.y = 0; m.sword.rotation.z = 0; }
  }
  // impugnato a due mani, di traverso davanti al corpo (busto e gambe: dalla camminata)
  // in corsa (p.run) va in spalla: mano destra davanti alla spalla col gomito chiuso, il manico passa sopra la spalla destra
  // e la testa resta dietro; la presa scivola un po' verso la testa (si vede il manico sotto la mano); la sinistra corre libera (update)
  idlePose(p, amt) {
    const m = p.m, a = p.run;
    m.body.rotation.y = 0; idleArms(m, Math.sin(p.walk) * 0.1 * amt);
    if (!a) return;
    _q2.copy(m.sword.quaternion);
    // centro della mano in HAM_RUN.hand (altezza, avanti nel busto; sobbalza appena col passo): due segmenti, spalla-gomito e gomito-mano
    const L1 = -ELBOW, L2 = 0.62 + ELBOW, ty = HAM_RUN.hand[0] - HERO_SHOULDER + Math.sin(p.walk * 2) * 0.02, tz = HAM_RUN.hand[1], d = Math.min(L1 + L2 - 1e-3, Math.hypot(ty, tz));
    const el = -Math.acos(Math.max(-1, Math.min(1, (d * d - L1 * L1 - L2 * L2) / (2 * L1 * L2))));
    const ax = Math.atan2(-tz, -ty) - Math.atan2(L2 * Math.sin(el), L1 + L2 * Math.cos(el));
    m.armR.rotation.x += (ax - m.armR.rotation.x) * a; m.armR.rotation.y *= 1 - a; m.armR.rotation.z *= 1 - a;
    m.foreR.rotation.x = el * a;
    // il manico punta dalla mano al punto della spalla dove poggia
    m.g.updateMatrixWorld(true);
    m.sword.getWorldPosition(_v); m.body.localToWorld(_d.fromArray(HAM_RUN.shoulder)).sub(_v).normalize();
    m.sword.parent.getWorldQuaternion(_q); _d.applyQuaternion(_q.invert());
    _q.setFromUnitVectors(DOWN, _d);
    m.sword.quaternion.copy(_q2).slerp(_q, a);
  }
  setReady(ready) {
    super.setReady(ready);
    this.bandMat.color.copy(ready ? BAND_READY : BAND_COOL);
    if (ready) this.pop = 0.25;
  }
  update(p, dt) {
    super.update(p, dt);
    // fuori dalle mosse (anche se interrotte) il martello torna raccolto
    const free = !(p.attacking && p.attack.weapon === this), run = free && p.st === 'ground' && !p.teetering ? p.run : 0;
    if (free) {
      const k = Math.exp(-18 * dt), rest = GRIP + (HAM_RUN.slide - GRIP) * run;   // in corsa la presa scivola verso la testa
      this.slide = rest + (this.slide - rest) * k; this.left = LEFT_IDLE + (this.left - LEFT_IDLE) * k;
    }
    this.mesh.position.y = this.slide;
    if (p.st === 'ground' && !p.teetering) gripLeft(p.m, this.left, this.slide);   // la sinistra sempre sul manico (non mentre barcolla o muore)
    if (run && !p.attacking) {   // in corsa la sinistra lascia il manico e corre come nella corsa a mani libere
      const m = p.m, sL = Math.sin(p.walk);
      m.armL.rotation.x += (runArm(sL) - m.armL.rotation.x) * run; m.armL.rotation.y *= 1 - run; m.armL.rotation.z *= 1 - run;
      m.foreL.rotation.x = runElbow(sL) * run;
    }
    this.pop = Math.max(0, this.pop - dt);
    this.bandMat.emissive.setRGB(0.05, 0.25, 0.45).multiplyScalar(this.ready ? 0.6 + this.pop * 4 : 0);
  }
}
