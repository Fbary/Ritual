// Test — grafica: draw call, nuvole, effetti istanziati, terreno, filtro retro
const {assert, play, sleep} = require('../lib');

exports.tests = {
  async 'draw call: arena e personaggi cotti (render/bake.js) restano nel budget, con player e un nemico per tipo'(pg) {
    await play(pg, true);
    const r = await pg.evaluate(async () => {
      const {renderer} = await import('/src/render/world.js');
      for (const o of __T.enemies) { o.active = false; o.m.g.visible = false; }
      const kinds = ['fighter', 'archer', 'knight', 'slime', 'sorcerer'];
      kinds.forEach((k, i) => __T.spawnEnemyAt(k, -4 + i * 2, 3));
      await new Promise(res => setTimeout(res, 600));
      // draw call di un fotogramma (tutti i render del fotogramma, ombre comprese)
      const R = renderer.render.bind(renderer); let calls = 0, frames = 0;
      renderer.render = (sc, c) => { R(sc, c); calls += renderer.info.render.calls; };
      await new Promise(res => requestAnimationFrame(() => { calls = 0; requestAnimationFrame(() => requestAnimationFrame(res)); }));
      renderer.render = R; frames = 2;
      // pezzi visibili per modello
      const pieces = o => { let n = 0; o.traverse(x => { if (!x.isMesh) return; let v = x; while (v && v.visible) v = v.parent; if (!v) n++; }); return n; };
      const models = Object.fromEntries(__T.enemies.filter(e => e.active).map(e => [e.kind || e.type, pieces(e.m.g)]));
      return {calls: calls / frames, models, player: pieces(__T.P.m.g), mats: __T.enemies.filter(e => e.active).every(e => e.m.mats.some(m => m.vertexColors))};
    });
    // prima della cottura erano ~390 (circa 60 pezzi per personaggio, ognuno disegnato anche nelle ombre)
    assert(r.calls < 160, 'draw call per fotogramma: ' + JSON.stringify(r));
    assert(Object.values(r.models).every(n => n <= 22) && r.player <= 16, 'pezzi per modello: ' + JSON.stringify(r));
    assert(r.mats, 'il materiale cotto del corpo è in mats (lampo e tinte degli stati): ' + JSON.stringify(r));
  },
  async 'nuvole: in coda solo i cumuli dentro l\'inquadratura (render/world.js cullClouds), anche con la camera allargata'(pg) {
    await play(pg, true);
    const look = () => pg.evaluate(async () => {
      const {clouds} = await import('/src/render/world.js');
      const {camera} = await import('/src/render/camera.js');
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      const fr = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      const m = new THREE.Matrix4(), sp = new THREE.Sphere();
      let total = 0, shown = 0, wrong = 0, tris = 0;
      for (const im of clouds.children) {
        const C = im.userData.cull, set = new Set(C.shown.subarray(0, im.count));
        total += C.n; shown += im.count; tris += im.count * im.geometry.index.count / 3;
        for (let i = 0; i < C.n; i++) {
          m.fromArray(C.all, i * 16).premultiply(clouds.matrixWorld);
          sp.center.setFromMatrixPosition(m); sp.radius = m.getMaxScaleOnAxis();
          if (fr.intersectsSphere(sp) !== set.has(i)) wrong++;
        }
        for (let t = 0; t < im.count; t++) for (let k = 0; k < 16; k++) if (im.instanceMatrix.array[t * 16 + k] !== C.all[C.shown[t] * 16 + k]) { wrong++; break; }
      }
      return {total, shown, wrong, tris};
    });
    const a = await look();
    await pg.evaluate(() => { __T.game.camZoomTo = __T.game.camZoom = 1.8; });
    const b = await look();
    await pg.evaluate(() => { __T.game.camZoomTo = __T.game.camZoom = 1; });
    // prima: tutti i ~4600 cumuli (~370k triangoli) a ogni fotogramma
    assert(a.wrong === 0 && b.wrong === 0, 'in coda esattamente i cumuli in campo: ' + JSON.stringify([a, b]));
    assert(a.shown < a.total * 0.2 && a.tris < 70000, 'in partita se ne disegna una piccola parte: ' + JSON.stringify(a));
    assert(b.shown > a.shown, 'con la camera allargata se ne vedono di più: ' + JSON.stringify([a, b]));
  },
  async 'effetti istanziati (fx/instanced.js): poche draw call con tutti gli elementi, nessuna mesh per particella, ordine dei trasparenti come prima'(pg) {
    await play(pg, true);
    const r = await pg.evaluate(async () => {
      const {renderer, scene} = await import('/src/render/world.js');
      const {camera} = await import('/src/render/camera.js');
      const I = await import('/src/fx/instanced.js');
      const g = __T.game, P = __T.P;
      for (const o of __T.enemies) { o.active = false; o.m.g.visible = false; }
      ['fighter', 'knight', 'slime'].forEach((k, i) => __T.spawnEnemyAt(k, -2 + i * 2, 2.5));
      __T.elv.flame = __T.elv.ice = __T.elv.thunder = 3;
      // un paio di colpi infusi: fiamme, gelo, scosse, scintille, sangue
      const R = renderer.render.bind(renderer); let calls = 0, frames = 0, live = 0;
      renderer.render = (sc, c) => { R(sc, c); calls += renderer.info.render.calls; };
      for (let k = 0; k < 2; k++) {
        P.yaw = 0; g.atkCd = 0; P.startAttack('primary');
        for (let f = 0; f < 20; f++) await new Promise(res => requestAnimationFrame(() => { frames++; res(); }));
        live = Math.max(live, [I.fxPool, I.arcPool, I.addPool, I.solidPool].reduce((n, p) => n + p.ghosts.filter(m => m.visible).length, 0));
      }
      renderer.render = R;
      const loose = [I.fxPool, I.arcPool, I.addPool, I.solidPool].some(p => p.ghosts.some(m => m.parent));
      __T.elv.flame = __T.elv.ice = __T.elv.thunder = 0;
      // ordine: due particelle (fiamma davanti, gelo dietro) e un velo trasparente in mezzo
      const pool = I.instPool({material: new THREE.MeshBasicMaterial({transparent: true, depthWrite: false}), sorted: true});
      const near = I.ghost(pool), far = I.ghost(pool);
      const veil = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({transparent: true, opacity: 0.5}));
      scene.add(veil);
      const cp = camera.position, dir = new THREE.Vector3(); camera.getWorldDirection(dir);
      const at = (o, d, side) => o.position.copy(cp).addScaledVector(dir, d).add(new THREE.Vector3(side, 0, 0));
      const drawn = () => { I.syncInstanced(camera); return pool.chunks.filter(c => c.mesh.visible).map(c => c.mesh.count); };
      at(far, 12, 0); at(veil, 10, 0); at(near, 8, 0); veil.updateMatrixWorld();
      const overlap = drawn();   // il velo sta tra le due e le copre: due blocchi (lontana, velo, vicina)
      at(veil, 10, 6); veil.updateMatrixWorld();
      const apart = drawn();     // il velo è di lato: un blocco solo, l'ordine non cambia i pixel
      near.visible = far.visible = false; scene.remove(veil); I.syncInstanced(camera);
      const idx = [I.arcPool, I.solidPool].every(p => p.chunks.every(c => c.mesh.geometry.index));
      return {fps: calls / frames, live, loose, overlap, apart, idx};
    });
    // prima: una draw call per particella (con tutti gli elementi al massimo anche 700-1100 per fotogramma)
    assert(r.live > 20, 'le particelle ci sono (massimo visibile insieme: sotto carico scende, ~38-60): ' + JSON.stringify(r));
    assert(!r.loose, 'le particelle non sono mesh in scena: ' + JSON.stringify(r));
    assert(r.fps < 260, 'draw call per fotogramma con i colpi infusi: ' + JSON.stringify(r));
    assert(JSON.stringify(r.overlap) === '[1,1]' && JSON.stringify(r.apart) === '[2]', 'ordine con gli altri trasparenti: ' + JSON.stringify(r));
    assert(r.idx, 'i blocchi del cubo hanno l\'indice della geometria: ' + JSON.stringify(r));
  },
  async 'terreno: lastricato desaturato (GROUND_SAT), ma il viola acceso di rune, teschio e riempimento resta quello della palette'(pg) {
    await pg.goto(pg.base + '/index.html?test'); await pg.until(() => window.__T);
    const r = await pg.evaluate(async () => {
      const {PAL} = await import('/src/data/palette.js'), {RUNE_COLORS} = await import('/src/fx/runes.js'), S = await import('/src/render/skull.js'), W = await import('/src/render/world.js');
      const sat = hex => { const h = {}; new THREE.Color(hex).getHSL(h); return +h.s.toFixed(3); };
      return {runeOn: RUNE_COLORS.ON.getHex() === 0x5a3cb0, runeGlow: RUNE_COLORS.GLOW.getHex() === 0x4a30b4, skull: S.SKULL_GLOW.getHex() === PAL.player,
        skullDark: S.SKULL_DARK_GLOW.getHex() === PAL.playerDeep, fill: S.fillMat.color.getHex() === PAL.player,
        ground: [sat(0xd6b27f), sat(W.gc(0xd6b27f))]};
    });
    assert(r.runeOn && r.runeGlow && r.skull && r.skullDark && r.fill, 'viola acceso desaturato: ' + JSON.stringify(r));
    assert(Math.abs(r.ground[1] / r.ground[0] - 0.544) < 0.01, 'terreno desaturato a 0.544: ' + JSON.stringify(r));
  },
  async 'retro: fisso a 0.3, slider nascosto che dosa l\'effetto in tempo reale'(pg) {
    await play(pg);
    const set = v => pg.T(v => { const i = document.getElementById('retro'); i.value = v; i.dispatchEvent(new Event('input')); }, v);
    assert(await pg.T(() => __T.retro.amount) === 0.3, 'non parte da 0.3');
    assert(await pg.T(() => getComputedStyle(document.querySelector('.retro')).display) === 'none', 'slider visibile');
    await set(0.5); await sleep(150);
    const a = await pg.T(() => ({w: __T.retro.size.w, cw: document.querySelector('canvas').width}));
    await set(1); await sleep(150);
    const b = await pg.T(() => __T.retro.size.w);
    assert(a.w < a.cw && b < a.w, 'risoluzione non scende: ' + JSON.stringify({a, b}));
    await set(0);
  },
};
