// Ritual — avvio e loop principale
// (script classico: condivide lo scope globale con gli altri file di src/, caricati in ordine da index.html)

// ---------- loop ----------
// sistemi di input e interfaccia (prima di mostrare il menu)
game.input = new Input();
game.favors = new FavorManager();
game.waves = new WaveDirector();
game.upgrades = new Upgrades(UPGRADES);
game.nav = new GamepadNav();
game.haptics = new Haptics();
game.hud = new Hud();
game.screenFx = new ScreenFx();
game.menu = new MenuScreen();
game.upgradesPanel = new UpgradesPanel();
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
  get P() { return P; }, enemies, heads, pickups, shieldDrops, UPGRADES, EDGE,
  get state() { return state; }, set state(v) { state = v; },
  get hp() { return hp; }, set hp(v) { hp = v; }, get maxHp() { return maxHp; },
  get favorOpen() { return game.favors.isOpen; }, get atkBuf() { return atkBuf; }, get introT() { return introT; },
  get kills() { return kills; }, get level() { return game.waves.wave; }, get pLevel() { return pLevel; },
  get skullCharge() { return skullCharge; }, get charged() { return charged; }, get coins() { return coins; },
  startGame, spawnEnemyAt, hurtEnemy: (d, kx, kz) => d.hurt(new Hit(P, d, kx, kz)), hurtPlayer: (kx, kz) => resolveHit(new Hit(null, P, kx, kz)), playerHits, openFavor: () => game.favors.open(), startAbsorb, dropHeart, dropShield, atkRange: () => P.stats.get('atkRange'),
  zoom(z, x, y) { camZoomTo = camZoom = z; camTarget.set(x, 0.6, y); state = 'fall'; },
};
function frame(now) {
  const dt = Math.max(0, Math.min(0.05, (now - last) / 1000)); last = now;
  const portrait = innerHeight > innerWidth;
  game.input.poll(dt);
  if (!portrait) {
    if (game.favors.isOpen) { /* pausa: solo render, si aspetta la scelta */ }
    else if (game.favors.countdown(dt) && state === 'play') game.favors.open();
    else if (state === 'menu') updateMenu(dt);
    else if (game.favors.resumeT > 0) update(dt * game.favors.resumeScale(dt));   // ripresa dopo la scelta
    else if (hitstop > 0) { hitstop -= dt; shake = Math.max(0, shake - dt); placeCamera(); }
    else if (slowmo > 0) { slowmo -= dt; update(dt * slowScale); }
    else update(dt);
  }
  updateYells();
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
