// Ritual — stato della partita, reset, fine partita, ritorno al menu, attacco premuto
import {game} from './core/game.js';
import {clearJuice} from './core/juice.js';
import {resetSystems} from './core/systems.js';
import {P} from './entities/Player.js';
import {MAX_HP} from './player-health.js';
import {showCoins} from './progression/pickups.js';
import {camTarget, showMenu, startGame} from './render/camera.js';
import {enemies} from './entities/enemies/registry.js';
import {guardClear} from './entities/guard.js';
export let overAt = 0, kills = 0; game.tAlive = 0;
game.atkCd = 0; game.atkBuf = 0; game.atkId = 0;   // shake, hitstop e slowmo: core/juice.js

export function reset() {
  game.favors.close();
  Object.assign(P, {st: 'ground', yaw: Math.PI, walk: 0, atkT: -1, stun: 0, flash: 0, teeterT: -1});
  P.pos.set(0, 0, 0); P.vel.set(0, 0, 0);
  P.m.body.rotation.set(0, 0, 0); P.m.body.position.set(0, 0, 0); P.m.armR.rotation.y = 0; P.m.g.visible = true;
  for (const l of [P.m.armL, P.m.armR, P.m.legL, P.m.legR]) l.rotation.set(0, 0, 0);
  P.m.sword.visible = true; P.m.legL.visible = P.m.legR.visible = true; P.setDeadEyes(false); guardClear(P); P.cut = false; P.landed = 0; game.camZoom = game.camZoomTo = 1; clearJuice(); game.screenFx.clearDeath();
  game.maxHp = MAX_HP; game.favors.resetLevels();   // si parte sempre con 3 cuori e nessun favor
  game.coins = 0; showCoins();
  P.inv = 0; P.deadT = 0; game.hp = game.hpShown = game.maxHp; game.hud.renderHearts();
  P.shieldHp = 0; P.shieldG.visible = false; game.hud.renderShields();
  game.hud.clearFlying();
  P.weapon.reset(P); game.arming.reset(); game.tAlive = 0; kills = 0; game.atkCd = 0; game.atkBuf = 0; P.pop = 1;
  for (const e of enemies) { e.active = false; e.m.g.visible = false; e.sweep.mat.opacity = 0; if (e.aim) e.aim.visible = false; e.statuses.clear(); if (e.ice) e.ice.visible = false; }
  game.screenFx.clearWind();
  P.statuses.clear();
  game.waves.reset(); game.merchant.reset(); game.potions.reset();
  camTarget.set(0, 0.6, 0);
  game.gameOver.hide(); game.hud.setWave(1);
  game.pLevel = 1; game.hud.setLevel(1);
  resetSystems();   // effetti e sistemi registrati (core/systems.js): particelle, pickup, proiettili, scie, teschio...
}
export function gameOver(title) {
  game.state = 'over'; overAt = performance.now();
  game.gameOver.show(title || 'You fell', {level: game.pLevel, wave: game.waves.wave, kills});
}
// fine partita: Back riporta al menu (senza rifare l'intro), così si possono spendere i coin prima del prossimo match
export function backToMenu() {
  if (game.state === 'over' && performance.now() - overAt > 300) showMenu(true);
}
export function pressAttack(slot = 'primary') {
  if (game.favors.isOpen) return;
  if (game.state === 'over') return;                    // dal recap si esce solo con Back
  if (game.state === 'menu') { if (game.menu.isShown()) startGame(); return; }
  game.atkBuf = 0.15; game.atkSlot = slot;   // 'primary' (tocco) / 'secondary' (tenuto)
}
game.events.on('enemyKilled', () => { kills++; });
