// Test — menu, gamepad, richieste, campioni, profilo salvato
const fs = require('fs'), path = require('path');
const {assert, play, sleep, ROOT} = require('../lib');
exports.opts = {'coin salvati da vecchie versioni azzerati al caricamento': {coins: 100}, 'gamepad: menu, liste, favor, movimento, rumble': {pad: true}};

exports.tests = {
  async 'avvio: menu e Start'(pg) {
    await pg.mouse.click(450, 225);                     // salta l'intro
    await pg.until(() => document.getElementById('menu').classList.contains('show'));
    await pg.click('#start');
    await pg.until(() => __T.state === 'play');
  },
  async 'coin salvati da vecchie versioni azzerati al caricamento'(pg) {
    assert(await pg.T(() => __T.coins) === 0 && await pg.T(() => localStorage.getItem('ritual.coins')) === null, 'coin salvati non azzerati');
  },
  async 'gamepad: menu, liste, favor, movimento, rumble'(pg) {
    await pg.T(() => press(0)); await sleep(300);             // salta l'intro
    await pg.until(() => document.getElementById('menu').classList.contains('show'));
    await pg.T(() => press(13));                             // giù → riga sotto Start (Champions / Requests)
    const fid = await pg.T(() => document.querySelector('.padfocus')?.id);
    assert(fid === 'champbtn' || fid === 'reqbtn', 'focus non sulla riga sotto: ' + fid);
    const pid = fid === 'champbtn' ? 'champ' : 'req';
    await pg.T(() => press(0)); await sleep(200);
    assert(await pg.T(id => !document.getElementById(id).hidden, pid), 'lista non aperta');
    await pg.T(() => press(1)); await sleep(200);
    assert(await pg.T(id => document.getElementById(id).hidden, pid), 'B non chiude');
    await pg.T(() => press(12)); await pg.T(() => press(0));  // su → Start Ritual, A
    await pg.until(() => __T.state === 'play');
    assert(await pg.T(() => document.body.classList.contains('padmode')), 'controlli touch non nascosti');
    const x0 = await pg.T(() => __T.P.pos.x);
    await pg.T(() => { __gp.axes[0] = 1; }); await sleep(600); await pg.T(() => { __gp.axes[0] = 0; });
    assert(await pg.T(() => __T.P.pos.x) - x0 > 0.5, 'lo stick non muove');
    await pg.T(() => { __T.game.favors.pool = ['ice', 'wrath'].map(id => __T.game.favors.get(id)); __T.game.favors.get('ice').level = 5; __T.openFavor(); }); await sleep(200);   // Ice, Wrath
    await pg.T(() => press(15)); await pg.T(() => press(0)); await sleep(200);
    assert(await pg.T(() => !__T.favorOpen && __T.P.has('wrath')), 'scelta favor da gamepad fallita');
    await pg.T(() => { __T.P.statuses.remove('wrath'); __T.P.shieldHp = 0; __T.P.inv = 0; __T.hurtPlayer(1, 0); });
    assert(await pg.T(() => (window.__fx || []).length) > 0, 'nessun rumble');
  },
  async 'richieste e campioni: regole dalla tabella, conti per partita o di sempre, chi ha spinto giu il nemico, annuncio una volta sola'(pg) {
    await play(pg, true);
    const r = await pg.evaluate(async () => {
      const {Progress} = await import('/src/progression/Progress.js'), {readProfile} = await import('/src/core/save.js');
      const {Hit, resolveHit} = await import('/src/combat/Hit.js'), {getWeapon} = await import('/src/data/weapons.js');
      const g = __T.game, P = __T.P, out = {bad: 0}, save = readProfile(null).profile, ev = [];
      g.waves.phase = 'pause'; g.waves.t = 1e9; P.inv = 1e9;
      const REQ = [
        {id: 'off', on: 'enemyFell', goal: 2, when: ({by}) => by && by.weapon === 'hammer' && by.move === 'secondary'},
        {id: 'row', on: 'enemyKilled', goal: 3, perRun: true, reset: 'playerDamaged'},
        {id: 'far', on: 'waveStart', goal: 5, best: true, value: d => d.wave, when: (d, run) => run.weapon === 'hammer'},
        {id: 'kills', on: 'runEnd', goal: 10, value: r => r.kills},
        {id: 'burned', on: 'enemyKilled', goal: 1, when: ({by}) => by && by.element === 'fire'},
        {id: 'soon'}];
      const pr = new Progress(REQ, [{id: 'c1', boss: 'fighter'}, {id: 'c2'}], save), n = () => REQ.map(q => pr.n(q)).join();
      const offs = [g.events.on('requestDone', ({request}) => { if (REQ.includes(request)) ev.push(request.id); }), g.events.on('championDefeated', d => ev.push(d.champion.id + d.first))];
      const foe = (x, z) => { __T.spawnEnemyAt('fighter', x, z); const e = __T.enemies.filter(e => e.active).pop(); e.stun = 0; return e; };
      const clear = () => { for (const e of __T.enemies) { e.active = false; e.m.g.visible = false; } };
      __T.arm('hammer'); g.waves.phase = 'pause'; g.waves.t = 1e9; const W = P.weapon, spin = W.attacks.secondary, stomp = W.attacks.primary;
      // giu con il giro: conta; giu con il colpo a terra o da solo: no; bruciato mentre scivola: il merito resta al giro
      let e = foe(0, 5); e.shove(0, 1, 1, spin); e.onFall(); out.a = n();
      g.events.emit('playerDamaged', {dmg: 0}); out.reset = n();
      e = foe(0, 5); e.shove(0, 1, 1, spin); e.shove(0, 1, 1, stomp); e.onFall(); e = foe(0, 5); e.onFall(); out.b = n();
      e = foe(0, 5); e.hp = 9; e.shove(0, 1, 1, spin); resolveHit(new Hit(null, e, 0, 0, {kb: 0, element: 'fire', unblockable: true})); e.onFall(); out.c = n();
      e = foe(0, 5); e.hp = 1; resolveHit(new Hit(null, e, 0, 0, {kb: 0, element: 'fire', unblockable: true})); out.d = n();
      // il migliore, non la somma; solo con l arma giusta
      g.events.emit('waveStart', {wave: 4, id: null}); g.events.emit('waveStart', {wave: 3, id: null}); out.e = n();
      // fine partita e nuova partita: i conti di sempre restano, quelli della partita no
      const run = {cause: 'fell', by: null, level: 2, wave: 4, kills: 6, time: 50}; g.events.emit('runEnd', run); g.events.emit('runStart'); out.f = n();
      g.events.emit('runEnd', {...run, wave: 3, kills: 5}); g.events.emit('runEnd', run); out.g = n();
      g.events.emit('bossDefeated', {enemy: {type: 'fighter'}}); g.events.emit('bossDefeated', {enemy: {type: 'fighter'}}); g.events.emit('bossDefeated', {enemy: {type: 'slime'}});
      out.champ = [pr.defeated('c1'), pr.defeated('c2')].join(); out.ev = ev.join(); out.stats = save.stats; out.saved = save.requests;
      pr.dispose(); offs.forEach(f => f()); clear();
      for (const bad of [[{id: 'x', on: 'enemyKiled', goal: 1}], [{id: 'x', on: 'enemyKilled'}], [{id: 'x'}, {id: 'x'}]]) try { new Progress(bad, [], save); } catch (_) { out.bad++; }
      return out;
    });
    assert(r.a === '1,1,0,0,0,0' && r.b === '1,2,0,0,0,0', 'cadute: ' + JSON.stringify(r));
    assert(r.reset === '1,0,0,0,0,0', 'azzeramento: ' + JSON.stringify(r));
    assert(r.c === '2,3,0,0,0,0' && r.d === '2,3,0,0,1,0' && r.e === '2,3,4,0,1,0', 'conti: ' + JSON.stringify(r));
    assert(r.f === '2,3,4,6,1,0' && r.g === '2,3,4,10,1,0', 'tra le partite: ' + JSON.stringify(r));
    assert(r.ev === 'row,off,burned,kills,c1true,c1false' && r.champ === '2,0', 'annunci: ' + JSON.stringify(r));
    assert(r.stats.runs === 3 && r.stats.kills === 17 && r.stats.bestWave === 4 && !r.saved.soon && r.saved.off.done, 'salvati: ' + JSON.stringify(r));
    assert(r.bad === 3, 'righe sbagliate accettate: ' + r.bad);
  },
  async 'profilo salvato: resta dopo aver ricaricato, versioni e dati rovinati, schede del menu, eventi tutti dichiarati'(pg) {
    await play(pg, true);
    const a = await pg.evaluate(async () => {
      const S = await import('/src/core/save.js'), {EVENTS} = await import('/src/core/events.js'), out = {};
      const M = [p => ({...p, requests: {old: {n: 1}}}), p => ({...p, stats: {...p.stats, runs: 7}})];
      const m = S.readProfile('{"v":1,"stats":{"kills":4}}', 3, M); out.mig = [m.state, m.profile.v, m.profile.stats.runs, m.profile.stats.kills, m.profile.stats.bestWave, m.profile.requests.old.n].join();
      out.st = [null, '{rotto', '[]', '{"v":99,"extra":1}', '{"v":1,"requests":[]}'].map(t => S.readProfile(t).state).join();
      out.empty = localStorage.getItem('ritual.profile');   // finché non c è niente da salvare non si scrive
      const g = __T.game; g.progress.save.requests.ach2 = {n: 1, done: true}; g.progress.save.champions.boss3 = 1;
      __T.P.pos.set(0, 0, 0); g.tAlive = 12; g.waves.wave = 6; const {gameOver} = await import('/src/game.js'); gameOver('You fell');
      out.saved = JSON.parse(localStorage.getItem('ritual.profile')); out.events = Object.keys(EVENTS);
      return out;
    });
    assert(a.mig === 'ok,3,7,4,0,1' && a.st === 'new,broken,broken,future,ok', 'lettura: ' + JSON.stringify(a));
    assert(a.empty === null && a.saved.v === 1 && a.saved.stats.runs === 1 && a.saved.stats.bestWave === 6, 'fine partita: ' + JSON.stringify(a));
    const menu = async () => {
      await pg.reload(); await pg.until(() => window.__T); await pg.mouse.click(450, 225);
      await pg.until(() => document.getElementById('menu').classList.contains('show'));
      return pg.T(() => { const g = __T.game, o = {}; for (const [k, id] of [['requests', 'req'], ['champions', 'champ']]) { g[k].open(); o[id] = document.getElementById(id + 'count').textContent + ' ' + [...document.querySelectorAll('#' + id + 'list .lrow')].findIndex(r => r.classList.contains('on')); g[k].close(); } o.runs = g.progress.save.stats.runs; return o; });
    };
    const b = await menu();
    assert(b.req === '1/20 1' && b.champ === '1/8 2' && b.runs === 1, 'dopo il ricarico: ' + JSON.stringify(b));
    // salvataggio rovinato: il gioco parte da capo e il testo vecchio resta da parte
    await pg.T(() => localStorage.setItem('ritual.profile', '{rotto')); const c = await menu();
    assert(c.req === '0/20 -1' && await pg.T(() => localStorage.getItem('ritual.profile.broken')) === '{rotto', 'profilo rovinato: ' + JSON.stringify(c));
    // scritto da una versione più nuova: non si tocca
    await pg.T(() => localStorage.setItem('ritual.profile', '{"v":99,"extra":1}')); await menu();
    await pg.T(async () => { const S = await import('/src/core/save.js'); S.touch(); S.flush(); });
    assert(await pg.T(() => localStorage.getItem('ritual.profile')) === '{"v":99,"extra":1}', 'profilo più nuovo riscritto');
    // ogni evento annunciato nel codice è nell elenco di core/events.js
    const used = new Set();
    (function walk(d) { for (const f of fs.readdirSync(d, {withFileTypes: true})) { const p = path.join(d, f.name); if (f.isDirectory()) walk(p); else if (p.endsWith('.js')) for (const m of fs.readFileSync(p, 'utf8').matchAll(/events\.emit\('(\w+)'/g)) used.add(m[1]); } })(path.join(ROOT, 'src'));
    const miss = [...used].filter(e => !a.events.includes(e)), extra = a.events.filter(e => !used.has(e));
    assert(used.size > 30 && !miss.length && !extra.length, 'eventi non dichiarati: ' + miss + ' · dichiarati e mai annunciati: ' + extra);
  },
  async 'menu: Start Ritual, God\'s Champions e God\'s Requests'(pg) {
    await pg.mouse.click(450, 225);
    await pg.until(() => document.getElementById('menu').classList.contains('show'));
    assert(await pg.T(() => document.getElementById('start').textContent) === 'Start Ritual', 'menu');
    for (const [btn, id, n, name] of [['#champbtn', 'champ', 8, 'Boss 1'], ['#reqbtn', 'req', 20, 'Achievement 1']]) {
      await pg.click(btn);
      const r = await pg.T(id => ({open: !document.getElementById(id).hidden, rows: document.querySelectorAll('#' + id + 'list .lrow').length,
        first: document.querySelector('#' + id + 'list .lrow b').textContent, count: document.getElementById(id + 'count').textContent,
        scroll: document.getElementById(id + 'list').scrollHeight > document.getElementById(id + 'list').clientHeight}), id);
      assert(r.open && r.rows === n && r.first === name && r.count === '0/' + n && r.scroll, btn + ': ' + JSON.stringify(r));
      await pg.click('#' + id + 'back');
      assert(await pg.T(id => document.getElementById(id).hidden, id), btn + ': Back non chiude');
    }
    await pg.click('#start');
    await pg.until(() => __T.state === 'play');
  },
};
