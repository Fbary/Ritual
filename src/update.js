// Ritual — aggiornamento di ogni frame
import {ACC_K, DEC_K, EDGE, MAX_SPEED} from './core.js';
import {game} from './core/game.js';
import {ease, lerpAngle} from './core/math.js';
import {ACTIVE_T, ATK_CD, ATK_T, BASH_DASH_AT, BASH_DASH_V, BASH_T, BODY_R, FRICTION, F_GONE, HIT_AT} from './data/tuning.js';
import {clouds} from './render/world.js';
import {bashPose, slashPose} from './entities/models.js';
import {P, bladeReady, setBlade} from './entities/Player.js';
import {strikeLight, updateStrikes} from './fx/lightning.js';
import {CENTER_TOUCH_R} from './render/skull.js';
import {emitBlood, updateDrops} from './fx/blood.js';
import {updateDebris} from './fx/debris.js';
import {CUT_GONE, updateHeads, updateShock, updateTops} from './fx/gore.js';
import {levelUp, startAbsorb, updateAbsorbs, updateCharge, updateEnergy} from './progression/skull-charge.js';
import {updateIceBits} from './combat/status/Frozen.js';
import {updatePendingDrops} from './player-health.js';
import {updateCoins, updatePickups, updateShieldDrops} from './progression/pickups.js';
import {camTarget, placeCamera} from './render/camera.js';
import {gameOver} from './game.js';
import {bashDash, playerBash, playerHits, startAttack, updateSparks} from './combat.js';
import {deflectArrows, updateArrows} from './entities/enemies/Archer.js';
import {enemies} from './entities/enemies/registry.js';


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
function updateFx(dt) { updateDebris(dt); updateDrops(dt); updateHeads(dt); updateTops(dt); updateShock(dt); updateAbsorbs(dt); updateEnergy(dt); updateCharge(dt); }
export function update(dt) {
  const mv = game.input.move(), ix = mv.x, iz = mv.z;

  // --- player ---
  P.pop = Math.min(1, P.pop + dt * 4);
  if (P.st === 'ground') {
    game.tAlive += dt;
    game.atkCd -= dt; game.atkBuf -= dt;
    if (P.teetering) P.teeterStep(dt, ix, iz);   // in bilico sul bordo: niente movimento né attacchi, solo stick per salvarsi
    else {
      if (game.atkBuf > 0 && game.atkCd <= 0 && P.stun <= 0) { game.atkBuf = 0; startAttack(ix, iz, game.atkKind); }

      if (P.dashT > 0) {                    // scatto del colpo d'elsa: velocità piena, niente sterzo
      P.dashT -= dt;
      P.vel.x = P.dashX * BASH_DASH_V; P.vel.z = P.dashZ * BASH_DASH_V;
    } else if (P.stun > 0) {                     // colpito: breve perdita di controllo
        P.stun -= dt;
        const f = Math.exp(-FRICTION * dt); P.vel.x *= f; P.vel.z *= f;
      } else {
        const moving = ix || iz;
        const slow = P.atkT >= 0 ? 0.35 : 1;
        const tx = ix * MAX_SPEED * slow, tz = iz * MAX_SPEED * slow;
        const k = 1 - Math.exp(-(moving ? ACC_K : DEC_K) * dt);
        P.vel.x += (tx - P.vel.x) * k; P.vel.z += (tz - P.vel.z) * k;
        if (!moving && Math.hypot(P.vel.x, P.vel.z) < 0.05) P.vel.x = P.vel.z = 0;
      }
      P.pos.x += P.vel.x * dt; P.pos.z += P.vel.z * dt;

      const sp = Math.hypot(P.vel.x, P.vel.z);
      if (P.atkT < 0 && P.stun <= 0 && sp > 0.3) P.yaw = lerpAngle(P.yaw, Math.atan2(P.vel.x, P.vel.z), 1 - Math.exp(-12 * dt));
      const amtW = P.animateWalk(P.stun > 0 ? 0 : sp, dt, MAX_SPEED);
      if (P.atkT >= 0) {
        const prev = P.atkT; P.atkT += dt;
        if (P.atkKind === 'bash') {
          if (prev < BASH_DASH_AT && P.atkT >= BASH_DASH_AT) bashDash();
          if (P.dashT > 0) playerBash();
        }
        else {
          if (prev < HIT_AT && P.atkT >= HIT_AT) playerHits();
          if (P.atkT >= HIT_AT && P.atkT <= ACTIVE_T + 0.05) deflectArrows();   // finestra per deviare le frecce
        }
      }
      if (P.atkT >= 0) {                     // (uno scontro di lame può aver interrotto il fendente)
        const bash = P.atkKind === 'bash', dur = bash ? BASH_T : ATK_T;
        const u = Math.min(1, P.atkT / dur);
        if (bash) bashPose(P.m, u); else slashPose(P.m, u);
        if (u >= (bash ? 0.4 : 0.55) && bladeReady) setBlade(false);   // colpo eseguito: lama bianca
        if (P.atkT >= dur) { P.atkT = -1; P.m.body.rotation.x = 0; }
      } else P.idleSwordPose(amtW);
      if (P.shieldHp > 0) m_shieldPose();
      if (P.stun > 0) P.m.body.rotation.x = -0.3;
      if (game.charged && game.state === 'play' && Math.hypot(P.pos.x, P.pos.z) < CENTER_TOUCH_R) levelUp();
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
  updateStrikes(dt);
  updateFx(dt);
  updatePickups(dt);
  updatePendingDrops(dt);
  updateCoins(dt);
  updateShieldDrops(dt);
  updateSparks(dt);
  updateIceBits(dt);
  if (strikeLight.intensity < 0.05) strikeLight.color.setHex(0xbfe6ff);
  P.statuses.update(dt);   // furia
  P.sweepW.mat.opacity = Math.max(0, P.sweepW.mat.opacity - dt * 2.2);
  P.ramStep(dt);
  updateArrows(dt);
  for (const e of enemies) {
    if (!e.active) continue;
    if (e.st === 'ground') {
      e.statuses.update(dt);
      const c = e.statuses.controller();   // es. congelato: lo stato prende il posto dell'IA
      if (c) c.control(e, dt); else e.step(dt);
    }
    else if (e.st === 'dead') e.deadStep(dt);
    else e.fallStep(dt);
    if (e.st !== 'ground') {
      e.deadT += e.st === 'fall' ? dt : 0;
      if (e.deadT >= (e.cut ? CUT_GONE : F_GONE)) { e.active = false; e.m.g.visible = false; }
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
    if (e.active === false) { e.sweep.mat.opacity = 0; continue; }
    e.m.g.position.copy(e.pos);
    e.m.g.rotation.y = e.yaw;
    const s = 1.35 * (e.pop < 1 ? (e.st === 'ground' ? 1 - Math.pow(1 - e.pop, 3) : e.pop) : 1);
    e.m.g.scale.setScalar(Math.max(0.01, s));
    e.flash = Math.max(0, e.flash - dt);
    const fl = e.flash > 0 ? 0.9 : 0;
    for (const mt of e.m.mats) mt.emissive.setScalar(fl);
    if (!fl) e.statuses.tint(e.m.mats);   // congelato, furia
    e.statuses.render();
    e.sweep.mat.opacity = Math.max(0, e.sweep.mat.opacity - dt * 2.2);
  }

  if (game.state === 'play') {
    const ck = 1 - Math.exp(-6 * dt);
    camTarget.x += (P.pos.x - camTarget.x) * ck;
    camTarget.z += (P.pos.z - camTarget.z) * ck;
  }
  game.shake = Math.max(0, game.shake - dt);
  game.camZoom += (game.camZoomTo - game.camZoom) * (1 - Math.exp(-(game.camZoomTo < game.camZoom ? 9 : 4) * dt / Math.max(0.15, game.slowmo > 0 ? game.slowScale : 1)));
  placeCamera();
  // anello di ricarica sul pulsante + colore della lama
  const cdv = Math.max(0, Math.min(1, 1 - game.atkCd / ATK_CD));
  game.hud.setCooldown(cdv);
  if (cdv >= 1 && !bladeReady && P.atkT < 0) setBlade(true);
  game.bladePop = Math.max(0, game.bladePop - dt);
  P.m.bladeMat.emissive.setRGB(0.05, 0.25, 0.45).multiplyScalar(bladeReady ? 0.6 + game.bladePop * 4 : 0);

  clouds.rotation.y += dt * 0.006;                  // la coltre deriva lentamente attorno al pilastro
}
