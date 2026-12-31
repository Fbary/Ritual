// Test — inizio partita, ondate, teschio e livello
const {assert, play} = require('../lib');

exports.tests = {
  async 'inizio: teschio carico, scelta dell\'arma, cinematica, poi la prima ondata'(pg) {
    await pg.T(() => __T.startGame());
    await pg.until(() => __T.state === 'play');
    const s0 = await pg.T(() => ({z: __T.P.pos.z, ch: __T.charged, sw: __T.P.m.sword.visible, armed: __T.game.armed, ph: __T.game.waves.phase,
      atk: getComputedStyle(document.getElementById('atk')).display}));
    assert(s0.z < -9 && s0.ch && !s0.sw && !s0.armed && s0.ph === 'idle' && s0.atk === 'none', 'start: ' + JSON.stringify(s0));
    await pg.T(() => { __T.P.pos.set(0, 0, 0); });
    await pg.until(() => __T.favorOpen);
    const c = await pg.T(() => ({n: document.querySelectorAll('#favcards .fcard').length, empty: document.querySelectorAll('#favcards .fcard.empty').length,
      t: document.getElementById('favtitle').textContent, lv: __T.pLevel}));
    assert(c.n === 3 && c.empty === 0 && /weapon/i.test(c.t) && c.lv === 1, 'scelta: ' + JSON.stringify(c));
    assert(await pg.T(() => __T.P.yaw === 0), 'il player deve essere rivolto alla camera');
    await pg.click('.fcard[data-id="sword"]');
    await pg.until(() => !__T.favorOpen && __T.game.arming.on);
    await pg.until(() => __T.game.armed, null, 20000);
    const s1 = await pg.T(() => ({sw: __T.P.m.sword.visible, ph: __T.game.waves.phase, atk: getComputedStyle(document.getElementById('atk')).display}));
    assert(s1.sw && s1.ph === 'pause' && s1.atk !== 'none', 'dopo la presa: ' + JSON.stringify(s1));
    await pg.until(() => __T.enemies.some(e => e.active), null, 30000);
  },
  async 'wave 1: fighter, fighter, slime (poi rinforzi: fighter, slime)'(pg) {
    await play(pg);
    await pg.until(() => __T.enemies.filter(e => e.active).length >= 3, null, 30000);
    const t = await pg.T(() => __T.enemies.filter(e => e.active).map(e => e.type).sort().join(','));
    assert(t === 'fighter,fighter,slime', 'composizione: ' + t);
  },
  async 'ondate: in campo al massimo max nemici, gli altri arrivano come rinforzi (fulmine) dentro la stessa ondata'(pg) {
    await play(pg);
    const W = () => pg.T(() => { const w = __T.game.waves; return {ph: w.phase, wave: w.wave, q: w.queue.length, n: __T.enemies.filter(e => e.active && e.st === 'ground').length}; });
    await pg.until(() => __T.enemies.filter(e => e.active && e.st === 'ground').length >= 3, null, 30000);
    await pg.T(() => { __T.P.inv = 999; });
    await pg.waitForTimeout(2500);
    let w = await W();
    assert(w.wave === 1 && w.ph === 'spawning' && w.n === 3 && w.q === 2, 'campo pieno: ' + JSON.stringify(w));
    const killAll = () => pg.T(() => { __T.P.inv = 999; for (const e of __T.enemies) if (e.active && e.st === 'ground') { e.hp = 1; __T.hurtEnemy(e, 0, 1); } });
    await killAll();
    w = await W();
    assert(w.wave === 1 && w.n === 0 && w.q === 2, 'dopo le uccisioni: ' + JSON.stringify(w));
    // rinforzi: arrivano dopo un attimo, sempre nell'ondata 1
    await pg.until(() => __T.game.waves.queue.length === 0, null, 15000);
    await pg.until(() => __T.enemies.filter(e => e.active && e.st === 'ground').length === 2, null, 15000);
    w = await W();
    const types = await pg.T(() => __T.enemies.filter(e => e.active && e.st === 'ground').map(e => e.type).sort().join(','));
    assert(w.wave === 1 && w.ph === 'fighting' && types === 'fighter,slime', 'rinforzi: ' + JSON.stringify(w) + ' ' + types);
    await killAll();
    await pg.until(() => __T.game.waves.wave === 2, null, 8000);
    // ondate casuali: un nemico in più a ogni ondata (fino al tetto), e più nemici in campo insieme ogni tot ondate
    const r = await pg.T(() => { const w = __T.game.waves, n = w.waves.length;
      return [1, 4, 30].map(k => { const d = w.def(n + k); return [d.spawns.length, d.max]; }); });
    assert(JSON.stringify(r) === '[[9,5],[12,6],[16,7]]', 'ondate casuali: ' + JSON.stringify(r));
    const pool = await pg.T(() => [...new Set(Array.from({length: 40}, () => __T.game.waves.def(99).spawns).flat())].sort().join(','));
    assert(pool === 'archer,fighter,knight,slime,sorcerer', 'pool delle ondate casuali: ' + pool);
  },
  async 'teschio: carica per archetipo'(pg) {
    await play(pg);
    await pg.T(() => { __T.startAbsorb(4, 0, false, false, 0.1); __T.startAbsorb(-4, 0, false, false, 0.3); });
    await pg.until(() => Math.abs(__T.skullCharge - 0.4) < 1e-6, null, 30000);
  },
  async 'teschio: la scia viola verso il teschio porta con sé scintille viola lungo il percorso, che poi si spengono'(pg) {
    await play(pg);
    await pg.T(async () => {
      const S = await import('/src/progression/skull-charge.js');
      window.__ps = {S, seen: new Map(), off: 0};
      __T.startAbsorb(10, 4, false, false, 0.1);
      const A = S.absorbs.find(a => a.on);
      const tick = () => {   // ogni fotogramma: le scintille nuove (vita appena ripartita) e la loro distanza dal tracciato
        for (const k of S.pathSparks) if (k.life > 0 && !__ps.seen.has(k) || (k.life > 0 && k.life > (__ps.seen.get(k) || {}).life)) {
          let d = 1e9; for (let i = 1; i < A.path.pts.length; i++) {
            const [ax, az] = A.path.pts[i - 1], [bx, bz] = A.path.pts[i], dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz || 1;
            const t = Math.max(0, Math.min(1, ((k.m.position.x - ax) * dx + (k.m.position.z - az) * dz) / L));
            d = Math.min(d, Math.hypot(k.m.position.x - ax - dx * t, k.m.position.z - az - dz * t));
          }
          const c = k.m.material.color, purple = c.b > c.g * 1.3 && c.r > c.g;
          __ps.seen.set(k, {life: k.life, d, purple, born: __ps.n = (__ps.n || 0) + 1});
          __ps.maxD = Math.max(__ps.maxD || 0, d); if (!purple) __ps.bad = true;
        } else if (k.life > 0) __ps.seen.get(k).life = k.life;
        if (A.on) requestAnimationFrame(tick); else __ps.done = true;
      };
      requestAnimationFrame(tick);
    });
    await pg.until(() => window.__ps.done, null, 30000);
    const r = await pg.T(() => ({n: __ps.n, maxD: __ps.maxD, bad: !!__ps.bad}));
    assert(r.n >= 15 && !r.bad && r.maxD < 0.6, 'scintille lungo il tracciato, viola: ' + JSON.stringify(r));
    await pg.until(() => window.__ps.S.pathSparks.every(k => k.life <= 0 && !k.m.visible), null, 10000);
  },
  async 'level up: teschio carico, tocco al centro, favor'(pg) {
    await play(pg);
    await pg.T(() => { __T.P.pos.set(6, 0, 0); __T.startAbsorb(4, 0, false, false, 1); });
    await pg.until(() => __T.charged, null, 30000);
    await pg.T(() => { __T.P.pos.set(0, 0, 0); });
    await pg.until(() => __T.favorOpen, null, 30000);
    const r = await pg.T(() => ({lv: __T.pLevel, hud: document.getElementById('plv').textContent, b: document.getElementById('banner').textContent}));
    assert(r.lv === 2 && r.hud === 'Level 2' && r.b === 'Level 2!', JSON.stringify(r));
  },
};
