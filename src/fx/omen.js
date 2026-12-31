// Ritual — presagio del mercante: scelta la sua scheda il mondo entra subito in "stato merchant" e ci resta finché lui non se ne va.
// La coltre di nuvole e la nebbia virano al viola, lampi viola corrono tra le nuvole attorno al pilastro.
// I lampi restano laggiù tra le nuvole, mai sull'arena e senza lampi a schermo: il fulmine azzurro a terra resta l'annuncio dei nemici.
import {R} from '../core.js';
import {CLOUD_TOP, cloudMats, scene} from '../render/world.js';
import {camera} from '../render/camera.js';
import {system} from '../core/systems.js';

const FADE_IN = 1.2, FADE_OUT = 1.6;            // s: viraggio al viola (alla scelta) e ritorno al grigio (quando se ne va)
const OMEN_COLS = [0xa596c4, 0x7c6aa6, 0x564680]; // nuvole: superficie, corpo, pancia (stesso ordine dei sotto-strati)
const FOG_BASE = new THREE.Color(0x8b959b), FOG_OMEN = new THREE.Color(0x8c7eab);
const EVERY = [0.6, 1.8];                       // s tra un lampo e l'altro
const BOLT_T = 0.34, RELAY = 0.07;              // durata di un lampo e ogni quanto cambia lo zigzag
const MIN_DIST = R + 10;                         // mai sotto l'arena: solo oltre il bordo
const LEN = [16, 34];                           // lunghezza del lampo, steso sulla coltre
const SEGS = 9, POOL = 3;

cloudMats.forEach((m, i) => { m.userData.omen = new THREE.Color(OMEN_COLS[i]); });
const flash = new THREE.PointLight(0xb48aff, 0, 70); scene.add(flash);   // il lampo illumina le nuvole attorno
const UNIT = new THREE.BoxGeometry(1, 1, 1);
const bolts = Array.from({length: POOL}, () => {
  const layer = (color, opacity) => {
    const mat = new THREE.MeshBasicMaterial({color, transparent: true, opacity, depthWrite: false, fog: false});
    return Array.from({length: SEGS * 2}, () => { const m = new THREE.Mesh(UNIT, mat); m.visible = false; scene.add(m); return m; });
  };
  return {glow: layer(0xa070ff, 0.5), core: layer(0xf2eaff, 1), t: BOLT_T, k: 0, a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3()};
});

let target = 0, k = 0, nextT = 0;
export const omenLevel = () => k;
export const omenOn = () => target === 1;

function apply() {
  const e = k * k * (3 - 2 * k);
  for (const m of cloudMats) m.color.copy(m.userData.base).lerp(m.userData.omen, e);
  scene.fog.color.copy(FOG_BASE).lerp(FOG_OMEN, e);
}
export function setOmen(on) { target = on ? 1 : 0; if (on) nextT = 0.4; }
export function resetOmen() {
  target = k = 0; apply(); flash.intensity = 0;
  for (const b of bolts) { b.t = BOLT_T; for (const m of [...b.glow, ...b.core]) m.visible = false; }
}

// zigzag da p0 a p1 sui segmenti [from, from + SEGS) del lampo
const ray = new THREE.Ray();
const pts = Array.from({length: SEGS + 1}, () => new THREE.Vector3()), tmp = new THREE.Vector3();
function zig(b, p0, p1, from, w) {
  const dx = p1.x - p0.x, dz = p1.z - p0.z, len = Math.hypot(dx, dz) || 1, px = -dz / len, pz = dx / len;
  for (let i = 0; i <= SEGS; i++) {
    const j = i === 0 || i === SEGS ? 0 : (Math.random() * 2 - 1) * len * 0.09;
    pts[i].lerpVectors(p0, p1, i / SEGS); pts[i].x += px * j; pts[i].z += pz * j; pts[i].y += Math.random() * 1.5;
  }
  for (let i = 0; i < SEGS; i++) {
    const q0 = pts[i], q1 = pts[i + 1], l = q0.distanceTo(q1);
    for (const [m, s] of [[b.glow[from + i], 1.8 * w], [b.core[from + i], 0.55 * w]]) {
      m.position.copy(tmp.addVectors(q0, q1).multiplyScalar(0.5)); m.lookAt(q1); m.scale.set(s, s, l); m.visible = true;
    }
  }
}
function lay(b) { zig(b, b.a, b.b, 0, 1); tmp.lerpVectors(b.a, b.b, 0.45); zig(b, tmp.clone(), b.c, SEGS, 0.6); }   // ramo dal mezzo
function strikeSky() {
  const b = bolts.find(x => x.t >= BOLT_T);
  if (!b) return;
  // un punto della coltre che si vede: dallo schermo (verso i bordi, dove l'arena non copre le nuvole) giù fino alla coltre
  const y = CLOUD_TOP + 3;
  let cx = 0, cz = 0, ok = false;
  for (let i = 0; i < 12 && !ok; i++) {
    const sx = (Math.random() < 0.5 ? -1 : 1) * (0.55 + Math.random() * 0.45), sy = Math.random() * 2 - 1;
    ray.origin.setFromMatrixPosition(camera.matrixWorld);
    ray.direction.set(sx, sy, 0.5).unproject(camera).sub(ray.origin).normalize();
    if (ray.direction.y >= -0.01) continue;
    const u = (y - ray.origin.y) / ray.direction.y;
    cx = ray.origin.x + ray.direction.x * u; cz = ray.origin.z + ray.direction.z * u;
    ok = Math.hypot(cx, cz) > MIN_DIST;
  }
  if (!ok) return;
  const ang = Math.atan2(cx, cz);
  const len = LEN[0] + Math.random() * (LEN[1] - LEN[0]), dir = ang + Math.PI / 2 + (Math.random() - 0.5) * 1.2;
  b.a.set(cx - Math.sin(dir) * len / 2, y, cz - Math.cos(dir) * len / 2);
  b.b.set(cx + Math.sin(dir) * len / 2, y, cz + Math.cos(dir) * len / 2);
  const br = dir + (Math.random() < 0.5 ? 0.7 : -0.7);
  b.c.set(cx + Math.sin(br) * len * 0.4, y, cz + Math.cos(br) * len * 0.4);
  b.t = 0; b.k = RELAY; lay(b);
  flash.position.set(cx, y + 8, cz); flash.intensity = 2.2;
}

export function updateOmen(dt) {
  if (k !== target) { k = target > k ? Math.min(1, k + dt / FADE_IN) : Math.max(0, k - dt / FADE_OUT); apply(); }
  if (target && k > 0.5 && (nextT -= dt) <= 0) { strikeSky(); nextT = EVERY[0] + Math.random() * (EVERY[1] - EVERY[0]); }
  flash.intensity = Math.max(0, flash.intensity - dt * 9);
  for (const b of bolts) {
    if (b.t >= BOLT_T) continue;
    b.t += dt;
    if (b.t >= BOLT_T) { for (const m of [...b.glow, ...b.core]) m.visible = false; continue; }
    if ((b.k -= dt) <= 0) { b.k = RELAY; lay(b); }
    const u = b.t / BOLT_T, f = (u < 0.5 ? 1 : (1 - u) / 0.5) * (Math.random() < 0.25 ? 0.4 : 1);   // tremola e si spegne
    b.glow[0].material.opacity = 0.5 * f; b.core[0].material.opacity = f;
  }
}
// registro dei sistemi (core/systems.js): aggiornamento e pulizia a ogni nuova partita
system({name: 'omen', phase: 'ui', order: 10, update: updateOmen});   // (lo spegne il mercante: resetOmen)
