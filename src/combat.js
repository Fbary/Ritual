// Ritual — attacco del player, colpi, parry, scintille
// (script classico: condivide lo scope globale con gli altri file di src/, caricati in ordine da index.html)

// colpo in arco davanti ad "a": restituisce true se "b" è dentro
function inArc(a, b, range, arc) {
  const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, dist = Math.hypot(dx, dz);
  return dist <= range && angDiff(a.yaw, Math.atan2(dx, dz)) <= arc;
}
function knockDir(a, b) {
  const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, d = Math.hypot(dx, dz) || 1;
  let kx = Math.sin(a.yaw) * 0.5 + dx / d * 0.5, kz = Math.cos(a.yaw) * 0.5 + dz / d * 0.5;
  const l = Math.hypot(kx, kz) || 1;
  return [kx / l, kz / l];
}
function showSweep(e, s = e.sweep) { s.g.position.set(e.pos.x, 0, e.pos.z); s.g.rotation.y = e.yaw; s.mat.opacity = 0.7; }
const atkRange = () => ATK_RANGE * (P.wrath > 0 ? WRATH_RANGE : 1), atkArc = () => ATK_ARC * (P.wrath > 0 ? WRATH_ARC : 1);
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
    if (!sure && d.blockHit(P)) continue;       // parato (scudo, guardia, scontro di lame)
    hit = true;
    const [kx, kz] = knockDir(P, d);
    d.hurt(kx, kz);
  }
  if (hit) { hitstop = Math.max(hitstop, 0.07); shake = Math.max(shake, 0.22); game.haptics.buzz(25); }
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
