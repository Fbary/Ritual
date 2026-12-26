// Ritual — effetti del gelo (favor Infuse Ice): cristalli di ghiaccio che spuntano dal suolo e si frantumano,
// e la scia gelida del fendente che percorre l'area del colpo nel verso dello swing.
import {game} from '../core/game.js';
import {scene} from '../render/world.js';
import {emitPuff} from './fire.js';
import {iceBit} from '../combat/status/Frozen.js';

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
  return {g, tilt, t: 0, delay: 0, on: false, s: 1};
}
// un ciuffo di cristalli in (x, z) tra delay secondi, grande size, inclinato verso (ox, oz) (di solito via dal centro del colpo)
export function crystal(x, z, delay = 0, size = 1, ox = 0, oz = 1) {
  let c = crystals.find(k => !k.on);
  if (!c) { c = makeCluster(); crystals.push(c); }
  c.on = true; c.t = -delay; c.s = size * (0.85 + Math.random() * 0.3);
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
    emitPuff('frost', c.g.position.x, 0.2, c.g.position.z, 0, 0.6, 0, 0.35, 0.3 * c.s);
  }
  if (t < GROW_T) { const u = t / GROW_T, e = 1 - (1 - u) * (1 - u); c.g.scale.set(c.s * (0.5 + 0.5 * e), c.s * e * 1.15, c.s * (0.5 + 0.5 * e)); }
  else if (t < GROW_T + HOLD_T) c.g.scale.setScalar(c.s);
  else if (t < GROW_T + HOLD_T + BREAK_T) { const u = (t - GROW_T - HOLD_T) / BREAK_T; c.g.scale.set(c.s * (1 + 0.15 * u), c.s * (1 - u), c.s * (1 + 0.15 * u)); }
  else {   // si frantuma: schegge che saltano e un po' di brina
    const {x, z} = c.g.position;
    for (let i = 0; i < 4; i++) {
      const a = Math.random() * Math.PI * 2, v = 2 + Math.random() * 2.5;
      iceBit(x, 0.3 * c.s, z, Math.sin(a) * v, 3 + Math.random() * 3, Math.cos(a) * v, 0.45, 0.09 * c.s + 0.05, true);
    }
    emitPuff('frost', x, 0.35, z, 0, 0.5, 0, 0.4, 0.35 * c.s);
    c.on = false; c.g.visible = false;
  }
}

// ---------- scia gelida del fendente ----------
// Settore d'anello sull'area del colpo; uno shader disegna il fronte della lama che la percorre e la scia dietro:
// bianco sul fronte → azzurro → blu profondo in coda, più intensa verso la punta della lama (bordo esterno).
// mode: -1 / +1 = verso dello swing (angolo che scende o sale; angolo 0 = davanti, positivo = a sinistra del player)
//       'radial' = colpo dall'alto: il fronte avanza dal player verso il bordo
const SWEEP_T = 0.1, FADE_T = 0.22, INNER = 0.3;
const trailVS = `varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const trailFS = `
  uniform float lead, dir, radial, tail, r, fade;
  varying vec2 vP;
  void main() {
    float rr = length(vP) / r;
    float th = atan(vP.y, vP.x) + 1.5707963;
    float behind = radial > 0.5 ? (lead - rr) / tail : (lead - th) * dir / tail;   // 0 sul fronte, 1 a fine scia
    if (behind < -0.04) discard;
    float b = max(behind, 0.0);
    float a = exp(-b * 2.2) * smoothstep(-0.04, 0.0, behind);
    float edge = exp(-b * b * 900.0);                             // filo bianco sul fronte
    float tip = smoothstep(${INNER.toFixed(2)}, 1.0, rr);          // più forte verso la punta
    float rim = smoothstep(0.9, 0.97, rr) * (1.0 - smoothstep(0.985, 1.0, rr));
    vec3 col = mix(vec3(1.0), vec3(0.62, 0.88, 1.0), smoothstep(0.0, 0.25, b));
    col = mix(col, vec3(0.2, 0.5, 0.86), smoothstep(0.25, 1.0, b));
    float alpha = (a * (0.18 + 0.62 * tip) + edge * 0.6 + rim * a * 0.5) * fade;
    gl_FragColor = vec4(col + edge * 0.3, min(alpha, 0.95));
  }`;
const trails = [];
function makeTrail() {
  const mat = new THREE.ShaderMaterial({
    uniforms: {lead: {value: 0}, dir: {value: 1}, radial: {value: 0}, tail: {value: 1}, r: {value: 1}, fade: {value: 1}},
    vertexShader: trailVS, fragmentShader: trailFS, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(new THREE.RingGeometry(1, 2, 8, 1), mat);
  mesh.rotation.x = -Math.PI / 2; mesh.position.y = 0.055; mesh.renderOrder = 3;   // sopra l'impronta del colpo (0.05), disegnata dopo
  const g = new THREE.Group(); g.add(mesh); g.visible = false; scene.add(g);
  return {g, mesh, mat, on: false, t: 0, half: 1, from: 0, to: 0, radial: false, r: 1, yaw: 0, puffT: 0};
}
export function frostSwing(p, r, half, mode = -1) {
  let s = trails.find(k => !k.on);
  if (!s) { s = makeTrail(); trails.push(s); }
  const radial = mode === 'radial', dir = radial ? 1 : mode;
  s.on = true; s.t = 0; s.half = half; s.r = r; s.radial = radial; s.yaw = p.yaw; s.x = p.pos.x; s.z = p.pos.z; s.puffT = 0;
  s.mesh.geometry.dispose();
  s.mesh.geometry = new THREE.RingGeometry(r * INNER, r * 1.02, Math.max(8, Math.round(half * 2 / 0.06)), 4, -Math.PI / 2 - half, 2 * half);
  s.g.position.set(p.pos.x, 0, p.pos.z); s.g.rotation.y = p.yaw; s.g.visible = true;
  const u = s.mat.uniforms;
  u.r.value = r; u.dir.value = dir; u.radial.value = radial ? 1 : 0; u.fade.value = 1;
  if (radial) { s.from = INNER - 0.05; s.to = 1.05; u.tail.value = 0.55; }
  else { s.from = -dir * (half + 0.05); s.to = dir * (half + 0.05); u.tail.value = half * 1.1; }
  u.lead.value = s.from;
  // i cristalli spuntano quando il fronte li raggiunge: sul bordo esterno e, più piccoli, qualcuno dentro l'area
  const n = Math.max(5, Math.round(half * 2 / 0.2));
  const at = (th, rr) => radial ? SWEEP_T * Math.max(0, (rr - s.from) / (s.to - s.from)) : SWEEP_T * Math.max(0, (th - s.from) / (s.to - s.from));
  const put = (th, rr, size) => {
    const a = p.yaw + th, ox = Math.sin(a), oz = Math.cos(a);
    crystal(p.pos.x + ox * rr * r, p.pos.z + oz * rr * r, ease(at(th, rr)), size, ox, oz);
  };
  for (let i = 0; i < n; i++) put((i / (n - 1) * 2 - 1) * half * 0.94 + (Math.random() - 0.5) * 0.06, 0.9 + Math.random() * 0.08, 0.9 + Math.random() * 0.3);
  for (let i = 0; i < Math.ceil(n / 3); i++) put((Math.random() * 2 - 1) * half * 0.8, 0.5 + Math.random() * 0.3, 0.5 + Math.random() * 0.2);
}
// il tempo in cui il fronte arriva in un punto segue la stessa curva del fronte (ease out): inverso approssimato
function ease(t) { const u = Math.min(1, t / SWEEP_T); return SWEEP_T * (1 - Math.sqrt(1 - u)); }
function stepTrail(s, dt) {
  s.t += dt;
  const u = s.mat.uniforms, k = Math.min(1, s.t / SWEEP_T), e = 1 - (1 - k) * (1 - k);
  u.lead.value = s.from + (s.to - s.from) * e;
  u.fade.value = s.t < SWEEP_T ? 1 : Math.max(0, 1 - (s.t - SWEEP_T) / FADE_T);
  // brina che si stacca dal fronte, verso la punta della lama
  if (s.t < SWEEP_T && (s.puffT -= dt) <= 0) {
    s.puffT = 0.012;
    const th = s.radial ? (Math.random() * 2 - 1) * s.half : u.lead.value, rr = s.radial ? u.lead.value : 0.7 + Math.random() * 0.3;
    const a = s.yaw + th, ox = Math.sin(a), oz = Math.cos(a);
    emitPuff('frost', s.x + ox * rr * s.r, 0.3 + Math.random() * 0.4, s.z + oz * rr * s.r, ox * 1.2, 0.4, oz * 1.2, 0.4, 0.22);
  }
  if (u.fade.value <= 0) { s.on = false; s.g.visible = false; }
}

export function updateFrost(dt) {
  for (const c of crystals) if (c.on) stepCrystal(c, dt);
  for (const s of trails) if (s.on) stepTrail(s, dt);
}
export function clearFrost() {
  for (const c of crystals) { c.on = false; c.g.visible = false; }
  for (const s of trails) { s.on = false; s.g.visible = false; }
}
game.frostFx = {crystals, trails};   // per i test
// cristalli sul bordo di un'area circolare (colpo a terra del martello, scosse): in fuori dal centro
export function crystalRing(cx, cz, r, n = 10) {
  const a0 = Math.random() * Math.PI * 2;
  for (let i = 0; i < n; i++) {
    const a = a0 + i / n * Math.PI * 2 + (Math.random() - 0.5) * 0.3, rr = r * (0.85 + Math.random() * 0.12), ox = Math.sin(a), oz = Math.cos(a);
    crystal(cx + ox * rr, cz + oz * rr, Math.random() * 0.04, 0.9 + Math.random() * 0.35, ox, oz);
  }
  for (let i = 0; i < Math.ceil(n / 3); i++) {
    const a = Math.random() * Math.PI * 2, rr = r * (0.35 + Math.random() * 0.3), ox = Math.sin(a), oz = Math.cos(a);
    crystal(cx + ox * rr, cz + oz * rr, 0.03 + Math.random() * 0.04, 0.55 + Math.random() * 0.2, ox, oz);
  }
}
// cristalli lungo i lati e sulla punta di un rettangolo davanti a p (affondo di lancia): spuntano dal player verso la punta
export function crystalRect(p, len, w) {
  const s = Math.sin(p.yaw), c = Math.cos(p.yaw), n = Math.max(3, Math.round(len / 1.1));
  const at = (f, l, size, ox, oz) => crystal(p.pos.x + s * f + c * l, p.pos.z + c * f - s * l, 0.08 * f / len, size, ox, oz);
  for (let i = 1; i <= n; i++) for (const side of [1, -1]) {
    const f = len * (0.2 + 0.8 * i / n) + (Math.random() - 0.5) * 0.3;
    at(f, side * w * (0.85 + Math.random() * 0.2), 0.7 + Math.random() * 0.25, c * side * 0.8 + s * 0.6, -s * side * 0.8 + c * 0.6);
  }
  at(len * 1.02, 0, 1.05, s, c);
}
