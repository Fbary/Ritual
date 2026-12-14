// Ritual — il martello: grande, a due mani.
// Primario: il giro a 360°. Carica sul fianco, poi il player ruota su sé stesso con il martello a braccia tese e colpisce
// tutto attorno. Stesso danno e regole di spada e lancia (parry, scudi, scontro di lame, frecce), ma lento e con una
// spinta più forte: va fatto al momento giusto.
// Secondario (tenuto): colpo a terra. Area circolare davanti, danno che non si para (scudo: colpiti scudo e Knight),
// spinta fortissima.
// Due mani: lo scudo va sulla schiena (vedi Player.mountShield).
// Favor Hammer (weapon.lv, 0..5): 1 giro più ampio · 2 + secondo giro (ci si muove mentre gira) · 3 secondo giro più ampio
// · 4 + ariete frontale (affondo largo che spinge fortissimo) · 5 ariete più largo; se colpisce ridà uno scudo.
// Favor Stomp (weapon.stompLv, 0..3): 1 area del colpo a terra più grande · 2 una scossa colpisce più avanti (0.2 s dopo) · 3 una terza ancora più avanti.
// Grammatica della testa: fasce azzurre = pronto, bianche = in ricarica.
import {game} from '../core/game.js';
import {R} from '../core.js';
import {ease} from '../core/math.js';
import {PAL} from '../data/palette.js';
import {HAMMER_AIM, HAMMER_CD, HAMMER_COMBO_KB, HAMMER_KB, HAMMER_R, HAMMER_SPIN_FROM, HAMMER_SPIN_TO, HAMMER_T, HAMMER_WIDE,
        HRAM_BIG_W, HRAM_CD, HRAM_FORCE, HRAM_HIT_AT, HRAM_LEN, HRAM_LUNGE, HRAM_T, HRAM_W,
        HSPIN2_MOVE, HSPIN2_T, HSPIN2_TO, HSPIN2_WIDE,
        STOMP_CD, STOMP_FORCE, STOMP_HIT_AT, STOMP_R, STOMP_REACH, STOMP_T, STOMP_TURN,
        STOMP_CRACK, STOMP_WAVE_DELAY, STOMP_WAVE_R, STOMP_WAVE_STEP, STOMP_WIDE} from '../data/tuning.js';
import {Hit, resolveHit} from '../combat/Hit.js';
import {emitSparks, knockDir, showSweep} from '../combat.js';
import {makeHammer, makeImpact, makeStab, setHammerPose} from '../entities/models.js';
import {inRect} from './Spear.js';
import {infusions} from '../combat/infusion.js';
import {emitPuff, flameRect} from '../fx/fire.js';
import {deflectArrows} from '../entities/enemies/Archer.js';
import {enemies} from '../entities/enemies/registry.js';
import {emitPebbles} from '../fx/debris.js';
import {makeSpinTrail} from '../fx/spinTrail.js';
import {makeCrack} from '../fx/crack.js';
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

// ---------- giro a 360° (primo colpo) e secondo giro (favor livello 2) ----------
// Un giro è descritto da: angle(t) = torsione del busto (dove punta il martello rispetto a yaw0), start = angolo a inizio giro,
// total = quanto spazza in tutto, [from, to] = finestra in cui il martello colpisce. La scia a terra (fx/spinTrail) segue la testa.
// Il secondo giro parte senza carica dal punto in cui finisce il primo (lo slancio continua) e lascia muovere il player.
const A2 = WIND - OVER;   // dove finisce il primo giro (a meno di un giro intero)
function spin2Angle(t) {
  const s = Math.min(1, t / HSPIN2_TO); return A2 - (TAU + A2) * s * (2 - s);   // parte già lanciato, rallenta alla fine; chiude a -TAU (= di fronte)
}
const V2 = HSPIN2_TO / HSPIN2_T;
const SPIN2_KEYS = [
  [0, SPIN_KEYS[2][1]],
  [V2, [V2, -0.18, -0.14, 0, -0.4, 0.4, -1.4, -1.5, 0.9, 0.1, 0.75]],
  [0.7, [0.7, -0.08, -0.1, 0, -0.3, 0.3, -1.0, -1.1, 0.9, -0.6, 0.75]],
  [1, 'idle'],
];
const SPIN2_SLIDE = [[0, SPIN_REACH], [V2, SPIN_REACH], [0.7, GRIP * 0.5 + SPIN_REACH * 0.5], [1, GRIP]];
const SPIN2_LEFT = [[0, 0.5], [V2, 0.5], [0.7, 0.1], [1, LEFT_IDLE]];
const SPINS = [
  {kind: 'spin', T: HAMMER_T, from: HAMMER_SPIN_FROM, to: HAMMER_SPIN_TO, angle: spinAngle, start: WIND, total: TAU + OVER, move: 0.15,
   pose(m, u) { keyedPose(SPIN_KEYS, m, u); m.body.rotation.y = spinAngle(u * HAMMER_T); }, slide: SLIDE, left: LEFT},
  {kind: 'spin2', T: HSPIN2_T, from: 0, to: HSPIN2_TO, angle: spin2Angle, start: A2, total: TAU + A2, move: HSPIN2_MOVE,
   pose(m, u) { keyedPose(SPIN2_KEYS, m, u); m.body.rotation.y = spin2Angle(u * HSPIN2_T); }, slide: SPIN2_SLIDE, left: SPIN2_LEFT},
];
class HammerSpin extends Attack {
  constructor(weapon, idx = 0) {
    const c = SPINS[idx];
    super(weapon, c.kind);
    this.c = c; this.idx = idx;
    this.trail = makeSpinTrail(PAL.player);
    this.yaw0 = 0; this.hitAny = false; this.spinning = false;
  }
  get duration() { return this.c.T; }
  get spentAt() { return 0.45; }
  get moveScale() { return this.c.move; }   // il primo: il peso del martello, quasi fermi · il secondo: ci si muove girando
  get hasNext() { return this.idx < this.weapon.steps - 1; }
  range(p) {
    const lv = this.weapon.lv;
    return p.stats.get('atkRange') * (lv >= 1 ? HAMMER_WIDE : 1) * (this.idx === 1 && lv >= 3 ? HSPIN2_WIDE : 1);
  }
  begin(p) {
    p.vel.x *= 0.4; p.vel.z *= 0.4; this.yaw0 = p.yaw; this.hitAny = false; this.spinning = false;
    this.trail.mat.uniforms.color.value.setHex(p.has('wrath') ? 0xff3a24 : PAL.player);
    this.weapon.chainStart(this);
  }
  sweptAt(t) { return Math.max(0, Math.min(this.c.total, this.c.start - this.c.angle(Math.min(t, this.c.to)))); }
  step(p, prev, t) {
    const c = this.c;
    this.spinning = t >= c.from && prev <= c.to;
    if (!this.spinning) return;
    const sw = this.sweptAt(t), r = this.range(p);
    const head = this.yaw0 + c.angle(Math.min(t, c.to));
    this.trail.set(p.pos.x, p.pos.z, r, head, sw);
    for (const el of infusions(this)) for (let i = 0; i < 5; i++) {   // favor Infuse Flame / Ice: particelle dietro la testa, sul bordo della scia
      const a = head + Math.random() * 0.5, rr = r * (0.85 + Math.random() * 0.15), vy = el === 'fire' ? 2 + Math.random() * 2 : 0.4 + Math.random() * 0.5;
      emitPuff(el, p.pos.x + Math.sin(a) * rr, 0.3 + Math.random() * 0.3, p.pos.z + Math.cos(a) * rr, Math.sin(a) * 1.2, vy, Math.cos(a) * 1.2, 0.45, 0.44);
    }
    this.hit(p, sw);
    deflectArrows(r + 0.6, Math.PI);   // tutto attorno
  }
  pose(m, u) { this.c.pose(m, u); this.weapon.slide = tableAt(this.c.slide, u); this.weapon.left = tableAt(this.c.left, u); }
  clashes(t) { return t >= this.c.from && t <= this.c.to; }
  stop(p) { this.weapon.chainBroken = true; this.spinning = false; }
  // colpisce chi è entro il raggio e già raggiunto dal martello nel giro (sw = angolo spazzato finora)
  hit(p, sw = this.c.total) {
    const r = this.range(p), kb = this.hasNext ? HAMMER_COMBO_KB : HAMMER_KB;
    for (const d of enemies) {
      if (!d.active || d.st !== 'ground' || d.hitId === game.atkId) continue;
      const dx = d.pos.x - p.pos.x, dz = d.pos.z - p.pos.z, dist = Math.hypot(dx, dz);
      if (dist > r) continue;
      const rel = Math.atan2(dx, dz) - this.yaw0;
      const need = ((this.c.start - rel) % TAU + TAU) % TAU;   // quanto deve girare il martello per arrivarci
      if (need > sw) continue;
      d.hitId = game.atkId;
      // spinta: via dal player, un po' nel verso del giro
      const ox = dist > 0.01 ? dx / dist : Math.sin(p.yaw), oz = dist > 0.01 ? dz / dist : Math.cos(p.yaw);
      let kx = ox * 0.85 - oz * 0.35, kz = oz * 0.85 + ox * 0.35;
      const l = Math.hypot(kx, kz); kx /= l; kz /= l;
      if (resolveHit(new Hit(p, d, kx, kz, {kb, src: this})) === 'hit') {
        if (!this.hitAny) game.events.emit('hitLanded');
        this.hitAny = true;
        game.hitstop = Math.max(game.hitstop, 0.06); game.shake = Math.max(game.shake, 0.3);
      }
    }
  }
  update(p, dt) {
    if (this.spinning && p.attacking && p.attack === this) return;
    this.spinning = false; this.trail.fade(dt);
  }
  reset(p) { this.trail.reset(); this.spinning = false; }
}

// ---------- colpo a terra (secondario) ----------
// Danno come gli altri colpi, ma non si para: guardia e parry non lo fermano, e sullo scudo del Knight colpisce sia
// lo scudo sia lui. Spinta fortissima, interrompe l'attacco del nemico. Area circolare decentrata in avanti.
// Niente frecce respinte né scontro di lame.
class HammerStomp extends Attack {
  constructor(weapon) {
    super(weapon, 'stomp');
    this.fxs = [makeImpact(PAL.player), makeImpact(PAL.player), makeImpact(PAL.player)];   // un'impronta per area
    this.cracks = [makeCrack(), makeCrack(), makeCrack()];   // e una crepa che resta a terra
    this.waves = [];   // scosse in arrivo (favor Stomp): {t, cx, cz, r, ox, oz, fx, fz, i}
  }
  get lv() { return this.weapon.stompLv; }
  get radius() { return STOMP_R * (this.lv >= 1 ? STOMP_WIDE : 1); }
  get duration() { return STOMP_T; }
  get cooldown() { return STOMP_CD; }
  get spentAt() { return 0.45; }
  get moveScale() { return 0.1; }
  begin(p) { p.vel.x *= 0.3; p.vel.z *= 0.3; }
  step(p, prev, t) { if (prev < STOMP_HIT_AT && t >= STOMP_HIT_AT) this.slam(p); }
  // durante la carica lo stick gira ancora il player, piano (fermo sul posto): si aggiusta la mira del colpo
  steer(p, dt, ix, iz) {
    if (p.atkT >= STOMP_HIT_AT) return;
    const d = Math.atan2(Math.sin(Math.atan2(ix, iz) - p.yaw), Math.cos(Math.atan2(ix, iz) - p.yaw)), m = STOMP_TURN * dt;
    p.yaw += Math.max(-m, Math.min(m, d));
  }
  pose(m, u) { keyedPose(STOMP_KEYS, m, u); this.weapon.slide = tableAt(STOMP_SLIDE, u); this.weapon.left = tableAt(STOMP_LEFT, u); }
  center(p) { return [p.pos.x + Math.sin(p.yaw) * STOMP_REACH, p.pos.z + Math.cos(p.yaw) * STOMP_REACH]; }
  // impatto: la prima area subito; con il favor le scosse partono in avanti, più piccole, una dopo l'altra (STOMP_WAVE_DELAY)
  slam(p) {
    const [cx, cz] = this.center(p), fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
    this.burst(cx, cz, this.radius, p.pos.x, p.pos.z, fx, fz, 0, game.atkId, p);
    const n = this.lv >= 3 ? 2 : this.lv >= 2 ? 1 : 0;
    for (let i = 1; i <= n; i++) {
      const d = STOMP_REACH + STOMP_WAVE_STEP * i;
      this.waves.push({t: STOMP_WAVE_DELAY * i, cx: p.pos.x + fx * d, cz: p.pos.z + fz * d, ox: p.pos.x, oz: p.pos.z, fx, fz, i});
    }
  }
  // un'area di danno circolare: danno che non si para, spinta fortissima via da (ox, oz) con un po' di avanti
  burst(cx, cz, r, ox, oz, fwx, fwz, i, id, p) {
    const f = this.fxs[i]; f.g.position.set(cx, 0, cz); f.g.visible = true; f.t = 0; f.r = r;
    if (Math.hypot(cx, cz) <= R) this.cracks[i].show(cx, cz, r * STOMP_CRACK);   // la crepa solo se sotto il centro c'è terra (le onde nel vuoto restano)
    // il colpo a terra si sente anche a vuoto
    for (let k = 0; k < 10; k++) { const a = k / 10 * TAU; emitPebbles(cx + Math.sin(a) * 0.6, cz + Math.cos(a) * 0.6, Math.sin(a), Math.cos(a), 2); }
    game.shake = Math.max(game.shake, i ? 0.35 : 0.45);
    let hit = false;
    for (const d of enemies) {
      if (!d.active || d.st !== 'ground' || d.hitId === id) continue;
      const dx = d.pos.x - cx, dz = d.pos.z - cz, dist = Math.hypot(dx, dz);
      if (dist > r) continue;
      d.hitId = id;
      // spinta: via dal player (non dal centro dell'area: chi è addosso al player non deve essere tirato verso di lui),
      // con un po' di avanti per chi sta davanti
      const px = d.pos.x - ox, pz = d.pos.z - oz, pd = Math.hypot(px, pz);
      let kx = pd > 0.01 ? px / pd : fwx, kz = pd > 0.01 ? pz / pd : fwz;
      if (kx * fwx + kz * fwz > 0) { kx += fwx * 0.3; kz += fwz * 0.3; }
      const l = Math.hypot(kx, kz) || 1;
      kx /= l; kz /= l;
      if (d.shieldBlocks && d.shieldBlocks(ox, oz)) d.shieldHit(kx, kz);   // lo scudo prende il colpo, ma passa
      if (resolveHit(new Hit(p, d, kx, kz, {unblockable: true})) === 'hit') hit = true;
      if (d.active && d.st === 'ground') d.shove(kx, kz, STOMP_FORCE);              // la spinta del colpo a terra
    }
    if (hit) { game.hitstop = Math.max(game.hitstop, 0.1); game.shake = Math.max(game.shake, 0.5); game.events.emit('hitLanded'); }
  }
  update(p, dt) {
    // le scosse arrivano anche a mossa finita (ognuna colpisce di nuovo chi trova: è un'altra botta)
    for (let k = this.waves.length - 1; k >= 0; k--) {
      const w = this.waves[k];
      if ((w.t -= dt) > 0) continue;
      this.waves.splice(k, 1);
      this.burst(w.cx, w.cz, STOMP_WAVE_R, w.ox, w.oz, w.fx, w.fz, w.i, {}, p);   // id nuovo: chi era già stato colpito prende un'altra botta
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
  reset(p) { for (const f of this.fxs) f.g.visible = false; for (const c of this.cracks) c.reset(); this.waves.length = 0; }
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
// il martello gira di 90° attorno al manico durante la carica: dall'alto si vede il lato lungo della testa
const RAM_TWIST = [[0, 0], [R1, Math.PI / 2], [0.72, Math.PI / 2], [1, 0]];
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
  pose(m, u) { keyedPose(RAM_KEYS, m, u); this.weapon.slide = tableAt(RAM_SLIDE, u); this.weapon.left = tableAt(RAM_LEFT, u); this.weapon.twist = tableAt(RAM_TWIST, u); }
  clashes(t) { return t >= HRAM_HIT_AT - 0.04 && t <= HRAM_HIT_AT + 0.1; }
  stop(p) { this.weapon.chainBroken = true; }
  hit(p) {
    const len = HRAM_LEN, w = this.width;
    const s = this.cur = p.has('wrath') ? this.stabW : this.stab;
    showSweep(p, s); s.mat.opacity = 0.85; s.g.scale.set(w, 1, len * 0.4); this.grow = 0;
    for (const el of infusions(this)) flameRect(p, len, w, 16, el);   // favor Infuse Flame / Ice
    let hit = false;
    for (const d of enemies) {
      if (!d.active || d.st !== 'ground' || d.hitId === game.atkId || !inRect(p, d, len, w)) continue;
      d.hitId = game.atkId;
      const [kx, kz] = knockDir(p, d);
      if (resolveHit(new Hit(p, d, kx, kz, {src: this})) === 'hit') hit = true;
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
    this.slide = GRIP; this.mesh.position.y = GRIP; this.left = LEFT_IDLE; this.twist = 0;
    this.attacks.primary = new HammerSpin(this);
    this.attacks.secondary = new HammerStomp(this);
    this.attacks.spin2 = new HammerSpin(this, 1);
    this.attacks.ram = new HammerRam(this);
    this.combo = [this.attacks.primary, this.attacks.spin2, this.attacks.ram];
    this.lv = 0;   // favor Hammer
    this.stompLv = 0;   // favor Stomp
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
    if (!(p.attacking && p.attack === this.attacks.ram)) this.twist *= Math.exp(-18 * dt);   // fuori dall'ariete torna dritto
    this.mesh.position.y = this.slide; this.mesh.rotation.y = this.twist;
    if (p.st === 'ground' && !p.teetering) gripLeft(p.m, this.left, this.slide);   // la sinistra sempre sul manico (non mentre barcolla o muore)
    this.pop = Math.max(0, this.pop - dt);
    this.bandMat.emissive.setRGB(0.05, 0.25, 0.45).multiplyScalar(this.ready ? 0.6 + this.pop * 4 : 0);
  }
}
