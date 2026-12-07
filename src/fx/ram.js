// Ritual — fronte d'urto del colpo d'elsa: un semicilindro azzurro che avvolge il davanti del corpo durante lo scatto,
// più qualche scia dietro. Il personaggio stesso è il proiettile: niente arco a terra come per i fendenti.
// Vive dentro il modello del player (segue posizione e rotazione); misure in unità del modello.
import {PAL} from '../data/palette.js';

// trasparenza: piena davanti al petto, sfuma verso i fianchi e verso l'alto (u = giro attorno al corpo, v = altezza)
function shellAlpha() {
  const W = 64, H = 32, c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d'), img = x.createImageData(W, H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const u = (i + 0.5) / W, v = 1 - (j + 0.5) / H;                 // riga 0 del canvas = in alto (v = 1)
    const side = Math.pow(Math.sin(Math.PI * u), 1.6);
    const height = Math.min(1, v / 0.12) * Math.pow(1 - v, 0.7);    // bordo basso netto, svanisce in alto
    const a = Math.round(255 * side * height), k = (j * W + i) * 4;
    img.data[k] = img.data[k + 1] = img.data[k + 2] = a; img.data[k + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  return new THREE.CanvasTexture(c);
}
// trasparenza normale: in additivo l'azzurro sparirebbe sulla sabbia chiara
const fx = (color, alphaMap) => new THREE.MeshBasicMaterial(Object.assign({color, transparent: true, opacity: 0, depthWrite: false,
  side: THREE.DoubleSide, fog: false}, alphaMap ? {alphaMap} : {}));

export function makeRam(parent) {
  const g = new THREE.Group(); g.position.set(0, 0, 0.2); g.visible = false; parent.add(g);
  const alpha = shellAlpha();
  // metà anteriore di un cilindro aperto (theta 0 = +z = davanti): due gusci, uno stretto e acceso, uno largo e tenue
  const half = (r, h) => new THREE.CylinderGeometry(r, r * 1.08, h, 28, 1, true, -Math.PI / 2, Math.PI);
  const inner = new THREE.Mesh(half(0.78, 1.9), fx(PAL.player, alpha)); inner.position.y = 0.95; g.add(inner);
  const outer = new THREE.Mesh(half(1.0, 2.1), fx(PAL.playerLight, alpha)); outer.position.y = 1.05; g.add(outer);
  // scie dietro al corpo
  const streakMat = fx(PAL.playerLight), streaks = [];
  for (let i = 0; i < 6; i++) {
    const s = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 1), streakMat); g.add(s); streaks.push(s);
  }
  return {g, inner, outer, streaks, streakMat, k: 0, pop: 0, burst: 0, t: 0};
}
// active: lo scatto è in corso. pop: impatto (1 → 0). burst: lampo alla partenza
export function updateRam(r, dt, active) {
  r.k = active ? Math.min(1, r.k + dt * 18) : Math.max(0, r.k - dt * 7);
  r.pop = Math.max(0, r.pop - dt * 4.5);
  r.burst = Math.max(0, r.burst - dt * 5);
  const show = r.k + r.pop > 0.01;
  r.g.visible = show;
  if (!show) return;
  const jit = 1 + (Math.random() - 0.5) * 0.05 * r.k;               // vibra: è energia, non un oggetto
  const s = (0.82 + 0.18 * r.k + 0.5 * r.pop) * jit, stretch = 1 + 0.35 * r.k;
  r.inner.scale.set(s, 1 + 0.08 * r.pop, s * stretch);
  r.outer.scale.set(s * (1 + 0.15 * r.pop), 1 + 0.12 * r.pop, s * stretch * (1 + 0.15 * r.pop));
  r.inner.material.opacity = Math.min(0.9, 0.6 * r.k + 0.25 * r.burst + 0.6 * r.pop);
  r.outer.material.opacity = Math.min(0.8, 0.45 * r.k + 0.5 * r.pop);
  // scie: ridisegnate spesso a caso, più lunghe a piena velocità
  r.t -= dt;
  if (r.t <= 0) {
    r.t = 0.045;
    for (const st of r.streaks) st.position.set((Math.random() - 0.5) * 1.1, 0.25 + Math.random() * 1.6, -0.5 - Math.random() * 0.9);
  }
  for (const st of r.streaks) st.scale.z = 0.4 + 1.1 * r.k;
  r.streakMat.opacity = 0.85 * r.k;
}
