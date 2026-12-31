// Ritual — sassolini che si staccano dal bordo dell'arena e cadono nel vuoto
import {R} from '../core.js';
import {lam} from '../render/world.js';
import {ghost, solidPool} from './instanced.js';
import {system} from '../core/systems.js';

const mats = [lam(0xb39a76), lam(0x8f7a5c)];
const bits = [];
// (x, z) sul ciglio, (ox, oz) direzione verso il vuoto
export function emitPebbles(x, z, ox, oz, n) {
  for (let i = 0; i < n; i++) {
    let b = bits.find(k => k.life <= 0);
    if (!b) { b = {m: ghost(solidPool, 'box', [0.11, 0.11, 0.11], mats[0]), v: new THREE.Vector3(), life: 0}; bits.push(b); }   // istanziati (fx/instanced.js)
    b.m.material = mats[i % 2];
    const tx = -oz, tz = ox, s = (Math.random() - 0.5) * 1.2;          // sparsi lungo il ciglio
    b.m.position.set(x + tx * s + ox * 0.2, 0.08, z + tz * s + oz * 0.2);
    const sp = 0.6 + Math.random() * 1.6;
    b.v.set(ox * sp + tx * (Math.random() - 0.5), 0.5 + Math.random() * 1.5, oz * sp + tz * (Math.random() - 0.5));
    b.life = 1.2; b.s = 0.6 + Math.random() * 0.8; b.m.visible = true;
    b.m.rotation.set(Math.random() * 3, Math.random() * 3, 0);
  }
}
export function updateDebris(dt) {
  for (const b of bits) {
    if (b.life <= 0) continue;
    b.life -= dt;
    const p = b.m.position;
    b.v.y -= 25 * dt; p.addScaledVector(b.v, dt);
    if (p.y < 0.05 && Math.hypot(p.x, p.z) < R) { p.y = 0.05; b.v.set(b.v.x * 0.5, 0, b.v.z * 0.5); }   // ancora sull'arena: rotola
    b.m.rotation.x += dt * 9;
    b.m.scale.setScalar(b.s * Math.min(1, b.life / 0.3));
    if (b.life <= 0) b.m.visible = false;
  }
}
// registro dei sistemi (core/systems.js): aggiornamento e pulizia a ogni nuova partita
system({name: 'debris', phase: 'fx', order: 20, update: updateDebris});
