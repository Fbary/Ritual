// Ritual — particelle di sangue
// (script classico: condivide lo scope globale con gli altri file di src/, caricati in ordine da index.html)

// ---------- sangue: particelle ----------
const bloodMat = new THREE.MeshLambertMaterial({color: 0xb3131b, flatShading: true});
const bloodGeo = new THREE.BoxGeometry(0.13, 0.13, 0.13);
const drops = [];
function getDrop() {
  let d = drops.find(p => p.life <= 0);
  if (!d) { d = {m: new THREE.Mesh(bloodGeo, bloodMat), v: new THREE.Vector3(), life: 0}; scene.add(d.m); drops.push(d); }
  return d;
}
// fontana: getto quasi verticale che ricade attorno al punto (collo mozzato)
function emitFountain(x, y, z, n) {
  for (let i = 0; i < n; i++) {
    const d = getDrop(); d.m.material = bloodMat;
    const a = Math.random() * Math.PI * 2, sp = Math.random() * 1.8;
    d.m.position.set(x + (Math.random() - 0.5) * 0.15, y, z + (Math.random() - 0.5) * 0.15);
    d.v.set(Math.sin(a) * sp, 6 + Math.random() * 5, Math.cos(a) * sp);
    d.life = d.max = 0.9 + Math.random() * 0.5;
    d.s = 0.7 + Math.random() * 0.9; d.m.visible = true;
    d.m.rotation.set(Math.random() * 3, Math.random() * 3, 0);
  }
}
function emitBlood(x, y, z, kx, kz, n, mat) {
  for (let i = 0; i < n; i++) {
    const d = getDrop();
    d.m.material = mat || bloodMat;
    const sp = 2.5 + Math.random() * 4.5, a = Math.atan2(kx, kz) + (Math.random() - 0.5) * 1.6;
    d.m.position.set(x + (Math.random() - 0.5) * 0.3, y + Math.random() * 0.4, z + (Math.random() - 0.5) * 0.3);
    d.v.set(Math.sin(a) * sp, 2.5 + Math.random() * 4, Math.cos(a) * sp);
    d.life = d.max = 0.55 + Math.random() * 0.4;
    d.s = 0.6 + Math.random() * 0.9; d.m.visible = true;
    d.m.rotation.set(Math.random() * 3, Math.random() * 3, 0);
  }
}
function updateDrops(dt) {
  for (const d of drops) {
    if (d.life <= 0) continue;
    d.life -= dt;
    if (d.m.position.y > 0.04) {
      d.v.y -= 25 * dt; d.m.position.addScaledVector(d.v, dt);
      d.m.rotation.x += dt * 8;
      if (d.m.position.y <= 0.04) { d.m.position.y = 0.04; d.m.rotation.set(0, d.m.rotation.y, 0); }
    }
    const k = Math.min(1, d.life / 0.25);
    d.m.scale.set(d.s * k, d.s * k * (d.m.position.y <= 0.04 ? 0.3 : 1), d.s * k);
    if (d.life <= 0) d.m.visible = false;
  }
}
