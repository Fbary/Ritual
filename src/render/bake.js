// Ritual — "cottura" dei modelli costruiti a primitive: i pezzi che si muovono insieme diventano una sola mesh (meno draw call).
// I modelli restano costruiti nel codice come prima; qui, una volta sola, i pezzi figli dello stesso nodo si fondono:
// - pezzi con materiale "semplice" (Lambert opaco, senza emissive né texture): il colore del materiale va nei vertici e tutti
//   condividono un unico materiale a colori dei vertici (a schermo identico: colore del vertice × bianco);
// - pezzi il cui materiale va tenuto (si anima: lampeggi, bagliori, trasparenze): si fondono solo quelli con lo stesso materiale;
// - pezzi da lasciare stare (skip): restano come sono.
// Le fusioni sono separate per ombre (proiettate/ricevute), lato e ordine di disegno, così il risultato non cambia.

// (in r128 MeshLambertMaterial non ha flatShading: le facce piatte vengono dalle normali per faccia delle geometrie, che restano)
const shared = new Map();   // materiale a colori dei vertici condiviso, per lato
function vcMat(side) {
  if (!shared.has(side)) shared.set(side, new THREE.MeshLambertMaterial({vertexColors: true, side}));
  return shared.get(side);
}
// materiale che si può portare nei vertici senza cambiare l'aspetto
export function plain(mt) {
  return mt && mt.type === 'MeshLambertMaterial' && !mt.transparent && !mt.map && !mt.alphaMap && !mt.emissiveMap && !mt.userData.keep &&
    mt.emissive.r + mt.emissive.g + mt.emissive.b === 0 && mt.opacity === 1 && !mt.onBeforeCompile.toString().includes('discard');
}

const rel = new THREE.Matrix4(), inv = new THREE.Matrix4(), col = new THREE.Color();
// unisce le mesh date in una geometria nello spazio di root; color: tinge i vertici col colore del materiale di ogni pezzo
function mergeGeo(meshes, root, color) {
  const pos = [], nor = [], cols = [];
  inv.copy(root.matrixWorld).invert();
  for (const m of meshes) {
    rel.multiplyMatrices(inv, m.matrixWorld);
    const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
    g.applyMatrix4(rel);
    if (!g.attributes.normal) g.computeVertexNormals();
    const p = g.attributes.position, n = g.attributes.normal, c = g.attributes.color, mirror = rel.determinant() < 0;
    for (let i = 0; i < p.count; i++) {
      // un pezzo specchiato (scala negativa) inverte il verso dei triangoli: si scambiano due vertici per tenerli rivolti fuori
      const j = mirror ? i - i % 3 + [0, 2, 1][i % 3] : i;
      pos.push(p.getX(j), p.getY(j), p.getZ(j)); nor.push(n.getX(j), n.getY(j), n.getZ(j));
      if (color) {
        col.copy(m.material.color);
        if (m.material.vertexColors && c) col.multiply(new THREE.Color(c.getX(j), c.getY(j), c.getZ(j)));
        cols.push(col.r, col.g, col.b);
      }
    }
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  if (color) out.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  return out;
}

// i pezzi che appartengono a node: le mesh discendenti, fermandosi ai nodi in stop (nodi animati per conto loro)
function piecesOf(node, stop, skip) {
  const list = [];
  const walk = o => {
    for (const c of o.children) {
      if (skip.has(c) || stop.has(c)) continue;
      if (c.isMesh && !c.isInstancedMesh && !c.isSkinnedMesh && c.children.length === 0 && c.visible && !Array.isArray(c.material)) list.push(c);
      else if (!c.isMesh && c.type === 'Group' && !c.isScene && c.visible) walk(c);   // gruppi fermi: si attraversano
    }
  };
  walk(node);
  return list;
}

// cuoce i pezzi di node (vedi sopra). stop: nodi figli che si muovono da soli (si cuociono a parte, non qui);
// keep: materiali da tenere; skip: mesh da non toccare. Restituisce le mesh create.
export function bakeNode(node, {stop = [], keep = [], skip = []} = {}) {
  const stopS = new Set(stop), keepS = new Set(keep), skipS = new Set(skip);
  node.updateWorldMatrix(true, true);
  const groups = new Map();
  for (const m of piecesOf(node, stopS, skipS)) {
    const mt = m.material, vc = !keepS.has(mt) && plain(mt);
    if (!vc && !keepS.has(mt)) continue;   // materiale speciale non dichiarato: resta com'è
    const k = [vc ? 'vc' : mt.uuid, m.castShadow, m.receiveShadow, mt.side, m.renderOrder].join('|');
    if (!groups.has(k)) groups.set(k, {vc, mt, list: []});
    groups.get(k).list.push(m);
  }
  const made = [];
  for (const {vc, mt, list} of groups.values()) {
    if (list.length < 2 && !vc) continue;   // un solo pezzo col suo materiale: niente da guadagnare
    const geo = mergeGeo(list, node, vc);
    const mesh = new THREE.Mesh(geo, vc ? vcMat(mt.side) : mt);
    mesh.castShadow = list[0].castShadow; mesh.receiveShadow = list[0].receiveShadow; mesh.renderOrder = list[0].renderOrder;
    for (const m of list) m.parent.remove(m);
    node.add(mesh); made.push(mesh);
  }
  // gruppi fermi rimasti vuoti: via
  const prune = o => { for (const c of [...o.children]) if (c.type === 'Group' && !stopS.has(c) && !skipS.has(c)) { prune(c); if (!c.children.length) o.remove(c); } };
  prune(node);
  return made;
}

// cuoce un personaggio (o un modello animato) restituito da makeHero / makeFoe / makeSlime ({g, mats, ...riferimenti}):
// in ogni nodo (perni, gruppi) si fondono solo i suoi pezzi diretti, così ogni parte si muove come prima.
// Restano come sono i pezzi e i materiali a cui il modello tiene un riferimento (occhi, lama, cappello…: il codice li anima).
// I materiali in m.mats (lampo da colpo e tinte degli stati: cambiano l'emissive di tutto il corpo) vanno in un materiale a
// colori dei vertici proprio di questo modello, che prende il loro posto in m.mats; gli altri materiali semplici in uno condiviso.
// I pezzi con userData.lower (restano con le gambe quando il nemico è tagliato a metà) si fondono a parte e restano marcati.
export function bakeModel(m) {
  const refs = new Set(), refMats = new Set(), tinted = new Set(m.mats || []);
  const look = v => {
    if (!v || typeof v !== 'object') return;
    if (v.isObject3D) refs.add(v); else if (v.isMaterial) { if (!tinted.has(v)) refMats.add(v); }
  };
  for (const [k, v] of Object.entries(m)) {
    if (k === 'g' || k === 'mats') continue;
    if (Array.isArray(v)) v.forEach(x => { look(x); if (x && !x.isObject3D && typeof x === 'object') Object.values(x).forEach(look); });
    else look(v);
  }
  let own = null;   // materiale a colori dei vertici del corpo di questo modello (nasce solo se serve)
  const nodes = [];
  m.g.traverse(o => { if (!o.isMesh || o.children.length) nodes.push(o); });
  m.g.updateWorldMatrix(true, true);
  for (const node of nodes) {
    const groups = new Map();
    for (const c of node.children) {
      if (!c.isMesh || c.children.length || refs.has(c) || !c.visible || c.isInstancedMesh || c.isSkinnedMesh || Array.isArray(c.material)) continue;
      const mt = c.material, simple = !refMats.has(mt) && plain(mt);
      // materiali speciali (e pezzi del corpo a due facce): si fondono solo i pezzi con lo stesso materiale
      const kind = simple ? (tinted.has(mt) ? (mt.side === THREE.FrontSide ? 'T' : mt.uuid) : 'P') : mt.uuid;
      const k = [kind, c.castShadow, c.receiveShadow, mt.side, c.renderOrder, !!c.userData.lower, c.frustumCulled].join('|');
      if (!groups.has(k)) groups.set(k, {kind, mt, list: []});
      groups.get(k).list.push(c);
    }
    for (const {kind, mt, list} of groups.values()) {
      if (list.length < 2 && kind !== 'T') continue;   // un pezzo solo col suo materiale: niente da guadagnare
      const mat = kind === 'T' ? own || (own = new THREE.MeshLambertMaterial({vertexColors: true})) : kind === 'P' ? vcMat(mt.side) : mt;
      const mesh = new THREE.Mesh(mergeGeo(list, node, mat !== mt), mat);
      const f = list[0];
      mesh.castShadow = f.castShadow; mesh.receiveShadow = f.receiveShadow; mesh.renderOrder = f.renderOrder; mesh.frustumCulled = f.frustumCulled;
      if (f.userData.lower) mesh.userData.lower = true;
      for (const c of list) node.remove(c);
      node.add(mesh);
    }
  }
  if (own && m.mats) {   // in m.mats restano i materiali del corpo ancora usati da qualche pezzo, più quello nuovo
    const used = new Set(); m.g.traverse(o => { if (o.isMesh) used.add(o.material); });
    const keep = m.mats.filter(mt => used.has(mt));
    m.mats.length = 0; m.mats.push(...keep, own);
  }
  return m;
}
