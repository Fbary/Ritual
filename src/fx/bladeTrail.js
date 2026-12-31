// Ritual — scia della lama: un nastro che segue la punta dell'arma nei colpi che la chiedono (Weapon.trailTip: spada, fendente,
// rovescio e chiusura; lancia, la spazzata) e qualche scintilla che si stacca dalla punta quando corre. Il nastro va dal bianco (dove passa la punta adesso)
// al viola del player e sparisce in TRAIL_LIFE; con la furia diventa rosso. Campioni della lama a ogni fotogramma, raccordati
// con una Catmull-Rom (lo swing dura pochi fotogrammi: senza raccordo il nastro sarebbe a spigoli).
import {scene} from '../render/world.js';
import {P} from '../entities/Player.js';
import {emitPuff} from './fire.js';
import {system} from '../core/systems.js';

export const TRAIL_LIFE = 0.14;      // s di vita di un tratto di nastro
// la punta da seguire la dice l'arma: {obj, tip, base, width} (y locali di punta e base in obj; width: frazione da tip verso base)
const SUB = 5;                       // suddivisioni tra due campioni
const GLINT_SPEED = 3.5;             // m/s della punta oltre cui si staccano scintille
const MAXV = 600;
const COLS = {normal: [new THREE.Color(0xf3edff), new THREE.Color(0x7a4fe0)], wrath: [new THREE.Color(0xffe6dc), new THREE.Color(0xe0301c)]};

const pos = new Float32Array(MAXV * 3), col = new Float32Array(MAXV * 4);
const geo = new THREE.BufferGeometry();
geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 4));
geo.setDrawRange(0, 0);
const mat = new THREE.ShaderMaterial({
  vertexShader: 'attribute vec4 color; varying vec4 vC; void main(){ vC = color; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: 'varying vec4 vC; void main(){ gl_FragColor = vC; }',
  transparent: true, depthWrite: false, side: THREE.DoubleSide,   // niente additivo: sulla pietra chiara sbianca
});
const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = 5; scene.add(mesh);

const samples = [];   // {t, base, tip}: posizioni della lama nel mondo
let clock = 0, wrath = false, width = 0.4;
const V = THREE.Vector3, _a = new V(), _b = new V(), _c = new V();
const pool = [];      // vettori riusati
const vec = () => pool.pop() || new V();
// Catmull-Rom tra p1 e p2 (p0, p3 i vicini), in out
function cr(p0, p1, p2, p3, t, out) {
  const t2 = t * t, t3 = t2 * t;
  return out.set(0, 0, 0).addScaledVector(p1, 2).addScaledVector(_a.subVectors(p2, p0), t)
    .addScaledVector(_b.copy(p0).multiplyScalar(2).addScaledVector(p1, -5).addScaledVector(p2, 4).sub(p3), t2)
    .addScaledVector(_c.copy(p1).multiplyScalar(3).sub(p0).addScaledVector(p2, -3).add(p3), t3).multiplyScalar(0.5);
}
// dopo che il player ha preso posa e posizione (update.js, "applica ai modelli")
export function updateBladeTrail(dt) {
  clock += dt;
  while (samples.length && clock - samples[0].t > TRAIL_LIFE) { const s = samples.shift(); pool.push(s.base, s.tip); }
  const T = P.attacking && P.st === 'ground' ? P.weapon.trailTip(P.attack) : null;
  if (T) {
    wrath = P.has('wrath'); width = T.width;
    P.m.g.updateMatrixWorld(true);
    const prev = samples[samples.length - 1];
    const s = {t: clock, base: T.obj.localToWorld(vec().set(0, T.base, 0)), tip: T.obj.localToWorld(vec().set(0, T.tip, 0))};
    if (!prev || prev.t < clock) samples.push(s);
    // scintille dalla punta che corre
    if (T.sparks !== false && prev && dt > 0 && prev.tip.distanceTo(s.tip) / dt > GLINT_SPEED && Math.random() < 0.9)
      emitPuff(wrath ? 'arcane' : 'glint', s.tip.x, s.tip.y, s.tip.z, (Math.random() - 0.5) * 1.5, 0.5 + Math.random(), (Math.random() - 0.5) * 1.5, 0.3, 0.11);
  }
  build();
}
function build() {
  let n = 0;
  if (samples.length >= 2) {
    const [cA, cB] = wrath ? COLS.wrath : COLS.normal, c = new THREE.Color();
    const tip = new V(), base = new V(), lt = new V(), lb = new V();
    let la = -1;
    const L = samples.length;
    for (let i = 0; i < L - 1; i++) {
      const p0 = samples[Math.max(0, i - 1)], p1 = samples[i], p2 = samples[i + 1], p3 = samples[Math.min(L - 1, i + 2)];
      for (let k = (i ? 1 : 0); k <= SUB; k++) {
        const t = k / SUB;
        cr(p0.tip, p1.tip, p2.tip, p3.tip, t, tip); cr(p0.base, p1.base, p2.base, p3.base, t, base);
        const f = Math.max(0, 1 - (clock - (p1.t + (p2.t - p1.t) * t)) / TRAIL_LIFE), al = Math.pow(f, 1.2);
        const inner = base.lerp(tip, 1 - width);   // (base diventa il bordo interno del nastro)
        if (la >= 0 && n < MAXV - 6) {
          c.copy(cB).lerp(cA, f);
          const q = [[lt, la], [lb, 0], [tip, al], [lb, 0], [inner, 0], [tip, al]];
          for (const [p, a] of q) { pos[n * 3] = p.x; pos[n * 3 + 1] = p.y; pos[n * 3 + 2] = p.z; col[n * 4] = c.r; col[n * 4 + 1] = c.g; col[n * 4 + 2] = c.b; col[n * 4 + 3] = a; n++; }
        }
        lt.copy(tip); lb.copy(inner); la = al;
      }
    }
  }
  geo.setDrawRange(0, n);
  if (n) { geo.attributes.position.needsUpdate = true; geo.attributes.color.needsUpdate = true; }
  mesh.visible = n > 0;
}
export function resetBladeTrail() { while (samples.length) { const s = samples.pop(); pool.push(s.base, s.tip); } build(); }
// (per i test)
export const bladeTrailInfo = () => ({samples: samples.length, verts: geo.drawRange.count, visible: mesh.visible});
// registro dei sistemi (core/systems.js): aggiornamento e pulizia a ogni nuova partita
system({name: 'bladeTrail', phase: 'post', order: 10, update: updateBladeTrail, reset: resetBladeTrail});
