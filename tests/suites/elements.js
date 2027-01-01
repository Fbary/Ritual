// Test — infuse, stati elementali, tempeste
const {assert, play, sleep} = require('../lib');

exports.tests = {
  async 'progressione visiva delle infuse (fx/infuseFx.js): ai livelli 1, 3 e 5 scia, particelle, cristalli e saette crescono'(pg) {
    await play(pg, true);
    const r = await pg.evaluate(async () => {
      const I = await import('/src/fx/instanced.js');
      const {fxStep} = await import('/src/fx/infuseFx.js');
      const g = __T.game, P = __T.P, out = {};
      __T.arm('sword');   // prima della pausa: l'arma in mano fa ripartire le ondate
      g.waves.phase = 'pause'; g.waves.t = 1e9;   // niente nemici: solo l'effetto (i Bolt su un nemico aggiungerebbero scintille)
      for (const o of __T.enemies) { o.active = false; o.m.g.visible = false; }
      const KEY = {fire: 'flame', frost: 'ice', spark: 'thunder'};
      for (const el of ['fire', 'frost', 'spark']) for (const lv of [1, 3, 5]) {
        __T.elv.flame = __T.elv.ice = __T.elv.thunder = 0; __T.elv[KEY[el]] = lv;
        // tre colpi per livello (le particelle sono casuali); puffs = particelle comparse (non dipende dal frame rate)
        let puffs = 0, arcs = 0, crystals = 0, trail = null;
        for (let rep = 0; rep < 3; rep++) {
          __T.elv[KEY[el]] = lv;
          P.pos.set(0, 0, 0); P.vel.set(0, 0, 0); P.yaw = 0; P.inv = 9; g.atkCd = 0;
          const before = new Set(g.swingTrails.filter(t => t.on));
          const seen = new Map(I.fxPool.ghosts.map(m => [m, m.rotation.x]));
          const cseen = new Map(g.frostFx.crystals.map(c => [c, c.on ? c.s : null]));   // rotation.x: casuale a ogni emissione (anche di una particella riusata nello stesso frame)
          P.startAttack('primary');
          while (P.atkT >= 0 || g.swingTrails.some(t => t.on && t.pal === el)) {
            await new Promise(res => requestAnimationFrame(res));
            trail = trail || g.swingTrails.find(t => t.on && t.pal === el && !before.has(t));
            // solo le particelle dell'elemento (fx/fire.js: userData.pal); niente saette, spiriti del mercante e altro nello stesso pool
            for (const m of I.fxPool.ghosts) if (m.visible && m.userData.pal === el && seen.get(m) !== m.rotation.x) { puffs++; seen.set(m, m.rotation.x); }
            arcs = Math.max(arcs, I.arcPool.ghosts.filter(m => m.visible).length);
            for (const c of g.frostFx.crystals) if (c.on && cseen.get(c) !== c.s) { crystals++; cseen.set(c, c.s); }   // comparsi (c.s: casuale a ogni ciuffo), non dipende dal frame rate
          }
          __T.elv.flame = __T.elv.ice = __T.elv.thunder = 0;
          for (let f = 0; f < 8; f++) await new Promise(res => requestAnimationFrame(res));
        }
        out[el + lv] = {step: (__T.elv[KEY[el]] = lv, fxStep(el)), amp: trail && trail.mat.uniforms.amp.value, fadeT: trail && +trail.fadeT.toFixed(3), puffs, arcs, crystals};
        __T.elv.flame = __T.elv.ice = __T.elv.thunder = 0;
      }
      return out;
    });
    const up = (el, k) => r[el + 1][k] < r[el + 3][k] && r[el + 3][k] < r[el + 5][k];
    for (const el of ['fire', 'frost', 'spark']) {
      assert(r[el + 1].step === 0 && r[el + 3].step === 1 && r[el + 5].step === 2, 'gradini: ' + JSON.stringify(r));
      assert(up(el, 'amp') && up(el, 'fadeT'), el + ': scia più piena e più lunga a ogni gradino: ' + JSON.stringify(r));
      assert(up(el, 'puffs'), el + ': più particelle a ogni gradino: ' + JSON.stringify(r));
    }
    assert(up('frost', 'crystals'), 'gelo: più cristalli a ogni gradino: ' + JSON.stringify(r));
    assert(up('spark', 'arcs'), 'tuono: più saette a ogni gradino: ' + JSON.stringify(r));
  },
  async 'scia degli elementi su lancia e martello: affondo dal player alla punta, colpo a terra dal centro al bordo e scosse, per fuoco, gelo e tuono'(pg) {
    await play(pg, true);
    const run = (w, el) => pg.evaluate(async ([w, el]) => {
      __T.arm(w); const g = __T.game; __T.elv.flame = el === 'fire' ? 1 : 0; __T.elv.ice = el === 'frost' ? 1 : 0; __T.elv.thunder = el === 'spark' ? 1 : 0;
      for (const o of __T.enemies) { o.active = false; o.m.g.visible = false; }
      const P = __T.P; P.pos.set(0, 0, 0); P.vel.set(0, 0, 0); P.yaw = 0; g.atkCd = 0;
      const W = P.weapon; P.startAttack('primary');   // primo colpo (senza potenziamenti dell'arma)
      const seen = new Map();   // scia → [forma, raggio, apertura, verso radiale, centro, inizio e fine del fronte]
      await new Promise(r => { const t = () => {
        for (const s of g.swingTrails) if (s.on) {
          const k = seen.get(s) || {rect: s.rect, half: +s.half.toFixed(2), radial: s.radial, x: +s.x.toFixed(1), z: +s.z.toFixed(1), pal: s.pal, leads: []};
          k.leads.push(+s.mat.uniforms.lead.value.toFixed(2)); seen.set(s, k);
        }
        if (P.atkT < 0 && seen.size && !g.swingTrails.some(s => s.on) && !(W.attacks.primary.waves || []).length) r(); else requestAnimationFrame(t);
      }; t(); });
      __T.elv.flame = __T.elv.ice = __T.elv.thunder = 0;
      return [...seen.values()].map(k => ({...k, up: k.leads.every((v, i) => !i || v >= k.leads[i - 1] - 1e-6), leads: undefined}));
    }, [w, el]);
    for (const el of ['fire', 'frost', 'spark']) {
      const sp = await run('spear', el);
      assert(sp.length === 1 && sp[0].rect && sp[0].radial && sp[0].up && sp[0].pal === el, 'affondo ' + el + ': ' + JSON.stringify(sp));
      const hm = await run('hammer', el);
      // il colpo a terra e le scosse: cerchi interi che si allargano dal centro, ognuno in un punto più avanti
      assert(hm.length >= 1 && hm.every(k => !k.rect && k.radial && k.up && k.half === 3.14 && k.pal === el), 'martello ' + el + ': ' + JSON.stringify(hm));
    }
  },
  async 'favor Ice Storm: congela tutti subito'(pg) {
    await play(pg);
    await pg.T(() => { __T.spawnEnemyAt('fighter', 12, 0); __T.spawnEnemyAt('archer', -12, 5); __T.spawnEnemyAt('slime', 0, 14); });
    await sleep(300);
    await pg.T(() => { __T.game.favors.get('sword').level = 5; __T.game.favors.get('pommel').level = 3; __T.game.favors.pool = ['ice', 'wrath'].map(id => __T.game.favors.get(id)); __T.game.favors.get('ice').level = 5; __T.openFavor(); });
    assert(await pg.T(() => __T.favorOpen), 'finestra favor non aperta');
    await pg.click('.fcard[data-id="ice"]');
    const f = await pg.T(() => __T.enemies.filter(e => e.active && e.st === 'ground').map(e => e.statuses.time('frozen')));
    assert(f.length === 3 && f.every(v => v > 7), 'frozen: ' + f);
    assert(await pg.T(() => document.querySelectorAll('#windfx i').length) > 0, 'passata di vento assente');
  },
  async 'infusioni: tiro per colpo anche se parato da scudo (non dalla bolla del Sorcerer), cooldown interno dopo esplosione, Bolt e blocco di ghiaccio'(pg) {
    await play(pg, true);
    const r = await pg.evaluate(async () => {
      const {Hit, resolveHit} = await import('./src/combat/Hit.js');
      const g = __T.game, P = __T.P, wait = ms => new Promise(r => setTimeout(r, ms)), out = {};
      const clear = () => { for (const e of __T.enemies) { e.active = false; e.m.g.visible = false; } };
      const spawn = async (id, x, z) => { clear(); __T.spawnEnemyAt(id, x, z); await wait(300); const e = __T.enemies.find(e => e.active);
        for (const o of __T.enemies) if (o !== e) { o.active = false; o.m.g.visible = false; }
        e.pos.set(x, 0, z); e.vel.set(0, 0, 0); e.hp = 20; e.cd = 99; e.yaw = Math.atan2(-x, -z); return e; };
      const strike = (e, roll) => { const rnd = Math.random; Math.random = () => roll;
        const res = resolveHit(new Hit(P, e, e.pos.x - P.pos.x, e.pos.z - P.pos.z, {src: P.weapon.combo[0]})); Math.random = rnd; return res; };
      P.pos.set(0, 0, 0); P.vel.set(0, 0, 0);
      __T.elv.flame = 1;
      // cavaliere con lo scudo verso il player: il colpo è parato ma la bruciatura si tira lo stesso
      let e = await spawn('knight', 0, 2.5);
      out.knightBad = [strike(e, 0.99), e.has('burn')];
      out.knight = [strike(e, 0.01), e.has('burn')];
      // bolla del Sorcerer: parato, niente infusioni anche col tiro favorevole
      __T.elv.thunder = 1; __T.elv.ice = 1;
      e = await spawn('sorcerer', 0, 2.5);
      out.sorc = [strike(e, 0.01), e.has('burn'), e.has('thunder'), e.has('chill')];
      __T.elv.thunder = 0; __T.elv.ice = 0;
      // fuoco: dopo l'esplosione niente nuova bruciatura per 2,5 s
      e = await spawn('slime', 0, 2.5);
      strike(e, 0.01); out.burn0 = e.has('burn');
      e.statuses.get('burn').t = 0.01; await wait(150);
      out.afterBoom = [e.has('burn'), strike(e, 0.01), e.has('burn')];
      const t0 = g.tAlive; while (g.tAlive - t0 < 2.6) { e.pos.set(0, 0, 2.5); e.cd = 99; await wait(100); }
      strike(e, 0.01); out.burnLater = e.has('burn');
      // ghiaccio: alla fine del blocco niente gelo per 2,5 s
      __T.elv.flame = 0; __T.elv.ice = 1;
      e = await spawn('slime', 0, 2.5);
      strike(e, 0.01); strike(e, 0.01); out.frozen = e.has('frozen');
      e.statuses.get('frozen').t = 0.01; await wait(150);
      strike(e, 0.01); out.afterThaw = [e.has('frozen'), e.has('chill')];
      const t1 = g.tAlive; while (g.tAlive - t1 < 2.6) { e.pos.set(0, 0, 2.5); e.cd = 99; await wait(100); }
      strike(e, 0.01); out.chillLater = e.has('chill');
      __T.elv.ice = 0;
      return out;
    });
    assert(r.knightBad.join() === 'blocked,false', 'scudo, tiro sfavorevole: ' + JSON.stringify(r));
    assert(r.knight.join() === 'blocked,true', 'scudo: colpo parato ma bruciatura applicata: ' + JSON.stringify(r));
    assert(r.sorc.join() === 'blocked,false,false,false', 'bolla del Sorcerer: niente infusioni: ' + JSON.stringify(r));
    assert(r.burn0 && r.afterBoom.join() === 'false,hit,false' && r.burnLater, 'cooldown del fuoco: ' + JSON.stringify(r));
    assert(r.frozen && r.afterThaw.join() === 'false,false' && r.chillLater, 'cooldown del ghiaccio: ' + JSON.stringify(r));
  },
  async 'favor Infuse Flame: tutta la combo infusa, bruciatura che esplode dopo 3 s (2 s al livello 3), esplosione sui vicini al livello 5, Flame Storm al massimo'(pg) {
    await play(pg, true);
    await pg.T(() => __T.arm('sword'));
    // solo il fuoco nel pool (spada al massimo: nessuna scheda dell'arma)
    const open = () => pg.T(() => {
      const F = __T.game.favors; F.get('sword').level = 5; F.get('pommel').level = 3; __T.P.weapon.lv = 5;
      F.pool = F.pool.filter(f => f.id === 'flame'); __T.openFavor();
      const c = document.querySelector('.fcard[data-id="flame"]');
      return {ids: [...document.querySelectorAll('#favcards .fcard')].map(c => c.dataset.id).filter(Boolean), name: c.querySelector('.fname').textContent, desc: c.querySelector('.fdesc')?.textContent};
    });
    let c = await open();
    assert(c.ids.join() === 'flame,heart' && c.name === 'Infuse Flame' && /15%/.test(c.desc), 'scheda Infuse Flame: ' + JSON.stringify(c));
    await pg.click('.fcard[data-id="flame"]');
    await pg.until(() => __T.elv.flame === 1);
    // tutta la combo è infusa già al livello 1 (spada: fendente, rovescio, chiusura); il secondario no
    const inf = () => pg.evaluate(async () => {
      const I = await import('/src/combat/infusion.js'), cb = __T.P.weapon.combo;
      return cb.map(a => I.infused(a)).join() + ' ' + I.infused(__T.P.weapon.attacks.secondary);
    });
    assert(await inf() === 'true,true,true false', 'livello 1: ' + await inf());
    // il fuoco sul rovescio: scia di fiamme che percorre l'area nel verso dello swing (rovescio: angolo che sale), poi si spegne
    const fx = await pg.evaluate(async () => {
      for (const o of __T.enemies) { o.active = false; o.m.g.visible = false; }
      const P = __T.P; P.pos.set(0, 0, 0); P.vel.set(0, 0, 0); P.yaw = 0; __T.game.atkCd = 0;
      const W = P.weapon; W.attack = () => W.combo[1]; P.startAttack('primary'); delete W.attack;
      const seen = {leads: []};
      await new Promise(r => { const t = () => {
        const tr = __T.game.swingTrails.find(k => k.on);
        if (tr) { seen.leads.push(tr.mat.uniforms.lead.value); seen.pal = tr.pal; seen.dir = tr.mat.uniforms.dir.value; }
        if (seen.leads.length && !tr) r(); else requestAnimationFrame(t);
      }; t(); });
      seen.up = seen.leads.every((v, i) => !i || v >= seen.leads[i - 1] - 1e-6);
      return seen;
    });
    assert(fx.pal === 'fire' && fx.dir === 1 && fx.up && fx.leads.length > 1 && fx.leads.at(-1) > 0, 'scia di fuoco del rovescio: ' + JSON.stringify(fx));
    // un fendente su un nemico: con il tiro favorevole brucia; dopo 3 s la bruciatura esplode in un danno e finisce
    const slash = (roll) => pg.evaluate(async roll => {
      for (const e of __T.enemies) { e.active = false; e.m.g.visible = false; }
      __T.spawnEnemyAt('slime', 0, 2.2); const e = window.__e = __T.enemies.find(e => e.active);
      await new Promise(r => setTimeout(r, 250));
      for (const o of __T.enemies) if (o !== e) { o.active = false; o.m.g.visible = false; }
      const P = __T.P; P.pos.set(0, 0, 0); P.vel.set(0, 0, 0); P.yaw = 0; __T.game.atkCd = 0; P.weapon.chains.go('off');
      e.pos.set(0, 0, 2.2); e.vel.set(0, 0, 0); e.hp = 20; e.cd = 9;
      const rnd = Math.random; Math.random = () => roll;
      P.startAttack('primary');
      await new Promise(r => { const t = () => P.atkT < 0 ? r() : requestAnimationFrame(t); t(); });
      Math.random = rnd;
      return {burn: e.has('burn'), hp: e.hp};
    }, roll);
    let r = await slash(0.99);
    assert(!r.burn && r.hp === 19, 'brucia con il tiro sfavorevole: ' + JSON.stringify(r));
    r = await slash(0.01);
    assert(r.burn && r.hp === 19, 'non brucia con il tiro favorevole: ' + JSON.stringify(r));
    // tempo di gioco (in headless scorre più lento del tempo reale): la bruciatura esplode dopo circa 3 s
    const after = await pg.evaluate(async () => {
      const e = window.__e, g = __T.game, t0 = g.tAlive; let mid = null;
      await new Promise(r => { const t = () => {
        if (!mid && g.tAlive - t0 > 1.5) mid = {burn: e.has('burn'), hp: e.hp};
        if (!e.has('burn')) r(); else requestAnimationFrame(t);
      }; t(); });
      return {mid, dt: +(g.tAlive - t0).toFixed(2), hp: e.hp};
    });
    assert(after.mid && after.mid.burn && after.mid.hp === 19 && after.hp === 18 && after.dt > 2.6 && after.dt < 3.2, 'bruciatura: ' + JSON.stringify(after));
    // livello 3: la bruciatura esplode dopo 2 s invece di 3
    const burnT = () => pg.evaluate(async () => { const B = await import('/src/combat/status/Burning.js'); const e = window.__e; e.statuses.remove('burn'); B.burn(e); const t = e.statuses.time('burn'); e.statuses.remove('burn'); return t; });
    await pg.T(() => { const f = __T.game.favors.get('flame'); f.level = 2; });
    c = await open(); assert(/sooner/.test(c.desc), 'livello 3: ' + JSON.stringify(c));
    assert(await burnT() === 3, 'bruciatura prima del livello 3');
    await pg.click('.fcard[data-id="flame"]'); await pg.until(() => __T.elv.flame === 3);
    assert(await burnT() === 2, 'bruciatura al livello 3: ' + await burnT());
    // livello 5: l'esplosione fa un danno anche a chi è entro 3.5 m (senza bruciarlo), non a chi è più lontano; l'area si vede (anello di fuoco)
    const splash = () => pg.evaluate(async () => {
      const B = await import('/src/combat/status/Burning.js');
      for (const o of __T.enemies) { o.active = false; o.m.g.visible = false; }
      const es = [];
      for (const [x, z] of [[0, 8], [3, 8], [0, 12]]) { __T.spawnEnemyAt('slime', x, z); es.push(__T.enemies.find(o => o.active && !es.includes(o))); }
      await new Promise(r => setTimeout(r, 250));
      for (const o of __T.enemies) if (!es.includes(o)) { o.active = false; o.m.g.visible = false; }
      es.forEach(e => { e.hp = 20; e.cd = 9; });
      B.burn(es[0]); es[0].statuses.get('burn').t = 0.01;
      await new Promise(r => { const t = () => !es[0].has('burn') ? r() : requestAnimationFrame(t); t(); });
      const {scene} = await import('/src/render/world.js'); let nova = 0;
      await new Promise(r => setTimeout(r, 300));   // (a fine espansione)
      scene.traverse(o => { if (o.userData.fireNova && o.visible) nova = Math.max(nova, +o.children[0].scale.x.toFixed(2)); });
      return {hp: es.map(e => 20 - e.hp), burn: es.map(e => e.has('burn')), nova};
    });
    let sp = await splash();
    assert(sp.hp.join() === '1,0,0' && sp.nova === 0, 'esplosione prima del livello 5: ' + JSON.stringify(sp));
    await pg.T(() => { const f = __T.game.favors.get('flame'); f.level = 4; });
    c = await open(); assert(/nearby/.test(c.desc), 'livello 5: ' + JSON.stringify(c));
    await pg.click('.fcard[data-id="flame"]'); await pg.until(() => __T.elv.flame === 5);
    sp = await splash();
    assert(sp.hp.join() === '1,1,0' && sp.burn.join() === 'false,false,false' && sp.nova === 3.5, 'esplosione sui vicini, anello fino a 3.5 m: ' + JSON.stringify(sp));
    // al massimo: Flame Storm, brucia anche i nemici lontani
    c = await open();
    assert(c.name === 'Flame Storm', 'scheda Flame Storm: ' + JSON.stringify(c));
    await pg.evaluate(async () => {
      for (const e of __T.enemies) { e.active = false; e.m.g.visible = false; }
      __T.spawnEnemyAt('slime', 14, 3); __T.spawnEnemyAt('slime', -4, -12);
      window.__st = __T.enemies.filter(e => e.active);
    });
    await pg.click('.fcard[data-id="flame"]');
    await pg.until(() => window.__st.every(e => e.has('burn')));
    assert(await pg.T(() => __T.elv.flame) === 5, 'Flame Storm cambia il livello');
  },
  async 'favor Infuse Thunder: carica, Bolt al più vicino con magnete sui carichi, catena di 2 (4 al livello 5), paralisi, niente doppio danno, raggio al livello 3, Thunder Storm'(pg) {
    await play(pg, true);
    await pg.T(() => __T.arm('sword'));
    const open = () => pg.T(() => {
      const F = __T.game.favors; F.get('sword').level = 5; F.get('pommel').level = 3; __T.P.weapon.lv = 5;
      F.pool = [F.get('thunder')]; __T.openFavor();
      const c = document.querySelector('.fcard[data-id="thunder"]');
      return {ids: [...document.querySelectorAll('#favcards .fcard')].map(c => c.dataset.id).filter(Boolean), name: c && c.querySelector('.fname').textContent, desc: c && c.querySelector('.fdesc')?.textContent};
    });
    let c = await open();
    assert(c.ids.join() === 'thunder,heart' && c.name === 'Infuse Thunder' && /15%/.test(c.desc), 'scheda Infuse Thunder: ' + JSON.stringify(c));
    await pg.click('.fcard[data-id="thunder"]');
    await pg.until(() => __T.elv.thunder === 1);
    const inf = await pg.evaluate(async () => { const I = await import('/src/combat/infusion.js'); return __T.P.weapon.combo.map(a => I.infusions(a).join('+') || '-').join(); });
    assert(inf === 'spark,spark,spark', 'livello 1: ' + inf);
    // il tuono sul fendente: scia che percorre l'area nel verso dello swing, con la saetta lungo la lama e gli archi che crepitano; spenta, le saette spariscono
    const fx = await pg.evaluate(async () => {
      for (const o of __T.enemies) { o.active = false; o.m.g.visible = false; }
      const P = __T.P; P.pos.set(0, 0, 0); P.vel.set(0, 0, 0); P.yaw = 0; __T.game.atkCd = 0;
      const W = P.weapon; W.attack = () => W.combo[0]; P.startAttack('primary'); delete W.attack;
      const seen = {leads: [], bolts: 0}; let tr0 = null;
      await new Promise(r => { const t = () => {
        const tr = __T.game.swingTrails.find(k => k.on);
        if (tr) { tr0 = tr; seen.leads.push(tr.mat.uniforms.lead.value); seen.pal = tr.pal; seen.dir = tr.mat.uniforms.dir.value;
          seen.bolts = Math.max(seen.bolts, tr.arcs.filter(a => a.core.segs[0].visible).length); }
        if (seen.leads.length && !tr) r(); else requestAnimationFrame(t);
      }; t(); });
      seen.down = seen.leads.every((v, i) => !i || v <= seen.leads[i - 1] + 1e-6);
      const {scene} = await import('/src/render/world.js'); let left = 0;
      scene.traverse(o => { if (o.isMesh && o.visible && o.renderOrder === 4) left++; });
      seen.left = left; seen.freed = !tr0.arcs;
      return seen;
    });
    assert(fx.pal === 'spark' && fx.dir === -1 && fx.down && fx.leads.length > 1, 'scia del tuono: ' + JSON.stringify(fx));
    assert(fx.bolts >= 1 && fx.left === 0 && fx.freed, 'saette sulla scia: ' + JSON.stringify(fx));
    // nemici fermi in posizione: [x, z, carico]; il primo è davanti al player e lo prende il fendente
    const run = (spots, roll, how = 'slash') => pg.evaluate(async ([spots, roll, how]) => {
      const T = await import('/src/combat/status/Thunder.js'), B = await import('/src/combat/status/Burning.js');
      for (const o of __T.enemies) { o.active = false; o.m.g.visible = false; }
      const es = [];
      for (const [x, z] of spots) { __T.spawnEnemyAt('fighter', x, z); es.push(__T.enemies.find(o => o.active && !es.includes(o))); }
      await new Promise(r => setTimeout(r, 250));
      for (const o of __T.enemies) if (!es.includes(o)) { o.active = false; o.m.g.visible = false; }
      const place = () => { es.forEach((e, i) => { e.pos.set(spots[i][0], 0, spots[i][1]); e.vel.set(0, 0, 0); e.cd = 9; e.stun = 9; e.guard = 0; e.hitId = -9; });
        for (const o of __T.enemies) if (o.active && !es.includes(o)) { o.active = false; o.m.g.visible = false; } };   // (niente rinforzi a caso)
      place(); es.forEach((e, i) => { e.hp = 20; if (spots[i][2]) T.charge(e); });
      let bolts = 0; const to = []; const off = __T.game.events.on('thunderBolt', b => { bolts++; to.push(es.indexOf(b.to)); });   // to: a chi va il Bolt (diagnosi)
      const P = __T.P; P.pos.set(0, 0, 0); P.vel.set(0, 0, 0); P.yaw = 0;
      const rnd = Math.random;
      if (how === 'slash') {
        __T.game.atkCd = 0; P.weapon.chains.go('off');
        Math.random = () => roll; P.startAttack('primary');
        await new Promise(r => { const t = () => { place(); P.atkT < 0 ? r() : requestAnimationFrame(t); }; t(); });
        Math.random = rnd;
      } else { B.burn(es[0]); es[0].statuses.get('burn').t = 0.01; await new Promise(r => setTimeout(r, 200)); }
      off();
      return {hp: es.map(e => 20 - e.hp), charged: es.map(e => e.has('thunder')), bolts, to, act: __T.enemies.filter(o => o.active).map(o => [+o.pos.x.toFixed(1), +o.pos.z.toFixed(1), o.st, es.indexOf(o)])};
    }, [spots, roll, how]);
    // A e B carichi, C no, D oltre C: A (colpo), B e C (Bolt); D intatto. Nessuno colpito due volte
    let r = await run([[0, 2.2, 1], [3, 3, 1], [6, 4, 0], [9, 5, 0]], 0.99);
    assert(r.hp.join() === '1,1,1,0' && r.charged.join() === 'false,false,false,false' && r.bolts === 2, 'catena: ' + JSON.stringify(r));
    // magnete: C senza stato è a 2.5 m da A, B carico a 3.1 m: il Bolt va su B, poi da B a C
    r = await run([[0, 2.2, 1], [3, 3, 1], [0, 4.7, 0]], 0.99);
    assert(r.hp.join() === '1,1,1' && r.charged.join() === 'false,false,false' && r.bolts === 2, 'magnete: ' + JSON.stringify(r));
    // nessuno carico entro il raggio: il più vicino
    r = await run([[0, 2.2, 1], [3, 3, 0], [0, 4.7, 0]], 0.99);
    assert(r.hp.join() === '1,0,1' && r.bolts === 1, 'il più vicino: ' + JSON.stringify(r));
    // al massimo 2 Bolt per catena
    r = await run([[0, 2.2, 1], [3, 3, 1], [6, 3.8, 1], [9, 4.6, 1], [12, 5.4, 1]], 0.99);
    assert(r.hp.join() === '1,1,1,0,0' && r.bolts === 2, 'limite di 2 Bolt: ' + JSON.stringify(r));
    // il bersaglio del Bolt resta paralizzato per 0.8 s, quanto la saetta
    const st = await pg.evaluate(async () => {
      const T = await import('/src/combat/status/Thunder.js');
      for (const o of __T.enemies) { o.active = false; o.m.g.visible = false; }
      const es = [];
      for (const [x, z] of [[0, 6], [3, 6]]) { __T.spawnEnemyAt('fighter', x, z); es.push(__T.enemies.find(o => o.active && !es.includes(o))); }
      await new Promise(r => setTimeout(r, 250));
      for (const o of __T.enemies) if (!es.includes(o)) { o.active = false; o.m.g.visible = false; }
      es.forEach(e => { e.hp = 20; e.stun = 0; e.cd = 9; e.vel.set(0, 0, 0); }); T.charge(es[0]);
      __T.hurtEnemy(es[0], 0, 1);
      const g = __T.game, t0 = g.tAlive, s0 = es[1].stun, x0 = es[1].pos.x, z0 = es[1].pos.z;
      await new Promise(r => { const t = () => es[1].stun <= 0 ? r() : requestAnimationFrame(t); t(); });
      return {s0, dur: +(g.tAlive - t0).toFixed(2), moved: +Math.hypot(es[1].pos.x - x0, es[1].pos.z - z0).toFixed(2)};
    });
    assert(st.s0 === 0.8 && st.dur > 0.7 && st.dur < 0.95 && st.moved < 0.05, 'paralisi: ' + JSON.stringify(st));
    // il colpo scarica e, per il cooldown interno, non ricarica subito; senza nessuno entro 12 m il Bolt non parte
    r = await run([[0, 2.2, 1], [14, 2.2, 0]], 0.01);
    assert(r.hp.join() === '1,0' && r.charged.join() === 'false,false' && r.bolts === 0, 'scarica senza ricaricare: ' + JSON.stringify(r));
    // solo gli attacchi diretti scaricano: non l'esplosione della bruciatura (chi brucia e, al livello 5, chi è vicino), né la morte per fuoco. Un colpo parato sì, e chi para resta illeso
    await pg.T(() => { __T.elv.flame = 5; });
    r = await run([[0, 9, 1], [2, 9, 1]], 0.99, 'burn');
    assert(r.hp.join() === '1,1' && r.bolts === 0 && r.charged.join() === 'true,true', 'bruciatura: ' + JSON.stringify(r));
    await pg.T(() => { __T.elv.flame = 0; });
    const ind = await pg.evaluate(async () => {
      const T = await import('/src/combat/status/Thunder.js'), P = __T.P, out = {};
      let bolts = 0; const off = __T.game.events.on('thunderBolt', () => bolts++);
      const go = (k, type, hp, opt) => {
        for (const o of __T.enemies) { o.active = false; o.m.g.visible = false; }
        P.pos.set(0, 0, 0);
        const es = []; for (const [t, z] of [[type, 2], ['archer', 5]]) { __T.spawnEnemyAt(t, 0, z); es.push(__T.enemies.find(o => o.active && !es.includes(o))); }
        es[0].hp = hp; es[1].hp = 9; es[0].yaw = Math.PI; T.charge(es[0]); bolts = 0;
        const res = __T.resolveHit(new __T.Hit(opt.element ? null : P, es[0], 0, 1, opt)); out[k] = [res, bolts, es[0].has('thunder')].join(); out[k + ' danno'] = [hp - es[0].hp, 9 - es[1].hp].join();
        return es;
      };
      go('morte per fuoco', 'archer', 1, {kb: 0, element: 'fire', unblockable: true});
      go('parato', 'knight', 9, {});
      go('freccia rimandata, parata', 'knight', 9, {ranged: true, from: [0, 0]});
      // parato col tiro favorevole: scarica e non si ricarica (cooldown), poi dopo 2.5 s sì
      const rnd = Math.random, c0 = P.weapon.combo[0]; Math.random = () => 0.01; c0.swing = (c0.swing || 0) + 1;
      const kn = go('parato, tiro riuscito', 'knight', 9, {src: c0})[0];
      const again = () => { c0.swing++; kn.yaw = Math.PI; __T.resolveHit(new __T.Hit(P, kn, 0, 1, {src: c0})); return kn.has('thunder'); };
      __T.game.tAlive += 2.4; const early = again(); __T.game.tAlive += 0.2; out.cd = [early, again()].join(); Math.random = rnd;
      // la bolla del Sorcerer non scarica
      go('bolla', 'sorcerer', 9, {});
      go('a segno', 'archer', 9, {}); go('letale', 'archer', 1, {});
      off(); return out;
    });
    assert(/^hit,0/.test(ind['morte per fuoco']) && ind.parato === 'blocked,1,false' && ind['parato danno'] === '0,1' && ind['freccia rimandata, parata'] === 'blocked,1,false'
      && ind['parato, tiro riuscito'] === 'blocked,1,false' && ind.cd === 'false,true' && /^blocked,0/.test(ind.bolla) && ind['a segno'] === 'hit,1,false' && /^hit,1/.test(ind.letale), 'attacchi diretti: ' + JSON.stringify(ind));
    // durata 6 s; dal livello 3 il Bolt arriva a 18 m invece di 12
    const t = await pg.evaluate(async () => { const T = await import('/src/combat/status/Thunder.js'); const e = __T.enemies.find(o => o.active && o.st === 'ground'); T.charge(e); return e.statuses.time('thunder'); });
    assert(t === 6, 'durata: ' + t);
    r = await run([[0, 2.2, 1], [15, 2.2, 0]], 0.99);
    assert(r.bolts === 0, 'oltre 12 m al livello 1: ' + JSON.stringify(r));
    await pg.T(() => { __T.game.favors.get('thunder').level = 2; });
    c = await open(); assert(/\+50%/.test(c.desc), 'livello 3: ' + JSON.stringify(c));
    await pg.click('.fcard[data-id="thunder"]'); await pg.until(() => __T.elv.thunder === 3);
    r = await run([[0, 2.2, 1], [15, 2.2, 0]], 0.99);
    assert(r.hp.join() === '1,1' && r.bolts === 1, 'livello 3, 18 m: ' + JSON.stringify(r));
    await pg.T(() => { __T.game.favors.get('thunder').level = 3; });
    c = await open(); assert(/35%/.test(c.desc), 'livello 4: ' + JSON.stringify(c));
    await pg.click('.fcard[data-id="thunder"]'); await pg.until(() => __T.elv.thunder === 4);
    const line = [[0, 2.2, 1], [3, 3, 1], [6, 3.8, 1], [9, 4.6, 1], [12, 5.4, 1], [15, 6.2, 1]];
    r = await run(line, 0.99);
    assert(r.bolts === 2, 'livello 4, ancora 2 Bolt: ' + JSON.stringify(r));
    // al massimo: Thunder Storm, tutti i nemici a terra diventano carichi
    await pg.T(() => { __T.game.favors.get('thunder').level = 4; });
    c = await open(); assert(/twice/.test(c.desc), 'livello 5: ' + JSON.stringify(c));
    await pg.click('.fcard[data-id="thunder"]'); await pg.until(() => __T.elv.thunder === 5);
    r = await run(line, 0.99);
    assert(r.hp.join() === '1,1,1,1,1,0' && r.bolts === 4, 'livello 5, 4 Bolt: ' + JSON.stringify(r));
    c = await open();
    assert(c.name === 'Thunder Storm', 'scheda Thunder Storm: ' + JSON.stringify(c));
    await pg.evaluate(async () => {
      for (const e of __T.enemies) { e.active = false; e.m.g.visible = false; }
      __T.spawnEnemyAt('slime', 12, 3); __T.spawnEnemyAt('archer', -6, -10); __T.spawnEnemyAt('fighter', 3, 8);
      await new Promise(r => setTimeout(r, 250));
      window.__st = __T.enemies.filter(e => e.active);
    });
    await pg.click('.fcard[data-id="thunder"]');
    await pg.until(() => window.__st.every(e => e.has('thunder')));
  },
  async 'favor Infuse Ice: tutta la combo infusa, Freeze che rallenta (di più al livello 3), seconda applicazione nel ghiaccio, Freeze e blocco passati ai vicini al livello 5, Ice Storm al massimo'(pg) {
    await play(pg, true);
    await pg.T(() => __T.arm('sword'));
    const open = () => pg.T(() => {
      const F = __T.game.favors; F.get('sword').level = 5; F.get('pommel').level = 3; __T.P.weapon.lv = 5;
      F.pool = [F.get('ice')]; __T.openFavor();
      const c = document.querySelector('.fcard[data-id="ice"]');
      return {ids: [...document.querySelectorAll('#favcards .fcard')].map(c => c.dataset.id).filter(Boolean), name: c.querySelector('.fname').textContent, desc: c.querySelector('.fdesc')?.textContent};
    });
    let c = await open();
    assert(c.ids.join() === 'ice,heart' && c.name === 'Infuse Ice' && /15%/.test(c.desc), 'scheda Infuse Ice: ' + JSON.stringify(c));
    await pg.click('.fcard[data-id="ice"]');
    await pg.until(() => __T.elv.ice === 1);
    const inf = () => pg.evaluate(async () => {
      const I = await import('/src/combat/infusion.js');
      return __T.P.weapon.combo.map(a => I.infusions(a).join('+') || '-').join();
    });
    assert(await inf() === 'frost,frost,frost', 'livello 1: ' + await inf());
    // il gelo sul fendente: scia che percorre l'area nel verso dello swing (fendente: angolo che scende) e cristalli che spuntano al suo passaggio
    const fx = await pg.evaluate(async () => {
      for (const o of __T.enemies) { o.active = false; o.m.g.visible = false; }
      const F = __T.game.frostFx, P = __T.P; P.pos.set(0, 0, 0); P.vel.set(0, 0, 0); P.yaw = 0; __T.game.atkCd = 0;
      const W = P.weapon; W.attack = () => W.combo[0]; P.startAttack('primary'); delete W.attack;
      const seen = {leads: [], maxOn: 0, early: -1, broke: false};
      await new Promise(r => { const t = () => {
        const tr = F.trails.find(k => k.on), on = F.crystals.filter(c => c.on && c.g.visible).length;
        if (tr) { seen.leads.push(tr.mat.uniforms.lead.value); if (seen.early < 0) seen.early = on; seen.dir = tr.mat.uniforms.dir.value; }
        seen.maxOn = Math.max(seen.maxOn, on);
        if (seen.leads.length && !tr && !F.crystals.some(c => c.on)) r(); else requestAnimationFrame(t);
      }; t(); });
      seen.total = F.crystals.length; seen.down = seen.leads.every((v, i) => !i || v <= seen.leads[i - 1] + 1e-6);
      return seen;
    });
    assert(fx.leads.length > 1 && fx.down && fx.dir === -1 && fx.leads[0] > fx.leads.at(-1) && fx.leads.at(-1) < 0, 'scia del fendente: ' + JSON.stringify(fx));
    assert(fx.maxOn >= 8 && fx.early < fx.maxOn, 'cristalli che spuntano al passaggio della scia: ' + JSON.stringify(fx));
    // fendente su un nemico con il tiro voluto
    const slash = (roll, keep) => pg.evaluate(async ([roll, keep]) => {
      let e = window.__e;
      if (!keep) {
        for (const o of __T.enemies) { o.active = false; o.m.g.visible = false; }
        __T.spawnEnemyAt('fighter', 0, 2.2); e = window.__e = __T.enemies.find(o => o.active);
        await new Promise(r => setTimeout(r, 250));
        for (const o of __T.enemies) if (o !== e) { o.active = false; o.m.g.visible = false; }
        e.hp = 20;
      }
      const P = __T.P; P.pos.set(0, 0, 0); P.vel.set(0, 0, 0); P.yaw = 0; __T.game.atkCd = 0; P.weapon.chains.go('off');
      e.pos.set(0, 0, 2.2); e.vel.set(0, 0, 0); e.cd = 9; e.hitId = -9; e.stun = 0; e.ai = 'approach'; e.guard = 0;
      const rnd = Math.random; Math.random = () => roll;
      P.startAttack('primary');
      await new Promise(r => { const t = () => P.atkT < 0 ? r() : requestAnimationFrame(t); t(); });
      Math.random = rnd;
      return {chill: e.has('chill'), frozen: e.has('frozen'), speed: e.statuses.speed, hp: e.hp};
    }, [roll, keep]);
    let r = await slash(0.99);
    assert(!r.chill && !r.frozen, 'gela con il tiro sfavorevole: ' + JSON.stringify(r));
    r = await slash(0.01);
    assert(r.chill && !r.frozen && r.speed === 0.5, 'Freeze: ' + JSON.stringify(r));
    // il Freeze rallenta davvero: la velocità di inseguimento è dimezzata
    const sp = await pg.evaluate(async () => {
      const e = window.__e, P = __T.P; P.pos.set(0, 0, 0); e.pos.set(0, 0, 9); e.vel.set(0, 0, 0); e.cd = 9; e.ai = 'approach'; e.stun = 0;
      let v = 0; await new Promise(r => { let n = 0; const t = () => { v = Math.max(v, Math.hypot(e.vel.x, e.vel.z)); if (++n > 30) r(); else requestAnimationFrame(t); }; t(); });
      const B = await import('/src/data/tuning/enemies.js'); return {v, max: B.F_SPEED};
    });
    assert(sp.v > 0 && sp.v <= sp.max * 0.5 + 0.01, 'velocità in Freeze: ' + JSON.stringify(sp));
    // seconda applicazione mentre è in Freeze: blocco di ghiaccio (come l'Ice Storm)
    r = await slash(0.01, true);
    assert(r.frozen && !r.chill, 'seconda applicazione: ' + JSON.stringify(r));
    // il Freeze da solo finisce dopo circa 4 s di gioco
    const end = await pg.evaluate(async () => {
      for (const o of __T.enemies) { o.active = false; o.m.g.visible = false; }
      __T.spawnEnemyAt('slime', 0, 8); const e = __T.enemies.find(o => o.active);
      await new Promise(r => setTimeout(r, 250));
      const C = await import('/src/combat/status/Chilled.js'); C.chill(e);
      const g = __T.game, t0 = g.tAlive;
      // il tempo di gioco (tAlive) scorre solo col player a terra: niente colpi dello slime durante la misura
      await new Promise(r => { const t = () => { __T.P.inv = 5; e.cd = 9; !e.has('chill') ? r() : requestAnimationFrame(t); }; t(); });
      return +(g.tAlive - t0).toFixed(2);
    });
    assert(end > 5.6 && end < 6.4, 'durata del Freeze: ' + end);
    // livello 3: il Freeze rallenta al 35% della velocità
    await pg.T(() => { __T.game.favors.get('ice').level = 2; });
    c = await open(); assert(/slowed even more/.test(c.desc), 'livello 3: ' + JSON.stringify(c));
    await pg.click('.fcard[data-id="ice"]'); await pg.until(() => __T.elv.ice === 3);
    r = await slash(0.01);
    assert(r.chill && r.speed === 0.35, 'Freeze al livello 3: ' + JSON.stringify(r));
    // livello 5: chi muore in Freeze lo passa a chi è entro 3 m (solo Freeze, anche se era già gelato);
    // chi muore nel blocco ci chiude chi è entro 3 m (gelato o no); chi è lontano no
    const shards = (block) => pg.evaluate(async (block) => {
      const C = await import('/src/combat/status/Chilled.js');
      for (const o of __T.enemies) { o.active = false; o.m.g.visible = false; }
      const es = [];
      for (const [x, z] of [[0, 8], [2, 8], [-1.5, 9.5], [0, 13]]) { __T.spawnEnemyAt('fighter', x, z); es.push(__T.enemies.find(o => o.active && !es.includes(o))); }
      await new Promise(r => setTimeout(r, 250));
      for (const o of __T.enemies) if (!es.includes(o)) { o.active = false; o.m.g.visible = false; }
      es.forEach(e => { e.hp = 20; e.cd = 9; e.stun = 9; });
      C.chill(es[0]); if (block) C.chill(es[0]); C.chill(es[2]); es[0].hp = 1;
      __T.hurtEnemy(es[0], 0, 1);
      return es.slice(1).map(e => e.has('frozen') ? 'frozen' : e.has('chill') ? 'chill' : '-').join();
    }, block);
    assert(await shards(false) === '-,chill,-' && await shards(true) === '-,chill,-', 'prima del livello 5 non passa nulla');
    await pg.T(() => { __T.game.favors.get('ice').level = 4; });
    c = await open(); assert(/pass the chill/.test(c.desc) && /Shattered/.test(c.desc), 'livello 5: ' + JSON.stringify(c));
    await pg.click('.fcard[data-id="ice"]'); await pg.until(() => __T.elv.ice === 5);
    const s5 = [await shards(false), await shards(true)];
    assert(s5[0] === 'chill,chill,-' && s5[1] === 'frozen,frozen,-', 'livello 5 (morto in Freeze, morto nel blocco): ' + s5);
    c = await open();
    assert(c.name === 'Ice Storm', 'scheda Ice Storm: ' + JSON.stringify(c));
    await pg.evaluate(async () => {
      for (const e of __T.enemies) { e.active = false; e.m.g.visible = false; }
      __T.spawnEnemyAt('slime', 12, 3); __T.spawnEnemyAt('archer', -6, -10);
      await new Promise(r => setTimeout(r, 250));
      window.__st = __T.enemies.filter(e => e.active);
    });
    await pg.click('.fcard[data-id="ice"]');
    await pg.until(() => window.__st.every(e => e.has('frozen')));
  },
};
