// Ritual — il banco del mercante: cerchi incisi, pilastri con gli oggetti, anello della carica, sezioni che coprono il teschio.
// Solo modelli e pose; quando muoverli lo decide Merchant.js. Un pilastro p tiene anche il suo stato: item, sold, s (scatti 0..1),
// pop (oggetto comparso 0..1), chg / burst / deny (carica dell'acquisto, onda dell'acquisto riuscito, rosso del rifiuto)
import {bakeNode} from '../../render/bake.js';
import {gc, lam, scene} from '../../render/world.js';
import {PIT_R} from '../../render/skull.js';
import {potionIconSvg} from '../../ui/icons.js';
import {SHOP} from '../../data/shop.js';
import {PED_DIST, PED_RAD} from '../../data/tuning/merchant.js';
import {easeInOut, easeOut} from '../../core/math.js';

const SPOTS = [[0, -PED_DIST], [PED_DIST, 0], [0, PED_DIST], [-PED_DIST, 0]];   // nord (in alto sullo schermo), est, sud, ovest
const SEG = [[1.1, 0.75], [0.95, 0.75], [0.8, 0.75]], CAP = [0.95, 0.16];          // tamburi del pilastro: raggio, altezza
const STEP_T = 0.22, STEP_GAP = 0.1;                                              // uno scatto del meccanismo e la pausa dopo
const LID_R = 3.0, LID_H = 0.14;                                                      // sezioni che coprono il teschio (ritagliate a PIT_R)
// chiuse affiorano appena (cima a LID_TOP, il resto è sotto il pavimento): le aree dei colpi e gli effetti a terra restano sopra
const LID_TOP = 0.014;   // sopra i decal del teschio (fino a 0.011), sotto ombre dei pickup (0.02) e aree dei colpi (0.05)

// ---------- cerchi incisi (sempre a terra) ----------
const groove = lam(gc(0x9c7448)), grooveLt = lam(gc(0xb88f5c));
const grooves = new THREE.Group(); scene.add(grooves);
function flatRing(r0, r1, mat, x, z, y, seg = 32) {
  const m = new THREE.Mesh(new THREE.RingGeometry(r0, r1, seg, 1), mat);
  m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.receiveShadow = true; grooves.add(m); return m;
}
for (const [x, z] of SPOTS) {
  flatRing(PED_RAD + 0.02, PED_RAD + 0.24, groove, x, z, 0.009);
  flatRing(0.55, 0.66, grooveLt, x, z, 0.0095, 8);
  for (let i = 0; i < 4; i++) {                       // tacche del meccanismo
    const a = i * Math.PI / 2 + Math.PI / 4, t = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.34), groove);
    t.rotation.x = -Math.PI / 2; t.rotation.z = a; t.position.set(x + Math.sin(a) * 0.86, 0.0095, z + Math.cos(a) * 0.86); grooves.add(t);
  }
}
bakeNode(grooves);   // fermi: una mesh sola

// ---------- pilastri ----------
const stoneA = lam(gc(0xb48a58)), stoneB = lam(gc(0xc49a66)), capMat = lam(gc(0xd8b583));
const glowMat = new THREE.MeshLambertMaterial({color: 0xf2c230, emissive: 0x6a4a00, flatShading: true});
// boccetta: vetro viola scuro col bordo chiaro, tappo, e l'icona della pozione dentro (sempre rivolta alla camera)
const glassMat = new THREE.MeshLambertMaterial({color: 0x2a1458, emissive: 0x120628, transparent: true, opacity: 0.88, depthWrite: false});
const rimMat = new THREE.MeshBasicMaterial({color: 0xdccbff, side: THREE.BackSide});
const corkMat = new THREE.MeshLambertMaterial({color: 0xb98a4a, flatShading: true});
function potionModel(id) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.46, 16, 12), glassMat); body.castShadow = true; g.add(body);
  const rim = new THREE.Mesh(new THREE.SphereGeometry(0.5, 16, 12), rimMat); g.add(rim);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.34, 10), glassMat); neck.position.y = 0.52; g.add(neck);
  const neckRim = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.19, 0.34, 10), rimMat); neckRim.position.y = 0.52; g.add(neckRim);
  const cork = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.14, 8), corkMat); cork.position.y = 0.74; g.add(cork);
  const cv = document.createElement('canvas'); cv.width = cv.height = 128;
  const tex = new THREE.CanvasTexture(cv), img = new Image();
  img.onload = () => { cv.getContext('2d').drawImage(img, 0, 0, 128, 128); tex.needsUpdate = true; };
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(potionIconSvg(id));
  const icon = new THREE.Sprite(new THREE.SpriteMaterial({map: tex, depthWrite: false})); icon.scale.setScalar(0.78); icon.renderOrder = 2; g.add(icon);
  g.scale.setScalar(2); g.position.y = -0.2; return g;
}
const CHG_SEG = 40, CHG_R0 = 1.15, CHG_R1 = 1.45, TOP_Y = SEG.reduce((a, q) => a + q[1], 0) + CAP[1];   // anello della carica, cima del pilastro
export const peds = SPOTS.map(([x, z]) => {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.visible = false; scene.add(g);
  const segs = SEG.map(([r, h], i) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 8), i % 2 ? stoneB : stoneA);
    m.castShadow = true; m.receiveShadow = true; m.rotation.y = Math.PI / 8; g.add(m); return m;
  });
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(CAP[0], CAP[0], CAP[1], 8), capMat);
  cap.castShadow = true; cap.receiveShadow = true; cap.rotation.y = Math.PI / 8; g.add(cap);
  const glow = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.6, 8, 1), glowMat);
  glow.rotation.x = -Math.PI / 2; glow.rotation.z = Math.PI / 8; cap.add(glow); glow.position.y = CAP[1] / 2 + 0.005;
  const hold = new THREE.Group(); g.add(hold);
  const items = {};
  for (const id in SHOP) { items[id] = potionModel(SHOP[id].icon); items[id].visible = false; hold.add(items[id]); }
  // carica dell'acquisto, nel mondo (la stessa cosa dell'anello sul pulsante, che col dito sopra non si vede): un anello sospeso
  // intorno alla cima del pilastro che si riempie dall'alto in senso orario come quello del pulsante (dalla camera si vede tutto:
  // sta sopra la testa del player e fuori dall'oggetto); a carica piena lampeggia e si allarga
  const halo = new THREE.Group(); halo.position.y = TOP_Y + 0.06; halo.visible = false; g.add(halo);
  const track = new THREE.Mesh(new THREE.RingGeometry(CHG_R0, CHG_R1, CHG_SEG, 1),
    new THREE.MeshBasicMaterial({color: 0x2a1c10, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide}));
  const fill = new THREE.Mesh(new THREE.RingGeometry(CHG_R0, CHG_R1, CHG_SEG, 1, Math.PI / 2, Math.PI * 2),
    new THREE.MeshBasicMaterial({color: 0xffd040, transparent: true, depthWrite: false, side: THREE.DoubleSide}));
  for (const m of [track, fill]) { m.rotation.x = -Math.PI / 2; m.renderOrder = 3; halo.add(m); }
  fill.scale.x = -1;   // specchiato: dall'alto in senso orario
  const wave = new THREE.Mesh(new THREE.RingGeometry(CHG_R0, CHG_R1, CHG_SEG, 1),
    new THREE.MeshBasicMaterial({color: 0xffe070, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide}));
  wave.rotation.x = -Math.PI / 2; wave.renderOrder = 3; halo.add(wave);
  return {x, z, g, segs, cap, glow, hold, items, halo, track, fill, wave, chg: 0, burst: 0, deny: 0, item: null, sold: false, s: [0, 0, 0], pop: 0};
});
// posa dei tamburi: s[j] = avanzamento dello scatto j (0 sotto terra, 1 fuori)
export function posePed(p) {
  let base = 0;
  const lowCap = CAP[1] * (1 - p.s[0]);
  for (let i = 0; i < 3; i++) {
    let drop = lowCap;
    for (let j = 0; j <= i; j++) drop += SEG[j][1] * (1 - p.s[j]);
    p.segs[i].position.y = base - drop + SEG[i][1] / 2;
    if (i === 2) p.cap.position.y = base + SEG[2][1] - drop + CAP[1] / 2;
    base += SEG[i][1];
  }
  p.hold.position.y = p.cap.position.y + 1.35;
  p.g.visible = p.s[0] > 0.001;
}

// ---------- sezioni a scorrimento sul teschio ----------
// Il cerchio del teschio è un pozzetto appena incassato (src/render/skull.js: parete interna in ombra fino a PIT_R).
// Le due sezioni escono da sotto la parete, come porte scorrevoli nascoste nello spessore del pavimento:
// sono ritagliate a PIT_R (lo shader scarta ciò che sta fuori), quindi si vedono solo dentro il cerchio.
const lidMat = clipToPit(lam(gc(0xb08654))), lidEdge = clipToPit(lam(gc(0x8f6d45)));
function clipToPit(m) {
  m.onBeforeCompile = sh => {
    sh.uniforms.pitR = {value: PIT_R};
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vPitXZ;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvPitXZ = (modelMatrix * vec4(transformed, 1.0)).xz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vPitXZ;\nuniform float pitR;')
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (length(vPitXZ) > pitR) discard;');
  };
  return m;
}
export const lids = [1, -1].map(side => {
  const g = new THREE.Group(); g.visible = false; scene.add(g);
  // niente ombra: l'ombra della parte nascosta cadrebbe sul pavimento fuori dal cerchio
  const half = new THREE.Mesh(new THREE.CylinderGeometry(LID_R, LID_R, LID_H, 32, 1, false, side > 0 ? 0 : Math.PI, Math.PI), lidMat);
  half.receiveShadow = true; g.add(half);
  const face = new THREE.Mesh(new THREE.BoxGeometry(0.06, LID_H, LID_R * 2), lidEdge); face.position.x = side * 0.03; g.add(face);
  for (const r of [1.2, 2.2]) {   // scanalature sulla faccia superiore
    const ring = new THREE.Mesh(new THREE.RingGeometry(r - 0.07, r + 0.07, 16, 1, side > 0 ? -Math.PI / 2 : Math.PI / 2, Math.PI), lidEdge);
    ring.rotation.x = -Math.PI / 2; ring.position.y = LID_H / 2 + 0.004; g.add(ring);
  }
  return {g, side};
});
// u: 0 aperte (nascoste sotto la parete del pozzetto) → 1 chiuse al centro; scorrono in piano, senza salire
export function poseLids(u) {
  const slide = easeInOut(u);
  for (const l of lids) {
    l.g.visible = u > 0.001;
    l.g.position.set(l.side * PIT_R * (1 - slide), LID_TOP - LID_H / 2, 0);
  }
}

// ---------- stato e movimento dei pilastri ----------
export function resetPed(p) {
  p.s = [0, 0, 0]; p.item = null; p.sold = false; p.chg = p.burst = p.deny = 0;
  posePed(p); hideItems(p);
}
export function stockPed(p, item) { p.item = item; p.sold = false; p.pop = 0; hideItems(p); }
export function hideItems(p) { for (const k in p.items) p.items[k].visible = false; }
// l'oggetto galleggia e ruota piano; venduto rimpicciolisce e sparisce. charge: vedi chargePed
export function animatePed(p, dt, t, charge) {
  const it = p.items[p.item]; if (!it) return;
  for (const k in p.items) p.items[k].visible = k === p.item && p.pop > 0.001;
  const sc = p.sold ? (p.pop = Math.max(0, p.pop - dt * 4)) * 1.6 : easeOut(p.pop);
  it.scale.setScalar(Math.max(0.001, sc) * 1.05);
  it.position.y = Math.sin(t * 2.4 + p.x) * 0.12;
  it.rotation.y = Math.sin(t * 1.3 + p.z) * 0.6 + (p.spin || 0);
  p.glow.visible = !p.sold;
  chargePed(p, dt, t, charge, it);
}
// la carica dell'acquisto sul pilastro: segue la pressione tenuta, lasciata prima si svuota in fretta.
// Tenuta su un oggetto che non si può comprare: l'anello pulsa di rosso. on: si sta tenendo premuto qui · ok: si può comprare · u: 0..1
function chargePed(p, dt, t, {on, ok, u}, it) {
  if (on && ok) p.chg = Math.min(1, u); else p.chg = Math.max(0, p.chg - dt * 5);
  p.deny = on && !ok ? Math.min(1, p.deny + dt * 6) : Math.max(0, p.deny - dt * 4);
  const red = p.deny > 0 && p.chg === 0, n = red ? CHG_SEG : Math.round(p.chg * CHG_SEG);
  p.fill.visible = n > 0; p.fill.geometry.setDrawRange(0, n * 6);
  p.fill.material.color.setHex(red ? 0xe8303a : 0xffd040);
  p.fill.material.opacity = red ? p.deny * (0.45 + 0.3 * Math.sin(t * 18)) : 0.75 + 0.25 * p.chg;
  p.track.material.opacity = 0.4 * Math.max(Math.min(1, p.chg * 6), red ? p.deny : 0);   // il binario scuro dove la luce scorrerà
  if (p.burst > 0) {   // carica piena (l'oggetto è comprato): l'anello lampeggia e si allarga svanendo
    p.burst = Math.max(0, p.burst - dt / 0.45);
    const k = 1 - p.burst; p.wave.scale.setScalar(1 + k * 0.9); p.wave.material.opacity = p.burst;
  } else p.wave.material.opacity = 0;
  p.halo.visible = p.fill.visible || p.burst > 0 || p.track.material.opacity > 0.01;
  if (p.chg > 0) {   // l'oggetto si solleva, si gonfia e gira più svelto mentre si carica
    p.spin = (p.spin || 0) + dt * p.chg * 14; it.position.y += 0.35 * p.chg;
    it.scale.multiplyScalar(1 + 0.12 * p.chg);
  }
}
// salita a scatti, t: secondi dall'inizio della salita; onStep(p) alla fine di ogni scatto. true quando gli oggetti sono comparsi
export function risePeds(t, onStep) {
  for (let j = 0; j < 3; j++) {
    const sv = easeOut((t - j * (STEP_T + STEP_GAP)) / STEP_T);
    for (const p of peds) { if (p.s[j] < 1 && sv >= 1) onStep(p); p.s[j] = sv; }
  }
  peds.forEach(posePed);
  const end = 3 * (STEP_T + STEP_GAP);
  if (t > end) for (const p of peds) p.pop = Math.min(1, (t - end) / 0.25);
  return t > end + 0.3;
}
// rientro, t: secondi dal congedo (dall'ultimo tamburo al primo)
export function sinkPeds(t) {
  for (const p of peds) p.pop = Math.max(0, 1 - t / 0.2);
  for (let j = 0; j < 3; j++) { const sv = 1 - easeOut((t - 0.2 - (2 - j) * 0.2) / 0.18); for (const p of peds) p.s[j] = Math.min(p.s[j], sv); }
  peds.forEach(posePed);
}
// stato della carica di un pilastro (per i test)
export const pedCharge = i => { const p = peds[i]; return {chg: p.chg, burst: p.burst, deny: p.deny, shown: p.halo.visible, arc: p.fill.visible ? p.fill.geometry.drawRange.count / 6 : 0, red: p.fill.material.color.getHex() === 0xe8303a}; };
