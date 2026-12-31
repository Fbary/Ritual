// Ritual — fuoco (e gelo, stessa grammatica): fiammelle (cubetti pieni, non additivi: sulla sabbia chiara sbiancherebbero; salgono, rimpiccioliscono e passano dal giallo al rosso),
// lo splash della bruciatura e la Flame Storm (la scia dei colpi infusi sta in fx/swingTrail.js).
import {game} from '../core/game.js';
import {R} from '../core.js';
import {scene} from '../render/world.js';
import {fxPool, ghost} from './instanced.js';
import {shake} from '../core/juice.js';
import {system} from '../core/systems.js';
import {enemies} from '../entities/enemies/pool.js';
import {strikeLight} from './glow.js';
// due tavolozze di particelle: fuoco (cubetti che salgono e passano dal giallo al rosso) e gelo (nuvolette azzurre,
// sfere sfaccettate che salgono appena e restano più a lungo grandi). Stesso sistema, pool separati per forma.
const PALS = {
  fire: {geo: 'box', cols: [0xffd23a, 0xff6a14, 0xa8200c].map(c => new THREE.Color(c)), rise: 2, shrink: 0.8, vy: 2},
  frost: {geo: 'ico', base: [0.6, 0.6, 0.6], cols: [0xf4fbff, 0xbfe6ff, 0x8ccbf0].map(c => new THREE.Color(c)), rise: 0.3, shrink: 0.35, vy: 0.5},
  // tuono: schegge sottili giallo pallido che lampeggiano (non cubetti che salgono: non si confondono con le fiamme)
  // spirito del mercante: nuvolette viola che salgono piano
  spirit: {geo: 'ico', base: [0.6, 0.6, 0.6], cols: [0xeadcff, 0xa979e6, 0x5a2e8a].map(c => new THREE.Color(c)), rise: 0.8, shrink: 0.4, vy: 0.8},
  // aura e coda dello spirito: cubetti viola saturi, piccoli
  wisp: {geo: 'box', cols: [0xcfa6ff, 0x9a5ad8, 0x4a2278].map(c => new THREE.Color(c)), rise: 0.3, shrink: 0.7, vy: 0.3},
  // Strength Potion: bagliori argentei attorno al player
  steel: {geo: 'box', cols: [0xffffff, 0xe4e0ee, 0xa49eb8].map(c => new THREE.Color(c)), rise: 0.7, shrink: 0.75, vy: 0.7, flick: true},
  // Sorcerer: cubetti bianchi e rossi (scia della sfera, teletrasporto, bolla che scoppia o si riforma)
  // scia della sfera del Sorcerer: bianco → rosso, quasi non sale
  orbTrail: {geo: 'box', cols: [0xffffff, 0xff9a8a, 0xd8202a].map(c => new THREE.Color(c)), rise: 0.15, shrink: 0.85, vy: 0},
  arcane: {geo: 'box', cols: [0xffffff, 0xffd2c8, 0xe0262a].map(c => new THREE.Color(c)), rise: 1, shrink: 0.7, vy: 0.8},
  // scintille della scia della spada: lilla, quasi non salgono
  glint: {geo: 'ico', base: [0.6, 0.6, 0.6], cols: [0xffffff, 0xe6dcff, 0xa98af5].map(c => new THREE.Color(c)), rise: 0.3, shrink: 0.6, vy: 0.3},
  // polvere: sbuffi schiacciati color pietra che si allargano e rallentano salendo (fx/dust.js)
  dust: {geo: 'ico', base: [1, 0.65, 1], cols: [0xe3d6bd, 0xd2c3a6, 0xc0b092].map(c => new THREE.Color(c)), rise: -0.9, shrink: -1.3, vy: 0.5},
  spark: {geo: 'box', base: [0.28, 0.28, 1.8], cols: [0xffffff, 0xfff4a0, 0xe8d458].map(c => new THREE.Color(c)), rise: 0, shrink: 0.6, vy: 0.4, flick: true},
};
const flames = [];
// una particella della tavolozza pal: (x, y, z) posizione, (vx, vy, vz) velocità, life durata, s dimensione, alpha opacità (massimo 1)
export function emitPuff(pal, x, y, z, vx = 0, vy = 2.5, vz = 0, life = 0.4, s = 0.28, alpha = 1) {
  const P = PALS[pal];
  let k = flames.find(f => f.life <= 0 && f.pal === pal);
  if (!k) {
    k = {m: ghost(fxPool, P.geo, P.base), v: new THREE.Vector3(), life: 0, pal};   // particella istanziata (fx/instanced.js)
    flames.push(k);
  }
  k.m.position.set(x, y, z); k.v.set(vx, vy, vz); k.life = k.max = life * (0.75 + Math.random() * 0.5); k.s = s * (0.7 + Math.random() * 0.6);
  k.m.rotation.set(Math.random() * 3, Math.random() * 3, 0); k.m.visible = true; k.m.userData.pal = pal;   // pal: per i test
  k.a = Math.min(1, alpha);
  k.m.scale.setScalar(k.s); k.m.material.color.copy(P.cols[0]); k.m.material.opacity = k.a;   // già del suo colore dal primo frame (una nuova parte bianca)
}
export const emitFlame = (...a) => emitPuff('fire', ...a);
export const emitFrost = (...a) => emitPuff('frost', ...a);
export const emitSpark = (...a) => emitPuff('spark', ...a);
export function updateFlames(dt) {
  for (const k of flames) {
    if (k.life <= 0) continue;
    k.life -= dt;
    if (k.life <= 0) { k.m.visible = false; continue; }
    const P = PALS[k.pal], [A, B, C] = P.cols;
    const u = 1 - k.life / k.max;   // 0 → 1
    k.v.x *= 1 - 3 * dt; k.v.z *= 1 - 3 * dt; k.v.y += P.rise * dt;   // il fuoco sale, il gelo quasi fermo
    k.m.position.addScaledVector(k.v, dt);
    k.m.scale.setScalar(k.s * (1 - u * P.shrink));
    k.m.material.color.copy(u < 0.4 ? A : B).lerp(u < 0.4 ? B : C, u < 0.4 ? u / 0.4 : (u - 0.4) / 0.6);
    k.m.material.opacity = (1 - u * u * u) * (P.flick && Math.random() < 0.3 ? 0.15 : 1) * k.a;
    k.m.rotation.y += dt * 4;
  }
  updateNovas(dt);
}
// splash di fuoco: la bruciatura che esplode in un colpo
export function fireSplash(x, z, h = 1.4) {
  for (let i = 0; i < 26; i++) {
    const a = Math.random() * Math.PI * 2, sp = 2 + Math.random() * 5;
    emitFlame(x + Math.sin(a) * 0.3, 0.3 + Math.random() * h, z + Math.cos(a) * 0.3, Math.sin(a) * sp, 1.5 + Math.random() * 4, Math.cos(a) * sp, 0.55, 0.5);
  }
  strikeLight.color.setHex(0xff8a30); strikeLight.position.set(x, 1.8, z); strikeLight.intensity = Math.max(strikeLight.intensity, 1.2);
}

// ---------- onda di fuoco ----------
// Livello 5 di Infuse Flame: l'esplosione della bruciatura si allarga in un anello di fuoco fino al raggio del danno (BURN_SPLASH_R):
// una parete bassa che corre verso l'esterno, un disco rovente a terra col bordo acceso e fiamme lungo il fronte.
const NOVA_T = 0.7, NOVA_GROW = 0.2, NOVA_H = 1.4;
const novaWallSh = {
  vertexShader: 'varying float vY; void main(){ vY = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform float opacity; varying float vY;
    void main(){ vec3 c = mix(vec3(1.0, 0.8, 0.25), vec3(0.85, 0.16, 0.04), vY); gl_FragColor = vec4(c, opacity * (1.0 - vY)); }`,
};
const novaFloorSh = {
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform float opacity; varying vec2 vUv;
    void main(){ float r = length(vUv - 0.5) * 2.0; if (r > 1.0) discard;
      float edge = smoothstep(0.72, 0.97, r) * (1.0 - smoothstep(0.97, 1.0, r));
      vec3 c = mix(vec3(0.8, 0.2, 0.04), vec3(1.0, 0.78, 0.25), edge);
      gl_FragColor = vec4(c, opacity * (0.32 + 0.68 * edge)); }`,
};
const novas = [];
function makeNova() {
  const mat = sh => new THREE.ShaderMaterial({uniforms: {opacity: {value: 0}}, ...sh, transparent: true, depthWrite: false, side: THREE.DoubleSide});
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, NOVA_H, 48, 1, true), mat(novaWallSh));
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat(novaFloorSh));
  floor.rotation.x = -Math.PI / 2; floor.renderOrder = 1;
  const g = new THREE.Group(); g.add(wall, floor); wall.position.y = NOVA_H / 2; floor.position.y = 0.05;
  g.visible = false; scene.add(g);
  return {g, wall, floor, t: -1, r: 1};
}
export function fireNova(x, z, r) {
  let n = novas.find(n => n.t < 0);
  if (!n) { n = makeNova(); novas.push(n); }
  n.t = 0; n.r = r; n.g.position.set(x, 0, z); n.g.visible = true; n.g.userData.fireNova = r;   // (per i test)
  strikeLight.color.setHex(0xff7a20); strikeLight.position.set(x, 2.2, z); strikeLight.intensity = Math.max(strikeLight.intensity, 1.6);
}
function updateNovas(dt) {
  for (const n of novas) {
    if (n.t < 0) continue;
    n.t += dt;
    if (n.t >= NOVA_T) { n.t = -1; n.g.visible = false; continue; }
    const u = Math.min(1, n.t / NOVA_GROW), k = 1 - (1 - u) * (1 - u), r = n.r * (0.15 + 0.85 * k);
    n.wall.scale.set(r, 0.5 + 0.5 * (1 - k * 0.4), r); n.wall.position.y = NOVA_H / 2 * n.wall.scale.y;
    n.floor.scale.set(r, r, 1);
    const f = n.t < NOVA_GROW ? 1 : 1 - (n.t - NOVA_GROW) / (NOVA_T - NOVA_GROW);
    n.wall.material.uniforms.opacity.value = 0.9 * f * f;
    n.floor.material.uniforms.opacity.value = 0.85 * f;
    if (n.t < NOVA_GROW + 0.05) for (let i = 0; i < 260 * dt; i++) {   // fiamme sul fronte che corre
      const a = Math.random() * Math.PI * 2, x = n.g.position.x + Math.sin(a) * r, z = n.g.position.z + Math.cos(a) * r;
      emitFlame(x, 0.2 + Math.random() * 0.6, z, Math.sin(a) * 3, 2 + Math.random() * 3, Math.cos(a) * 3, 0.45, 0.42);
    }
  }
}

// ---------- Flame Storm ----------
// Un cilindro di fuoco nasce al centro dell'arena e si allarga in fretta fino al bordo: chi tocca, brucia (onHit).
// La parete è un cilindro aperto: piena e calda in basso, sfuma verso l'alto.
const STORM_T = 0.9, STORM_H = 3.4;
const stormMat = new THREE.ShaderMaterial({
  uniforms: {opacity: {value: 0}},
  vertexShader: 'varying float vY; void main(){ vY = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform float opacity; varying float vY;
    void main(){ vec3 c = mix(vec3(1.0, 0.72, 0.18), vec3(0.75, 0.12, 0.03), vY); gl_FragColor = vec4(c, opacity * 0.85 * (1.0 - vY)); }`,
  transparent: true, depthWrite: false, side: THREE.DoubleSide,   // niente additivo: sulla sabbia sbianca
});
const stormWall = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, STORM_H, 64, 1, true), stormMat);
stormWall.position.y = STORM_H / 2; stormWall.visible = false; scene.add(stormWall);
const storm = {t: -1, hit: new Set(), onHit: null};
export function flameStorm(onHit) {
  storm.t = 0; storm.hit.clear(); storm.onHit = onHit; stormWall.visible = true;
  game.screenFx.flash('radial-gradient(ellipse at center,rgba(255,170,60,.18) 25%,rgba(230,70,20,.6) 100%)');
  shake(0.3);
}
export function updateFlameStorm(dt) {
  if (storm.t < 0) return;
  storm.t += dt;
  const u = Math.min(1, storm.t / STORM_T), r = 0.5 + (R + 1.5) * (1 - (1 - u) * (1 - u));
  stormWall.scale.set(r, 1, r);
  stormMat.uniforms.opacity.value = u < 0.85 ? 1 : (1 - u) / 0.15;
  // fiamme lungo la base del cilindro
  const n = Math.round(10 + r * 1.5);
  for (let i = 0; i < n * dt * 30; i++) {
    const a = Math.random() * Math.PI * 2;
    emitFlame(Math.sin(a) * r, 0.3 + Math.random() * 0.8, Math.cos(a) * r, Math.sin(a) * 3, 2 + Math.random() * 3, Math.cos(a) * 3, 0.45, 0.5);
  }
  for (const e of enemies) {
    if (!e.active || e.st !== 'ground' || storm.hit.has(e) || Math.hypot(e.pos.x, e.pos.z) > r + e.reach) continue;
    storm.hit.add(e); storm.onHit?.(e);
  }
  if (u >= 1) { storm.t = -1; stormWall.visible = false; }
}
export function resetFire() {
  for (const k of flames) { k.life = 0; k.m.visible = false; }
  storm.t = -1; stormWall.visible = false;
  for (const n of novas) { n.t = -1; n.g.visible = false; }
}
// registro dei sistemi (core/systems.js): aggiornamento e pulizia a ogni nuova partita
system({name: 'flames', phase: 'fx', order: 190, update: updateFlames, reset: resetFire});
system({name: 'flameStorm', phase: 'fx', order: 200, update: updateFlameStorm});   // (la pulisce resetFire)
