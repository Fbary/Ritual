// Ritual — particelle istanziate: le particelle di un pool in poche draw call (prima: una mesh, e una draw call, per particella).
// Il codice degli effetti resta com'era: ogni particella ha la sua "mesh fantasma" (un Object3D fuori scena con position,
// rotation, scale, visible, lookAt e un material {color, opacity}); prima di ogni render syncInstanced copia i fantasmi
// visibili in blocchi di istanze (InstancedMesh). Per restare identico a prima:
// - i pool trasparenti si ordinano insieme agli altri oggetti trasparenti della scena esattamente come three.js ordinava le
//   mesh singole (renderOrder, profondità del centro dal fondo, ordine di creazione); ogni tratto di particelle consecutive
//   dello stesso pool diventa un blocco, messo dove sta la sua prima particella, così cade nello stesso punto della coda;
// - forme diverse nello stesso pool (cubetto, icosaedro): fiamme, gelo e schegge stanno nello stesso tratto;
// - colore e opacità per istanza (l'opacità con un attributo in più nello shader).
import {scene} from '../render/world.js';

// forme: cubo unitario e icosaedro di raggio 1; le misure di ogni effetto vanno in base (scala fissa per asse)
const SHAPES = {box: new THREE.BoxGeometry(1, 1, 1), ico: new THREE.IcosahedronGeometry(1, 0)};
const SHAPE_ID = {box: 0, ico: 1};
// una geometria con tutte le forme (attributo part: di che forma è il vertice); ogni istanza mostra solo la sua (le altre
// collassano in un punto e non disegnano nulla)
function multiGeo(names) {
  const pos = [], nor = [], part = [];
  for (const n of names) {
    const g = SHAPES[n].index ? SHAPES[n].toNonIndexed() : SHAPES[n];
    const p = g.attributes.position, q = g.attributes.normal;
    for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(q.getX(i), q.getY(i), q.getZ(i)); part.push(SHAPE_ID[n]); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('part', new THREE.Float32BufferAttribute(part, 1));
  return g;
}
// shader: opacità per istanza e forma per istanza
function patch(mat, multi) {
  mat.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float instOp;\nvarying float vInstOp;' + (multi ? '\nattribute float part;\nattribute float instShape;' : ''))
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvInstOp = instOp;' + (multi ? '\nif (abs(part - instShape) > 0.5) transformed = vec3(0.0);' : ''));
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vInstOp;')
      .replace('vec4 diffuseColor = vec4( diffuse, opacity );', 'vec4 diffuseColor = vec4( diffuse, opacity * vInstOp );');
  };
  mat.customProgramCacheKey = () => 'inst' + (multi ? 'M' : '');
  return mat;
}

const pools = [], chunkSet = new Set();
const CAP = 256;   // istanze per blocco: un tratto più lungo si divide in più blocchi consecutivi
const _m = new THREE.Matrix4(), _t = new THREE.Matrix4(), _v = new THREE.Vector3(), _ps = new THREE.Matrix4(), _fr = new THREE.Frustum();
// pool: material (bianco: il colore lo dà l'istanza), shapes (forme usate), sorted (trasparente: ordinato con gli altri
// oggetti trasparenti della scena come lo erano le mesh singole), renderOrder
export function instPool({material, shapes = ['box'], sorted = false, renderOrder = 0}) {
  const multi = shapes.length > 1, base = multi ? multiGeo(shapes) : SHAPES[shapes[0]].clone();
  const pool = {material: patch(material, multi), base, multi, sorted, renderOrder, ghosts: [], chunks: [], used: 0};
  pools.push(pool);
  return pool;
}
// un blocco del pool: una InstancedMesh con i suoi attributi per istanza (posizione, normale e forma condivise col pool)
function chunk(P, k) {
  if (P.chunks[k]) return P.chunks[k];
  const geo = new THREE.BufferGeometry();
  for (const [n, a] of Object.entries(P.base.attributes)) geo.setAttribute(n, a);
  if (P.base.index) geo.setIndex(P.base.index);   // il cubo è indicizzato: senza indice i triangoli verrebbero sbagliati
  const op = new THREE.InstancedBufferAttribute(new Float32Array(CAP), 1).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('instOp', op);
  let sh = null;
  if (P.multi) { sh = new THREE.InstancedBufferAttribute(new Float32Array(CAP), 1).setUsage(THREE.DynamicDrawUsage); geo.setAttribute('instShape', sh); }
  const mesh = new THREE.InstancedMesh(geo, P.material, CAP);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 3), 3).setUsage(THREE.DynamicDrawUsage);
  mesh.count = 0; mesh.frustumCulled = false; mesh.renderOrder = P.renderOrder; mesh.visible = false; scene.add(mesh);
  chunkSet.add(mesh);
  return (P.chunks[k] = {mesh, op, sh});
}
// una particella del pool: shape (forma), base [sx, sy, sz] (misure della geometria di prima), mat (colore e opacità;
// si può condividere tra più fantasmi, come il materiale condiviso degli strati di una saetta)
export function ghost(pool, shape = 'box', base = [1, 1, 1], mat = null) {
  const m = new THREE.Object3D();
  m.material = mat || {color: new THREE.Color(1, 1, 1), opacity: 1};
  m.userData.shape = SHAPE_ID[shape];
  m.userData.base = new THREE.Matrix4().makeScale(base[0], base[1], base[2]);
  m.userData.i = pool.ghosts.length;   // ordine di creazione (a pari profondità decide lui, come l'id delle mesh)
  m.userData.pool = pool;
  pool.ghosts.push(m);
  return m;
}
// riempie un blocco con le particelle list[a..b) e lo mette dove sta la prima (per l'ordinamento di three.js)
function fill(P, list, a, b) {
  const C = chunk(P, P.used++), n = b - a, first = list[a];
  C.mesh.position.setFromMatrixPosition(first.matrix); C.mesh.updateMatrixWorld(); C.mesh.visible = true; C.mesh.count = n;
  _t.makeTranslation(-C.mesh.position.x, -C.mesh.position.y, -C.mesh.position.z);
  for (let i = 0; i < n; i++) {
    const m = list[a + i];
    C.mesh.setMatrixAt(i, _m.multiplyMatrices(_t, _m.multiplyMatrices(m.matrix, m.userData.base)));
    C.mesh.setColorAt(i, m.material.color);
    C.op.setX(i, m.material.opacity);
    if (C.sh) C.sh.setX(i, m.userData.shape);
  }
  C.mesh.instanceMatrix.needsUpdate = true; C.mesh.instanceColor.needsUpdate = true; C.op.needsUpdate = true; if (C.sh) C.sh.needsUpdate = true;
}
function fillRun(P, list, a, b) { for (let k = a; k < b; k += CAP) fill(P, list, k, Math.min(b, k + CAP)); }
// rettangolo sullo schermo (NDC, con margine) della sfera (centro c nel mondo, raggio r); null: dietro la camera (tocca tutto)
const _c4 = new THREE.Vector4(), MARGIN = 0.03;
function rect(c, r) {
  _c4.set(c.x, c.y, c.z, 1).applyMatrix4(_ps);
  if (_c4.w <= 0.01) return null;
  const e = _ps.elements, x = _c4.x / _c4.w, y = _c4.y / _c4.w;
  const rx = r * Math.hypot(e[0], e[4], e[8]) / _c4.w * 1.15 + MARGIN, ry = r * Math.hypot(e[1], e[5], e[9]) / _c4.w * 1.15 + MARGIN;
  return [x - rx, y - ry, x + rx, y + ry];
}
const hit = (a, b) => !a || !b || (a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]);
const SHAPE_R = [Math.sqrt(3) / 2, 1];   // raggio della forma (cubo unitario, icosaedro di raggio 1)
const _s = new THREE.Vector3();
// copia i fantasmi visibili nei blocchi (prima di ogni render)
const items = [];
export function syncInstanced(camera) {
  scene.updateMatrixWorld(); camera.updateMatrixWorld();
  _ps.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); _fr.setFromProjectionMatrix(_ps);
  for (const P of pools) P.used = 0;
  const orders = new Set();
  for (const P of pools) {
    const L = [];
    for (const m of P.ghosts) if (m.visible) { m.updateMatrix(); L.push(m); }
    if (!P.sorted) fillRun(P, L, 0, L.length);
    else { P.list = L; if (L.length) orders.add(P.renderOrder); }
  }
  // pool trasparenti: la coda trasparente di three.js (renderOrder, profondità dal fondo, ordine di creazione) con dentro anche
  // gli altri oggetti trasparenti della scena. Ogni blocco si disegna dove sta la sua prima particella; una particella entra
  // nel blocco aperto del suo pool solo se non si sovrappone sullo schermo a nulla di quello che è stato scavalcato
  // (oggetti o particelle di altri pool arrivati dopo l'apertura del blocco): dove nulla si sovrappone, l'ordine non cambia i pixel
  if (!orders.size) { hideRest(); return; }
  // gli altri oggetti trasparenti della scena (una sola visita), divisi per renderOrder
  const others = new Map([...orders].map(R => [R, []]));
  scene.traverseVisible(o => {
    if (chunkSet.has(o) || !(o.isMesh || o.isLine || o.isPoints || o.isSprite)) return;
    const L = others.get(o.renderOrder); if (!L) return;
    const mt = o.material; if (!mt || (Array.isArray(mt) ? !mt.some(x => x.transparent) : !mt.transparent)) return;
    if (o.frustumCulled && !o.isSprite && !_fr.intersectsObject(o)) return;
    let r = null;
    if (o.isSprite) r = rect(_v.setFromMatrixPosition(o.matrixWorld), 0.75 * Math.max(o.scale.x, o.scale.y));
    else if (o.geometry) {
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
      const bs = o.geometry.boundingSphere;
      r = rect(_v.copy(bs.center).applyMatrix4(o.matrixWorld), bs.radius * o.matrixWorld.getMaxScaleOnAxis());
    }
    L.push({z: _s.setFromMatrixPosition(o.matrixWorld).applyMatrix4(_ps).z, id: o.id, m: null, P: null, r});
  });
  for (const R of orders) {
    items.length = 0;
    for (const P of pools) if (P.sorted && P.renderOrder === R) for (const m of P.list) {
      _m.multiplyMatrices(m.matrix, m.userData.base);
      _v.setFromMatrixPosition(m.matrix);
      items.push({z: _s.copy(_v).applyMatrix4(_ps).z, id: m.userData.i, m, P, r: rect(_v, SHAPE_R[m.userData.shape] * _m.getMaxScaleOnAxis())});
    }
    for (const it of others.get(R)) items.push(it);
    items.sort((a, b) => b.z - a.z || (a.P === b.P ? a.id - b.id : 0));
    const open = new Map();   // pool → {list, bar: rettangoli scavalcati}
    const close = run => { fill(run.P, run.list, 0, run.list.length); open.delete(run.P); };
    for (const it of items) {
      if (it.P) {
        let run = open.get(it.P);
        if (run && (run.list.length >= CAP || run.bar.some(b => hit(b, it.r)))) { close(run); run = null; }
        if (!run) { run = {P: it.P, list: [], bar: []}; open.set(it.P, run); }
        run.list.push(it.m);
      }
      for (const run of open.values()) if (run.P !== it.P) run.bar.push(it.r);   // scavalcato dai blocchi aperti degli altri pool
    }
    for (const run of [...open.values()]) close(run);
  }
  hideRest();
}
// spegne i blocchi non usati in questo fotogramma
function hideRest() { for (const P of pools) for (let k = P.used; k < P.chunks.length; k++) { P.chunks[k].mesh.visible = false; P.chunks[k].mesh.count = 0; } }

// i pool degli effetti
// trasparenti a fusione normale (fiamme, gelo, schegge del tuono, spirito, Bolt): un pool solo, così restano ordinati anche tra loro
export const fxPool = instPool({material: new THREE.MeshBasicMaterial({transparent: true, depthWrite: false, fog: false}), shapes: ['box', 'ico'], sorted: true});
// saette della scia del tuono: disegnate dopo le scie (renderOrder 4)
export const arcPool = instPool({material: new THREE.MeshBasicMaterial({transparent: true, depthWrite: false, fog: false}), sorted: true, renderOrder: 4});
// additive (scintille, schegge di ghiaccio, scintille verdi): ordinate anche loro (sopra o sotto un trasparente normale cambia)
export const addPool = instPool({material: new THREE.MeshBasicMaterial({transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false}), shapes: ['box', 'ico'], sorted: true});
// opache con luce (sangue, schegge di scudo, sassolini)
export const solidPool = instPool({material: new THREE.MeshLambertMaterial()});
