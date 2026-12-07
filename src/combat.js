// Ritual — attacco del player, colpi, parry, scintille
import {game} from './core/game.js';
import {angDiff} from './core/math.js';
import {AIM_ARC, ATK_CD, BASH_ARC, BASH_DASH_T, BASH_RANGE, F_CD, F_DAZE, F_RETREAT, KB_CLASH, LUNGE, PARRY_KB, PARRY_STAGGER, PARRY_TO_DAZE, PARRY_WINDOW} from './data/tuning.js';
import {Hit, resolveHit} from './combat/Hit.js';
import {scene} from './render/world.js';
import {P, setBlade} from './entities/Player.js';
import {strikeLight} from './fx/lightning.js';
import {enemies} from './entities/enemies/registry.js';

// colpo in arco davanti ad "a": restituisce true se "b" è dentro
export function inArc(a, b, range, arc) {
  const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, dist = Math.hypot(dx, dz);
  return dist <= range && angDiff(a.yaw, Math.atan2(dx, dz)) <= arc;
}
export function knockDir(a, b) {
  const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, d = Math.hypot(dx, dz) || 1;
  let kx = Math.sin(a.yaw) * 0.5 + dx / d * 0.5, kz = Math.cos(a.yaw) * 0.5 + dz / d * 0.5;
  const l = Math.hypot(kx, kz) || 1;
  return [kx / l, kz / l];
}
export function showSweep(e, s = e.sweep) { s.g.position.set(e.pos.x, 0, e.pos.z); s.g.rotation.y = e.yaw; s.mat.opacity = 0.7; }
// --- player attacca ---
// kind: 'slash' (fendente, danno) o 'bash' (colpo d'elsa: passo avanti, solo spinta). Stesso cooldown.
export function startAttack(ix, iz, kind = 'slash') {
  P.atkT = 0; P.atkKind = kind; game.atkCd = ATK_CD; game.atkId++;
  let face = (ix || iz) ? Math.atan2(ix, iz) : P.yaw;
  for (const d of enemies) {   // aim assist morbido
    if (!d.active || d.st !== 'ground') continue;
    const dx = d.pos.x - P.pos.x, dz = d.pos.z - P.pos.z;
    if (Math.hypot(dx, dz) < P.stats.get('aimRange') && angDiff(face, Math.atan2(dx, dz)) < AIM_ARC) face = Math.atan2(dx, dz);
  }
  P.yaw = face;
  if (kind === 'slash') { P.vel.x += Math.sin(face) * LUNGE; P.vel.z += Math.cos(face) * LUNGE; }
  else { P.vel.x *= 0.3; P.vel.z *= 0.3; }   // colpo d'elsa: si pianta, poi scatta (vedi bashStep)
}
// colpo d'elsa: parte lo scatto (la velocità la tiene update.js finché dura dashT)
export function bashDash() { P.dashT = BASH_DASH_T; P.dashX = Math.sin(P.yaw); P.dashZ = Math.cos(P.yaw); P.ram.burst = 0.6; }
// colpo d'elsa, controllato a ogni frame dello scatto: il corpo travolge chi ha davanti.
// Nessun danno, ignora parate e scudi, spinge forte e interrompe l'attacco del nemico.
// Lo scatto prosegue comunque (chi viene colpito vola via più veloce): anche a contatto il colpo ha la sua dinamica.
export function playerBash() {
  let hit = false;
  for (const d of enemies) {
    if (!d.active || d.st !== 'ground' || d.hitId === game.atkId || !inArc(P, d, BASH_RANGE, BASH_ARC)) continue;
    d.hitId = game.atkId;
    const [kx, kz] = knockDir(P, d);
    d.shove(kx, kz); hit = true;
  }
  if (hit) {
    P.ram.pop = 1;
    game.hitstop = Math.max(game.hitstop, 0.08); game.shake = Math.max(game.shake, 0.3); game.events.emit('bashLanded');
  }
}
export function playerHits() {
  showSweep(P, P.has('wrath') ? P.sweepW : P.sweep);
  let hit = false;
  const rng = P.stats.get('atkRange'), arc = P.stats.get('atkArc');
  for (const d of enemies) {
    if (!d.active || d.st !== 'ground' || d.hitId === game.atkId || !inArc(P, d, rng, arc)) continue;
    d.hitId = game.atkId;
    const [kx, kz] = knockDir(P, d);
    if (resolveHit(new Hit(P, d, kx, kz)) === 'hit') hit = true;   // altrimenti parato (scudo, guardia, scontro di lame)
  }
  if (hit) { game.hitstop = Math.max(game.hitstop, 0.07); game.shake = Math.max(game.shake, 0.22); game.events.emit('hitLanded'); }
}
// --- scintille (parry / scontro di lame) ---
const sparkMat = new THREE.MeshBasicMaterial({color: 0xfff1b0, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false});
const sparkGeo = new THREE.BoxGeometry(0.07, 0.07, 0.38);
export const sparks = [];
export function emitSparks(x, y, z, n) {
  for (let i = 0; i < n; i++) {
    let k = sparks.find(p => p.life <= 0);
    if (!k) { k = {m: new THREE.Mesh(sparkGeo, sparkMat), v: new THREE.Vector3(), life: 0}; scene.add(k.m); sparks.push(k); }
    const a = Math.random() * Math.PI * 2, up = Math.random() * 1.2 - 0.2, sp = 6 + Math.random() * 7;
    k.v.set(Math.cos(a) * sp, up * sp * 0.7 + 2, Math.sin(a) * sp);
    k.m.position.set(x, y, z); k.life = k.max = 0.22 + Math.random() * 0.2; k.m.visible = true;
  }
  strikeLight.position.set(x, y + 0.5, z); strikeLight.intensity = Math.max(strikeLight.intensity, 2.5);
}
export function updateSparks(dt) {
  for (const k of sparks) {
    if (k.life <= 0) continue;
    k.life -= dt; k.v.y -= 22 * dt;
    k.m.position.addScaledVector(k.v, dt);
    k.m.lookAt(k.m.position.x + k.v.x, k.m.position.y + k.v.y, k.m.position.z + k.v.z);
    k.m.scale.setScalar(Math.max(0.01, k.life / k.max));
    if (k.life <= 0) k.m.visible = false;
  }
}
const midPt = (a, b) => [(a.pos.x + b.pos.x) / 2, 1.5, (a.pos.z + b.pos.z) / 2];
function push(e, from, kb, stun) {
  const dx = e.pos.x - from.pos.x, dz = e.pos.z - from.pos.z, l = Math.hypot(dx, dz) || 1;
  e.vel.x = dx / l * kb; e.vel.z = dz / l * kb; e.stun = Math.max(e.stun, stun);
}
// parry: il Fighter in guardia non subisce danno, ma i colpi incalzanti lo spingono indietro
export function parry(e) {
  const [x, y, z] = midPt(P, e);
  emitSparks(x, y, z, 16);
  const [kx, kz] = knockDir(P, e);
  e.vel.x = kx * PARRY_KB; e.vel.z = kz * PARRY_KB;
  e.stun = Math.max(e.stun, PARRY_STAGGER);   // scivola indietro senza controllo, guardia alzata
  e.flash = 0.08;                             // lampo bianco: il colpo è arrivato, anche se parato
  e.aiT = Math.max(e.aiT, PARRY_STAGGER + 0.5);   // dopo una parata non contrattacca all'istante
  P.vel.x *= 0.3; P.vel.z *= 0.3;             // il player resta piantato: è lui a spingere
  game.hitstop = 0.075; game.shake = 0.2;
  game.events.emit('parry');
  // parate ravvicinate: alla seconda entro la finestra va in stordimento
  e.parries = (e.parries || []).filter(t => game.tAlive - t < PARRY_WINDOW);
  e.parries.push(game.tAlive);
  if (e.parries.length >= PARRY_TO_DAZE) {
    e.parries = []; e.ai = 'daze'; e.aiT = F_DAZE; e.atkT = -1;
    emitSparks(e.pos.x, 2.9, e.pos.z, 10);
  }
}
// scontro di lame: parry per entrambi, knockback opposto, nessun danno
export function clash(e) {
  const [x, y, z] = midPt(P, e);
  emitSparks(x, y, z, 26);
  push(P, e, KB_CLASH, 0.25);
  push(e, P, KB_CLASH, 0.35);
  P.atkT = -1; setBlade(false);
  e.atkT = -1; e.ai = 'retreat'; e.aiT = F_RETREAT; e.cd = Math.max(e.cd, F_CD * 0.6);
  e.hitId = game.atkId;
  game.hitstop = 0.09; game.shake = 0.25;
  game.events.emit('clash');
}
