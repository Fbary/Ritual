// Ritual — aggiornamento di ogni frame
import {ACC_K, DEC_K, EDGE, MAX_SPEED} from './core.js';
import {game} from './core/game.js';
import {ease, lerpAngle} from './core/math.js';
import {BODY_R, FRICTION, F_GONE, MERCHANT_CAM_K} from './data/tuning.js';
import {clouds} from './render/world.js';
import {P} from './entities/Player.js';
import {HERO_HIP} from './entities/hero.js';
import {deathJoints, headOnFloor, headReset} from './entities/death.js';
import {guardPost, guardPre} from './entities/guard.js';
import {strikeLight, updateStrikes} from './fx/lightning.js';
import {CENTER_TOUCH_R} from './render/skull.js';
import {emitBlood, updateDrops} from './fx/blood.js';
import {updateGoo} from './fx/goo.js';
import {updateDebris} from './fx/debris.js';
import {updateBladeTrail} from './fx/bladeTrail.js';
import {updateSpearFx} from './fx/spearFx.js';
import {updateHammerFx} from './fx/hammerFx.js';
import {updateDust} from './fx/dust.js';
import {CUT_GONE, updateHeads, updateShock, updateTops} from './fx/gore.js';
import {deathBloodStep} from './fx/deathBlood.js';
import {levelUp, startAbsorb, updateAbsorbs, updateCharge, updateEnergy} from './progression/skull-charge.js';
import {updateIceBits} from './combat/status/Frozen.js';
import {updateFrost} from './fx/frost.js';
import {updateSwingTrails} from './fx/swingTrail.js';
import {updateFlameStorm, updateFlames} from './fx/fire.js';
import {updateChar} from './fx/char.js';
import {updateBolts} from './fx/bolt.js';
import {updateThunderStorm} from './combat/status/Thunder.js';
import {updatePendingDrops} from './player-health.js';
import {updateCoins, updatePickups, updateShieldDrops} from './progression/pickups.js';
import {camTarget, placeCamera} from './render/camera.js';
import {gameOver} from './game.js';
import {playerAttack, updateSparks} from './combat.js';
import {updateArrows} from './entities/enemies/Archer.js';
import {updateOrbs} from './entities/enemies/Sorcerer.js';
import {enemies} from './entities/enemies/registry.js';
const _hip = new THREE.Vector3(), _hipR = new THREE.Vector3();   // anca del player diviso (morte da arma)


const _mt = new THREE.Vector3();
function collide(a, b) {
  const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, dist = Math.hypot(dx, dz), min = BODY_R * 2;
  if (dist >= min || dist < 1e-5) return;
  const nx = dx / dist, nz = dz / dist, push = (min - dist) / 2;
  a.pos.x -= nx * push; a.pos.z -= nz * push; b.pos.x += nx * push; b.pos.z += nz * push;
  const vr = (b.vel.x - a.vel.x) * nx + (b.vel.z - a.vel.z) * nz;
  if (vr < 0) {
    const j = -vr * 0.65;
    a.vel.x -= nx * j; a.vel.z -= nz * j; b.vel.x += nx * j; b.vel.z += nz * j;
  }
}

function m_shieldPose() {
  P.m.armL.rotation.x = -1.0;                  // braccio che regge lo scudo
  P.shFlash -= 1 / 60;
  P.shieldMat.emissive.setScalar(P.shFlash > 0 ? 0.85 : 0);
}
function updateFx(dt) { updateDebris(dt); updateDrops(dt); updateGoo(dt); updateHeads(dt); updateTops(dt); updateShock(dt); updateAbsorbs(dt); updateEnergy(dt); updateCharge(dt); }
export function update(dt) {
  const mv = game.input.move();
  let ix = mv.x, iz = mv.z;
  if (game.merchant.locked) { ix = iz = 0; game.atkBuf = 0; }   // arrivo del mercante: comandi fermi

  // --- player ---
  P.pop = Math.min(1, P.pop + dt * 4);
  P.m.shinL.rotation.x = P.m.shinR.rotation.x = 0;   // ginocchia tese: solo la camminata le piega (Player.animateWalk)
  P.m.foreL.rotation.x = P.m.foreR.rotation.x = 0;   // gomiti tesi: solo la corsa e il porto dell'arma li piegano
  headReset(P.m);                                     // testa al suo posto: solo da steso a terra si sposta (headOnFloor)
  if (P.st === 'ground') {
    game.tAlive += dt;
    game.atkCd -= dt; game.atkBuf -= dt;
    guardPre(P);   // guardia (entities/guard.js): via gli scarti del fotogramma prima, poi la posa, poi di nuovo la guardia
    if (P.teetering) { P.teeterStep(dt, ix, iz); guardPost(P, dt, 0, 0); }   // in bilico sul bordo: niente movimento né attacchi, solo stick per salvarsi
    else if (game.arming.on) { game.arming.update(dt); guardPost(P, dt, 0, 0); }   // cinematica di presa dell'arma: il player non si muove
    else {
      // combo (spada potenziata): un colpo concatenato non aspetta il cooldown
      if (game.armed && game.atkBuf > 0 && (game.atkCd <= 0 || P.weapon.chainOpen?.(P)) && P.stun <= 0) { game.atkBuf = 0; playerAttack(game.atkSlot, ix, iz); }

      if (P.driveAttack(dt)) {
        // la mossa comanda la velocità (es. scatto del colpo d'elsa): niente sterzo
      } else if (P.stun > 0) {                     // colpito: breve perdita di controllo
        P.stun -= dt;
        const f = Math.exp(-FRICTION * dt); P.vel.x *= f; P.vel.z *= f;
      } else {
        const moving = ix || iz;
        const slow = P.moveScale;
        const tx = ix * MAX_SPEED * slow, tz = iz * MAX_SPEED * slow;
        const k = 1 - Math.exp(-(moving ? ACC_K : DEC_K) * dt);
        P.vel.x += (tx - P.vel.x) * k; P.vel.z += (tz - P.vel.z) * k;
        if (!moving && Math.hypot(P.vel.x, P.vel.z) < 0.05) P.vel.x = P.vel.z = 0;
      }
      P.pos.x += P.vel.x * dt; P.pos.z += P.vel.z * dt;

      const sp = Math.hypot(P.vel.x, P.vel.z);
      if (P.atkT < 0 && P.stun <= 0 && sp > 0.3) P.yaw = lerpAngle(P.yaw, Math.atan2(P.vel.x, P.vel.z), 1 - Math.exp(-12 * dt));
      else if (P.attacking && P.stun <= 0 && (ix || iz)) P.attack.steer(P, dt, ix, iz);   // alcune mosse si lasciano orientare
      const amtW = P.animateWalk(P.stun > 0 ? 0 : sp, dt, MAX_SPEED);
      const posed = P.atkT >= 0 && P.attackStep(dt);   // (uno scontro di lame può aver interrotto la mossa)
      if (!posed) P.weapon.idlePose(P, amtW);
      else P.m.foreL.rotation.x = P.m.foreR.rotation.x = 0;   // le mosse partono a gomiti tesi (la corsa resta alle gambe)
      guardPost(P, dt, game.armed && P.atkT < 0 && P.stun <= 0 ? 1 : 0, amtW);   // in guardia a riposo e camminando, non durante le mosse
      if (P.shieldHp > 0) m_shieldPose();
      if (P.stun > 0) P.m.body.rotation.x = -0.3;
      if (game.charged && game.state === 'play' && !game.merchant.coversSkull && Math.hypot(P.pos.x, P.pos.z) < CENTER_TOUCH_R) levelUp();   // col mercante il teschio è coperto
      if (Math.hypot(P.pos.x, P.pos.z) > EDGE) P.reachEdge();
    }
  } else if (P.st === 'dead') {
    // senza cuori: sbalzato all'indietro, vola, sbatte a terra e rimbalza
    P.deadT += dt;
    const m = P.m, air = P.pos.y > 0;
    P.vel.y -= 25 * dt;
    P.pos.addScaledVector(P.vel, dt);
    if (P.pos.y <= 0) {
      P.pos.y = 0;
      if (P.vel.y < -3) {                             // impatto col pavimento
        if (!P.landed) { startAbsorb(P.pos.x, P.pos.z, false, true); game.shake = Math.max(game.shake, 0.35); }
        P.landed++;
        emitBlood(P.pos.x, 0.4, P.pos.z, P.vel.x, P.vel.z, P.landed === 1 ? 14 : 5);
        P.vel.y *= -0.3;
      } else P.vel.y = 0;
      const f = Math.exp(-7 * dt); P.vel.x *= f; P.vel.z *= f;
    }
    deathBloodStep(P);
    const t = Math.min(1, P.deadT / 0.3);
    // in volo: si ribalta all'indietro con gli arti scomposti; a terra: steso, braccia e gambe aperte
    m.body.rotation.x = -1.55 * ease(t) - (air ? Math.sin(P.deadT * 9) * 0.15 : 0);
    m.body.rotation.z = air ? Math.sin(P.deadT * 7) * 0.25 : 0.12;
    m.body.position.y = 0.25 * ease(t);
    m.armR.rotation.y = 0;
    m.armL.rotation.set(-2.5 + (air ? Math.sin(P.deadT * 20) * 0.5 : 0), 0, -0.9);
    m.armR.rotation.set(-2.2 + (air ? Math.cos(P.deadT * 18) * 0.5 : 0), 0, 1.1);
    m.legL.rotation.set(air ? Math.sin(P.deadT * 16) * 0.6 : 0.15, 0, -0.35);
    m.legR.rotation.set(air ? -Math.sin(P.deadT * 16) * 0.6 : -0.1, 0, 0.3);
    deathJoints(P, air);                            // ginocchia e gomiti: scalciano in volo, cedono all'impatto, a terra restano piegati
    if (P.cut) {
      // diviso all'anca: il busto ruota attorno al taglio (non ai piedi che non ha più) e a terra si appoggia al pavimento
      _hip.set(0, HERO_HIP, 0); _hipR.copy(_hip).applyEuler(m.body.rotation);
      m.body.position.set(_hip.x - _hipR.x, _hip.y - _hipR.y - (HERO_HIP - 0.28) * ease(t), _hip.z - _hipR.z);
      P.bleedT -= dt;
      if (P.deadT < 1.4 && P.bleedT <= 0) {           // perde sangue dal taglio mentre vola e appena atterrato
        P.bleedT = 0.035; m.body.localToWorld(_hipR.set(0, HERO_HIP, 0));
        emitBlood(_hipR.x, Math.max(0.3, _hipR.y), _hipR.z, -P.vel.x * 0.3, -P.vel.z * 0.3, 2);
      }
    }
    headOnFloor(m);                                 // la nuca resta sul pavimento invece di entrarci
    camTarget.x += (P.pos.x - camTarget.x) * (1 - Math.exp(-8 * dt));
    camTarget.z += (P.pos.z - camTarget.z) * (1 - Math.exp(-8 * dt));
    if (Math.hypot(P.pos.x, P.pos.z) > EDGE) { P.pos.y = Math.max(P.pos.y, 0); P.startFall(); }
    else if (game.state === 'fall' && P.deadT > 2.2) gameOver('Defeated');
  } else {
    P.fallStep(dt);
    if (game.state === 'fall' && P.tFall > 1.0) gameOver(P.deadT > 0 ? 'Defeated' : 'You fell');   // ucciso e sbalzato giù dal bordo: resta una sconfitta
  }
  // invulnerabilità: il player lampeggia
  if (P.inv > 0) P.inv -= dt;
  const blinkOn = P.st !== 'ground' || P.inv <= 0 || Math.floor(P.inv * 14) % 2 === 0;
  // colpo parato: lampeggia solo lo scudo; colpo subito: lampeggia tutto il personaggio
  P.m.g.visible = P.invShield ? true : blinkOn;
  P.shieldG.visible = P.shieldHp > 0 && (!P.invShield || blinkOn);

  // --- nemici ---
  game.waves.update(dt);
  game.merchant.update(dt);
  game.potions.update(dt);
  updateStrikes(dt);
  updateFx(dt);
  updatePickups(dt);
  updatePendingDrops(dt);
  updateCoins(dt);
  updateShieldDrops(dt);
  updateSparks(dt);
  updateIceBits(dt); updateFrost(dt); updateSwingTrails(dt);
  updateFlames(dt); updateFlameStorm(dt); updateChar(dt); updateBolts(dt); updateThunderStorm(dt);
  if (strikeLight.intensity < 0.05) strikeLight.color.setHex(0xbfe6ff);
  P.statuses.update(dt);   // furia
  P.weapon.update(P, dt);   // effetti dell'arma (scie, fronte d'urto, lama che brilla)
  game.arming.updateFx(dt);
  updateArrows(dt); updateOrbs(dt);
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
    const s = Math.max(0.01, 1.35 * (e.pop < 1 ? (e.st === 'ground' ? 1 - Math.pow(1 - e.pop, 3) : e.pop) : 1)), q = e.squash;   // squash: [larghezza, altezza] (ricomparsa del Sorcerer)
    if (q) e.m.g.scale.set(s * q[0], s * q[1], s * q[0]); else e.m.g.scale.setScalar(s);
    e.flash = Math.max(0, e.flash - dt);
    const fl = e.flash > 0 ? 0.9 : 0;
    for (const mt of e.m.mats) mt.emissive.setScalar(fl);
    if (!fl) e.statuses.tint(e.m.mats);   // congelato, furia
    e.statuses.render();
    if (e.sweep) e.sweep.mat.opacity = Math.max(0, e.sweep.mat.opacity - dt * 2.2);   // (le scie del player le gestisce la sua arma)
  }
  updateBladeTrail(dt); updateSpearFx(dt); updateHammerFx(dt); updateDust(dt);   // (dopo posa e posizione del player: la scia segue la lama di questo fotogramma)

  if (game.state === 'play' && game.merchant.active) {   // negozio: camera larga sull'arena, stretta vicino a un pilastro
    game.merchant.camera(_mt);
    const ck = 1 - Math.exp(-MERCHANT_CAM_K * dt);   // lenta e morbida, anche nello zoom (sotto)
    camTarget.x += (_mt.x - camTarget.x) * ck; camTarget.z += (_mt.z - camTarget.z) * ck;
  } else if (game.state === 'play') {
    const ck = 1 - Math.exp(-6 * dt);
    camTarget.x += (P.pos.x - camTarget.x) * ck;
    camTarget.z += (P.pos.z - camTarget.z) * ck;
  }
  game.shake = Math.max(0, game.shake - dt);
  const zk = game.merchant.active ? MERCHANT_CAM_K : game.camZoomTo < game.camZoom ? 9 : 4;   // col mercante lo zoom è lento in entrambi i versi
  game.camZoom += (game.camZoomTo - game.camZoom) * (1 - Math.exp(-zk * dt / Math.max(0.15, game.slowmo > 0 ? game.slowScale : 1)));
  placeCamera();
  // anello di ricarica sul pulsante; a ricarica finita l'arma torna pronta
  const cdv = Math.max(0, Math.min(1, 1 - game.atkCd / (game.atkCdMax || P.weapon.cooldown)));
  if (!game.merchant.driveButton()) game.hud.setCooldown(cdv);   // vicino a un pilastro il pulsante compra
  if (cdv >= 1 && !P.weapon.ready && P.atkT < 0) P.weapon.setReady(true);

  clouds.rotation.y += dt * 0.006;                  // la coltre deriva lentamente attorno al pilastro
}
