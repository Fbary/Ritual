// Ritual — effetti della lancia su affondo e raffica (colpi dritti: un nastro in punta sarebbe una riga sull'asta):
// - linee di velocità: mentre la punta scatta in avanti, tre linee sottili corrono lungo l'asta e sfumano;
// - onda d'aria: a lancia distesa (istante del colpo, spearStrike) una mezzaluna si apre davanti alla punta e avanza;
// - scintille lilla dalla punta (tavolozza glint; con la furia, arcane).
// Tutto in un'unica geometria dinamica (quadrilateri), stesso materiale a colori per vertice del nastro della spada.
import {scene} from '../render/world.js';
import {P} from '../entities/Player.js';
import {emitPuff} from './fire.js';
import {system} from '../core/systems.js';

const TIP = -2.4, BASE = -1.6;           // punta e attacco della punta della lancia (y locali nella mesh)
const LINE_SPEED = 5;                    // m/s in avanti della punta oltre cui partono le linee
const LINE_T = 0.16, WAVE_T = 0.22;      // durate di linee e onda
const WAVE_R0 = 0.25, WAVE_R1 = 1, WAVE_ARC = 75 * Math.PI / 180;
const MAXV = 6000;
const COL = {normal: new THREE.Color(0xf3edff), wrath: new THREE.Color(0xffe6dc)};

const pos = new Float32Array(MAXV * 3), col = new Float32Array(MAXV * 4);
const geo = new THREE.BufferGeometry();
geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 4));
geo.setDrawRange(0, 0);
const mat = new THREE.ShaderMaterial({
  vertexShader: 'attribute vec4 color; varying vec4 vC; void main(){ vC = color; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: 'varying vec4 vC; void main(){ gl_FragColor = vC; }',
  transparent: true, depthWrite: false, side: THREE.DoubleSide,
});
const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = 6; mesh.visible = false; scene.add(mesh);

const V = THREE.Vector3;
const items = [];   // {kind: 'line'|'wave', life, max, ...}
let pending = false, prevTip = null;
const _t = new V(), _b = new V(), _d = new V();
// colpo di punta (affondo, ogni affondo della raffica): l'onda e le scintille partono al prossimo aggiornamento, a posa applicata
export function spearStrike() { pending = true; }
const straight = () => P.attacking && P.weapon.id === 'spear' && (P.attack === P.weapon.attacks.primary || P.attack === P.weapon.attacks.flurry);
// dopo che il player ha preso posa e posizione (update.js, con la scia della lama)
export function updateSpearFx(dt) {
  const on = straight() && P.st === 'ground';
  if (on) {
    P.m.g.updateMatrixWorld(true);
    const m = P.weapon.mesh, tip = m.localToWorld(_t.set(0, TIP, 0)), base = m.localToWorld(_b.set(0, BASE, 0));
    const dir = _d.subVectors(tip, base).normalize();
    const wrath = P.has('wrath');
    if (prevTip && dt > 0 && _b.subVectors(tip, prevTip).dot(dir) / dt > LINE_SPEED) {   // la punta scatta avanti: linee di velocità
      const side = new V(-dir.z, 0, dir.x).normalize();
      for (let i = 0; i < 3; i++) {
        const len = 0.9 + Math.random() * 0.7;
        const c = new V().copy(tip).addScaledVector(dir, -0.4 - len * 0.5).addScaledVector(side, (i - 1) * 0.28 + (Math.random() - 0.5) * 0.08);
        c.y += (Math.random() - 0.4) * 0.25;
        items.push({kind: 'line', c, dir: dir.clone(), side, len, life: LINE_T, max: LINE_T, wrath});
      }
    }
    if (pending) {   // lancia distesa: onda a mezzaluna davanti alla punta e scintille
      const e1 = new V(dir.x, 0, dir.z).normalize();
      items.push({kind: 'wave', c: new V().copy(tip).addScaledVector(dir, -0.1), e1, e2: new V(-e1.z, 0, e1.x), life: WAVE_T, max: WAVE_T, wrath});
      for (let i = 0; i < 4; i++) emitPuff(wrath ? 'arcane' : 'glint', tip.x, tip.y, tip.z, dir.x * 2 + (Math.random() - 0.5) * 2, 0.5 + Math.random(), dir.z * 2 + (Math.random() - 0.5) * 2, 0.3, 0.11);
    }
    prevTip = (prevTip || new V()).copy(tip);
  } else prevTip = null;
  pending = false;
  build(dt);
}
function build(dt) {
  let n = 0;
  const quad = (a, b, c, d, cl, al) => {
    for (const p of [a, b, c, b, d, c]) { if (n >= MAXV) return; pos[n * 3] = p.x; pos[n * 3 + 1] = p.y; pos[n * 3 + 2] = p.z; col[n * 4] = cl.r; col[n * 4 + 1] = cl.g; col[n * 4 + 2] = cl.b; col[n * 4 + 3] = al; n++; }
  };
  for (let i = items.length - 1; i >= 0; i--) {
    const k = items[i];
    k.life -= dt;
    if (k.life <= 0) { items.splice(i, 1); continue; }
    const u = 1 - k.life / k.max, cl = k.wrath ? COL.wrath : COL.normal;
    if (k.kind === 'line') {
      k.c.addScaledVector(k.dir, 6 * dt);
      const h = new V().copy(k.dir).multiplyScalar(k.len * (1 - 0.5 * u) / 2), w = new V().copy(k.side).multiplyScalar(0.045);
      const a = new V().copy(k.c).sub(h), b = new V().copy(k.c).add(h);
      quad(new V().copy(a).add(w), new V().copy(a).sub(w), new V().copy(b).add(w), new V().copy(b).sub(w), cl, (1 - u) * (1 - u));
    } else {
      const e = 1 - (1 - u) * (1 - u), r = WAVE_R0 + (WAVE_R1 - WAVE_R0) * e, al = 0.9 * (1 - u), N = 16;
      const c = new V().copy(k.c).addScaledVector(k.e1, 0.5 * e);   // l'onda avanza un poco
      const pt = (j, rr) => { const t = -WAVE_ARC + 2 * WAVE_ARC * j / N; return new V().copy(c).addScaledVector(k.e1, Math.cos(t) * rr).addScaledVector(k.e2, Math.sin(t) * rr); };
      const th = j => 1 - 0.75 * Math.abs(2 * j / N - 1);   // più spessa al centro, sottile alle punte
      for (let j = 0; j < N; j++) quad(pt(j, r), pt(j, r * (1 - 0.28 * th(j))), pt(j + 1, r), pt(j + 1, r * (1 - 0.28 * th(j + 1))), cl, al);
    }
  }
  geo.setDrawRange(0, n);
  if (n) { geo.attributes.position.needsUpdate = true; geo.attributes.color.needsUpdate = true; }
  mesh.visible = n > 0;
}
export function resetSpearFx() { items.length = 0; pending = false; prevTip = null; build(0); }
// (per i test)
export const spearFxInfo = () => ({lines: items.filter(k => k.kind === 'line').length, waves: items.filter(k => k.kind === 'wave').length, verts: geo.drawRange.count});
// registro dei sistemi (core/systems.js): aggiornamento e pulizia a ogni nuova partita
system({name: 'spearFx', phase: 'post', order: 20, update: updateSpearFx, reset: resetSpearFx});
