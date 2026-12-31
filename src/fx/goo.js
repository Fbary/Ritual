// Ritual — gelatina dello slime: gocce che volano e si spiaccicano a terra, macchie verdi traslucide che si allargano di scatto
// e poi si ritirano svanendo, scintille verdi additive. Usata alla morte (tre gocce che schizzano via dal corpo e finiscono
// intorno, separate, più la pozza sotto il corpo), all'atterraggio del salto e come scia di macchioline mentre saltella.
import {scene} from '../render/world.js';
import {addPool, ghost} from './instanced.js';
import {system} from '../core/systems.js';

const GOO = 0x7fb05e, GOO_DK = 0x5f8a48, GOO_LT = 0xb4dc8a;
// ---------- macchie a terra ----------
const splats = [];
// forma a blob: contorno morbido con lobi irregolari (niente punte), più due o tre goccioline staccate
function blobShape(n = 11) {
  const s = new THREE.Shape(), ph = Math.random() * 6, lobes = 3 + Math.floor(Math.random() * 3);
  for (let k = 0; k <= n; k++) {
    const a = k / n * Math.PI * 2, r = 0.82 + 0.16 * Math.sin(a * lobes + ph) + Math.random() * 0.08;
    k ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  return s;
}
function getSplat() {
  let S = splats.find(s => s.life <= 0);
  if (!S) {
    const g = new THREE.Group(), base = new THREE.MeshBasicMaterial({color: GOO_DK, transparent: true, depthWrite: false}),
      top = new THREE.MeshBasicMaterial({color: GOO, transparent: true, depthWrite: false}),
      shine = new THREE.MeshBasicMaterial({color: GOO_LT, transparent: true, depthWrite: false});
    g.add(new THREE.Mesh(new THREE.ShapeGeometry(blobShape()), base));                                    // bordo scuro
    const t = new THREE.Mesh(new THREE.ShapeGeometry(blobShape()), top); t.scale.setScalar(0.8); t.position.z = 0.001; g.add(t);
    const h = new THREE.Mesh(new THREE.CircleGeometry(0.2, 6), shine); h.position.set(-0.22, 0.2, 0.002); g.add(h);   // riflesso
    for (let k = 0; k < 3; k++) {
      const d = new THREE.Mesh(new THREE.CircleGeometry(0.1 + Math.random() * 0.08, 6), top);
      const a = Math.random() * Math.PI * 2, r = 1.1 + Math.random() * 0.4; d.position.set(Math.cos(a) * r, Math.sin(a) * r, 0.001); g.add(d);
    }
    g.rotation.x = -Math.PI / 2; g.visible = false; scene.add(g);
    S = {g, mats: [base, top, shine], life: 0, y: 0.016 + (splats.length % 10) * 0.0006};
    splats.push(S);
  }
  return S;
}
// macchia in (x, z) di raggio r: si allarga in IN s con un piccolo rimbalzo, resta HOLD s, poi si ritira svanendo in OUT s
export function gooSplat(x, z, r, hold = 0.8, out = 0.9) {
  const S = getSplat();
  S.x = x; S.z = z; S.r = r; S.t = 0; S.hold = hold; S.out = out; S.life = 0.14 + hold + out;
  S.g.position.set(x, S.y, z); S.g.rotation.z = Math.random() * 6; S.g.scale.setScalar(0.01); S.g.visible = true;
  return S;
}
// ---------- gocce in volo ----------
const globGeo = new THREE.IcosahedronGeometry(0.26, 0), globMat = new THREE.MeshLambertMaterial({color: GOO, transparent: true, opacity: 0.85, flatShading: true});
const globs = [];
// goccia da (x, y, z) a (tx, tz) in T s con un arco alto h; all'arrivo la macchia di raggio r e qualche scintilla
export function gooGlob(x, y, z, tx, tz, r = 0.6, T = 0.42, h = 1.2) {
  let G = globs.find(g => !g.on);
  if (!G) { G = {m: new THREE.Mesh(globGeo, globMat)}; G.m.castShadow = true; scene.add(G.m); globs.push(G); }
  Object.assign(G, {on: true, t: 0, x, y, z, tx, tz, r, T, h});
  G.m.visible = true; G.m.position.set(x, y, z);
}
// ---------- scintille verdi additive ----------
const sparks = [];
export function gooBurst(x, y, z, n = 14, sp = 4) {
  for (let i = 0; i < n; i++) {
    let k = sparks.find(s => s.life <= 0);
    if (!k) {
      k = {m: ghost(addPool, 'ico', [1, 1, 1], {color: new THREE.Color(0x3cb81e), opacity: 1}), v: new THREE.Vector3(), life: 0};   // additive, istanziate (fx/instanced.js)
      sparks.push(k);
    }
    const a = Math.random() * Math.PI * 2, v = sp * (0.4 + Math.random() * 0.8);
    k.m.position.set(x, y, z); k.v.set(Math.sin(a) * v, 2 + Math.random() * 3.5, Math.cos(a) * v);
    k.life = k.max = 0.4 + Math.random() * 0.35; k.s = 0.14 + Math.random() * 0.16; k.m.visible = true;
  }
}
export function updateGoo(dt) {
  for (const G of globs) {
    if (!G.on) continue;
    G.t += dt; const u = Math.min(1, G.t / G.T);
    G.m.position.set(G.x + (G.tx - G.x) * u, G.y * (1 - u) + 4 * u * (1 - u) * G.h, G.z + (G.tz - G.z) * u);
    const st = 1 + 0.35 * Math.sin(u * Math.PI);   // si allunga in volo
    G.m.scale.set(1 / Math.sqrt(st), st, 1 / Math.sqrt(st)); G.m.rotation.y += dt * 8;
    if (u >= 1) { G.on = false; G.m.visible = false; gooSplat(G.tx, G.tz, G.r, 0.9, 1.0); gooBurst(G.tx, 0.15, G.tz, 6, 2.2); }
  }
  for (const S of splats) {
    if (S.life <= 0) continue;
    S.t += dt; S.life -= dt;
    if (S.life <= 0) { S.g.visible = false; continue; }
    let sc, op = 1;
    if (S.t < 0.14) { const u = S.t / 0.14; sc = u < 0.7 ? 1.15 * u / 0.7 : 1.15 - 0.15 * (u - 0.7) / 0.3; }   // splat: di scatto, con rimbalzo
    else if (S.t < 0.14 + S.hold) sc = 1;
    else { const u = (S.t - 0.14 - S.hold) / S.out; sc = 1 - 0.45 * u; op = 1 - u; }   // si ritira e svanisce
    S.g.scale.setScalar(Math.max(0.01, sc * S.r));
    S.mats[0].opacity = 0.8 * op; S.mats[1].opacity = 0.85 * op; S.mats[2].opacity = 0.6 * op;
  }
  for (const k of sparks) {
    if (k.life <= 0) continue;
    k.life -= dt;
    if (k.life <= 0) { k.m.visible = false; continue; }
    const u = 1 - k.life / k.max;
    k.v.y -= 9 * dt; k.v.x *= 1 - 2 * dt; k.v.z *= 1 - 2 * dt;
    k.m.position.addScaledVector(k.v, dt); if (k.m.position.y < 0.05) { k.m.position.y = 0.05; k.v.y = 0; }
    k.m.scale.setScalar(k.s * (1 - 0.6 * u)); k.m.material.opacity = 1 - u * u;
  }
}
export function resetGoo() {
  for (const G of globs) { G.on = false; G.m.visible = false; }
  for (const S of splats) { S.life = 0; S.g.visible = false; }
  for (const k of sparks) { k.life = 0; k.m.visible = false; }
}
// stato per i test
export const gooState = () => ({
  globs: globs.filter(g => g.on).length,
  splats: splats.filter(s => s.life > 0).map(s => ({x: s.x, z: s.z, r: s.r})),
  sparks: sparks.filter(k => k.life > 0).length,
  additive: sparks.length ? sparks[0].m.userData.pool.material.blending === THREE.AdditiveBlending : null,
});
// registro dei sistemi (core/systems.js): aggiornamento e pulizia a ogni nuova partita
system({name: 'goo', phase: 'fx', order: 40, update: updateGoo, reset: resetGoo});
