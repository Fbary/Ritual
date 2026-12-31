// Ritual — scia degli elementi sui colpi infusi (favor Infuse): uno shader disegna sull'area del colpo il fronte che la percorre
// e la scia a gradiente dietro. Due forme d'area, ognuna descritta da due coordinate (a, b):
//   'sector' (spada, raffica della lancia, colpo a terra e scosse del martello): a = angolo rispetto a dove guarda il player (0 davanti,
//            positivo a sinistra), b = frazione del raggio · 'rect' (affondo della lancia): a = di lato (-1..1), b = in avanti (0..1)
// mode: -1 / +1 = il fronte gira nel verso dello swing (solo 'sector': angolo che scende o sale)
//       'radial' = il fronte avanza in b: dal player verso il bordo (chiusura dall'alto, affondo, raffica), dal centro verso il bordo (martello)
// Tavolozze: gelo (bianco → azzurro → blu, brina che si stacca dal fronte; i cristalli li aggiunge fx/frost.js)
// fuoco (giallo chiaro → arancio → rosso scuro, coda frastagliata a lingue che si muovono, fiamme che salgono dal fronte e restano un attimo a bruciare)
// e tuono (bianco → giallo, sfarfallio a scatti; una saetta a zigzag lungo il fronte, archi che crepitano nella scia, scintille).
import {game} from '../core/game.js';
import {scene} from '../render/world.js';
import {emitPuff, emitSpark} from './fire.js';
import {arcPool, ghost} from './instanced.js';
import {infuseFx} from './infuseFx.js';
import {system} from '../core/systems.js';

export const SWEEP_T = 0.1;
const INNER = 0.3;   // foro al centro del settore della spada (la lama non passa addosso al player)
const v3 = c => new THREE.Vector3(...new THREE.Color(c).toArray());
const PALS = {
  frost: {cols: [0xffffff, 0x9ee0ff, 0x3380dc].map(v3), flick: 0, fade: 0.22, tail: 1.1, gain: 1},
  fire: {cols: [0xfff2b8, 0xff8a1a, 0xc0200c].map(v3), flick: 1, fade: 0.34, tail: 1.25, gain: 1.45},
  spark: {cols: [0xffffff, 0xfff39a, 0xd8b830].map(v3), flick: 0, strobe: 1, fade: 0.3, tail: 0.9, gain: 1.2},
};
const trailVS = `varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const trailFS = `
  uniform float lead, dir, radial, tail, fade, time, flick, gain, strobe, rect, r, w, len, inner, amp;
  uniform vec3 c0, c1, c2;
  varying vec2 vP;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  float band(float x) { return smoothstep(0.9, 0.97, x) * (1.0 - smoothstep(0.985, 1.0, x)); }
  void main() {
    // coordinate dell'area: settore (angolo, frazione del raggio) o rettangolo (di lato, in avanti)
    float a = rect > 0.5 ? vP.x / w : atan(vP.y, vP.x) + 1.5707963;
    float b = rect > 0.5 ? vP.y / len : length(vP) / r;
    float sc = rect > 0.5 ? len : r;
    float behind = radial > 0.5 ? (lead - b) / tail : (lead - a) * dir / tail;   // 0 sul fronte, 1 a fine scia
    if (behind < -0.04) discard;
    float bh = max(behind, 0.0);
    // fuoco: lingue che scorrono (rumore) rendono la coda frastagliata e tremolante
    float n = noise(vP / sc * 5.0 + vec2(time * 2.0, -time * 7.0)) * 0.65 + noise(vP / sc * 11.0 - vec2(0.0, time * 11.0)) * 0.35;
    float bb = bh * (1.0 + flick * (0.9 - 1.3 * n));
    float al = exp(-bb * 2.2) * smoothstep(-0.04, 0.0, behind);
    float edge = exp(-bh * bh * 900.0);                                       // filo chiaro sul fronte
    // più forte dove passa l'arma: verso la punta della lama (settore), lungo l'asta (rettangolo)
    float tip = rect > 0.5 ? 1.0 - 0.6 * abs(a) : smoothstep(inner, 1.0, b);
    float rim = rect > 0.5 ? max(band(abs(a)), band(b)) : band(b);
    vec3 col = mix(c0, c1, smoothstep(0.0, 0.25, bb));
    col = mix(col, c2, smoothstep(0.25, 1.0, bb));
    float alpha = (al * (0.18 + 0.62 * tip) * (1.0 + flick * (n - 0.35)) * gain + edge * 0.6 + rim * al * 0.5) * fade;
    alpha *= 1.0 - strobe * 0.6 * step(0.55, hash(vec2(floor(time * 30.0), 3.7)));   // tuono: sfarfalla a scatti
    alpha *= amp;                                                             // gradino dell'infusa (fx/infuseFx.js)
    gl_FragColor = vec4(col + edge * 0.3, clamp(alpha, 0.0, 0.95));
  }`;
const trails = [];
function makeTrail() {
  const f = v => ({value: v});
  const mat = new THREE.ShaderMaterial({
    uniforms: {lead: f(0), dir: f(1), radial: f(0), tail: f(1), fade: f(1), time: f(0), flick: f(0), gain: f(1), strobe: f(0),
               rect: f(0), r: f(1), w: f(1), len: f(1), inner: f(INNER), amp: f(1),
               c0: f(new THREE.Vector3()), c1: f(new THREE.Vector3()), c2: f(new THREE.Vector3())},
    vertexShader: trailVS, fragmentShader: trailFS, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(new THREE.RingGeometry(1, 2, 8, 1), mat);
  mesh.position.y = 0.055; mesh.renderOrder = 3;   // sopra l'impronta del colpo (0.05), disegnata dopo
  const g = new THREE.Group(); g.add(mesh); g.visible = false; scene.add(g);
  return {g, mesh, mat, on: false, t: 0, pal: 'frost'};
}
// la scia dell'elemento pal su un'area. o: {x, z, yaw, pal, mode, shape: 'sector' | 'rect',
//   sector: r (raggio), half (semiapertura), inner (foro, frazione di r) · rect: len (lunghezza), w (mezza larghezza),
//   sweep (s, quanto impiega il fronte), fade (moltiplica la dissolvenza)}. Restituisce la scia (vedi reachT).
export function areaTrail(o) {
  let s = trails.find(k => !k.on);
  if (!s) { s = makeTrail(); trails.push(s); }
  const P = PALS[o.pal], F = infuseFx(o.pal), rect = o.shape === 'rect', radial = rect || o.mode === 'radial', dir = radial ? 1 : o.mode;
  Object.assign(s, {on: true, t: 0, pal: o.pal, rect, radial, x: o.x, z: o.z, yaw: o.yaw, puffT: 0,
                    r: o.r || 1, half: rect ? 1 : o.half, inner: rect ? 0 : (o.inner ?? INNER), len: o.len || 1, w: o.w || 1,
                    sweep: o.sweep || SWEEP_T, fadeT: P.fade * (o.fade || 1) * F.fade, fx: F});
  s.amin = -s.half; s.amax = s.half; s.b0 = s.inner;
  s.mesh.geometry.dispose();
  if (rect) {   // da 0 a len in avanti (+y → +z col giro di +90° su x)
    s.mesh.geometry = new THREE.PlaneGeometry(s.w * 2, s.len, 2, Math.max(4, Math.round(s.len / 0.4))).translate(0, s.len / 2, 0);
    s.mesh.rotation.x = Math.PI / 2;
  } else {      // angolo -90° del settore = davanti (+z col giro di -90° su x)
    s.mesh.geometry = new THREE.RingGeometry(s.r * Math.max(0.01, s.inner), s.r * 1.02, Math.max(8, Math.round(s.half * 2 / 0.06)), 4, -Math.PI / 2 - s.half, 2 * s.half);
    s.mesh.rotation.x = -Math.PI / 2;
  }
  s.g.position.set(o.x, 0, o.z); s.g.rotation.y = o.yaw; s.g.visible = true;
  const u = s.mat.uniforms;
  u.rect.value = rect ? 1 : 0; u.r.value = s.r; u.w.value = s.w; u.len.value = s.len; u.inner.value = s.inner;
  u.dir.value = dir; u.radial.value = radial ? 1 : 0; u.fade.value = 1; u.flick.value = P.flick; u.gain.value = P.gain; u.strobe.value = P.strobe || 0; u.amp.value = F.alpha; u.time.value = Math.random() * 10;
  u.c0.value.copy(P.cols[0]); u.c1.value.copy(P.cols[1]); u.c2.value.copy(P.cols[2]);
  if (radial) { s.from = s.b0 - 0.05; s.to = 1.05; u.tail.value = 0.5 * P.tail * F.tail * (1 - s.b0 * 0.6); }
  else { s.from = -dir * (s.half + 0.05); s.to = dir * (s.half + 0.05); u.tail.value = s.half * P.tail * F.tail; }
  u.lead.value = s.from;
  if (o.pal === 'spark') {   // prima le saette lungo il fronte (più tratti sui fronti lunghi, come il cerchio del martello), poi gli archi nella scia (F.arcs)
    s.nFront = Math.min(4, Math.max(1, Math.ceil(frontLen(s, 1) / 6)));
    s.arcs = Array.from({length: s.nFront + F.arcs}, takeArc); s.relay = 0;
  }
  return s;
}
// spada: settore davanti a p (raggio r, semiapertura half)
export const swingTrail = (p, r, half, mode = -1, pal = 'frost') => areaTrail({x: p.pos.x, z: p.pos.z, yaw: p.yaw, shape: 'sector', r, half, mode, pal});

// ---------- scosse del tuono: saette a zigzag piatte sull'area (bianche dentro, gialle attorno, come il Bolt) ----------
const ARC_SEGS = 12, RELAY = 0.035;
const arcs = [];
function takeArc() {
  let a = arcs.find(k => !k.used);
  if (!a) {
    const layer = (color, opacity) => {
      const mat = {color: new THREE.Color(color), opacity};   // segmenti istanziati (fx/instanced.js, renderOrder 4: dopo le scie)
      return {mat, segs: Array.from({length: ARC_SEGS}, () => { const m = ghost(arcPool, 'box', [1, 1, 1], mat); m.visible = false; return m; })};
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
// lunghezza (m) del fronte quando sta a lead
const frontLen = (s, lead) => s.rect ? s.w * 2 : s.radial ? (s.amax - s.amin) * Math.max(0.2, Math.min(1, lead)) * s.r : s.r * (1 - s.b0);
const clampA = (s, a) => Math.max(s.amin, Math.min(s.amax, a)), clampB = (s, b) => Math.max(s.b0, Math.min(1, b));
function stepArcs(s, lead, dt) {
  const k = s.mat.uniforms.fade.value;
  if ((s.relay -= dt) <= 0) {   // lo zigzag cambia a scatti
    s.relay = RELAY;
    const fronts = s.arcs.slice(0, s.nFront), rest = s.arcs.slice(s.nFront), n = fronts.length;
    // la saetta sul fronte: lungo la lama (fendente), di traverso (affondo), lungo l'arco che avanza (chiusura, martello), divisa in n tratti;
    // zigzag in proporzione ai segmenti
    const jit = Math.max(0.22, frontLen(s, lead) / (n * ARC_SEGS) * 0.6);
    fronts.forEach((a, i) => {
      if (s.t >= s.sweep + 0.04) { hideArc(a); return; }
      const v = u => (i + u) / n;
      if (s.radial) layArc(a, u => pt(s, s.amin + v(u) * (s.amax - s.amin), Math.min(1, lead)), jit, 1.2 * s.fx.arcW);
      else layArc(a, u => pt(s, lead, s.b0 + v(u) * (1 - s.b0)), jit, 1.2 * s.fx.arcW);
    });
    // archi nella scia: tratti a caso nella parte già percorsa (lungo il verso del fronte), qualcuno resta spento
    for (const a of rest) {
      if (Math.random() < 0.3) { hideArc(a); continue; }
      const [sa, sb] = swept(s, lead), len = 0.35 + Math.random() * 0.35;
      if (s.radial) layArc(a, u => pt(s, sa, clampB(s, sb + (u - 0.5) * len)), 0.18, 0.8 * s.fx.arcW);
      else { const span = len * 4.4 / Math.max(1, sb * s.r); layArc(a, u => pt(s, clampA(s, sa + (u - 0.5) * span), sb), 0.18, 0.8 * s.fx.arcW); }
    }
  }
  const fl = Math.random() < s.fx.flicker ? 0.35 : 1, am = s.fx.alpha;
  for (const a of s.arcs) { a.glow.mat.opacity = Math.min(1, 0.6 * am) * k * fl; a.core.mat.opacity = Math.min(1, am) * k * fl; }
}
function freeArcs(s) { if (s.arcs) { for (const a of s.arcs) { hideArc(a); a.used = false; } s.arcs = null; } }
// tra quanti secondi il fronte arriva al punto (a, b) (stessa curva del fronte, ease out)
export function reachT(s, a, b) {
  const f = Math.min(1, Math.max(0, s.radial ? (b - s.from) / (s.to - s.from) : (a - s.from) / (s.to - s.from)));
  return s.sweep * (1 - Math.sqrt(1 - f));
}
// un punto dell'area in coordinate del mondo, con la direzione "in fuori" (dal centro, o in avanti per l'affondo)
function pt(s, a, b) {
  if (s.rect) {
    const sn = Math.sin(s.yaw), cs = Math.cos(s.yaw), f = b * s.len, l = a * s.w;
    return [s.x + sn * f + cs * l, s.z + cs * f - sn * l, sn, cs];
  }
  const ang = s.yaw + a;
  return [s.x + Math.sin(ang) * b * s.r, s.z + Math.cos(ang) * b * s.r, Math.sin(ang), Math.cos(ang)];
}
// un punto a caso già percorso dal fronte
function swept(s, lead) {
  if (s.radial) return [s.amin + Math.random() * (s.amax - s.amin) * 0.97, s.b0 + Math.random() * Math.max(0, Math.min(1, lead) - s.b0)];
  const d = Math.sign(s.to - s.from), a = s.from + d * Math.random() * Math.max(0, (lead - s.from) * d);
  return [clampA(s, a), 0.45 + Math.random() * 0.55];
}
// un punto a caso sul fronte, quando si trovava a l
const onFront = (s, l, b0) => s.radial ? pt(s, s.amin + Math.random() * (s.amax - s.amin), l) : pt(s, l, b0 + Math.random() * (1 - b0));
// dove sta il fronte al tempo t (ease out)
const leadAt = (s, t) => { const k = Math.min(1, Math.max(0, t / s.sweep)); return s.from + (s.to - s.from) * (1 - (1 - k) * (1 - k)); };
function stepTrail(s, dt) {
  s.t += dt;
  const u = s.mat.uniforms, T = s.sweep;
  u.lead.value = leadAt(s, s.t);
  u.time.value += dt;
  u.fade.value = s.t < T ? 1 : Math.max(0, 1 - (s.t - T) / s.fadeT);
  const lead = u.lead.value;
  // particelle: densità per metro di fronte (aree grandi come quella del martello ne hanno di più), anche a frame rate basso
  // (gradino dell'infusa: F.count più o meno particelle, F.size, F.life e F.alpha più grandi, durature e piene)
  const F = s.fx, k = Math.min(2.2, Math.max(1, (s.rect ? s.w * 2 : s.r * (s.radial ? s.half * 2 * 0.6 : 1 - s.b0)) / 3)) * F.count;
  const live = Math.max(0, Math.min(dt, T - (s.t - dt)));   // parte del frame in cui il fronte corre ancora (anche il frame che supera la fine)
  if (s.pal === 'frost') {
    s.puffT -= live * k;
    for (; live > 0 && s.puffT <= 0; s.puffT += 0.012) {   // brina che si stacca dal fronte
      const [x, z, ox, oz] = onFront(s, leadAt(s, s.t + s.puffT / k), 0.7);
      emitPuff('frost', x, 0.3 + Math.random() * 0.4, z, ox * 1.2, 0.4, oz * 1.2, 0.4 * F.life, 0.22 * F.size, F.alpha);
    }
  } else if (s.pal === 'spark') {
    stepArcs(s, lead, dt);
    s.puffT -= live * k;
    for (; live > 0 && s.puffT <= 0; s.puffT += 0.01) {   // scintille che schizzano dal fronte
      const [x, z, ox, oz] = onFront(s, leadAt(s, s.t + s.puffT / k), 0.5);
      emitSpark(x, 0.3 + Math.random() * 0.3, z, ox * 3 + (Math.random() - 0.5) * 4, 1 + Math.random() * 2, oz * 3 + (Math.random() - 0.5) * 4, 0.2 * F.life, 0.2 * F.size, F.alpha);
    }
  } else for (s.puffT -= dt * (s.t < T ? k : Math.sqrt(k / F.count) * F.count); s.puffT <= 0;) {
    // fuoco: fiamme che salgono dal fronte mentre passa, poi qualcuna resta a bruciare sull'area finché la scia si spegne
    const burning = s.t >= T;
    s.puffT += burning ? 0.018 + 0.05 * (1 - u.fade.value) : 0.006;
    if (!burning) {
      const [x, z, ox, oz] = onFront(s, leadAt(s, s.t + s.puffT / k), 0.6);
      emitPuff('fire', x, 0.15 + Math.random() * 0.25, z, ox * 1.4, (2.2 + Math.random() * 1.5) * F.rise, oz * 1.4, 0.45 * F.life, 0.4 * F.size, F.alpha);
    }
    const [sa, sb] = swept(s, lead), [x, z] = pt(s, sa, sb);
    emitPuff('fire', x, 0.1, z, 0, (1.6 + Math.random() * 1.6) * F.rise, 0, 0.4 * F.life, (burning ? 0.3 : 0.34) * (0.6 + 0.6 * (s.rect ? 1 - Math.abs(sa) * 0.5 : sb)) * F.size, F.alpha);
  }
  if (u.fade.value <= 0) { s.on = false; s.g.visible = false; freeArcs(s); }
}
export function updateSwingTrails(dt) { for (const s of trails) if (s.on) stepTrail(s, dt); }
export function clearSwingTrails() { for (const s of trails) { s.on = false; s.g.visible = false; freeArcs(s); } }
game.swingTrails = trails;   // per i test
// registro dei sistemi (core/systems.js): aggiornamento e pulizia a ogni nuova partita
system({name: 'swingTrails', phase: 'fx', order: 180, update: updateSwingTrails, reset: clearSwingTrails});
