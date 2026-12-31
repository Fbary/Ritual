// Ritual — drop dei nemici uccisi: coin, scudi, cuori a terra, magnete
import {DEG, R} from '../core.js';
import {game} from '../core/game.js';
import {scene} from '../render/world.js';
import {makeShield} from '../entities/models.js';
import {P} from '../entities/Player.js';
import {startAbsorb} from './skull-charge.js';
import {HEART_ROWS} from '../ui/icons.js';
import {CAM_PITCH} from '../render/camera.js';
import {system} from '../core/systems.js';
import {emitSparks} from '../fx/sparks.js';

// ---------- coin (progressione persistente) ----------
// ogni nemico eliminato lancia a parabola dei gettoni d'oro; si raccolgono solo dopo l'atterraggio
const COIN_FLIGHT = 0.5, COIN_ARC = 2.4;
const COIN_LIFE = 10, COIN_BLINK = 3;
// magnete: raggio attorno al player entro cui i coin a terra vengono attirati e assorbiti
const MAGNET_ACC = 60, MAGNET_MAX = 22, COIN_GRAB_R = 0.5;
// richiamo (Magnet Potion a fine ondata): per vacT secondi tutto il loot raccoglibile vola al player, da qualsiasi distanza
let vacT = 0;
export function vacuumLoot(t) { vacT = Math.max(vacT, t); }
const inMagnet = d => vacT > 0 || d < P.stats.get('magnet');
// magnete anche su cuori e scudi a terra (solo se raccoglibili: ok)
function magPull(k, dt, ok) {
  if (!ok || P.st !== 'ground') { k.mag = false; return; }
  const dx = P.pos.x - k.x, dz = P.pos.z - k.z, d = Math.hypot(dx, dz) || 0.001;
  if (!k.mag && inMagnet(d)) { k.mag = true; k.v = 2; }
  if (!k.mag) return;
  k.v = Math.min(MAGNET_MAX, k.v + MAGNET_ACC * dt);
  const step = Math.min(d, k.v * dt);
  k.x += dx / d * step; k.z += dz / d * step; k.g.position.x = k.x; k.g.position.z = k.z;
}
game.coins = 0;   // coin della partita: si azzerano a ogni partita (si spenderanno dal negoziante)
try { localStorage.removeItem('ritual.coins'); localStorage.removeItem('ritual.upgrades'); } catch (_) {}   // vecchi salvataggi dei power-up
export function showCoins() { game.hud.setCoins(game.coins); game.menu.setCoins(game.coins); }
const coinMat = new THREE.MeshLambertMaterial({color: 0xf2c230, emissive: 0x5a3c00, flatShading: true});
const coinEdge = new THREE.MeshLambertMaterial({color: 0xc8901a, emissive: 0x2a1a00, flatShading: true});
const coinGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.1, 10);
const coinFace = new THREE.BoxGeometry(0.24, 0.24, 0.12);
export const coinItems = [];
function makeCoin() {
  const g = new THREE.Group(), tilt = new THREE.Group(), spin = new THREE.Group();
  g.add(tilt); tilt.add(spin);
  tilt.rotation.x = -CAM_PITCH * DEG * 0.8;          // inclinato verso la camera, come il cuoricino
  const disc = new THREE.Mesh(coinGeo, [coinEdge, coinMat, coinMat]);
  disc.rotation.x = Math.PI / 2; spin.add(disc);   // niente ombra proiettata: basta l'ombra tonda sotto
  const face = new THREE.Mesh(coinFace, coinEdge); face.rotation.z = Math.PI / 4; spin.add(face);   // rombo inciso
  const sh = new THREE.Mesh(new THREE.CircleGeometry(0.3, 10), pickShadow);
  sh.rotation.x = -Math.PI / 2; sh.position.y = 0.02; g.add(sh);
  scene.add(g);
  return {g, spin, sh, on: false};
}
export function dropCoin(x, z, tx, tz) {
  let c = coinItems.find(k => !k.on);
  if (!c) { c = makeCoin(); coinItems.push(c); }
  Object.assign(c, {on: true, t: 0, landed: false, x0: x, z0: z, x: tx, z: tz, gone: 0, life: 0, mag: false, v: 0});
  c.g.position.set(x, 1.4, z); c.g.visible = true; c.spin.scale.setScalar(1); c.sh.visible = false;
}
export function updateCoins(dt) {
  vacT = Math.max(0, vacT - dt);
  for (const c of coinItems) {
    if (!c.on) continue;
    c.t += dt;
    if (c.gone > 0) {                                   // raccolto: sale e sparisce
      c.gone -= dt;
      c.g.position.y += dt * 9; c.spin.rotation.y += dt * 30;
      c.spin.scale.setScalar(Math.max(0.01, c.gone / 0.22));
      if (c.gone <= 0) { c.on = false; c.g.visible = false; }
      continue;
    }
    if (!c.landed) {                                    // volo a parabola
      const u = Math.min(1, c.t / COIN_FLIGHT);
      c.g.position.set(c.x0 + (c.x - c.x0) * u, 1.4 + (0.7 - 1.4) * u + 4 * u * (1 - u) * COIN_ARC, c.z0 + (c.z - c.z0) * u);
      c.spin.rotation.y += dt * 18; c.spin.rotation.x = u * 6;
      if (u >= 1) { c.landed = true; c.life = 0; c.spin.rotation.x = 0; c.sh.visible = true; }
      continue;
    }
    if (c.mag) {                                        // attirato dal magnete: vola verso il player
      c.v = Math.min(MAGNET_MAX, c.v + MAGNET_ACC * dt);
      const dx = P.pos.x - c.x, dz = P.pos.z - c.z, d = Math.hypot(dx, dz) || 0.001, step = Math.min(d, c.v * dt);
      c.x += dx / d * step; c.z += dz / d * step;
      c.g.position.set(c.x, c.g.position.y + (1.3 - c.g.position.y) * Math.min(1, dt * 10), c.z);
      c.sh.position.y = 0.02 - c.g.position.y;
      c.spin.rotation.y += dt * 14; c.g.visible = true;
      if (d - step < COIN_GRAB_R && P.st === 'ground') collectCoin(c);
      else if (P.st !== 'ground') c.mag = false;
      continue;
    }
    c.life += dt;
    const left = COIN_LIFE - c.life;
    c.g.position.y = 0.7 + Math.sin(c.life * 3 + c.x) * 0.12;
    c.sh.position.y = 0.02 - c.g.position.y;
    c.spin.rotation.y = Math.sin(c.life * 2.5 + c.x) * 0.7;   // oscilla restando quasi di faccia
    c.g.visible = left > COIN_BLINK || Math.floor(c.life * (left < 1 ? 14 : 8)) % 2 === 0;
    if (left <= 0) { c.on = false; c.g.visible = false; continue; }
    if (P.st === 'ground' && inMagnet(Math.hypot(P.pos.x - c.x, P.pos.z - c.z))) { c.mag = true; c.v = 2; }
  }
}
function collectCoin(c) {
  c.mag = false; c.gone = 0.22; c.g.visible = true; c.sh.visible = false;
  game.coins++; showCoins();
  game.hud.coinPop();
  emitSparks(c.x, c.g.position.y, c.z, 5);
}
// scudo lasciato da un Knight morto con lo scudo intatto: vola a terra, fluttua 10 s, si raccoglie toccandolo
export const shieldDrops = [];
const dropShieldMat = new THREE.MeshLambertMaterial({color: 0xa889f5, emissive: 0x241048, flatShading: true});
export function dropShield(x, z, tx, tz) {
  let k = shieldDrops.find(d => !d.on);
  if (!k) {
    const g = new THREE.Group(), tilt = new THREE.Group(), sway = new THREE.Group();
    g.add(tilt); tilt.add(sway); tilt.rotation.x = -CAM_PITCH * DEG * 0.8;
    const s = makeShield(dropShieldMat); s.scale.setScalar(0.9); sway.add(s);
    const sh = new THREE.Mesh(new THREE.CircleGeometry(0.6, 12), pickShadow); sh.rotation.x = -Math.PI / 2; g.add(sh);
    scene.add(g);
    k = {g, sway, sh}; shieldDrops.push(k);
  }
  Object.assign(k, {on: true, t: 0, landed: false, x0: x, z0: z, x: tx, z: tz, life: 0, mag: false});
  k.g.position.set(x, 1.4, z); k.g.visible = true; k.sh.visible = false;
}
export function updateShieldDrops(dt) {
  for (const k of shieldDrops) {
    if (!k.on) continue;
    k.t += dt;
    if (!k.landed) {
      const u = Math.min(1, k.t / COIN_FLIGHT);
      k.g.position.set(k.x0 + (k.x - k.x0) * u, 1.4 - 0.4 * u + 4 * u * (1 - u) * COIN_ARC, k.z0 + (k.z - k.z0) * u);
      k.sway.rotation.y += dt * 14;
      if (u >= 1) { k.landed = true; k.sh.visible = true; }
      continue;
    }
    k.life += dt;
    const left = HEART_LIFE - k.life;
    k.g.position.y = 1.0 + Math.sin(k.life * 3) * 0.15;
    k.sh.position.y = 0.02 - k.g.position.y;
    k.sway.rotation.y = Math.sin(k.life * 2) * 0.5;
    k.g.visible = left > HEART_BLINK || Math.floor(k.life * (left < 1 ? 14 : 8)) % 2 === 0;
    if (left <= 0) { k.on = false; k.g.visible = false; continue; }
    magPull(k, dt, P.shieldHp < P.shieldMax);
    if (P.st === 'ground' && P.shieldHp < P.shieldMax && Math.hypot(P.pos.x - k.x, P.pos.z - k.z) < HEART_PICK_R) {
      k.on = false; k.g.visible = false;
      P.refillShield();
      emitSparks(k.x, 1.2, k.z, 12);
    }
  }
}
export function updatePickups(dt) {
  for (const k of pickups) {
    if (!k.on) continue;
    if (k.fly < COIN_FLIGHT) {             // volo a parabola dal corpo al punto d'arrivo
      k.fly += dt; const u = Math.min(1, k.fly / COIN_FLIGHT);
      k.g.position.set(k.x0 + (k.x - k.x0) * u, 0.4 * (1 - u) + 4 * u * (1 - u) * COIN_ARC, k.z0 + (k.z - k.z0) * u);
      k.h.position.y = 1.0; k.h.scale.setScalar(0.4 + 0.6 * u);
      continue;
    }
    k.t += dt;
    if (k.gone > 0) {                      // raccolto a vita piena: si dissolve, poi parte l'assorbimento
      k.gone -= dt; k.h.scale.setScalar(Math.max(0.01, k.gone / 0.25));
      if (k.gone <= 0) { k.on = false; k.g.visible = false; }
      continue;
    }
    const left = HEART_LIFE - k.t;
    k.h.position.y = 1.0 + Math.sin(k.t * 3) * 0.18;
    // inclinato verso la camera (così non appare schiacciato) e con una leggera oscillazione
    k.h.rotation.x = -CAM_PITCH * DEG * 0.85;
    k.sway.rotation.y = Math.sin(k.t * 2) * 0.5;
    // ultimi secondi: lampeggio forte, sempre più rapido
    const hz = left < 1 ? 14 : 8;
    k.g.visible = left > HEART_BLINK || Math.floor(k.t * hz) % 2 === 0;
    if (left <= 0) { k.on = false; k.g.visible = false; continue; }
    magPull(k, dt, game.hp < game.maxHp || !game.charged);
    if (P.st === 'ground' && Math.hypot(P.pos.x - k.x, P.pos.z - k.z) < HEART_PICK_R) {
      if (game.hp < game.maxHp) {
        game.hp++; k.on = false; k.g.visible = false;
        game.hud.flyHeart(k);
      } else if (!game.charged) {             // teschio carico: a vita piena il cuore resta a terra
        k.gone = 0.25; k.g.visible = true;
        startAbsorb(k.x, k.z, true);       // il cuore in più viene assorbito dall'arena
      }
    }
  }
}
// registro dei sistemi (core/systems.js): aggiornamento e pulizia a ogni nuova partita
system({name: 'hearts', phase: 'fx', order: 110, update: updatePickups, reset() { for (const k of pickups) { k.on = false; k.g.visible = false; } }});
system({name: 'coins', phase: 'fx', order: 130, update: updateCoins, reset() { for (const c of coinItems) { c.on = false; c.g.visible = false; } }});
system({name: 'shieldDrops', phase: 'fx', order: 140, update: updateShieldDrops, reset() { for (const k of shieldDrops) { k.on = false; k.g.visible = false; } }});

// ---------- cuori raccoglibili a terra (modello voxel fluttuante) ----------
const HEART_DROP = 0.1;           // probabilità che un Fighter ucciso lasci un cuore
export const HEART_LIFE = 10, HEART_BLINK = 3, HEART_PICK_R = 1.3;
const pickMat = new THREE.MeshLambertMaterial({color: 0xe8303a, emissive: 0x4a0508, flatShading: true});
const pickGeo = new THREE.BoxGeometry(0.2, 0.2, 0.2);
export const pickShadow = new THREE.MeshBasicMaterial({color: 0x000000, transparent: true, opacity: 0.22, depthWrite: false});
export const pickups = [];
function makePickup() {
  const g = new THREE.Group(), h = new THREE.Group(), sway = new THREE.Group();
  h.add(sway);
  HEART_ROWS.forEach((row, y) => [...row].forEach((c, x) => {
    if (c !== 'X') return;
    const b = new THREE.Mesh(pickGeo, pickMat);
    b.position.set((x - 3) * 0.2, (2.5 - y) * 0.2, 0); b.castShadow = true; sway.add(b);
  }));
  const sh = new THREE.Mesh(new THREE.CircleGeometry(0.55, 12), pickShadow);
  sh.rotation.x = -Math.PI / 2; sh.position.y = 0.02;
  g.add(h, sh); scene.add(g);
  return {g, h, sway, sh, on: false};
}
// drop: partono DROP_DELAY dopo il colpo e atterrano su una corona attorno al punto d'impatto,
// lontano dal corpo (così il colpo e la raccolta non avvengono nello stesso istante)
const DROP_DELAY = 0.5, DROP_MIN = 2.4, DROP_MAX = 4.2, DROP_AWAY_P = 2;
function dropPoint(x, z, ang) {
  const lim = R - 2;
  let best = null, bestD = -1;
  for (let k = 0; k < 12; k++) {           // vicino al bordo: ruota l'angolo finché il punto non resta lontano dall'impatto
    const a = ang + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (Math.PI / 6);
    const rr = DROP_MIN + Math.random() * (DROP_MAX - DROP_MIN);
    let tx = x + Math.sin(a) * rr, tz = z + Math.cos(a) * rr;
    const r = Math.hypot(tx, tz);
    if (r > lim) { tx *= lim / r; tz *= lim / r; }
    // lontano dall'impatto e non addosso al player (niente raccolta istantanea)
    const d = Math.min(Math.hypot(tx - x, tz - z), Math.hypot(tx - P.pos.x, tz - P.pos.z) + DROP_MIN - DROP_AWAY_P);
    if (d >= DROP_MIN) return [tx, tz];
    if (d > bestD) { bestD = d; best = [tx, tz]; }
  }
  return best;
}
export const pendingDrops = [];
game.events.on('enemyKilled', ({enemy}) => scheduleDrops(enemy));
function scheduleDrops(e) {
  const items = [];
  const [a, b] = e.arch.coins;
  const n = a + Math.floor(Math.random() * (b - a + 1));
  for (let i = 0; i < n; i++) items.push('coin');
  if (e.shield) items.push('shield');   // morto con lo scudo intatto
  if (e.st === 'dead' && Math.random() < HEART_DROP) items.push('heart');
  pendingDrops.push({t: DROP_DELAY, x: e.pos.x, z: e.pos.z, items});
}
export function updatePendingDrops(dt) {
  for (let i = pendingDrops.length - 1; i >= 0; i--) {
    const d = pendingDrops[i];
    if ((d.t -= dt) > 0) continue;
    pendingDrops.splice(i, 1);
    // oggetti distribuiti su direzioni equidistanti, così non si sovrappongono
    const base = Math.random() * Math.PI * 2, m = d.items.length;
    d.items.forEach((it, j) => {
      const [tx, tz] = dropPoint(d.x, d.z, base + j / m * Math.PI * 2 + (Math.random() - 0.5) * 0.4);
      if (it === 'coin') dropCoin(d.x, d.z, tx, tz);
      else if (it === 'shield') dropShield(d.x, d.z, tx, tz);
      else dropHeart(d.x, d.z, tx, tz);
    });
  }
}
export function dropHeart(x0, z0, x, z) {
  let k = pickups.find(p => !p.on);
  if (!k) { k = makePickup(); pickups.push(k); }
  Object.assign(k, {on: true, t: 0, x, z, x0, z0, fly: 0, gone: 0, mag: false});
  k.g.position.set(x0, 0.4, z0); k.g.visible = true;
}
// registro dei sistemi (core/systems.js): aggiornamento e pulizia a ogni nuova partita
system({name: 'pendingDrops', phase: 'fx', order: 120, update: updatePendingDrops, reset() { pendingDrops.length = 0; }});
