// Ritual — sangue della morte del player ("molto brutale", scelto fra le preview): all'impatto una chiazza a lobi e tanti
// schizzi a goccia (più lunghi e numerosi nel verso della spinta), una strisciata lungo la scivolata, e dove il corpo si
// ferma una pozza che si allarga lentamente con rivoli che colano; tagliato all'anca, una pozza anche sotto le gambe rimaste.
// Tutto resta a terra fino alla nuova partita (clearDeathBlood).
import {scene} from '../render/world.js';
import {emitBlood} from './blood.js';
import {tops} from './gore.js';
import {system} from '../core/systems.js';

const SPLATS = 26, SPLAT_FWD = 0.55, IMPACT_R = 0.85, IMPACT_LOBES = 5;   // schizzi all'impatto, quota nel verso della spinta, chiazza d'impatto
const POOL_R = 1.4, POOL_LOBES = 7, POOL_RILLS = 9, POOL_GROW = 2.2;         // pozza sotto il busto: raggio, lobi, rivoli, secondi per allargarsi
const LEGS_POOL_R = 0.75, LEGS_POOL_T = 0.8;                                 // pozza sotto le gambe tagliate, dopo che sono crollate
const TRAIL_STEP = 0.18, REST_V = 0.4;                                       // strisciata: un pezzo ogni TRAIL_STEP m; ferma sotto REST_V
const Y0 = 0.017, Y_MAX = 0.03;                                              // quote dei pezzi (ognuno appena sopra il precedente)

const mats = [0x9e0f16, 0x86101a, 0x6e0a12].map(c => new THREE.MeshBasicMaterial({color: c, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2}));
// macchia irregolare: poligono dai raggi casuali
function blob(r0, jag, n = 13) {
  const s = new THREE.Shape();
  for (let k = 0; k <= n; k++) { const a = k / n * Math.PI * 2, r = r0 * (1 - jag / 2 + Math.random() * jag); k ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
  return new THREE.ShapeGeometry(s);
}
// goccia a lacrima: testa tonda, coda appuntita lunga L raggi verso -y locale
function drop(r, L) {
  const s = new THREE.Shape(), n = 10; s.moveTo(0, -r * (1 + L));
  for (let k = 1; k < n; k++) { const a = -Math.PI / 2 + k / n * Math.PI * 2, rr = r * (0.8 + Math.random() * 0.35); s.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
  return new THREE.ShapeGeometry(s);
}
// chiazza a lobi: più blob sovrapposti in un'unica geometria
function lobes(r, n) {
  const pos = [];
  for (let i = 0; i < n; i++) {
    const a = Math.random() * 6.28, d = i ? r * (0.3 + Math.random() * 0.45) : 0;
    const g = blob(r * (i ? 0.45 + Math.random() * 0.3 : 0.75), 0.45, 12).toNonIndexed(); g.translate(Math.cos(a) * d, Math.sin(a) * d, 0);
    pos.push(...g.attributes.position.array); g.dispose();
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); return g;
}

const pieces = [], grow = [];
let y = Y0;
// rot: verso (sin rot, cos rot) dell'asse y locale del pezzo, steso sul pavimento
function put(geo, mat, x, z, rot = Math.random() * 6, sx = 1, sz = 1) {
  const o = new THREE.Mesh(geo, mat); o.rotation.order = 'YXZ'; o.rotation.set(-Math.PI / 2, rot, 0);
  y = Math.min(y + 0.0004, Y_MAX); o.position.set(x, y, z); o.scale.set(sx, sz, 1); o.renderOrder = 2;
  scene.add(o); pieces.push(o); return o;
}
// il pezzo si allarga da zero in dur secondi, dopo delay
function spread(o, delay, dur) { grow.push({o, sx: o.scale.x, sy: o.scale.y, t: -delay, d: dur}); o.scale.set(0.01, 0.01, 1); }

function impact(x, z, kx, kz) {
  const a0 = Math.atan2(kx, kz);
  for (let i = 0; i < SPLATS; i++) {
    const fwd = Math.random() < SPLAT_FWD, a = a0 + (fwd ? (Math.random() - 0.5) * 1.4 : Math.random() * Math.PI * 2);
    const r = fwd ? 0.6 + Math.random() * 3.6 : 0.5 + Math.random() * 1.4;
    const s = Math.random() < 0.3 ? 0.22 + Math.random() * 0.22 : 0.06 + Math.random() * 0.12;
    const L = fwd ? 1.6 + Math.random() * 1.6 : 1 + Math.random() * 0.6;   // la coda punta lontano dal corpo
    spread(put(drop(s, L), mats[Math.random() < 0.6 ? 0 : 1], x + Math.sin(a) * r, z + Math.cos(a) * r, a + Math.PI), r * 0.05, 0.12);
  }
  spread(put(lobes(IMPACT_R, IMPACT_LOBES), mats[0], x, z), 0, 0.15);
  emitBlood(x, 0.3, z, kx, kz, 30); emitBlood(x, 0.3, z, -kx, -kz, 12);
}
function pool(x, z, r, delay) {
  // bordo a lobi, cuore più scuro, rivoli che colano verso l'esterno
  spread(put(lobes(r, POOL_LOBES), mats[1], x, z), delay, POOL_GROW);
  spread(put(lobes(r * 0.6, 4), mats[2], x + (Math.random() - 0.5) * 0.2, z + (Math.random() - 0.5) * 0.2), delay + 0.3, POOL_GROW);
  for (let i = 0; i < POOL_RILLS; i++) {
    const a = Math.random() * 6.28, d = r * (0.75 + Math.random() * 0.35);
    spread(put(drop(0.08 + Math.random() * 0.1, 1.5 + Math.random() * 2), mats[1], x + Math.cos(a) * d, z + Math.sin(a) * d, Math.PI / 2 - a + Math.PI), delay + 0.5 + Math.random() * 0.8, 1.2);
  }
}

// stato della morte in corso
const D = {st: 'off', last: new THREE.Vector3(), legs: null, legsPool: false};
const _v = new THREE.Vector3();
export function startDeathBlood() { D.st = 'wait'; D.legs = null; D.legsPool = false; }
// da playerStates.js, a ogni fotogramma da morto (dopo l'impatto col pavimento)
export function deathBloodStep(P) {
  if (D.st === 'off') return;
  if (P.cut && !D.legs) D.legs = tops.find(t => t.on && t.crumple) || null;
  if (D.legs && !D.legsPool && D.legs.t > LEGS_POOL_T) { D.legsPool = true; pool(D.legs.w.position.x, D.legs.w.position.z, LEGS_POOL_R, 0); }
  if (D.st === 'wait' && P.landed > 0) {
    const vl = Math.hypot(P.vel.x, P.vel.z) || 1;
    impact(P.pos.x, P.pos.z, P.vel.x / vl, P.vel.z / vl); D.last.copy(P.pos); D.st = 'slide';
  }
  if (D.st !== 'slide') return;
  const d = Math.hypot(P.pos.x - D.last.x, P.pos.z - D.last.z);
  if (d > TRAIL_STEP) {   // strisciata: pezzi allungati dietro al corpo che scivola
    const a = Math.atan2(P.pos.x - D.last.x, P.pos.z - D.last.z);
    put(blob(0.23, 0.5, 10), mats[Math.random() < 0.5 ? 0 : 1], (P.pos.x + D.last.x) / 2 - Math.sin(a) * 0.4, (P.pos.z + D.last.z) / 2 - Math.cos(a) * 0.4, a, 1 + Math.random() * 0.6, 1.8 + Math.random());
    D.last.copy(P.pos);
  }
  if (Math.hypot(P.vel.x, P.vel.z) < REST_V && P.pos.y <= 0) {
    D.st = 'rest';   // pozza sotto il busto (o sotto il taglio, se diviso all'anca)
    P.m.body.updateMatrixWorld(true); P.m.body.localToWorld(_v.set(0, P.cut ? 0.84 : 1.05, 0));
    pool(_v.x, _v.z, POOL_R, 0.05);
    emitBlood(_v.x, 0.3, _v.z, 0, 0, 12);
  }
}
// da main.js in tempo reale (anche durante hitstop e rallentatore): le macchie si allargano
export function updateDeathBlood(dt) {
  for (let i = grow.length - 1; i >= 0; i--) {
    const g = grow[i]; g.t += dt;
    const k = Math.max(0.01, Math.min(1, g.t / g.d)), e = 1 - Math.pow(1 - k, 3);
    g.o.scale.set(g.sx * e, g.sy * e, 1);
    if (k >= 1) grow.splice(i, 1);
  }
}
export function clearDeathBlood() {
  for (const o of pieces) { scene.remove(o); o.geometry.dispose(); }
  pieces.length = grow.length = 0; y = Y0; D.st = 'off';
}
export const deathBloodPieces = () => pieces;   // per i test
// registro dei sistemi (core/systems.js): aggiornamento e pulizia a ogni nuova partita
system({name: 'deathBlood', phase: 'realtime', update: updateDeathBlood, reset: clearDeathBlood});
