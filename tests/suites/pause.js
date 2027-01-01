// Test — pausa: icona in alto a sinistra, tutto fermo, un solo pulsante Resume; tastiera e gamepad
const {assert, play, sleep} = require('../lib');
exports.opts = {'pausa dal gamepad: Start apre, Start, A e B riprendono senza attaccare': {pad: true}};
const paused = pg => pg.T(() => __T.game.pause.isOpen);
// ciò che in pausa non deve cambiare
const snap = pg => pg.T(() => JSON.stringify([__T.game.tAlive, __T.game.waves.t, __T.P.pos.toArray(), __T.P.atkT, __T.enemies.filter(e => e.active).map(e => [e.pos.toArray(), e.t, e.m.body.rotation.x, e.m.legL?.rotation.x])]));

exports.tests = {
  async 'pausa: l icona ferma tutto, Resume al centro fa ripartire'(pg) {
    assert(await pg.T(() => !document.getElementById('pausebtn').offsetParent), 'icona visibile nel menu');
    await play(pg);
    await pg.T(() => { __T.P.inv = 1e9; __T.spawnEnemyAt('fighter', 6, 4); __T.spawnEnemyAt('archer', -6, 0); }); await sleep(400);
    const ico = await pg.locator('#pausebtn').boundingBox();
    assert(ico.x < 40 && ico.y < 40 && ico.width >= 44, 'icona in alto a sinistra: ' + JSON.stringify(ico));
    await pg.click('#pausebtn'); assert(await paused(pg), 'non in pausa');
    await sleep(100); const a = await snap(pg); await sleep(500);
    await pg.keyboard.press('Space'); await pg.keyboard.press('KeyK'); await pg.mouse.click(700, 100); await pg.keyboard.down('KeyD'); await sleep(300); await pg.keyboard.up('KeyD');
    assert(await snap(pg) === a, 'in pausa qualcosa si muove');
    assert(await pg.T(() => [...document.querySelectorAll('#pause button')].length) === 1, 'un solo pulsante');
    const b = await pg.locator('#resume').boundingBox();
    assert(Math.abs(b.x + b.width / 2 - 450) < 2 && Math.abs(b.y + b.height / 2 - 225) < 2, 'Resume non al centro: ' + JSON.stringify(b));
    await pg.click('#resume'); assert(!await paused(pg) && await pg.T(() => document.getElementById('pause').hidden), 'non riparte');
    await sleep(300); assert(await snap(pg) !== a, 'dopo Resume resta fermo');
    assert(await pg.T(() => __T.P.atkT < 0 && __T.game.atkBuf <= 0), 'i comandi dati in pausa sono partiti dopo');
  },
  async 'pausa col secondo dito, mentre il primo tiene lo stick'(pg) {
    await play(pg, true);
    const cdp = await pg.context().newCDPSession(pg), touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', {type, touchPoints: pts.map(([x, y, id]) => ({x, y, id}))});
    await touch('touchStart', [[150, 300, 1]]); await touch('touchMove', [[200, 300, 1]]);
    await pg.until(() => __T.game.input.move().x > 0.5);
    await touch('touchStart', [[200, 300, 1], [35, 30, 2]]);
    assert(await paused(pg), 'il secondo dito non mette in pausa');
    assert(await pg.T(() => __T.game.input.move().x === 0), 'stick ancora premuto in pausa');
    await touch('touchEnd', []);
    await touch('touchStart', [[450, 225, 3]]); await touch('touchEnd', []); await pg.until(() => !__T.game.pause.isOpen);
  },
  async 'pausa da tastiera, solo a partita in corso'(pg) {
    await pg.keyboard.press('Escape'); assert(!await paused(pg), 'pausa nel menu');
    await play(pg, true);
    await pg.keyboard.press('Escape'); assert(await paused(pg), 'Esc non apre'); await pg.keyboard.press('Escape'); assert(!await paused(pg), 'Esc non chiude');
    await pg.keyboard.press('KeyP'); assert(await paused(pg), 'P non apre'); await pg.keyboard.press('KeyP');
    // l'icona non resta a fuoco: Spazio attacca e non riapre la pausa
    await pg.click('#pausebtn'); await pg.click('#resume'); await pg.keyboard.press('Space');
    await pg.until(() => __T.P.atkT >= 0); assert(!await paused(pg), 'Spazio ha riaperto la pausa');
    await pg.T(() => __T.openFavor()); await pg.keyboard.press('Escape');
    assert(!await paused(pg) && await pg.T(() => __T.favorOpen), 'pausa sopra la scelta dei favor');
  },
  async 'pausa automatica quando si esce dall app, solo a partita in corso'(pg) {
    const leave = () => pg.T(() => {   // esce dall'app e ci torna
      for (const h of [true, false]) { Object.defineProperty(document, 'hidden', {value: h, configurable: true}); document.dispatchEvent(new Event('visibilitychange')); }
    });
    await leave(); assert(!await paused(pg), 'pausa nel menu');
    await play(pg, true);
    await leave(); assert(await paused(pg), 'al ritorno il gioco non e in pausa');
    await leave(); assert(await paused(pg), 'uscire di nuovo ha tolto la pausa');
    await pg.click('#resume'); assert(!await paused(pg), 'Resume non riprende');
    await pg.T(() => __T.openFavor()); await leave(); assert(!await paused(pg), 'pausa sopra la scelta dei favor');
  },
  async 'pausa dal gamepad: Start apre, Start, A e B riprendono senza attaccare'(pg) {
    await play(pg, true);
    for (const i of [9, 0, 1]) {
      await pg.T(() => press(9)); assert(await paused(pg), 'Start non apre');
      assert(await pg.T(() => document.querySelector('.padfocus')?.id) === 'resume', 'Resume non a fuoco');
      await pg.T(i => press(i), i); assert(!await paused(pg), 'il tasto ' + i + ' non riprende');
      await sleep(250); assert(await pg.T(() => __T.P.atkT < 0), 'il tasto ' + i + ' ha anche attaccato');
    }
  },
};
