// Ritual — aggiornamento di ogni frame
// (script classico: condivide lo scope globale con gli altri file di src/, caricati in ordine da index.html)

function deadStep(e, dt) {
  // morto: sbalzato, cade all'indietro, poi sparisce
  e.deadT += dt;
  const f = Math.exp(-FRICTION * dt); e.vel.x *= f; e.vel.z *= f;
  e.pos.x += e.vel.x * dt; e.pos.z += e.vel.z * dt;
  if (e.type === 'slime') {
    const u = Math.min(1, e.deadT / 0.15);
    e.m.jel.position.y = 0; e.m.jel.scale.set(1 + 0.9 * u, 1 - 0.85 * u, 1 + 0.9 * u);
  } else if (e.shattered) {
    // il modello è nascosto: i pezzi vivono da soli
  } else if (e.cut) {
    const u = Math.min(1, Math.max(0, e.deadT - 0.3) / 0.3);
    e.m.body.rotation.x = 1.45 * ease(u); e.m.body.position.y = 0;
  } else {
  const t = Math.min(1, e.deadT / 0.35);
  e.m.body.rotation.x = -1.45 * ease(t); e.m.body.position.y = 0.25 * ease(t);
  e.m.armR.rotation.y = 0; e.m.armL.rotation.x = e.m.armR.rotation.x = -2.8 * t;
  }
  const popAt = e.cut ? CUT_GONE - 0.3 : 0.9;
  if (e.deadT > popAt) e.pop = Math.max(0, 1 - (e.deadT - popAt) / 0.3);
  // il corpo tocca terra: macchia di sangue sotto il busto (non succede se cade dall'arena)
  if (e.fount > 0) {   // getto dal collo mozzato, segue il corpo che cade
    e.fount -= dt;
    const n = e.m.body.localToWorld(_ax.set(0, e.fountY || 1.6, 0));
    emitFountain(n.x, n.y, n.z, e.fount > 0.3 ? 3 : 1);
  }
  if (e.splatAt && !e.splat) {   // decapitato: la macchia nasce subito dove ha ricevuto il colpo
    e.splat = true;
    startAbsorb(e.splatAt[0], e.splatAt[1], false, charged, CHARGE_BY_TYPE[e.type]);
  }
  if (!e.splat && e.deadT >= 0.35) {
    e.splat = true;
    startAbsorb(e.pos.x - Math.sin(e.yaw) * 1.3, e.pos.z - Math.cos(e.yaw) * 1.3, false, charged, CHARGE_BY_TYPE[e.type]);  // teschio carico: la macchia resta e svanisce
  }
  if (Math.hypot(e.pos.x, e.pos.z) > EDGE) { e.st = 'fall'; e.tFall = 0; e.vel.y = 1; e.spin.set(0, 0, 0); }
}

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
const atkBtn = $('atk');
function update(dt) {
  let ix = input.x, iz = input.y;
  if (Math.hypot(pad.x, pad.y) > Math.hypot(ix, iz)) { ix = pad.x; iz = pad.y; }
  const kx = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
  const kz = (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0);
  if (kx || kz) { const l = Math.hypot(kx, kz); ix = kx / l; iz = kz / l; }

  // --- player ---
  P.pop = Math.min(1, P.pop + dt * 4);
  if (P.st === 'ground') {
    tAlive += dt;
    atkCd -= dt; atkBuf -= dt;
    if (atkBuf > 0 && atkCd <= 0 && P.stun <= 0) { atkBuf = 0; startAttack(ix, iz); }

    if (P.stun > 0) {                     // colpito: breve perdita di controllo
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
    const amtW = animateWalk(P, P.stun > 0 ? 0 : sp, dt, MAX_SPEED);
    if (P.atkT >= 0) {
      const prev = P.atkT; P.atkT += dt;
      if (prev < HIT_AT && P.atkT >= HIT_AT) playerHits();
      if (P.atkT >= HIT_AT && P.atkT <= ACTIVE_T + 0.05) deflectArrows();   // finestra per deviare le frecce
    }
    if (P.atkT >= 0) {                     // (uno scontro di lame può aver interrotto il fendente)
      const u = Math.min(1, P.atkT / ATK_T);
      slashPose(P.m, u);
      if (u >= 0.55 && bladeReady) setBlade(false);   // colpo eseguito: lama bianca
      if (P.atkT >= ATK_T) P.atkT = -1;
    } else idleSwordPose(P, amtW);
    if (P.shieldHp > 0) m_shieldPose();
    if (P.stun > 0) P.m.body.rotation.x = -0.3;
    if (charged && state === 'play' && Math.hypot(P.pos.x, P.pos.z) < CENTER_TOUCH_R) levelUp();
    if (Math.hypot(P.pos.x, P.pos.z) > EDGE) startFall(P);
  } else if (P.st === 'dead') {
    // senza cuori: sbalzato all'indietro, vola, sbatte a terra e rimbalza
    P.deadT += dt;
    const m = P.m, air = P.pos.y > 0;
    P.vel.y -= 25 * dt;
    P.pos.addScaledVector(P.vel, dt);
    if (P.pos.y <= 0) {
      P.pos.y = 0;
      if (P.vel.y < -3) {                             // impatto col pavimento
        if (!P.landed) { startAbsorb(P.pos.x, P.pos.z, false, true); shake = Math.max(shake, 0.35); }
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
    if (Math.hypot(P.pos.x, P.pos.z) > EDGE) { P.pos.y = Math.max(P.pos.y, 0); startFall(P); }
    else if (state === 'fall' && P.deadT > 2.2) gameOver('Defeated');
  } else {
    fallStep(P, dt);
    if (state === 'fall' && P.tFall > 1.0) gameOver(P.deadT > 0 ? 'Defeated' : 'You fell');   // ucciso e sbalzato giù dal bordo: resta una sconfitta
  }
  // invulnerabilità: il player lampeggia
  if (P.inv > 0) P.inv -= dt;
  const blinkOn = P.st !== 'ground' || P.inv <= 0 || Math.floor(P.inv * 14) % 2 === 0;
  // colpo parato: lampeggia solo lo scudo; colpo subito: lampeggia tutto il personaggio
  P.m.g.visible = P.invShield ? true : blinkOn;
  P.shieldG.visible = P.shieldHp > 0 && (!P.invShield || blinkOn);

  // --- nemici ---
  updateWaves(dt);
  updateStrikes(dt);
  updateFx(dt);
  updatePickups(dt);
  updatePendingDrops(dt);
  updateCoins(dt);
  updateShieldDrops(dt);
  updateSparks(dt);
  updateFavors(dt);
  updateArrows(dt);
  for (const e of enemies) {
    if (!e.active) continue;
    if (e.st === 'ground') (e.frozen > 0 ? frozenStep : {archer: archerStep, knight: knightStep, slime: slimeStep}[e.type] || fighterStep)(e, dt);
    else if (e.st === 'dead') deadStep(e, dt);
    else fallStep(e, dt);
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
    if (!fl && e.frozen > 0) for (const mt of e.m.mats) mt.emissive.setRGB(0.06, 0.22, 0.34);
    if (!fl && e === P && P.wrath > 0) for (const mt of e.m.mats) mt.emissive.setRGB(0.3 + 0.15 * Math.sin(tAlive * 14), 0.02, 0.01);
    if (e.ice) { e.ice.visible = e.frozen > 0 && e.st === 'ground' && !(e.frozen < ICE_BLINK && Math.floor(e.frozen * 8) % 2 === 0); if (e.ice.visible) e.ice.position.set(e.pos.x, 0, e.pos.z); }
    e.sweep.mat.opacity = Math.max(0, e.sweep.mat.opacity - dt * 2.2);
  }

  if (state === 'play') {
    const ck = 1 - Math.exp(-6 * dt);
    camTarget.x += (P.pos.x - camTarget.x) * ck;
    camTarget.z += (P.pos.z - camTarget.z) * ck;
  }
  shake = Math.max(0, shake - dt);
  camZoom += (camZoomTo - camZoom) * (1 - Math.exp(-(camZoomTo < camZoom ? 9 : 4) * dt / Math.max(0.15, slowmo > 0 ? slowScale : 1)));
  placeCamera();
  // anello di ricarica sul pulsante + colore della lama
  const cdv = Math.max(0, Math.min(1, 1 - atkCd / ATK_CD));
  atkBtn.style.setProperty('--cd', cdv.toFixed(3));
  atkBtn.classList.toggle('cool', cdv < 1);
  if (cdv >= 1 && !bladeReady && P.atkT < 0) setBlade(true);
  bladePop = Math.max(0, bladePop - dt);
  P.m.bladeMat.emissive.setRGB(0.05, 0.25, 0.45).multiplyScalar(bladeReady ? 0.6 + bladePop * 4 : 0);

  clouds.rotation.y += dt * 0.006;                  // la coltre deriva lentamente attorno al pilastro
}
