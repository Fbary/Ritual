// Test — modello, pose, bordo, morte
const {assert, play, sleep} = require('../lib');

exports.tests = {
  async 'stati del player: presa, libero, bilico, caduta, morte e partita nuova passano dalla macchina a stati'(pg) {
    await play(pg, true);
    const r = await pg.evaluate(async () => {
      const {update} = await import('/src/update.js'), P = __T.P, g = __T.game, out = {}, go = P.go, log = [];
      P.go = function (n) { log.push(n); return go.call(this, n); };
      const see = k => { out[k] = [P.act, P.st, P.teetering, g.arming.on].join(); }, run = n => { for (let i = 0; i < n; i++) update(1 / 60); };
      see('free');
      g.arming.prepare(); g.arming.start({id: 'spear', name: ''}); see('arming'); for (let i = 0; i < 300 && P.act === 'arming'; i++) update(1 / 60); see('armed');
      const lip = () => { P.pos.set(__T.EDGE + 0.05, 0, 0); P.vel.set(1, 0, 0); P.stun = 0; P.atkT = -1; update(1 / 60); };
      const move = g.input.move; lip(); see('teeter'); g.input.move = () => ({x: -1, z: 0}); run(2); g.input.move = move; see('saved'); out.teeterT = P.teeterT;
      lip(); g.hp = 1; P.inv = 0; P.shieldHp = 0; __T.hurtPlayer(-1, 0); see('killed'); run(10); see('dead');
      __T.startGame(); see('again'); P.pos.set(__T.EDGE + 1, 0, 0); P.vel.set(30, 0, 0); update(1 / 60); see('fall');
      let err = ''; try { P.go('ballo'); } catch (e) { err = e.message; }
      P.go = go; out.err = err; out.log = log.join();
      return out;
    });
    const want = {free: 'free,ground,false,false', arming: 'arming,ground,false,true', armed: 'free,ground,false,false', teeter: 'teeter,ground,true,false', saved: 'free,ground,false,false',
      killed: 'dead,dead,false,false', dead: 'dead,dead,false,false', again: 'free,ground,false,false', fall: 'fall,fall,false,false'};
    for (const k in want) assert(r[k] === want[k], k + ': ' + JSON.stringify(r));
    assert(r.teeterT === -1 && /stato sconosciuto/.test(r.err) && r.log === 'arming,free,teeter,free,teeter,dead,free,fall,ballo', JSON.stringify(r));
  },
  async 'scudo: il lampo dura lo stesso tempo a 60 e a 120 Hz'(pg) {
    await play(pg, true);
    const r = await pg.evaluate(async () => {
      const {update} = await import('/src/update.js'), P = __T.P, out = {};
      for (const hz of [60, 120]) {
        P.shieldHp = 2; P.stun = 0; P.shFlash = 0.16; let t = 0;
        do { update(1 / hz); t += 1 / hz; } while (P.shieldMat.emissive.r > 0 && t < 1);
        out[hz] = t;
      }
      return out;
    });
    assert(r[60] > 0.14 && r[60] < 0.19 && Math.abs(r[60] - r[120]) < 0.02, 'durata del lampo: ' + JSON.stringify(r));
  },
  async 'passi: camminata fluida con uno sbuffo di polvere a ogni appoggio, niente da fermi'(pg) {
    await play(pg, true);
    const r = await pg.evaluate(async () => {
      const {fxPool} = await import('/src/fx/instanced.js');
      const g = __T.game, P = __T.P, frame = () => new Promise(r => requestAnimationFrame(r));
      const dust = () => fxPool.ghosts.filter(m => m.visible && m.userData.pal === 'dust').length;
      g.waves.phase = 'pause'; g.waves.t = 1e9;
      for (const e of __T.enemies) { e.active = false; e.m.g.visible = false; }
      const mv = g.input.move;
      P.pos.set(5, 0, 4); P.vel.set(0, 0, 0); g.input.move = () => ({x: 0, z: 0});
      for (let i = 0; i < 90; i++) await frame();
      const still = dust();
      P.pos.set(-12, 0, 4); g.input.move = () => ({x: 1, z: 0});
      let run = 0, legs = new Set();
      for (let i = 0; i < 60; i++) { await frame(); run = Math.max(run, dust()); legs.add(P.m.legL.rotation.x.toFixed(2)); }
      g.input.move = mv;
      return {still, run, poses: legs.size};
    });
    assert(r.still === 0 && r.run > 0 && r.poses > 20, 'polvere ai passi: ' + JSON.stringify(r));
  },
  async 'ginocchio: snodo sotto la gamba, piega nella fase di volo camminando, gamba d appoggio poco piegata, da fermi la piega della guardia'(pg) {
    await play(pg, true);
    const r = await pg.evaluate(async () => {
      const g = __T.game, P = __T.P, m = P.m, frame = () => new Promise(r => requestAnimationFrame(r));
      for (const e of __T.enemies) { e.active = false; e.m.g.visible = false; }
      const rig = m.shinL.parent === m.legL && m.shinR.parent === m.legR && m.shinL.children.length > 0 && Math.abs(m.shinL.position.y + 0.4) < 1e-6;
      const mv = g.input.move;
      P.pos.set(-12, 0, 4); P.vel.set(0, 0, 0); g.input.move = () => ({x: 0.55, z: 0});   // camminata (sotto la soglia della corsa)
      let max = 0, both = 0, minStance = 9;
      for (let i = 0; i < 60; i++) { await frame(); const a = m.shinL.rotation.x, b = m.shinR.rotation.x;
        max = Math.max(max, a, b); if (a > 0.6 && b > 0.6) both++; if (i > 20) minStance = Math.min(minStance, a, b); }
      g.input.move = () => ({x: 0, z: 0});
      for (let i = 0; i < 90; i++) await frame();
      const still = [m.shinL.rotation.x, m.shinR.rotation.x];
      g.input.move = mv;
      return {rig, max, both, minStance, still};
    });
    assert(r.rig, 'snodo del ginocchio: ' + JSON.stringify(r));
    // camminando al 55%: piega del passo più quella della guardia allentata (di 0.6 × 0.55); da fermi resta solo quella della guardia
    assert(r.max > 1.0 && r.max < 1.3 && r.both === 0 && r.minStance < 0.5, 'piega camminando: ' + JSON.stringify(r));
    assert(r.still.every(v => Math.abs(v - 0.6) < 0.01), 'da fermi la piega della guardia: ' + JSON.stringify(r));
  },
  async 'corsa: oltre il 60% della velocità la camminata sfuma nella corsa, gomiti piegati, guardia sciolta, piedi a terra e porto dell arma da corsa, con tutte le armi'(pg) {
    await play(pg, true);
    const r = await pg.evaluate(async () => {
      const g = __T.game, P = __T.P, m = P.m, frame = () => new Promise(r => requestAnimationFrame(r));
      // (fotogrammi lenti: la strada percorsa varia; vicino al bordo si torna indietro senza fermarsi)
      const calm = () => { for (const e of __T.enemies) { e.active = false; e.m.g.visible = false; } if (P.pos.x > 6) P.pos.x = -12; };
      const mv = g.input.move, out = {};
      const sole = s => s.localToWorld(new THREE.Vector3(0, -0.44, 0)).y;
      // distanza dal riquadro della testa di un punto dell'arma (spazio dell'arma)
      const toHead = (o, y) => { const v = o.localToWorld(new THREE.Vector3(0, y, 0)); m.head.worldToLocal(v);
        return Math.hypot(Math.max(0, Math.abs(v.x) - 0.17), Math.max(0, Math.abs(v.y - 0.02) - 0.36), Math.max(0, Math.abs(v.z + 0.04) - 0.24)); };
      for (const w of ['sword', 'spear', 'hammer']) {
        __T.arm(w); for (let i = 0; i < 400 && (g.arming.on || i < 100); i++) { await frame(); calm(); }
        P.pos.set(-12, 0, 4); P.vel.set(0, 0, 0); P.yaw = Math.PI / 2;
        let k = 0.5; g.input.move = () => ({x: k, z: 0});
        const o = {walkRun: 0, walkFore: 0, run: 1, knee: 0, bx: 9, fore: 0, splay: 0, footLow: 9, footHigh: -9, head: 9, st: ''};
        for (let i = 0; i < 50; i++) { await frame(); calm(); o.walkRun = Math.max(o.walkRun, P.run); o.walkFore = Math.max(o.walkFore, Math.abs(m.foreL.rotation.x), Math.abs(m.foreR.rotation.x)); }
        k = 1;
        for (let i = 0; i < 70; i++) { await frame(); calm(); if (i < 40) continue;
          m.g.updateMatrixWorld(true);
          o.run = Math.min(o.run, P.run); o.knee = Math.max(o.knee, m.shinL.rotation.x, m.shinR.rotation.x); o.bx = Math.min(o.bx, m.body.rotation.x);
          o.fore = Math.min(o.fore, m.foreL.rotation.x); o.splay = Math.max(o.splay, Math.abs(m.legL.rotation.z));
          const f = Math.min(sole(m.shinL), sole(m.shinR)); o.footLow = Math.min(o.footLow, f); o.footHigh = Math.max(o.footHigh, f);
          const W = P.weapon, obj = W.mesh || m.sword, ys = w === 'sword' ? [-0.2, -0.6, -1.0, -1.3] : w === 'spear' ? [-1.8, -1.2, -0.6, 0, 0.7] : [0.8, 0, -0.8, -1.4];
          for (const y of ys) o.head = Math.min(o.head, toHead(obj, y));
          if (w === 'spear') o.out = m.sword.rotation.z;
          if (w === 'hammer') {   // presa scivolata verso la testa, sinistra lontana dal manico, testa del martello dietro e sopra la spalla
            const hb = m.body.worldToLocal(W.mesh.localToWorld(new THREE.Vector3(0, -1.5, 0))), hl = m.foreL.localToWorld(new THREE.Vector3(0, -0.33, 0));
            const a = W.mesh.localToWorld(new THREE.Vector3(0, 0.86, 0)), b = W.mesh.localToWorld(new THREE.Vector3(0, -1.37, 0)), ab = b.clone().sub(a);
            const t = Math.max(0, Math.min(1, hl.clone().sub(a).dot(ab) / ab.lengthSq())), dl = hl.distanceTo(a.addScaledVector(ab, t));
            o.slide = W.slide; o.hz = Math.max(o.hz ?? -9, hb.z); o.hy = Math.min(o.hy ?? 9, hb.y); o.left = Math.min(o.left ?? 9, dl);
          }
        }
        k = 0.5;
        for (let i = 0; i < 70; i++) { await frame(); calm(); }
        o.st = P.st; o.after = [P.run, m.foreL.rotation.x, m.foreR.rotation.x, w === 'spear' ? m.sword.rotation.z : 0].map(v => +v.toFixed(3)).join();
        out[w] = o;
      }
      g.input.move = mv;
      return out;
    });
    for (const w in r) {
      const o = r[w], s = w + ': ' + JSON.stringify(o);
      assert(o.st === 'ground' && o.walkRun === 0 && o.walkFore === 0, 'camminando al 50% resta la camminata di sempre ' + s);
      assert(o.run > 0.99 && o.knee > 1.7 && o.bx > 0.3 && o.fore < -0.9 && o.splay < 1e-3, 'corsa piena: ginocchia, busto, gomiti, guardia sciolta ' + s);
      assert(o.footLow > -0.03 && o.footHigh > 0.02, 'piedi: mai sotto terra, un attimo di volo ' + s);
      assert(o.head > 0.1, 'l arma non tocca la testa ' + s);
      assert(o.after === '0,0,0,0', 'rallentando torna la camminata ' + s);
    }
    assert(Math.abs(r.spear.out + 0.2) < 0.01, 'lancia un po in fuori: ' + JSON.stringify(r.spear));
    const h = r.hammer;
    assert(Math.abs(h.slide + 0.3) < 0.03 && h.hz < -0.3 && h.hy > 1.6 && h.left > 0.25, 'martello in spalla: ' + JSON.stringify(h));
  },
  async 'corsa: le mosse partono a gomiti tesi anche correndo'(pg) {
    await play(pg, true);
    const r = await pg.evaluate(async () => {
      const g = __T.game, P = __T.P, m = P.m, frame = () => new Promise(r => requestAnimationFrame(r));
      const calm = () => { for (const e of __T.enemies) { e.active = false; e.m.g.visible = false; } if (P.pos.x > 6) P.pos.x = -12; };
      const mv = g.input.move, out = {};
      for (const w of ['sword', 'spear', 'hammer']) {
        __T.arm(w); for (let i = 0; i < 400 && (g.arming.on || i < 100); i++) { await frame(); calm(); }
        P.pos.set(-12, 0, 4); P.vel.set(0, 0, 0); P.yaw = Math.PI / 2; g.input.move = () => ({x: 1, z: 0});
        for (let i = 0; i < 50; i++) { await frame(); calm(); }
        const before = P.run; g.atkCd = 0; P.startAttack('primary');
        let fore = 0, n = 0;
        for (let i = 0; i < 90 && P.atkT >= 0; i++) { await frame(); calm(); if (P.atkT >= 0) { n++; fore = Math.max(fore, Math.abs(m.foreL.rotation.x), Math.abs(m.foreR.rotation.x)); } }
        g.input.move = () => ({x: 0, z: 0});
        for (let i = 0; i < 40; i++) { await frame(); calm(); }
        out[w] = {before, n, fore};
      }
      g.input.move = mv;
      return out;
    });
    for (const w in r) assert(r[w].before > 0.99 && r[w].n > 5 && r[w].fore === 0, 'mossa dalla corsa ' + w + ': ' + JSON.stringify(r));
  },
  async 'guardia: ginocchia piegate con il piede più basso a terra, con tutte le armi'(pg) {
    await play(pg, true);
    const r = await pg.evaluate(async () => {
      const g = __T.game, P = __T.P, m = P.m, frame = () => new Promise(r => requestAnimationFrame(r));
      for (const e of __T.enemies) { e.active = false; e.m.g.visible = false; }
      const out = {};
      for (const w of ['sword', 'spear', 'hammer']) {
        __T.arm(w); for (let i = 0; i < 400 && (g.arming.on || i < 100); i++) { await frame(); for (const e of __T.enemies) { e.active = false; e.m.g.visible = false; } }
        P.pos.set(5, 0, 0); P.vel.set(0, 0, 0);
        for (let i = 0; i < 60; i++) { await frame(); for (const e of __T.enemies) { e.active = false; e.m.g.visible = false; } }
        P.m.g.updateMatrixWorld(true);
        const sole = s => s.localToWorld(new THREE.Vector3(0, -0.84 + 0.4, 0.08)).y;   // fondo della suola nello stinco
        out[w] = {st: P.st, guard: +P.guard.toFixed(2), knee: +m.shinL.rotation.x.toFixed(2), foot: +Math.min(sole(m.shinL), sole(m.shinR)).toFixed(3), by: +m.body.position.y.toFixed(3)};
      }
      return out;
    });
    for (const w in r) assert(r[w].st === 'ground' && r[w].guard === 1 && r[w].knee > 0.55 && Math.abs(r[w].foot) < 0.03 && r[w].by < -0.035, 'guardia ' + w + ': ' + JSON.stringify(r));
  },
  async 'martello: ginocchia nel colpo a terra, affondo all impatto con il piede avanti a terra e quello dietro sulle punte, poi si rialza'(pg) {
    await play(pg, true);
    const r = await pg.evaluate(async () => {
      const g = __T.game, P = __T.P, m = P.m, frame = () => new Promise(r => requestAnimationFrame(r));
      const calm = () => { for (const e of __T.enemies) { e.active = false; e.m.g.visible = false; } };
      __T.arm('hammer'); for (let i = 0; i < 400 && (g.arming.on || i < 100); i++) { await frame(); calm(); }
      P.pos.set(5, 0, 0); P.vel.set(0, 0, 0); P.yaw = 0; g.atkCd = 0;
      for (let i = 0; i < 30; i++) { await frame(); calm(); }
      P.startAttack('primary');
      const sole = s => s.localToWorld(new THREE.Vector3(0, -0.44, 0)).y;   // centro della suola (il piede segue lo stinco: le punte si inclinano)
      let hit = null;
      for (let i = 0; i < 90 && P.atkT >= 0; i++) { await frame(); calm();
        if (!hit && P.atkT > 0.4 && P.atkT < 0.6) { P.m.g.updateMatrixWorld(true);
          hit = {kL: m.shinL.rotation.x, kR: m.shinR.rotation.x, fL: sole(m.shinL), fR: sole(m.shinR), by: m.body.position.y}; } }
      for (let i = 0; i < 40; i++) { await frame(); calm(); }
      return {hit, after: m.shinL.rotation.x};
    });
    const h = r.hit;
    assert(h && h.kL > 0.9 && h.kR > 0.5 && h.by < -0.12, 'affondo all impatto: ' + JSON.stringify(r));
    assert(Math.abs(h.fL) < 0.02 && h.fR > -0.02 && h.fR < 0.13, 'piede avanti a terra, dietro appena staccato: ' + JSON.stringify(r));
    assert(Math.abs(r.after - 0.6) < 0.02, 'dopo il colpo torna la guardia: ' + JSON.stringify(r));
  },
  async 'presa dell arma: gambe larghe e sguardo al cielo, le ginocchia cedono all impatto con i piedi piantati, poi si rialza e torna in guardia'(pg) {
    await pg.T(() => __T.startGame()); await pg.until(() => __T.state === 'play');   // senz'arma, come a inizio partita
    const r = await pg.evaluate(async () => {
      const g = __T.game, P = __T.P, m = P.m, frame = () => new Promise(r => requestAnimationFrame(r));
      const calm = () => { g.waves.phase = 'pause'; g.waves.t = 1e9; for (const e of __T.enemies) { e.active = false; e.m.g.visible = false; } };
      P.pos.set(4, 0, 0); P.vel.set(0, 0, 0); g.arming.prepare(); g.arming.start({id: 'hammer', name: 'Hammer'});
      const sole = s => s.localToWorld(new THREE.Vector3(0, -0.44, 0)).y;
      let pre = 0, max = 0, at = null, feet = 0, by = 0, splay = 0, look = 0;
      for (let i = 0; i < 400 && g.arming.on; i++) { await frame(); calm(); P.m.g.updateMatrixWorld(true);
        const k = m.shinL.rotation.x;
        if (!g.arming.caught) pre = Math.max(pre, k);
        if (k > max) { max = k; at = g.arming.t; by = m.body.position.y; }
        const lo = Math.abs(Math.min(sole(m.shinL), sole(m.shinR))); feet = Math.max(feet, lo); if (g.arming.t > 0.3 && g.arming.t < 1) { splay = Math.min(splay, m.legL.rotation.z); look = Math.min(look, m.head.rotation.x); } }
      const end = m.shinL.rotation.x;
      for (let i = 0; i < 30; i++) { await frame(); calm(); }
      return {pre, max, at, by, feet, end, guard: m.shinL.rotation.x, armed: g.armed, splay, look};
    });
    assert(r.pre > 0.1 && r.pre < 0.3 && r.max > 0.85 && r.at > 0.62 && r.at < 0.85 && r.by < -0.1, 'piega alla presa: ' + JSON.stringify(r));
    assert(r.feet < 0.03, 'piedi piantati: ' + JSON.stringify(r));
    assert(r.splay < -0.25 && r.look < -0.3, 'gambe larghe e sguardo al cielo nella scena: ' + JSON.stringify(r));
    assert(r.armed && Math.abs(r.guard - 0.6) < 0.05, 'dopo la scena torna la guardia: ' + JSON.stringify(r));
  },
  async 'guardia: posa pronta a riposo con ogni arma (impugnatura solo della spada), si allenta camminando, esce nelle mosse e rientra senza accumularsi'(pg) {
    await play(pg, true);
    const wait = ms => pg.evaluate(ms => new Promise(r => setTimeout(r, ms)), ms);
    const snap = () => pg.T(() => { const m = __T.P.m, f = v => +v.toFixed(4);
      return {g: f(__T.P.guard || 0), lLz: f(m.legL.rotation.z), lLx: f(m.legL.rotation.x), by: f(m.body.position.y), bx: f(m.body.rotation.x), bry: f(m.body.rotation.y),
        hy: f(m.head.rotation.y), aRx: f(m.armR.rotation.x), aRz: f(m.armR.rotation.z), aLz: f(m.armL.rotation.z), sx: f(m.sword.rotation.x), sz: f(m.sword.rotation.z)}; });
    const still = () => pg.T(() => { for (const e of __T.enemies) { e.active = false; e.m.g.visible = false; } const P = __T.P; P.pos.set(5, 0, 0); P.vel.set(0, 0, 0); delete __T.game.input.move; });   // (lontano dal teschio carico)
    // senz'arma (nuova partita, prima della scelta dell'arma): niente guardia
    await pg.T(() => __T.startGame()); await pg.until(() => __T.state === 'play'); await still(); await wait(400);
    let s = await snap();
    assert(s.g === 0 && s.lLz === 0 && s.hy === 0, 'senz\'arma niente guardia: ' + JSON.stringify(s));
    // spada: stance + impugnatura
    await pg.T(() => __T.arm('sword')); await still(); await wait(700);
    const s1 = await snap();
    assert(s1.g === 1 && s1.lLz < -0.1 && s1.by < -0.01 && s1.bx > 0.1 && s1.bry < -0.1 && s1.hy > 0.1, 'guardia della spada: ' + JSON.stringify(s1));
    assert(Math.abs(s1.aRz - 0.3) < 1e-3 && Math.abs(s1.aLz + 0.45) < 1e-3 && Math.abs(s1.sz + 0.22) < 1e-3 && Math.abs(s1.sx + 1.6) < 1e-3 && Math.abs(s1.aRx + 0.55) < 1e-3, 'impugnatura A: ' + JSON.stringify(s1));
    // durante la mossa la guardia esce in un lampo
    await pg.T(() => { __T.game.atkCd = 0; __T.P.startAttack('primary'); });
    await wait(150);
    s = await snap();
    assert(s.g < 0.05 && Math.abs(s.lLz) < 0.01 && Math.abs(s.aRz) < 0.02, 'in mossa niente guardia: ' + JSON.stringify(s));
    await pg.until(() => __T.P.atkT < 0, null, 10000); await still(); await wait(700);
    const s2 = await snap();
    for (const k of Object.keys(s1)) assert(Math.abs(s1[k] - s2[k]) < 2e-3, 'dopo la mossa la guardia torna identica (' + k + '): ' + JSON.stringify([s1, s2]));
    // camminando si allenta (al 55% della velocità: sotto la soglia della corsa, allentata di GUARD_WALK_LOOSEN × 0.55)
    await pg.T(() => { __T.P.pos.set(-8, 0, 4); __T.game.input.move = () => ({x: 0.55, z: 0}); });
    await wait(500);
    s = await snap(); await still();
    assert(s.lLz < -0.02 && s.lLz > s1.lLz * 0.75, 'camminando la guardia si allenta: ' + JSON.stringify(s));
    // correndo si scioglie del tutto e l'impugnatura passa a quella da corsa (braccia lungo i fianchi, lama in fuori)
    await pg.T(() => { __T.P.pos.set(-8, 0, 4); __T.game.input.move = () => ({x: 1, z: 0}); });
    await wait(600);
    s = await snap(); await still();
    assert(s.g === 1 && Math.abs(s.lLz) < 1e-3 && Math.abs(s.aRz - 0.08) < 1e-3 && Math.abs(s.aLz + 0.08) < 1e-3 && Math.abs(s.sz - 0.5) < 1e-3, 'correndo la guardia si scioglie: ' + JSON.stringify(s));
    // lancia e martello: stance sì, impugnatura no (la presa di sempre)
    for (const id of ['spear', 'hammer']) {
      await pg.T(id => __T.arm(id), id); await still(); await wait(700);
      s = await snap();
      assert(s.g === 1 && s.lLz < -0.1 && s.by < -0.01 && s.hy > 0.1, 'guardia comune (' + id + '): ' + JSON.stringify(s));
      if (id === 'spear') assert(s.aRz === 0 && s.aLz === 0 && s.sz === 0, 'la lancia tiene la presa di sempre: ' + JSON.stringify(s));
    }
  },
  async 'morte del player: Defeated'(pg) {
    await play(pg);
    await pg.T(() => { __T.hp = 1; __T.P.shieldHp = 0; __T.P.inv = 0; __T.hurtPlayer(1, 0); });
    await pg.until(() => document.getElementById('over').classList.contains('show'), null, 30000);
    assert(await pg.T(() => document.getElementById('otitle').textContent) === 'Defeated', 'titolo errato');
    const eyes = () => pg.T(() => ({dot: __T.P.m.eyes.map(o => o.visible), x: __T.P.m.eyesX.map(o => o.visible)}));
    let e = await eyes();
    assert(e.dot.join() === 'false,false' && e.x.join() === 'true,true', 'da morto il player ha gli occhi a X: ' + JSON.stringify(e));
    await pg.T(() => __T.startGame());   // nuova partita: tornano gli occhi di sempre
    e = await eyes();
    assert(e.dot.join() === 'true,true' && e.x.join() === 'false,false', 'nuova partita: occhi normali: ' + JSON.stringify(e));
  },
  async 'morte del player: ginocchia e gomiti scalciano in volo, cedono all impatto e restano piegati a terra, la testa poggia sul pavimento; le gambe tagliate crollano sulle ginocchia'(pg) {
    await play(pg, true);
    // registra per ogni frame: in volo, a terra (ginocchio alzato, gomiti piegati), punto più basso del corpo
    const watch = (ranged, secs) => pg.evaluate(([r, secs]) => new Promise(res => {
      const P = __T.P, M = P.m, out = {air: {shin: 0, fore: 0}, low: 9, head: 9, legs: null};
      __T.hp = 1; __T.P.inv = 0; __T.P.shieldHp = 0; P.pos.set(0, 0, 0);
      for (const d of __T.enemies) if (d.active) d.active = false, d.m.g.visible = false;
      __T.spawnEnemyAt(r ? 'archer' : 'fighter', 0, 4); const e = __T.enemies.find(d => d.active);
      __T.resolveHit(new __T.Hit(e, P, 0, -1, {ranged: r}));
      const t0 = performance.now(), v = new THREE.Vector3();
      const legs = __T.tops.find(t => t.on && t.crumple);
      const tick = () => {
        if (P.st !== 'dead') return res(out);
        if (P.deadLand < 0) { out.air.shin = Math.max(out.air.shin, M.shinL.rotation.x, M.shinR.rotation.x); out.air.fore = Math.min(out.air.fore, M.foreL.rotation.x, M.foreR.rotation.x); }
        else if (P.deadT - P.deadLand > 0.5) {
          M.body.updateMatrixWorld(true);   // vertice più basso di braccia e gambe (non il box, che con gli arti ruotati sporge)
          for (const limb of [M.armL, M.armR, M.legL, M.legR]) limb.traverse(o => { if (o.isMesh && !M.sword.children.includes(o)) {
            const a = o.geometry.attributes.position; for (let i = 0; i < a.count; i++) out.low = Math.min(out.low, v.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld).y); } });
          M.head.traverse(o => { if (o.isMesh) { const a = o.geometry.attributes.position; for (let i = 0; i < a.count; i++) out.head = Math.min(out.head, v.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld).y); } });
          out.ground = {shinL: M.shinL.rotation.x, foreL: M.foreL.rotation.x, foreR: M.foreR.rotation.x, sole: M.shinL.localToWorld(v.set(0, -0.44, 0)).y};
        }
        if (legs && legs.on) {
          const L = legs.g.children[0].children[legs.crumple.li], sh = L.children[legs.crumple.si];
          legs.w.updateMatrixWorld(true);
          const o = out.legs || (out.legs = {low: 9, knee: 0, tip: 0});
          o.knee = Math.max(o.knee, sh.rotation.x); o.tip = Math.max(o.tip, legs.tip.rotation.x);
          if (legs.t > 0.3) o.low = Math.min(o.low, sh.localToWorld(v.set(0, -0.44, 0)).y, sh.localToWorld(v.set(0, 0, 0)).y);
        }
        const t = performance.now() - t0, lying = P.deadLand >= 0 && P.deadT - P.deadLand > 0.8;   // a macchina carica cade più tardi: si aspetta che sia a terra
        if (t > 15000 || (t > secs * 1000 && lying)) return res(out);
        requestAnimationFrame(tick);
      };
      tick();
    }), [ranged, secs]);
    // intero (freccia): in volo ginocchia e gomiti si piegano; a terra il ginocchio sinistro alzato col piede sul pavimento
    let k = await watch(true, 6);
    assert(k.air.shin > 0.4 && k.air.fore < -0.3, 'in volo: ' + JSON.stringify(k));
    assert(k.ground && k.ground.shinL > 0.5 && k.ground.foreL < -0.6 && k.ground.foreR < -0.2 && k.ground.sole > -0.05 && k.ground.sole < 0.3, 'a terra: ' + JSON.stringify(k));
    assert(k.low > -0.1, 'a terra braccia e gambe non entrano nel pavimento (prima delle giunture: -0.68): ' + JSON.stringify(k));
    assert(k.head > -0.005 && k.head < 0.05, 'a terra la nuca poggia sul pavimento (prima: -0.14): ' + JSON.stringify(k));
    await pg.until(() => __T.state === 'over', null, 8000);
    // tagliato (fendente): le gambe rimaste cedono in ginocchio e si accasciano all'indietro, senza entrare nel pavimento
    await play(pg, true);
    k = await watch(false, 2.5);
    assert(k.head > -0.005 && k.head < 0.05, 'tagliato: la nuca poggia sul pavimento: ' + JSON.stringify(k));
    assert(k.legs && k.legs.knee > 0.8 && k.legs.tip > 0.9 && k.legs.tip < 1.3 && k.legs.low > -0.05, 'gambe tagliate: ' + JSON.stringify(k.legs));
    await pg.until(() => __T.state === 'over', null, 8000);
  },
  async 'morte del player: schizzi all impatto, strisciata e pozza dove si ferma il corpo; con il taglio pozza anche sotto le gambe; ripulito a ogni partita'(pg) {
    await play(pg, true);
    const kill = ranged => pg.T(r => { const P = __T.P; __T.hp = 1; P.inv = 0; P.shieldHp = 0; P.pos.set(0, 0, 0);
      for (const d of __T.enemies) if (d.active) d.active = false, d.m.g.visible = false;
      __T.spawnEnemyAt(r ? 'archer' : 'fighter', 0, 4); const e = __T.enemies.find(d => d.active);
      __T.resolveHit(new __T.Hit(e, P, 0, -1, {ranged: r})); return __T.deathBloodPieces().length; }, ranged);
    // pezzi a terra: quanti, i più grandi vicino al corpo fermo, al punto d'impatto e (taglio) al punto del colpo
    const look = () => pg.T(() => { const P = __T.P, ps = __T.deathBloodPieces(), b = new THREE.Box3(), v = new THREE.Vector3();
      const near = (x, z, r) => ps.filter(o => Math.hypot(o.position.x - x, o.position.z - z) < r).length;
      let big = 0; for (const o of ps) { b.setFromObject(o); b.getSize(v); big = Math.max(big, Math.max(v.x, v.z)); }
      return {n: ps.length, body: near(P.pos.x, P.pos.z, 1.6), hit: near(0, 0, 1.2), big, y: Math.max(...ps.map(o => o.position.y)), flat: ps.every(o => Math.abs(o.rotation.x + Math.PI / 2) < 1e-6)}; });
    assert(await kill(true) === 0, 'prima dell impatto niente macchie');
    await pg.until(() => __T.state === 'over', null, 10000);
    await pg.waitForTimeout(1500);   // la pozza si allarga in tempo reale
    let k = await look();
    assert(k.n > 30 && k.body >= 8 && k.big > 2.2 && k.y <= 0.03 && k.flat, 'intero: ' + JSON.stringify(k));
    await play(pg, true);
    assert(await pg.T(() => __T.deathBloodPieces().length) === 0, 'nuova partita: macchie non ripulite');
    await kill(false);
    await pg.until(() => __T.state === 'over', null, 10000);
    await pg.waitForTimeout(1500);
    k = await look();
    assert(k.n > 30 && k.body >= 8 && k.hit >= 2, 'tagliato (pozza sotto le gambe: i due strati, i rivoli sono a caso): ' + JSON.stringify(k));
  },
  async 'ucciso vicino al bordo: Defeated'(pg) {
    await play(pg);
    await pg.T(() => { __T.P.pos.set(__T.EDGE - 0.8, 0, 0); __T.hp = 1; __T.P.shieldHp = 0; __T.P.inv = 0; __T.hurtPlayer(1, 0); });
    await pg.until(() => document.getElementById('over').classList.contains('show'), null, 30000);
    assert(await pg.T(() => document.getElementById('otitle').textContent) === 'Defeated', 'titolo errato');
  },
  async 'caduta dal bordo: You fell'(pg) {
    await play(pg);
    await pg.T(() => { __T.P.pos.set(__T.EDGE + 0.3, 0, 0); });
    await pg.until(() => document.getElementById('over').classList.contains('show'), null, 30000);
    assert(await pg.T(() => document.getElementById('otitle').textContent) === 'You fell', 'titolo errato');
  },
  async 'bordo: barcolla, si salva tirando verso l\'interno'(pg) {
    await play(pg);
    await pg.T(() => { __T.P.pos.set(__T.EDGE + 0.05, 0, 0); });
    await pg.until(() => __T.P.teeterT >= 0.1, null, 10000);
    assert(await pg.T(() => __T.P.st === 'ground' && __T.state === 'play'), 'in bilico deve restare a terra');
    await pg.T(() => { __T.game.input.move = () => ({x: -1, z: 0}); });
    await pg.until(() => __T.P.teeterT < 0, null, 10000);
    await pg.T(() => { delete __T.game.input.move; });
    assert(await pg.T(() => __T.P.st === 'ground' && __T.P.vel.x < 0), 'recupero fallito');
  },
  async 'player: modello faccettato con gli stessi pivot, lampo su tutto il corpo, diviso all\'anca se ucciso da una spada (non da frecce), ricomposto a ogni partita'(pg) {
    await play(pg, true);
    // pivot di braccia e gambe e supporto dell'arma agli stessi punti del modello a cubi; ogni materiale del corpo lampeggia al colpo
    const m = await pg.T(() => { const M = __T.P.m, body = new Set(), sw = new Set();
      M.sword.traverse(o => { if (o.material) sw.add(o.material); }); __T.P.shieldG.traverse(o => { if (o.material) sw.add(o.material); });   // arma e scudo raccolto: lampi a parte
      M.body.traverse(o => { if (o.material && !sw.has(o.material)) body.add(o.material); });
      return {arms: [M.armL.position.y, M.armR.position.y, M.armL.position.x, M.armR.position.x], legs: [M.legL.position.y, M.legR.position.y, M.legL.position.x, M.legR.position.x],
        hand: +(M.sword.position.y + M.foreR.position.y).toFixed(6), elbow: [M.foreL.position.y, M.foreR.position.y, M.foreL.parent === M.armL, M.sword.parent === M.foreR].join(), headY: M.head.position.y, missing: [...body].filter(x => !M.mats.includes(x)).length, mats: M.mats.length, eyes: M.eyes.length + M.eyesX.length}; });
    assert(m.arms.join() === '1.52,1.52,-0.43,0.43' && m.legs.join() === '0.84,0.84,-0.16,0.16' && m.hand === -0.6 && m.elbow === '-0.29,-0.29,true,true' && m.missing === 0 && m.eyes === 4, 'modello: ' + JSON.stringify(m));
    // ucciso da una freccia: cade intero
    const kill = ranged => pg.T(r => { __T.hp = 1; __T.P.inv = 0; __T.P.pos.set(0, 0, 0);
      for (const d of __T.enemies) if (d.active) d.active = false, d.m.g.visible = false;
      __T.spawnEnemyAt(r ? 'archer' : 'fighter', 0, 4); const e = __T.enemies.find(d => d.active);
      __T.resolveHit(new __T.Hit(e, __T.P, 0, -1, {ranged: r}));
      return {st: __T.P.st, cut: __T.P.cut, legs: __T.P.m.legL.visible && __T.P.m.legR.visible}; }, ranged);
    let k = await kill(true);
    assert(k.st === 'dead' && !k.cut && k.legs, 'freccia: ' + JSON.stringify(k));
    await pg.until(() => __T.state === 'over', null, 8000);
    // ucciso da un fendente: le gambe restano dove era, il busto vola via e si posa a terra
    await play(pg, true);
    assert(await pg.T(() => !__T.P.cut && __T.P.m.legL.visible && __T.P.m.legR.visible), 'nuova partita: gambe non ricomposte');
    k = await kill(false);
    assert(k.st === 'dead' && k.cut && !k.legs, 'spada: ' + JSON.stringify(k));
    await pg.until(() => __T.P.landed > 0, null, 6000);
    await pg.waitForTimeout(700);
    const d = await pg.T(() => { const M = __T.P.m; M.body.updateMatrixWorld(true); const b = new THREE.Box3();
      M.body.traverse(o => { if (o.isMesh && o.visible && !M.sword.children.includes(o)) { let v = true; for (let p = o; p; p = p.parent) if (!p.visible) v = false; if (v) b.expandByObject(o); } });
      return {minY: b.min.y, maxY: b.max.y, x: __T.P.pos.x, z: __T.P.pos.z}; });
    assert(d.minY > -0.25 && d.minY < 0.4 && d.maxY < 1.4 && Math.hypot(d.x, d.z) > 1.5, 'busto a terra: ' + JSON.stringify(d));
    await pg.until(() => __T.state === 'over', null, 8000);
    await play(pg, true);
    assert(await pg.T(() => !__T.P.cut && __T.P.m.legL.visible && Math.abs(__T.P.m.body.position.y - (__T.P.gOff ? __T.P.gOff.by : 0)) < 1e-6), 'player non ricomposto');   // (al netto dell'abbassamento della guardia)
  },
  async 'nuova partita: torna la posa senz arma; arciere ucciso dalla bruciatura mentre mira: niente linea a terra'(pg) {
    await play(pg, true);
    // con il martello, poi game over e nuova partita: di nuovo la spada di partenza (non impugnata), braccio sinistro libero
    await pg.T(() => __T.arm('hammer'));
    await sleep(300);
    const p = await pg.evaluate(async () => {
      const {reset} = await import('/src/game.js'); reset();
      await new Promise(r => setTimeout(r, 300));
      const P = __T.P; return {id: P.weapon.id, order: P.m.armL.rotation.order, armed: __T.game.armed, back: P.shieldBack};
    });
    assert(p.id === 'sword' && p.order === 'XYZ' && !p.armed && !p.back, 'posa dopo il reset: ' + JSON.stringify(p));
    // arciere in mira, ucciso dalla bruciatura: la linea di mira sparisce
    const a = await pg.evaluate(async () => {
      const B = await import('/src/combat/status/Burning.js');
      for (const e of __T.enemies) { e.active = false; e.m.g.visible = false; }
      __T.spawnEnemyAt('archer', 0, 8); const e = __T.enemies.find(e => e.active);
      await new Promise(r => setTimeout(r, 300));
      e.hp = 1; e.ai = 'aim'; e.aiT = 1; e.stun = 0; B.burn(e); e.statuses.get('burn').t = 0.05;
      await new Promise(r => { const t = () => e.st !== 'ground' ? r() : requestAnimationFrame(t); t(); });
      await new Promise(r => setTimeout(r, 200));
      return {st: e.st, aim: e.aim.visible};
    });
    assert(a.st !== 'ground' && !a.aim, 'linea di mira dopo la morte: ' + JSON.stringify(a));
  },
};
