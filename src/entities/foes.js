// Ritual — modelli dei nemici umanoidi (Fighter, Archer, Knight) nello stile low poly faccettato del player (hero.js).
// Stessa struttura di makeHumanoid: pivot di braccia (spalla 1.52) e gambe (anca 0.84) agli stessi punti, mano a -0.6,
// testa in un gruppo (vola via intera), gambe figlie dirette del busto (taglio all'anca): IA, animazioni e morti restano valide.
// Restituisce gli stessi campi di makeHumanoid (sword/swordMesh/bladeMat o bow/nock/nockMat, eyes/eyesX, mats).
import {lam, scene} from '../render/world.js';
import {cboxGeo, flat, prismGeo, wedgeGeo} from './hero.js';
import {bakeModel} from '../render/bake.js';

const BOX = (w, h, d) => new THREE.BoxGeometry(w, h, d);
// kind: 'fighter' | 'archer' | 'knight' | 'sorcerer' (colori in FOE_COLORS, armi in FOE_WEAPONS)
export function makeFoe(kind) {
  const c = FOE_COLORS[kind], w = FOE_WEAPONS[kind], mats = [];
  const M = {}; for (const k in c) { M[k] = lam(c[k]); mats.push(M[k]); }   // materiali del corpo: lampo da colpo e tinte degli stati
  const put = (parent, geo, mat, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m;
  };
  const pivot = (parent, x, y) => { const o = new THREE.Object3D(); o.position.set(x, y, 0); parent.add(o); return o; };
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const SH = 1.52, HIP = 0.84, armor = kind === 'knight', mage = kind === 'sorcerer';
  let hatG = null;   // cappello del sorcerer (staccabile)

  // ---------- busto ----------
  const chestH = 0.48, chestY = SH - 0.06 - chestH / 2, beltY = chestY - chestH / 2 - 0.05;
  put(body, cboxGeo(armor ? 0.7 : 0.62, armor ? 0.52 : 0.5, chestH, armor ? 0.4 : 0.36), M.top, 0, chestY);
  put(body, cboxGeo(0.52, 0.52, 0.1, 0.34), M.belt, 0, beltY);
  put(body, BOX(0.11, 0.09, 0.04), M.buckle, 0, beltY, 0.18);
  const hips = put(body, cboxGeo(0.52, 0.48, beltY - 0.05 - (HIP + 0.16), 0.32), M.bottom, 0, (beltY - 0.05 + HIP + 0.16) / 2);
  // userData.lower: pezzi del corpo che restano con le gambe quando è tagliato a metà (fx/gore.js launchTop)
  if (mage) hips.userData.lower = true;
  if (armor) {
    put(body, cboxGeo(0.34, 0.22, 0.34, 0.06), M.trim, 0, chestY + 0.02, 0.2);                 // costola della corazza
    for (const s of [-1, 1]) put(body, cboxGeo(0.24, 0.2, 0.22, 0.06), M.topDk, s * 0.15, beltY - 0.18, 0.15);   // falde
    put(body, cboxGeo(0.36, 0.34, 0.1, 0.34), M.topDk, 0, SH - 0.02);                           // gorgiera
  } else if (mage) {   // tunica lunga fino ai piedi (le gambe si muovono sotto), mantellina con orlo chiaro, amuleto
    // gonna della tunica (resta con le gambe se tagliato a metà)
    put(body, prismGeo(0.33, 0.52, beltY - 0.12, 8, 1, 0.85), M.bottom, 0, (beltY + 0.12) / 2 - 0.02).userData.lower = true;
    put(body, prismGeo(0.53, 0.53, 0.06, 8, 1, 0.85), M.trim, 0, 0.12).userData.lower = true;      // orlo
    const band = put(body, BOX(0.1, beltY - 0.2, 0.03), M.trim, 0, (beltY + 0.2) / 2, 0.29); band.rotation.x = -0.14; band.userData.lower = true;   // banda sul davanti
    put(body, cboxGeo(0.86, 0.62, 0.2, 0.5), M.topDk, 0, SH - 0.05);                             // mantellina
    put(body, cboxGeo(0.88, 0.88, 0.04, 0.52), M.trim, 0, SH - 0.15);
    put(body, BOX(0.03, 0.2, 0.02), M.trim, 0, chestY + 0.1, 0.19);
    put(body, new THREE.OctahedronGeometry(0.07, 0), M.gem, 0, chestY - 0.02, 0.2);              // amuleto
  } else {
    put(body, cboxGeo(0.58, 0.66, 0.26, 0.38), M.topDk, 0, beltY - 0.17);                        // gonnellino della tunica
    if (kind === 'archer') {   // gilet di cuoio aperto sul davanti (si vede la tunica in mezzo)
      put(body, cboxGeo(0.66, 0.54, chestH - 0.04, 0.4), M.vest, 0, chestY - 0.01);
      put(body, cboxGeo(0.16, 0.12, chestH - 0.05, 0.05), M.top, 0, chestY - 0.01, 0.185);
      for (const s of [-1, 1]) put(body, BOX(0.05, 0.05, 0.03), M.buckle, s * 0.1, chestY + 0.06, 0.205);   // fermagli
    }
    put(body, BOX(0.08, 0.62, 0.04), M.belt, 0, chestY, kind === 'archer' ? 0.215 : 0.19).rotation.z = kind === 'archer' ? -0.62 : 0.62;   // cinghia faretra / bandoliera
    put(body, cboxGeo(0.3, 0.3, 0.08, 0.3), M.topDk, 0, SH - 0.02);                              // colletto
  }

  // ---------- testa ----------
  const HS = 1.08, head = new THREE.Group(); head.position.y = SH + 0.3 * HS; head.scale.setScalar(HS); body.add(head);
  put(head, prismGeo(0.27, 0.22, 0.46, 8, 1, 0.98), M.skin);
  put(head, prismGeo(0.22, 0.12, 0.1, 8), M.skin, 0, -0.27);
  const eyes = [], eyesX = [];
  const face = () => { for (const s of [-1, 1]) {
    const eye = new THREE.Group(); eye.position.set(s * 0.1, -0.02, 0.255); head.add(eye); eyes.push(eye);
    put(eye, BOX(0.07, 0.11, 0.02), M.dark);
    put(head, BOX(0.12, 0.035, 0.02), M.dark, s * 0.1, 0.08, 0.25).rotation.z = s * 0.38;      // sopracciglia aggrottate
    const xg = new THREE.Group(); xg.position.set(s * 0.1, -0.02, 0.256); xg.visible = false; head.add(xg); eyesX.push(xg);   // occhi da morto
    for (const r of [0.785, -0.785]) { const b = new THREE.Mesh(BOX(0.13, 0.032, 0.02), M.dark); b.rotation.z = r; xg.add(b); }
  } };
  if (kind === 'fighter') {   // brigante: cappuccio con punta, maschera di stoffa, mantellina
    face();
    put(head, prismGeo(0.31, 0.3, 0.2, 8), M.hood, 0, 0.2, -0.02);
    for (const s of [-1, 1]) put(head, prismGeo(0.08, 0.1, 0.5, 6, 1, 2.6), M.hood, s * 0.27, -0.02, -0.04);
    put(head, prismGeo(0.3, 0.28, 0.52, 8, 1, 0.45), M.hood, 0, -0.02, -0.17);
    put(head, wedgeGeo(0.56, 0.1, 0.1, 0.4, 0.02), M.hood, 0, 0.15, 0.24);                        // bordo sulla fronte
    put(head, cboxGeo(0.5, 0.42, 0.18, 0.1), M.mask, 0, -0.18, 0.22);                              // maschera
    put(head, prismGeo(0, 0.13, 0.36, 6), M.hood, 0, 0.12, -0.34).rotation.x = -1.9;              // punta che ricade
    put(body, cboxGeo(0.8, 0.6, 0.14, 0.5), M.hood, 0, SH - 0.06, -0.01);                          // mantellina
  } else if (kind === 'archer') {   // capelli biondi, fascia rossa, coda
    face();
    put(head, prismGeo(0.3, 0.29, 0.16, 8), M.hair, 0, 0.22, -0.01);
    put(head, prismGeo(0.29, 0.25, 0.32, 8, 1, 0.5), M.hair, 0, 0.03, -0.15);
    put(head, cboxGeo(0.56, 0.56, 0.06, 0.56), M.band, 0, 0.15, 0);
    for (const x of [-0.24, 0.24]) put(head, BOX(0.07, 0.24, 0.2), M.hair, x, 0.02, -0.02);
    put(head, prismGeo(0.09, 0.03, 0.44, 6), M.hair, 0, 0.08, -0.36).rotation.x = 0.5;
    put(head, prismGeo(0.07, 0.07, 0.06, 6), M.band, 0, 0.24, -0.28).rotation.x = 0.5;
  } else if (mage) {   // cappuccio profondo e cappello a punta piegato all'indietro, con la fascia chiara; volto in ombra
    face();
    put(head, prismGeo(0.31, 0.3, 0.42, 8, 1, 0.98), M.hood, 0, 0.02, -0.05);
    for (const sd of [-1, 1]) put(head, prismGeo(0.08, 0.1, 0.48, 6, 1, 2.4), M.hood, sd * 0.27, -0.04, -0.02);
    // cappello: un gruppo solo (tesa, fascia, cono, punta) che alla morte vola via (Sorcerer.die)
    const hat = new THREE.Group(); hat.position.set(0, 0.24, -0.02); head.add(hat); hatG = hat;
    put(hat, prismGeo(0.46, 0.46, 0.05, 10), M.hood, 0, 0, 0);                                        // tesa
    put(hat, prismGeo(0.29, 0.29, 0.07, 8), M.trim, 0, 0.05, 0);                                      // fascia
    put(hat, prismGeo(0.16, 0.28, 0.36, 8), M.hood, 0, 0.24, -0.01);
    const tip = put(hat, prismGeo(0, 0.16, 0.34, 8), M.hood, 0, 0.48, -0.07); tip.rotation.x = -0.6;  // punta piegata
    put(head, cboxGeo(0.44, 0.4, 0.14, 0.06), M.shade, 0, 0.14, 0.24);                               // ombra della tesa sulla fronte
  } else {   // elmo a secchio, visiera a T, cresta di penne azzurre (niente occhi: la visiera è il volto)
    put(head, prismGeo(0.31, 0.3, 0.56, 8), M.helm, 0, 0.02);
    put(head, prismGeo(0.27, 0.31, 0.06, 8), M.trim, 0, 0.32);
    put(head, BOX(0.04, 0.46, 0.08), M.trim, 0, 0.06, 0.3);
    const slit = new THREE.Group(); slit.position.set(0, 0, 0.3); head.add(slit); eyes.push(slit);
    put(slit, BOX(0.38, 0.06, 0.03), M.slit, 0, 0.05); put(slit, BOX(0.07, 0.2, 0.03), M.slit, 0, -0.06);
    const xg = new THREE.Group(); xg.position.set(0, 0.02, 0.31); xg.visible = false; head.add(xg); eyesX.push(xg);
    for (const s of [-1, 1]) for (const r of [0.785, -0.785]) { const b = new THREE.Mesh(BOX(0.13, 0.032, 0.02), M.slit); b.rotation.z = r; b.position.x = s * 0.1; xg.add(b); }
    for (const [y, z, h, rx] of [[0.46, 0.04, 0.3, -0.25], [0.38, -0.22, 0.26, -0.9], [0.24, -0.34, 0.22, -1.4]]) put(head, prismGeo(0.08, 0.06, h, 4, 0.5, 1.4), M.plume, 0, y, z).rotation.x = rx;
  }

  // ---------- braccia ----------
  const arm = (x, side) => {
    const p = pivot(body, x, SH);
    if (mage) {   // maniche a campana, mani nude
      put(p, prismGeo(0.12, 0.13, 0.22, 6), M.top, 0, -0.06);
      put(p, prismGeo(0.12, 0.2, 0.34, 6), M.top, 0, -0.3);
      put(p, prismGeo(0.2, 0.2, 0.05, 6), M.trim, 0, -0.48);
      put(p, prismGeo(0.06, 0.07, 0.14, 6), M.skin, 0, -0.52);
      put(p, cboxGeo(0.15, 0.15, 0.14, 0.15), M.skin, 0, -0.62);
    } else if (armor) {
      put(p, prismGeo(0.15, 0.13, 0.22, 6), M.top, 0, -0.04);
      put(p, prismGeo(0.24, 0.17, 0.14, 6, 1, 0.9), M.helm, side * 0.03, 0.04).rotation.z = -side * 0.3;   // spallacci
      put(p, prismGeo(0.2, 0.22, 0.06, 6, 1, 0.9), M.trim, side * 0.05, -0.05).rotation.z = -side * 0.3;
      put(p, prismGeo(0.09, 0.08, 0.2, 6), M.bottom, 0, -0.2);
      put(p, prismGeo(0.1, 0.09, 0.08, 6), M.helm, 0, -0.3);                                       // cubitiera
      put(p, prismGeo(0.08, 0.1, 0.2, 6), M.top, 0, -0.42);
      put(p, cboxGeo(0.22, 0.22, 0.18, 0.22), M.helm, 0, -0.62);                                   // guanto d'arme
      put(p, BOX(0.23, 0.05, 0.23), M.trim, 0, -0.55);
    } else {
      put(p, prismGeo(0.12, 0.11, 0.2, 6), M.top, 0, -0.04);
      put(p, prismGeo(0.085, 0.07, 0.2, 6), M.top, 0, -0.2);
      put(p, prismGeo(0.07, 0.06, 0.2, 6), M.skin, 0, -0.37);
      put(p, prismGeo(0.095, 0.095, 0.12, 6), M.glove, 0, -0.5);
      put(p, cboxGeo(0.19, 0.19, 0.17, 0.19), M.glove, 0, -0.62);
      put(p, BOX(0.2, 0.04, 0.2), M.belt, 0, -0.56);
    }
    return p;
  };
  const armL = arm(-0.43, -1), armR = arm(0.43, 1);
  armR.rotation.order = 'YXZ';

  // ---------- gambe ----------
  const leg = x => {
    const p = pivot(body, x, HIP);
    put(p, prismGeo(0.14, 0.115, 0.34, 6, 1, 1.05), M.bottom, 0, -0.17);
    put(p, prismGeo(0.13, 0.125, 0.12, 6), M.bottom, 0, -0.4);
    if (armor) {
      put(p, prismGeo(0.15, 0.1, 0.2, 6), M.helm, 0, -0.4, 0.08).rotation.x = -0.4;               // ginocchiello a punta
      put(p, prismGeo(0.12, 0.14, 0.26, 6), M.top, 0, -0.58);                                     // schiniere
      put(p, cboxGeo(0.26, 0.28, 0.14, 0.3), M.helm, 0, -HIP + 0.12, 0.02);
      put(p, wedgeGeo(0.26, 0.11, 0.44, 0.4, 0.08), M.helm, 0, -HIP + 0.065, 0.1);                // scarpa d'arme a punta
      put(p, BOX(0.27, 0.03, 0.44), M.sole, 0, -HIP + 0.015, 0.1);
    } else {
      put(p, cboxGeo(0.19, 0.15, 0.14, 0.1), M.knee, 0, -0.4, 0.1).rotation.x = -0.15;              // ginocchiera di cuoio
      put(p, prismGeo(0.1, 0.12, 0.26, 6), M.bottom, 0, -0.56);
      for (const y of [-0.5, -0.6]) put(p, prismGeo(0.125, 0.125, 0.035, 6), M.wrap, 0, y);       // fasce sugli stinchi
      put(p, cboxGeo(0.24, 0.26, 0.16, 0.27), M.boot, 0, -HIP + 0.14, 0.01);
      put(p, wedgeGeo(0.25, 0.12, 0.36, 0.55, 0.06), M.boot, 0, -HIP + 0.07, 0.08);
      put(p, BOX(0.26, 0.03, 0.38), M.sole, 0, -HIP + 0.015, 0.08);
    }
    return p;
  };
  const legL = leg(-0.16), legR = leg(0.16);
  const out = {g, body, head, legL, legR, armL, armR, eyes, eyesX, mats};
  if (hatG) out.hat = hatG;

  if (kind === 'archer') {
    // arco in mano (sinistra): flettenti verso l'avanti, corda dietro. bow.rotation.x = "polso"
    const bow = new THREE.Group(); bow.position.y = -0.6; armL.add(bow);
    const wood = lam(w.wood), str = lam(0xf1ead8);
    const bp = (geo, mat, y, z, rx, parent = bow) => { const m = put(parent, geo, mat, 0, y, z); m.rotation.x = rx || 0; return m; };
    const cyl = (rt, rb, h) => flat(new THREE.CylinderGeometry(rt, rb, h, 6));
    bp(cyl(0.075, 0.075, 0.26), M.belt, 0, 0.02);                                                  // impugnatura
    bp(cyl(0.05, 0.065, 0.42), wood, 0.29, -0.05, -0.32); bp(cyl(0.065, 0.05, 0.42), wood, -0.29, -0.05, 0.32);   // flettenti
    bp(cyl(0.025, 0.045, 0.26), wood, 0.57, -0.2, -0.8); bp(cyl(0.045, 0.025, 0.26), wood, -0.57, -0.2, 0.8);     // punte
    bp(BOX(0.022, 1.34, 0.022), str, 0, -0.27);                                                     // corda
    // freccia incoccata: visibile solo in mira (lungo l'asse z dell'arco = avanti quando è alzato)
    const nock = new THREE.Group(); bow.add(nock); nock.visible = false;
    const nockMat = lam(0x7a4a26);   // stesso legno scuro delle frecce in volo
    bp(BOX(0.045, 0.045, 1.0), nockMat, 0, 0.22, 0, nock);
    const ntip = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.24, 8), lam(0xb7c2cb));
    ntip.rotation.x = Math.PI / 2; ntip.position.set(0, 0, 0.84); nock.add(ntip);
    bp(BOX(0.02, 0.16, 0.2), lam(0xe8e8e8), -0.18, 0, 0, nock).position.set(0, 0, -0.18);
    bow.scale.setScalar(1.45);
    // faretra sulla schiena, in diagonale, con le penne delle frecce
    const q = new THREE.Group(); q.position.set(0.12, 1.3, -0.32); q.rotation.z = -0.4; body.add(q);
    put(q, prismGeo(0.15, 0.12, 0.8, 6, 1, 0.8), wood);
    put(q, prismGeo(0.17, 0.17, 0.08, 6, 1, 0.8), M.belt, 0, 0.36); put(q, prismGeo(0.14, 0.14, 0.06, 6, 1, 0.8), M.belt, 0, -0.2);
    for (const [x, z, h] of [[-0.06, 0.03, 0.2], [0.05, -0.03, 0.26], [0.0, 0.05, 0.16]]) put(q, prismGeo(0, 0.05, h, 4), str, x, 0.4 + h / 2, z);
    Object.assign(out, {bow, nock, nockMat});
  } else if (mage) {
    // sfera che si forma tra le mani durante il lancio: nucleo rosso, alone bianco (davanti al petto, cresce col cast)
    const orb = new THREE.Group(); orb.position.set(0, 1.3, 0.8); orb.visible = false; body.add(orb);
    const orbMat = new THREE.MeshBasicMaterial({color: w.core});
    const orbGlow = new THREE.MeshBasicMaterial({color: w.glow, transparent: true, opacity: 0.35, depthWrite: false});
    orb.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.34, 0), orbMat));
    orb.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.56, 1), orbGlow));
    Object.assign(out, {orb, orbMat, orbGlow});
  } else {
    // spada in mano (destra): "sword" è il polso (sword.rotation.x la inclina avanti), la lama prosegue l'asse del braccio
    const sword = new THREE.Group(); sword.position.y = -0.6; armR.add(sword);
    const swordMesh = new THREE.Group(); sword.add(swordMesh);
    const part = (w, h, d, mat, y) => put(swordMesh, BOX(w, h, d), mat, 0, y);
    const guard = lam(w.guard), grip = lam(0x3a2a1e), bladeMat = lam(w.blade), fullerMat = lam(w.fuller);
    part(0.1, 0.08, 0.1, guard, 0.07); part(0.07, 0.24, 0.07, grip, -0.06); part(0.42, 0.07, 0.12, guard, -0.21);
    part(0.13, 0.92, 0.04, bladeMat, -0.7); part(0.07, 0.12, 0.035, bladeMat, -1.2); part(0.03, 0.86, 0.05, fullerMat, -0.69);
    Object.assign(out, {sword, swordMesh, bladeMat, fullerMat});
  }
  g.scale.setScalar(1.35);
  scene.add(g);
  return bakeModel(out);   // pezzi fusi per nodo (render/bake.js)
}

// colori: il corpo (in mats) e, a parte, armi (guard/blade/fuller o wood)
const BRIGAND = {top: 0x86c96a, topDk: 0x5f9a4c, bottom: 0x2d5a2b, skin: 0xd6dde3, dark: 0x22302a, belt: 0x4a3a28, buckle: 0x8d969e,
  glove: 0x5c4a34, knee: 0x6b5638, wrap: 0xb9b08f, boot: 0x3b3226, sole: 0x1c1813};
export const FOE_COLORS = {
  fighter: {...BRIGAND, hood: 0x4f8f3f, mask: 0x2f4a2a},
  archer: {...BRIGAND, hair: 0xe8c45a, band: 0x8a3a2a, vest: 0x7a5636},
  sorcerer: {top: 0xece6da, topDk: 0xd3cbbd, bottom: 0xe4ddd0, trim: 0xc8232b, hood: 0xf3eee5, shade: 0x4a2c2a, gem: 0xff2a2a,
    skin: 0xd6dde3, dark: 0x2a1414, belt: 0x8e1a20, buckle: 0xe8c48a, knee: 0xd3cbbd, wrap: 0xd3cbbd, boot: 0x6a2a24, sole: 0x3a1614, glove: 0xd6dde3},
  knight: {top: 0xb8c0c8, topDk: 0x8e979f, bottom: 0x6e7781, dark: 0x2a3038, helm: 0xc9d0d7, trim: 0x9aa4ad, slit: 0x1b1f24, plume: 0x4fb8ff,
    belt: 0x4a3a28, buckle: 0xd0a24a, sole: 0x3a4048, skin: 0xd6dde3},
};
export const FOE_WEAPONS = {
  fighter: {guard: 0x8d969e, blade: 0xeef2f5, fuller: 0xc3ccd3},
  archer: {wood: 0x8a5228},
  knight: {guard: 0x9aa4ad, blade: 0xeef2f5, fuller: 0xc3ccd3},
  sorcerer: {core: 0xff2a2a, glow: 0xffffff},   // nucleo rosso (nemico), alone di luce bianca
};
