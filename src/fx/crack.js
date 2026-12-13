// Ritual — crepa a terra: resta qualche istante dove batte il colpo a terra del martello (e le sue scosse), poi sfuma.
// La texture è disegnata una volta su canvas: crepe che partono dal centro, frastagliate, con qualche ramo.
// Ogni crepa ruota a caso, così due colpi vicini non sembrano uguali. Raggio 1 nella geometria, scalato all'area.
import {scene} from '../render/world.js';
const HOLD = 1.1, FADE = 0.6;   // s piena, poi s di dissolvenza
let tex = null;
function crackTexture() {
  if (tex) return tex;
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'), C = S / 2;
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  g.lineCap = 'round'; g.lineJoin = 'round';
  // una crepa: spezzata che si allontana dal centro deviando un poco, si assottiglia, a volte si ramifica
  const crack = (x, y, a, len, w, depth) => {
    g.beginPath(); g.moveTo(x, y);
    const n = 6 + Math.floor(rnd() * 4), step = len / n;
    for (let i = 0; i < n; i++) {
      a += (rnd() - 0.5) * 0.9;
      x += Math.sin(a) * step; y += Math.cos(a) * step;
      g.lineTo(x, y);
      if (depth > 0 && rnd() < 0.28) { const save = [x, y]; g.lineWidth = w; g.stroke(); crack(save[0], save[1], a + (rnd() < 0.5 ? -1 : 1) * (0.5 + rnd() * 0.6), (len - step * i) * 0.55, w * 0.6, depth - 1); g.beginPath(); g.moveTo(...save); }
      w *= 0.86;
    }
    g.lineWidth = Math.max(1, w); g.stroke();
  };
  g.strokeStyle = 'rgba(70,46,28,0.95)';
  const N = 8;
  for (let i = 0; i < N; i++) crack(C, C, (i + rnd() * 0.6) / N * Math.PI * 2, C * (0.7 + rnd() * 0.28), 7, 2);
  // conca al centro: terra schiacciata, più scura
  const rg = g.createRadialGradient(C, C, 0, C, C, C * 0.32);
  rg.addColorStop(0, 'rgba(70,46,28,0.65)'); rg.addColorStop(1, 'rgba(70,46,28,0)');
  g.fillStyle = rg; g.beginPath(); g.arc(C, C, C * 0.32, 0, Math.PI * 2); g.fill();
  tex = new THREE.CanvasTexture(c);
  return tex;
}
export function makeCrack() {
  const mat = new THREE.MeshBasicMaterial({map: crackTexture(), transparent: true, opacity: 0, depthWrite: false});
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  mesh.rotation.x = -Math.PI / 2; mesh.position.y = 0.035;   // sotto le impronte dell'impatto
  const g = new THREE.Group(); g.add(mesh); g.visible = false; scene.add(g);
  return {
    g, mat, t: 0,
    show(x, z, r) { g.position.set(x, 0, z); g.scale.setScalar(r); g.rotation.y = Math.random() * Math.PI * 2; g.visible = true; this.t = 0; mat.opacity = 1; },
    update(dt) {
      if (!g.visible) return;
      this.t += dt;
      mat.opacity = this.t < HOLD ? 1 : Math.max(0, 1 - (this.t - HOLD) / FADE);
      if (this.t > HOLD + FADE) g.visible = false;
    },
    reset() { g.visible = false; },
  };
}
