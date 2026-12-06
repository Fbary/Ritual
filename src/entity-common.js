// Ritual — morte, caduta, pose, utilità di combattimento
// (script classico: condivide lo scope globale con gli altri file di src/, caricati in ordine da index.html)

function deadEyes(e, dead) {   // occhi a puntino ↔ occhi a X
  if (!e.m.eyesX) return;
  e.m.eyes.forEach(o => { o.visible = !dead; }); e.m.eyesX.forEach(o => { o.visible = dead; });
}
function startFall(e) {
  e.st = 'fall'; e.tFall = 0;
  const out = new THREE.Vector3(e.pos.x, 0, e.pos.z).normalize();
  const vOut = e.vel.dot(out);
  if (vOut < 2.5) e.vel.addScaledVector(out, 2.5 - vOut);
  e.vel.y = 1.5;
  e.spin.set(out.z * 5, 0, -out.x * 5);
  if (e === P) state = 'fall';
  else { killFighter(e, true); yell(e); }
}
function killFighter(e, fell) {
  deadEyes(e, true);
  kills++;
  e.deadT = 0; e.atkT = -1;
  if (e.stars) e.stars.visible = false;
  if (e.aim) { e.aim.visible = false; e.m.nock.visible = false; }
  if (!fell) e.st = 'dead';
  scheduleDrops(e);
  if (e.type === 'knight' && e.shield) e.shieldG.visible = false;
}
function gameOver(title) {
  $('otitle').textContent = title || 'You fell';
  state = 'over'; overAt = performance.now();
  $('rLevel').textContent = pLevel; $('rWave').textContent = level; $('rKills').textContent = kills;
  $('over').classList.add('show'); document.body.classList.add('isover');
}
const lerpAngle = (a, b, t) => {
  let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
};
const angDiff = (a, b) => Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a)));
const ease = t => t * t * (3 - 2 * t);

function fallStep(e, dt) {
  e.tFall += dt;
  e.vel.y -= GRAV * dt;
  e.pos.addScaledVector(e.vel, dt);
  e.vel.x *= 0.995; e.vel.z *= 0.995;
  const m = e.m;
  m.body.rotation.x += e.spin.x * dt * 0.6;
  m.body.rotation.z += e.spin.z * dt * 0.6;
  m.armR.rotation.y = 0;
  m.armL.rotation.x = m.armR.rotation.x = -2.6 + Math.sin(e.tFall * 20) * 0.4;
  m.legL.rotation.x = Math.sin(e.tFall * 16) * 0.6; m.legR.rotation.x = -m.legL.rotation.x;
  if (e.pos.y < -200) m.g.visible = false;
}
// posa del fendente, condivisa da player e Fighter (u: 0..1)
function slashPose(m, u) {
  let ay, ax, wr, by;
  if (u < 0.2) { const t = ease(u / 0.2); ay = 1.5 * t; ax = -0.35 - 1.15 * t; wr = -1.3 * (1 - t); by = 0.45 * t; }
  else if (u < 0.55) { const t = ease((u - 0.2) / 0.35); ay = 1.5 - 3.0 * t; ax = -1.5; wr = 0; by = 0.45 - 0.9 * t; }
  else { const t = ease((u - 0.55) / 0.45); ay = -1.5 * (1 - t); ax = -1.5 + 1.15 * t; wr = -1.3 * t; by = -0.45 * (1 - t); }
  m.armR.rotation.y = ay; m.armR.rotation.x = ax; m.sword.rotation.x = wr;
  m.body.rotation.y = by; m.armL.rotation.x = 0.5; m.body.rotation.x = 0.18;
}
function idleSwordPose(e, amt) {
  e.m.armR.rotation.x = -0.35 + Math.sin(e.walk) * 0.25 * amt; e.m.armR.rotation.y = 0;
  e.m.sword.rotation.x = -1.3; e.m.body.rotation.y = 0;
}
function animateWalk(e, sp, t, max) {
  const m = e.m;
  e.walk += t * sp * 1.7;
  const amt = Math.min(1, sp / max), sw = Math.sin(e.walk) * 0.75 * amt;
  m.legL.rotation.x = sw; m.legR.rotation.x = -sw;
  m.armL.rotation.x = -sw * 0.9; m.armR.rotation.x = sw * 0.9;
  m.body.position.y = Math.abs(Math.cos(e.walk)) * 0.08 * amt;
  m.body.rotation.x = amt * 0.12;
  return amt;
}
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
