// Test — archetipi e loro morte
const {assert, play, sleep} = require('../lib');

exports.tests = {
  async 'morte di ogni archetipo'(pg) {
    await play(pg);
    const r = await pg.T(() => ['fighter', 'archer', 'knight', 'slime'].map((t, i) => {
      __T.spawnEnemyAt(t, -6 + i * 4, 5);
      const e = __T.enemies.filter(x => x.active && x.type === t).pop();
      e.hp = 1; __T.hurtEnemy(e, 0, 1);
      return {t, st: e.st, x: e.m.eyesX ? e.m.eyesX[0].visible : null, eyes: e.m.eyes ? e.m.eyes.some(o => o.visible) : null};
    }));
    for (const e of r) {
      assert(e.st === 'dead', e.t + ' non morto: ' + e.st);
      if (e.x !== null) assert(e.x && !e.eyes, e.t + ': occhi a X non attivi');
      else assert(!e.eyes, e.t + ': occhi ancora visibili');
    }
    assert(await pg.T(() => __T.kills) === 4, 'kills != 4');
  },
  async 'slime: gelatina faccettata, colature che ondeggiano, si spandono in carica, si ritirano e pendono in volo, schizzano all\'atterraggio; scia di macchie, alla morte tre gocce che si spiaccicano intorno'(pg) {
    await play(pg);
    const r = await pg.evaluate(async () => {
      for (const o of __T.enemies) { o.active = false; o.m.g.visible = false; }
      __T.hp = 99; __T.P.pos.set(0, 0, 0); __T.spawnEnemyAt('slime', 0, 9);
      const e = __T.enemies.find(o => o.active && o.type === 'slime'), D = e.m.drips;
      const ext = () => D.map(d => d.ext), hang = () => Math.min(...D.map(d => d.hang));
      const frame = () => new Promise(r => requestAnimationFrame(r));
      const until = async (f, ms = 6000) => { const t0 = performance.now(); while (!f() && performance.now() - t0 < ms) await frame(); return f(); };
      const out = {n: D.length, shellT: e.m.mats[0].transparent, mats: e.m.mats.length, baked: e.m.mats.some(m => m.vertexColors)};
      const G = await import('/src/fx/goo.js'); let trail = 0;
      const smp = setInterval(() => { if (e.ai === 'approach') trail = Math.max(trail, G.gooState().splats.filter(q => q.r < 0.45).length); }, 40);
      // a riposo: ondeggiano, sfasate tra loro
      await new Promise(r => setTimeout(r, 400)); const w = []; for (let i = 0; i < 30; i++) { w.push(ext()); await frame(); }
      out.wob = Math.max(...w.flat()) - Math.min(...w.flat()); out.phase = new Set(w[0].map(x => x.toFixed(2))).size;
      // carica, volo, atterraggio
      out.charge = await until(() => e.ai === 'charge' && e.aiT < 0.12) ? Math.min(...ext()) : -1;
      out.fly = await until(() => e.ai === 'jump' && e.jt > 0.2)   // a metà volo (salto: S_JUMP_T 0.32 s): rientrate le colature, che a 0.12 s dipendevano dal frame rate
         ? {ext: Math.max(...ext()), hang: hang()} : null;
      out.land = -1; if (await until(() => e.land > 0)) while (e.land > 0) { out.land = Math.max(out.land, Math.min(...ext())); await frame(); }
      out.landSplat = G.gooState().splats.some(q => q.r > 0.7 && Math.hypot(q.x - e.pos.x, q.z - e.pos.z) < 1);
      await until(() => e.land <= 0); await new Promise(r => setTimeout(r, 400)); out.after = Math.max(...ext());
      clearInterval(smp); out.trail = trail;
      // morte: le colature spariscono e volano via come tre gocce, che si spiaccicano intorno separate; scintille additive
      G.resetGoo(); e.hp = 1; __T.hurtEnemy(e, 0, -1);
      const g0 = G.gooState(); out.die = {globs: g0.globs, sparks: g0.sparks, add: g0.additive, drips: D.filter(d => d.pv.visible).length};
      await new Promise(r => setTimeout(r, 700)); for (let i = 0; i < 40 && G.gooState().globs; i++) await new Promise(r => setTimeout(r, 50));   // finché le gocce volano (in tempo di gioco)
      const sp = G.gooState().splats, x0 = e.pos.x, z0 = e.pos.z, far = sp.filter(q => q.r >= 0.55 && q.r < 0.85 && Math.hypot(q.x - x0, q.z - z0) > 1.2); out.die.all = sp.map(q => [q.r.toFixed(2), Math.hypot(q.x - x0, q.z - z0).toFixed(2)]);
      let sep = 99; for (const a of far) for (const b of far) if (a !== b) sep = Math.min(sep, Math.hypot(a.x - b.x, a.z - b.z));
      out.die.far = far.length; out.die.sep = sep; 
      const {absorbs} = await import('/src/progression/skull-charge.js');
      out.die.stain = absorbs.filter(a => a.on).map(a => a.splatMat.color.getHex());
      return out;
    });
    // mats: gelatina e bollicine (trasparenti) più il materiale cotto degli altri pezzi del corpo (render/bake.js)
    assert(r.n === 3 && r.shellT && r.mats === 4 && r.baked, 'modello: ' + JSON.stringify(r));
    assert(r.wob > 0.15 && r.phase > 1, 'colature ferme o all\'unisono: ' + JSON.stringify(r));
    assert(r.charge > 1.3, 'in carica non si spandono: ' + JSON.stringify(r));
    assert(r.fly && r.fly.ext < 0.7 && r.fly.hang > 0.6, 'in volo non si ritirano/pendono: ' + JSON.stringify(r));
    assert(r.land > 1.6, 'all\'atterraggio non schizzano: ' + JSON.stringify(r));
    assert(r.after < 1.35, 'non tornano a riposo: ' + JSON.stringify(r));
    assert(r.trail >= 1, 'nessuna scia mentre avanza: ' + JSON.stringify(r));
    assert(r.landSplat, 'all\'atterraggio nessuna macchia: ' + JSON.stringify(r));
    const d = r.die;
    assert(d.globs === 3 && d.drips === 0 && d.sparks >= 10 && d.add, 'morte: gocce/scintille: ' + JSON.stringify(d));
    assert(d.far === 3 && d.sep > 1.5, 'morte: macchie intorno: ' + JSON.stringify(d));
    assert(d.stain.length && d.stain.every(c => c === 0x5f8a48), 'macchia assorbita non di gelatina: ' + JSON.stringify(d));
  },
  async 'archer: freccia respinta torna indietro al mittente (180°), anche con un colpo obliquo'(pg) {
    await play(pg);
    await pg.T(() => { for (const d of __T.enemies) if (d.active) d.active = false, d.m.g.visible = false; __T.game.waves.phase = 'pause'; __T.game.waves.t = 999;
      __T.P.pos.set(0, 0, 0); __T.P.vel.set(0, 0, 0); __T.spawnEnemyAt('archer', 6, 8); });
    const r = await pg.evaluate(async () => {
      const A = await import('/src/entities/enemies/arrows.js'), P = __T.P;
      return await new Promise(res => {
        const t0 = performance.now(); let a = null, inc = null;
        const tick = () => {
          P.pos.set(0, 0, 0); P.inv = 5;
          if (!a) {
            const k = A.arrows.find(q => q.on && !q.deflected && !q.fall);
            if (k && Math.hypot(k.g.position.x, k.g.position.z) < 3.4) {
              a = k; inc = [k.v.x, k.v.z];
              // colpo di striscio: la spada guarda 55° di lato rispetto alla freccia
              P.yaw = Math.atan2(k.g.position.x, k.g.position.z) + 55 * Math.PI / 180; __T.game.atkCd = 0; P.startAttack('primary');
            }
          } else if (a.deflected) {
            const l0 = Math.hypot(...inc), l1 = Math.hypot(a.v.x, a.v.z), dot = (inc[0] * a.v.x + inc[1] * a.v.z) / (l0 * l1);
            const px = a.g.position.x, pz = a.g.position.z, ux = a.v.x / l1, uz = a.v.z / l1;
            const miss = Math.abs((a.x0 - px) * uz - (a.z0 - pz) * ux), ahead = (a.x0 - px) * ux + (a.z0 - pz) * uz;
            return res({dot, miss, ahead, fast: l1 / l0});
          }
          if (performance.now() - t0 > 20000) return res('timeout');
          requestAnimationFrame(tick);
        };
        tick();
      });
    });
    assert(r !== 'timeout', 'nessuna freccia respinta');
    assert(r.dot < -0.9999 && r.miss < 0.05 && r.ahead > 0 && r.fast > 2, 'la freccia non torna indietro sulla sua traiettoria: ' + JSON.stringify(r));
  },
  async 'sorcerer: cast → sfera → passi indietro; la bolla para, si dissolve e lo teletrasporta lontano; poi si riforma'(pg) {
    await play(pg);
    await pg.T(() => { for (const d of __T.enemies) if (d.active) d.active = false, d.m.g.visible = false; __T.game.waves.phase = 'pause'; __T.game.waves.t = 999;
      __T.P.pos.set(0, 0, 0); __T.P.vel.set(0, 0, 0); __T.spawnEnemyAt('sorcerer', 0, -5); });
    // ciclo: cast (fermo, sfera tra le mani, linea di mira) → lancio → passi che lo allontanano → di nuovo cast
    const c = await pg.evaluate(async () => {
      const S = await import('/src/entities/enemies/Sorcerer.js'), P = __T.P, s = __T.enemies.find(e => e.active && e.type === 'sorcerer');
      return await new Promise(res => {
        const t0 = performance.now(), seen = [], out = {};
        const d = () => Math.hypot(s.pos.x - P.pos.x, s.pos.z - P.pos.z);
        const tick = () => {
          P.pos.set(0, 0, 0); P.inv = 5;
          if (seen[seen.length - 1] !== s.ai) seen.push(s.ai);
          if (s.ai === 'cast' && s.aiT < 0.5 && out.castOrb == null) { out.castOrb = s.m.orb.visible; out.aim = s.aim.visible; out.castSpeed = Math.hypot(s.vel.x, s.vel.z); }
          if (s.ai === 'loose' && out.orbs == null) { out.orbs = S.orbs.filter(o => o.on).length; const k = 5 / d(); s.pos.x *= k; s.pos.z *= k; out.dLoose = d(); }   // vicino al player: nei passi deve allontanarsi
          if (s.ai === 'step' && out.dLoose != null) out.dStep = d();
          if (s.ai === 'cast' && out.dStep != null) { out.seen = seen.join(','); return res(out); }
          if (performance.now() - t0 > 25000) return res({timeout: seen.join(',')});
          requestAnimationFrame(tick);
        };
        tick();
      });
    });
    assert(!c.timeout, 'ciclo incompleto: ' + c.timeout);
    assert(c.castOrb && c.aim && c.castSpeed < 0.5, 'in cast non è fermo con sfera e linea di mira: ' + JSON.stringify(c));
    assert(c.orbs === 1, 'nessuna sfera lanciata');
    assert(c.dStep > c.dLoose + 0.5, 'nei passi non si allontana: ' + JSON.stringify(c));
    assert(/cast,loose,step,cast/.test(c.seen), 'sequenza sbagliata: ' + c.seen);
    // primo colpo: niente danno, bolla dissolta, teletrasporto lontano dal player
    const h = await pg.T(() => {
      const s = __T.enemies.find(e => e.active && e.type === 'sorcerer'), x = s.pos.x, z = s.pos.z;
      __T.P.yaw = Math.atan2(x, z); s.pos.set(Math.sin(__T.P.yaw) * 1.4, 0, Math.cos(__T.P.yaw) * 1.4); const x0 = s.pos.x, z0 = s.pos.z;
      __T.playerHits();
      return {hp: s.hp, max: s.arch.hp, shield: s.bubbleOn, active: s.active, ai: s.ai, jump: Math.hypot(s.pos.x - x0, s.pos.z - z0), far: Math.hypot(s.pos.x, s.pos.z), r: Math.hypot(s.pos.x, s.pos.z)};
    });
    assert(h.active && h.hp === h.max && !h.shield, 'la bolla non ha parato il colpo: ' + JSON.stringify(h));
    assert(h.ai === 'appear' && h.jump > 5 && h.far >= 10, 'non si è teletrasportato lontano: ' + JSON.stringify(h));
    // la bolla si riforma dopo SO_SHIELD_T
    const r = await pg.evaluate(async () => {
      const s = __T.enemies.find(e => e.active && e.type === 'sorcerer');
      s.bubbleT = 0.15;
      await new Promise(res => { const t0 = performance.now(); const k = () => (s.bubbleOn || performance.now() - t0 > 5000) ? res() : requestAnimationFrame(k); k(); });
      await new Promise(res => setTimeout(res, 500));
      return {shield: s.bubbleOn, vis: s.bubble.visible, k: s.bubbleK};
    });
    assert(r.shield && r.vis && r.k > 0.5, 'la bolla non si è riformata: ' + JSON.stringify(r));
    // senza bolla il colpo va a segno (1 hp: muore)
    const k = await pg.T(() => {
      const s = __T.enemies.find(e => e.active && e.type === 'sorcerer');
      __T.game.atkId++; s.bubbleOn = false; s.bubbleT = 99; __T.P.yaw = Math.atan2(s.pos.x, s.pos.z); s.pos.set(Math.sin(__T.P.yaw) * 1.4, 0, Math.cos(__T.P.yaw) * 1.4);
      __T.playerHits();
      const lower = s.m.body.children.filter(c => c.userData.lower), top = s.m.body.children.filter(c => !c.userData.lower && c !== s.m.legL && c !== s.m.legR);
      return {hp: s.hp, st: s.st, cut: s.cut, fount: s.fount > 0, splat: !!s.splatAt, hat: s.m.hat.visible,
        lowerOn: lower.length >= 1 && lower.every(c => c.visible), legsOn: s.m.legL.visible, topOff: top.every(c => !c.visible)};
    });
    assert(k.hp <= 0 && k.st === 'dead', 'senza bolla il colpo non lo uccide: ' + JSON.stringify(k));
    // dismember: tagliato a metà (gonna e gambe restano, il busto vola via), cappello staccato, sangue e macchia a terra
    assert(k.cut && k.fount && k.splat, 'non è tagliato a metà col sangue: ' + JSON.stringify(k));
    assert(k.lowerOn && k.legsOn && k.topOff, 'sul posto non restano solo gonna e gambe: ' + JSON.stringify(k));
    assert(!k.hat, 'il cappello non è volato via');
    const fly = await pg.evaluate(async () => {
      const G = await import('/src/fx/gore.js');
      const h = G.heads.find(o => o.on && o.flat), t = G.tops.find(o => o.on);
      const y0 = h && h.g.position.y;
      await new Promise(res => setTimeout(res, 250));
      return {hat: !!h, up: h && h.v.y, rose: h && h.g.position.y > 0.5, top: !!t};
    });
    assert(fly.hat && fly.top, 'cappello o busto non lanciati: ' + JSON.stringify(fly));
  },
  async 'sorcerer: il colpo che rompe la bolla non lascia spinta, stordimento né stati (martello, giavellotto, tuono); bolla più trasparente, scoppio più grande'(pg) {
    await play(pg, true);
    // il Sorcerer con la bolla davanti al player (z), colpito dalla mossa data; poi com'è subito dopo il teletrasporto e un po' più tardi
    const probe = (weapon, setup, z) => pg.evaluate(async ([weapon, setup, z]) => {
      const {fxPool} = await import('/src/fx/instanced.js');
      const frames = n => new Promise(r => { let k = 0; const t = () => ++k > n ? r() : requestAnimationFrame(t); t(); });
      for (const e of __T.enemies) { e.active = false; e.m.g.visible = false; e.statuses.clear(); }
      __T.arm(weapon); const P = __T.P, W = P.weapon, g = __T.game;
      __T.elv.flame = __T.elv.ice = __T.elv.thunder = 0; if (W.javLv != null) W.javLv = 0;
      __T.spawnEnemyAt('sorcerer', 0, z); await new Promise(r => setTimeout(r, 300));
      const s = __T.enemies.find(e => e.active && e.type === 'sorcerer');
      s.pos.set(0, 0, z); s.vel.set(0, 0, 0); s.bubbleOn = true; s.ai = 'cast'; s.aiT = 9;
      P.pos.set(0, 0, 0); P.vel.set(0, 0, 0); P.yaw = 0; P.inv = 9; g.atkCd = 0;
      if (setup === 'stun') W.javLv = 1;
      const {charge} = await import('/src/combat/status/Thunder.js');
      if (setup === 'thunder') {   // slime carico davanti al player, Sorcerer dietro: la spadata prende lo slime e il Bolt salta sul Sorcerer
        __T.elv.thunder = 5; __T.spawnEnemyAt('slime', 0, 2.5); await new Promise(r => setTimeout(r, 250));
        const sl = __T.enemies.find(e => e.active && e.type === 'slime'); sl.pos.set(0, 0, 2.2); sl.vel.set(0, 0, 0); sl.hp = 20; sl.cd = 9; charge(sl);
      }
      s.pos.set(0, 0, z); s.vel.set(0, 0, 0); P.pos.set(0, 0, 0); P.vel.set(0, 0, 0); P.yaw = 0; g.atkCd = 0;
      const puffs0 = fxPool.ghosts.filter(m => m.visible && m.userData.pal === 'arcane').length;
      let at = null, maxPuffs = 0;
      window.__tp = []; const tpf = s.teleport.bind(s); s.teleport = () => { window.__tp.push(+s.pos.z.toFixed(1)); tpf(); };   // da dove è partito (rotta dal Bolt: ancora dietro lo slime)
      const hp0 = s.hp; P.startAttack(setup === 'thunder' ? 'primary' : (setup === 'stun' || weapon === 'spear') ? 'secondary' : 'primary');
      for (let i = 0; i < 90 && !at; i++) { await frames(1); maxPuffs = Math.max(maxPuffs, fxPool.ghosts.filter(m => m.visible && m.userData.pal === 'arcane').length);
        if (!s.bubbleOn) { delete s.teleport; await frames(2); at = {from: window.__tp[0], v: +Math.hypot(s.vel.x, s.vel.z).toFixed(2), stun: +s.stun.toFixed(2), stunned: s.has('stunned'), ai: s.ai, hp: s.hp, statuses: s.statuses.list.map(x => x.id)}; } }
      for (let i = 0; i < 15; i++) { await frames(1); maxPuffs = Math.max(maxPuffs, fxPool.ghosts.filter(m => m.visible && m.userData.pal === 'arcane').length); }
      const later = {v: +Math.hypot(s.vel.x, s.vel.z).toFixed(2), stun: +s.stun.toFixed(2), stunned: s.has('stunned')};
      return {at, later, hp0, puffs: maxPuffs - puffs0, alpha: s.bubbleMat.opacity};
    }, [weapon, setup, z]);
    for (const [weapon, setup, z] of [['hammer', '', 2.5], ['spear', 'stun', 6], ['sword', 'thunder', 4.6]]) {
      const r = await probe(weapon, setup, z);
      assert(r.at && Math.abs(r.at.from - z) < 0.6, weapon + ' ' + setup + ': la bolla non si è rotta (lì dov\'era): ' + JSON.stringify(r));
      assert(r.at.v < 0.5 && r.at.stun === 0 && !r.at.stunned && r.at.hp === r.hp0 && r.at.statuses.length === 0 && r.at.ai === 'appear',
        weapon + ' ' + setup + ': dopo il teletrasporto ha ancora spinta / stordimento / stati / danno: ' + JSON.stringify(r));
      assert(r.later.v < 0.5 && r.later.stun === 0 && !r.later.stunned, weapon + ' ' + setup + ': poco dopo: ' + JSON.stringify(r));
      assert(r.puffs >= 60, 'scoppio della bolla troppo piccolo: ' + JSON.stringify(r));
    }
    const a = await pg.T(() => __T.enemies.find(e => e.type === 'sorcerer').bubbleMat.opacity);
    assert(a > 0 && a <= 0.2, 'bianco della bolla troppo opaco: ' + a);
  },
  async 'sorcerer: ucciso da congelato non lascia scudi, ricompare deformato dal teletrasporto, Flame Storm gli fa scoppiare la bolla senza bruciarlo'(pg) {
    await play(pg, true);
    const frames = n => pg.evaluate(n => new Promise(r => { let k = 0; const t = () => ++k > n ? r() : requestAnimationFrame(t); t(); }), n);
    const fresh = () => pg.T(() => { for (const d of __T.enemies) if (d.active) d.active = false, d.m.g.visible = false; __T.game.waves.phase = 'pause'; __T.game.waves.t = 999;
      for (const k of __T.shieldDrops) k.on = false; __T.P.pos.set(0, 0, 0); __T.P.vel.set(0, 0, 0); __T.P.inv = 99; __T.spawnEnemyAt('sorcerer', 0, -6);
      const s = __T.enemies.find(e => e.active && e.type === 'sorcerer'); s.ai = 'cast'; s.aiT = 99; return s.bubbleOn; });
    // ucciso da congelato con la bolla ancora carica: niente scudo a terra per il player
    assert(await fresh(), 'il sorcerer nasce con la bolla');
    await frames(40);
    await pg.T(() => { const s = __T.enemies.find(e => e.active && e.type === 'sorcerer'); s.statuses.add(new __T.Frozen()); __T.hurtEnemy(s, 0, -1); });
    await pg.waitForTimeout(2500);
    let r = await pg.T(() => ({dead: !__T.enemies.some(e => e.active && e.type === 'sorcerer' && e.st === 'ground'), shields: __T.shieldDrops.filter(k => k.on).length}));
    assert(r.dead && r.shields === 0, 'congelato e ucciso: ' + JSON.stringify(r));
    // teletrasporto: ricompare stretto e allungato, poi torna alla scala normale
    await fresh(); await frames(40);
    await pg.T(() => { const s = __T.enemies.find(e => e.active && e.type === 'sorcerer'); s.popBubble(); });
    await frames(2);
    r = await pg.T(() => { const g = __T.enemies.find(e => e.active && e.type === 'sorcerer').m.g.scale; return {x: g.x, y: g.y}; });
    assert(r.y > r.x * 1.3, 'ricomparsa senza deformazione: ' + JSON.stringify(r));
    await pg.waitForTimeout(800);
    r = await pg.T(() => { const g = __T.enemies.find(e => e.active && e.type === 'sorcerer').m.g.scale; return {x: +g.x.toFixed(3), y: +g.y.toFixed(3)}; });
    assert(r.x === 1.35 && r.y === 1.35, 'dopo la ricomparsa la scala torna normale: ' + JSON.stringify(r));
    // Flame Storm: con la bolla su, la bolla scoppia e lui non brucia; un Fighter nello stesso giro brucia
    await fresh(); await frames(40);
    await pg.T(() => { __T.spawnEnemyAt('fighter', 3, 0); const F = __T.game.favors.get('flame'); F.level = F.max; __T.elv.flame = F.max; F.choose(); });
    await pg.waitForTimeout(1500);
    r = await pg.T(() => { const s = __T.enemies.find(e => e.type === 'sorcerer'), f = __T.enemies.find(e => e.type === 'fighter');
      return {sAlive: s.active && s.st === 'ground' && !s.charred, sHp: s.hp, bubble: s.bubbleOn, sBurn: s.has('burn'), fBurned: f.has('burn') || f.charred || !f.active}; });
    assert(r.sAlive && r.sHp === 1 && !r.bubble && !r.sBurn && r.fBurned, 'Flame Storm sul sorcerer con la bolla: ' + JSON.stringify(r));
  },
  async 'sorcerer: la sfera colpisce il player e le armi non la respingono'(pg) {
    await play(pg);
    await pg.T(() => { for (const d of __T.enemies) if (d.active) d.active = false, d.m.g.visible = false; __T.game.waves.phase = 'pause'; __T.game.waves.t = 999;
      __T.P.pos.set(0, 0, 0); __T.P.vel.set(0, 0, 0); __T.hp = 99; __T.spawnEnemyAt('sorcerer', 3, 9); });
    const r = await pg.evaluate(async () => {
      const S = await import('/src/entities/enemies/Sorcerer.js'), P = __T.P, s = __T.enemies.find(e => e.active && e.type === 'sorcerer');
      const wait = f => new Promise(res => { const t0 = performance.now(); const k = () => { P.pos.set(0, 0, 0); const v = f(); if (v || performance.now() - t0 > 25000) res(v); else requestAnimationFrame(k); }; k(); });
      P.inv = 0;
      // fendente rivolto alla sfera quando è a portata: non la respinge, prosegue e colpisce il player
      const o = await wait(() => S.orbs.find(q => q.on && Math.hypot(q.g.position.x, q.g.position.z) < 2.6));
      if (!o) return 'no orb';
      const v0 = [o.v.x, o.v.z];
      P.yaw = Math.atan2(o.g.position.x, o.g.position.z); __T.game.atkCd = 0; P.startAttack('primary');
      for (let i = 0; i < 4; i++) await new Promise(res => requestAnimationFrame(res));
      const same = !o.deflected && (o.v.x * v0[0] + o.v.z * v0[1]) > 0;
      await wait(() => !o.on);
      return {same, deflected: o.deflected, hurt: P.inv > 0, shield: s.bubbleOn};
    });
    assert(typeof r === 'object', 'sfera non lanciata: ' + r);
    assert(r.same && !r.deflected, 'un attacco con l\'arma ha respinto la sfera: ' + JSON.stringify(r));
    assert(r.hurt, 'la sfera non ha colpito il player: ' + JSON.stringify(r));
    assert(r.shield, 'la bolla del sorcerer è scoppiata senza essere colpita');
  },
  async 'knight: scudo para, congelato no'(pg) {
    await play(pg);
    const a = await pg.T(() => {
      __T.spawnEnemyAt('knight', 0, -2.5);
      const k = __T.enemies.find(e => e.active && e.type === 'knight'), P = __T.P;
      P.yaw = Math.atan2(k.pos.x - P.pos.x, k.pos.z - P.pos.z); k.yaw = P.yaw + Math.PI; k.ai = 'approach';
      const hp = k.hp, sh = k.shieldHp; __T.playerHits();
      return {dhp: hp - k.hp, dsh: sh - k.shieldHp};
    });
    assert(a.dhp === 0 && a.dsh === 1, 'colpo frontale: ' + JSON.stringify(a));
    await pg.T(() => { __T.game.favors.get('sword').level = 5; __T.game.favors.get('pommel').level = 3; __T.game.favors.pool = ['ice', 'wrath'].map(id => __T.game.favors.get(id)); __T.game.favors.get('ice').level = 5; __T.openFavor(); }); await pg.click('.fcard[data-id="ice"]');
    const b = await pg.T(() => {
      const k = __T.enemies.find(e => e.active && e.type === 'knight'), P = __T.P;
      P.yaw = Math.atan2(k.pos.x - P.pos.x, k.pos.z - P.pos.z); k.yaw = P.yaw + Math.PI; k.hitId = -9;
      const hp = k.hp, sh = k.shieldHp; __T.playerHits();
      return {dhp: hp - k.hp, dsh: sh - k.shieldHp, fr: k.statuses.time('frozen')};
    });
    assert(b.fr > 0 && b.dhp === 1 && b.dsh === 0, 'colpo su congelato: ' + JSON.stringify(b));
  },
  async 'knight: lo scudo si consuma e si rompe, il gioco prosegue e poi il corpo si colpisce'(pg) {
    await play(pg);
    const r = await pg.evaluate(async () => {
      const {Hit, resolveHit} = await import('/src/combat/Hit.js');
      const P = __T.P; P.pos.set(0, 0, 0); P.inv = 99;
      __T.spawnEnemyAt('knight', 0, 3);
      const k = __T.enemies.find(e => e.active && e.type === 'knight'); k.yaw = Math.PI;
      const hp = k.hp, n = k.shieldHp;
      for (let i = 0; i < n; i++) { k.yaw = Math.PI; k.pos.set(0, 0, 3); resolveHit(new Hit(P, k, 0, 1)); }
      const out = {shield: k.shield, vis: k.shieldG.visible, dhp0: hp - k.hp};
      const t0 = __T.game.tAlive; await new Promise(r => setTimeout(r, 700)); out.alive = __T.game.tAlive > t0;
      k.yaw = Math.PI; resolveHit(new Hit(P, k, 0, 1)); out.dhp1 = hp - k.hp;
      return out;
    });
    assert(r.shield === false && r.vis === false && r.dhp0 === 0 && r.alive && r.dhp1 === 1, 'rottura dello scudo: ' + JSON.stringify(r));
  },
  async 'caduta nemico: fumetto'(pg) {
    await play(pg);
    await pg.T(() => { __T.spawnEnemyAt('fighter', -6, 0); });
    await sleep(500);
    await pg.T(() => { const e = __T.enemies.find(e => e.active); e.pos.x = -__T.EDGE - 0.1; e.vel.set(-4, 0, 0); });
    await pg.until(() => [...document.querySelectorAll('.yell')].some(n => n.style.display !== 'none'));
  },
  async 'morte per bruciatura: corpo annerito, mucchietto di carbone, niente sangue'(pg) {
    await play(pg, true);
    const r = await pg.evaluate(async () => {
      const B = await import('/src/combat/status/Burning.js'), S = await import('/src/progression/skull-charge.js');
      for (const e of __T.enemies) { e.active = false; e.m.g.visible = false; }
      __T.spawnEnemyAt('archer', 0, 5); const e = __T.enemies.find(e => e.active);
      await new Promise(r => setTimeout(r, 300));
      e.hp = 1; e.cd = 9; B.burn(e); e.statuses.get('burn').t = 0.05;
      const splats0 = S.absorbs.filter(a => a.on && !a.noSplat).length;
      await new Promise(r => { const t = () => e.st !== 'ground' ? r() : requestAnimationFrame(t); t(); });
      const black = e.charred && (() => { let all = true; e.m.g.traverse(o => { if (o.isMesh && o.material.color.getHex() !== 0x161412) all = false; }); return all; })();
      await new Promise(r => { const t = () => e.deadT > 0.4 ? r() : requestAnimationFrame(t); t(); });
      const hidden = !e.m.g.visible, splats = S.absorbs.filter(a => a.on && !a.noSplat).length - splats0, flow = S.absorbs.some(a => a.on && a.noSplat);
      await new Promise(r => { const t = () => !e.active ? r() : requestAnimationFrame(t); t(); });
      // di nuovo in campo: i materiali originali tornano
      __T.spawnEnemyAt('archer', 0, 5);
      const again = __T.enemies.find(x => x.active);
      let restored = true; again.m.g.traverse(o => { if (o.isMesh && o.material.color.getHex() === 0x161412) restored = false; });
      return {black, hidden, splats, flow, restored, charredAgain: again.charred};
    });
    assert(r.black && r.hidden && r.splats === 0 && r.flow && r.restored && !r.charredAgain, 'carbone: ' + JSON.stringify(r));
  },
};
