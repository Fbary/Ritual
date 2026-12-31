// Ritual — macchie, assorbimento e carica del teschio
import {PAL, PLAYER_GLOW} from '../data/palette.js';
import {R} from '../core.js';
import {game} from '../core/game.js';
import {ease} from '../core/math.js';
import {scene} from '../render/world.js';
import {P} from '../entities/Player.js';
import {add} from '../fx/lightning.js';
import {CHARGE_PER_PULSE, SKULL_BASE, SKULL_DARK_BASE, SKULL_DARK_GLOW, SKULL_GLOW, fillMat, setFill, skullDark, skullG, skullMat} from '../render/skull.js';
import {emitSparks} from '../combat.js';
import {addPool, fxPool, ghost} from '../fx/instanced.js';
import {setImpact, shake} from '../core/juice.js';
import {system} from '../core/systems.js';

// ---------- macchia a terra + energia assorbita dal pattern fino al centro ----------
// geometria del pattern (stessa usata per disegnarlo): anelli e 16 raggi
const RINGS = [3, 7.5, 12, 16], RAYS = 16, RAY_END = R - 1.2, SKULL_R = 1.7;
const rayStart = i => (i % 2 ? 7.5 : 3);
const rayPt = (i, r) => { const a = i / RAYS * Math.PI * 2; return [Math.sin(a) * r, Math.cos(a) * r]; };
function buildPath(x, z) {
  const step = Math.PI * 2 / RAYS, th = Math.atan2(x, z);
  let r = Math.min(RAY_END, Math.max(SKULL_R, Math.hypot(x, z)));
  let i = ((Math.round(th / step) % RAYS) + RAYS) % RAYS;
  if (i % 2 && r < 7.5) {   // dentro l'anello di 7.5 i raggi dispari non esistono: usa il pari più vicino
    const d = th / step - Math.round(th / step);
    i = (i + (d >= 0 ? 1 : -1) + RAYS) % RAYS;
  }
  const pts = [];
  if (r < 3) { pts.push([x, z]); }
  else pts.push(rayPt(i, r));
  if (i % 2) {
    pts.push(rayPt(i, 7.5));
    // arco lungo l'anello 7.5 fino al raggio pari vicino, dal lato del punto d'impatto
    const d = th / step - Math.round(th / step), j = (i + (d >= 0 ? 1 : -1) + RAYS) % RAYS;
    const a0 = i / RAYS * Math.PI * 2;
    let a1 = j / RAYS * Math.PI * 2;
    if (a1 - a0 > Math.PI) a1 -= Math.PI * 2; if (a0 - a1 > Math.PI) a1 += Math.PI * 2;
    for (let k = 1; k <= 6; k++) { const a = a0 + (a1 - a0) * k / 6; pts.push([Math.sin(a) * 7.5, Math.cos(a) * 7.5]); }
    i = j;
  }
  if (r >= 3 || i % 2) pts.push(rayPt(i, 3));
  const [ex, ez] = pts[pts.length - 1], el = Math.hypot(ex, ez) || 1;
  pts.push([ex / el * SKULL_R, ez / el * SKULL_R]);
  // lunghezze cumulative
  const cum = [0];
  for (let k = 1; k < pts.length; k++) cum.push(cum[k - 1] + Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]));
  return {pts, cum, len: cum[cum.length - 1]};
}
function pathAt(p, s) {
  s = Math.max(0, Math.min(p.len, s));
  let k = 1; while (k < p.cum.length - 1 && p.cum[k] < s) k++;
  const a = p.pts[k - 1], b = p.pts[k], seg = (p.cum[k] - p.cum[k - 1]) || 1, t = (s - p.cum[k - 1]) / seg;
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, Math.atan2(b[0] - a[0], b[1] - a[1])];
}
const COMET_N = 20, COMET_STEP = 0.26;
const cometGeo = new THREE.PlaneGeometry(0.5, COMET_STEP * 1.25);
export const absorbs = [];
function makeSplatGeo() {
  // macchia irregolare: un poligono dai raggi casuali + qualche goccia attorno
  const g = new THREE.Group();
  const shape = new THREE.Shape(), n = 14;
  for (let k = 0; k <= n; k++) {
    const a = k / n * Math.PI * 2, r = 0.9 + Math.random() * 0.55;
    k ? shape.lineTo(Math.cos(a) * r, Math.sin(a) * r) : shape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  return shape;
}
export function startAbsorb(x, z, noSplat, noFlow, charge = CHARGE_PER_PULSE, color = 0x9e0f16) {
  let A = absorbs.find(a => !a.on);
  if (!A) {
    A = {splat: new THREE.Group(), quads: []};
    const sm = new THREE.MeshBasicMaterial({color: 0x9e0f16, transparent: true, depthWrite: false});
    A.splatMat = sm;
    A.splat.add(new THREE.Mesh(new THREE.ShapeGeometry(makeSplatGeo()), sm));
    for (let k = 0; k < 5; k++) {
      const d = new THREE.Mesh(new THREE.CircleGeometry(0.12 + Math.random() * 0.18, 7), sm);
      const a = Math.random() * Math.PI * 2, r = 1.5 + Math.random() * 0.9;
      d.position.set(Math.cos(a) * r, Math.sin(a) * r, 0); A.splat.add(d);
    }
    A.splat.rotation.x = -Math.PI / 2; scene.add(A.splat);
    for (let k = 0; k < COMET_N; k++) {
      const q = new THREE.Mesh(cometGeo, new THREE.MeshBasicMaterial({color: PAL.player, transparent: true, depthWrite: false}));
      q.rotation.order = 'YXZ'; q.rotation.x = -Math.PI / 2; q.visible = false; scene.add(q); A.quads.push(q);
    }
    absorbs.push(A);
  }
  A.on = true; A.t = noSplat ? SPLAT_HOLD : 0; A.s = 0; A.ps = 0; A.acc = 0; A.v = 0; A.hit = false; A.noSplat = !!noSplat; A.noFlow = !!noFlow; A.charge = charge;
  A.splatMat.color.setHex(color);   // sangue, o gelatina per lo slime
  A.splat.position.set(x, 0.015, z); A.splat.rotation.z = Math.random() * 6; A.splat.scale.setScalar(0.01); A.splat.visible = true;
  A.path = buildPath(x, z);
}
// tempi dell'effetto (secondi dall'impatto del corpo a terra)
const SPLAT_IN = 0.15, SPLAT_HOLD = 0.55, SPLAT_OUT = 0.5, CHARGE = 0.4;
export function updateAbsorbs(dt) {
  updatePathSparks(dt);
  for (const A of absorbs) {
    if (!A.on) continue;
    A.t += dt;
    // macchia: appare, resta, si rimpicciolisce fino a sparire
    let sc;
    if (A.t < SPLAT_IN) sc = ease(A.t / SPLAT_IN);
    else if (A.t < SPLAT_HOLD) sc = 1;
    else sc = Math.max(0, 1 - (A.t - SPLAT_HOLD) / SPLAT_OUT);
    if (A.noSplat) sc = 0;
    A.splat.scale.setScalar(Math.max(0.01, sc)); A.splat.visible = sc > 0.01;
    // energia: il pattern più vicino si accende, poi corre verso il centro accelerando
    const t0 = SPLAT_HOLD;
    let charge = 0;
    if (A.t > t0) {
      charge = Math.min(1, (A.t - t0) / CHARGE);
      if (charge >= 1) { A.v = Math.min(34, A.v + 70 * dt); A.s += A.v * dt; }
      else A.s = charge * 2.0;
    }
    const alive = A.t > t0 && !A.noFlow;
    if (A.noFlow && A.t > SPLAT_HOLD + SPLAT_OUT) { A.on = false; A.splat.visible = false; continue; }
    for (let k = 0; k < COMET_N; k++) {
      const q = A.quads[k], sk = A.s - k * COMET_STEP;
      if (!alive || sk < 0 || sk > A.path.len) { q.visible = false; continue; }
      const [px, pz, ang] = pathAt(A.path, sk);
      q.visible = true; q.position.set(px, 0.012, pz); q.rotation.y = ang;
      q.material.opacity = (1 - k / COMET_N) * (charge < 1 ? charge : 1) * 0.95;
    }
    // scintille magiche dalla testa della scia: lungo il tratto percorso in questo fotogramma (niente buchi anche a 34 m/s)
    if (alive && A.ps < A.path.len) {
      const s1 = Math.min(A.s, A.path.len);
      A.acc += (s1 - A.ps) * SPARK_PER_M + dt * SPARK_PER_S * (charge < 1 ? charge : 1);
      for (; A.acc >= 1; A.acc--) {
        const [px, pz, ang] = pathAt(A.path, A.ps + (s1 - A.ps) * Math.random());
        emitPathSpark(px, pz, ang, A.v);
      }
      A.ps = s1;
    }
    if (!A.hit && A.s >= A.path.len) {
      A.hit = true; game.skullGlow = Math.min(1.6, game.skullGlow + 1);
      if (!game.charged) game.skullCharge = Math.min(1, game.skullCharge + A.charge);
    }
    if (A.s - COMET_N * COMET_STEP > A.path.len) {   // tutta la scia è entrata nel teschio
      A.on = false; A.splat.visible = false; for (const q of A.quads) q.visible = false;
    }
  }
  // teschio: si accende di azzurro a ogni assorbimento, poi torna inciso
  game.skullGlow = Math.max(0, game.skullGlow - dt * 0.9);
  let g = Math.min(1, game.skullGlow);
  if (game.charged) g = Math.max(g, 0.55 + 0.45 * Math.sin(game.chargedT * 6));
  skullMat.color.copy(SKULL_BASE).lerp(SKULL_GLOW, g);
  skullDark.color.copy(SKULL_DARK_BASE).lerp(SKULL_DARK_GLOW, g);
  skullMat.emissive.copy(PLAYER_GLOW).multiplyScalar(g);
}
// scintille della scia: polvere magica viola (fx/instanced.js; quasi tutte a fusione normale, che sulla pietra chiara restano viola,
// qualche bagliore additivo), escono dalla testa e restano un attimo indietro, salendo e svanendo
const SPARK_PER_M = 3, SPARK_PER_S = 30;   // quante per metro percorso + quante al secondo (anche quando la scia si sta accendendo)
const SPARK_COLS = [new THREE.Color(PAL.player), new THREE.Color(PAL.playerDark), new THREE.Color(0xa47cff), new THREE.Color(0xb48cff)];
const GLINT = 0.15, GLINT_COL = new THREE.Color(0x6a40c0);   // quota di bagliori additivi (scuri: sommati alla pietra danno un lilla acceso)
export const pathSparks = [];
function emitPathSpark(x, z, ang, v) {
  const glint = Math.random() < GLINT;
  let k = pathSparks.find(p => p.life <= 0 && p.glint === glint);
  if (!k) { k = {m: ghost(glint ? addPool : fxPool, 'box', [1, 1, 1], {color: new THREE.Color(), opacity: 1}), v: new THREE.Vector3(), life: 0, glint}; pathSparks.push(k); }
  const side = (Math.random() - 0.5) * 0.7, fx = Math.sin(ang), fz = Math.cos(ang);
  k.m.position.set(x + fz * side, 0.05 + Math.random() * 0.15, z - fx * side);
  // velocità: una frazione di quella della scia (la seguono e restano indietro), si aprono di lato e salgono
  const fwd = v * (0.1 + Math.random() * 0.2), lat = (Math.random() - 0.5) * 3.2;
  k.v.set(fx * fwd + fz * lat, 1.2 + Math.random() * 2.2, fz * fwd - fx * lat);
  k.m.material.color.copy(glint ? GLINT_COL : SPARK_COLS[(Math.random() * SPARK_COLS.length) | 0]);
  k.m.material.opacity = 1;
  k.m.rotation.set(Math.random() * 6, Math.random() * 6, 0);
  k.life = k.max = 0.4 + Math.random() * 0.4; k.s = 0.13 + Math.random() * 0.11; k.m.visible = true;
  k.m.scale.setScalar(k.s * 0.3);   // (prima del suo primo aggiornamento si disegna già: mai alla scala del cubo unitario)
}
function updatePathSparks(dt) {
  for (const k of pathSparks) {
    if (k.life <= 0) continue;
    k.life -= dt;
    k.v.multiplyScalar(Math.exp(-3.5 * dt));   // frenano in fretta: una scia di polvere magica dietro la testa
    k.m.position.addScaledVector(k.v, dt);
    k.m.rotation.x += dt * 9; k.m.rotation.y += dt * 7;
    const u = k.life / k.max;
    k.m.scale.setScalar(Math.max(0.001, k.s * Math.min(1, (1 - u) * 8) * (0.35 + 0.65 * u)));   // nasce in un lampo, poi si rimpicciolisce
    k.m.material.opacity = Math.min(0.9, u * 1.6);
    if (k.life <= 0) k.m.visible = false;
  }
}
export function resetPathSparks() { for (const k of pathSparks) { k.life = 0; k.m.visible = false; } }
// particelle di energia: azzurre (del player, default), rosse (furia), dorate (level up)
const enMat = c => add(new THREE.MeshBasicMaterial({color: c}));
const EN_MATS = {player: [enMat(PAL.player), enMat(PAL.playerLight)], red: [enMat(0xff4a2e), enMat(PAL.gold)], gold: [enMat(PAL.gold), enMat(PAL.gold)]};
const enGeo = new THREE.BoxGeometry(0.15, 0.15, 0.15);
export const energy = [];
export function emitEnergy(x, z, n, r, up, tint = 'player') {
  for (let i = 0; i < n; i++) {
    let k = energy.find(p => p.life <= 0);
    if (!k) { k = {m: new THREE.Mesh(enGeo, EN_MATS.player[0]), v: new THREE.Vector3(), life: 0}; scene.add(k.m); energy.push(k); }
    k.m.material = EN_MATS[tint][Math.random() < 0.3 ? 1 : 0];
    const a = Math.random() * Math.PI * 2, rr = Math.sqrt(Math.random()) * r;
    k.m.position.set(x + Math.cos(a) * rr, 0.1 + Math.random() * 0.3, z + Math.sin(a) * rr);
    k.v.set(Math.cos(a) * up * 0.25, up * (0.6 + Math.random() * 0.8), Math.sin(a) * up * 0.25);
    k.life = k.max = 0.7 + Math.random() * 0.6; k.m.visible = true; k.s = 0.6 + Math.random() * 0.9;
  }
}
export function updateEnergy(dt) {
  for (const k of energy) {
    if (k.life <= 0) continue;
    k.life -= dt;
    // leggero vortice attorno all'asse verticale del punto di emissione
    const vx = k.v.x; k.v.x -= k.v.z * dt * 2.5; k.v.z += vx * dt * 2.5;
    k.m.position.addScaledVector(k.v, dt);
    k.m.rotation.x += dt * 6; k.m.rotation.y += dt * 4;
    k.m.scale.setScalar(Math.max(0.01, k.s * k.life / k.max));
    if (k.life <= 0) k.m.visible = false;
  }
}
// colonna di luce sul teschio carico
const column = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 2.2, 3.2, 20, 1, true),
  add(new THREE.MeshBasicMaterial({color: PAL.player, opacity: 0.2, side: THREE.DoubleSide})));
column.position.y = 1.6; column.visible = false; scene.add(column);
// freccia a terra sotto il player che indica il centro
const guide = new THREE.Group(), guideMat = new THREE.MeshBasicMaterial({color: PAL.player, transparent: true, opacity: 0.8, depthWrite: false});
const guideTri = new THREE.Mesh(new THREE.CircleGeometry(0.5, 3), guideMat);
guideTri.rotation.set(-Math.PI / 2, 0, -Math.PI / 2); guideTri.scale.set(1.5, 1, 1); guideTri.position.y = 0.03;
guide.add(guideTri); guide.visible = false; scene.add(guide);
// onda a terra del level up
export const lvlRing = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 40), add(new THREE.MeshBasicMaterial({color: PAL.gold, side: THREE.DoubleSide})));
lvlRing.rotation.x = -Math.PI / 2; lvlRing.visible = false; scene.add(lvlRing);
game.lvlT = 9;
export function updateCharge(dt) {
  // la barra raggiunge il valore con un'animazione rapida
  if (game.chargeShown !== game.skullCharge) {
    game.chargeShown += (game.skullCharge - game.chargeShown) * (1 - Math.exp(-7 * dt));
    if (Math.abs(game.skullCharge - game.chargeShown) < 0.003) game.chargeShown = game.skullCharge;
    setFill(game.chargeShown);
  }
  if (!game.charged && game.skullCharge >= 1 && game.chargeShown >= 1) {
    game.charged = true; game.chargedT = 0;
    emitEnergy(0, 0, 40, 1.6, 7);
    shake(0.18);
  }
  if (game.charged && game.merchant && game.merchant.coversSkull) {   // col mercante: carico ma spento, coperto dalle sezioni
    skullG.scale.setScalar(1); column.visible = false; guide.visible = false;
  } else if (game.charged) {
    game.chargedT += dt;
    const pu = 0.5 + 0.5 * Math.sin(game.chargedT * 6);
    skullG.scale.setScalar(1 + 0.08 * pu);
    fillMat.emissive.setRGB(0.02, 0.12 + 0.25 * pu, 0.25 + 0.5 * pu);
    column.visible = true; column.material.opacity = 0.12 + 0.14 * pu;
    if (Math.random() < dt * 28) emitEnergy(0, 0, 1, 1.5, 4.5);
    // freccia guida se il centro è lontano
    const d = Math.hypot(P.pos.x, P.pos.z);
    guide.visible = P.st === 'ground' && d > 4;
    if (guide.visible) {
      const yaw = Math.atan2(-P.pos.x, -P.pos.z);
      guide.rotation.y = yaw;
      guide.position.set(P.pos.x + Math.sin(yaw) * 1.9, 0, P.pos.z + Math.cos(yaw) * 1.9);
      guideMat.opacity = 0.45 + 0.45 * pu;
    }
  }
  if (game.lvlT < 0.6) {
    game.lvlT += dt; const u = game.lvlT / 0.6;
    lvlRing.visible = game.lvlT < 0.6; lvlRing.scale.setScalar(1 + ease(u) * 5); lvlRing.material.opacity = 1 - u;
  }
}
// inizio partita: teschio già pieno e attivo (pulsa, colonna di luce, freccia guida), in attesa del primo tocco
export function fillCharge() {
  game.skullCharge = game.chargeShown = 1; setFill(1);
  game.charged = true; game.chargedT = 0;
}
export function resetCharge() {
  game.skullCharge = game.chargeShown = 0; game.charged = false; setFill(0);
  skullG.scale.setScalar(1); fillMat.emissive.setHex(0x1c0a3c);
  column.visible = false; guide.visible = false;
}
// teschio carico toccato al centro: level up, esplosione, poi la scelta del favor
export function levelUp() {
  if (!game.armed) return claimWeapon();
  game.pLevel++; game.hud.setLevel(game.pLevel);
  resetCharge();
  game.skullGlow = 1.6;
  emitEnergy(P.pos.x, P.pos.z, 46, 0.8, 9, 'gold');
  emitSparks(P.pos.x, 1.4, P.pos.z, 20);
  game.lvlT = 0; lvlRing.position.set(P.pos.x, 0.05, P.pos.z); lvlRing.visible = true;
  P.flash = 0.18; setImpact(0.08, 0.3);
  game.hud.banner('Level ' + game.pLevel + '!');
  game.events.emit('levelUp', {level: game.pLevel});
  game.favors.schedule();   // poco dopo si apre la scelta del favor
}
// primo tocco della partita: il teschio si scarica in un'esplosione azzurra e chiama la scelta dell'arma (niente level up)
function claimWeapon() {
  resetCharge();
  game.skullGlow = 1.6;
  emitEnergy(P.pos.x, P.pos.z, 46, 0.8, 9);
  emitEnergy(0, 0, 30, 1.6, 7);
  emitSparks(P.pos.x, 1.4, P.pos.z, 16);
  setImpact(0.08, 0.3);
  game.events.emit('weaponCall');
  game.favors.schedule('weapon');
}
// registro dei sistemi (core/systems.js): aggiornamento e pulizia a ogni nuova partita
system({name: 'absorbs', phase: 'fx', order: 80, update: updateAbsorbs, reset() { for (const A of absorbs) { A.on = false; A.splat.visible = false; for (const q of A.quads) q.visible = false; } resetPathSparks(); }});
system({name: 'energy', phase: 'fx', order: 90, update: updateEnergy, reset() { for (const k of energy) { k.life = 0; k.m.visible = false; } }});
system({name: 'charge', phase: 'fx', order: 100, update: updateCharge, reset() { resetCharge(); game.lvlT = 9; lvlRing.visible = false; game.skullGlow = 0; }});
