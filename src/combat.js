// Ritual — attacco del player, colpi, parry, scintille
// (script classico: condivide lo scope globale con gli altri file di src/, caricati in ordine da index.html)

// --- player attacca ---
function startAttack(ix, iz) {
  P.atkT = 0; atkCd = ATK_CD; atkId++;
  let face = (ix || iz) ? Math.atan2(ix, iz) : P.yaw;
  for (const d of enemies) {   // aim assist morbido
    if (!d.active || d.st !== 'ground') continue;
    const dx = d.pos.x - P.pos.x, dz = d.pos.z - P.pos.z;
    if (Math.hypot(dx, dz) < AIM_RANGE * (P.wrath > 0 ? WRATH_RANGE : 1) && angDiff(face, Math.atan2(dx, dz)) < AIM_ARC) face = Math.atan2(dx, dz);
  }
  P.yaw = face;
  P.vel.x += Math.sin(face) * LUNGE; P.vel.z += Math.cos(face) * LUNGE;
}
function playerHits() {
  showSweep(P, P.wrath > 0 ? P.sweepW : P.sweep);
  let hit = false;
  const rng = atkRange(), arc = atkArc();
  for (const d of enemies) {
    if (!d.active || d.st !== 'ground' || d.hitId === atkId || !inArc(P, d, rng, arc)) continue;
    d.hitId = atkId;
    const sure = d.frozen > 0 || P.wrath > 0;   // congelato o furia: il colpo va sempre sul corpo
    if (sure) {}
    else if (d.type === 'knight') {
      if (knightGuard(d, P.pos.x, P.pos.z)) { const [kx, kz] = knockDir(P, d); shieldHit(d, kx, kz); continue; }
    } else {
    if (d.ai === 'windup') { parry(d); continue; }                                   // in guardia: parry
    if (d.ai === 'attack' && d.atkT >= 0 && d.atkT <= ACTIVE_T) { clash(d); continue; } // lame che si incontrano
    }
    hit = true;
    const [kx, kz] = knockDir(P, d);
    hurtEnemy(d, kx, kz);
  }
  if (hit) { hitstop = Math.max(hitstop, 0.07); shake = Math.max(shake, 0.22); game.haptics.buzz(25); }
}
// colpo andato a segno su un nemico (spadata o freccia deviata)
function hurtEnemy(d, kx, kz) {
  d.hp--;
  if (d.hp <= 0) deadEyes(d, true);   // prima di staccare testa / busto: le copie hanno già le X
  if (d.frozen > 0 && d.hp <= 0) shatterIce(d, kx, kz);
  if (d.hp <= 0 && d.type === 'archer') {   // ultimo colpo: testa mozzata, il corpo resta sul posto
    d.vel.set(0, 0, 0); d.flash = 0.14; d.atkT = -1;
    launchHead(d, kx, kz);
    emitBlood(d.pos.x, 2.3, d.pos.z, kx, kz, 12);
    d.fount = 0.75; d.splatAt = [d.pos.x, d.pos.z];
    hitstop = Math.max(hitstop, 0.1); shake = Math.max(shake, 0.3);
    killFighter(d, false);
    return;
  }
  if (d.hp <= 0 && d.type === 'slime') {   // si spappola: schizzi di gelatina, resta la macchia
    d.vel.set(0, 0, 0); d.flash = 0.12; d.splatAt = [d.pos.x, d.pos.z];
    emitBlood(d.pos.x, 0.7, d.pos.z, kx, kz, 20, gooMat);
    d.m.eyes.forEach(o => { o.visible = false; });   // gli occhi sono la sua vita: spariscono subito
    emitFountain(d.pos.x, 0.6, d.pos.z, 8);
    killFighter(d, false);
    return;
  }
  if (d.hp <= 0 && d.type === 'knight') {   // ultimo colpo: tagliato a metà, le metà volano via divergenti; rallentatore e onda d'urto
    d.vel.set(0, 0, 0); d.flash = 0.2; d.atkT = -1;
    d.splatAt = [d.pos.x, d.pos.z]; d.shattered = true;
    killFighter(d, false);           // prima: se lo scudo è intatto viene nascosto (cade come oggetto)
    splitKnight(d, kx, kz);
    return;
  }
  if (d.hp <= 0 && d.type === 'fighter') {  // ultimo colpo: tagliato a metà, il busto vola via, le gambe restano
    d.vel.set(0, 0, 0); d.flash = 0.14; d.atkT = -1;
    emitBlood(d.pos.x, 1.3, d.pos.z, kx, kz, 14);
    d.fount = 0.45; d.fountY = CUT_Y; d.splatAt = [d.pos.x, d.pos.z]; d.cut = true;
    hitstop = Math.max(hitstop, 0.1); shake = Math.max(shake, 0.3);
    killFighter(d, false);
    launchTop(d, kx, kz);
    return;
  }
  const kb = d.hp <= 0 ? KB * 1.25 : KB;
  d.vel.x = kx * kb; d.vel.z = kz * kb;
  d.flash = 0.14; d.atkT = -1; d.stun = 0.45;
  emitBlood(d.pos.x, 1.6, d.pos.z, kx, kz, d.hp <= 0 ? 16 : 10);
  if (d.m.bladeMat) d.m.bladeMat.emissive.setScalar(0);
  if (d.hp <= 0) killFighter(d, false);
  else if (d.type === 'archer') { d.ai = 'move'; d.cd = Math.max(d.cd, 1.2); d.aim.visible = false; d.m.nock.visible = false; }
  else if (d.ai !== 'daze') { d.ai = 'approach'; d.cd = Math.max(d.cd, 1.2); }
}
// colpo subito dal player (spadata o freccia)
function hurtPlayer(kx, kz) {
  if (P.wrath > 0) {   // furia: i colpi rimbalzano, nessun effetto
    emitSparks(P.pos.x - kx * 0.6, 1.5, P.pos.z - kz * 0.6, 8); shake = Math.max(shake, 0.08);
    return;
  }
  // colpo frontale con lo scudo in mano: lo assorbe lo scudo (k = direzione della spinta, l'attacco arriva da -k)
  if (P.shieldHp > 0 && angDiff(P.yaw, Math.atan2(-kx, -kz)) < SHIELD_GUARD_ARC) {
    P.shieldHp--; P.shFlash = 0.16; P.inv = INVULN; P.invShield = true;
    P.vel.x = kx * KB_PLAYER * 0.6; P.vel.z = kz * KB_PLAYER * 0.6;
    P.shieldMat.color.setHex(SHIELD_COLOR).lerp(SHIELD_WORN, 1 - P.shieldHp / P_SHIELD_MAX);
    const fx = P.pos.x + Math.sin(P.yaw) * 0.9, fz = P.pos.z + Math.cos(P.yaw) * 0.9;
    emitSparks(fx, 1.6, fz, 16);
    hitstop = 0.06; shake = 0.16;
    if (P.shieldHp <= 0) { P.shieldG.visible = false; emitBlood(fx, 1.3, fz, -kx, -kz, 14, shardMat); }
    game.hud.renderShields(P.shieldHp);
    game.haptics.buzz([15, 30, 15]);
    return;
  }
  P.vel.x = kx * KB_PLAYER; P.vel.z = kz * KB_PLAYER;
  P.stun = STUN_PLAYER; P.flash = 0.12;
  emitBlood(P.pos.x, 1.6, P.pos.z, kx, kz, 7);
  hitstop = 0.04; shake = 0.14;
  P.inv = INVULN; P.invShield = false; damagePlayer();
  game.haptics.buzz(40);
}
// --- scintille (parry / scontro di lame) ---
const sparkMat = new THREE.MeshBasicMaterial({color: 0xfff1b0, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false});
const sparkGeo = new THREE.BoxGeometry(0.07, 0.07, 0.38);
const sparks = [];
function emitSparks(x, y, z, n) {
  for (let i = 0; i < n; i++) {
    let k = sparks.find(p => p.life <= 0);
    if (!k) { k = {m: new THREE.Mesh(sparkGeo, sparkMat), v: new THREE.Vector3(), life: 0}; scene.add(k.m); sparks.push(k); }
    const a = Math.random() * Math.PI * 2, up = Math.random() * 1.2 - 0.2, sp = 6 + Math.random() * 7;
    k.v.set(Math.cos(a) * sp, up * sp * 0.7 + 2, Math.sin(a) * sp);
    k.m.position.set(x, y, z); k.life = k.max = 0.22 + Math.random() * 0.2; k.m.visible = true;
  }
  strikeLight.position.set(x, y + 0.5, z); strikeLight.intensity = Math.max(strikeLight.intensity, 2.5);
}
function updateSparks(dt) {
  for (const k of sparks) {
    if (k.life <= 0) continue;
    k.life -= dt; k.v.y -= 22 * dt;
    k.m.position.addScaledVector(k.v, dt);
    k.m.lookAt(k.m.position.x + k.v.x, k.m.position.y + k.v.y, k.m.position.z + k.v.z);
    k.m.scale.setScalar(Math.max(0.01, k.life / k.max));
    if (k.life <= 0) k.m.visible = false;
  }
}
const midPt = (a, b) => [(a.pos.x + b.pos.x) / 2, 1.5, (a.pos.z + b.pos.z) / 2];
function push(e, from, kb, stun) {
  const dx = e.pos.x - from.pos.x, dz = e.pos.z - from.pos.z, l = Math.hypot(dx, dz) || 1;
  e.vel.x = dx / l * kb; e.vel.z = dz / l * kb; e.stun = Math.max(e.stun, stun);
}
// parry: il Fighter in guardia non subisce danno, ma i colpi incalzanti lo spingono indietro
function parry(e) {
  const [x, y, z] = midPt(P, e);
  emitSparks(x, y, z, 16);
  const [kx, kz] = knockDir(P, e);
  e.vel.x = kx * PARRY_KB; e.vel.z = kz * PARRY_KB;
  e.stun = Math.max(e.stun, PARRY_STAGGER);   // scivola indietro senza controllo, guardia alzata
  e.flash = 0.08;                             // lampo bianco: il colpo è arrivato, anche se parato
  e.aiT = Math.max(e.aiT, PARRY_STAGGER + 0.5);   // dopo una parata non contrattacca all'istante
  P.vel.x *= 0.3; P.vel.z *= 0.3;             // il player resta piantato: è lui a spingere
  hitstop = 0.075; shake = 0.2;
  game.haptics.buzz([15, 30, 15]);
  // parate ravvicinate: alla seconda entro la finestra va in stordimento
  e.parries = (e.parries || []).filter(t => tAlive - t < PARRY_WINDOW);
  e.parries.push(tAlive);
  if (e.parries.length >= PARRY_TO_DAZE) {
    e.parries = []; e.ai = 'daze'; e.aiT = F_DAZE; e.atkT = -1;
    emitSparks(e.pos.x, 2.9, e.pos.z, 10);
  }
}
// scontro di lame: parry per entrambi, knockback opposto, nessun danno
function clash(e) {
  const [x, y, z] = midPt(P, e);
  emitSparks(x, y, z, 26);
  push(P, e, KB_CLASH, 0.25);
  push(e, P, KB_CLASH, 0.35);
  P.atkT = -1; setBlade(false);
  e.atkT = -1; e.ai = 'retreat'; e.aiT = F_RETREAT; e.cd = Math.max(e.cd, F_CD * 0.6);
  e.hitId = atkId;
  hitstop = 0.09; shake = 0.25;
  game.haptics.buzz([20, 30, 20]);
}
