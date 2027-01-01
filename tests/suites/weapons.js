// Test — spada, lancia, martello e i loro potenziamenti
const {assert, play, sleep} = require('../lib');

exports.tests = {
  async 'spada: scia a nastro con scintille sui colpi della combo (non sul colpo d elsa né con la lancia), polvere e sassolini all impatto della chiusura'(pg) {
    await play(pg, true);
    const r = await pg.evaluate(async () => {
      const {bladeTrailInfo} = await import('/src/fx/bladeTrail.js');
      const {fxPool} = await import('/src/fx/instanced.js');
      const g = __T.game, P = __T.P, frame = () => new Promise(r => requestAnimationFrame(r));
      const count = pal => fxPool.ghosts.filter(m => m.visible && m.userData.pal === pal).length;
      for (const e of __T.enemies) { e.active = false; e.m.g.visible = false; }
      __T.elv.flame = __T.elv.ice = __T.elv.thunder = 0; P.weapon.lv = 5;
      const watch = async (slot, idx) => {   // massimi durante la mossa e stato a fine scia
        const w = P.weapon; P.pos.set(0, 0, 0); P.vel.set(0, 0, 0); P.yaw = 0; g.atkCd = 0;
        if (idx != null) { w.chains.go(idx ? 'grace' : 'off', 1); w.chainIdx = idx - 1; }
        P.startAttack(slot);
        let verts = 0, glint = 0, dust = 0;
        while (P.atkT >= 0) { await frame(); verts = Math.max(verts, bladeTrailInfo().verts); glint = Math.max(glint, count('glint')); dust = Math.max(dust, count('dust')); }
        for (let i = 0; i < 30; i++) await frame();
        return {verts, glint, dust, after: bladeTrailInfo().visible};
      };
      const out = {slash: await watch('primary', 0), back: await watch('primary', 1), fin: await watch('primary', 2), bash: await watch('secondary')};
      __T.arm('spear'); for (let i = 0; i < 90; i++) await frame();
      out.spear = await watch('primary', 0);
      return out;
    });
    for (const k of ['slash', 'back', 'fin']) assert(r[k].verts > 30 && r[k].glint > 0 && !r[k].after, 'scia della spada (' + k + '): ' + JSON.stringify(r));
    assert(r.slash.dust === 0 && r.back.dust === 0 && r.fin.dust >= 10, 'polvere solo sulla chiusura: ' + JSON.stringify(r));
    assert(r.bash.verts === 0 && r.spear.verts === 0, 'niente scia sul colpo d elsa e con la lancia: ' + JSON.stringify(r));
  },
  async 'lancia: linee di velocità e onda in punta su affondo e raffica, nastro con scintille e polvere sulla spazzata, niente sul giavellotto'(pg) {
    await play(pg, true);
    const r = await pg.evaluate(async () => {
      const {bladeTrailInfo} = await import('/src/fx/bladeTrail.js');
      const {spearFxInfo} = await import('/src/fx/spearFx.js');
      const {fxPool} = await import('/src/fx/instanced.js');
      const g = __T.game, P = __T.P, frame = () => new Promise(r => requestAnimationFrame(r));
      const count = pal => fxPool.ghosts.filter(m => m.visible && m.userData.pal === pal).length;
      __T.arm('spear'); for (let i = 0; i < 90; i++) await frame();
      g.waves.phase = 'pause'; g.waves.t = 1e9;   // niente nemici
      for (const e of __T.enemies) { e.active = false; e.m.g.visible = false; }
      __T.elv.flame = __T.elv.ice = __T.elv.thunder = 0; P.weapon.lv = 5;
      const watch = async (slot, idx) => {
        const w = P.weapon; P.pos.set(5, 0, 0);   // lontano dal teschio al centro P.vel.set(0, 0, 0); P.yaw = 0; g.atkCd = 0;
        if (idx != null) { w.chains.go(idx ? 'grace' : 'off', 1); w.chainIdx = idx - 1; }
        P.startAttack(slot);
        let ribbon = 0, lines = 0, waves = 0, glint = 0, dust = 0;
        for (let i = 0; i < 80 && (P.atkT >= 0 || i < 5); i++) { await frame(); const f = spearFxInfo();
          ribbon = Math.max(ribbon, bladeTrailInfo().verts); lines = Math.max(lines, f.lines); waves += f.waves ? 0 : 0; waves = Math.max(waves, f.waves);
          glint = Math.max(glint, count('glint')); dust = Math.max(dust, count('dust')); }
        for (let i = 0; i < 30; i++) await frame();
        return {ribbon, lines, waves, glint, dust, after: spearFxInfo().verts + bladeTrailInfo().verts};
      };
      return {thrust: await watch('primary', 0), flurry: await watch('primary', 1), sweep: await watch('primary', 2), jav: await watch('secondary')};
    });
    for (const k of ['thrust', 'flurry']) assert(r[k].lines >= 3 && r[k].waves >= 1 && r[k].glint > 0 && r[k].ribbon === 0 && r[k].dust === 0 && r[k].after === 0, 'colpo di punta (' + k + '): ' + JSON.stringify(r));
    assert(r.flurry.waves >= 2, 'un onda per affondo della raffica: ' + JSON.stringify(r));
    assert(r.sweep.ribbon > 20 && r.sweep.glint > 0 && r.sweep.dust >= 8 && r.sweep.lines === 0 && r.sweep.waves === 0 && r.sweep.after === 0, 'spazzata: ' + JSON.stringify(r));
    assert(r.jav.ribbon === 0 && r.jav.lines === 0 && r.jav.waves === 0, 'niente effetti di mischia sul giavellotto: ' + JSON.stringify(r));
  },
  async 'martello: nastro sulla testa e polvere con sassi su colpo a terra (anche sulle scosse) e giro, senza scintille'(pg) {
    await play(pg, true);
    const r = await pg.evaluate(async () => {
      const {bladeTrailInfo} = await import('/src/fx/bladeTrail.js');
      const {fxPool, solidPool} = await import('/src/fx/instanced.js');
      const g = __T.game, P = __T.P, frame = () => new Promise(r => requestAnimationFrame(r));
      const count = pal => fxPool.ghosts.filter(m => m.visible && m.userData.pal === pal).length;
      __T.arm('hammer'); for (let i = 0; i < 90; i++) await frame();
      g.waves.phase = 'pause'; g.waves.t = 1e9;   // niente nemici
      for (const e of __T.enemies) { e.active = false; e.m.g.visible = false; }
      __T.elv.flame = __T.elv.ice = __T.elv.thunder = 0;
      const watch = async (slot, lv) => {
        const w = P.weapon; w.lv = lv; P.pos.set(5, 0, 0); P.vel.set(0, 0, 0); P.yaw = -Math.PI / 2; g.atkCd = 0;   // lontano dal teschio al centro (aprirebbe i favor), rivolto verso il centro: le scosse restano sull'arena
        for (let i = 0; i < 60; i++) await frame();
        P.startAttack(slot);
        let ribbon = 0, glint = 0, dust = [];
        for (let i = 0; i < 110; i++) { await frame();
          ribbon = Math.max(ribbon, bladeTrailInfo().verts); glint = Math.max(glint, count('glint')); dust.push(count('dust')); }
        return {ribbon, glint, dust: Math.max(...dust), late: Math.max(...dust.slice(40, 90))};
      };
      return {stomp: await watch('primary', 0), waves: await watch('primary', 4), spin: await watch('secondary', 0)};
    });
    assert(r.stomp.ribbon > 20 && r.stomp.dust >= 25 && r.stomp.glint === 0, 'colpo a terra: ' + JSON.stringify(r));
    assert(r.waves.dust >= r.stomp.dust + 20, 'sbuffi anche sulle scosse: ' + JSON.stringify(r));   // (a tempo variabile: si confronta il picco)
    assert(r.spin.ribbon > 20 && r.spin.dust >= 8 && r.spin.glint === 0, 'giro: ' + JSON.stringify(r));
  },
  async 'mouse: click sinistro attacca'(pg) {
    await play(pg);
    await pg.mouse.click(600, 200);
    assert(await pg.T(() => __T.atkBuf > 0 || __T.P.atkT >= 0), 'attacco non partito');
  },
  async 'attacco: tap = fendente, tenuto = colpo d\'elsa (spinta, niente danno)'(pg) {
    await play(pg);
    const b = await pg.locator('#atk').boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2;
    await pg.mouse.move(x, y); await pg.mouse.down(); await sleep(30); await pg.mouse.up();
    await pg.until(() => __T.P.atkT >= 0);
    assert(await pg.T(() => __T.P.attack.kind) === 'slash', 'il tap deve dare il fendente');
    await pg.until(() => __T.P.atkT < 0 && __T.game.atkCd <= 0);
    await pg.T(() => { __T.spawnEnemyAt('fighter', 0, 0); });
    await sleep(700);
    await pg.T(() => { const e = __T.enemies.find(e => e.active); e.pos.set(0, 0, 2.1); e.vel.set(0, 0, 0); e.cd = 9; __T.P.pos.set(0, 0, 0); __T.P.yaw = 0; });
    await pg.mouse.down();
    await pg.until(() => __T.P.atkT >= 0);
    assert(await pg.T(() => __T.P.attack.kind) === 'bash', 'tenendo premuto deve partire il colpo d\'elsa');
    await pg.until(() => __T.P.atkT < 0);
    await pg.mouse.up();
    const r = await pg.T(() => { const e = __T.enemies.find(e => e.active); return {hp: e.hp, max: e.arch.hp, z: e.pos.z}; });
    assert(r.hp === r.max && r.z > 4, JSON.stringify(r));
  },
  async 'secondaria di ogni arma: bagliore all\'impugnatura (carica, poi lampo quando parte) e stellina sul tasto d\'attacco; mai sul tocco'(pg) {
    await play(pg, true);
    const r = await pg.evaluate(async () => {
      const P = __T.P, g = __T.game, out = {};
      for (const d of __T.enemies) { d.active = false; d.m.g.visible = false; }
      const run = slot => new Promise(res => {
        const W = P.weapon;
        document.querySelector('#atk .atkflare')?.classList.remove('lit');
        P.pos.set(0, 0, 0); P.vel.set(0, 0, 0); P.yaw = 0; W.chains.go('off'); g.atkCd = 0; P.startAttack(slot);
        const a = P.attack, f = W.flare, o = {glow: false, star: null, rel: +a.releaseAt.toFixed(2), near: null, btn: !!document.querySelector('#atk .atkflare.lit')};   // stellina sul tasto d'attacco
        const t = () => {
          const v = new THREE.Vector3(); P.m.sword.getWorldPosition(v);
          o.glow = o.glow || f.glow.visible;
          if (f.star.visible && o.star == null) { o.star = +P.atkT.toFixed(3); o.near = +f.star.position.distanceTo(v).toFixed(2); }   // primo frame del lampo: all'impugnatura
          if (P.attack !== a || P.atkT < 0) { if (f.star.visible && o.star == null) o.star = 99; return res(o); }
          requestAnimationFrame(t);
        };
        t();
      });
      for (const w of ['sword', 'spear', 'hammer']) {
        __T.arm(w); await new Promise(r => setTimeout(r, 200));
        const tap = await run('primary'); await new Promise(r => setTimeout(r, 900));
        const hold = await run('secondary'); await new Promise(r => setTimeout(r, 900));
        out[w] = {tap, hold};
      }
      return out;
    });
    for (const w of ['sword', 'spear', 'hammer']) {
      const {tap, hold} = r[w];
      assert(tap.star == null && !tap.glow && !tap.btn, w + ': il tocco non ha il bagliore né la stellina sul tasto: ' + JSON.stringify(r[w]));
      assert(hold.btn, w + ': stellina accesa sul tasto d\'attacco: ' + JSON.stringify(r[w]));
      assert(hold.star != null && hold.star >= hold.rel && hold.star < hold.rel + 0.1 && hold.near < 0.05, w + ': lampo all\'impugnatura quando la secondaria parte: ' + JSON.stringify(r[w]));
    }
    assert(r.spear.hold.glow, 'giavellotto: luce in carica nella mano: ' + JSON.stringify(r.spear));
  },
  async 'lancia: affondo lungo e stretto, giavellotto (secondario) che spinge senza danno, con rinculo all indietro, e respinge le frecce'(pg) {
    await play(pg, true);
    await pg.T(() => __T.arm('spear'));
    const v = await pg.T(() => ({kind: __T.P.weapon.id, spear: __T.P.weapon.mesh.visible, sword: __T.P.m.swordMesh.visible}));
    assert(v.kind === 'spear' && v.spear && !v.sword, 'lancia non impugnata: ' + JSON.stringify(v));
    await pg.T(() => { __T.spawnEnemyAt('fighter', 0, 4.6); __T.spawnEnemyAt('fighter', 2.2, 1.6); });
    const a = await pg.T(() => {
      const P = __T.P; P.pos.set(0, 0, 0); P.yaw = 0;
      const [far, side] = __T.enemies.filter(e => e.active);
      far.pos.set(0, 0, 4.6); side.pos.set(2.2, 0, 1.6);   // lontano in linea (oltre la spada) / di lato (dentro l'arco della spada)
      const h = [far.hp, side.hp]; __T.playerHits();
      return {far: h[0] - far.hp, side: h[1] - side.hp};
    });
    assert(a.far === 1 && a.side === 0, 'affondo: ' + JSON.stringify(a));
    // secondario: giavellotto (al lancio il player rincula all'indietro, ~3.7 m), il primo nemico sulla linea viene spinto via senza danno, chi è dietro di lui no
    const r = await pg.evaluate(async () => {
      for (const d of __T.enemies) { d.active = false; d.m.g.visible = false; }
      __T.spawnEnemyAt('slime', 0, 5); __T.spawnEnemyAt('slime', 0, 8);
      await new Promise(r => setTimeout(r, 250));
      const es = __T.enemies.filter(e => e.active), P = __T.P;
      const sh = es.map(() => 0);   // spinte del giavellotto (il secondo può comunque essere urtato dal primo che vola)
      es.forEach((e, i) => { e.pos.set(0, 0, 5 + i * 3); e.vel.set(0, 0, 0); e.cd = 9; e.hp = 9; const f = e.shove.bind(e); e.shove = (...a) => { sh[i]++; return f(...a); }; });
      P.pos.set(0, 0, 0); P.yaw = 0; P.vel.set(0, 0, 0); P.inv = 9; __T.game.atkCd = 0; P.startAttack('secondary');
      const kind = P.attack.kind, v = es.map(() => 0); let moved = 0, early = 0;
      await new Promise(r => { const t = () => { es.forEach((e, i) => { v[i] = Math.max(v[i], Math.hypot(e.vel.x, e.vel.z)); }); moved = Math.max(moved, Math.hypot(P.pos.x, P.pos.z));
        if (P.atkT >= 0 && P.atkT < 0.2) early = Math.max(early, Math.hypot(P.pos.x, P.pos.z));   // prima del lancio: fermo
        (P.atkT < 0 && !P.weapon.attacks.secondary.jav.on) ? r() : requestAnimationFrame(t); }; t(); });
      es.forEach(e => delete e.shove);
      return {kind, v: v.map(x => +x.toFixed(1)), sh, hp: es.map(e => e.hp), moved: +moved.toFixed(2), early: +early.toFixed(2), back: +P.pos.z.toFixed(2), side: +P.pos.x.toFixed(2), stun: es.map(e => e.has('stunned'))};
    });
    assert(r.kind === 'javelin', 'secondario: ' + JSON.stringify(r));
    assert(r.v[0] > 15 && r.sh.join() === '1,0' && r.hp.join() === '9,9' && r.stun.join() === 'false,false', 'giavellotto: ' + JSON.stringify(r));
    assert(r.early < 0.1 && r.back < -3 && r.back > -4.5 && Math.abs(r.side) < 0.2, 'rinculo all\'indietro al lancio (~3.7 m con lo scivolamento, fermo durante la carica): ' + JSON.stringify(r));
    // le frecce toccate dal giavellotto vengono respinte
    const defl = await pg.evaluate(async () => {
      const A = await import('/src/entities/enemies/arrows.js');
      for (const e of __T.enemies) { e.active = false; e.m.g.visible = false; }
      __T.P.pos.set(0, 0, 0); __T.spawnEnemyAt('archer', 0, 14);
      const archer = __T.enemies.find(e => e.active);
      return await new Promise(res => {
        const t0 = performance.now();
        const tick = () => {
          __T.P.inv = 5;
          for (const e of __T.enemies) if (e.active && e !== archer) { e.active = false; e.m.g.visible = false; }
          const a = A.arrows.find(a => a.on && !a.deflected && !a.fall);
          if (a && Math.hypot(a.g.position.x, a.g.position.z) < 9) {
            const P = __T.P; P.pos.set(0, 0, 0); P.vel.set(0, 0, 0); P.yaw = Math.atan2(a.g.position.x, a.g.position.z);
            __T.game.atkCd = 0; P.startAttack('secondary');
            // distanza fissa sulla linea del lancio (la mira assistita può aver girato il player; sotto carico i frame saltano)
            a.g.position.x = Math.sin(P.yaw) * 6; a.g.position.z = Math.cos(P.yaw) * 6;
            const sp = a.v.length(); a.v.set(-Math.sin(P.yaw) * sp, 0, -Math.cos(P.yaw) * sp);
            const j = P.weapon.attacks.secondary.jav;
            const done = () => (P.atkT < 0 && !j.on) ? res(A.arrows.some(x => x.deflected)) : requestAnimationFrame(done);
            return requestAnimationFrame(done);
          }
          if (performance.now() - t0 > 20000) return res('timeout');
          requestAnimationFrame(tick);
        };
        tick();
      });
    });
    assert(defl === true, 'il giavellotto deve respingere le frecce: ' + defl);
    // posa diversa dall'affondo: lancia sopra la spalla (braccio alto); il bagliore della secondaria ha il suo test
    const ps = await pg.evaluate(async () => {
      const P = __T.P, W = P.weapon, g = __T.game, out = {};
      for (const d of __T.enemies) { d.active = false; d.m.g.visible = false; }
      const run = slot => new Promise(res => {
        P.pos.set(0, 0, 0); P.vel.set(0, 0, 0); P.yaw = 0; W.chains.go('off'); g.atkCd = 0; P.startAttack(slot);
        const a = P.attack, o = {arm: 0};
        const t = () => {
          if (P.attack !== a || P.atkT < 0) return res(o);
          o.arm = Math.min(o.arm, P.m.armR.rotation.x);
          requestAnimationFrame(t);
        };
        t();
      });
      out.tap = await run('primary');
      await new Promise(r => setTimeout(r, 900));
      out.hold = await run('secondary');
      return out;
    });
    assert(ps.tap.arm > -2 && ps.hold.arm < -2.6, 'il giavellotto non alza la lancia sopra la spalla (l\'affondo no): ' + JSON.stringify(ps));
  },
  async 'martello: colpo a terra (primario, spinta ridotta a segno, piena se parato), giro senza danno (secondario), scudo sulla schiena'(pg) {
    await play(pg);
    await pg.T(() => __T.arm('hammer'));
    const v = await pg.T(() => ({id: __T.P.weapon.id, ham: __T.P.weapon.mesh.visible, sword: __T.P.m.swordMesh.visible, back: __T.P.shieldBack}));
    assert(v.id === 'hammer' && v.ham && !v.sword && v.back, 'martello non impugnato: ' + JSON.stringify(v));
    // primario: colpo a terra davanti, danno, spinta fortissima, recupero lungo; chi è dietro non viene toccato
    const st = await pg.T(() => {
      const P = __T.P; P.pos.set(0, 0, 0); P.yaw = 0; P.vel.set(0, 0, 0); P.stun = 0;
      for (const d of __T.enemies) if (d.active) d.active = false, d.m.g.visible = false;
      __T.spawnEnemyAt('fighter', 0, 3); __T.spawnEnemyAt('fighter', 0, -2.2);
      const [a, b] = __T.enemies.filter(e => e.active);
      a.pos.set(0.5, 0, 3); b.pos.set(0, 0, -2.2); for (const e of [a, b]) { e.vel.set(0, 0, 0); e.cd = 9; e.stun = 0; }
      window._st = [a, b]; window._sthp = [a.hp, b.hp];
      window._stv = null; __T.game.events.on('hitLanded', () => { if (!_stv) _stv = _st.map(e => Math.hypot(e.vel.x, e.vel.z)); });
      __T.game.atkCd = 0; P.startAttack('primary');
      return {kind: P.attack.kind, dur: P.attack.duration, cd: __T.game.atkCd};
    });
    assert(st.kind === 'stomp' && st.dur > 0.8 && st.cd > 1, 'primario: ' + JSON.stringify(st));
    await pg.until(() => __T.P.atkT >= 0.4);
    const sr = await pg.T(() => ({hp: _st.map((e, i) => _sthp[i] - e.hp), v: _stv}));
    assert(sr.hp[0] === 1 && sr.hp[1] === 0 && sr.v && sr.v[0] > 12 && sr.v[0] < 24 && sr.v[1] < 1, 'colpo a terra (a segno: spinta ridotta): ' + JSON.stringify(sr));
    await pg.until(() => __T.P.atkT < 0);
    // addosso al player (dietro il centro dell'area): spinto via dal player, non verso di lui
    const near = await pg.T(() => {
      const P = __T.P, e = _st[0]; P.pos.set(0, 0, 0); P.yaw = 0; P.vel.set(0, 0, 0);
      e.pos.set(0.3, 0, 0.9); e.vel.set(0, 0, 0); e.hitId = -9; e.stun = 0; e.hp = 9; __T.game.atkId++;
      __T.P.weapon.attacks.primary.hit(P);
      return {vz: e.vel.z, vx: e.vel.x};
    });
    assert(near.vz > 10, 'spinta da vicino: ' + JSON.stringify(near));
    // carica del colpo a terra: lo stick gira ancora il player, poco; dopo l'impatto no
    const tr = await pg.T(() => {
      const P = __T.P, a = P.weapon.attacks.primary; P.yaw = 0;
      a.phases.go('raise'); for (let i = 0; i < 10; i++) a.steer(P, 0.02, 1, 0);
      const during = P.yaw; a.phases.go('recover'); a.steer(P, 0.1, 1, 0);
      return {during, after: P.yaw}; });
    assert(tr.during > 0.5 && tr.during < 0.8 && tr.after === tr.during, 'rotazione in carica: ' + JSON.stringify(tr));
    // si para: lo scudo del Knight prende il colpo (niente danno), ma la spinta arriva lo stesso
    const k = await pg.T(() => {
      const P = __T.P; P.pos.set(0, 0, 0); P.yaw = 0; P.vel.set(0, 0, 0);
      for (const d of __T.enemies) if (d.active) d.active = false, d.m.g.visible = false;
      __T.spawnEnemyAt('knight', 0, 3);
      const k = __T.enemies.find(e => e.active && e.type === 'knight');
      k.pos.set(0, 0, 3); k.vel.set(0, 0, 0); k.yaw = Math.PI; k.ai = 'approach'; k.cd = 9; k.hitId = -9; __T.game.atkId++;
      const hp = k.hp, sh = k.shieldHp; __T.playerHits();
      return {dhp: hp - k.hp, dsh: sh - k.shieldHp, v: Math.hypot(k.vel.x, k.vel.z)};
    });
    assert(k.dhp === 0 && k.dsh === 1 && k.v > 30, 'colpo a terra sullo scudo: ' + JSON.stringify(k));
    // scudo sulla schiena: para da dietro, non davanti
    const c = await pg.T(() => {
      const P = __T.P; P.shieldHp = 3; P.inv = 0; P.yaw = 0; P.teeterT = -1;
      __T.hurtPlayer(0, 1); const back = P.shieldHp; P.inv = 0;
      __T.hurtPlayer(0, -1); return {back, front: P.shieldHp};
    });
    assert(c.back === 2 && c.front === 2, 'scudo: ' + JSON.stringify(c));
    // secondario: giro a 360°, nessun danno, spinge davanti e dietro, non oltre il raggio; ci si muove mentre gira
    const sp = await pg.evaluate(async () => {
      const P = __T.P, g = __T.game, orig = g.input.move; P.pos.set(0, 0, 0); P.yaw = 0; P.vel.set(0, 0, 0); P.stun = 0; P.shieldHp = 0;
      for (const d of __T.enemies) if (d.active) d.active = false, d.m.g.visible = false;
      __T.spawnEnemyAt('fighter', 1.5, 2.3); __T.spawnEnemyAt('fighter', -0.7, -2.7); __T.spawnEnemyAt('fighter', -6.5, 0);
      await new Promise(r => setTimeout(r, 250));
      const es = __T.enemies.filter(e => e.active);
      [[1.5, 2.3], [-0.7, -2.7], [-6.5, 0]].forEach(([x, z], i) => { es[i].pos.set(x, 0, z); es[i].vel.set(0, 0, 0); es[i].cd = 9; es[i].stun = 9; });
      const hp = es.map(e => e.hp), vmax = [0, 0, 0];
      P.pos.set(0, 0, 0); P.vel.set(0, 0, 0); g.atkCd = 0; g.input.move = () => ({x: 1, z: 0});
      P.startAttack('secondary'); const kind = P.attack.kind, x0 = P.pos.x;
      await new Promise(r => { const t = () => { es.forEach((e, i) => vmax[i] = Math.max(vmax[i], Math.hypot(e.vel.x, e.vel.z))); P.atkT < 0 ? r() : requestAnimationFrame(t); }; t(); });
      g.input.move = orig;
      return {kind, d: es.map((e, i) => hp[i] - e.hp), v: vmax, dx: P.pos.x - x0, cd: g.atkCd};
    });
    assert(sp.kind === 'spin' && sp.d.join() === '0,0,0' && sp.v[0] > 20 && sp.v[1] > 20 && sp.v[2] < 1, 'giro: ' + JSON.stringify(sp));
    assert(sp.dx > 1.5, 'movimento durante il giro: ' + JSON.stringify(sp));
  },
  async 'spada potenziata: 5 livelli dal favor, combo a tre colpi, tenuto a metà combo, onda d\'urto'(pg) {
    await play(pg, true);
    const b = await pg.locator('#atk').boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2;
    await pg.mouse.move(x, y);
    const tap = async () => { await pg.mouse.down(); await sleep(30); await pg.mouse.up(); };
    const reset = () => pg.T(() => { __T.P.pos.set(0, 0, 0); __T.P.vel.set(0, 0, 0); __T.P.yaw = 0; for (const e of __T.enemies) { e.active = false; e.m.g.visible = false; } });
    // livello 0: niente combo, il secondo tocco aspetta il cooldown
    await tap(); await pg.waitForFunction(() => __T.P.attack?.kind === 'slash' && __T.P.atkT > 0.22, null, {timeout: 15000, polling: 'raf'});   // istante breve: si guarda a ogni fotogramma
    await tap(); await sleep(250);
    assert(await pg.T(() => __T.P.attack.kind === 'slash' && __T.P.weapon.chainOpen(__T.P) === false), 'combo senza favor');
    await pg.until(() => __T.P.atkT < 0 && __T.game.atkCd <= 0);
    // il favor esce nel primo slot con il nome del prossimo livello
    const names = [];
    for (let lv = 1; lv <= 5; lv++) {
      await pg.T(() => { const F = __T.game.favors; F.pool = []; F.support = [F.get('heart')]; __T.openFavor(); });   // solo le schede dell'arma (e Heart)
      const c = await pg.T(() => ({first: document.querySelector('#favcards .fcard').dataset.id, name: document.querySelector('.fcard[data-id="sword"] .fname').textContent,
        on: document.querySelectorAll('.fcard[data-id="sword"] .pip.on').length}));
      assert(c.first === 'sword' && c.on === lv - 1, 'scheda Sword lv' + lv + ': ' + JSON.stringify(c));
      names.push(c.name);
      await pg.click('.fcard[data-id="sword"]');
      assert(await pg.T(() => __T.P.weapon.lv) === lv, 'livello spada non applicato');
      if (lv === 1) {   // fendente ampio: colpisce più lontano della portata base (3.2)
        await reset(); await pg.T(() => { __T.spawnEnemyAt('fighter', 0, 3.6); const e = __T.enemies.find(e => e.active); e.cd = 9; });
        await sleep(250); await pg.T(() => { const e = __T.enemies.find(e => e.active); e.pos.set(0, 0, 3.6); e.vel.set(0, 0, 0); __T.P.yaw = 0; });
        await tap(); await pg.until(() => __T.P.atkT < 0 && __T.game.atkCd <= 0);
        const e = await pg.T(() => { const e = __T.enemies.find(e => e.arch === __T.enemies.find(x => x.active)?.arch && e.active); return e ? e.hp : -1; });
        assert(e !== -1 && e < (await pg.T(() => __T.enemies.find(e => e.active).arch.hp)), 'fendente ampio non arriva a 3.6 m');
        await reset();
      }
    }
    assert(names.join(',') === 'Wide Slash,Backhand,Wide Backhand,Finisher,Gale Finisher', 'nomi: ' + names);
    await pg.T(() => { const F = __T.game.favors; F.pool = []; F.support = [F.get('heart')]; __T.openFavor(); });   // solo le schede dell'arma (e Heart)
    assert(await pg.T(() => !document.querySelector('.fcard[data-id="sword"]')), 'scheda Sword ancora presente al massimo');
    await pg.click('.fcard[data-id="heart"]');
    await pg.until(() => __T.P.atkT < 0 && __T.game.atkCd <= 0);
    // combo completa: i colpi concatenati partono prima che finisca il cooldown
    await reset();
    const kinds = [];
    await tap(); await pg.until(() => __T.P.attack?.kind === 'slash' && __T.P.atkT > 0.12); kinds.push('slash');
    await tap(); await pg.until(() => __T.P.attack?.kind === 'backslash');
    kinds.push('backslash'); const cd1 = await pg.T(() => __T.game.atkCd);
    await pg.until(() => __T.P.atkT > 0.1);
    await tap(); await pg.until(() => __T.P.attack?.kind === 'finisher');
    assert(cd1 > 0.2, 'il rovescio ha aspettato il cooldown: ' + cd1);
    await pg.until(() => __T.P.atkT > 0.2);   // tardi nella chiusura (dura 0.36 s: una soglia più alta si può saltare tra due frame)
    await tap(); await sleep(200);
    assert(await pg.T(() => __T.P.attack.kind === 'finisher' && __T.game.atkCd > 0), 'dopo la chiusura la combo deve fermarsi');
    await pg.until(() => __T.P.atkT < 0 && __T.game.atkCd <= 0);
    // tenuto a metà combo: il colpo d'elsa chiude la combo senza aspettare il cooldown
    await tap(); await pg.until(() => __T.P.attack?.kind === 'slash' && __T.P.atkT > 0.05);
    await pg.mouse.down(); await pg.until(() => __T.P.attack?.kind === 'bash');
    const cdB = await pg.T(() => __T.game.atkCdMax - __T.game.atkCd);
    await pg.mouse.up();
    await pg.until(() => __T.P.atkT < 0 && __T.game.atkCd <= 0);
    // onda d'urto: un nemico oltre la portata della chiusura viene spinto via, senza danno
    await reset();
    await pg.T(() => { __T.spawnEnemyAt('fighter', 0, 7); }); await sleep(250);
    await pg.T(() => { const e = __T.enemies.find(e => e.active); e.pos.set(0, 0, 7); e.vel.set(0, 0, 0); e.cd = 9; __T.P.pos.set(0, 0, -2); __T.P.yaw = 0;
      window.__gv = 0; __T.game.events.on('shoveLanded', () => { const e = __T.enemies.find(e => e.active); window.__gv = Math.max(window.__gv, Math.hypot(e.vel.x, e.vel.z)); }); });
    await tap(); await pg.until(() => __T.P.attack?.kind === 'slash' && __T.P.atkT > 0.12);
    await tap(); await pg.until(() => __T.P.attack?.kind === 'backslash' && __T.P.atkT > 0.1);
    // oltre la punta dell'affondo (~5.2 m dopo lo slancio), dentro l'onda (7.5 m)
    await pg.T(() => { const e = __T.enemies.find(e => e.active); e.pos.set(0, 0, __T.P.pos.z + 7.5); e.vel.set(0, 0, 0); });
    await tap(); await pg.until(() => __T.P.attack?.kind === 'finisher');
    await pg.until(() => window.__gv > 0, null, 5000);
    const g = await pg.T(() => { const e = __T.enemies.find(e => e.active) || __T.enemies.find(e => e.arch); return {hp: e.hp, max: e.arch.hp, v: window.__gv}; });
    assert(g.hp === g.max && g.v > 15, 'onda d\'urto: ' + JSON.stringify(g));
    assert(cdB < 0.6, 'il colpo d\'elsa ha aspettato il cooldown');
  },
  async 'spada: la chiusura è un affondo frontale (rettangolo come la lancia), al livello 5 con un\'onda d\'urto stretta'(pg) {
    await play(pg, true);
    const fin = (lv, spots) => pg.evaluate(async ([lv, spots]) => {
      const g = __T.game, P = __T.P, W = P.weapon;
      for (const e of __T.enemies) { e.active = false; e.m.g.visible = false; }
      const es = [];
      for (const [x, z] of spots) { __T.spawnEnemyAt('slime', x, z); es.push(__T.enemies.find(o => o.active && !es.includes(o))); }
      await new Promise(r => setTimeout(r, 250));
      const hold = () => es.forEach((e, i) => { e.pos.set(spots[i][0], 0, spots[i][1]); });
      es.forEach(e => { e.hp = 20; e.cd = 9; e.vel.set(0, 0, 0); }); hold();
      W.lv = lv; W.chains.go('grace', 1); W.chainIdx = 1;   // terzo colpo della combo
      P.pos.set(0, 0, 0); P.vel.set(0, 0, 0); P.yaw = 0; P.inv = 9; g.atkCd = 0;
      P.startAttack('primary');
      const kind = P.attack.kind, sp = es.map(() => 0);
      await new Promise(r => { const t = () => {
        es.forEach((e, i) => { sp[i] = Math.max(sp[i], Math.hypot(e.vel.x, e.vel.z)); e.vel.set(0, 0, 0); }); hold();
        (P.atkT < 0 && W.gale.t < 0) ? r() : requestAnimationFrame(t); }; t(); });
      const out = {kind, hit: es.map(e => e.hp < 20), shove: sp.map(v => +v.toFixed(1))};
      for (const e of es) { e.active = false; e.m.g.visible = false; }
      return out;
    }, [lv, spots]);
    // livello 4: davanti a 4.2 m (oltre la portata del fendente) sì; di lato a 1.7 m e dietro no
    const a = await fin(4, [[0, 4.2], [1.7, 2.2], [0, -1.5]]);
    assert(a.kind === 'finisher' && a.hit.join() === 'true,false,false', 'affondo: ' + JSON.stringify(a));
    // livello 5: oltre la punta, dritto davanti, l'onda spinge senza danno; a 35° di lato non arriva (stretta)
    const b = await fin(5, [[0, 7.2], [3.44, 4.9]]);
    assert(b.hit.join() === 'false,false' && b.shove[0] > 10 && b.shove[1] < 1, 'onda d\'urto stretta: ' + JSON.stringify(b));
  },
  async 'spada: i colpi che feriscono mostrano il limite del danno, anche quando i favor lo allargano, il viola pieno resta alle spinte'(pg) {
    await play(pg, true);
    const r = await pg.evaluate(async () => {
      const g = __T.game, P = __T.P, W = P.weapon, out = {};
      for (const e of __T.enemies) { e.active = false; e.m.g.visible = false; }
      W.lv = 5; W.bashLv = 3;
      const go = async (key, idx, slot, wrath) => {
        W.chains.go('off'); if (idx > 0) { W.chains.go('grace', 1); W.chainIdx = idx - 1; }
        P.pos.set(0, 0, 0); P.vel.set(0, 0, 0); P.inv = 9; g.atkCd = 0; if (wrath) P.statuses.add(new __T.Wrath());
        P.startAttack(slot);
        const a = P.attack, o = out[key] = {kind: a.kind, edge: 0, r: 0, flat: 0, col: 0};
        await new Promise(r => { const t = () => {
          if (a.edge && a.edge.g.visible) { o.edge = Math.max(o.edge, a.edge.mat.uniforms.opacity.value); o.r = a.edge.g.scale.x; o.reach = a.reach; o.half = a.edge.mat.uniforms.halfA.value; o.col = a.edge.mat.uniforms.color.value.getHex(); }
          if (a.arc && a.arc.mat) o.flat = Math.max(o.flat, a.arc.mat.opacity);
          P.atkT < 0 ? r() : requestAnimationFrame(t); }; t(); });
        await new Promise(r => setTimeout(r, 400));
        o.after = a.edge ? a.edge.g.visible : a.arc.mat.opacity > 0;
      };
      W.lv = 0; await go('base', 0, 'primary'); W.lv = 1; await go('wide', 0, 'primary'); W.lv = 5;
      await go('slash', 0, 'primary'); await go('backslash', 1, 'primary'); await go('finisher', 2, 'primary');
      await go('bash', 0, 'secondary'); await go('wrath', 0, 'primary', true);
      return out;
    });
    for (const k of ['slash', 'backslash', 'finisher']) {
      const o = r[k];
      assert(o.kind === k && o.edge > 0.9 && Math.abs(o.r - o.reach) < 1e-6 && !o.after, k + ', bordo sul limite del danno: ' + JSON.stringify(o));
    }
    assert(r.wide.r > r.base.r * 1.15 && r.wide.half > r.base.half * 1.25, 'il livello 1 allarga il segno a terra: ' + JSON.stringify([r.base, r.wide]));
    assert(r.bash.kind === 'bash' && r.bash.flat > 0.5 && r.bash.edge === 0 && !r.bash.after, 'colpo d\'elsa, arco viola: ' + JSON.stringify(r.bash));
    assert(r.wrath.col === 0xff3a24 && r.slash.col !== r.wrath.col, 'con la Furia il segno è rosso: ' + JSON.stringify(r.wrath));
  },
  async 'lancia: affondo, raffica e spazzata mostrano il limite del danno, anche quando i favor lo allargano, rosso con la Furia'(pg) {
    await play(pg, true);
    const r = await pg.evaluate(async () => {
      __T.arm('spear');
      const g = __T.game, P = __T.P, W = P.weapon, out = {};
      g.waves.phase = 'pause'; g.waves.t = 1e9;
      for (const e of __T.enemies) { e.active = false; e.m.g.visible = false; }
      const go = async (key, lv, idx, wrath) => {
        W.setLevel('primary', lv); W.chains.go('off'); if (idx > 0) { W.chains.go('grace', 1); W.chainIdx = idx - 1; }
        P.pos.set(0, 0, 0); P.vel.set(0, 0, 0); P.inv = 9; g.atkCd = 0;
        if (wrath) P.statuses.add(new __T.Wrath()); else P.statuses.remove('wrath');
        P.startAttack('primary');
        const a = P.attack, u = a.edge.mat.uniforms, o = out[key] = {kind: a.kind, edge: 0, pulses: 0, gale: false};
        let was = 0;
        await new Promise(r => { const t = () => {
          const v = a.edge.g.visible ? u.opacity.value : 0;
          if (v > 0) Object.assign(o, {edge: Math.max(o.edge, v), r: a.edge.g.scale.x, mode: u.mode.value, half: u.halfA.value, w: u.w.value * a.edge.g.scale.x, col: u.color.value.getHex()});
          if (a.edge.g.visible && u.lead.value < was) o.pulses++; was = u.lead.value;
          if (a.gale && a.gale.g.visible) o.gale = true;
          P.atkT < 0 ? r() : requestAnimationFrame(t); }; t(); });
        await new Promise(r => setTimeout(r, 400));
        o.after = a.edge.g.visible;
      };
      await go('thrust', 0, 0); await go('long', 1, 0); await go('flurry', 4, 1); await go('sweep', 4, 2); await go('surge', 5, 2);
      for (const [k, i] of [['wThrust', 0], ['wFlurry', 1], ['wSweep', 2]]) await go(k, 5, i, true);
      return out;
    });
    const near = (a, b) => Math.abs(a - b) < 0.01, show = k => k + ': ' + JSON.stringify(r[k]);
    for (const k in r) assert(r[k].edge > 0.9 && !r[k].after, 'segno a terra, ' + show(k));
    assert(r.thrust.kind === 'thrust' && near(r.thrust.r, 5) && near(r.thrust.w, 0.9) && near(r.long.r, 6.5), 'affondo: ' + show('thrust') + show('long'));
    assert(r.flurry.kind === 'flurry' && near(r.flurry.r, 5.4) && near(r.flurry.half, 16 * Math.PI / 180) && r.flurry.pulses >= 2, show('flurry'));
    assert(r.sweep.kind === 'sweepStrike' && near(r.sweep.r, 3.6) && near(r.sweep.half, 80 * Math.PI / 180) && !r.sweep.gale && r.surge.gale, show('sweep') + show('surge'));
    for (const k of ['wThrust', 'wFlurry', 'wSweep']) assert(r[k].col === 0xff3a24 && r.sweep.col !== 0xff3a24, 'Furia, ' + show(k));
  },
  async 'martello: colpo a terra e scosse mostrano il cerchio esatto del danno, intero dall impatto, rosso con la Furia, il giro resta viola'(pg) {
    await play(pg, true);
    const r = await pg.evaluate(async () => {
      __T.arm('hammer');
      const g = __T.game, P = __T.P, W = P.weapon, S = W.attacks.primary, out = {};
      g.waves.phase = 'pause'; g.waves.t = 1e9;
      for (const e of __T.enemies) { e.active = false; e.m.g.visible = false; }
      const go = async (key, lv, slot, wrath) => {
        W.setLevel('primary', lv); P.pos.set(0, 0, -4); P.vel.set(0, 0, 0); P.yaw = 0; P.inv = 9; g.atkCd = 0;
        if (wrath) P.statuses.add(new __T.Wrath()); else P.statuses.remove('wrath');
        P.startAttack(slot);
        const o = out[key] = {areas: [], spin: false}; let end = 0;
        await new Promise(r => { const t = () => {
          S.edges.forEach((e, i) => { const u = e.mat.uniforms;
            if (e.g.visible && !o.areas[i]) o.areas[i] = {r: +e.g.scale.x.toFixed(3), z: +(e.g.position.z - P.pos.z).toFixed(1), first: u.opacity.value, mode: u.mode.value, col: u.color.value.getHex()}; });
          if (W.attacks.secondary.trail.g.visible) o.spin = true;
          if (P.atkT < 0 && !end) end = performance.now() + 900;
          end && performance.now() > end ? r() : requestAnimationFrame(t); }; t(); });
        o.after = S.edges.some(e => e.g.visible);
      };
      await go('base', 0, 'primary'); await go('wide', 1, 'primary'); await go('quake', 5, 'primary'); await go('wrath', 0, 'primary', true); await go('spin', 5, 'secondary');
      return out;
    });
    const s = JSON.stringify(r);
    assert(r.base.areas.length === 1 && r.base.areas[0].r === 3.6 && r.wide.areas[0].r === 4.5, 'raggio: ' + s);
    assert(r.quake.areas.map(a => a.r).join() === '4.5,3.2,3.2' && r.quake.areas[1].z > r.quake.areas[0].z + 3 && r.quake.areas[2].z > r.quake.areas[1].z + 3, 'scosse: ' + s);
    for (const k of ['base', 'wide', 'quake', 'wrath']) assert(r[k].areas.every(a => a.first > 0.9) && !r[k].after, k + ', segno a terra: ' + s);
    assert(r.wrath.areas[0].col === 0xff3a24 && r.base.areas[0].col !== 0xff3a24, 'Furia: ' + s);
    assert(r.spin.spin && !r.spin.areas.length, 'il giro spinge: niente bordo del danno: ' + s);
  },
  async 'colpo d\'elsa potenziato: scatto più lungo, impatto più forte, arco che respinge le frecce'(pg) {
    await play(pg, true);
    const dash = () => pg.evaluate(async () => {
      const P = __T.P; P.pos.set(0, 0, 0); P.vel.set(0, 0, 0); P.yaw = 0; __T.game.atkCd = 0; P.startAttack('secondary');
      await new Promise(r => { const t = () => P.atkT < 0 ? r() : requestAnimationFrame(t); t(); });
      return P.pos.z;
    });
    const d0 = await dash();
    const choose = async (name, desc) => {
      await pg.T(() => { const F = __T.game.favors; F.pool = []; F.support = [F.get('heart')]; __T.openFavor(); });   // solo le schede dell'arma (e Heart)
      const c = await pg.T(() => ({ids: [...document.querySelectorAll('#favcards .fcard')].map(c => c.dataset.id),
        name: document.querySelector('.fcard[data-id="pommel"] .fname').textContent, desc: document.querySelector('.fcard[data-id="pommel"] .fdesc')?.textContent}));
      assert(c.ids.join() === 'sword,pommel,heart' && c.name === name && c.desc.includes(desc), 'scheda Pommel: ' + JSON.stringify(c));
      await pg.click('.fcard[data-id="pommel"]');
    };
    await choose('Long Dash', 'farther');
    await pg.until(() => __T.P.atkT < 0);
    const d1 = await dash();
    // scatto lungo: 0.08 s in più a BASH_DASH_V (~1.4 m); con fotogrammi di durata variabile ci può essere un fotogramma in più o in meno
    assert(d1 > d0 + 0.7, 'scatto non più lungo: ' + d0.toFixed(2) + ' → ' + d1.toFixed(2));
    await choose('Heavy Impact', 'fly');
    const v = await pg.evaluate(async () => {
      const P = __T.P; __T.spawnEnemyAt('slime', 0, 2.2);
      await new Promise(r => setTimeout(r, 300));
      const e = __T.enemies.find(e => e.active); e.pos.set(0, 0, 2.2); e.vel.set(0, 0, 0); e.hp = 9;
      let v = 0; __T.game.events.on('shoveLanded', () => { v = Math.max(v, Math.hypot(e.vel.x, e.vel.z)); });
      P.pos.set(0, 0, 0); P.vel.set(0, 0, 0); P.yaw = 0; __T.game.atkCd = 0; P.startAttack('secondary');
      await new Promise(r => { const t = () => P.atkT < 0 ? r() : requestAnimationFrame(t); t(); });
      e.active = false; e.m.g.visible = false;
      return v;
    });
    assert(v > 26 * 1.4, 'impatto non più forte: ' + v);
    await choose('Guard Arc', 'reflects arrows');
    await pg.T(() => { const F = __T.game.favors; F.pool = []; F.support = [F.get('heart')]; __T.openFavor(); });   // solo le schede dell'arma (e Heart)
    assert(await pg.T(() => !document.querySelector('.fcard[data-id="pommel"]')), 'scheda Pommel ancora presente al massimo');
    await pg.click('.fcard[data-id="heart"]');
    await pg.T(() => { __T.P.pos.set(0, 0, 0); __T.P.vel.set(0, 0, 0); __T.spawnEnemyAt('archer', 0, 11); });
    const defl = await pg.evaluate(async () => {
      const A = await import('/src/entities/enemies/arrows.js'), P = __T.P;
      return await new Promise(res => {
        const t0 = performance.now();
        const tick = () => {
          if (P.atkT < 0) { P.pos.set(0, 0, 0); P.vel.set(0, 0, 0); } P.inv = 5;
          const a = A.arrows.find(a => a.on && !a.deflected && !a.fall);
          if (a && P.atkT < 0 && Math.hypot(a.g.position.x, a.g.position.z) < 4.2) {
            P.yaw = Math.atan2(a.g.position.x, a.g.position.z);
            // distanza fissa al via (sotto carico i frame saltano e la freccia potrebbe essere già passata)
            a.g.position.x = Math.sin(P.yaw) * 3.6; a.g.position.z = Math.cos(P.yaw) * 3.6;
            __T.game.atkCd = 0; P.startAttack('secondary');
            return setTimeout(() => res({d: A.arrows.some(x => x.deflected), arc: P.weapon.attacks.secondary.arc.mat.opacity > 0}), 300);
          }
          if (performance.now() - t0 > 20000) return res('timeout');
          requestAnimationFrame(tick);
        };
        tick();
      });
    });
    assert(defl.d === true && defl.arc, 'arco del colpo d\'elsa: ' + JSON.stringify(defl));
  },
  async 'lancia potenziata: affondo lungo, raffica, spazzata con danno da fermo, al livello 5 onda frontale'(pg) {
    await play(pg, true);
    await pg.T(() => __T.arm('spear'));
    const choose = async (name) => {
      await pg.T(() => { const F = __T.game.favors; F.pool = []; F.support = [F.get('heart')]; __T.openFavor(); });   // solo le schede dell'arma (e Heart)
      const c = await pg.T(() => ({first: document.querySelector('#favcards .fcard').dataset.id, name: document.querySelector('.fcard[data-id="spear"] .fname')?.textContent}));
      assert(c.first === 'spear' && c.name === name, 'scheda Spear: ' + JSON.stringify(c));
      await pg.click('.fcard[data-id="spear"]');
    };
    const clear = () => pg.T(() => { for (const e of __T.enemies) { e.active = false; e.m.g.visible = false; } __T.P.pos.set(0, 0, 0); __T.P.vel.set(0, 0, 0); __T.P.yaw = 0; });
    // solo i nemici creati dal test (nel frattempo le ondate possono farne comparire altri)
    const place = (pts) => pg.evaluate(async pts => {
      const before = new Set(__T.enemies.filter(e => e.active));
      for (const [x, z] of pts) __T.spawnEnemyAt('slime', x, z);
      window.__mine = __T.enemies.filter(e => e.active && !before.has(e));
      await new Promise(r => setTimeout(r, 250));
      for (const e of __T.enemies) if (e.active && !window.__mine.includes(e)) { e.active = false; e.m.g.visible = false; }
      window.__mine.forEach((e, i) => { e.pos.set(pts[i][0], 0, pts[i][1]); e.vel.set(0, 0, 0); e.hp = 20; });
      __T.P.pos.set(0, 0, 0); __T.P.vel.set(0, 0, 0); __T.P.yaw = 0;
    }, pts);
    const hps = () => pg.T(() => window.__mine.map(e => e.hp));
    // livello 1: l'affondo arriva a 6 m (base 5)
    await choose('Long Thrust');
    await clear(); await place([[0, 6]]);
    await pg.T(() => { __T.game.atkCd = 0; __T.P.startAttack('primary'); });
    await pg.until(() => __T.P.atkT < 0);
    assert((await hps())[0] < 20, 'affondo lungo non arriva a 6 m');
    // livello 2: raffica concatenata, più colpi sullo stesso nemico
    await choose('Flurry');
    await clear(); await place([[0, 3.5]]);
    const fl = await pg.evaluate(async () => {
      const P = __T.P, g = __T.game; g.atkCd = 0; P.startAttack('primary');
      await new Promise(r => { const t = () => P.atkT > 0.2 ? r() : requestAnimationFrame(t); t(); });
      g.input.onAttack('primary');
      await new Promise(r => { const t = () => P.attack.kind === 'flurry' ? r() : requestAnimationFrame(t); t(); });
      const cd = g.atkCd, jabs = P.attack.jabs;
      await new Promise(r => { const t = () => P.atkT < 0 ? r() : requestAnimationFrame(t); t(); });
      return {cd, jabs};
    });
    const h2 = (await hps())[0];
    assert(fl.jabs === 4 && h2 === 20 - 1 - 2, 'raffica (affondo + 2 colpi di danno): ' + JSON.stringify(fl) + ' hp ' + h2);
    await choose('Long Flurry');
    assert(await pg.T(() => __T.P.weapon.attacks.flurry.jabs) === 6, 'raffica lunga');
    // terzo colpo della combo (chainIdx 1: viene dopo la raffica), dal centro; i nemici restano dove sono, se ne misura la spinta
    const strike = (spots) => pg.evaluate(async spots => {
      const P = __T.P, g = __T.game, W = P.weapon;
      const es = window.__mine, hold = () => es.forEach((e, i) => e.pos.set(spots[i][0], 0, spots[i][1]));
      P.pos.set(0, 0, 0); P.vel.set(0, 0, 0); P.yaw = 0; P.inv = 9; g.atkCd = 0;
      W.chains.go('grace', 1); W.chainIdx = 1; P.startAttack('primary');
      const kind = P.attack.kind, sp = es.map(() => 0); let moved = 0;
      await new Promise(r => { const t = () => {
        es.forEach((e, i) => { sp[i] = Math.max(sp[i], Math.hypot(e.vel.x, e.vel.z)); e.vel.set(0, 0, 0); }); hold();
        moved = Math.max(moved, Math.hypot(P.pos.x, P.pos.z));
        (P.atkT < 0 && W.attacks.sweepStrike.gale.t < 0) ? r() : requestAnimationFrame(t); }; t(); });
      return {kind, hp: es.map(e => e.hp), shove: sp.map(v => +v.toFixed(1)), moved: +moved.toFixed(2), back: +P.pos.z.toFixed(2)};
    }, spots);
    // livello 4: spazzata con danno nell'arco davanti (anche di lato), niente dietro né oltre la portata; il player non si sposta
    await choose('Sweeping Strike');
    let pts = [[2.2, 2.2], [-2.6, 1], [0, -2.5], [0, 6]];
    await clear(); await place(pts);
    let s = await strike(pts);
    assert(s.kind === 'sweepStrike' && s.hp[0] < 20 && s.hp[1] < 20 && s.hp[2] === 20 && s.hp[3] === 20, 'spazzata della combo: ' + JSON.stringify(s));
    assert(s.moved < 0.3, 'la spazzata della combo non sposta il player: ' + JSON.stringify(s));
    assert(s.shove[0] > 3.5 && s.shove[0] < 8, 'spinta della spazzata (dimezzata, ~5.7): ' + JSON.stringify(s));
    // livello 5: stessa spazzata da fermo, più un'onda frontale e stretta: spinge chi è davanti oltre la portata, non chi è di lato
    // o oltre la sua corsa; dietro non succede niente (niente rinculo né ariete)
    await choose('Surging Strike');
    pts = [[0, 2.5], [0, -2.6], [0, 5.5], [4.5, 3.2], [-1, 8.6]];
    await clear(); await place(pts);
    s = await strike(pts);
    assert(s.hp[0] < 20 && s.moved < 0.3, 'spazzata da fermo al livello 5: ' + JSON.stringify(s));
    assert(s.hp[1] === 20 && s.shove[1] < 3, 'dietro non succede niente: ' + JSON.stringify(s));
    assert(s.hp[2] === 20 && s.shove[2] > 10 && s.shove[2] < 18, 'l\'onda spinge chi è davanti oltre la portata (~14): ' + JSON.stringify(s));
    assert(s.hp[3] === 20 && s.shove[3] < 3, 'l\'onda è frontale: niente di lato a 55°: ' + JSON.stringify(s));
    assert(s.hp[4] === 20 && s.shove[4] < 3, 'l\'onda arriva a ~6.5 m: ' + JSON.stringify(s));
    // il favor Spear non tocca il secondario (giavellotto, favor Javelin)
    const sec = await pg.T(() => { const W = __T.P.weapon; return {kind: W.attacks.secondary.kind, lv: W.javLv}; });
    assert(sec.kind === 'javelin' && sec.lv === 0, 'secondario: ' + JSON.stringify(sec));
  },
  async 'giavellotto potenziato (favor Javelin): stordisce il primo, trapassa la linea, esplode a fine volo senza riprendere chi ha già spinto'(pg) {
    await play(pg, true);
    await pg.T(() => __T.arm('spear'));
    const choose = async (name) => {
      await pg.T(() => { const F = __T.game.favors; F.pool = []; F.support = [F.get('heart')]; __T.openFavor(); });   // solo le schede dell'arma (e Heart)
      const c = await pg.T(() => ({ids: [...document.querySelectorAll('#favcards .fcard')].map(c => c.dataset.id), name: document.querySelector('.fcard[data-id="javelin"] .fname')?.textContent,
        band: document.querySelector('.fcard[data-id="javelin"] .fband')?.textContent}));
      assert(c.ids.join() === 'spear,javelin,heart' && c.name === name && c.band === 'Secondary · Hold', 'scheda Javelin: ' + JSON.stringify(c));
      await pg.click('.fcard[data-id="javelin"]');
      await pg.until(() => __T.P.atkT < 0);
    };
    // slime nei punti dati, lancio dritto da (0, z0): spinte ricevute (chiamate a shove), velocità massima, stordito, vita; dove si è fermato il giavellotto
    const thr = (spots, z0 = 0) => pg.evaluate(async ([spots, z0]) => {
      for (const e of __T.enemies) { e.active = false; e.m.g.visible = false; e.statuses.clear(); }
      for (const [x, z] of spots) __T.spawnEnemyAt('slime', x, z);
      await new Promise(r => setTimeout(r, 250));
      const es = __T.enemies.filter(e => e.active).slice(0, spots.length), P = __T.P, A = P.weapon.attacks.secondary;
      for (const e of __T.enemies) if (e.active && !es.includes(e)) { e.active = false; e.m.g.visible = false; }
      const shoves = es.map(() => 0), v = es.map(() => 0), st = es.map(() => 0);
      es.forEach((e, i) => { e.pos.set(spots[i][0], 0, spots[i][1]); e.vel.set(0, 0, 0); e.cd = 9; e.hp = 9; e.stun = 0;
        const sh = e.shove.bind(e); e.shove = (...a) => { shoves[i]++; return sh(...a); }; });
      P.pos.set(0, 0, z0); P.yaw = 0; P.vel.set(0, 0, 0); P.inv = 9; __T.game.atkCd = 0; P.startAttack('secondary');
      await new Promise(r => { const t = () => {
        es.forEach((e, i) => { v[i] = Math.max(v[i], Math.hypot(e.vel.x, e.vel.z)); st[i] = Math.max(st[i], e.statuses.time('stunned')); });
        (P.atkT < 0 && !A.jav.on && A.burst.t < 0) ? r() : requestAnimationFrame(t); }; t(); });
      const out = {shoves, v: v.map(x => +x.toFixed(1)), stun: st.map(x => +x.toFixed(1)), hp: es.map(e => e.hp), end: +(A.jav.g.position.z - z0).toFixed(2)};
      es.forEach(e => delete e.shove);
      return out;
    }, [spots, z0]);
    // base: si ferma sul primo, che viene spinto (non stordito); chi è dietro no
    let r = await thr([[0, 5], [0, 8]]);
    assert(r.shoves.join() === '1,0' && r.stun.join() === '0,0' && r.hp.join() === '9,9', 'base: ' + JSON.stringify(r));
    // nessuno sulla linea: vola per tutta la gittata (20 m), anche oltre il bordo sopra il vuoto
    r = await thr([], 14);
    assert(Math.abs(r.end - 20) < 0.05, 'gittata oltre il bordo: ' + JSON.stringify(r));
    // livello 1: il primo resta stordito 2 s
    await choose('Stunning Javelin');
    r = await thr([[0, 5], [0, 8]]);
    assert(r.shoves.join() === '1,0' && r.stun[0] > 1.7 && r.stun[0] <= 2 && r.stun[1] === 0, 'stordisce: ' + JSON.stringify(r));
    const left = await pg.evaluate(async () => { const e = __T.enemies.find(e => e.active); const a = e.statuses.time('stunned');
      await new Promise(r => setTimeout(r, 2300)); return {a: +a.toFixed(2), b: e.has('stunned'), stars: !!e.stunStars && e.stunStars.visible}; });
    assert(left.a > 0 && !left.b && !left.stars, 'lo stordimento finisce: ' + JSON.stringify(left));
    // livello 2: trapassa; primo spinto e stordito, gli altri sulla linea solo spinti (anche a 1.6 m di lato: la linea è spessa), oltre i 20 m nessuno
    await choose('Piercing Javelin');
    r = await thr([[0, -4], [1.6, 1], [-0.5, 7], [0, 14.5]], -8);   // fine del volo a z = 12 (più il raggio di contatto)
    assert(r.shoves.join() === '1,1,1,0' && r.stun[0] > 1.7 && r.stun[1] === 0 && r.stun[2] === 0 && r.hp.every(h => h === 9), 'trapassa: ' + JSON.stringify(r));
    // livello 3: a fine volo l'onda circolare spinge chi è attorno (anche oltre la fine), non chi il giavellotto ha già spinto
    await choose('Bursting Javelin');
    r = await thr([[0, 9], [3, 12], [0, 15], [6, 4]], -8);   // fine del volo a z = 12
    assert(r.shoves.join() === '1,1,1,0' && r.v[1] > 10 && r.v[2] > 10 && r.hp.every(h => h === 9), 'esplosione: ' + JSON.stringify(r));

    // stordito e poi ucciso, o spinto giù dal bordo: le stelline spariscono con lui (non restano ferme in scena)
    const gone = await pg.evaluate(async () => {
      const {stun} = await import('/src/combat/status/Stunned.js');
      const frames = n => new Promise(r => { let k = 0; const t = () => ++k >= n ? r() : requestAnimationFrame(t); t(); });
      for (const e of __T.enemies) { e.active = false; e.m.g.visible = false; e.statuses.clear(); }
      __T.spawnEnemyAt('fighter', 0, 6); __T.spawnEnemyAt('slime', 0, -18.5);
      await new Promise(r => setTimeout(r, 250));
      const [a, b] = __T.enemies.filter(e => e.active);
      a.pos.set(0, 0, 6); b.pos.set(0, 0, -18.5); a.cd = b.cd = 9;
      stun(a, 2); stun(b, 2); await frames(5);
      const before = [a.stunStars.visible, b.stunStars.visible];
      a.hp = 1; __T.hurtEnemy(a, 0, 1);   // ucciso mentre è stordito
      b.vel.set(0, 0, -30);                 // spinto oltre il bordo mentre è stordito
      await frames(10);
      const mid = {a: [a.st, a.stunStars.visible, a.has('stunned')], b: [b.st, b.stunStars.visible, b.has('stunned')]};
      await new Promise(r => setTimeout(r, 2500));   // finché spariscono del tutto
      return {before, mid, after: [a.active, a.stunStars.visible, b.active, b.stunStars.visible]};
    });
    assert(gone.before.join() === 'true,true', 'stelline: ' + JSON.stringify(gone));
    assert(gone.mid.a[0] !== 'ground' && !gone.mid.a[1] && !gone.mid.a[2] && gone.mid.b[0] !== 'ground' && !gone.mid.b[1] && !gone.mid.b[2], 'stelline dopo la morte / la caduta: ' + JSON.stringify(gone));
    assert(!gone.after[1] && !gone.after[3], 'stelline rimaste in scena: ' + JSON.stringify(gone));
  },
  async 'favor Hammer: area più grande, scosse in avanti in sequenza e più grandi, infuse sulle scosse'(pg) {
    await play(pg, true);
    await pg.T(() => __T.arm('hammer'));
    const choose = async (name) => {
      await pg.T(() => { const F = __T.game.favors; F.pool = []; F.support = [F.get('heart')]; __T.openFavor(); });   // solo le schede dell'arma (e Heart)
      const c = await pg.T(() => ({first: document.querySelector('#favcards .fcard').dataset.id, name: document.querySelector('.fcard[data-id="hammer"] .fname')?.textContent}));
      assert(c.first === 'hammer' && c.name === name, 'scheda Hammer: ' + JSON.stringify(c));
      await pg.click('.fcard[data-id="hammer"]');
      await pg.until(() => __T.P.atkT < 0);
    };
    // un nemico davanti a distanza z: colpo a terra; restituisce dopo quanto (s, dall'impatto) perde vita, o -1
    const slam = (z) => pg.evaluate(async z => {
      for (const e of __T.enemies) { e.active = false; e.m.g.visible = false; }
      __T.spawnEnemyAt('slime', 0, z); const e = window.__e = __T.enemies.find(e => e.active);
      await new Promise(r => setTimeout(r, 250));
      for (const o of __T.enemies) if (o !== e) { o.active = false; o.m.g.visible = false; }
      const P = __T.P; P.pos.set(0, 0, 0); P.vel.set(0, 0, 0); P.yaw = 0; __T.game.atkCd = 0;
      e.pos.set(0, 0, z); e.vel.set(0, 0, 0); e.hp = 20; e.cd = 9;
      P.startAttack('primary'); const t0 = __T.game.tAlive;
      // tempo di gioco (impatto a 0.38 dall'inizio della mossa): non risente del carico
      let dt = -1;
      await new Promise(r => { const t = () => {
        e.pos.set(0, 0, z);   // fermo: si misura solo l'area
        if (e.hp < 20 && dt < 0) dt = __T.game.tAlive - t0 - 0.38;   // tempo di gioco dall'impatto (anche a mossa finita)
        // le scosse possono arrivare anche a mossa finita (Hammer.update): si aspetta che siano partite tutte
        if (P.atkT < 0 && !P.weapon.attacks.primary.waves.length) r(); else requestAnimationFrame(t);
      }; t(); });
      e.active = false; e.m.g.visible = false;
      return dt;
    }, z);
    assert(await slam(7.2) < 0, 'il colpo a terra arriva a 7.2 m già al livello 0');
    await choose('Wide Slam');
    const a = await slam(7.2);
    assert(a >= 0 && a < 0.1, 'area più grande: ' + a);
    assert(await slam(8.8) < 0, 'scossa già al livello 1');
    await choose('Aftershock');
    const b = await slam(8.8);
    assert(b > 0.12 && b < 0.32, 'scossa dopo circa 0.2 s: ' + b);
    assert(await slam(9.8) < 0, 'scossa grande già al livello 2');
    await choose('Heavy Aftershock');
    const b2 = await slam(9.8);
    assert(b2 > 0.12 && b2 < 0.32, 'scossa più grande: ' + b2);
    assert(await slam(12.8) < 0, 'seconda scossa già al livello 3');
    await choose('Triple Quake');
    const c = await slam(12.8);
    assert(c > 0.3 && c < 0.55, 'seconda scossa dopo circa 0.4 s: ' + c);
    assert(await slam(13.6) < 0, 'seconda scossa grande già al livello 4');
    await choose('Heavy Quake');
    const c2 = await slam(13.6);
    assert(c2 > 0.3 && c2 < 0.55, 'seconda scossa più grande: ' + c2);
    // le scosse restano più piccole della prima area
    const rr = await pg.T(() => { const {radius, waves} = __T.P.weapon.tier('primary'); return {r: radius, w1: waves[0], w2: waves[1]}; });
    assert(rr.w1 === rr.w2 && rr.w1 < rr.r && rr.w1 > 2.4, 'raggi: ' + JSON.stringify(rr));
    // Infuse Flame: anche la seconda scossa è infusa, già dal livello 1 dell'infuse
    const burnAt = (lv) => pg.evaluate(async lv => {
      for (const e of __T.enemies) { e.active = false; e.m.g.visible = false; }
      __T.elv.flame = lv; const rnd = Math.random; Math.random = () => 0;
      __T.spawnEnemyAt('slime', 0, 13); const e = __T.enemies.find(e => e.active);
      await new Promise(r => setTimeout(r, 250));
      const P = __T.P; P.pos.set(0, 0, 0); P.vel.set(0, 0, 0); P.yaw = 0; __T.game.atkCd = 0;
      e.pos.set(0, 0, 13); e.vel.set(0, 0, 0); e.hp = 20; e.cd = 9;
      P.startAttack('primary');
      const atk = P.weapon.attacks.primary;   // si aspettano anche le scosse in ritardo (arrivano anche a mossa finita)
      // player fermo al centro: arretrando nella carica (di più a frame rate basso) le scosse cadrebbero più indietro e la seconda non arriverebbe allo slime
      await new Promise(r => { const t = () => { e.pos.set(0, 0, 13); P.pos.x = 0; P.pos.z = 0; (P.atkT < 0 && !atk.waves.length) ? r() : requestAnimationFrame(t); }; t(); });
      Math.random = rnd; __T.elv.flame = 0;
      const out = {burn: e.has('burn'), hp: e.hp}; e.statuses.remove('burn'); e.active = false; e.m.g.visible = false;
      return out;
    }, lv);
    const f0 = await burnAt(0), f1 = await burnAt(1);
    assert(f0.hp === 19 && !f0.burn && f1.hp === 19 && f1.burn, 'infuse sulla seconda scossa: ' + JSON.stringify([f0, f1]));
    // vicino al bordo: le scosse che cadono nel vuoto non lasciano la crepa (quelle sulla terra sì)
    const edge = await pg.evaluate(async () => {
      for (const e of __T.enemies) { e.active = false; e.m.g.visible = false; }
      const P = __T.P, a = P.weapon.attacks.primary; P.pos.set(0, 0, 12); P.vel.set(0, 0, 0); P.yaw = 0; __T.game.atkCd = 0;
      a.reset(P); P.startAttack('primary');
      await new Promise(r => { const t = () => (P.atkT < 0 && !a.waves.length) ? r() : requestAnimationFrame(t); t(); });   // tempo di gioco
      return a.cracks.map(c => c.g.visible);
    });
    assert(edge.join() === 'true,true,false', 'crepe sul bordo: ' + edge);
  },
  async 'favor Spin: giro più ampio, due e tre giri di fila con una pressione'(pg) {
    await play(pg, true);
    await pg.T(() => __T.arm('hammer'));
    const choose = async (name) => {
      await pg.T(() => { const F = __T.game.favors; F.pool = []; F.support = [F.get('heart')]; __T.openFavor(); });   // solo le schede dell'arma (e Heart)
      const c = await pg.T(() => ({ids: [...document.querySelectorAll('#favcards .fcard')].map(c => c.dataset.id), name: document.querySelector('.fcard[data-id="spin"] .fname')?.textContent}));
      assert(c.ids.join() === 'hammer,spin,heart' && c.name === name, 'scheda Spin: ' + JSON.stringify(c));
      await pg.click('.fcard[data-id="spin"]');
      await pg.until(() => __T.P.atkT < 0);
    };
    // un nemico fermo a distanza z: giro; restituisce quante volte viene spinto, la vita persa e la durata della mossa
    const spin = (z) => pg.evaluate(async z => {
      for (const e of __T.enemies) { e.active = false; e.m.g.visible = false; }
      __T.spawnEnemyAt('slime', 0, z); const e = __T.enemies.find(e => e.active);
      await new Promise(r => setTimeout(r, 250));
      for (const o of __T.enemies) if (o !== e) { o.active = false; o.m.g.visible = false; }
      const P = __T.P, g = __T.game; P.pos.set(0, 0, 0); P.vel.set(0, 0, 0); P.yaw = 0; g.atkCd = 0;
      e.pos.set(0, 0, z); e.vel.set(0, 0, 0); e.hp = 20; e.cd = 9;
      let n = 0; const on = ({attack}) => { if (attack.kind === 'spin') n++; }; g.events.on('shoveLanded', on);
      P.startAttack('secondary'); const dur = P.attack.duration;
      await new Promise(r => { const t = () => { P.pos.set(0, 0, 0); e.pos.set(0, 0, z); e.vel.set(0, 0, 0); P.atkT < 0 ? r() : requestAnimationFrame(t); }; t(); });
      g.events.off && g.events.off('shoveLanded', on);
      const out = {n, hp: 20 - e.hp, dur}; e.active = false; e.m.g.visible = false; return out;
    }, z);
    let s = await spin(4);
    assert(s.n === 0, 'il giro arriva a 4 m già al livello 0: ' + JSON.stringify(s));
    s = await spin(2.5);
    assert(s.n === 1 && s.hp === 0, 'un giro, nessun danno: ' + JSON.stringify(s));
    await choose('Wide Spin');
    s = await spin(4);
    assert(s.n === 1, 'giro ampio: ' + JSON.stringify(s));
    await choose('Double Spin');
    s = await spin(2.5);
    assert(s.n === 2 && s.hp === 0 && s.dur > 0.75, 'due giri: ' + JSON.stringify(s));
    await choose('Triple Spin');
    s = await spin(2.5);
    assert(s.n === 3 && s.hp === 0 && s.dur > 1.05, 'tre giri: ' + JSON.stringify(s));
  },
};
