// Ritual — stato della partita, reset, fine partita, ritorno al menu, attacco premuto
let tAlive = 0, overAt = 0, kills = 0;
let atkCd = 0, atkBuf = 0, atkId = 0, hitstop = 0, slowmo = 0, slowScale = 0.3;   // slowmo: secondi reali di rallentatore
// (script classico: condivide lo scope globale con gli altri file di src/, caricati in ordine da index.html)

function reset() {
  game.favors.close();
  Object.assign(P, {st: 'ground', yaw: Math.PI, walk: 0, atkT: -1, stun: 0, flash: 0});
  P.pos.set(0, 0, 0); P.vel.set(0, 0, 0);
  P.m.body.rotation.set(0, 0, 0); P.m.body.position.set(0, 0, 0); P.m.armR.rotation.y = 0; P.m.g.visible = true;
  for (const l of [P.m.armL, P.m.armR, P.m.legL, P.m.legR]) l.rotation.set(0, 0, 0);
  P.m.sword.visible = true; P.landed = 0; camZoom = camZoomTo = 1; slowmo = 0; game.screenFx.clearDeath();
  P.inv = 0; P.deadT = 0; hp = hpShown = maxHp; game.hud.renderHearts();
  P.shieldHp = 0; P.shieldG.visible = false; game.hud.renderShields();
  for (const k of shieldDrops) { k.on = false; k.g.visible = false; }
  for (const k of pickups) { k.on = false; k.g.visible = false; }
  for (const c of coinItems) { c.on = false; c.g.visible = false; }   // il totale dei coin resta
  game.hud.clearFlying();
  setBlade(true); tAlive = 0; kills = 0; atkCd = 0; atkBuf = 0; P.pop = 1;
  for (const e of enemies) { e.active = false; e.m.g.visible = false; e.sweep.mat.opacity = 0; if (e.aim) e.aim.visible = false; e.statuses.clear(); if (e.ice) e.ice.visible = false; }
  game.screenFx.clearWind(); clearIceBits();
  P.statuses.clear(); P.sweepW.mat.opacity = 0;
  for (const a of arrows) { a.on = false; a.g.visible = false; }
  for (const A of absorbs) { A.on = false; A.splat.visible = false; for (const q of A.quads) q.visible = false; }
  for (const d of drops) { d.life = 0; d.m.visible = false; }
  pendingDrops.length = 0; shockT = -1; shockRing.visible = false; slowmo = 0;
  for (const h of heads) if (h.on) { h.on = false; scene.remove(h.g); }
  for (const t of tops) { t.on = false; t.w.visible = false; }
  for (const k of sparks) { k.life = 0; k.m.visible = false; }
  skullGlow = 0;
  game.waves.reset();
  camTarget.set(0, 0.6, 0);
  game.gameOver.hide(); game.hud.setWave(1);
  pLevel = 1; game.hud.setLevel(1);
  resetCharge(); lvlT = 9; lvlRing.visible = false;
  for (const k of energy) { k.life = 0; k.m.visible = false; }
}
function gameOver(title) {
  state = 'over'; overAt = performance.now();
  game.gameOver.show(title || 'You fell', {level: pLevel, wave: game.waves.wave, kills});
}
// fine partita: Back riporta al menu (senza rifare l'intro), così si possono spendere i coin prima del prossimo match
function backToMenu() {
  if (state === 'over' && performance.now() - overAt > 300) showMenu(true);
}
function pressAttack() {
  if (game.favors.isOpen) return;
  if (state === 'over') return;                    // dal recap si esce solo con Back
  if (state === 'menu') { if (game.menu.isShown()) startGame(); return; }
  atkBuf = 0.15;
}
game.events.on('enemyKilled', () => { kills++; });
