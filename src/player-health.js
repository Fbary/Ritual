// Ritual — vita del player, cuori, drop
import {R} from './core.js';
import {game} from './core/game.js';
import {HEART_ROWS} from './ui/icons.js';
import {scene} from './render/world.js';
import {P} from './entities/Player.js';
import {emitBlood, emitFountain} from './fx/blood.js';
import {launchPiece, launchTop} from './fx/gore.js';
import {legRig} from './entities/death.js';
import {startDeathBlood} from './fx/deathBlood.js';
import {HERO_HIP} from './entities/hero.js';
import {guardClear} from './entities/guard.js';
import {dropCoin, dropShield} from './progression/pickups.js';
import {setImpact, slowmo} from './core/juice.js';
import {system} from './core/systems.js';

// ---------- vita del player (cuori) ----------
export const MAX_HP = 3;                 // parametro espandibile
export const INVULN = 0.8;               // invulnerabilità dopo un colpo subito (evita colpi doppi simultanei)
const HEART_DROP = 0.1;           // probabilità che un Fighter ucciso lasci un cuore
export const HEART_LIFE = 10, HEART_BLINK = 3, HEART_PICK_R = 1.3;
game.maxHp = MAX_HP;                // MAX_HP + livello dell'upgrade Max Health
game.hp = MAX_HP; game.hpShown = MAX_HP;   // hpShown: cuori pieni disegnati (quelli in volo non contano ancora)
export function damagePlayer(hit) {
  game.hp--; game.hpShown = Math.min(game.hp, game.hpShown);
  game.hud.renderHearts(game.hp);
  if (game.hp <= 0) killPlayer(hit);
}
// ucciso da un colpo d'arma da taglio (spada di Fighter o Knight; non frecce, non slime): tagliato a metà all'anca
export const cutByWeapon = hit => !!(hit && !hit.ranged && hit.attacker && hit.attacker.m && hit.attacker.m.bladeMat);
// morte: hitstop lungo, rallentatore dedicato, zoom sul corpo che vola via e sbatte a terra, spada che schizza lontano.
// Da un'arma da taglio (cutByWeapon) il player è diviso all'anca come un Fighter: le gambe restano lì e cadono,
// il busto vola via (la camera lo segue) perdendo sangue dal taglio
const DEATH_SLOW_T = 1.1, DEATH_SLOW_SCALE = 0.18, DEATH_ZOOM = 0.42, DEATH_KB = 8;
function killPlayer(hit) {
  P.st = 'dead'; P.deadT = 0; game.state = 'fall';
  P.setDeadEyes(true);   // occhi a X, come i nemici
  guardClear(P);
  P.stopAttackMotion(); P.atkT = -1; P.inv = 0; P.landed = 0; P.deadLand = -1; P.flash = 0.05;
  startDeathBlood();   // schizzi all'impatto, strisciata e pozza dove si ferma (fx/deathBlood.js)
  const vl = Math.hypot(P.vel.x, P.vel.z);
  const kx = vl > 0.01 ? P.vel.x / vl : -Math.sin(P.yaw), kz = vl > 0.01 ? P.vel.z / vl : -Math.cos(P.yaw);
  P.yaw = Math.atan2(-kx, -kz);                     // guarda da dove è arrivato il colpo: cade all'indietro
  P.vel.set(kx * DEATH_KB, 7, kz * DEATH_KB); P.pos.y = 0.01;
  emitBlood(P.pos.x, 1.6, P.pos.z, kx, kz, 34);
  emitFountain(P.pos.x, 1.7, P.pos.z, 14);
  launchPiece(P.m.sword, -kx * 0.4 + kz * 0.8, -kz * 0.4 - kx * 0.8, 0.06, false, 0.8);
  P.cut = cutByWeapon(hit);
  if (P.cut) {
    launchTop(P, kx, kz, 'legs', 0.12).crumple = legRig(P.m);   // le gambe: un passo indietro, poi crollano sulle ginocchia
    P.m.legL.visible = P.m.legR.visible = false;          // sul player resta il busto
    emitFountain(P.pos.x, HERO_HIP * 1.35, P.pos.z, 18);
    emitBlood(P.pos.x, HERO_HIP * 1.35, P.pos.z, kx, kz, 20);
    P.bleedT = 0;
  }
  setImpact(0.24, 0.6);
  slowmo(DEATH_SLOW_T, DEATH_SLOW_SCALE); game.camZoomTo = DEATH_ZOOM;
  game.screenFx.death();
  game.killedBy = hit && hit.attacker && hit.attacker.type || null;   // archetipo che ha dato il colpo di morte (riepilogo, achievement)
  game.events.emit('playerKilled', {by: game.killedBy, cut: P.cut});
}

// cuori raccoglibili a terra (modello voxel fluttuante)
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
