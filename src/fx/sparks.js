// Ritual — scintille (parate, scontri di lame, colpi sullo scudo, frecce respinte...)
import {addPool, ghost} from './instanced.js';
import {strikeLight} from './glow.js';
import {system} from '../core/systems.js';
const sparkMat = {color: new THREE.Color(0xfff1b0), opacity: 1};   // additive, istanziate (fx/instanced.js)
export const sparks = [];
export function emitSparks(x, y, z, n) {
  for (let i = 0; i < n; i++) {
    let k = sparks.find(p => p.life <= 0);
    if (!k) { k = {m: ghost(addPool, 'box', [0.07, 0.07, 0.38], sparkMat), v: new THREE.Vector3(), life: 0}; sparks.push(k); }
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
// registro dei sistemi (core/systems.js): aggiornamento e pulizia a ogni nuova partita
system({name: 'sparks', phase: 'fx', order: 150, update: updateSparks, reset() { for (const k of sparks) { k.life = 0; k.m.visible = false; } }});
