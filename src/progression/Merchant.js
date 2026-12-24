// Ritual — il mercante: dopo un'ondata ogni MERCHANT_EVERY arriva al posto della pausa.
// Durante la partita i quattro pilastri del negozio sono cerchi incisi a terra (nord, sud, est, ovest, a PED_DIST dal centro).
// Arrivo: comandi fermi, due sezioni a scorrimento chiudono il centro (il teschio resta carico ma spento), la camera si allarga
// sull'arena, il mercante compare sulla diagonale opposta al player, i pilastri emergono a scatti (chi è sopra un cerchio viene
// spinto piano verso il centro prima che salgano) e sopra ciascuno galleggia l'oggetto in vendita (due cuori e due scudi).
// Negozio: vicino a un pilastro la camera stringe e si apre la scheda; tenendo premuto l'attacco si compra (BUY_T).
// Un colpo al mercante lo congeda: si dissolve, i pilastri rientrano, il centro si riapre e riparte la regia delle ondate.
import {game} from '../core/game.js';
import {angDiff} from '../core/math.js';
import {BODY_R, BUY_T, MERCHANT_PRICE, MERCHANT_PRICE_STEP, MERCHANT_R, MERCHANT_ZOOM, PED_DIST, PED_NEAR, PED_RAD} from '../data/tuning.js';
import {gc, lam, scene} from '../render/world.js';
import {makeHumanoid, makeShield} from '../entities/models.js';
import {P} from '../entities/Player.js';
import {HEART_ROWS, heartSvg, shieldSvg} from '../ui/icons.js';
import {emitEnergy} from './skull-charge.js';
import {showCoins} from './pickups.js';
import {emitSparks} from '../combat.js';
import {camera} from '../render/camera.js';

const SPOTS = [[0, -PED_DIST], [PED_DIST, 0], [0, PED_DIST], [-PED_DIST, 0]];   // nord (in alto sullo schermo), est, sud, ovest
const SEG = [[1.1, 0.75], [0.95, 0.75], [0.8, 0.75]], CAP = [0.95, 0.16];          // tamburi del pilastro: raggio, altezza
const STEP_T = 0.22, STEP_GAP = 0.1;                                              // uno scatto del meccanismo e la pausa dopo
const ITEMS = {
  heart: {name: 'Heart', desc: 'Restore one heart.', svg: heartSvg, cls: 'mheart'},
  shield: {name: 'Shield', desc: 'Fully restore your shield.', svg: shieldSvg, cls: 'mshield'},
};
const LID_R = 3.0, LID_H = 0.14, LID_OUT = 3.4;                                    // sezioni che coprono il teschio
const easeOut = u => 1 - Math.pow(1 - Math.min(1, Math.max(0, u)), 3);

// ---------- cerchi incisi (sempre a terra) ----------
const groove = lam(gc(0x9c7448)), grooveLt = lam(gc(0xb88f5c));
function flatRing(r0, r1, mat, x, z, y, seg = 32) {
  const m = new THREE.Mesh(new THREE.RingGeometry(r0, r1, seg, 1), mat);
  m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.receiveShadow = true; scene.add(m); return m;
}
for (const [x, z] of SPOTS) {
  flatRing(PED_RAD + 0.02, PED_RAD + 0.24, groove, x, z, 0.009);
  flatRing(0.55, 0.66, grooveLt, x, z, 0.0095, 8);
  for (let i = 0; i < 4; i++) {                       // tacche del meccanismo
    const a = i * Math.PI / 2 + Math.PI / 4, t = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.34), groove);
    t.rotation.x = -Math.PI / 2; t.rotation.z = a; t.position.set(x + Math.sin(a) * 0.86, 0.0095, z + Math.cos(a) * 0.86); scene.add(t);
  }
}

// ---------- pilastri ----------
const stoneA = lam(gc(0xb48a58)), stoneB = lam(gc(0xc49a66)), capMat = lam(gc(0xd8b583));
const glowMat = new THREE.MeshLambertMaterial({color: 0xf2c230, emissive: 0x6a4a00, flatShading: true});
const heartMat = new THREE.MeshLambertMaterial({color: 0xe8303a, emissive: 0x4a0508, flatShading: true});
const shieldMat = new THREE.MeshLambertMaterial({color: 0x6cbcf0, emissive: 0x0a2a44, flatShading: true});
const voxGeo = new THREE.BoxGeometry(0.2, 0.2, 0.2);
function heartModel() {
  const g = new THREE.Group();
  HEART_ROWS.forEach((row, y) => [...row].forEach((c, x) => {
    if (c !== 'X') return;
    const b = new THREE.Mesh(voxGeo, heartMat); b.position.set((x - 3) * 0.2, (2.5 - y) * 0.2, 0); b.castShadow = true; g.add(b);
  }));
  g.scale.setScalar(1.25); return g;
}
function shieldModel() { const s = makeShield(shieldMat); s.scale.setScalar(1.05); return s; }
const tagLayer = document.createElement('div'); tagLayer.className = 'mtags'; document.body.appendChild(tagLayer);
const card = document.createElement('div'); card.className = 'mcard'; card.hidden = true; tagLayer.appendChild(card);   // scheda dell'oggetto vicino (in alto al centro)
const peds = SPOTS.map(([x, z]) => {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.visible = false; scene.add(g);
  const segs = SEG.map(([r, h], i) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 8), i % 2 ? stoneB : stoneA);
    m.castShadow = true; m.receiveShadow = true; m.rotation.y = Math.PI / 8; g.add(m); return m;
  });
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(CAP[0], CAP[0], CAP[1], 8), capMat);
  cap.castShadow = true; cap.receiveShadow = true; cap.rotation.y = Math.PI / 8; g.add(cap);
  const glow = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.6, 8, 1), glowMat);
  glow.rotation.x = -Math.PI / 2; glow.rotation.z = Math.PI / 8; cap.add(glow); glow.position.y = CAP[1] / 2 + 0.005;
  const hold = new THREE.Group(); g.add(hold);
  const items = {heart: heartModel(), shield: shieldModel()};
  for (const k in items) { items[k].visible = false; hold.add(items[k]); }
  const tag = document.createElement('div'); tag.className = 'mtag'; tag.hidden = true; tagLayer.appendChild(tag);
  return {x, z, g, segs, cap, glow, hold, items, tag, item: null, sold: false, s: [0, 0, 0], pop: 0};
});
const TOP = SEG.reduce((a, s) => a + s[1], 0) + CAP[1];
// posa dei tamburi: s[j] = avanzamento dello scatto j (0 sotto terra, 1 fuori)
function posePed(p) {
  let base = 0;
  const lowCap = CAP[1] * (1 - p.s[0]);
  for (let i = 0; i < 3; i++) {
    let drop = lowCap;
    for (let j = 0; j <= i; j++) drop += SEG[j][1] * (1 - p.s[j]);
    p.segs[i].position.y = base - drop + SEG[i][1] / 2;
    if (i === 2) p.cap.position.y = base + SEG[2][1] - drop + CAP[1] / 2;
    base += SEG[i][1];
  }
  p.hold.position.y = p.cap.position.y + 1.35;
  p.g.visible = p.s[0] > 0.001;
}

// ---------- sezioni a scorrimento sul teschio ----------
const lidMat = lam(gc(0xb08654)), lidEdge = lam(gc(0x8f6d45));
const lids = [1, -1].map(side => {
  const g = new THREE.Group(); g.visible = false; scene.add(g);
  const half = new THREE.Mesh(new THREE.CylinderGeometry(LID_R, LID_R, LID_H, 24, 1, false, side > 0 ? 0 : Math.PI, Math.PI), lidMat);
  half.castShadow = true; half.receiveShadow = true; g.add(half);
  const face = new THREE.Mesh(new THREE.BoxGeometry(0.06, LID_H, LID_R * 2), lidEdge); face.position.x = side * 0.03; g.add(face);
  for (const r of [1.2, 2.2]) {   // scanalature sulla faccia superiore
    const ring = new THREE.Mesh(new THREE.RingGeometry(r - 0.07, r + 0.07, 16, 1, side > 0 ? -Math.PI / 2 : Math.PI / 2, Math.PI), lidEdge);
    ring.rotation.x = -Math.PI / 2; ring.position.y = LID_H / 2 + 0.004; g.add(ring);
  }
  return {g, side};
});
// u: 0 aperte (sotto terra, di lato) → 0.35 salite → 1 chiuse al centro
function poseLids(u) {
  const rise = easeOut(u / 0.35), slide = easeOut((u - 0.35) / 0.65);
  for (const l of lids) {
    l.g.visible = u > 0.001;
    l.g.position.set(l.side * LID_OUT * (1 - slide), -LID_H / 2 - 0.05 + (LID_H + 0.05) * rise, 0);
  }
}

// ---------- il mercante ----------
const M = makeHumanoid({shirt: 0x6a4a7a, pants: 0x3a2a44, skin: 0xd6dde3, dark: 0x1e1626, hood: 0x4a3358, guard: 0xf2c230, blade: 0xcfd6dc, fuller: 0x9aa4ad});
M.swordMesh.visible = false;
{   // zaino di mercanzie sulla schiena
  const pack = lam(0x8a5a32), strap = lam(0x4a2c16);
  const box = (w, h, d, mat, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.castShadow = true; M.body.add(m); };
  box(0.64, 0.78, 0.36, pack, 0, 1.3, -0.4);
  box(0.7, 0.1, 0.42, strap, 0, 1.5, -0.4);
  box(0.36, 0.24, 0.3, lam(0xf2c230), 0.05, 1.82, -0.42);   // fagotto d'oro in cima
}
M.g.visible = false;

// ---------- regia ----------
export class Merchant {
  constructor() { this.peds = peds; this.reset(); }
  reset() {
    this.phase = 'off'; this.t = 0; this.visit = 0; this.onDone = null; this.strikeT = -1; this.near = null; this.locked = false;
    this.lidU = 0; poseLids(0);
    card.hidden = true;
    for (const p of peds) { p.s = [0, 0, 0]; p.item = null; p.sold = false; p.tag.hidden = true; posePed(p); for (const k in p.items) p.items[k].visible = false; }
    M.g.visible = false; this.mx = 0; this.mz = 0;
  }
  get active() { return this.phase !== 'off'; }
  get coversSkull() { return this.lidU > 0.05; }
  get shopping() { return this.phase === 'open'; }
  price(item) { return MERCHANT_PRICE[item] + MERCHANT_PRICE_STEP * this.visit; }
  // arriva: done viene chiamato quando se ne va
  arrive(done) {
    this.phase = 'arrive'; this.t = 0; this.riseT = null; this.onDone = done; this.locked = true; this.strikeT = -1; this.near = null;
    // due cuori e due scudi in posizioni a caso
    const items = ['heart', 'heart', 'shield', 'shield'].sort(() => Math.random() - 0.5);
    peds.forEach((p, i) => { p.item = items[i]; p.sold = false; p.pop = 0; for (const k in p.items) p.items[k].visible = false; });
    // sulla diagonale opposta al player (vicino al centro: una diagonale a caso)
    const away = Math.hypot(P.pos.x, P.pos.z) > 2 ? Math.atan2(-P.pos.x, -P.pos.z) : Math.random() * Math.PI * 2;
    const diag = Math.PI / 4 + Math.round((away - Math.PI / 4) / (Math.PI / 2)) * Math.PI / 2;
    this.mx = Math.sin(diag) * MERCHANT_R; this.mz = Math.cos(diag) * MERCHANT_R;
    M.g.position.set(this.mx, 0, this.mz); M.g.visible = false; M.g.scale.setScalar(0.01);
    game.hud.banner('The Merchant has come');
    game.atkBuf = 0; game.input.cancelPress();
  }
  // congedo (colpito)
  leave() {
    if (this.phase !== 'open') return;
    this.phase = 'leave'; this.t = 0; this.locked = false; this.near = null;
    emitEnergy(this.mx, this.mz, 40, 0.8, 6, 'gold'); emitSparks(this.mx, 1.4, this.mz, 14);
    game.shake = Math.max(game.shake, 0.2);
    for (const p of peds) p.tag.hidden = true;
    card.hidden = true;
  }
  // il player attacca: se il mercante è a portata si gira verso di lui e lo colpisce. Restituisce l'angolo verso cui girarsi (o null)
  strike(face) {
    if (this.phase !== 'open' || this.strikeT >= 0) return null;
    const dx = this.mx - P.pos.x, dz = this.mz - P.pos.z, d = Math.hypot(dx, dz), a = Math.atan2(dx, dz);
    if (d > P.stats.get('atkRange') + 1 || angDiff(face, a) > Math.PI * 0.6) return null;
    this.strikeT = 0.14;   // il colpo arriva a metà fendente
    return a;
  }
  // pilastro vicino al player con l'oggetto ancora in vendita (null altrimenti)
  nearPed() {
    if (this.phase !== 'open') return null;
    let best = null, bd = PED_NEAR;
    for (const p of peds) { const d = Math.hypot(P.pos.x - p.x, P.pos.z - p.z); if (d < bd) { bd = d; best = p; } }
    return best;
  }
  status(p) {
    if (p.sold) return 'sold';
    if (p.item === 'heart' ? game.hp >= game.maxHp : P.shieldHp >= P.shieldMax) return 'full';
    return game.coins >= this.price(p.item) ? 'ok' : 'poor';
  }
  // l'attacco va al negozio? (vicino a un pilastro: tenere premuto compra, niente fendente)
  buyTarget() { const p = this.nearPed(); return p && !p.sold ? p : null; }
  buy(p = this.buyTarget()) {
    if (!p || this.status(p) !== 'ok') return false;
    game.coins -= this.price(p.item); showCoins(); game.hud.coinPop(); this.payFx();
    if (p.item === 'heart') { game.hp = Math.min(game.maxHp, game.hp + 1); game.hud.flyHeart({x: p.x, z: p.z}); }
    else P.refillShield();
    p.sold = true; p.pop = 1;
    emitSparks(p.x, p.hold.position.y, p.z, 12); emitEnergy(p.x, p.z, 16, 0.6, 5, 'gold');
    game.events.emit('merchantBuy', {item: p.item});
    return true;
  }
  update(dt) {
    if (this.phase === 'off') return;
    this.t += dt;
    const t = this.t;
    if (this.phase === 'arrive') {
      this.lidU = Math.min(1, t / 0.7); poseLids(this.lidU);
      // chi sta sopra (o accanto) a un cerchio scivola piano verso il centro, prima che il pilastro salga
      let clear = true;
      for (const p of peds) {
        const dx = P.pos.x - p.x, dz = P.pos.z - p.z, d = Math.hypot(dx, dz), need = PED_RAD + BODY_R + 0.4;
        if (d >= need) continue;
        clear = false;
        const r = Math.hypot(P.pos.x, P.pos.z) || 1, step = Math.min(need - d + 0.05, 7 * dt);
        P.pos.x -= P.pos.x / r * step; P.pos.z -= P.pos.z / r * step;
      }
      P.vel.set(0, 0, 0);
      if (t > 0.45) {   // il mercante compare
        if (!M.g.visible) { M.g.visible = true; emitEnergy(this.mx, this.mz, 34, 0.8, 6, 'gold'); }
        M.g.scale.setScalar(1.35 * easeOut((t - 0.45) / 0.3));
      }
      if (clear || t > 1.2) this.riseT = this.riseT ?? t;
      if (this.riseT != null && t >= Math.max(0.8, this.riseT)) {
        const u = t - Math.max(0.8, this.riseT);
        for (let j = 0; j < 3; j++) {
          const s0 = j * (STEP_T + STEP_GAP), sv = easeOut((u - s0) / STEP_T);
          for (const p of peds) { if (p.s[j] < 1 && sv >= 1) this.clunk(p); p.s[j] = sv; }
        }
        for (const p of peds) posePed(p);
        const end = 3 * (STEP_T + STEP_GAP);
        if (u > end) for (const p of peds) p.pop = Math.min(1, (u - end) / 0.25);
        if (u > end + 0.3) { this.phase = 'open'; this.locked = false; this.riseT = null; }
      }
    } else if (this.phase === 'open') {
      if (this.strikeT >= 0 && (this.strikeT -= dt) < 0) this.leave();
    } else if (this.phase === 'leave') {
      M.g.scale.setScalar(Math.max(0.01, 1.35 * (1 - t / 0.25)));
      if (t > 0.25) M.g.visible = false;
      for (const p of peds) p.pop = Math.max(0, 1 - t / 0.2);
      const u = t - 0.2;
      for (let j = 0; j < 3; j++) { const s0 = (2 - j) * 0.2; const sv = 1 - easeOut((u - s0) / 0.18); for (const p of peds) p.s[j] = Math.min(p.s[j], sv); }
      for (const p of peds) posePed(p);
      this.lidU = Math.max(0, 1 - (t - 0.8) / 0.6); poseLids(this.lidU);
      if (t > 1.45) {
        this.phase = 'off'; this.visit++; this.lidU = 0; poseLids(0); game.camZoomTo = 1;
        for (const p of peds) for (const k in p.items) p.items[k].visible = false;
        const cb = this.onDone; this.onDone = null; if (cb) cb();
      }
    }
    // pilastri alzati: corpi solidi; il mercante pure
    if (this.phase !== 'arrive') for (const p of peds) if (p.s[0] > 0.5) this.solid(p.x, p.z, PED_RAD + BODY_R);
    if (M.g.visible) {
      this.solid(this.mx, this.mz, BODY_R * 2);
      M.g.rotation.y = Math.atan2(P.pos.x - this.mx, P.pos.z - this.mz);
      M.body.position.y = Math.abs(Math.sin(t * 2.2)) * 0.04;
      M.armL.rotation.x = -0.25 + Math.sin(t * 2.2) * 0.08; M.armR.rotation.x = -0.25 - Math.sin(t * 2.2) * 0.08;
    }
    // oggetti che galleggiano e ruotano piano
    this.near = this.nearPed();
    for (const p of peds) {
      const it = p.items[p.item]; if (!it) continue;
      for (const k in p.items) p.items[k].visible = k === p.item && p.pop > 0.001;
      const sc = p.sold ? (p.pop = Math.max(0, p.pop - dt * 4)) * 1.6 : easeOut(p.pop);
      it.scale.setScalar(Math.max(0.001, sc) * (p.item === 'heart' ? 1.25 : 1.05));
      it.position.y = Math.sin(t * 2.4 + p.x) * 0.12;
      it.rotation.y = Math.sin(t * 1.3 + p.z) * 0.6;
      p.glow.visible = !p.sold;
    }
    this.renderTags();
  }
  // monete che volano dal contatore al mercante
  payFx() {
    const from = game.hud.coinBox.getBoundingClientRect(), v = new THREE.Vector3(this.mx, 1.6, this.mz).project(camera);
    const tx = (v.x + 1) / 2 * innerWidth, ty = (1 - v.y) / 2 * innerHeight;
    for (let i = 0; i < 4; i++) {
      const f = document.createElement('div'); f.className = 'ci flycoin';
      f.style.transform = `translate(${from.left + 10}px,${from.top + 10}px)`; f.style.transitionDelay = (i * 0.07) + 's';
      document.body.appendChild(f);
      requestAnimationFrame(() => requestAnimationFrame(() => { f.style.transform = `translate(${tx - 8 + (i - 1.5) * 6}px,${ty - 8}px) scale(.8)`; }));
      setTimeout(() => f.remove(), 800 + i * 70);
    }
  }
  clunk(p) {
    game.shake = Math.max(game.shake, 0.1);
    emitEnergy(p.x, p.z, 4, 1.0, 1.2, 'gold');
  }
  solid(x, z, r) {
    if (P.st !== 'ground') return;
    const dx = P.pos.x - x, dz = P.pos.z - z, d = Math.hypot(dx, dz);
    if (d >= r || d < 1e-4) return;
    P.pos.x = x + dx / d * r; P.pos.z = z + dz / d * r;
    const vn = (P.vel.x * dx + P.vel.z * dz) / d; if (vn < 0) { P.vel.x -= dx / d * vn; P.vel.z -= dz / d * vn; }
  }
  // camera: larga sull'arena; vicino a un pilastro stringe su player e pilastro
  camera(target) {
    if (this.near && this.phase === 'open') {
      target.set((P.pos.x + this.near.x) / 2, 0.6, (P.pos.z + this.near.z) / 2 - 1.2);   // un po' più su: la scheda in alto non copre il pilastro
      game.camZoomTo = 1;
    } else { target.set(0, 0.6, 0.6); game.camZoomTo = MERCHANT_ZOOM; }
  }
  // pulsante d'attacco: vicino a un oggetto in vendita diventa "compra" (anello = pressione tenuta). true se lo comanda il negozio
  driveButton() {
    const p = this.phase === 'open' ? this.buyTarget() : null, btn = game.hud.atkBtn;
    btn.classList.toggle('buy', !!p);
    btn.classList.toggle('nobuy', !!p && this.status(p) !== 'ok');
    if (!p) return false;
    const h = game.input.held;
    game.hud.atkBtn.style.setProperty('--cd', (h && h.buy ? Math.min(1, h.t / BUY_T) : 0).toFixed(3));
    btn.classList.remove('cool');
    return true;
  }
  // prezzo sopra ogni oggetto; vicino a un pilastro, la scheda con nome e descrizione in alto al centro (non copre il player)
  renderTags() {
    const show = this.phase === 'open' || (this.phase === 'arrive' && peds[0].pop > 0.5);
    const priceOf = (p, st) => st === 'sold' ? 'Sold' : st === 'full' ? 'Full' : `<span class="ci"></span>${this.price(p.item)}`;
    for (const p of peds) {
      if (!show || !p.item || p === this.near) { p.tag.hidden = true; continue; }   // vicino: il prezzo è nella scheda
      const st = this.status(p), near = false;
      const key = st + near + this.price(p.item);
      if (p.tag.dataset.key !== key) {
        p.tag.dataset.key = key;
        p.tag.className = 'mtag ' + st + (near ? ' near' : '');
        p.tag.innerHTML = `<div class="mprice">${priceOf(p, st)}</div>`;
      }
      const v = new THREE.Vector3(p.x, p.hold.position.y + 0.9, p.z).project(camera);
      p.tag.style.transform = `translate(${((v.x + 1) / 2 * innerWidth).toFixed(1)}px,${((1 - v.y) / 2 * innerHeight).toFixed(1)}px) translate(-50%,-100%)`;
      p.tag.hidden = false;
    }
    const p = show && this.near;
    card.hidden = !p;
    if (!p) return;
    const st = this.status(p), it = ITEMS[p.item], key = p.item + st + this.price(p.item);
    if (card.dataset.key === key) return;
    card.dataset.key = key; card.className = 'mcard ' + st;
    const hint = {ok: 'Hold to buy', poor: 'Not enough coins', full: p.item === 'heart' ? 'Your hearts are full' : 'Your shield is full', sold: 'Sold out'}[st];
    card.innerHTML = `<div class="mname"><span class="mic ${it.cls}">${it.svg}</span>${it.name}</div><div class="mdesc">${it.desc}</div><div class="mprice">${priceOf(p, st)}</div><div class="mhint">${hint}</div>`;
  }
}
export {peds as merchantPeds};
