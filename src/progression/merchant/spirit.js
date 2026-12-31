// Ritual — lo spirito del mercante e la sua campana: modelli, particelle e movimenti. Quando compaiono e parlano lo decide Merchant.js
import {lam, scene} from '../../render/world.js';
import {cboxGeo, prismGeo, wedgeGeo} from '../../entities/hero.js';
import {emitPuff} from '../../fx/fire.js';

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
export const M = {g: new THREE.Group(), body: new THREE.Group()};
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
export const BELL = {g: new THREE.Group(), swing: new THREE.Group(), gem: null, glow: null, t: 0};
const BELL_SCALE = 1.2, BELL_ARM = 0.7;   // il gancio della campana sul braccio (x locale, verso lo spirito)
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
export function pulseGem(dt) {
  const k = 0.5 - 0.5 * Math.cos((BELL.t += dt) * Math.PI * 2 / 1.3);
  BELL.gem.scale.set(0.85, 1.35, 0.85).multiplyScalar(1 + 0.25 * k);
  gemMat.emissive.setRGB(0.12 + 0.22 * k, 0.04 + 0.08 * k, 0.3 + 0.5 * k);
  BELL.glow.scale.set(1.4, 2.0, 1.4).multiplyScalar(1 + 0.6 * k); gemGlowMat.opacity = 0.04 + 0.4 * k;
}
// stato della gemma (per i test)
export const bellGem = () => ({level: gemGlowMat.opacity, scale: BELL.gem.scale.x / 0.85});

// ---------- movimento ----------
export function puff(x, z, n) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, r = Math.random() * 0.7;
    emitPuff('spirit', x + Math.cos(a) * r, 0.3 + Math.random() * 2, z + Math.sin(a) * r, Math.cos(a) * 1.2, 0.6 + Math.random(), Math.sin(a) * 1.2, 0.9, 0.5);
  }
}
// particelle viola: la coda in cui si scioglie la veste e un'aura che gli gira intorno
function wisps(dt, by) {
  const k = M.g.scale.x, s = k / 1.25, x = M.g.position.x, z = M.g.position.z;   // k: scala del modello (le misure sono locali), s: 0..1 mentre compare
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
// posti: lo spirito in (x, z), la campana in (bx, bz) col braccio verso di lui. Restituisce dove pende la campana (per le scintille del colpo)
export function place(x, z, bx, bz) {
  M.g.position.set(x, 0, z); BELL.g.position.set(bx, 0, bz);
  BELL.g.rotation.y = Math.atan2(x - bx, z - bz) - Math.PI / 2;
  hide(); M.g.scale.setScalar(0.01); BELL.g.scale.setScalar(0.01);
  BELL.swing.rotation.set(0, 0, 0); bellMat.emissive.setHex(0x3a2400); BELL.t = 0;
  const k = BELL_ARM * BELL_SCALE / Math.hypot(x - bx, z - bz);
  return [bx + (x - bx) * k, bz + (z - bz) * k];
}
export function hide() { M.g.visible = false; BELL.g.visible = false; }
export function show() { M.g.visible = true; BELL.g.visible = true; }
// k: 0 niente → 1 a grandezza piena
export function grow(k) { M.g.scale.setScalar(1.25 * k); BELL.g.scale.setScalar(BELL_SCALE * Math.max(0.01, k)); }
// lo spirito fluttua guardando il player p. passT > 0: un colpo lo sta attraversando, tremola e si fa più trasparente
export function animateSpirit(dt, t, p, passT) {
  M.g.rotation.y = Math.atan2(p.x - M.g.position.x, p.z - M.g.position.z);
  M.body.position.y = 0.55 + Math.sin(t * 1.8) * 0.15;
  M.armL.rotation.x = -0.3 + Math.sin(t * 1.8 + 1) * 0.12; M.armR.rotation.x = -0.3 - Math.sin(t * 1.8 + 1) * 0.12;
  M.body.position.x = passT > 0 ? Math.sin(passT * 60) * 0.12 * (passT / 0.5) : 0;
  const fade = passT > 0 ? 0.5 : 1;
  for (const [m, o] of GHOSTS) m.opacity = o * fade;
  wisps(dt, M.body.position.y);
}
// la campana suonata oscilla, t: secondi dal colpo
export function swingBell(t) { BELL.swing.rotation.z = Math.sin(t * 16) * 0.55 * Math.exp(-t * 2.2); }
// brillìo piano della campana (0..1): dopo un po' che nessuno la suona
export function glowBell(k) { bellMat.emissive.setRGB(0.23 + 0.5 * k, 0.14 + 0.36 * k, 0.05 * k); }
