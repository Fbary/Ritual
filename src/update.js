// Ritual — aggiornamento di ogni frame
import {game} from './core/game.js';
import {F_GONE} from './data/tuning/enemies.js';
import {MERCHANT_CAM_K} from './data/tuning/merchant.js';
import {clouds} from './render/world.js';
import {P} from './entities/Player.js';
import {updatePlayer} from './entities/playerStates.js';
import {CUT_GONE} from './fx/gore.js';
import {camTarget, placeCamera} from './render/camera.js';
import {decayShake} from './core/juice.js';
import {updateSystems} from './core/systems.js';
import {enemies} from './entities/enemies/pool.js';
import {strikeLight} from './fx/glow.js';
const _mt = new THREE.Vector3();
function collide(a, b) {
  const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, dist = Math.hypot(dx, dz), min = a.radius + b.radius;
  if (dist >= min || dist < 1e-5) return;
  const nx = dx / dist, nz = dz / dist, push = (min - dist) / 2;
  a.pos.x -= nx * push; a.pos.z -= nz * push; b.pos.x += nx * push; b.pos.z += nz * push;
  const vr = (b.vel.x - a.vel.x) * nx + (b.vel.z - a.vel.z) * nz;
  if (vr < 0) {
    const j = -vr * 0.65;
    a.vel.x -= nx * j; a.vel.z -= nz * j; b.vel.x += nx * j; b.vel.z += nz * j;
  }
}

export function update(dt) {
  updatePlayer(dt);

  // --- nemici ---
  game.waves.update(dt);
  game.merchant.update(dt);
  game.potions.update(dt);
  updateSystems('fx', dt);   // particelle, pickup, scie, tempeste... (core/systems.js)
  if (strikeLight.intensity < 0.05) strikeLight.color.setHex(0xbfe6ff);
  P.statuses.update(dt);   // furia
  P.weapon.update(P, dt);   // effetti dell'arma (scie, fronte d'urto, lama che brilla)
  game.arming.updateFx(dt);
  updateSystems('projectiles', dt);   // frecce, sfere
  for (const e of enemies) {
    if (!e.active) continue;
    if (e.st === 'ground') {
      e.statuses.update(dt);
      const c = e.statuses.controller();   // es. congelato: lo stato prende il posto dell'IA
      if (e.st !== 'ground') {}            // ucciso da uno stato in questo frame (bruciatura): niente IA, rimetterebbe su la mira
      else if (c) c.control(e, dt); else e.step(dt);
    }
    else if (e.st === 'dead') e.deadStep(dt);
    else e.fallStep(dt);
    if (e.st !== 'ground') {
      e.deadT += e.st === 'fall' ? dt : 0;
      if (e.deadT >= (e.cut || e.charred ? CUT_GONE : F_GONE)) { e.active = false; e.m.g.visible = false; }
      else if (e.shattered) e.m.g.visible = false;
    }
    if (e.st === 'ground' || e.deadT < (e.cut ? CUT_GONE - 0.3 : 0.9)) e.pop = Math.min(1, e.pop + dt * 4);
  }

  // --- collisioni tra corpi a terra ---
  const all = [P, ...enemies].filter(e => e.st === 'ground' && e.active !== false);
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) collide(all[i], all[j]);
  P.holdEdge();   // in bilico: una spinta di un corpo oltre il ciglio lo butta giù

  // --- applica ai modelli ---
  for (const e of [P, ...enemies]) {
    if (e.active === false) { if (e.sweep) e.sweep.mat.opacity = 0; continue; }
    e.m.g.position.copy(e.pos);
    e.m.g.rotation.y = e.yaw;
    const s = Math.max(0.01, 1.35 * e.size * (e.pop < 1 ? (e.st === 'ground' ? 1 - Math.pow(1 - e.pop, 3) : e.pop) : 1)), q = e.squash;   // squash: [larghezza, altezza] (ricomparsa del Sorcerer)
    if (q) e.m.g.scale.set(s * q[0], s * q[1], s * q[0]); else e.m.g.scale.setScalar(s);
    e.flash = Math.max(0, e.flash - dt);
    const fl = e.flash > 0 ? 0.9 : 0;
    for (const mt of e.m.mats) mt.emissive.setScalar(fl);
    if (!fl) e.statuses.tint(e.m.mats);   // congelato, furia
    e.statuses.render();
    if (e.sweep) e.sweep.mat.opacity = Math.max(0, e.sweep.mat.opacity - dt * 2.2);   // (le scie del player le gestisce la sua arma)
  }
  updateSystems('post', dt);   // scie e polvere dell'arma: dopo posa e posizione del player, la scia segue la lama di questo fotogramma

  if (game.state === 'play' && game.merchant.active) {   // negozio: camera larga sull'arena, stretta vicino a un pilastro
    game.merchant.camera(_mt);
    const ck = 1 - Math.exp(-MERCHANT_CAM_K * dt);   // lenta e morbida, anche nello zoom (sotto)
    camTarget.x += (_mt.x - camTarget.x) * ck; camTarget.z += (_mt.z - camTarget.z) * ck;
  } else if (game.state === 'play') {
    const ck = 1 - Math.exp(-6 * dt);
    camTarget.x += (P.pos.x - camTarget.x) * ck;
    camTarget.z += (P.pos.z - camTarget.z) * ck;
  }
  decayShake(dt);
  const zk = game.merchant.active ? MERCHANT_CAM_K : game.camZoomTo < game.camZoom ? 9 : 4;   // col mercante lo zoom è lento in entrambi i versi
  game.camZoom += (game.camZoomTo - game.camZoom) * (1 - Math.exp(-zk * dt / Math.max(0.15, game.slowmo > 0 ? game.slowScale : 1)));
  placeCamera();
  // anello di ricarica sul pulsante; a ricarica finita l'arma torna pronta
  const cdv = Math.max(0, Math.min(1, 1 - game.atkCd / (game.atkCdMax || P.weapon.cooldown)));
  if (!game.merchant.driveButton()) game.hud.setCooldown(cdv);   // vicino a un pilastro il pulsante compra
  if (cdv >= 1 && !P.weapon.ready && P.atkT < 0) P.weapon.setReady(true);

  clouds.rotation.y += dt * 0.006;                  // la coltre deriva lentamente attorno al pilastro
}
