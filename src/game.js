// Ritual — stato della partita, reset, fine partita, ritorno al menu, attacco premuto
import {resetGoo} from './fx/goo.js';
import {game} from './core/game.js';
import {scene} from './render/world.js';
import {P} from './entities/Player.js';
import {drops} from './fx/blood.js';
import {heads, shockRing, tops} from './fx/gore.js';
import {clearDeathBlood} from './fx/deathBlood.js';
import {absorbs, energy, lvlRing, resetCharge, resetPathSparks} from './progression/skull-charge.js';
import {clearIceBits} from './combat/status/Frozen.js';
import {clearFrost} from './fx/frost.js';
import {clearSwingTrails} from './fx/swingTrail.js';
import {MAX_HP, pendingDrops, pickups} from './player-health.js';
import {coinItems, shieldDrops, showCoins} from './progression/pickups.js';
import {camTarget, showMenu, startGame} from './render/camera.js';
import {sparks} from './combat.js';
import {arrows} from './entities/enemies/Archer.js';
import {resetOrbs} from './entities/enemies/Sorcerer.js';
import {enemies} from './entities/enemies/registry.js';
import {resetFire} from './fx/fire.js';
import {resetChar} from './fx/char.js';
import {resetRunes} from './fx/runes.js';
import {resetBolts} from './fx/bolt.js';
import {resetThunderStorm} from './combat/status/Thunder.js';
import {guardClear} from './entities/guard.js';
import {resetBladeTrail} from './fx/bladeTrail.js';
import {resetSpearFx} from './fx/spearFx.js';
import {resetHammerFx} from './fx/hammerFx.js';
import {resetDust} from './fx/dust.js';
export let overAt = 0, kills = 0; game.tAlive = 0;
game.atkCd = 0; game.atkBuf = 0; game.atkId = 0; game.hitstop = 0; game.slowmo = 0; game.slowScale = 0.3;   // slowmo: secondi reali di rallentatore

export function reset() {
  game.favors.close();
  Object.assign(P, {st: 'ground', yaw: Math.PI, walk: 0, atkT: -1, stun: 0, flash: 0, teeterT: -1});
  P.pos.set(0, 0, 0); P.vel.set(0, 0, 0);
  P.m.body.rotation.set(0, 0, 0); P.m.body.position.set(0, 0, 0); P.m.armR.rotation.y = 0; P.m.g.visible = true;
  for (const l of [P.m.armL, P.m.armR, P.m.legL, P.m.legR]) l.rotation.set(0, 0, 0);
  P.m.sword.visible = true; P.m.legL.visible = P.m.legR.visible = true; P.setDeadEyes(false); guardClear(P); P.cut = false; P.landed = 0; game.camZoom = game.camZoomTo = 1; game.slowmo = 0; game.screenFx.clearDeath();
  resetFire(); resetBladeTrail(); resetSpearFx(); resetHammerFx(); resetDust(); resetGoo(); resetChar(); resetBolts(); resetThunderStorm();
  game.maxHp = MAX_HP; game.favors.resetLevels();   // si parte sempre con 3 cuori e nessun favor
  game.coins = 0; showCoins();
  P.inv = 0; P.deadT = 0; game.hp = game.hpShown = game.maxHp; game.hud.renderHearts();
  P.shieldHp = 0; P.shieldG.visible = false; game.hud.renderShields();
  for (const k of shieldDrops) { k.on = false; k.g.visible = false; }
  for (const k of pickups) { k.on = false; k.g.visible = false; }
  for (const c of coinItems) { c.on = false; c.g.visible = false; }
  game.hud.clearFlying();
  P.weapon.reset(P); game.arming.reset(); game.tAlive = 0; kills = 0; game.atkCd = 0; game.atkBuf = 0; P.pop = 1;
  for (const e of enemies) { e.active = false; e.m.g.visible = false; e.sweep.mat.opacity = 0; if (e.aim) e.aim.visible = false; e.statuses.clear(); if (e.ice) e.ice.visible = false; }
  game.screenFx.clearWind(); clearIceBits(); clearFrost(); clearSwingTrails();
  P.statuses.clear();
  for (const a of arrows) { a.on = false; a.g.visible = false; }
  resetOrbs();
  for (const A of absorbs) { A.on = false; A.splat.visible = false; for (const q of A.quads) q.visible = false; }
  for (const d of drops) { d.life = 0; d.m.visible = false; }
  pendingDrops.length = 0; game.shockT = -1; shockRing.visible = false; game.slowmo = 0;
  for (const h of heads) if (h.on) { h.on = false; scene.remove(h.g); }
  for (const t of tops) { t.on = false; t.w.visible = false; }
  clearDeathBlood();
  for (const k of sparks) { k.life = 0; k.m.visible = false; }
  game.skullGlow = 0;
  game.waves.reset(); game.merchant.reset(); game.potions.reset(); resetRunes();
  camTarget.set(0, 0.6, 0);
  game.gameOver.hide(); game.hud.setWave(1);
  game.pLevel = 1; game.hud.setLevel(1);
  resetCharge(); game.lvlT = 9; lvlRing.visible = false;
  for (const k of energy) { k.life = 0; k.m.visible = false; }
  resetPathSparks();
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
