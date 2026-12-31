// Ritual — morte per bruciatura: il corpo diventa carbone.
// Il puff di fuoco lo annerisce di colpo bloccando la posa (charBody), un attimo dopo si sbriciola in pezzetti neri
// che cadono e si ammucchiano dove stava (crumble); il mucchietto resta un po' e poi sparisce come i corpi tagliati.
// Niente sangue. I materiali originali del modello tornano allo spawn (restoreBody).
import {scene} from '../render/world.js';
import {system} from '../core/systems.js';
const COAL = new THREE.MeshLambertMaterial({color: 0x161412, flatShading: true});
const EMBER = new THREE.MeshBasicMaterial({color: 0xff5a14});   // qualche brace ancora accesa nel mucchio
const geo = new THREE.BoxGeometry(1, 1, 1);
const bits = [];
// annerisce tutto il modello (arco, spada, scudo compresi) e ne ricorda i materiali
export function charBody(e) {
  e.charMats = [];
  e.m.g.traverse(o => { if (o.isMesh) { e.charMats.push([o, o.material]); o.material = COAL; } });
}
export function restoreBody(e) {
  if (!e.charMats) return;
  for (const [o, m] of e.charMats) o.material = m;
  e.charMats = null;
}
function bit(x, y, z, vx, vy, vz, s, life, ember) {
  let k = bits.find(b => b.life <= 0);
  if (!k) { k = {m: new THREE.Mesh(geo, COAL), v: new THREE.Vector3(), life: 0}; scene.add(k.m); bits.push(k); }
  k.m.material = ember ? EMBER : COAL;
  k.m.position.set(x, y, z); k.v.set(vx, vy, vz); k.s = s; k.life = life; k.rest = false; k.m.visible = true;
  k.m.scale.setScalar(s); k.m.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
}
// il corpo annerito si sbriciola: pezzetti distribuiti nel volume del corpo (altezza h, raggio r) che cadono
// e si fermano a terra, più fitti al centro (il mucchietto). life: quanto restano prima di sparire
export function crumble(x, z, h, r, life) {
  const n = 46;
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, rr = r * Math.sqrt(Math.random()), y = Math.random() * h;
    const out = 0.6 + Math.random() * 1.2;
    bit(x + Math.sin(a) * rr, y, z + Math.cos(a) * rr, Math.sin(a) * out, Math.random() * 1.5, Math.cos(a) * out,
      0.09 + Math.random() * 0.13, life * (0.85 + Math.random() * 0.3), i < 4);
  }
  // il mucchietto: qualche pezzo più grosso già a terra al centro
  for (let i = 0; i < 7; i++) {
    const a = Math.random() * Math.PI * 2, rr = r * 0.45 * Math.random();
    bit(x + Math.sin(a) * rr, 0.1, z + Math.cos(a) * rr, 0, 0, 0, 0.22 + Math.random() * 0.14, life, false);
  }
}
export function updateChar(dt) {
  for (const k of bits) {
    if (k.life <= 0) continue;
    k.life -= dt;
    if (k.life <= 0) { k.m.visible = false; continue; }
    if (!k.rest) {
      k.v.y -= 22 * dt;
      k.m.position.addScaledVector(k.v, dt);
      const floor = k.s * 0.45;
      if (k.m.position.y <= floor) {   // tocca terra: un rimbalzino corto, poi fermo
        k.m.position.y = floor;
        if (k.v.y < -2.5) { k.v.y *= -0.25; k.v.x *= 0.4; k.v.z *= 0.4; } else { k.rest = true; k.v.set(0, 0, 0); }
      }
    }
    if (k.life < 0.3) k.m.scale.setScalar(k.s * k.life / 0.3);   // sparisce rimpicciolendo
  }
}
export function resetChar() { for (const k of bits) { k.life = 0; k.m.visible = false; } }
// registro dei sistemi (core/systems.js): aggiornamento e pulizia a ogni nuova partita
system({name: 'char', phase: 'fx', order: 210, update: updateChar, reset: resetChar});
