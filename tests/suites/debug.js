// Test — menu Debug (ui/DebugPanel.js): partita con arma e favor già scelti
const {assert, sleep} = require('../lib');
exports.opts = {'gamepad: apre, sceglie un livello, B chiude, parte': {pad: true}};
const menu = async pg => { await pg.T(() => __T.game.menu.skipIntro()); await pg.until(() => __T.game.menu.isShown()); await pg.click('#start', {trial: true}); };
const level = (pg, id, n) => pg.click(`[data-id="${id}"][data-lv="${n}"]`);
const state = pg => pg.T(() => ({weapon: __T.P.weapon.id, favors: __T.game.favors.all.filter(f => f.level).map(f => f.id + f.level).join(), tier: __T.P.weapon.tier('primary'), sec: __T.P.weapon.tier('secondary'),
  charged: __T.charged, charge: __T.skullCharge, wave: __T.level, lv: __T.pLevel, hp: __T.hp}));

exports.tests = {
  async 'parte con arma e livelli scelti, poi la partita è normale, e la successiva da Start Ritual è pulita'(pg) {
    await menu(pg); await pg.click('#debugbtn');
    await level(pg, 'sword', 2);   // segnato, ma non vale se poi si prende un'altra arma
    await pg.click('[data-weapon="hammer"]');
    await level(pg, 'hammer', 5); await level(pg, 'spin', 2); await level(pg, 'flame', 3); await level(pg, 'ice', 1);
    assert((await pg.textContent('#debugbody')).includes('Heavy Quake'), 'manca il nome del livello');
    await pg.click('#debugstart');
    assert(await pg.T(() => __T.state === 'play' && __T.game.arming.on && !__T.favorOpen), 'l arma deve scendere subito, senza scelta');
    await pg.until(() => __T.game.armed);
    const s = await state(pg), txt = JSON.stringify(s);
    assert(s.weapon === 'hammer' && s.favors === 'ice1,flame3,hammer5,spin2', 'arma o favor: ' + txt);
    assert(s.tier.radius === 4.5 && s.tier.waves.length === 2 && s.sec.spins === 2, 'valori della mossa: ' + txt);
    assert(!s.charged && s.charge === 0 && s.wave === 1 && s.lv === 1 && s.hp === 3, 'non parte da capo: ' + txt);
    // i favor dopo continuano da quei livelli: niente Hammer (al massimo), niente Thunder (due elementi), Spin propone il 3
    const c = await pg.T(() => __T.game.favors.candidates().map(f => f.id + ':' + f.level).join());
    assert(c === 'ice:1,flame:3,spin:2' || c === 'spin:2,ice:1,flame:3', 'candidati: ' + c);
    await pg.T(() => __T.startGame());
    const n = await state(pg);
    assert(n.favors === '' && n.tier.radius !== 4.5 && n.charged && await pg.T(() => !__T.game.armed && !__T.game.debugRun), 'la partita normale eredita il debug: ' + JSON.stringify(n));
  },
  async 'due elementi al massimo, Reset, scelta ricordata anche riaprendo il gioco'(pg) {
    await menu(pg); await pg.click('#debugbtn');
    await pg.click('[data-weapon="spear"]'); await level(pg, 'javelin', 3); await level(pg, 'ice', 2); await level(pg, 'thunder', 4);
    assert(await pg.T(() => document.querySelector('[data-id="flame"][data-lv="1"]').disabled), 'terzo elemento ancora sceglibile');
    await level(pg, 'ice', 0);
    assert(await pg.T(() => !document.querySelector('[data-id="flame"][data-lv="1"]').disabled), 'tolto un elemento il terzo deve tornare');
    await pg.reload(); await pg.waitForFunction(() => window.__T); await menu(pg); await pg.click('#debugbtn');
    const s = JSON.stringify(await pg.T(() => __T.game.debug.setup()));
    assert(s === '{"weapon":"spear","levels":{"spear":0,"javelin":3,"ice":0,"thunder":4,"flame":0}}', 'non ricordata: ' + s);
    await pg.click('#debugreset');
    assert(await pg.T(() => Object.values(__T.game.debug.setup().levels).every(v => v === 0)), 'Reset non azzera');
    await pg.click('#debugback');
    assert(await pg.T(() => document.getElementById('debug').hidden && __T.state === 'menu'), 'Back non torna al menu');
  },
  async 'le partite di prova non contano per le statistiche, quelle normali sì'(pg) {
    await menu(pg); await pg.click('#debugbtn'); await pg.click('#debugstart'); await pg.until(() => __T.game.armed);
    const runs = () => pg.T(() => __T.game.progress.save.stats.runs), end = () => pg.T(() => __T.game.events.emit('runEnd', {kills: 7, time: 9, wave: 9, level: 9, coins: 0}));
    const r0 = await runs(); await end();
    assert(await runs() === r0 && await pg.T(() => __T.game.progress.save.stats.bestWave) < 9, 'la prova ha contato');
    await pg.T(() => __T.startGame()); await end();
    assert(await runs() === r0 + 1, 'la partita normale non conta più');
  },
  async 'gamepad: apre, sceglie un livello, B chiude, parte'(pg) {
    await pg.T(() => press(0)); await sleep(300); await pg.until(() => __T.game.menu.isShown());
    const at = sel => pg.T(s => { const e = document.querySelector(s); __T.game.nav.setFocus(e); }, sel);
    await at('#debugbtn'); await pg.T(() => press(0)); await sleep(150);
    assert(await pg.T(() => __T.game.debug.isOpen()), 'A non apre');
    await at('[data-id="sword"][data-lv="2"]'); await pg.T(() => press(0)); await sleep(150);
    assert(await pg.T(() => __T.game.debug.setup().levels.sword === 2 && document.querySelector('.padfocus')?.dataset.lv === '2'), 'livello o fuoco persi');
    await pg.T(() => press(15)); await sleep(100);
    assert(await pg.T(() => document.querySelector('.padfocus')?.dataset.lv === '3'), 'destra non passa al livello dopo');
    await pg.T(() => press(1)); await sleep(150);
    assert(await pg.T(() => !__T.game.debug.isOpen() && __T.state === 'menu'), 'B non chiude');
    await at('#debugbtn'); await pg.T(() => press(0)); await sleep(150); await at('#debugstart'); await pg.T(() => press(0));
    await pg.until(() => __T.game.armed && __T.P.weapon.tier('primary').steps === 2);
  },
};
