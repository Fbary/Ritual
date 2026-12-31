// Test — struttura: moduli, stati, danno, tabelle, eventi
const fs = require('fs'), path = require('path');
const {assert, play, ROOT} = require('../lib');

exports.tests = {
  async 'architettura: nessun ciclo di import tra i moduli di src'() {
    // grafo degli import statici relativi, poi ricerca di un ciclo (DFS a tre colori): ogni modulo dipende solo da quelli più in basso
    const files = [], walk = d => { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) walk(p); else if (p.endsWith('.js')) files.push(p); } };
    walk(path.join(ROOT, 'src'));
    const deps = new Map(files.map(f => [f, [...fs.readFileSync(f, 'utf8').matchAll(/^import\s+(?:[^'"]*?from\s+)?['"](\.[^'"]+)['"]/gm)].map(m => path.resolve(path.dirname(f), m[1]))]));
    const color = new Map(), stack = [];
    const visit = f => {
      color.set(f, 1); stack.push(f);
      for (const d of deps.get(f) || []) {
        if (!deps.has(d)) continue;
        if (color.get(d) === 1) return stack.slice(stack.indexOf(d)).concat(d);
        if (!color.get(d)) { const c = visit(d); if (c) return c; }
      }
      color.set(f, 2); stack.pop(); return null;
    };
    for (const f of files) if (!color.get(f)) { const c = visit(f); assert(!c, 'ciclo: ' + (c || []).map(x => path.relative(ROOT, x)).join(' -> ')); }
  },
  async 'danno: ogni colpo passa da resolveHit con danno, stordimento ed elemento; fuoco letale in carbone; archetipi e modificatori'(pg) {
    await play(pg, true);
    const r = await pg.evaluate(async () => {
      const {Hit, resolveHit, addHitMod} = await import('/src/combat/Hit.js'), {elementLevel} = await import('/src/combat/elements.js');
      const {burn} = await import('/src/combat/status/Burning.js'), {charge} = await import('/src/combat/status/Thunder.js');
      const P = __T.P, out = {};
      const at = (type, x, z) => { __T.spawnEnemyAt(type, x, z); const e = __T.enemies.find(e => e.active && e.st === 'ground' && e.pos.x === x && e.pos.z === z); e.ai = 'idle'; return e; };
      const seen = []; const off = addHitMod(h => seen.push(h.element));
      // danno e stordimento di base
      let d = at('fighter', 4, 0); d.hp = 6;
      resolveHit(new Hit(P, d, 1, 0, {dmg: 2})); out.base = {hp: d.hp, stun: d.stun};
      // la statistica dmg di chi colpisce
      P.stats.add('test', [{stat: 'dmg', add: 1}]); d.stun = 0; resolveHit(new Hit(P, d, 1, 0)); P.stats.remove('test'); out.stat = d.hp;
      // archetipo: stordimento e spinta subita propri
      d.arch.stun = 0.9; d.arch.kbTaken = 0.5; d.hp = 9; d.vel.set(0, 0, 0);
      resolveHit(new Hit(P, d, 1, 0)); out.arch = {stun: d.stun, v: +d.vel.x.toFixed(3)}; delete d.arch.stun; delete d.arch.kbTaken;
      resolveHit(new Hit(P, d, 1, 0)); out.archDef = {stun: d.stun};
      // modificatore di colpo: +1 danno
      const off2 = addHitMod(h => { if (h.target === d) h.dmg += 1; }); d.hp = 9; resolveHit(new Hit(P, d, 1, 0)); off2(); out.mod = d.hp;
      // fuoco letale: carbone, senza sangue
      d.hp = 1; resolveHit(new Hit(null, d, 0, 0, {element: 'fire', kb: 0, unblockable: true})); out.fire = {charred: d.charred, st: d.st};
      // colpi dei nemici: il danno dell'archetipo arriva ai cuori
      const f = at('fighter', -4, 0); f.stats.setBase('dmg', 2); __T.hp = 3; P.inv = 0; P.shieldHp = 0;
      resolveHit(new Hit(f, P, -1, 0, {unblockable: true})); out.player = __T.hp; f.stats.setBase('dmg', 1); __T.hp = 3;
      // livello degli elementi = livello del favor
      __T.game.favors.get('flame').level = 3; out.lv = elementLevel('fire'); __T.game.favors.get('flame').level = 0;
      // forma del corpo per gli effetti
      out.body = [at('slime', 0, 6).body.top, f.body.top];
      // bruciatura ed esplosione del tuono: anche loro passano da resolveHit
      const b = at('fighter', 6, 6); b.hp = 9; burn(b);
      const c1 = at('fighter', -6, 6), c2 = at('fighter', -7, 6); c1.hp = c2.hp = 9; charge(c1);
      resolveHit(new Hit(P, c1, 1, 0));
      for (const t0 = __T.game.tAlive; __T.game.tAlive - t0 < 3.6;) await new Promise(r => setTimeout(r, 50));   // tempo di gioco: a macchina carica scorre più piano
      off(); out.seen = seen; out.hp = [b.hp, c2.hp];
      return out;
    });
    assert(r.base.hp === 4 && Math.abs(r.base.stun - 0.45) < 1e-9, 'danno 2 e stordimento di base: ' + JSON.stringify(r));
    assert(r.stat === 2, 'statistica dmg: ' + JSON.stringify(r));
    assert(Math.abs(r.arch.stun - 0.9) < 1e-9 && Math.abs(r.arch.v - 8) < 0.01 && Math.abs(r.archDef.stun - 0.45) < 1e-9, 'archetipo: ' + JSON.stringify(r));
    assert(r.mod === 7, 'modificatore: ' + JSON.stringify(r));
    assert(r.fire.charred && r.fire.st === 'dead', 'fuoco letale: ' + JSON.stringify(r));
    assert(r.player === 1, 'danno del nemico ai cuori: ' + JSON.stringify(r));
    assert(r.lv === 3 && r.body[0] === 1.35 && r.body[1] === 2.75, 'livello e forma: ' + JSON.stringify(r));
    assert(r.seen.includes('fire') && r.seen.includes('lightning') && r.hp[0] === 8 && r.hp[1] === 8, 'bruciatura e tuono da resolveHit: ' + JSON.stringify(r));
  },
  async 'livelli delle armi: i favor scrivono il livello per mossa (primaria / secondaria), le mosse lo leggono'(pg) {
    await play(pg, true);
    const r = await pg.evaluate(async () => {
      const {getWeapon} = await import('/src/data/weapons.js'), P = __T.P, fav = id => __T.game.favors.get(id), out = {};
      for (const [w, pri, sec, fp, fs] of [['sword', 'lv', 'bashLv', 'sword', 'pommel'], ['spear', 'lv', 'javLv', 'spear', 'javelin'], ['hammer', 'lv', 'spinLv', 'hammer', 'spin']]) {
        const W = getWeapon(w, P);
        fav(fp).level = 2; fav(fp).apply(); fav(fs).level = 1; fav(fs).apply();
        out[w] = [W.level('primary'), W.level('secondary'), W[pri], W[sec]];
        fav(fp).reset(); fav(fs).reset(); out[w].push(W.level('primary'), W.level('secondary'));
      }
      try { getWeapon('sword', P).setLevel('tertiary', 1); out.err = false; } catch (e) { out.err = true; }
      return out;
    });
    for (const w of ['sword', 'spear', 'hammer']) assert(r[w].join() === '2,1,2,1,0,0', w + ': ' + JSON.stringify(r));
    assert(r.err, 'mossa sconosciuta: deve dare errore');
  },
  async 'livelli delle armi: ogni livello e una riga di tabella con scheda e valori'(pg) {
    await play(pg, true);
    const r = await pg.evaluate(async () => {
      const {WEAPON_LEVELS, tiersOf} = await import('/src/data/weaponLevels.js'), {FAVORS} = await import('/src/data/favors.js');
      const {getWeapon} = await import('/src/data/weapons.js'), P = __T.P, out = {bad: [], n: 0};
      for (const f of FAVORS.filter(f => f.move)) {   // una riga per livello del favor, con la sua scheda
        const {levels} = WEAPON_LEVELS[f.weapon][f.move], F = __T.game.favors.get(f.id); out.n++;
        if (levels.length !== f.max) out.bad.push(f.id + ' max');
        levels.forEach((l, i) => { F.level = i; const c = F.card(); if (c.name !== l.name || c.desc !== l.desc || !l.name || !l.desc) out.bad.push(f.id + ' ' + i); });
        F.level = 0;
      }
      const T = tiersOf('sword', 'primary');
      out.steps = T.map(t => t.steps).join(); out.keep = T[5].slash.range === T[1].slash.range && T[5].slash.arc > 1 && T[0].slash.range === 1;   // i livelli si sommano, la base non cambia
      out.waves = tiersOf('hammer', 'primary').map(t => t.waves.length).join(); out.spins = tiersOf('hammer', 'secondary').map(t => t.spins).join();
      const W = getWeapon('spear', P); W.setLevel('secondary', 2); out.jav = [W.tier('secondary').stun > 0, W.tier('secondary').pierce, W.tier('secondary').burst].join();
      try { W.setLevel('secondary', 4); out.err = false; } catch (e) { out.err = W.level('secondary') === 2; }
      W.setLevel('secondary', 0);
      return out;
    });
    assert(r.n === 6 && !r.bad.length, 'schede: ' + JSON.stringify(r));
    assert(r.steps === '1,1,2,2,3,3' && r.keep && r.waves === '0,0,1,1,2,2' && r.spins === '1,1,2,3', 'valori: ' + JSON.stringify(r));
    assert(r.jav === 'true,true,false' && r.err, 'livelli: ' + JSON.stringify(r));
  },
  async 'mosse a fasi: ogni mossa dichiara le sue fasi, tutte raggiungibili; combo a stati; interrotto lo scatto si ferma'(pg) {
    await play(pg, true);
    const r = await pg.evaluate(async () => {
      const {getWeapon} = await import('/src/data/weapons.js'), {StateMachine} = await import('/src/core/StateMachine.js');
      const P = __T.P, g = __T.game, out = {bad: [], seq: {}};
      const {Attack} = await import('/src/weapons/Attack.js');
      for (const id of ['sword', 'spear', 'hammer']) for (const a of new Set(Object.values(getWeapon(id, P).attacks))) {
        const S = a.constructor.PHASES;
        if (S === Attack.PHASES) out.bad.push(a.kind + ' senza fasi');
        if (Object.prototype.hasOwnProperty.call(a.constructor.prototype, 'step')) out.bad.push(a.kind + ' con un passo proprio');
        const seen = new Set([a.first]);
        for (let k = 0; k < 9; k++) for (const n of [...seen]) for (const to of [S[n].then, S[n].stop]) if (to) { if (!S[to]) out.bad.push(a.kind + ' -> ' + to); else seen.add(to); }
        for (const n in S) { if (S[n].until != null && !S[n].then) out.bad.push(a.kind + '.' + n + ' finisce nel nulla'); if (!seen.has(n) && n !== 'recover') out.bad.push(a.kind + '.' + n + ' irraggiungibile'); }
      }
      // un fotogramma lungo attraversa più fasi senza saltarne nessuna
      const o = {s: 'a', log: []}, m = new StateMachine(o, {a: {until: 1, then: 'b'}, b: {until: x => 2, then: 'c', enter: x => x.log.push('b')}, c: {enter: x => x.log.push('c')}}, {key: 's'});
      m.advance(0.5); o.log.push(o.s); m.advance(5); out.adv = o.log.join() + o.s;
      // spada al massimo: stati della combo passo per passo, poi il colpo d elsa interrotto in pieno scatto
      const W = P.weapon; W.setLevel('primary', 5); W.setLevel('secondary', 3);
      const F = 1 / 60, run = n => { const s = []; for (let i = 0; i < n; i++) { if (P.atkT >= 0) P.attackStep(F); W.update(P, F); const k = P.attacking ? P.attack.phase : W.chain; if (s[s.length - 1] !== k) s.push(k); } return s.join('>'); };
      W.reset(P); P.atkT = -1; P.stun = 0; P.pos.set(0, 0, 0);
      P.startAttack('primary'); out.kind = P.attack.kind; out.early = W.chainOpen(P); out.seq.slash = run(24); out.open = [W.chain, W.chainOpen(P)].join();
      P.startAttack('primary'); out.kind += ',' + P.attack.kind; run(4); P.interruptAttack(); out.cut = [W.chain, W.chainOpen(P)].join(); run(1); out.off = W.chain;
      P.startAttack('secondary'); run(7); out.dash = [P.attack.phase, P.attackDriving].join(); P.stopAttackMotion(); out.stopped = [P.attack.phase, P.attackDriving].join(); out.alive = P.attacking;
      W.reset(P); P.atkT = -1; W.setLevel('primary', 0); W.setLevel('secondary', 0);
      return out;
    });
    assert(!r.bad.length, 'fasi: ' + r.bad.join(' · '));
    assert(r.adv === 'a,b,cc', 'advance: ' + r.adv);
    assert(r.kind === 'slash,backslash' && !r.early && r.open === 'grace,true' && r.cut === 'broken,false' && r.off === 'off', 'combo: ' + JSON.stringify(r));
    assert(r.seq.slash === 'windup>cut>through>recover>grace', 'fendente: ' + r.seq.slash);
    assert(r.dash === 'dash,true' && r.stopped === 'recover,false' && r.alive, 'colpo d elsa interrotto: ' + JSON.stringify(r));
  },
  async 'setup per i boss: taglia per archetipo (modello, collisioni, colpi), fasi della vita, eventi del boss, immunita, archetipi fuori dalle ondate casuali, ondate speciali'(pg) {
    await play(pg, true);
    const r = await pg.evaluate(async () => {
      const {ARCHETYPES} = await import('/src/data/archetypes.js'), {inArc} = await import('/src/combat.js');
      const {WaveDirector} = await import('/src/progression/WaveDirector.js'), {WAVES, RANDOM_WAVE} = await import('/src/data/waves.js');
      const {Hit, resolveHit} = await import('/src/combat/Hit.js');
      const P = __T.P, out = {}, ev = [];
      for (const n of ['bossStart', 'bossDefeated', 'enemyPhase', 'waveStart']) __T.game.events.on(n, d => ev.push([n, d.phase ?? d.id ?? d.enemy?.type ?? null]));
      const at = (type, x, z) => { __T.spawnEnemyAt(type, x, z); const e = __T.enemies.find(e => e.active && e.st === 'ground' && e.pos.x === x && e.pos.z === z); return e; };
      // valori di sempre per chi non dichiara niente
      const f = at('fighter', -6, 0); out.normal = [f.size, f.radius, f.reach, P.reach];
      // un archetipo grande, boss, a fasi, immune al ghiaccio, mai nelle ondate casuali
      Object.assign(ARCHETYPES.knight, {scale: 2, boss: true, phases: [0.5, 0.25], immune: ['frozen'], wave: false});
      const k = at('knight', 6, 0); k.ai = 'idle';
      await new Promise(r => setTimeout(r, 500));
      out.big = [k.size, k.radius, +k.reach.toFixed(3), +k.m.g.scale.x.toFixed(3)];
      // colpi: un arco che arriva a 2.5 m tocca il grande a 3 m, non uno normale
      P.pos.set(0, 0, 0); P.yaw = Math.PI / 2; k.pos.set(3, 0, 0); f.pos.set(0, 0, 3); P.yaw = Math.PI / 2;
      out.arc = [inArc(P, k, 2.5, 0.5), (() => { P.yaw = 0; return inArc(P, f, 2.5, 0.5); })()];
      // collisioni: due corpi si separano fino alla somma dei raggi
      f.pos.set(6, 0, 1.2); k.pos.set(6, 0, 0); f.ai = k.ai = 'idle'; f.vel.set(0, 0, 0); k.vel.set(0, 0, 0);
      await new Promise(r => setTimeout(r, 300));
      out.gap = +Math.hypot(f.pos.x - k.pos.x, f.pos.z - k.pos.z).toFixed(2);
      // fasi: vita 8, colpi da 3
      k.hp = k.maxHp = 8;
      for (let i = 0; i < 2; i++) resolveHit(new Hit(P, k, 1, 0, {dmg: 3, unblockable: true}));
      out.phase = [k.phase, +k.hpFrac.toFixed(3)];
      out.immune = __T.game.waves && k.statuses.add(new __T.Frozen()) === null;
      resolveHit(new Hit(P, k, 1, 0, {dmg: 9, unblockable: true}));
      // ondate
      const W = new WaveDirector(WAVES, RANDOM_WAVE, [{at: 2, id: 'test', banner: 'Test', spawns: ['knight'], max: 1, delay: [0, 0], reinforce: [0, 0]}, {every: 7, id: 'seven', spawns: ['fighter'], max: 1, delay: [0, 0], reinforce: [0, 0]}]);
      out.waves = [W.def(1) === WAVES[0], W.def(2).id, W.def(14).id, W.def(9).id ?? null, W.randomSpawns(300).includes('knight')];
      __T.game.waves.special = [{at: 1, id: 'test', banner: 'Test', spawns: [], max: 1, delay: [0, 0], reinforce: [0, 0]}]; __T.game.waves.start();
      out.ev = ev;
      return out;
    });
    assert(r.normal.join() === '1,0.75,0,0', 'valori di base: ' + JSON.stringify(r));
    assert(r.big.join() === '2,1.5,0.75,2.7', 'taglia: ' + JSON.stringify(r));
    assert(r.arc[0] && !r.arc[1], 'portata dei colpi: ' + JSON.stringify(r));
    assert(r.gap >= 2.2, 'collisioni: ' + JSON.stringify(r));
    assert(r.phase.join() === '2,0.25' && r.immune, 'fasi e immunita: ' + JSON.stringify(r));
    assert(r.waves.join() === 'true,test,seven,,false', 'ondate: ' + JSON.stringify(r));
    const evs = r.ev.map(e => e.join(':')).join();
    assert(evs === 'bossStart:knight,enemyPhase:1,enemyPhase:2,bossDefeated:knight,waveStart:test', 'eventi: ' + evs);
  },
  async 'macchina a stati: ingresso e uscita, durata e stato seguente, stato sconosciuto rifiutato; il Fighter fa il suo giro e i colpi esterni passano da go'(pg) {
    await play(pg, true);
    const r = await pg.evaluate(async () => {
      const {StateMachine} = await import('/src/core/StateMachine.js');
      const log = [], o = {s: null, t: 0};
      const sm = new StateMachine(o, {
        a: {enter: (o, from) => log.push('in a<' + from), exit: (o, to) => log.push('out a>' + to), update: (o, dt) => (o.n = (o.n || 0) + 1) >= 2 ? 'b' : null},
        b: {t: 0.5, then: 'a', enter: () => log.push('in b')},
      }, {key: 's', timer: 't', name: 'prova'});
      sm.go('a'); sm.update(0.1); sm.update(0.1); const t0 = o.t;
      o.t -= 0.6; sm.update(0.1);
      let err = ''; try { sm.go('zzz'); } catch (e) { err = e.message; }
      // Fighter: il giro completo, guardato fotogramma per fotogramma
      const P = __T.P; P.pos.set(0, 0, 0); P.inv = 99; __T.game.hp = 99;
      __T.spawnEnemyAt('fighter', 3, 0);
      const f = __T.enemies.find(e => e.active && e.type === 'fighter');
      const seen = [f.ai];
      for (let i = 0; i < 600 && seen.length < 7; i++) { await new Promise(r => requestAnimationFrame(r)); if (seen.at(-1) !== f.ai) seen.push(f.ai); P.pos.set(0, 0, 0); }
      let ferr = ''; try { f.go('volare'); } catch (e) { ferr = e.message; }
      f.go('windup'); const wt = f.aiT;
      return {log, s: o.s, t0, err, seen, ferr, wt};
    });
    assert(r.log.join() === 'in a<null,out a>b,in b,in a<b' && r.s === 'a' && r.t0 === 0.5, 'giro della macchina: ' + JSON.stringify(r));
    assert(/prova.*zzz/.test(r.err) && /fighter.*volare/.test(r.ferr), 'stato sconosciuto: ' + JSON.stringify(r));
    assert(r.seen.slice(0, 6).join() === 'spawn,approach,windup,attack,recover,retreat', 'giro del Fighter: ' + JSON.stringify(r));
    assert(r.wt === 1, 'durata della guardia (F_WINDUP): ' + JSON.stringify(r));
  },
  async 'nemici a stati: ogni archetipo ha una tabella completa (idle, spawn, stato libero, stati seguenti esistenti) e rifiuta gli stati sconosciuti'(pg) {
    await play(pg, true);
    const r = await pg.evaluate(async () => {
      const {ARCHETYPES} = await import('/src/data/archetypes.js'), out = {};
      for (const type of Object.keys(ARCHETYPES)) {
        __T.spawnEnemyAt(type, 6, 0);
        const e = __T.enemies.find(e => e.active && e.type === type), S = e.constructor.STATES, bad = [];
        for (const n of ['idle', 'spawn', e.roamAi]) if (!S[n]) bad.push('manca ' + n);
        for (const [n, st] of Object.entries(S)) {
          if (st.then && !S[st.then]) bad.push(n + ' porta a ' + st.then);
          if (typeof st.update !== 'function') bad.push(n + ' senza update');
        }
        let err = ''; try { e.go('volare'); } catch (x) { err = x.message; }
        if (!err.includes(type)) bad.push('stato sconosciuto accettato');
        if (Object.hasOwn(e.constructor.prototype, 'step') && type !== 'slime') bad.push('step proprio');
        out[type] = bad;
      }
      return out;
    });
    assert(Object.keys(r).length >= 5 && Object.values(r).every(b => b.length === 0), 'tabelle: ' + JSON.stringify(r));
  },
  async 'regie a stati: ondate e mercante hanno fasi esistenti e rifiutano quelle sconosciute; il congedo vale solo a negozio aperto'(pg) {
    await play(pg, true);
    const r = await pg.T(() => {
      const out = {}, g = __T.game;
      for (const [n, o] of [['ondate', g.waves], ['mercante', g.merchant]]) {
        const S = o.sm.states, ph = o.phase; let err = '';
        try { o.go('volare'); } catch (e) { err = e.message; }
        out[n] = {then: Object.values(S).every(st => !st.then || S[st.then]), err: err.includes(n), same: o.phase === ph, list: Object.keys(S).join()};
      }
      g.merchant.leave(); out.off = g.merchant.phase;
      g.waves.begin(2); out.begin = [g.waves.phase, g.waves.t]; g.waves.reset(); out.reset = [g.waves.phase, g.waves.t, g.waves.wave];
      return out;
    });
    for (const n of ['ondate', 'mercante']) assert(r[n].then && r[n].err && r[n].same, n + ': ' + JSON.stringify(r));
    assert(r.ondate.list === 'idle,pause,spawning,fighting,merchant' && r.mercante.list === 'off,arrive,open,leave', 'fasi: ' + JSON.stringify(r));
    assert(r.off === 'off' && r.begin.join() === 'pause,2' && r.reset.join() === 'idle,0,1', 'cambi: ' + JSON.stringify(r));
  },
  async 'registro dei sistemi: ogni effetto si registra con la sua fase e il suo ordine, una nuova partita li ripulisce tutti'(pg) {
    await play(pg, true);
    const names = await pg.T(() => __T.systemNames());
    const of = ph => names.filter(n => n.startsWith(ph + ':')).map(n => n.slice(ph.length + 1)).join();
    assert(of('fx') === 'strikes,debris,blood,goo,heads,tops,shock,absorbs,energy,charge,hearts,pendingDrops,coins,shieldDrops,sparks,iceBits,frost,swingTrails,flames,flameStorm,char,bolts,thunderStorm', 'fx: ' + of('fx'));
    assert(of('projectiles') === 'arrows,orbs' && of('post') === 'bladeTrail,spearFx,hammerFx,dust' && of('ui') === 'omen,runes' && of('realtime') === 'deathBlood', 'fasi: ' + names.join());
    // un po' di effetti in scena (sangue, scintille, una freccia in volo), poi nuova partita: spariscono
    const k = await pg.evaluate(async () => {
      const {drops, emitBlood} = await import('/src/fx/blood.js'), {sparks, emitSparks} = await import('/src/fx/sparks.js'), {arrows} = await import('/src/entities/enemies/arrows.js');
      const live = () => ({drops: drops.filter(d => d.life > 0).length, sparks: sparks.filter(k => k.life > 0).length, arrows: arrows.filter(a => a.on).length});
      emitBlood(0, 1, 0, 1, 0, 20); emitSparks(0, 1, 0, 20);
      if (!arrows.length) arrows.push({on: false, g: new THREE.Group()});
      arrows[0].on = true;
      const before = live(); __T.startGame(); return {before, after: live()};
    });
    assert(k.before.drops >= 20 && k.before.sparks >= 20 && k.before.arrows >= 1, 'effetti in scena: ' + JSON.stringify(k));
    assert(k.after.drops === 0 && k.after.sparks === 0 && k.after.arrows === 0, 'nuova partita: ' + JSON.stringify(k));
  },
  async 'eventi della partita: runStart all inizio, runEnd con il riepilogo (ucciso da chi, tagliato, caduto, ondata, uccisioni, arma)'(pg) {
    await pg.T(() => { window.__runs = []; for (const n of ['runStart', 'runEnd', 'playerKilled']) __T.game.events.on(n, d => __runs.push([n, d || null])); });
    await play(pg, true);
    // ucciso dalla spada di un Fighter, dopo due uccisioni
    await pg.T(() => {
      const at = (x, z) => { __T.spawnEnemyAt('fighter', x, z); return __T.enemies.find(e => e.active && e.st === 'ground' && e.pos.x === x && e.pos.z === z); };
      for (const [x, z] of [[4, 0], [-4, 0]]) { const d = at(x, z); d.hp = 1; __T.hurtEnemy(d, 1, 0); }
      const f = at(1.5, 0); __T.hp = 1; __T.P.shieldHp = 0; __T.P.inv = 0;
      __T.resolveHit(new __T.Hit(f, __T.P, -1, 0));
    });
    await pg.until(() => __runs.some(r => r[0] === 'runEnd'), null, 30000);
    let r = await pg.T(() => __runs);
    assert(r[0][0] === 'runStart', 'prima runStart: ' + JSON.stringify(r));
    const k = r.find(x => x[0] === 'playerKilled')[1], e = r.find(x => x[0] === 'runEnd')[1];
    assert(k.by === 'fighter' && k.cut === true, 'playerKilled: ' + JSON.stringify(k));
    assert(e.cause === 'killed' && e.by === 'fighter' && e.cut && e.kills === 2 && e.wave >= 1 && e.level === 1 && e.weapon === 'sword' && e.time > 0, 'runEnd: ' + JSON.stringify(e));
    // nuova partita, caduta dal bordo senza arma: niente killer, arma nulla
    await pg.T(() => { __runs = []; __T.startGame(); });
    await pg.until(() => __T.state === 'play');
    await pg.T(() => __T.P.pos.set(__T.EDGE + 0.3, 0, 0));
    await pg.until(() => __runs.some(r => r[0] === 'runEnd'), null, 30000);
    r = await pg.T(() => __runs);
    const f = r.find(x => x[0] === 'runEnd')[1];
    assert(r[0][0] === 'runStart' && f.cause === 'fell' && f.by === null && f.kills === 0 && f.weapon === null, 'caduta: ' + JSON.stringify(r));
  },
};
