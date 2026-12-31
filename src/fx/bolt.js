// Ritual — Bolt dello stato Thunder: una saetta a zigzag tra due nemici, bianca dentro e gialla attorno, per THUNDER_STUN secondi
// (il bersaglio intanto è paralizzato). Segue i due nemici; lo zigzag cambia a scatti (tremolio), sul bersaglio crepitano schegge.
import {scene} from '../render/world.js';
import {strikeLight} from './lightning.js';
import {emitSpark} from './fire.js';
import {fxPool, ghost} from './instanced.js';
import {THUNDER_STUN} from '../data/tuning.js';
import {system} from '../core/systems.js';
const SEGS = 14;           // segmenti della saetta
const BOLT_T = THUNDER_STUN;   // durata (s)
const RELAY = 0.045;           // ogni quanto cambia lo zigzag (s)
const FADE = 0.3;              // ultima parte della durata in dissolvenza
const JITTER = 0.3, JITTER_K = 0.05;   // scarto laterale massimo dei punti intermedi: 0.3 m + 5% della lunghezza (salti fino a 18 m)
const bolts = [];
const chest = e => e.blob ? 0.6 : 1.3;
function makeBolt() {
  const layer = (color, opacity) => {
    const mat = {color: new THREE.Color(color), opacity};   // condiviso dai segmenti dello strato (istanze di fx/instanced.js)
    return Array.from({length: SEGS}, () => ghost(fxPool, 'box', [1, 1, 1], mat));
  };
  return {glow: layer(0xffe45a, 0.55), core: layer(0xffffff, 1), a: new THREE.Vector3(), b: new THREE.Vector3(), t: BOLT_T};
}
const pts = Array.from({length: SEGS + 1}, () => new THREE.Vector3());
const tmp = new THREE.Vector3();
const ends = b => { b.a.set(b.from.pos.x, chest(b.from), b.from.pos.z); b.b.set(b.to.pos.x, chest(b.to), b.to.pos.z); };
function lay(b) {
  const dx = b.b.x - b.a.x, dz = b.b.z - b.a.z, len = Math.hypot(dx, dz) || 1, px = -dz / len, pz = dx / len;
  for (let i = 0; i <= SEGS; i++) {
    const u = i / SEGS, j = i === 0 || i === SEGS ? 0 : (Math.random() * 2 - 1) * (JITTER + JITTER_K * len);
    pts[i].lerpVectors(b.a, b.b, u); pts[i].x += px * j; pts[i].z += pz * j; pts[i].y += (Math.random() * 2 - 1) * j * 0.5;
  }
  for (let i = 0; i < SEGS; i++) {
    const p0 = pts[i], p1 = pts[i + 1], l = p0.distanceTo(p1);
    for (const [m, w] of [[b.glow[i], 0.4], [b.core[i], 0.14]]) {
      m.position.copy(tmp.addVectors(p0, p1).multiplyScalar(0.5)); m.lookAt(p1); m.scale.set(w, w, l); m.visible = true;
    }
  }
}
export function bolt(from, to) {
  let b = bolts.find(k => k.t >= BOLT_T);
  if (!b) { b = makeBolt(); bolts.push(b); }
  b.t = 0; b.k = RELAY; b.from = from; b.to = to; ends(b);
  lay(b);
  for (let i = 0; i < 6; i++) emitSpark(b.b.x, b.b.y, b.b.z, (Math.random() - 0.5) * 5, (Math.random() - 0.5) * 4, (Math.random() - 0.5) * 5, 0.18, 0.16);
  strikeLight.color.setHex(0xfff0b0); strikeLight.position.set(b.b.x, 2.5, b.b.z); strikeLight.intensity = Math.max(strikeLight.intensity, 1.4);
}
export function updateBolts(dt) {
  for (const b of bolts) {
    if (b.t >= BOLT_T) continue;
    b.t += dt;
    if (b.t >= BOLT_T) { for (const m of [...b.glow, ...b.core]) m.visible = false; continue; }
    ends(b);
    if ((b.k -= dt) <= 0) { b.k = RELAY; lay(b); }
    const u = b.t / BOLT_T, k = u < 1 - FADE ? 1 : (1 - u) / FADE;
    b.glow[0].material.opacity = 0.55 * k; b.core[0].material.opacity = (Math.random() < 0.2 ? 0.35 : 1) * k;
    if (Math.random() < dt * 30) emitSpark(b.b.x + (Math.random() - 0.5) * 0.8, b.b.y * (0.3 + Math.random()), b.b.z + (Math.random() - 0.5) * 0.8, 0, 0, 0, 0.12, 0.26);
  }
}
export function resetBolts() { for (const b of bolts) { b.t = BOLT_T; b.from = b.to = null; for (const m of [...b.glow, ...b.core]) m.visible = false; } }
// registro dei sistemi (core/systems.js): aggiornamento e pulizia a ogni nuova partita
system({name: 'bolts', phase: 'fx', order: 220, update: updateBolts, reset: resetBolts});
