// Ritual — fuoco (e gelo, stessa grammatica): fiammelle (cubetti pieni, non additivi: sulla sabbia chiara sbiancherebbero; salgono, rimpiccioliscono e passano dal giallo al rosso),
// la scia di fiamme sul bordo esterno dei colpi infusi (favor Infuse Flame), lo splash della bruciatura e la Flame Storm.
import {game} from '../core/game.js';
import {R} from '../core.js';
import {scene} from '../render/world.js';
import {strikeLight} from './lightning.js';
import {enemies} from '../entities/enemies/registry.js';
// due tavolozze di particelle: fuoco (cubetti che salgono e passano dal giallo al rosso) e gelo (nuvolette azzurre,
// sfere sfaccettate che salgono appena e restano più a lungo grandi). Stesso sistema, pool separati per forma.
const PALS = {
  fire: {geo: new THREE.BoxGeometry(1, 1, 1), cols: [0xffd23a, 0xff6a14, 0xa8200c].map(c => new THREE.Color(c)), rise: 2, shrink: 0.8, vy: 2},
  frost: {geo: new THREE.IcosahedronGeometry(0.6, 0), cols: [0xf4fbff, 0xbfe6ff, 0x8ccbf0].map(c => new THREE.Color(c)), rise: 0.3, shrink: 0.35, vy: 0.5},
  // tuono: schegge sottili giallo pallido che lampeggiano (non cubetti che salgono: non si confondono con le fiamme)
  // spirito del mercante: nuvolette viola che salgono piano
  spirit: {geo: new THREE.IcosahedronGeometry(0.6, 0), cols: [0xeadcff, 0xa979e6, 0x5a2e8a].map(c => new THREE.Color(c)), rise: 0.8, shrink: 0.4, vy: 0.8},
  // aura e coda dello spirito: cubetti viola saturi, piccoli
  wisp: {geo: new THREE.BoxGeometry(1, 1, 1), cols: [0xcfa6ff, 0x9a5ad8, 0x4a2278].map(c => new THREE.Color(c)), rise: 0.3, shrink: 0.7, vy: 0.3},
  // Strength Potion: bagliori argentei attorno al player
  steel: {geo: new THREE.BoxGeometry(1, 1, 1), cols: [0xffffff, 0xe4e0ee, 0xa49eb8].map(c => new THREE.Color(c)), rise: 0.7, shrink: 0.75, vy: 0.7, flick: true},
  // Sorcerer: cubetti bianchi e rossi (scia della sfera, teletrasporto, bolla che scoppia o si riforma)
  // scia della sfera del Sorcerer: bianco → rosso, quasi non sale
  orbTrail: {geo: new THREE.BoxGeometry(1, 1, 1), cols: [0xffffff, 0xff9a8a, 0xd8202a].map(c => new THREE.Color(c)), rise: 0.15, shrink: 0.85, vy: 0},
  arcane: {geo: new THREE.BoxGeometry(1, 1, 1), cols: [0xffffff, 0xffd2c8, 0xe0262a].map(c => new THREE.Color(c)), rise: 1, shrink: 0.7, vy: 0.8},
  spark: {geo: new THREE.BoxGeometry(0.28, 0.28, 1.8), cols: [0xffffff, 0xfff4a0, 0xe8d458].map(c => new THREE.Color(c)), rise: 0, shrink: 0.6, vy: 0.4, flick: true},
};
const flames = [];
// una particella della tavolozza pal: (x, y, z) posizione, (vx, vy, vz) velocità, life durata, s dimensione
export function emitPuff(pal, x, y, z, vx = 0, vy = 2.5, vz = 0, life = 0.4, s = 0.28) {
  const P = PALS[pal];
  let k = flames.find(f => f.life <= 0 && f.pal === pal);
  if (!k) {
    k = {m: new THREE.Mesh(P.geo, new THREE.MeshBasicMaterial({transparent: true, depthWrite: false, fog: false})), v: new THREE.Vector3(), life: 0, pal};
    scene.add(k.m); flames.push(k);
  }
  k.m.position.set(x, y, z); k.v.set(vx, vy, vz); k.life = k.max = life * (0.75 + Math.random() * 0.5); k.s = s * (0.7 + Math.random() * 0.6);
  k.m.rotation.set(Math.random() * 3, Math.random() * 3, 0); k.m.visible = true;
  k.m.scale.setScalar(k.s); k.m.material.color.copy(P.cols[0]); k.m.material.opacity = 1;   // già del suo colore dal primo frame (una nuova parte bianca)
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
    k.m.material.opacity = (1 - u * u * u) * (P.flick && Math.random() < 0.3 ? 0.15 : 1);
    k.m.rotation.y += dt * 4;
  }
}
// particelle (fuoco o gelo) sul bordo esterno di un arco davanti a (x, z) verso yaw: raggio r, semiapertura half
export function flameArc(x, z, yaw, r, half, n = 14, pal = 'fire') {
  const vy = PALS[pal].vy;
  for (let i = 0; i < n; i++) {
    const a = yaw + (i / (n - 1) - 0.5) * 2 * half, rr = r * (0.88 + Math.random() * 0.12);
    const ox = Math.sin(a), oz = Math.cos(a);
    emitPuff(pal, x + ox * rr, 0.25 + Math.random() * 0.3, z + oz * rr, ox * 1.5, vy * (1 + Math.random()), oz * 1.5, 0.45, 0.46);
  }
}
// particelle sul contorno di un rettangolo davanti a p (affondo, ariete): lunghezza len, mezza larghezza w
export function flameRect(p, len, w, n = 16, pal = 'fire') {
  const s = Math.sin(p.yaw), c = Math.cos(p.yaw), vy = PALS[pal].vy;
  for (let i = 0; i < n; i++) {
    let f, l;   // f: avanti, l: di lato
    const t = i / n;
    if (t < 0.6) { f = len * (0.25 + 0.75 * (t / 0.6)); l = (i % 2 ? 1 : -1) * w; }   // i due lati
    else { f = len; l = ((t - 0.6) / 0.4 * 2 - 1) * w; }                            // la punta
    const x = p.pos.x + s * f + c * l, z = p.pos.z + c * f - s * l;
    emitPuff(pal, x, 0.25 + Math.random() * 0.3, z, s * 1.5, vy * (1 + Math.random()), c * 1.5, 0.45, 0.44);
  }
}
// splash di fuoco: la bruciatura che esplode in un colpo
export function fireSplash(x, z, h = 1.4) {
  for (let i = 0; i < 26; i++) {
    const a = Math.random() * Math.PI * 2, sp = 2 + Math.random() * 5;
    emitFlame(x + Math.sin(a) * 0.3, 0.3 + Math.random() * h, z + Math.cos(a) * 0.3, Math.sin(a) * sp, 1.5 + Math.random() * 4, Math.cos(a) * sp, 0.55, 0.5);
  }
  strikeLight.color.setHex(0xff8a30); strikeLight.position.set(x, 1.8, z); strikeLight.intensity = Math.max(strikeLight.intensity, 1.2);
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
  game.shake = Math.max(game.shake, 0.3);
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
    if (!e.active || e.st !== 'ground' || storm.hit.has(e) || Math.hypot(e.pos.x, e.pos.z) > r) continue;
    storm.hit.add(e); storm.onHit?.(e);
  }
  if (u >= 1) { storm.t = -1; stormWall.visible = false; }
}
export function resetFire() {
  for (const k of flames) { k.life = 0; k.m.visible = false; }
  storm.t = -1; stormWall.visible = false;
}
