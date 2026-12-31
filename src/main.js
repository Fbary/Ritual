// Ritual — avvio e loop principale
// tutti i moduli, nell'ordine in cui vanno avviati
import './core.js';
import './core/game.js';
import './core/events.js';
import './core/save.js';
import './core/math.js';
import './ui/icons.js';
import './data/tuning.js';
import './data/archetypes.js';
import './data/favors.js';
import './data/upgrades.js';
import './data/waves.js';
import './combat/Stats.js';
import './combat/status/StatusEffect.js';
import './combat/Hit.js';
import './render/world.js';
import './entities/models.js';
import './entities/Entity.js';
import './entities/Player.js';
import './fx/lightning.js';
import './render/skull.js';
import './fx/blood.js';
import './fx/gore.js';
import './progression/skull-charge.js';
import './combat/status/Frozen.js';
import './combat/status/Wrath.js';
import './player-health.js';
import './progression/pickups.js';
import './render/camera.js';
import './game.js';
import './fx/yells.js';
import './combat.js';
import './entities/enemies/Enemy.js';
import './entities/enemies/Fighter.js';
import './entities/enemies/Slime.js';
import './entities/enemies/Knight.js';
import './entities/enemies/Archer.js';
import './entities/enemies/registry.js';
import './weapons/Attack.js';
import './weapons/Weapon.js';
import './weapons/Sword.js';
import './favors/Favor.js';
import './favors/IceStormFavor.js';
import './favors/WrathFavor.js';
import './favors/HeartFavor.js';
import './favors/SwordFavor.js';
import './favors/FavorManager.js';
import './progression/Upgrades.js';
import './progression/Progress.js';
import './progression/WaveDirector.js';
import './data/weapons.js';
import './progression/Arming.js';
import './update.js';
import './input/Input.js';
import './input/GamepadNav.js';
import './input/Haptics.js';
import './ui/Hud.js';
import './ui/ScreenFx.js';
import './ui/MenuScreen.js';
import './ui/UpgradesPanel.js';
import './ui/ListPanel.js';
import './data/codex.js';
import './ui/FavorPanel.js';
import './ui/GameOverScreen.js';

import {EDGE} from './core.js';
import {game} from './core/game.js';
import {UPGRADES} from './data/upgrades.js';
import {Hit, resolveHit} from './combat/Hit.js';
import {Frozen} from './combat/status/Frozen.js';
import {Wrath} from './combat/status/Wrath.js';
import {P} from './entities/Player.js';
import {heads, tops} from './fx/gore.js';
import {deathBloodPieces} from './fx/deathBlood.js';
import {systemNames, updateSystems} from './core/systems.js';
import {startAbsorb} from './progression/skull-charge.js';
import {dropHeart, dropShield, pickups, shieldDrops, showCoins} from './progression/pickups.js';
import {renderFrame, retro} from './render/retro.js';
import {camTarget, placeCamera, updateMenu} from './render/camera.js';
import {backToMenu, kills, pressAttack, showMenu, startGame} from './game.js';
import {updateYells} from './fx/yells.js';
import {getWeapon} from './data/weapons.js';
import {spawnEnemyAt} from './entities/enemies/registry.js';
import {FavorManager} from './favors/FavorManager.js';
import {Upgrades} from './progression/Upgrades.js';
import {WaveDirector} from './progression/WaveDirector.js';
import {Arming} from './progression/Arming.js';
import {Merchant} from './progression/Merchant.js';
import {Potions} from './progression/Potions.js';
import './fx/omen.js';
import './fx/bladeTrail.js';   // effetti che si aggiornano da soli (core/systems.js): vanno solo caricati
import './fx/hammerFx.js';
import './fx/runes.js';
import {update} from './update.js';
import {Input} from './input/Input.js';
import {GamepadNav} from './input/GamepadNav.js';
import {Haptics} from './input/Haptics.js';
import {Hud} from './ui/Hud.js';
import {ScreenFx} from './ui/ScreenFx.js';
import {MenuScreen} from './ui/MenuScreen.js';
import {UpgradesPanel} from './ui/UpgradesPanel.js';
import {ListPanel} from './ui/ListPanel.js';
import {Progress} from './progression/Progress.js';
import {BUST_SVG, CHAMPIONS, LOCK_SVG, REQUESTS} from './data/codex.js';
import {FavorPanel} from './ui/FavorPanel.js';
import {GameOverScreen} from './ui/GameOverScreen.js';
import {decayShake} from './core/juice.js';
import {enemies} from './entities/enemies/pool.js';

// ---------- loop ----------
// arma impugnata dal player
P.equip(getWeapon('sword', P));   // arma di partenza (non impugnata finché non si sceglie al teschio)
// sistemi di input e interfaccia (prima di mostrare il menu)
game.input = new Input();
game.favors = new FavorManager();
game.waves = new WaveDirector();
game.arming = new Arming();
game.merchant = new Merchant();
game.potions = new Potions();
game.upgrades = new Upgrades(UPGRADES);
game.nav = new GamepadNav();
game.haptics = new Haptics();
game.hud = new Hud();
game.screenFx = new ScreenFx();
game.menu = new MenuScreen();
game.upgradesPanel = new UpgradesPanel();
game.progress = new Progress(REQUESTS, CHAMPIONS);   // richieste, campioni e statistiche salvate
game.champions = new ListPanel('champ', 'champbtn', () => CHAMPIONS.map(c => ({icon: BUST_SVG, name: c.name, sub: game.progress.defeated(c.id) ? 'Defeated' : 'Hint: ' + c.hint, on: game.progress.defeated(c.id) > 0})));
game.requests = new ListPanel('req', 'reqbtn', () => REQUESTS.map(r => ({icon: LOCK_SVG, name: r.name, sub: r.desc, on: game.progress.done(r.id)})));
game.favorPanel = new FavorPanel();
game.gameOver = new GameOverScreen();
game.input.onAttack = pressAttack;
game.menu.onStart = startGame;
game.favorPanel.onChoose = id => game.favors.choose(id);
game.gameOver.onBack = backToMenu;

let last = performance.now();
showCoins();
showMenu();
// accesso per i test automatici (tests/): attivo solo con ?test nell'indirizzo
if (/[?&]test\b/.test(location.search)) window.__T = {
  get P() { return P; }, enemies, heads, tops, deathBloodPieces, systemNames, pickups, shieldDrops, UPGRADES, EDGE,
  get state() { return game.state; }, set state(v) { game.state = v; },
  get hp() { return game.hp; }, set hp(v) { game.hp = v; }, get maxHp() { return game.maxHp; },
  get favorOpen() { return game.favors.isOpen; }, get atkBuf() { return game.atkBuf; }, get introT() { return game.introT; },
  get kills() { return kills; }, get level() { return game.waves.wave; }, get pLevel() { return game.pLevel; },
  get skullCharge() { return game.skullCharge; }, get charged() { return game.charged; }, get coins() { return game.coins; },
  startGame, spawnEnemyAt, hurtEnemy: (d, kx, kz) => d.hurt(new Hit(P, d, kx, kz)), hurtPlayer: (kx, kz) => resolveHit(new Hit(null, P, kx, kz)), playerHits: () => P.weapon.attacks.primary.hit(P), arm: id => game.arming.skip(id), openFavor: () => game.favors.open(), startAbsorb, dropHeart, dropShield, atkRange: () => P.stats.get('atkRange'),
  // livelli degli elementi (= livelli dei favor Infuse Flame / Ice / Thunder, combat/elements.js)
  elv: Object.defineProperties({}, Object.fromEntries(['flame', 'ice', 'thunder'].map(id => [id, {get: () => game.favors.get(id).level, set: v => { game.favors.get(id).level = v; }}]))),
  game, Hit, resolveHit, Frozen, Wrath, retro,   // per prove più mirate
  zoom(z, x, y) { game.camZoomTo = game.camZoom = z; camTarget.set(x, 0.6, y); game.state = 'fall'; },
};
function frame(now) {
  const dt = Math.max(0, Math.min(0.05, (now - last) / 1000)); last = now;
  const portrait = innerHeight > innerWidth;
  game.input.poll(dt);
  if (!portrait) {
    if (game.favors.isOpen) { /* pausa: solo render, si aspetta la scelta */ }
    else if (game.favors.countdown(dt) && game.state === 'play') game.favors.open();
    else if (game.state === 'menu') updateMenu(dt);
    else if (game.favors.resumeT > 0) update(dt * game.favors.resumeScale(dt));   // ripresa dopo la scelta
    else if (game.hitstop > 0) { game.hitstop -= dt; decayShake(dt); placeCamera(); }
    else if (game.slowmo > 0) { game.slowmo -= dt; update(dt * game.slowScale); }
    else update(dt);
    if (!game.favors.isOpen && game.state !== 'menu') updateSystems('ui', dt);   // presagio del mercante, rune: tempo reale, cambiano subito alla scelta
    updateSystems('realtime', dt);   // sangue della morte: si allarga anche durante fermo immagine e rallentatore
  }
  updateYells();
  renderFrame();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
