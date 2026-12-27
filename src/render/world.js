// Ritual — renderer, scena, pilastro, arena, nuvole
import {R} from '../core.js';
import {game} from '../core/game.js';
import {bakeNode} from './bake.js';

// ---------- renderer & scena ----------
export const renderer = new THREE.WebGLRenderer({antialias: true, alpha: true});
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.prepend(renderer.domElement);

export const scene = new THREE.Scene();
const FOG = 0x8b959b;                 // grigio coperto: si fonde col mare di nuvole all'orizzonte
scene.fog = new THREE.Fog(FOG, 40, 160);

// luce da cielo coperto: diffusa, fredda, ombre deboli
scene.add(new THREE.HemisphereLight(0xd3dbe1, 0x5e5850, 0.68));
export const sun = new THREE.DirectionalLight(0xeeeae2, 0.45);
sun.position.set(7, 22, 9);
sun.castShadow = true;
Object.assign(sun.shadow.camera, {left: -22, right: 22, top: 22, bottom: -22, near: 1, far: 80});
sun.shadow.mapSize.set(2048, 2048);
scene.add(sun.target);
sun.shadow.bias = -0.0015;
scene.add(sun);

export const lam = (c) => new THREE.MeshLambertMaterial({color: c, flatShading: true});
// colori del terreno (pavimento, dettagli, pilastro) un po' desaturati
const GROUND_SAT = 0.68;
export const gc = (hex) => { const c = new THREE.Color(hex), h = {}; c.getHSL(h); return c.setHSL(h.h, h.s * GROUND_SAT, h.l).getHex(); };

// ---------- pilastro + arena ----------
const pillar = new THREE.Group();
const arenaTop = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 1.2, 72), lam(gc(0xdcb985)));
arenaTop.position.y = -0.6; arenaTop.receiveShadow = true;
pillar.add(arenaTop);
// anello sul bordo (a filo, solo decorativo)
const rim = new THREE.Mesh(new THREE.RingGeometry(R - 1.2, R, 72, 1), lam(gc(0xb88f5c)));
rim.rotation.x = -Math.PI / 2; rim.position.y = 0.005; rim.receiveShadow = true;
pillar.add(rim);
// lastre interne
// disegno a terra: anelli concentrici + raggi (servono anche a percepire il movimento)
const lineMat = lam(gc(0xc39d6b));
for (const rr of [3, 7.5, 12, 16]) {
  const ring = new THREE.Mesh(new THREE.RingGeometry(rr - 0.18, rr + 0.18, 64, 1), lineMat);
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.006; ring.receiveShadow = true;
  pillar.add(ring);
}
for (let i = 0; i < 16; i++) {
  const a = i / 16 * Math.PI * 2, r0 = i % 2 ? 7.5 : 3, len = (R - 1.2) - r0;
  const ray = new THREE.Mesh(new THREE.PlaneGeometry(0.3, len), lineMat);
  ray.rotation.x = -Math.PI / 2; ray.rotation.z = a;
  ray.position.set(Math.sin(a) * (r0 + len / 2), 0.007, Math.cos(a) * (r0 + len / 2));
  ray.receiveShadow = true; pillar.add(ray);
}
// lastre sparse più scure, per dare grana
const slabMat = lam(gc(0xd0ab78));
for (let i = 0; i < 70; i++) {
  const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * (R - 2);
  const sl = new THREE.Mesh(new THREE.PlaneGeometry(0.8 + Math.random() * 1.4, 0.8 + Math.random() * 1.4), slabMat);
  sl.rotation.x = -Math.PI / 2; sl.rotation.z = Math.random() * 3;
  sl.position.set(Math.cos(a) * d, 0.004, Math.sin(a) * d); sl.receiveShadow = true;
  pillar.add(sl);
}
// fusto: tamburi di pietra sfalsati
const stones = [0xc49a66, 0xb48a58, 0xbd9461].map(gc);
for (let i = 0; i < 30; i++) {
  const h = 10, r = R * (0.92 - i * 0.004);
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.995, h - 0.25, 18), lam(stones[i % 3]));
  m.position.y = -1.2 - h / 2 - i * h;
  m.rotation.y = i * 0.35;
  pillar.add(m);
}
// cornice sotto il piano
const lip = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.97, R * 0.9, 0.8, 72), lam(gc(0xa98055)));
lip.position.y = -1.6;
pillar.add(lip);
scene.add(pillar);
bakeNode(pillar);   // tutto fermo: pochi pezzi a colori dei vertici invece di 120 mesh (render/bake.js)

// ---------- strato di nuvole: coltre grigia spessa, con pochi buchi, attraversata dal pilastro ----------
const CLOUD_TOP = -55, CLOUD_BOT = -80;     // quote della coltre (l'arena sta sopra, a y = 0)
export const clouds = new THREE.Group(); scene.add(clouds);
export const cloudMats = [];                 // materiali dei tre sotto-strati (base: colore normale), virano col presagio del mercante
export { CLOUD_TOP };
{
  const holes = [];                          // pochi buchi, lontani dal pilastro
  for (let i = 0; i < 7; i++) {
    const a = Math.random() * Math.PI * 2, d = 45 + Math.random() * 120;
    holes.push([Math.cos(a) * d, Math.sin(a) * d, 10 + Math.random() * 14]);
  }
  const inHole = (x, z, m) => holes.some(([hx, hz, hr]) => Math.hypot(x - hx, z - hz) < hr * m);
  // cumuli arrotondati (ombreggiatura morbida, non spigoli da roccia): icosaedro con i vertici uguali fusi (indicizzato: 42 vertici
  // da calcolare invece di 240, stessa forma e stesse normali, che qui sono la direzione dal centro)
  const geo = (() => {
    const src = new THREE.IcosahedronGeometry(1, 1), p = src.attributes.position, q = src.attributes.normal;
    const key = new Map(), pos = [], nor = [], idx = [];
    for (let i = 0; i < p.count; i++) {
      const k = p.getX(i).toFixed(4) + ',' + p.getY(i).toFixed(4) + ',' + p.getZ(i).toFixed(4);
      if (!key.has(k)) { key.set(k, pos.length / 3); pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(q.getX(i), q.getY(i), q.getZ(i)); }
      idx.push(key.get(k));
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx);
    return g;
  })();
  // tre sotto-strati: superficie chiara, corpo, pancia scura (quella vista da sotto nell'intro)
  const layers = [
    {y: CLOUD_TOP, jit: 3, step: 9, w: [8, 14], h: [3, 5], col: 0xa3abb0, hole: 1},
    {y: (CLOUD_TOP + CLOUD_BOT) / 2, jit: 5, step: 11, w: [10, 17], h: [6, 9], col: 0x868f95, hole: 0.85},
    {y: CLOUD_BOT, jit: 3, step: 12, w: [10, 17], h: [3.5, 6], col: 0x646d74, hole: 0.75},
  ];
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), sc = new THREE.Vector3(), e = new THREE.Euler();
  for (const L of layers) {
    const list = [];
    for (let x = -230; x <= 230; x += L.step) for (let z = -230; z <= 230; z += L.step) {
      const px = x + (Math.random() - 0.5) * L.step, pz = z + (Math.random() - 0.5) * L.step, r = Math.hypot(px, pz);
      if (r < R + 2 || r > 235 || inHole(px, pz, L.hole)) continue;
      list.push([px, pz]);
    }
    const mat = new THREE.MeshLambertMaterial({color: L.col});
    mat.userData.base = new THREE.Color(L.col); cloudMats.push(mat);
    const n = list.length, all = new Float32Array(n * 16), sph = new Float32Array(n * 4);
    list.forEach(([px, pz], i) => {
      const w = L.w[0] + Math.random() * (L.w[1] - L.w[0]);
      p.set(px, L.y + (Math.random() - 0.5) * L.jit, pz);
      sc.set(w, L.h[0] + Math.random() * (L.h[1] - L.h[0]), w * (0.7 + Math.random() * 0.5));
      q.setFromEuler(e.set(0, Math.random() * Math.PI, 0));
      m4.compose(p, q, sc).toArray(all, i * 16);
      sph[i * 4] = p.x; sph[i * 4 + 1] = p.y; sph[i * 4 + 2] = p.z; sph[i * 4 + 3] = Math.max(sc.x, sc.y, sc.z);
    });
    const im = new THREE.InstancedMesh(geo, mat, n);
    im.instanceMatrix.array.set(all); im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    im.userData.cull = {all, sph, n, shown: Int32Array.from({length: n}, (_, i) => i), ns: n};   // tutti i cumuli; quelli in campo vanno in coda (cullClouds)
    clouds.add(im);
  }
}
// prima di ogni render: in coda solo i cumuli dentro l'inquadratura (in partita se ne vede circa un decimo), nello stesso ordine
// di sempre; se l'elenco non cambia (la coltre gira piano) non si ricarica nulla. Le nuvole non fanno ombra: basta la camera
const _cf = new THREE.Frustum(), _cm = new THREE.Matrix4();
export function cullClouds(camera) {
  clouds.updateMatrixWorld(); camera.updateMatrixWorld();
  _cf.setFromProjectionMatrix(_cm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(clouds.matrixWorld));   // piani nello spazio della coltre
  const P = _cf.planes;
  for (const im of clouds.children) {
    const C = im.userData.cull, S = C.sph; let k = 0, same = true;
    for (let i = 0; i < C.n; i++) {
      const x = S[i * 4], y = S[i * 4 + 1], z = S[i * 4 + 2], r = S[i * 4 + 3];
      let inside = true;
      for (let j = 0; j < 6; j++) { const pl = P[j], nn = pl.normal; if (nn.x * x + nn.y * y + nn.z * z + pl.constant < -r) { inside = false; break; } }
      if (!inside) continue;
      if (k >= C.ns || C.shown[k] !== i) same = false;
      C.shown[k++] = i;
    }
    if (k !== C.ns) same = false;
    im.count = k; C.ns = k;
    if (!same) {
      const A = im.instanceMatrix.array;
      for (let t = 0; t < k; t++) A.set(C.all.subarray(C.shown[t] * 16, C.shown[t] * 16 + 16), t * 16);
      im.instanceMatrix.needsUpdate = true;
    }
  }
}
// attraversamento della coltre nell'intro: nebbia fitta + velo grigio sullo schermo
const veil = document.createElement('div'); veil.className = 'veil'; document.body.appendChild(veil);
export function cloudPassage(camY) {
  const mid = (CLOUD_TOP + CLOUD_BOT) / 2, half = (CLOUD_TOP - CLOUD_BOT) / 2 + 6;
  const t = Math.max(0, 1 - Math.abs(camY - mid) / half);
  const k = Math.min(1, t * 1.6);
  scene.fog.near = game.fogNear * (1 - k); scene.fog.far = game.fogFar + (14 - game.fogFar) * k;
  veil.style.opacity = (Math.min(1, t * 1.3) * 0.9).toFixed(3);
}
game.fogNear = 60; game.fogFar = 180;
