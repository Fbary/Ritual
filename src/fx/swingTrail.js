// Ritual — scia degli elementi sul fendente della spada (favor Infuse): un settore d'anello sull'area del colpo,
// uno shader disegna il fronte della lama che la percorre nel verso dello swing e la scia a gradiente dietro.
// Tavolozze: gelo (bianco → azzurro → blu, brina che si stacca dal fronte; i cristalli li aggiunge fx/frost.js)
// fuoco (giallo chiaro → arancio → rosso scuro, coda frastagliata a lingue che si muovono, fiamme che salgono dal fronte e restano un attimo a bruciare)
// e tuono (bianco → giallo, sfarfallio a scatti; una saetta a zigzag lungo la lama che corre col fronte, archi che crepitano nella scia, scintille).
// mode: -1 / +1 = verso dello swing (angolo che scende o sale; angolo 0 = davanti, positivo = a sinistra del player)
//       'radial' = colpo dall'alto: il fronte avanza dal player verso il bordo
import {game} from '../core/game.js';
import {scene} from '../render/world.js';
import {emitPuff, emitSpark} from './fire.js';

export const SWEEP_T = 0.1;
const INNER = 0.3;
const v3 = c => new THREE.Vector3(...new THREE.Color(c).toArray());
const PALS = {
  frost: {cols: [0xffffff, 0x9ee0ff, 0x3380dc].map(v3), flick: 0, fade: 0.22, tail: 1.1, gain: 1},
  fire: {cols: [0xfff2b8, 0xff8a1a, 0xc0200c].map(v3), flick: 1, fade: 0.34, tail: 1.25, gain: 1.45},
  spark: {cols: [0xffffff, 0xfff39a, 0xd8b830].map(v3), flick: 0, strobe: 1, fade: 0.3, tail: 0.9, gain: 1.2},
};
const trailVS = `varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const trailFS = `
  uniform float lead, dir, radial, tail, r, fade, time, flick, gain, strobe;
  uniform vec3 c0, c1, c2;
  varying vec2 vP;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  void main() {
    float rr = length(vP) / r;
    float th = atan(vP.y, vP.x) + 1.5707963;
    float behind = radial > 0.5 ? (lead - rr) / tail : (lead - th) * dir / tail;   // 0 sul fronte, 1 a fine scia
    if (behind < -0.04) discard;
    float b = max(behind, 0.0);
    // fuoco: lingue che scorrono (rumore) rendono la coda frastagliata e tremolante
    float n = noise(vP / r * 5.0 + vec2(time * 2.0, -time * 7.0)) * 0.65 + noise(vP / r * 11.0 - vec2(0.0, time * 11.0)) * 0.35;
    float bb = b * (1.0 + flick * (0.9 - 1.3 * n));
    float a = exp(-bb * 2.2) * smoothstep(-0.04, 0.0, behind);
    float edge = exp(-b * b * 900.0);                             // filo chiaro sul fronte
    float tip = smoothstep(${INNER.toFixed(2)}, 1.0, rr);          // più forte verso la punta della lama
    float rim = smoothstep(0.9, 0.97, rr) * (1.0 - smoothstep(0.985, 1.0, rr));
    vec3 col = mix(c0, c1, smoothstep(0.0, 0.25, bb));
    col = mix(col, c2, smoothstep(0.25, 1.0, bb));
    float alpha = (a * (0.18 + 0.62 * tip) * (1.0 + flick * (n - 0.35)) * gain + edge * 0.6 + rim * a * 0.5) * fade;
    alpha *= 1.0 - strobe * 0.6 * step(0.55, hash(vec2(floor(time * 30.0), 3.7)));   // tuono: sfarfalla a scatti
    gl_FragColor = vec4(col + edge * 0.3, clamp(alpha, 0.0, 0.95));
  }`;
const trails = [];
function makeTrail() {
  const mat = new THREE.ShaderMaterial({
    uniforms: {lead: {value: 0}, dir: {value: 1}, radial: {value: 0}, tail: {value: 1}, r: {value: 1}, fade: {value: 1}, time: {value: 0}, flick: {value: 0}, gain: {value: 1}, strobe: {value: 0},
               c0: {value: new THREE.Vector3()}, c1: {value: new THREE.Vector3()}, c2: {value: new THREE.Vector3()}},
    vertexShader: trailVS, fragmentShader: trailFS, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(new THREE.RingGeometry(1, 2, 8, 1), mat);
  mesh.rotation.x = -Math.PI / 2; mesh.position.y = 0.055; mesh.renderOrder = 3;   // sopra l'impronta del colpo (0.05), disegnata dopo
  const g = new THREE.Group(); g.add(mesh); g.visible = false; scene.add(g);
  return {g, mesh, mat, on: false, t: 0, half: 1, from: 0, to: 0, radial: false, r: 1, yaw: 0, puffT: 0, pal: 'frost'};
}
// la scia dell'elemento pal sull'area (raggio r, semiapertura half) davanti a p; restituisce la scia (from/to: dove parte e arriva il fronte)
export function swingTrail(p, r, half, mode = -1, pal = 'frost') {
  let s = trails.find(k => !k.on);
  if (!s) { s = makeTrail(); trails.push(s); }
  const P = PALS[pal], radial = mode === 'radial', dir = radial ? 1 : mode;
  s.on = true; s.t = 0; s.half = half; s.r = r; s.radial = radial; s.yaw = p.yaw; s.x = p.pos.x; s.z = p.pos.z; s.puffT = 0; s.pal = pal; s.fadeT = P.fade;
  s.mesh.geometry.dispose();
  s.mesh.geometry = new THREE.RingGeometry(r * INNER, r * 1.02, Math.max(8, Math.round(half * 2 / 0.06)), 4, -Math.PI / 2 - half, 2 * half);
  s.g.position.set(p.pos.x, 0, p.pos.z); s.g.rotation.y = p.yaw; s.g.visible = true;
  const u = s.mat.uniforms;
  u.r.value = r; u.dir.value = dir; u.radial.value = radial ? 1 : 0; u.fade.value = 1; u.flick.value = P.flick; u.gain.value = P.gain; u.strobe.value = P.strobe || 0; u.time.value = Math.random() * 10;
  u.c0.value.copy(P.cols[0]); u.c1.value.copy(P.cols[1]); u.c2.value.copy(P.cols[2]);
  if (radial) { s.from = INNER - 0.05; s.to = 1.05; u.tail.value = 0.5 * P.tail; }
  else { s.from = -dir * (half + 0.05); s.to = dir * (half + 0.05); u.tail.value = half * P.tail; }
  u.lead.value = s.from;
  if (pal === 'spark') { s.arcs = [takeArc(), takeArc(), takeArc(), takeArc()]; s.relay = 0; }   // [0]: la saetta lungo la lama, poi gli archi nella scia
  return s;
}
// ---------- scosse del tuono: saette a zigzag piatte sull'area (bianche dentro, gialle attorno, come il Bolt) ----------
const ARC_SEGS = 9, RELAY = 0.035, UNIT = new THREE.BoxGeometry(1, 1, 1);
const arcs = [];
function takeArc() {
  let a = arcs.find(k => !k.used);
  if (!a) {
    const layer = (color, opacity) => {
      const mat = new THREE.MeshBasicMaterial({color, transparent: true, opacity, depthWrite: false, fog: false});
      return {mat, segs: Array.from({length: ARC_SEGS}, () => { const m = new THREE.Mesh(UNIT, mat); m.visible = false; m.renderOrder = 4; scene.add(m); return m; })};
    };
    a = {glow: layer(0xffe14a, 0.6), core: layer(0xffffff, 1), used: false};
    arcs.push(a);
  }
  a.used = true; return a;
}
function hideArc(a) { for (const m of [...a.glow.segs, ...a.core.segs]) m.visible = false; }
const apts = Array.from({length: ARC_SEGS + 1}, () => new THREE.Vector3()), mid = new THREE.Vector3();
// stende la saetta lungo i punti dati da f(u) (u: 0..1 → [x, z]), con scarto laterale jit (m) e altezza appena sopra il suolo
function layArc(a, f, jit, w = 1) {
  for (let i = 0; i <= ARC_SEGS; i++) {
    const u = i / ARC_SEGS, [x, z] = f(u), [x2, z2] = f(Math.min(1, u + 0.01)), [x1, z1] = f(Math.max(0, u - 0.01));
    const dx = x2 - x1, dz = z2 - z1, l = Math.hypot(dx, dz) || 1, j = i === 0 || i === ARC_SEGS ? 0 : (Math.random() * 2 - 1) * jit;
    apts[i].set(x - dz / l * j, 0.2 + Math.random() * 0.25, z + dx / l * j);
  }
  for (let i = 0; i < ARC_SEGS; i++) {
    const p0 = apts[i], p1 = apts[i + 1], l = p0.distanceTo(p1);
    for (const [m, k] of [[a.glow.segs[i], 0.34 * w], [a.core.segs[i], 0.12 * w]]) {
      m.position.copy(mid.addVectors(p0, p1).multiplyScalar(0.5)); m.lookAt(p1); m.scale.set(k, k, l); m.visible = true;
    }
  }
}
function stepArcs(s, lead, dt) {
  const k = s.mat.uniforms.fade.value;
  if ((s.relay -= dt) <= 0) {   // lo zigzag cambia a scatti
    s.relay = RELAY;
    const [front, ...rest] = s.arcs;
    // la saetta lungo la lama: dal player verso la punta sulla linea del fronte (chiusura dall'alto: lungo l'arco del fronte)
    if (s.t < SWEEP_T + 0.04) layArc(front, u => at(s, s.radial ? (u * 2 - 1) * s.half : lead, s.radial ? Math.min(1, lead) : INNER + u * (1 - INNER)), 0.22, 1.2);
    else hideArc(front);
    // archi nella scia: tratti d'arco (o raggi, nella chiusura) a caso nella parte già percorsa, qualcuno resta spento
    for (const a of rest) {
      if (Math.random() < 0.3) { hideArc(a); continue; }
      const [th, rr] = swept(s, lead), len = 0.35 + Math.random() * 0.35;
      if (s.radial) layArc(a, u => at(s, th, Math.max(INNER, Math.min(1, rr + (u - 0.5) * len))), 0.18, 0.8);
      else { const span = len * 2.2 / Math.max(1, rr * s.r) * 2; layArc(a, u => at(s, Math.max(-s.half, Math.min(s.half, th + (u - 0.5) * span)), rr), 0.18, 0.8); }
    }
  }
  const fl = Math.random() < 0.25 ? 0.35 : 1;
  for (const a of s.arcs) { a.glow.mat.opacity = 0.6 * k * fl; a.core.mat.opacity = k * fl; }
}
function freeArcs(s) { if (s.arcs) { for (const a of s.arcs) { hideArc(a); a.used = false; } s.arcs = null; } }
// tra quanti secondi il fronte arriva al punto (th, rr) (stessa curva del fronte, ease out)
export function reachT(s, th, rr) {
  const f = Math.min(1, Math.max(0, s.radial ? (rr - s.from) / (s.to - s.from) : (th - s.from) / (s.to - s.from)));
  return SWEEP_T * (1 - Math.sqrt(1 - f));
}
// un punto dell'area (th: angolo rispetto a dove guarda il player, rr: frazione del raggio) in coordinate del mondo
const at = (s, th, rr) => { const a = s.yaw + th; return [s.x + Math.sin(a) * rr * s.r, s.z + Math.cos(a) * rr * s.r, Math.sin(a), Math.cos(a)]; };
// un punto a caso già percorso dal fronte
function swept(s, lead) {
  if (s.radial) return [(Math.random() * 2 - 1) * s.half * 0.95, INNER + Math.random() * Math.max(0, Math.min(1, lead) - INNER)];
  const d = Math.sign(s.to - s.from), th = s.from + d * Math.random() * Math.max(0, (lead - s.from) * d);
  return [Math.max(-s.half, Math.min(s.half, th)), 0.45 + Math.random() * 0.55];
}
// dove sta il fronte al tempo t (ease out)
const leadAt = (s, t) => { const k = Math.min(1, Math.max(0, t / SWEEP_T)); return s.from + (s.to - s.from) * (1 - (1 - k) * (1 - k)); };
function stepTrail(s, dt) {
  s.t += dt;
  const u = s.mat.uniforms;
  u.lead.value = leadAt(s, s.t);
  u.time.value += dt;
  u.fade.value = s.t < SWEEP_T ? 1 : Math.max(0, 1 - (s.t - SWEEP_T) / s.fadeT);
  const lead = u.lead.value;
  if (s.pal === 'frost') {
    if (s.t < SWEEP_T) s.puffT -= dt;
    for (; s.t < SWEEP_T && s.puffT <= 0; s.puffT += 0.012) {   // brina che si stacca dal fronte, verso la punta della lama (anche a frame rate basso)
      const l = leadAt(s, s.t + s.puffT), [x, z, ox, oz] = at(s, s.radial ? (Math.random() * 2 - 1) * s.half : l, s.radial ? l : 0.7 + Math.random() * 0.3);
      emitPuff('frost', x, 0.3 + Math.random() * 0.4, z, ox * 1.2, 0.4, oz * 1.2, 0.4, 0.22);
    }
  } else if (s.pal === 'spark') {
    stepArcs(s, lead, dt);
    if (s.t < SWEEP_T) s.puffT -= dt;
    for (; s.t < SWEEP_T && s.puffT <= 0; s.puffT += 0.01) {   // scintille che schizzano dal fronte (anche a frame rate basso)
      const l = leadAt(s, s.t + s.puffT), [x, z, ox, oz] = at(s, s.radial ? (Math.random() * 2 - 1) * s.half : l, s.radial ? l : 0.5 + Math.random() * 0.5);
      emitSpark(x, 0.3 + Math.random() * 0.3, z, ox * 3 + (Math.random() - 0.5) * 4, 1 + Math.random() * 2, oz * 3 + (Math.random() - 0.5) * 4, 0.2, 0.2);
    }
  } else for (s.puffT -= dt; s.puffT <= 0;) {
    // fuoco: fiamme che salgono dal fronte mentre passa, poi qualcuna resta a bruciare sull'area finché la scia si spegne (anche a frame rate basso)
    const burning = s.t >= SWEEP_T;
    s.puffT += burning ? 0.018 + 0.05 * (1 - u.fade.value) : 0.006;
    if (!burning) {
      const l = leadAt(s, s.t + s.puffT), [x, z, ox, oz] = at(s, s.radial ? (Math.random() * 2 - 1) * s.half : l, s.radial ? l : 0.6 + Math.random() * 0.4);
      emitPuff('fire', x, 0.15 + Math.random() * 0.25, z, ox * 1.4, 2.2 + Math.random() * 1.5, oz * 1.4, 0.45, 0.4);
    }
    const [th, rr] = swept(s, lead), [x, z] = at(s, th, rr);
    emitPuff('fire', x, 0.1, z, 0, 1.6 + Math.random() * 1.6, 0, 0.4, (burning ? 0.3 : 0.34) * (0.6 + 0.6 * rr));
  }
  if (u.fade.value <= 0) { s.on = false; s.g.visible = false; freeArcs(s); }
}
export function updateSwingTrails(dt) { for (const s of trails) if (s.on) stepTrail(s, dt); }
export function clearSwingTrails() { for (const s of trails) { s.on = false; s.g.visible = false; freeArcs(s); } }
game.swingTrails = trails;   // per i test
