// Ritual — polvere: sbuffi radi e velati che si alzano dal suolo (non nuvole piene) e qualche sassolino che salta.
// La chiusura della spada la alza all'impatto: lungo i bordi dell'affondo, a ventaglio in punta e un calcio dietro ai piedi.
import {R} from '../core.js';
import {lam} from '../render/world.js';
import {emitPuff} from './fire.js';
import {ghost, solidPool} from './instanced.js';
import {system} from '../core/systems.js';

const DUST_A = 0.38;   // opacità massima di uno sbuffo: velato, non solido
// uno sbuffo in (x, z) che parte con velocità (vx, vz); s: dimensione
export function puff(x, z, vx, vz, s = 0.5) {
  emitPuff('dust', x, 0.15 + Math.random() * 0.2, z, vx, 0.5 + Math.random() * 0.6, vz, 0.75, s, DUST_A);
}
const mats = [lam(0x9a8466), lam(0x7f6c52)];
const bits = [];
export function pebbles(x, z, n, spread = 0.6) {
  for (let i = 0; i < n; i++) {
    let b = bits.find(k => k.life <= 0);
    if (!b) { b = {m: ghost(solidPool, 'box', [0.08, 0.08, 0.08], mats[0]), v: new THREE.Vector3(), life: 0}; bits.push(b); }
    b.m.material = mats[i % 2];
    b.m.position.set(x + (Math.random() - 0.5) * spread * 2, 0.08, z + (Math.random() - 0.5) * spread * 2);
    b.v.set((Math.random() - 0.5) * 2.5, 2.5 + Math.random() * 2.5, (Math.random() - 0.5) * 2.5);
    b.life = 0.7; b.s = 0.7 + Math.random() * 0.6; b.m.visible = true; b.m.rotation.set(Math.random() * 3, Math.random() * 3, 0);
  }
}
// chiusura della spada: (x, z) da dove parte l'affondo, yaw verso cui va, len lunghezza, w mezza larghezza
export function thrustDust(x, z, yaw, len, w) {
  const fx = Math.sin(yaw), fz = Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
  for (let i = 0; i < 4; i++) {   // calcio dei piedi, all'indietro
    const s = (Math.random() - 0.5) * 0.6, sp = 1.8 + Math.random() * 1.5, l = (Math.random() - 0.5) * 1.6;
    puff(x - fx * 0.4 + rx * s, z - fz * 0.4 + rz * s, -fx * sp + rx * l, -fz * sp + rz * l, 0.4);
  }
  for (let i = 0; i < 9; i++) {   // lungo i bordi, si aprono di lato
    const b = 0.2 + Math.random() * 0.8, sd = i % 2 ? 1 : -1, sp = 1.2 + Math.random() * 1.6;
    puff(x + fx * len * b + rx * w * sd, z + fz * len * b + rz * w * sd, rx * sd * sp + fx * 0.8, rz * sd * sp + fz * 0.8);
  }
  for (let i = 0; i < 5; i++) {   // a ventaglio in punta
    const a = (Math.random() - 0.5) * 2.2, sp = 1.6 + Math.random() * 2;
    puff(x + fx * len, z + fz * len, (fx * Math.cos(a) + rx * Math.sin(a)) * sp, (fz * Math.cos(a) + rz * Math.sin(a)) * sp, 0.55);
  }
  pebbles(x + fx * len * 0.6, z + fz * len * 0.6, 6, Math.max(w, len * 0.35));
}
// spazzata: sbuffi lungo l'arco (cx, cz centro, yaw verso cui guarda, r raggio, half semiapertura) che si aprono verso l'esterno
export function arcDust(cx, cz, yaw, r, half) {
  for (let i = 0; i < 11; i++) {
    const a = yaw + (i / 10 - 0.5) * 2 * half * 0.95, rr = r * (0.75 + Math.random() * 0.25), sp = 1.2 + Math.random() * 1.4;
    puff(cx + Math.sin(a) * rr, cz + Math.cos(a) * rr, Math.sin(a) * sp + Math.cos(a) * 0.8, Math.cos(a) * sp - Math.sin(a) * 0.8, 0.5);
  }
}
// colpo a terra del martello (r raggio dell'area, k 1 per la prima area, meno per le scosse): una corona di polvere che esplode
// dal centro, un anello di sbuffi lungo il bordo dell'area e sassolini che saltano
export function slamDust(cx, cz, r, k = 1) {
  const nc = Math.round(12 * k), ne = Math.round(18 * k);
  for (let j = 0; j < nc; j++) { const a = j / nc * Math.PI * 2 + Math.random() * 0.3, rr = 0.5 + Math.random() * 0.4, sp = 2.5 + Math.random() * 2;
    puff(cx + Math.sin(a) * rr, cz + Math.cos(a) * rr, Math.sin(a) * sp, Math.cos(a) * sp, 0.6); }
  for (let j = 0; j < ne; j++) { const a = j / ne * Math.PI * 2 + Math.random() * 0.2, rr = r * (0.85 + Math.random() * 0.15), sp = 1 + Math.random() * 1.5;
    puff(cx + Math.sin(a) * rr, cz + Math.cos(a) * rr, Math.sin(a) * sp, Math.cos(a) * sp, 0.5); }
  pebbles(cx, cz, Math.round(10 * k), r * 0.5);
}
// passo del player: uno sbuffo piccolo dietro il piede che spinge (side ±1: destro / sinistro)
export function stepDust(x, z, yaw, side) {
  const fx = Math.sin(yaw), fz = Math.cos(yaw), rx = fz, rz = -fx;
  const px = x + rx * side * 0.22 - fx * 0.15, pz = z + rz * side * 0.22 - fz * 0.15;
  puff(px, pz, -fx * 1.6 + (Math.random() - 0.5) * 0.8, -fz * 1.6 + (Math.random() - 0.5) * 0.8, 0.45);
  if (Math.random() < 0.6) puff(px + rx * 0.15, pz + rz * 0.15, -fx * 0.9 + rx * 0.6, -fz * 0.9 + rz * 0.6, 0.36);
}
export function updateDust(dt) {
  for (const b of bits) {
    if (b.life <= 0) continue;
    b.life -= dt;
    const p = b.m.position;
    b.v.y -= 20 * dt; p.addScaledVector(b.v, dt);
    if (p.y < 0.05 && Math.hypot(p.x, p.z) < R) { p.y = 0.05; b.v.set(b.v.x * 0.4, 0, b.v.z * 0.4); }
    b.m.rotation.x += dt * 9;
    b.m.scale.setScalar(b.s * Math.min(1, b.life / 0.25));
    if (b.life <= 0) b.m.visible = false;
  }
}
export function resetDust() { for (const b of bits) { b.life = 0; b.m.visible = false; } }
// registro dei sistemi (core/systems.js): aggiornamento e pulizia a ogni nuova partita
system({name: 'dust', phase: 'post', order: 40, update: updateDust, reset: resetDust});
