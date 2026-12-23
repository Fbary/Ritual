// Ritual — Bolt dello stato Thunder: una saetta a zigzag tra due nemici, bianca dentro e gialla attorno, per pochi frame.
// I punti intermedi si spostano a ogni frame (tremolio); alle due estremità qualche scheggia e un lampo di luce.
import {scene} from '../render/world.js';
import {strikeLight} from './lightning.js';
import {emitSpark} from './fire.js';
const SEGS = 14;           // segmenti della saetta
const BOLT_T = 0.16;       // durata (s)
const JITTER = 0.3, JITTER_K = 0.05;   // scarto laterale massimo dei punti intermedi: 0.3 m + 5% della lunghezza (salti fino a 18 m)
const UNIT = new THREE.BoxGeometry(1, 1, 1);
const bolts = [];
const chest = e => e.blob ? 0.6 : 1.3;
function makeBolt() {
  const layer = (color, opacity) => {
    const mat = new THREE.MeshBasicMaterial({color, transparent: true, opacity, depthWrite: false, fog: false});
    return Array.from({length: SEGS}, () => { const m = new THREE.Mesh(UNIT, mat); scene.add(m); return m; });
  };
  return {glow: layer(0xffe45a, 0.55), core: layer(0xffffff, 1), a: new THREE.Vector3(), b: new THREE.Vector3(), t: BOLT_T};
}
const pts = Array.from({length: SEGS + 1}, () => new THREE.Vector3());
const tmp = new THREE.Vector3();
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
  b.t = 0; b.a.set(from.pos.x, chest(from), from.pos.z); b.b.set(to.pos.x, chest(to), to.pos.z);
  lay(b);
  for (let i = 0; i < 6; i++) emitSpark(b.b.x, b.b.y, b.b.z, (Math.random() - 0.5) * 5, (Math.random() - 0.5) * 4, (Math.random() - 0.5) * 5, 0.18, 0.16);
  strikeLight.color.setHex(0xfff0b0); strikeLight.position.set(b.b.x, 2.5, b.b.z); strikeLight.intensity = Math.max(strikeLight.intensity, 1.4);
}
export function updateBolts(dt) {
  for (const b of bolts) {
    if (b.t >= BOLT_T) continue;
    b.t += dt;
    if (b.t >= BOLT_T) { for (const m of [...b.glow, ...b.core]) m.visible = false; continue; }
    lay(b);
    const k = 1 - b.t / BOLT_T;
    b.glow[0].material.opacity = 0.55 * k; b.core[0].material.opacity = Math.random() < 0.25 ? 0.3 : 1;
  }
}
export function resetBolts() { for (const b of bolts) { b.t = BOLT_T; for (const m of [...b.glow, ...b.core]) m.visible = false; } }
