// Ritual — rune del mercante: un'iscrizione di rune incise sull'anello più esterno dell'arena, lungo tutta la circonferenza.
// Spente sono solo incise (un tono più scuro dell'anello). Scelta la scheda del mercante pulsano lentamente di viola;
// quando lui compare coi pilastri restano accese fisse; quando se ne va (la campana) si spengono.
// Tempo reale (come il presagio, fx/omen.js): giro da main.js insieme a updateOmen.
import {R} from '../core.js';
import {game} from '../core/game.js';
import {gc, scene} from '../render/world.js';
import {system} from '../core/systems.js';

export const RUNE_N = 56;                          // rune sulla circonferenza (con un punto separatore tra l'una e l'altra)
const RAD = R - 0.6;                              // al centro dell'anello (da R - 1.2 a R)
const U = 0.22, W = 0.16;                         // lato della griglia del glifo (2 × 4 unità) e spessore del tratto
const PULSE = 2.2;                                // s: un respiro della pulsazione durante la chiamata
const OFF = new THREE.Color(gc(0x9c7448)), ON = new THREE.Color(0x5a3cb0), GLOW = new THREE.Color(0x4a30b4);   // spente: pietra (desaturata con il terreno, gc); accese: il viola pieno, mai desaturato
export const RUNE_COLORS = {OFF, ON, GLOW};   // (per i test)
// glifi: tratti nella griglia x 0..1.6, y 0..4 (y verso l'esterno dell'arena)
const S = [[0, 0], [0, 4]], S2 = [[1.6, 0], [1.6, 4]], M = [[0.8, 0], [0.8, 4]];
const GLYPHS = [
  [S, [[0, 4], [1.6, 3]], [[0, 2.8], [1.6, 1.8]]],
  [S, [[0, 4], [1.6, 2.8]], [[1.6, 2.8], [1.6, 0]]],
  [S, [[0, 3], [1.4, 2]], [[1.4, 2], [0, 1]]],
  [S, [[0, 4], [1.4, 3]], [[0, 3], [1.4, 2]]],
  [S, [[0, 4], [1.4, 3.2]], [[1.4, 3.2], [0, 2.2]], [[0, 2.2], [1.5, 0]]],
  [[[1.4, 4], [0, 2]], [[0, 2], [1.4, 0]]],
  [[[0, 4], [1.6, 0]], [[1.6, 4], [0, 0]]],
  [S, S2, [[0, 2.6], [1.6, 1.4]]],
  [M, [[0.8, 2.2], [0, 4]], [[0.8, 2.2], [1.6, 4]]],
  [M, [[0.8, 4], [0, 2.8]], [[0.8, 4], [1.6, 2.8]]],
  [[[0.8, 4], [0, 2]], [[0, 2], [0.8, 0]], [[0.8, 0], [1.6, 2]], [[1.6, 2], [0.8, 4]]],
  [S, S2, [[0, 4], [1.6, 0]], [[0, 0], [1.6, 4]]],
  [[[1.4, 4], [0.2, 2.6]], [[0.2, 2.6], [1.4, 1.4]], [[1.4, 1.4], [0.2, 0]]],
  [S, S2, [[0, 4], [1.6, 2.4]], [[1.6, 4], [0, 2.4]]],
];

// tutti i tratti in un'unica geometria piatta, appena sopra l'anello
const pos = [];
const quad = (a, b, c, d) => { for (const p of [a, b, c, a, c, d]) pos.push(p.x, 0.009, p.z); };
const V = (x, z) => new THREE.Vector3(x, 0, z);
for (let i = 0; i < RUNE_N; i++) {
  const ang = i / RUNE_N * Math.PI * 2;
  const out = V(Math.sin(ang), Math.cos(ang)), tan = V(Math.cos(ang), -Math.sin(ang));
  const at = (gx, gy) => out.clone().multiplyScalar(RAD + (gy - 2) * U).addScaledVector(tan, (gx - 0.8) * U);
  const seg = (p, q) => {   // un tratto da p a q (in coordinate del mondo), allungato di mezzo spessore per chiudere gli angoli
    const d = q.clone().sub(p).normalize(), n = V(-d.z, d.x).multiplyScalar(W / 2), e = d.multiplyScalar(W / 2);
    const a = p.clone().sub(e), b = q.clone().add(e);
    quad(a.clone().add(n), b.clone().add(n), b.clone().sub(n), a.clone().sub(n));
  };
  // ordine dei glifi rimescolato in modo fisso, così non si leggono ripetizioni vicine
  for (const [p, q] of GLYPHS[(i * 5 + (i >> 2)) % GLYPHS.length]) seg(at(p[0], p[1]), at(q[0], q[1]));
  // punto separatore a metà strada dalla runa successiva
  const a2 = (i + 0.5) / RUNE_N * Math.PI * 2, c = V(Math.sin(a2) * RAD, Math.cos(a2) * RAD), h = W * 0.75;
  quad(V(c.x - h, c.z - h), V(c.x - h, c.z + h), V(c.x + h, c.z + h), V(c.x + h, c.z - h));
}
const geo = new THREE.BufferGeometry();
geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
geo.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => i % 3 === 1 ? 1 : 0), 3));   // tutte verso l'alto
const mat = new THREE.MeshLambertMaterial({color: OFF.clone(), emissive: 0x000000, side: THREE.DoubleSide});
export const runes = new THREE.Mesh(geo, mat);
runes.receiveShadow = true; scene.add(runes);
// alone: una fascia viola additiva su tutto l'anello, che si accende con le rune
const haloMat = new THREE.MeshBasicMaterial({color: 0x6a3ed0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false});
const halo = new THREE.Mesh(new THREE.RingGeometry(R - 1.15, R - 0.05, 96, 1), haloMat);
halo.rotation.x = -Math.PI / 2; halo.position.y = 0.008; halo.visible = false; scene.add(halo);

let k = 0, t = 0;
export const runeLevel = () => k;
// 0 spente, pulsanti durante la chiamata, 1 fisse col mercante in arena (dalla sua comparsa finché non suona la campana)
function target() {
  const m = game.merchant;
  if (!m) return 0;
  if (m.phase === 'open' || (m.phase === 'arrive' && m.t > 0.45)) return 1;
  if (m.called && (m.phase === 'off' || m.phase === 'arrive')) return 0.2 + 0.55 * (0.5 - 0.5 * Math.cos(t / PULSE * Math.PI * 2));
  return 0;
}
function apply() {
  mat.color.copy(OFF).lerp(ON, k);
  mat.emissive.copy(GLOW).multiplyScalar(k);
  haloMat.opacity = 0.14 * k; halo.visible = k > 0.01;
}
export function updateRunes(dt) {
  const m = game.merchant, calling = m && m.called && m.phase === 'off';
  t = calling ? t + dt : 0;   // la pulsazione riparte da spenta a ogni chiamata
  const goal = target();
  k += (goal - k) * Math.min(1, dt * (goal > k ? 5 : 3));
  if (Math.abs(goal - k) < 1e-3) k = goal;
  apply();
}
export function resetRunes() { k = t = 0; apply(); }
// registro dei sistemi (core/systems.js): aggiornamento e pulizia a ogni nuova partita
system({name: 'runes', phase: 'ui', order: 20, update: updateRunes, reset: resetRunes});
