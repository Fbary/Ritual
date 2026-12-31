// Ritual — teschio inciso al centro
import {PAL} from '../data/palette.js';
import {game} from '../core/game.js';
import {gc, lam, scene} from './world.js';
import {bakeNode} from './bake.js';

// ---------- teschio stilizzato al centro (inciso nel pavimento) ----------
// lo schermo "in alto" corrisponde a -z: la calotta sta verso -z, la mandibola verso +z
export const skullMat = lam(gc(0xc39d6b)), skullDark = lam(gc(0x8f6d45));
export const SKULL_BASE = new THREE.Color(gc(0xc39d6b)), SKULL_GLOW = new THREE.Color(PAL.player);   // carico: il viola pieno della palette, non desaturato come la pietra
export const SKULL_DARK_BASE = new THREE.Color(gc(0x8f6d45)), SKULL_DARK_GLOW = new THREE.Color(PAL.playerDeep);
export const skullG = new THREE.Group(); scene.add(skullG);
function flat(geo, mat, x, z, y, rot) {
  const m = new THREE.Mesh(geo, mat);
  m.rotation.x = -Math.PI / 2; if (rot) m.rotation.z = rot;
  m.position.set(x, y, z); m.receiveShadow = true; skullG.add(m); return m;
}
flat(new THREE.CircleGeometry(1.5, 9), skullMat, 0, -0.35, 0.008);          // calotta
flat(new THREE.PlaneGeometry(1.7, 0.95), skullMat, 0, 0.85, 0.0085);         // mandibola
flat(new THREE.PlaneGeometry(1.1, 0.5), skullMat, 0, 1.4, 0.0082);           // mento
flat(new THREE.CircleGeometry(0.42, 6), skullDark, -0.55, -0.25, 0.01);      // orbite
flat(new THREE.CircleGeometry(0.42, 6), skullDark, 0.55, -0.25, 0.01);
flat(new THREE.CircleGeometry(0.22, 3), skullDark, 0, 0.42, 0.01, -Math.PI / 2); // naso (triangolo)
for (const x of [-0.4, 0, 0.4]) flat(new THREE.PlaneGeometry(0.09, 0.55), skullDark, x, 1.2, 0.011); // denti
// ---------- pozzetto: il cerchio del teschio sembra appena incassato nel pavimento ----------
// parete interna in ombra subito dentro l'anello inciso a r = 3 (world.js); più chiara sul lato che guarda il sole
// (la parete opposta al sole è illuminata). Le sezioni del mercante escono da qui (progression/merchant/stand.js, ritagliate a PIT_R).
export const PIT_R = 2.66;
{
  const geo = new THREE.RingGeometry(PIT_R, 2.83, 72, 1), col = [], pos = geo.attributes.position;
  const sun = new THREE.Vector2(7, 9).normalize(), lit = new THREE.Color(gc(0x9a774b)), dark = new THREE.Color(gc(0x6e5233)), c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), l = Math.hypot(x, y) || 1;
    // geometria ruotata di -90° su x: (x, y) del ring → (x, -z) del mondo
    const k = 0.5 - 0.5 * (x / l * sun.x - y / l * sun.y);   // 1 sulla parete opposta al sole
    c.copy(dark).lerp(lit, k); col.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  flat(geo, new THREE.MeshLambertMaterial({vertexColors: true, flatShading: true}), 0, 0, 0.0068);
  flat(new THREE.RingGeometry(PIT_R - 0.05, PIT_R, 72, 1), lam(gc(0x5e4429)), 0, 0, 0.0069);   // fessura alla base della parete
}
game.skullGlow = 0;
// anello di carica attorno al teschio: progress bar radiale, si riempie a ogni pulse
export const CHARGE_PER_PULSE = 0.2;     // riempimento di default (es. cuore assorbito)
export const CENTER_TOUCH_R = 1.9;       // distanza dal centro a cui il player "tocca" il teschio carico
const CH_R0 = 2.05, CH_R1 = 2.6;
flat(new THREE.RingGeometry(CH_R0, CH_R1, 64, 1), lam(gc(0xa98055)), 0, 0, 0.0075);   // scanalatura vuota
export const fillMat = new THREE.MeshLambertMaterial({color: PAL.player, emissive: 0x1c0a3c, flatShading: true});
const chargeFill = flat(new THREE.RingGeometry(CH_R0 + 0.06, CH_R1 - 0.06, 4, 1, 0, 0.01), fillMat, 0, 0, 0.009);
// pezzi fermi fusi: il teschio (i suoi due materiali si illuminano col pulse) e i solchi; il riempimento cambia geometria e resta a sé
bakeNode(skullG, {keep: [skullMat, skullDark], skip: [chargeFill]});
export function setFill(f) {   // riempimento in senso orario partendo dall'alto dello schermo
  chargeFill.visible = f > 0.002;
  if (!chargeFill.visible) return;
  chargeFill.geometry.dispose();
  const len = Math.PI * 2 * Math.min(1, f);
  chargeFill.geometry = new THREE.RingGeometry(CH_R0 + 0.06, CH_R1 - 0.06, Math.max(4, Math.ceil(64 * f)), 1, Math.PI / 2 - len, len);
}
game.skullCharge = 0; game.chargeShown = 0; game.charged = false; game.chargedT = 0; game.pLevel = 1;
