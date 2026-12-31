// Ritual — il mercante: lo si chiama con la sua scheda tra i favor (slot di supporto, solo se le monete bastano per la cosa più economica).
// Scelta la scheda il mondo entra subito nel suo presagio (fx/omen.js); lui arriva alla fine dell'ondata in corso, al posto della pausa
// (subito, se l'ondata è già finita). Il presagio svanisce quando suona la campana.
// Durante la partita i quattro pilastri del negozio sono cerchi incisi a terra (nord, sud, est, ovest, a PED_DIST dal centro).
// Arrivo: comandi fermi, due sezioni a scorrimento chiudono il centro (il teschio resta carico ma spento), la camera si allarga
// sull'arena, il mercante compare sul cerchio interno, nel punto diagonale più lontano dal player, i pilastri emergono a scatti (chi è sopra un cerchio viene
// spinto piano verso il centro prima che salgano) e sopra ciascuno galleggia l'oggetto in vendita (due cuori e due scudi).
// Negozio: vicino a un pilastro la camera stringe e si apre la scheda; tenendo premuto l'attacco si compra (BUY_T).
// Un colpo alla campana lo congeda: si dissolve, i pilastri rientrano, il centro si riapre e riparte la regia delle ondate.
import {bakeNode} from '../render/bake.js';
import {game} from '../core/game.js';
import {StateMachine} from '../core/StateMachine.js';
import {angDiff} from '../core/math.js';
import {BODY_R, BUY_T, MERCHANT_PRICE, MERCHANT_PRICE_STEP, MERCHANT_R, MERCHANT_ZOOM, BELL_OFF, BELL_GLOW_T, PED_DIST, PED_NEAR, PED_RAD} from '../data/tuning.js';
import {gc, lam, scene} from '../render/world.js';
import {PIT_R} from '../render/skull.js';
import {cboxGeo, prismGeo, wedgeGeo} from '../entities/hero.js';
import {emitPuff} from '../fx/fire.js';
import {P} from '../entities/Player.js';
import {potionIconSvg, potionSvg} from '../ui/icons.js';
import {POTIONS} from '../data/potions.js';
import {emitEnergy} from './skull-charge.js';
import {showCoins} from './pickups.js';
import {camera} from '../render/camera.js';
import {resetOmen, setOmen} from '../fx/omen.js';
import {shake} from '../core/juice.js';
import {emitSparks} from '../fx/sparks.js';

const SPOTS = [[0, -PED_DIST], [PED_DIST, 0], [0, PED_DIST], [-PED_DIST, 0]];   // nord (in alto sullo schermo), est, sud, ovest
const SEG = [[1.1, 0.75], [0.95, 0.75], [0.8, 0.75]], CAP = [0.95, 0.16];          // tamburi del pilastro: raggio, altezza
const STEP_T = 0.22, STEP_GAP = 0.1;                                              // uno scatto del meccanismo e la pausa dopo
const ITEMS = {
  heart: {name: 'Health Potion', desc: 'Restore one heart.', svg: potionSvg('health'), cls: 'mpot'},   // si beve subito (non a cariche)
  shield: {name: 'Shield Oil', desc: 'Repairs one notch of your shield.', svg: potionSvg('oil'), cls: 'mpot'},   // solo con uno scudo addosso (stock)
};
for (const [id, d] of Object.entries(POTIONS)) ITEMS[id] = {name: d.name, desc: d.desc, svg: potionSvg(id), cls: 'mpot', potion: true};
const POTION_IDS = Object.keys(POTIONS);
const LID_R = 3.0, LID_H = 0.14;                                                      // sezioni che coprono il teschio (ritagliate a PIT_R)
// chiuse affiorano appena (cima a LID_TOP, il resto è sotto il pavimento): le aree dei colpi e gli effetti a terra restano sopra
const LID_TOP = 0.014;   // sopra i decal del teschio (fino a 0.011), sotto ombre dei pickup (0.02) e aree dei colpi (0.05)
const easeOut = u => 1 - Math.pow(1 - Math.min(1, Math.max(0, u)), 3);
const easeInOut = u => { u = Math.min(1, Math.max(0, u)); return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2; };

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
const tagLayer = document.createElement('div'); tagLayer.className = 'mtags'; document.body.appendChild(tagLayer);
const card = document.createElement('div'); card.className = 'mcard'; card.hidden = true; tagLayer.appendChild(card);   // scheda dell'oggetto vicino (in alto al centro)
const CHG_SEG = 40, CHG_R0 = 1.15, CHG_R1 = 1.45, TOP_Y = SEG.reduce((a, q) => a + q[1], 0) + CAP[1];   // anello della carica, cima del pilastro
const peds = SPOTS.map(([x, z]) => {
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
  const items = {heart: potionModel('health'), shield: potionModel('oil')};
  for (const id of POTION_IDS) items[id] = potionModel(id);
  for (const k in items) { items[k].visible = false; hold.add(items[k]); }
  const tag = document.createElement('div'); tag.className = 'mtag'; tag.hidden = true; tagLayer.appendChild(tag);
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
  return {x, z, g, segs, cap, glow, hold, items, tag, halo, track, fill, wave, chg: 0, burst: 0, deny: 0, item: null, sold: false, s: [0, 0, 0], pop: 0};
});
const TOP = SEG.reduce((a, s) => a + s[1], 0) + CAP[1];
// posa dei tamburi: s[j] = avanzamento dello scatto j (0 sotto terra, 1 fuori)
function posePed(p) {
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
const lids = [1, -1].map(side => {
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
function poseLids(u) {
  const slide = easeInOut(u);
  for (const l of lids) {
    l.g.visible = u > 0.001;
    l.g.position.set(l.side * PIT_R * (1 - slide), LID_TOP - LID_H / 2, 0);
  }
}

// ---------- lo spirito del mercante ----------
// viandante incappucciato viola, etereo, nello stile faccettato dei personaggi (hero.js): veste a prismi che si stringe e sfuma
// in tre fasce sempre più trasparenti con l'orlo a brandelli, niente gambe (la coda si scioglie in particelle); cappuccio profondo
// a punta col volto nel buio e due occhi chiari, mantellina con fermaglio, fusciacca dorata, borse di cuoio e una moneta d'oro al collo;
// maniche a campana e mani grandi spettrali. Un'aura di particelle viola tutto intorno.
const ghost = (color, emissive, opacity, depthWrite = true) => new THREE.MeshLambertMaterial({color, emissive, transparent: true, opacity, depthWrite});
const spiritMat = ghost(0x5a2e8a, 0x1a0832, 0.88), spiritDk = ghost(0x3a1a5a, 0x100420, 0.88);
const spiritFade = [0.7, 0.42, 0.2].map(o => ghost(0x4e2680, 0x1a0832, o, false));   // veste bassa e brandelli: si fondono con la coda
const handMat = ghost(0xcdb8f0, 0x2a1250, 0.85);
const GHOSTS = [spiritMat, spiritDk, ...spiritFade, handMat].map(m => [m, m.opacity]);   // opacità piene (dimezzate mentre lo si attraversa)
const voidMat = new THREE.MeshBasicMaterial({color: 0x120818});
const eyeMat = new THREE.MeshBasicMaterial({color: 0xf2d4ff});
const sashMat = lam(0xd9a441), coinMat = lam(0xe8b830), pouchMat = lam(0x5a3a24);
const M = {g: new THREE.Group(), body: new THREE.Group()};
{
  M.g.add(M.body);
  const put = (geo, mat, x, y, z, parent = M.body, shadow = true) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = shadow; parent.add(m); return m;
  };
  // veste: busto largo sulle spalle, poi si stringe e sfuma
  put(prismGeo(0.36, 0.44, 0.5, 8, 1.12, 0.82), spiritMat, 0, 1.28, 0);
  put(prismGeo(0.44, 0.36, 0.3, 8, 1.12, 0.82), spiritMat, 0, 0.88, 0);
  put(prismGeo(0.36, 0.26, 0.3, 8, 1.1, 0.82), spiritFade[0], 0, 0.58, 0, M.body, false);
  put(prismGeo(0.26, 0.16, 0.26, 8, 1.05, 0.82), spiritFade[1], 0, 0.3, 0, M.body, false);
  for (let i = 0; i < 8; i++) {   // brandelli dell'orlo
    const a = (i + 0.5) / 8 * Math.PI * 2, h = 0.22 + (i % 3) * 0.08;
    put(prismGeo(0.06, 0, h, 4, 1.4, 0.6), spiritFade[2], Math.sin(a) * 0.315, 0.15 - h / 2, Math.cos(a) * 0.246, M.body, false).rotation.y = a;
  }
  put(prismGeo(0.46, 0.46, 0.08, 8, 1.1, 0.82), sashMat, 0, 1.0, 0);                       // fusciacca
  put(prismGeo(0.5, 0.56, 0.2, 8, 1.1, 0.9), spiritDk, 0, 1.5, 0);                          // mantellina
  put(prismGeo(0.07, 0.07, 0.06, 6), coinMat, 0, 1.53, 0.46).rotation.x = Math.PI / 2;      // fermaglio
  // cappuccio con il volto in ombra e due occhi chiari
  const hood = new THREE.Group(); hood.position.y = 1.86; M.body.add(hood);
  put(prismGeo(0.3, 0.38, 0.58, 8, 1, 1.05), spiritMat, 0, 0, -0.02, hood);
  put(prismGeo(0.28, 0.3, 0.1, 8, 1, 1.05), spiritDk, 0, -0.27, 0, hood);
  put(cboxGeo(0.48, 0.42, 0.42, 0.1), voidMat, 0, -0.04, 0.3, hood);
  put(wedgeGeo(0.6, 0.12, 0.14, 0.4, 0.04), spiritMat, 0, 0.2, 0.31, hood);                 // bordo sulla fronte
  M.eyes = [-1, 1].map(s => { const e = put(new THREE.BoxGeometry(0.1, 0.06, 0.02), eyeMat, s * 0.11, -0.02, 0.36, hood); e.rotation.z = s * 0.25; return e; });
  put(prismGeo(0, 0.17, 0.5, 6), spiritMat, 0, 0.22, -0.32, hood).rotation.x = -1.95;      // punta che ricade
  // borse alla cintura e moneta d'oro al collo
  put(cboxGeo(0.18, 0.2, 0.2, 0.12), pouchMat, -0.32, 0.9, 0.28); put(new THREE.BoxGeometry(0.16, 0.04, 0.13), sashMat, -0.32, 1.0, 0.28);
  put(cboxGeo(0.14, 0.16, 0.16, 0.1), pouchMat, 0.36, 0.9, 0.24);
  for (const s of [-1, 1]) put(new THREE.BoxGeometry(0.03, 0.34, 0.02), pouchMat, s * 0.09, 1.38, 0.38).rotation.z = -s * 0.35;
  put(prismGeo(0.1, 0.1, 0.04, 8), coinMat, 0, 1.2, 0.4).rotation.x = Math.PI / 2;
  // maniche a campana con mani grandi
  const arm = x => {
    const p = new THREE.Group(); p.position.set(x, 1.45, 0); M.body.add(p);
    put(prismGeo(0.13, 0.12, 0.2, 6), spiritMat, 0, -0.06, 0, p);
    put(prismGeo(0.12, 0.2, 0.42, 6), spiritMat, 0, -0.34, 0, p);
    put(prismGeo(0.2, 0.2, 0.05, 6), sashMat, 0, -0.57, 0, p);
    put(cboxGeo(0.2, 0.18, 0.2, 0.2), handMat, 0, -0.68, 0, p);
    return p;
  };
  M.armL = arm(-0.52); M.armR = arm(0.52);
  M.g.visible = false; scene.add(M.g);
}
// palo da tempietto con la campana: compare con lo spirito, accanto a lui. Si suona con un attacco.
// Base di pietra a gradini, palo faccettato con fasce di ferro, braccio con la saetta, nastro viola annodato;
// in cima una gemma viola che pulsa per richiamare l'occhio. Tutto scalato di BELL_SCALE
const wood = lam(0x7a4a26), woodDk = lam(0x4a2c16), iron = lam(0x3a3e44), stone = lam(0x9a8a72), stoneDk = lam(0x7a6c58),
  ribbon = lam(0x8a5cf0), goldTrim = lam(0xd9a441);
const bellMat = new THREE.MeshLambertMaterial({color: 0xe8b830, emissive: 0x3a2400, flatShading: true});
const gemMat = new THREE.MeshLambertMaterial({color: 0x9a6cf5, emissive: 0x3a1880, flatShading: true});
const gemGlowMat = new THREE.MeshBasicMaterial({color: 0x7a3cff, transparent: true, opacity: 0, depthWrite: false});
const BELL = {g: new THREE.Group(), swing: new THREE.Group(), gem: null, glow: null, t: 0};
export const BELL_SCALE = 1.2, BELL_ARM = 0.7;   // il gancio della campana sul braccio (x locale, verso lo spirito)
{
  const put = (geo, mat, x, y, z, parent = BELL.g) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m; };
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  put(cboxGeo(0.62, 0.7, 0.14, 0.62), stoneDk, 0, 0.07, 0); put(cboxGeo(0.44, 0.5, 0.14, 0.44), stone, 0, 0.21, 0);
  put(prismGeo(0.1, 0.12, 2.5, 6), wood, 0, 1.5, 0);
  for (const y of [0.42, 1.2, 2.2]) put(prismGeo(0.125, 0.125, 0.06, 6), iron, 0, y, 0);
  put(cboxGeo(0.98, 0.98, 0.12, 0.14), wood, 0.45, 2.55, 0);                         // braccio
  put(box(0.07, 0.6, 0.08), woodDk, 0.2, 2.28, 0).rotation.z = 0.8;                    // saetta di rinforzo
  put(box(0.06, 0.06, 0.18), iron, BELL_ARM, 2.49, 0);                                // gancio
  put(prismGeo(0.13, 0.13, 0.08, 6), ribbon, 0, 1.75, 0);                             // nastro annodato, con due code
  for (const [x, rz, h] of [[0.08, -0.35, 0.42], [0.14, -0.15, 0.32]]) put(box(0.07, h, 0.02), ribbon, x, 1.55, 0.12).rotation.z = rz;
  // pinnacolo: collarino d'oro e gemma viola faccettata
  put(prismGeo(0.14, 0.11, 0.07, 6), goldTrim, 0, 2.78, 0); put(prismGeo(0.09, 0.14, 0.05, 6), goldTrim, 0, 2.84, 0);
  BELL.gem = put(new THREE.OctahedronGeometry(0.15, 0), gemMat, 0, 3.0, 0); BELL.gem.scale.set(0.85, 1.35, 0.85); BELL.gem.rotation.y = 0.4;
  BELL.glow = put(new THREE.OctahedronGeometry(0.15, 0), gemGlowMat, 0, 3.0, 0); BELL.glow.castShadow = false; BELL.glow.rotation.y = 0.4;
  // la campana: profilo a tornio (labbro svasato, fianco, spalla), anello in cima, batacchio a palla
  BELL.swing.position.set(BELL_ARM, 2.43, 0); BELL.g.add(BELL.swing);
  put(box(0.035, 0.2, 0.035), iron, 0, -0.08, 0, BELL.swing);
  const pts = [[0, -0.06], [0.26, -0.17], [0.33, -0.22], [0.355, -0.2], [0.32, -0.16], [0.24, -0.06], [0.2, 0.08], [0.18, 0.22], [0.13, 0.29], [0, 0.3]]
    .map(([x, y]) => new THREE.Vector2(x, y));   // dal basso verso l'alto: le facce guardano fuori
  const lathe = new THREE.LatheGeometry(pts, 8); lathe.rotateY(Math.PI / 8);
  put(lathe, bellMat, 0, -0.52, 0, BELL.swing);
  put(new THREE.TorusGeometry(0.06, 0.022, 4, 6), bellMat, 0, -0.19, 0, BELL.swing);
  put(prismGeo(0.035, 0.035, 0.16, 6), iron, 0, -0.7, 0, BELL.swing);
  put(new THREE.IcosahedronGeometry(0.06, 0), iron, 0, -0.8, 0, BELL.swing);
  BELL.g.visible = false; scene.add(BELL.g);
}
// la gemma pulsa sempre mentre il paletto è in scena: si gonfia, si accende e un alone viola le cresce intorno
function pulseGem(dt) {
  const k = 0.5 - 0.5 * Math.cos((BELL.t += dt) * Math.PI * 2 / 1.3);
  BELL.gem.scale.set(0.85, 1.35, 0.85).multiplyScalar(1 + 0.25 * k);
  gemMat.emissive.setRGB(0.12 + 0.22 * k, 0.04 + 0.08 * k, 0.3 + 0.5 * k);
  BELL.glow.scale.set(1.4, 2.0, 1.4).multiplyScalar(1 + 0.6 * k); gemGlowMat.opacity = 0.04 + 0.4 * k;
}
export const bellGem = () => ({level: gemGlowMat.opacity, scale: BELL.gem.scale.x / 0.85});
// fumetto sopra lo spirito: frasi brevissime, anche spezzate in due battute
const bubble = document.createElement('div'); bubble.className = 'mbubble'; bubble.hidden = true; document.body.appendChild(bubble);
const LINE_T = 1.9;   // s per battuta
export const SAY = {
  hello: ['Take what you need.', 'Or ring the bell.'],
  done: ['Ready?', 'Ring the bell.'],
  notMe: ['Not me.', 'The bell.'],
};
// ---------- regia ----------
// La visita è una tabella di stati (STATES in fondo, core/StateMachine.js): off → arrive → open → leave → off.
// Stato in phase; t: secondi dall'arrivo (riparte al congedo)
export class Merchant {
  constructor() {
    this.peds = peds; this.lids = lids;
    this.sm = new StateMachine(this, STATES, {key: 'phase', timer: 't', name: 'mercante'});
    this.reset();
  }
  go(phase, t) { this.sm.go(phase, t); }
  reset() {
    this.called = false; resetOmen();
    this.go('off', 0); this.visit = 0; this.onDone = null; this.strikeT = -1; this.near = null; this.locked = false;
    this.lines = []; this.lineT = 0; this.saidDone = false; this.openT = 0; this.ringT = -1; this.passT = 0;
    bubble.hidden = true; BELL.g.visible = false;
    this.lidU = 0; poseLids(0);
    card.hidden = true;
    for (const p of peds) { p.s = [0, 0, 0]; p.item = null; p.sold = false; p.chg = p.burst = p.deny = 0; p.tag.hidden = true; posePed(p); for (const k in p.items) p.items[k].visible = false; }
    M.g.visible = false; this.mx = 0; this.mz = 0;
  }
  get active() { return this.phase !== 'off'; }
  get coversSkull() { return this.lidU > 0.05; }
  get shopping() { return this.phase === 'open'; }   // negozio aperto
  price(item) { return MERCHANT_PRICE[item] + MERCHANT_PRICE_STEP * this.visit; }
  get cheapest() { return Math.min(...Object.keys(MERCHANT_PRICE).map(i => this.price(i))); }
  // la sua scheda può uscire: non è già chiamato né qui, e le monete bastano almeno per la cosa più economica
  get canCall() { return !this.called && !this.active && game.coins >= this.cheapest; }
  // scelta la scheda: presagio subito, lui arriva a fine ondata (vedi WaveDirector)
  call() { this.called = true; setOmen(true); }
  // merce della visita: Health Potion, Shield Oil e due pozioni a cariche diverse (fra quelle in vendita adesso), in posizioni a caso
  stock() {
    const pots = POTION_IDS.filter(id => POTIONS[id].ok()).sort(() => Math.random() - 0.5);
    // lo Shield Oil solo se all'arrivo il player ha uno scudo addosso (almeno una tacca); al suo posto una pozione in più
    const items = P.shieldHp > 0 ? ['heart', 'shield', ...pots.slice(0, 2)] : ['heart', ...pots];
    while (items.length < 4) items.push('heart');
    return items.sort(() => Math.random() - 0.5);
  }
  // arriva: done viene chiamato quando se ne va
  arrive(done) { this.onDone = done; this.go('arrive'); }
  // congedo: la campana è stata suonata
  leave() { if (this.shopping) this.go('leave'); }
  puff(x, z, n) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, r = Math.random() * 0.7;
      emitPuff('spirit', x + Math.cos(a) * r, 0.3 + Math.random() * 2, z + Math.sin(a) * r, Math.cos(a) * 1.2, 0.6 + Math.random(), Math.sin(a) * 1.2, 0.9, 0.5);
    }
  }
  // particelle viola: la coda in cui si scioglie la veste e un'aura che gli gira intorno
  wisps(dt, by) {
    const k = M.g.scale.x, s = k / 1.25, x = this.mx, z = this.mz;   // k: scala del modello (le misure sono locali), s: 0..1 mentre compare
    for (let n = Math.floor(dt * 34 + Math.random()); n > 0; n--) {   // coda: fitta, appena sotto l'orlo, scende e si allarga
      const a = Math.random() * Math.PI * 2, r = Math.random() * 0.32 * k;
      emitPuff('wisp', x + Math.cos(a) * r, (by + 0.05 + Math.random() * 0.4) * k, z + Math.sin(a) * r,
        Math.cos(a) * 0.5, -0.35 - Math.random() * 0.3, Math.sin(a) * 0.5, 0.7, (0.12 + Math.random() * 0.1) * s);
    }
    for (let n = Math.floor(dt * 30 + Math.random()); n > 0; n--) {   // aura: tutto intorno, sale piano girando
      const a = Math.random() * Math.PI * 2, r = (0.7 + Math.random() * 0.5) * k;
      emitPuff('wisp', x + Math.cos(a) * r, (by + 0.4 + Math.random() * 2.1) * k, z + Math.sin(a) * r,
        -Math.sin(a) * 0.9, 0.25 + Math.random() * 0.3, Math.cos(a) * 0.9, 1.2, (0.09 + Math.random() * 0.08) * s);
    }
  }
  say(lines) { this.lines = lines.slice(); this.lineT = 0; this.showLine(); }
  showLine() {
    if (!this.lines.length) { bubble.hidden = true; return; }
    bubble.textContent = this.lines[0]; bubble.hidden = false;
    bubble.classList.remove('pop'); void bubble.offsetWidth; bubble.classList.add('pop');
  }
  // il player attacca: se la campana è a portata ci si gira e la si suona; sullo spirito il colpo passa attraverso.
  // Restituisce l'angolo verso cui girarsi (o null)
  strike(face) {
    if (!this.shopping || this.strikeT >= 0) return null;
    const reach = P.stats.get('atkRange') + 1;
    // fra campana e spirito a portata, quello più in linea con la direzione del colpo
    let best = null, bd = Math.PI * 0.75;
    for (const [on, x, z] of [['bell', this.bx, this.bz], ['spirit', this.mx, this.mz]]) {
      const dx = x - P.pos.x, dz = z - P.pos.z, a = Math.atan2(dx, dz), d = angDiff(face, a);
      if (Math.hypot(dx, dz) < reach && d < bd) { bd = d; best = [on, a]; }
    }
    if (!best) return null;
    this.strikeT = 0.14; this.strikeOn = best[0];   // il colpo arriva a metà fendente
    return best[1];
  }
  ring() {
    this.ringT = 0; this.locked = true; this.lines = []; bubble.hidden = true;
    emitSparks(this.hx, 2.3, this.hz, 14); emitEnergy(this.hx, this.hz, 22, 0.6, 5, 'gold');
    shake(0.18);
    game.events.emit('merchantBell');
  }
  passThrough() {   // colpito lo spirito: tremola, il colpo passa, e indica la campana
    this.passT = 0.5; this.puff(this.mx, this.mz, 6);
    this.say(SAY.notMe);
  }
  // pilastro vicino al player con l'oggetto ancora in vendita (null altrimenti)
  nearPed() {
    if (!this.shopping) return null;
    let best = null, bd = PED_NEAR;
    for (const p of peds) { const d = Math.hypot(P.pos.x - p.x, P.pos.z - p.z); if (d < bd) { bd = d; best = p; } }
    return best;
  }
  status(p) {
    if (p.sold) return 'sold';
    if (!ITEMS[p.item].potion && (p.item === 'heart' ? game.hp >= game.maxHp : P.shieldHp >= P.shieldMax)) return 'full';
    return game.coins >= this.price(p.item) ? 'ok' : 'poor';
  }
  // l'attacco va al negozio? (vicino a un pilastro: tenere premuto compra, niente fendente)
  buyTarget() { const p = this.nearPed(); return p && !p.sold ? p : null; }
  buy(p = this.buyTarget()) {
    if (!p || this.status(p) !== 'ok') return false;
    game.coins -= this.price(p.item); showCoins(); game.hud.coinPop(); this.payFx();
    if (p.item === 'heart') { game.hp = Math.min(game.maxHp, game.hp + 1); game.hud.flyHeart({x: p.x, z: p.z}); }
    else if (p.item === 'shield') P.gainShield(1);
    else { game.potions.add(p.item); game.potions.fly(p.item, p.x, p.hold.position.y, p.z); }
    p.sold = true; p.pop = 1; p.burst = 1; p.chg = 0;
    emitSparks(p.x, p.hold.position.y, p.z, 12); emitEnergy(p.x, p.z, 16, 0.6, 5, 'gold');
    game.events.emit('merchantBuy', {item: p.item});
    return true;
  }
  update(dt) {
    if (this.phase === 'off') return;
    this.t += dt;
    const t = this.t;
    this.sm.update(dt);
    // pilastri alzati: corpi solidi; il mercante pure
    if (this.sm.def.solid) for (const p of peds) if (p.s[0] > 0.5) this.solid(p.x, p.z, PED_RAD + BODY_R);
    if (M.g.visible) {   // lo spirito fluttua (lo si attraversa); il paletto è solido
      M.g.rotation.y = Math.atan2(P.pos.x - this.mx, P.pos.z - this.mz);
      M.body.position.y = 0.55 + Math.sin(t * 1.8) * 0.15;
      M.armL.rotation.x = -0.3 + Math.sin(t * 1.8 + 1) * 0.12; M.armR.rotation.x = -0.3 - Math.sin(t * 1.8 + 1) * 0.12;
      if (this.passT > 0) { this.passT -= dt; M.body.position.x = Math.sin(this.passT * 60) * 0.12 * (this.passT / 0.5); } else M.body.position.x = 0;
      const fade = this.passT > 0 ? 0.5 : 1;
      for (const [m, o] of GHOSTS) m.opacity = o * fade;
      this.wisps(dt, M.body.position.y);
    }
    if (BELL.g.visible) { this.solid(this.bx, this.bz, 0.35 + BODY_R); pulseGem(dt); }
    // fumetto: una battuta per volta, sopra lo spirito
    if (this.lines.length) {
      this.lineT += dt;
      if (this.lineT > LINE_T) { this.lines.shift(); this.lineT = 0; this.showLine(); }
    }
    if (!bubble.hidden) {
      const v = new THREE.Vector3(this.mx, 4.1, this.mz).project(camera);   // ben staccato sopra la testa
      bubble.style.transform = `translate(${((v.x + 1) / 2 * innerWidth).toFixed(1)}px,${((1 - v.y) / 2 * innerHeight).toFixed(1)}px) translate(-50%,-100%)`;
    }
    // oggetti che galleggiano e ruotano piano
    this.near = this.nearPed();
    for (const p of peds) {
      const it = p.items[p.item]; if (!it) continue;
      for (const k in p.items) p.items[k].visible = k === p.item && p.pop > 0.001;
      const sc = p.sold ? (p.pop = Math.max(0, p.pop - dt * 4)) * 1.6 : easeOut(p.pop);
      it.scale.setScalar(Math.max(0.001, sc) * 1.05);
      it.position.y = Math.sin(t * 2.4 + p.x) * 0.12;
      it.rotation.y = Math.sin(t * 1.3 + p.z) * 0.6 + (p.spin || 0);
      p.glow.visible = !p.sold;
      this.chargeFx(p, dt, it);
    }
    this.renderTags();
  }
  // la carica dell'acquisto sul pilastro: segue la pressione tenuta (h.t / BUY_T), lasciata prima si svuota in fretta.
  // Tenuta su un oggetto che non si può comprare: l'anello pulsa di rosso
  chargeFx(p, dt, it) {
    const h = game.input.held, on = this.shopping && this.near === p && h && h.buy && !h.fired && !p.sold;
    const ok = on && this.status(p) === 'ok';
    if (ok) p.chg = Math.min(1, h.t / BUY_T); else p.chg = Math.max(0, p.chg - dt * 5);
    p.deny = on && !ok ? Math.min(1, p.deny + dt * 6) : Math.max(0, p.deny - dt * 4);
    const red = p.deny > 0 && p.chg === 0, n = red ? CHG_SEG : Math.round(p.chg * CHG_SEG);
    p.fill.visible = n > 0; p.fill.geometry.setDrawRange(0, n * 6);
    p.fill.material.color.setHex(red ? 0xe8303a : 0xffd040);
    p.fill.material.opacity = red ? p.deny * (0.45 + 0.3 * Math.sin(this.t * 18)) : 0.75 + 0.25 * p.chg;
    p.track.material.opacity = 0.4 * Math.max(Math.min(1, p.chg * 6), red ? p.deny : 0);   // il binario scuro dove la luce scorrerà
    if (p.burst > 0) {   // carica piena (l'oggetto è comprato): l'anello lampeggia e si allarga svanendo
      p.burst = Math.max(0, p.burst - dt / 0.45);
      const u = 1 - p.burst; p.wave.scale.setScalar(1 + u * 0.9); p.wave.material.opacity = p.burst;
    } else p.wave.material.opacity = 0;
    p.halo.visible = p.fill.visible || p.burst > 0 || p.track.material.opacity > 0.01;
    if (it && p.chg > 0) {   // l'oggetto si solleva, si gonfia e gira più svelto mentre si carica
      p.spin = (p.spin || 0) + dt * p.chg * 14; it.position.y += 0.35 * p.chg;
      it.scale.multiplyScalar(1 + 0.12 * p.chg);
    }
  }
  // monete che volano dal contatore al mercante
  payFx() {
    const from = game.hud.coinBox.getBoundingClientRect(), v = new THREE.Vector3(this.mx, 1.6, this.mz).project(camera);
    const tx = (v.x + 1) / 2 * innerWidth, ty = (1 - v.y) / 2 * innerHeight;
    for (let i = 0; i < 4; i++) {
      const f = document.createElement('div'); f.className = 'ci flycoin';
      f.style.transform = `translate(${from.left + 10}px,${from.top + 10}px)`; f.style.transitionDelay = (i * 0.07) + 's';
      document.body.appendChild(f);
      requestAnimationFrame(() => requestAnimationFrame(() => { f.style.transform = `translate(${tx - 8 + (i - 1.5) * 6}px,${ty - 8}px) scale(.8)`; }));
      setTimeout(() => f.remove(), 800 + i * 70);
    }
  }
  clunk(p) {
    shake(0.1);
    emitEnergy(p.x, p.z, 4, 1.0, 1.2, 'gold');
  }
  solid(x, z, r) {
    if (P.st !== 'ground') return;
    const dx = P.pos.x - x, dz = P.pos.z - z, d = Math.hypot(dx, dz);
    if (d >= r || d < 1e-4) return;
    P.pos.x = x + dx / d * r; P.pos.z = z + dz / d * r;
    const vn = (P.vel.x * dx + P.vel.z * dz) / d; if (vn < 0) { P.vel.x -= dx / d * vn; P.vel.z -= dz / d * vn; }
  }
  // camera: larga sull'arena; vicino a un pilastro stringe su player e pilastro
  camera(target) {
    if (this.near && this.shopping) {
      target.set((P.pos.x + this.near.x) / 2, 0.6, (P.pos.z + this.near.z) / 2 - 1.2);   // un po' più su: la scheda in alto non copre il pilastro
      game.camZoomTo = 1;
    } else { target.set(0, 0.6, 0.6); game.camZoomTo = MERCHANT_ZOOM; }
  }
  // pulsante d'attacco: vicino a un oggetto in vendita diventa "compra" (anello = pressione tenuta). true se lo comanda il negozio
  // vicino alla campana: icona della campana (il tocco la suona)
  nearBell() { return this.shopping && this.ringT < 0 && Math.hypot(P.pos.x - this.bx, P.pos.z - this.bz) < P.stats.get('atkRange') + 1; }
  driveButton() {
    const p = this.buyTarget(), btn = game.hud.atkBtn;
    btn.classList.toggle('bell', !p && this.nearBell());
    btn.classList.toggle('buy', !!p);
    btn.classList.toggle('nobuy', !!p && this.status(p) !== 'ok');
    if (!p) return false;
    const h = game.input.held;
    game.hud.atkBtn.style.setProperty('--cd', (h && h.buy ? Math.min(1, h.t / BUY_T) : 0).toFixed(3));
    btn.classList.remove('cool');
    return true;
  }
  // prezzo sopra ogni oggetto; vicino a un pilastro, la scheda con nome e descrizione in alto al centro (non copre il player)
  renderTags() {
    const show = this.shopping || (this.phase === 'arrive' && peds[0].pop > 0.5);
    const priceOf = (p, st) => st === 'sold' ? 'Sold' : st === 'full' ? 'Full' : `<span class="ci"></span>${this.price(p.item)}`;
    for (const p of peds) {
      if (!show || !p.item || p === this.near) { p.tag.hidden = true; continue; }   // vicino: il prezzo è nella scheda
      const st = this.status(p), near = false;
      const key = st + near + this.price(p.item);
      if (p.tag.dataset.key !== key) {
        p.tag.dataset.key = key;
        p.tag.className = 'mtag ' + st + (near ? ' near' : '');
        p.tag.innerHTML = `<div class="mprice">${priceOf(p, st)}</div>`;
      }
      const v = new THREE.Vector3(p.x, p.hold.position.y + 0.9, p.z).project(camera);
      p.tag.style.transform = `translate(${((v.x + 1) / 2 * innerWidth).toFixed(1)}px,${((1 - v.y) / 2 * innerHeight).toFixed(1)}px) translate(-50%,-100%)`;
      p.tag.hidden = false;
    }
    const p = show && this.near;
    card.hidden = !p;
    bubble.classList.toggle('muted', !!p);   // con la scheda aperta il fumetto si nasconde (non le si sovrappone)
    if (!p) return;
    const st = this.status(p), it = ITEMS[p.item], key = p.item + st + this.price(p.item);
    if (card.dataset.key === key) return;
    card.dataset.key = key; card.className = 'mcard ' + st;
    const hint = {ok: 'Hold to buy', poor: 'Not enough coins', full: p.item === 'heart' ? 'Your hearts are full' : 'Your shield is full', sold: 'Sold out'}[st];
    card.innerHTML = `<div class="mname"><span class="mic ${it.cls}">${it.svg}</span>${it.name}</div><div class="mdesc">${it.desc}</div><div class="mprice">${priceOf(p, st)}</div><div class="mhint">${hint}</div>`;
  }
}
// Stati della visita. m: il Merchant (M è il modello dello spirito); solid: i pilastri alzati fermano il player
const STATES = {
  off: {},   // non c'è
  arrive: {   // comandi fermi: il centro si chiude, lui compare, i pilastri salgono a scatti
    t: 0,
    enter(m) {
      m.riseT = null; m.locked = true; m.strikeT = -1; m.near = null;
      const items = m.stock();
      peds.forEach((p, i) => { p.item = items[i]; p.sold = false; p.pop = 0; for (const k in p.items) p.items[k].visible = false; });
      // sulla diagonale opposta al player (vicino al centro: una diagonale a caso)
      const away = Math.hypot(P.pos.x, P.pos.z) > 2 ? Math.atan2(-P.pos.x, -P.pos.z) : Math.random() * Math.PI * 2;
      const diag = Math.PI / 4 + Math.round((away - Math.PI / 4) / (Math.PI / 2)) * Math.PI / 2;
      m.mx = Math.sin(diag) * MERCHANT_R; m.mz = Math.cos(diag) * MERCHANT_R;
      M.g.position.set(m.mx, 0, m.mz); M.g.visible = false; M.g.scale.setScalar(0.01);
      // la campana accanto, di lato rispetto al centro (tangente alla diagonale)
      const tx = Math.cos(diag), tz = -Math.sin(diag);
      m.bx = m.mx + tx * BELL_OFF; m.bz = m.mz + tz * BELL_OFF;
      BELL.g.position.set(m.bx, 0, m.bz); BELL.g.rotation.y = Math.atan2(m.mx - m.bx, m.mz - m.bz) - Math.PI / 2;   // il braccio verso lo spirito
      BELL.g.visible = false; BELL.g.scale.setScalar(0.01); BELL.swing.rotation.set(0, 0, 0); bellMat.emissive.setHex(0x3a2400); BELL.t = 0;
      // dove pende la campana (per le scintille del colpo)
      m.hx = m.bx + (m.mx - m.bx) / BELL_OFF * BELL_ARM * BELL_SCALE; m.hz = m.bz + (m.mz - m.bz) / BELL_OFF * BELL_ARM * BELL_SCALE;
      m.lines = []; m.lineT = 0; m.saidDone = false; m.openT = 0; m.ringT = -1; m.passT = 0; bubble.hidden = true;
      game.hud.banner('The Merchant has come');
      game.atkBuf = 0; game.input.cancelPress();
    },
    update(m, dt) {
      const t = m.t;
      m.lidU = Math.min(1, t / 0.7); poseLids(m.lidU);
      // chi sta sopra (o accanto) a un cerchio scivola piano verso il centro, prima che il pilastro salga
      let clear = true;
      for (const p of peds) {
        const dx = P.pos.x - p.x, dz = P.pos.z - p.z, d = Math.hypot(dx, dz), need = PED_RAD + BODY_R + 0.4;
        if (d >= need) continue;
        clear = false;
        const r = Math.hypot(P.pos.x, P.pos.z) || 1, step = Math.min(need - d + 0.05, 7 * dt);
        P.pos.x -= P.pos.x / r * step; P.pos.z -= P.pos.z / r * step;
      }
      P.vel.set(0, 0, 0);
      if (t > 0.45) {   // il mercante compare
        if (!M.g.visible) { M.g.visible = true; BELL.g.visible = true; m.puff(m.mx, m.mz, 22); m.puff(m.bx, m.bz, 12); }
        const k = easeOut((t - 0.45) / 0.35);
        M.g.scale.setScalar(1.25 * k); BELL.g.scale.setScalar(BELL_SCALE * Math.max(0.01, k));
      }
      if (clear || t > 1.2) m.riseT = m.riseT ?? t;
      if (m.riseT != null && t >= Math.max(0.8, m.riseT)) {
        const u = t - Math.max(0.8, m.riseT);
        for (let j = 0; j < 3; j++) {
          const s0 = j * (STEP_T + STEP_GAP), sv = easeOut((u - s0) / STEP_T);
          for (const p of peds) { if (p.s[j] < 1 && sv >= 1) m.clunk(p); p.s[j] = sv; }
        }
        for (const p of peds) posePed(p);
        const end = 3 * (STEP_T + STEP_GAP);
        if (u > end) for (const p of peds) p.pop = Math.min(1, (u - end) / 0.25);
        if (u > end + 0.3) return 'open';
      }
    },
  },
  open: {   // negozio aperto: si compra ai pilastri, si congeda con la campana
    solid: true,
    enter(m) { m.locked = false; m.riseT = null; m.openT = 0; m.say(SAY.hello); },
    update(m, dt) {
      m.openT += dt;
      if (m.strikeT >= 0 && (m.strikeT -= dt) < 0) { if (m.strikeOn === 'bell') m.ring(); else m.passThrough(); }
      if (m.ringT >= 0) {   // la campana oscilla, poi lo spirito se ne va
        m.ringT += dt;
        BELL.swing.rotation.z = Math.sin(m.ringT * 16) * 0.55 * Math.exp(-m.ringT * 2.2);
        if (m.ringT > 0.7) m.leave();
      } else if (!m.saidDone && !m.lines.length && !peds.some(p => m.status(p) === 'ok')) {   // niente più da comprare
        m.saidDone = true; m.say(SAY.done);
      }
      // dopo un po' senza suonare la campana brilla piano
      const glow = m.ringT < 0 && m.openT > BELL_GLOW_T ? 0.5 + 0.5 * Math.sin(m.openT * 4) : 0;
      bellMat.emissive.setRGB(0.23 + 0.5 * glow, 0.14 + 0.36 * glow, 0.05 * glow);
    },
  },
  leave: {   // si dissolve, i pilastri rientrano, il centro si riapre
    t: 0, solid: true,
    enter(m) {
      setOmen(false);   // la campana scaccia il presagio
      m.locked = false; m.near = null; m.lines = []; bubble.hidden = true; bubble.classList.remove('muted');
      m.puff(m.mx, m.mz, 26); m.puff(m.bx, m.bz, 14);
      for (const p of peds) p.tag.hidden = true;
      card.hidden = true;
    },
    update(m) {
      const t = m.t;
      const k = Math.max(0.01, 1 - t / 0.3);
      M.g.scale.setScalar(1.25 * k); BELL.g.scale.setScalar(BELL_SCALE * k);
      if (t > 0.3) { M.g.visible = false; BELL.g.visible = false; }
      for (const p of peds) p.pop = Math.max(0, 1 - t / 0.2);
      const u = t - 0.2;
      for (let j = 0; j < 3; j++) { const s0 = (2 - j) * 0.2; const sv = 1 - easeOut((u - s0) / 0.18); for (const p of peds) p.s[j] = Math.min(p.s[j], sv); }
      for (const p of peds) posePed(p);
      m.lidU = Math.max(0, 1 - (t - 0.8) / 0.6); poseLids(m.lidU);
      if (t > 1.45) {
        m.go('off'); m.called = false; m.visit++; m.lidU = 0; poseLids(0); game.camZoomTo = 1;
        for (const p of peds) for (const k in p.items) p.items[k].visible = false;
        const cb = m.onDone; m.onDone = null; if (cb) cb();
      }
    },
  },
};
export {peds as merchantPeds};
// stato della carica di un pilastro (per i test)
export const pedCharge = i => { const p = peds[i]; return {chg: p.chg, burst: p.burst, deny: p.deny, shown: p.halo.visible, arc: p.fill.visible ? p.fill.geometry.drawRange.count / 6 : 0, red: p.fill.material.color.getHex() === 0xe8303a}; };
