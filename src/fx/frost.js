// Ritual — effetti del gelo (favor Infuse Ice): cristalli di ghiaccio che spuntano dal suolo e si frantumano,
// e sul fendente della spada la scia gelida (fx/swingTrail.js) con i cristalli che spuntano al suo passaggio.
import {game} from '../core/game.js';
import {scene} from '../render/world.js';
import {bakeNode} from '../render/bake.js';
import {emitPuff} from './fire.js';
import {iceBit} from '../combat/status/Frozen.js';
import {reachT, swingTrail} from './swingTrail.js';
import {infuseFx} from './infuseFx.js';
import {system} from '../core/systems.js';

// ---------- cristalli ----------
// un cristallo: prisma esagonale con la punta (sfaccettato), mezzo sotto terra. Un ciuffo: uno grande inclinato in fuori e due piccoli ai lati.
const shardGeo = new THREE.LatheGeometry([[0, -0.2], [0.13, -0.08], [0.14, 0.42], [0, 0.72]].map(([x, y]) => new THREE.Vector2(x, y)), 6);
const crystalMat = new THREE.MeshLambertMaterial({color: 0xd6f2ff, emissive: 0x2f6890, flatShading: true, transparent: true, opacity: 0.92});
const GROW_T = 0.07, HOLD_T = 0.5, BREAK_T = 0.08;
const crystals = [];
function makeCluster() {
  const g = new THREE.Group(); g.visible = false; scene.add(g);
  const tilt = new THREE.Group(); g.add(tilt);   // inclinato in fuori (rotation.x), orientato da g.rotation.y
  for (const [x, z, s, rx, rz] of [[0, 0, 1, 0, 0], [0.13, 0.06, 0.58, 0.25, -0.7], [-0.12, -0.05, 0.5, -0.3, 0.75]]) {
    const m = new THREE.Mesh(shardGeo, crystalMat);
    m.position.set(x, 0, z); m.scale.setScalar(s); m.rotation.set(rx, Math.random() * 2, rz);
    tilt.add(m);
  }
  bakeNode(tilt, {keep: [crystalMat]});   // i tre pezzi del ciuffo in una mesh sola (render/bake.js)
  return {g, tilt, t: 0, delay: 0, on: false, s: 1, bits: 4, F: null};
}
// un ciuffo di cristalli in (x, z) tra delay secondi, grande size, inclinato verso (ox, oz) (di solito via dal centro del colpo);
// dimensione, schegge e brina seguono il gradino dell'infusa di gelo (fx/infuseFx.js)
export function crystal(x, z, delay = 0, size = 1, ox = 0, oz = 1) {
  let c = crystals.find(k => !k.on);
  if (!c) { c = makeCluster(); crystals.push(c); }
  const F = c.F = infuseFx('frost');
  c.on = true; c.t = -delay; c.s = size * F.crystalSize * (0.85 + Math.random() * 0.3); c.bits = F.shards;
  c.g.position.set(x, 0, z); c.g.rotation.y = Math.atan2(ox, oz) + (Math.random() - 0.5) * 0.5;
  c.tilt.rotation.x = 0.3 + Math.random() * 0.25;
  c.g.visible = false;
}
function stepCrystal(c, dt) {
  c.t += dt;
  if (c.t < 0) return;
  const t = c.t;
  if (!c.g.visible) {   // spunta: un filo di brina dove esce
    c.g.visible = true;
    emitPuff('frost', c.g.position.x, 0.2, c.g.position.z, 0, 0.6, 0, 0.35 * c.F.life, 0.3 * c.s, c.F.alpha);
  }
  if (t < GROW_T) { const u = t / GROW_T, e = 1 - (1 - u) * (1 - u); c.g.scale.set(c.s * (0.5 + 0.5 * e), c.s * e * 1.15, c.s * (0.5 + 0.5 * e)); }
  else if (t < GROW_T + HOLD_T) c.g.scale.setScalar(c.s);
  else if (t < GROW_T + HOLD_T + BREAK_T) { const u = (t - GROW_T - HOLD_T) / BREAK_T; c.g.scale.set(c.s * (1 + 0.15 * u), c.s * (1 - u), c.s * (1 + 0.15 * u)); }
  else {   // si frantuma: schegge che saltano e un po' di brina
    const {x, z} = c.g.position;
    for (let i = 0; i < c.bits; i++) {
      const a = Math.random() * Math.PI * 2, v = 2 + Math.random() * 2.5;
      iceBit(x, 0.3 * c.s, z, Math.sin(a) * v, 3 + Math.random() * 3, Math.cos(a) * v, 0.45, 0.09 * c.s + 0.05, true);
    }
    emitPuff('frost', x, 0.35, z, 0, 0.5, 0, 0.4 * c.F.life, 0.35 * c.s, c.F.alpha);
    c.on = false; c.g.visible = false;
  }
}

// ---------- gelo sul fendente della spada ----------
// la scia a gradiente (fx/swingTrail.js) e i cristalli che spuntano quando il fronte li raggiunge:
// sul bordo esterno dell'area e, più piccoli, qualcuno dentro
export function frostSwing(p, r, half, mode = -1) {
  const s = swingTrail(p, r, half, mode, 'frost');
  const F = infuseFx('frost'), n = Math.max(3, Math.round(Math.max(5, Math.round(half * 2 / 0.2)) * F.crystals));
  const put = (th, rr, size) => {
    const a = p.yaw + th, ox = Math.sin(a), oz = Math.cos(a);
    crystal(p.pos.x + ox * rr * r, p.pos.z + oz * rr * r, reachT(s, th, rr), size, ox, oz);
  };
  for (let i = 0; i < n; i++) put((i / (n - 1) * 2 - 1) * half * 0.94 + (Math.random() - 0.5) * 0.06, 0.9 + Math.random() * 0.08, 0.9 + Math.random() * 0.3);
  for (let i = 0; i < Math.ceil(n / 3); i++) put((Math.random() * 2 - 1) * half * 0.8, 0.5 + Math.random() * 0.3, 0.5 + Math.random() * 0.2);
}

export function updateFrost(dt) {
  for (const c of crystals) if (c.on) stepCrystal(c, dt);
}
export function clearFrost() {
  for (const c of crystals) { c.on = false; c.g.visible = false; }
}
game.frostFx = {crystals, get trails() { return game.swingTrails.filter(t => t.pal === 'frost'); }};   // per i test
// cristalli sul bordo di un'area circolare (colpo a terra del martello, scosse): in fuori dal centro;
// con la scia (fx/swingTrail.js) spuntano quando il fronte che si allarga li raggiunge
export function crystalRing(cx, cz, r, n = 10, trail = null) {
  n = Math.max(4, Math.round(n * infuseFx('frost').crystals));
  const when = (rr, d) => trail ? reachT(trail, 0, rr / r) : d;
  const a0 = Math.random() * Math.PI * 2;
  for (let i = 0; i < n; i++) {
    const a = a0 + i / n * Math.PI * 2 + (Math.random() - 0.5) * 0.3, rr = r * (0.85 + Math.random() * 0.12), ox = Math.sin(a), oz = Math.cos(a);
    crystal(cx + ox * rr, cz + oz * rr, when(rr, Math.random() * 0.04), 0.9 + Math.random() * 0.35, ox, oz);
  }
  for (let i = 0; i < Math.ceil(n / 3); i++) {
    const a = Math.random() * Math.PI * 2, rr = r * (0.35 + Math.random() * 0.3), ox = Math.sin(a), oz = Math.cos(a);
    crystal(cx + ox * rr, cz + oz * rr, when(rr, 0.03 + Math.random() * 0.04), 0.55 + Math.random() * 0.2, ox, oz);
  }
}
// cristalli lungo i lati e sulla punta di un rettangolo davanti a p (affondo di lancia): spuntano dal player verso la punta
// (con la scia: quando il fronte li raggiunge)
export function crystalRect(p, len, w, trail = null) {
  const s = Math.sin(p.yaw), c = Math.cos(p.yaw), n = Math.max(2, Math.round(Math.max(3, Math.round(len / 1.1)) * infuseFx('frost').crystals));
  const at = (f, l, size, ox, oz) => crystal(p.pos.x + s * f + c * l, p.pos.z + c * f - s * l, trail ? reachT(trail, 0, f / len) : 0.08 * f / len, size, ox, oz);
  for (let i = 1; i <= n; i++) for (const side of [1, -1]) {
    const f = len * (0.2 + 0.8 * i / n) + (Math.random() - 0.5) * 0.3;
    at(f, side * w * (0.85 + Math.random() * 0.2), 0.7 + Math.random() * 0.25, c * side * 0.8 + s * 0.6, -s * side * 0.8 + c * 0.6);
  }
  at(len * 1.02, 0, 1.05, s, c);
}
// registro dei sistemi (core/systems.js): aggiornamento e pulizia a ogni nuova partita
system({name: 'frost', phase: 'fx', order: 170, update: updateFrost, reset: clearFrost});
