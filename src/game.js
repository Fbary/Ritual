// Ritual — banner, reset, ritorno al menu, input di attacco
// (script classico: condivide lo scope globale con gli altri file di src/, caricati in ordine da index.html)

function banner(text) {
  const b = $('banner'); b.textContent = text;
  b.classList.remove('show'); void b.offsetWidth; b.classList.add('show');
}
function reset() {
  closeFavor();
  Object.assign(P, {st: 'ground', yaw: Math.PI, walk: 0, atkT: -1, stun: 0, flash: 0});
  P.pos.set(0, 0, 0); P.vel.set(0, 0, 0);
  P.m.body.rotation.set(0, 0, 0); P.m.body.position.set(0, 0, 0); P.m.armR.rotation.y = 0; P.m.g.visible = true;
  for (const l of [P.m.armL, P.m.armR, P.m.legL, P.m.legR]) l.rotation.set(0, 0, 0);
  P.m.sword.visible = true; P.landed = 0; camZoom = camZoomTo = 1; slowmo = 0; $('deathfx').classList.remove('on');
  P.inv = 0; P.deadT = 0; hp = hpShown = maxHp; renderHearts();
  P.shieldHp = 0; P.shieldG.visible = false; renderShields();
  for (const k of shieldDrops) { k.on = false; k.g.visible = false; }
  for (const k of pickups) { k.on = false; k.g.visible = false; }
  for (const c of coinItems) { c.on = false; c.g.visible = false; }   // il totale dei coin resta
  document.querySelectorAll('.flyheart').forEach(n => n.remove());
  setBlade(true); tAlive = 0; kills = 0; atkCd = 0; atkBuf = 0; P.pop = 1;
  for (const e of enemies) { e.active = false; e.m.g.visible = false; e.sweep.mat.opacity = 0; if (e.aim) e.aim.visible = false; e.frozen = 0; if (e.ice) e.ice.visible = false; }
  resetFavors();
  for (const a of arrows) { a.on = false; a.g.visible = false; }
  for (const A of absorbs) { A.on = false; A.splat.visible = false; for (const q of A.quads) q.visible = false; }
  for (const d of drops) { d.life = 0; d.m.visible = false; }
  pendingDrops.length = 0; shockT = -1; shockRing.visible = false; slowmo = 0;
  for (const h of heads) if (h.on) { h.on = false; scene.remove(h.g); }
  for (const t of tops) { t.on = false; t.w.visible = false; }
  for (const k of sparks) { k.life = 0; k.m.visible = false; }
  skullGlow = 0;
  level = 1; wavePhase = 'pause'; waveT = FIRST_WAVE_DELAY; spawnQueue = [];
  camTarget.set(0, 0.6, 0);
  $('over').classList.remove('show'); document.body.classList.remove('isover'); $('downs').textContent = 'Wave 1';
  pLevel = 1; $('plv').textContent = 'Level 1';
  resetCharge(); lvlT = 9; lvlRing.visible = false;
  for (const k of energy) { k.life = 0; k.m.visible = false; }
}
// fine partita: Back riporta al menu (senza rifare l'intro), così si possono spendere i coin prima del prossimo match
function backToMenu() {
  if (state === 'over' && performance.now() - overAt > 300) showMenu(true);
}
function pressAttack() {
  if (favorOpen) return;
  if (state === 'over') return;                    // dal recap si esce solo con Back
  if (state === 'menu') { if ($('menu').classList.contains('show')) startGame(); return; }
  atkBuf = 0.15;
}
// fumetto "Aaaahhhh!!" sul nemico che cade dall'arena: lo segue e si rimpicciolisce con la caduta
