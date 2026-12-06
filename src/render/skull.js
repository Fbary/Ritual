// Ritual — teschio inciso al centro
// (script classico: condivide lo scope globale con gli altri file di src/, caricati in ordine da index.html)

// ---------- teschio stilizzato al centro (inciso nel pavimento) ----------
// lo schermo "in alto" corrisponde a -z: la calotta sta verso -z, la mandibola verso +z
const skullMat = lam(gc(0xc39d6b)), skullDark = lam(gc(0x8f6d45));
const SKULL_BASE = new THREE.Color(gc(0xc39d6b)), SKULL_RED = new THREE.Color(0xd3202a);
const SKULL_DARK_BASE = new THREE.Color(gc(0x8f6d45)), SKULL_DARK_RED = new THREE.Color(0x5a0a0e);
const skullG = new THREE.Group(); scene.add(skullG);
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
let skullGlow = 0;
// anello di carica attorno al teschio: progress bar radiale, si riempie a ogni pulse
const CHARGE_PER_PULSE = 0.2;     // riempimento di default (es. cuore assorbito)
const CHARGE_BY_TYPE = {slime: 0.10, archer: 0.15, fighter: 0.20, knight: 0.30};   // riempimento per archetipo ucciso
const CENTER_TOUCH_R = 1.9;       // distanza dal centro a cui il player "tocca" il teschio carico
const CH_R0 = 2.05, CH_R1 = 2.6;
flat(new THREE.RingGeometry(CH_R0, CH_R1, 64, 1), lam(gc(0xa98055)), 0, 0, 0.0075);   // scanalatura vuota
const fillMat = new THREE.MeshLambertMaterial({color: 0xd3202a, emissive: 0x3a0306, flatShading: true});
const chargeFill = flat(new THREE.RingGeometry(CH_R0 + 0.06, CH_R1 - 0.06, 4, 1, 0, 0.01), fillMat, 0, 0, 0.009);
function setFill(f) {   // riempimento in senso orario partendo dall'alto dello schermo
  chargeFill.visible = f > 0.002;
  if (!chargeFill.visible) return;
  chargeFill.geometry.dispose();
  const len = Math.PI * 2 * Math.min(1, f);
  chargeFill.geometry = new THREE.RingGeometry(CH_R0 + 0.06, CH_R1 - 0.06, Math.max(4, Math.ceil(64 * f)), 1, Math.PI / 2 - len, len);
}
let skullCharge = 0, chargeShown = 0, charged = false, chargedT = 0, pLevel = 1;
