// Test di regressione: avvia un piccolo server locale, apre il gioco con ?test e verifica le meccaniche principali.
// Uso:  node tests/run.js            (tutti i test)
//       node tests/run.js favor      (solo i test il cui nome contiene "favor")
//       SHARD=1/3 node tests/run.js  (una parte su tre: le parti si possono lanciare insieme)
// Serve Playwright con Chromium (già presente nell'ambiente cloud).
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const TYPES = {'.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
               '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml'};
const server = http.createServer((req, res) => {
  let f = decodeURIComponent(req.url.split('?')[0]); if (f.endsWith('/')) f += 'index.html';
  const p = path.join(ROOT, f);
  if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, {'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store'});
  fs.createReadStream(p).pipe(res);
});

const sleep = ms => new Promise(r => setTimeout(r, ms));
function assert(c, msg) { if (!c) throw new Error(msg); }

// gamepad finto, comandato dal test con press(i) / __gp.axes
const PAD_MOCK = () => {
  window.__gp = {connected: true, axes: [0, 0, 0, 0], buttons: Array.from({length: 17}, () => ({pressed: false, value: 0})),
    vibrationActuator: {playEffect: (t, o) => { (window.__fx = window.__fx || []).push(o); return Promise.resolve('complete'); }}};
  navigator.getGamepads = () => [window.__gp];
  window.press = async (i, ms = 120) => { __gp.buttons[i].pressed = true; await new Promise(r => setTimeout(r, ms)); __gp.buttons[i].pressed = false; await new Promise(r => setTimeout(r, ms)); };
};

let browser, base;
async function open({pad = false, coins} = {}) {
  const ctx = await browser.newContext({viewport: {width: 900, height: 450}});
  if (pad) await ctx.addInitScript(PAD_MOCK);
  if (coins !== undefined) await ctx.addInitScript(c => localStorage.setItem('ritual.coins', String(c)), coins);
  const pg = await ctx.newPage();
  pg.errors = [];
  pg.on('pageerror', e => pg.errors.push(e.message));
  pg.on('console', m => { if (m.type() === 'error') pg.errors.push(m.text()); });
  await pg.goto(base + '/index.html?test');
  await pg.waitForFunction(() => window.__T, null, {timeout: 15000});
  pg.T = (fn, arg) => pg.evaluate(fn, arg);
  pg.until = async (fn, arg, timeout = 15000) => {   // in caso di timeout dice quale condizione aspettava
    try { await pg.waitForFunction(fn, arg, {timeout, polling: 50}); } catch (e) { e.message += ' — aspettava: ' + String(fn).slice(0, 160); throw e; }
  };
  return pg;
}
// partita già armata (salta la scelta e la cinematica dell'arma), prima ondata col suo ritardo solito
// calm: ondate in pausa (i test di meccanica spengono e creano nemici a mano: i rinforzi delle ondate non devono entrare in mezzo)
async function play(pg, calm = false) {
  await pg.T(() => __T.startGame()); await pg.until(() => __T.state === 'play');
  await pg.T(calm => { __T.arm('sword'); __T.P.pos.set(0, 0, 0); if (calm) { __T.game.waves.phase = 'pause'; __T.game.waves.t = 1e9; } }, calm);
}   // al centro: i test di meccanica non dipendono dal punto di comparsa

const tests = {
  async 'libreria suoni: ogni suono si sente e non satura, combo valide, si suona senza errori'(pg) {
    await pg.goto(base + '/sfx.html');
    await pg.until(() => window.__SFX);
    await pg.T(() => __SFX.ready);
    const r = await pg.T(async () => {
      const {SOUND_LIBRARY, SOUNDS} = await import('./src/data/sounds.js');
      const bad = [];
      for (const [id, s] of Object.entries(SOUNDS)) {
        const st = __SFX.stats[id];
        if (!s.name || !s.use || !st || st.peak < 0.1 || st.peak > 1) bad.push(id + ' ' + JSON.stringify(st));
      }
      for (const c of SOUND_LIBRARY) for (const cb of c.combos || []) for (const [k] of cb.seq) if (!c.sounds[k]) bad.push(c.id + ' combo ' + cb.name + ': ' + k);
      return {n: Object.keys(SOUNDS).length, cards: document.querySelectorAll('.card').length, bad};
    });
    assert(r.n >= 50 && r.cards === r.n && !r.bad.length, 'suoni: ' + JSON.stringify(r));
    await pg.click('.card[data-id="sword.slash1"]');
    await pg.click('#sword .combo');
    await pg.click('.chip[data-cat="merchant"]');
    const vis = await pg.T(() => [...document.querySelectorAll('section')].filter(s => !s.hidden).map(s => s.id));
    assert(vis.length === 1 && vis[0] === 'merchant', 'filtro: ' + vis);
    await sleep(300);
  },
  async 'libreria suoni: carica sample, spunta Validato salvata nel browser, export .zip solo delle schede validate'(pg) {
    await pg.goto(base + '/sfx.html');
    await pg.until(() => window.__SFX);
    await pg.T(() => __SFX.ready);
    await pg.T(() => __SFX.clearReview());
    // sample di prova: 0.3 s di sinusoide (wav: in headless l'mp3 non sempre si decodifica; la pagina accetta qualunque audio)
    const sr = 22050, n = Math.round(sr * 0.3), wav = Buffer.alloc(44 + n * 2);
    wav.write('RIFF', 0); wav.writeUInt32LE(36 + n * 2, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
    wav.writeUInt32LE(sr, 24); wav.writeUInt32LE(sr * 2, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(n * 2, 40);
    for (let i = 0; i < n; i++) wav.writeInt16LE(Math.round(Math.sin(i / sr * 2 * Math.PI * 440) * 20000), 44 + i * 2);
    const card = id => `.card[data-id="${id}"]`;
    // 1) sample su sword.slash1 → origine e durata del sample, la spunta parte tolta; 2) spunta su sword.slash1 e su uno sintetizzato
    await pg.setInputFiles(card('sword.slash1') + ' .up input', {name: 'my slash.mp3', mimeType: 'audio/mpeg', buffer: wav});
    await pg.until(() => document.querySelector('.card[data-id="sword.slash1"]').classList.contains('sampled'));
    let r = await pg.T(() => { const c = document.querySelector('.card[data-id="sword.slash1"]');
      return {src: c.querySelector('.src').textContent, info: c.querySelector('.info').textContent, val: c.querySelector('.val input').checked, rm: !c.querySelector('.rm').hidden, exp: document.getElementById('export').disabled}; });
    assert(r.src === 'my slash.mp3' && r.info === '0.30 s · my slash.mp3' && !r.val && r.rm && r.exp, 'sample caricato: ' + JSON.stringify(r));
    const other = await pg.T(() => Object.keys(__SFX.stats).find(id => id !== 'sword.slash1'));
    await pg.click(card('sword.slash1') + ' .val input');
    await pg.click(card(other) + ' .val input');
    await pg.click(card('sword.slash1') + ' .play');   // suona il sample senza errori
    await pg.until(() => document.querySelectorAll('.card.ok').length === 2);
    r = await pg.T(() => ({m: __SFX.manifest(), count: document.getElementById('revcount').textContent, exp: document.getElementById('export').disabled, ok: document.querySelectorAll('.card.ok').length}));
    assert(!r.exp && r.ok === 2 && /^2\/\d+ validati · 1 sample$/.test(r.count), 'spunte: ' + JSON.stringify(r));
    const ids = r.m.sounds.map(s => s.id + ':' + s.source + (s.file ? ':' + s.file : '')).sort();
    assert(JSON.stringify(ids) === JSON.stringify([other + ':synth', 'sword.slash1:sample:samples/sword.slash1.mp3'].sort()), 'manifest: ' + JSON.stringify(r.m));
    // ricaricando la pagina resta tutto (IndexedDB)
    await pg.reload(); await pg.until(() => window.__SFX); await pg.T(() => __SFX.ready);
    r = await pg.T(() => ({m: __SFX.manifest().sounds.length, smp: document.querySelector('.card[data-id="sword.slash1"]').classList.contains('sampled'), buf: !!__SFX.review.get('sword.slash1')?.buf}));
    assert(r.m === 2 && r.smp && r.buf, 'dopo il ricaricamento: ' + JSON.stringify(r));
    // export: zip valido con manifest e il solo sample validato
    const z = await pg.T(() => Array.from(__SFX.exportZip()));
    const buf = Buffer.from(z), names = [];
    for (let p = 0; buf.readUInt32LE(p) === 0x04034b50;) { const sz = buf.readUInt32LE(p + 18), nl = buf.readUInt16LE(p + 26); names.push(buf.toString('utf8', p + 30, p + 30 + nl)); p += 30 + nl + sz; }
    assert(JSON.stringify(names) === '["manifest.json","samples/sword.slash1.mp3"]' && buf.readUInt32LE(buf.length - 22) === 0x06054b50, 'zip: ' + JSON.stringify(names));
    // togliendo la spunta esce dal pacchetto; togliendo il sample torna il sintetizzato (e la spunta si azzera)
    await pg.click(card(other) + ' .val input');
    await pg.click(card('sword.slash1') + ' .rm');
    await pg.until(() => document.querySelector('.card[data-id="sword.slash1"] .src').textContent === 'sintetizzato' && document.getElementById('export').disabled);
    r = await pg.T(() => ({m: __SFX.manifest().sounds.length, src: document.querySelector('.card[data-id="sword.slash1"] .src').textContent, exp: document.getElementById('export').disabled}));
    assert(r.m === 0 && r.src === 'sintetizzato' && r.exp, 'spunte tolte: ' + JSON.stringify(r));
  },
  async 'avvio: menu e Start'(pg) {
    await pg.mouse.click(450, 225);                     // salta l'intro
    await pg.until(() => document.getElementById('menu').classList.contains('show'));
    await pg.click('#start');
    await pg.until(() => __T.state === 'play');
  },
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
  async 'favor forzato (provvisorio): la prima scelta propone spada al livello 5 e due infuse, la seconda i tre infuse, poi le regole normali; spento con ?test'(pg) {
    await play(pg, true);
    const cards = () => pg.T(() => [...document.querySelectorAll('#favcards .fcard')].map(c => c.dataset.id).filter(Boolean));
    // nei test automatici è spento: la prima scelta segue le regole normali
    await pg.T(() => __T.openFavor());
    let c = await cards();
    assert(c.length === 3 && c.join() !== 'sword,flame,ice', 'spento con ?test: ' + c);
    // acceso (come nel gioco): nuova partita
    await pg.T(() => { __T.game.favorPanel.hide(); __T.game.favors.isOpen = false; });
    const forced = await pg.T(async () => (await import('/src/data/favors.js')).FORCED_OFFERS);
    assert(JSON.stringify(forced) === '[["primary:5","flame","ice"],["flame","ice","thunder"]]', 'scelte forzate: ' + JSON.stringify(forced));
    await pg.T(() => { __T.startGame(); });
    await pg.until(() => __T.state === 'play');
    await pg.T(f => { __T.game.favors.forced = f; __T.arm('sword'); __T.game.waves.phase = 'pause'; __T.game.waves.t = 1e9; __T.openFavor(); }, forced);
    c = await cards();
    assert(c.join() === 'sword,flame,ice', 'prima scelta: ' + c);
    // la scheda della spada mostra il livello d'arrivo: Gale Finisher, 4 pallini pieni, Lv 5
    const sw = await pg.T(() => { const q = document.querySelector('.fcard[data-id="sword"]');
      return {name: q.querySelector('.fname').textContent, desc: q.querySelector('.fdesc').textContent, on: q.querySelectorAll('.pip.on').length, lv: q.querySelector('.flv').textContent}; });
    assert(sw.name === 'Gale Finisher' && /levels 1-5/.test(sw.desc) && sw.on === 4 && sw.lv === 'Lv 5', 'scheda spada: ' + JSON.stringify(sw));
    await pg.click('.fcard[data-id="sword"]');
    await pg.until(() => !__T.favorOpen);
    const lv = await pg.T(() => ({w: __T.P.weapon.lv, f: __T.game.favors.get('sword').level, steps: __T.P.weapon.steps}));
    assert(lv.w === 5 && lv.f === 5 && lv.steps === 3, 'spada al massimo: ' + JSON.stringify(lv));
    // seconda scelta: i tre infuse
    await pg.T(() => __T.openFavor());
    c = await cards();
    assert(c.join() === 'flame,ice,thunder', 'seconda scelta: ' + c);
    await pg.click('.fcard[data-id="ice"]');
    await pg.until(() => __T.elv.ice === 1 && !__T.favorOpen);
    // terza scelta: regole normali (arma impugnata ed elementi a ciclo, poi il supporto; Sword al massimo non esce più)
    await pg.T(() => __T.openFavor());
    c = await cards();
    const sup = await pg.T(() => __T.game.favors.offer.map(f => !!f.support));
    assert(c.length === 3 && !c.includes('sword') && sup.join() === 'false,false,true', 'terza scelta: ' + c + ' ' + sup);
  },
  async 'terreno: lastricato desaturato (GROUND_SAT), ma il viola acceso di rune, teschio e riempimento resta quello della palette'(pg) {
    await pg.goto(base + '/index.html?test'); await pg.until(() => window.__T);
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
  async 'favor arma: fascia PRIMARY · TAP sul primario, SECONDARY · HOLD (con la stellina del lampo) sul secondario, niente fascia sugli altri'(pg) {
    await play(pg);
    const r = await pg.T(() => { const F = __T.game.favors;
      for (let i = 0; i < 8; i++) { __T.openFavor(); const ids = F.offer.map(f => f.id); if (ids.includes('sword') && ids.includes('pommel')) break; __T.game.favorPanel.hide(); }
      const q = id => document.querySelector(`.fcard[data-id="${id}"]`), b = id => q(id)?.querySelector('.fband')?.textContent || null;
      const other = [...document.querySelectorAll('#favcards .fcard:not(.empty)')].find(c => !['sword', 'pommel'].includes(c.dataset.id));
      return {sw: b('sword'), po: b('pommel'), swc: q('sword')?.className, poc: q('pommel')?.className, other: other ? !other.querySelector('.fband') : null,
        desc: q('pommel')?.querySelector('.fdesc')?.textContent,
        flare: [!!q('sword')?.querySelector('.fband svg.flare'), !!q('pommel')?.querySelector('.fband svg.flare')],
        h: [q('sword')?.querySelector('.fband')?.offsetHeight, q('pommel')?.querySelector('.fband')?.offsetHeight]};
    });
    assert(r.sw === 'Primary · Tap' && /primary/.test(r.swc), 'primario: ' + JSON.stringify(r));
    assert(r.po === 'Secondary · Hold' && /secondary/.test(r.poc), 'secondario: ' + JSON.stringify(r));
    assert(r.other !== false, 'fascia su un favor che non è dell\'arma');
    assert(r.flare.join() === 'false,true' && r.h[0] === r.h[1], 'stellina del lampo solo sulla fascia del secondario, fasce alte uguali: ' + JSON.stringify(r));
    assert(r.desc && !/^Hold:/.test(r.desc), 'descrizione ancora con "Hold:" (lo dice la fascia): ' + r.desc);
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
  async 'favor Wrath: immortale e fendente ampio'(pg) {
    await play(pg);
    await pg.T(() => { __T.game.favors.get('sword').level = 5; __T.game.favors.get('pommel').level = 3; __T.game.favors.pool = ['ice', 'wrath'].map(id => __T.game.favors.get(id)); __T.game.favors.get('ice').level = 5; __T.openFavor(); }); await pg.click('.fcard[data-id="wrath"]');
    const r = await pg.T(() => { const h = __T.hp; __T.P.shieldHp = 0; __T.P.inv = 0; __T.hurtPlayer(1, 0); return {w: __T.P.statuses.time('wrath'), dh: h - __T.hp, rng: __T.atkRange()}; });
    assert(r.w > 0 && r.dh === 0 && Math.abs(r.rng - 3.2 * 1.4) < 1e-6, JSON.stringify(r));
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
  async 'mercante: lo Shield Oil esce solo con uno scudo addosso, al suo posto una pozione in più'(pg) {
    await play(pg, true);
    const r = await pg.T(() => {
      const M = __T.game.merchant, P = __T.P, runs = n => Array.from({length: n}, () => M.stock());
      P.shieldHp = 0; const none = runs(20);
      P.shieldHp = 1; const one = runs(20);
      __T.elv.flame = 1; P.shieldHp = 0; const elem = runs(20);
      return {none: none.map(x => x.join()), one: one.map(x => x.join()), elem: elem.map(x => x.join())};
    });
    const sorted = l => l.map(x => x.split(',').sort().join());
    assert(r.none.every(x => !x.includes('shield') && x.split(',').length === 4 && x.split(',').filter(i => i === 'heart').length === 2), 'senza scudo (senza elementi: due pozioni, il quarto è un altra Health Potion): ' + JSON.stringify(r.none));
    assert(r.one.every(x => x.includes('shield') && x.includes('heart') && x.split(',').length === 4 && new Set(x.split(',')).size === 4), 'con uno scudo: ' + JSON.stringify(r.one));
    assert(sorted(r.elem).every(x => x === 'elemental,heart,magnet,strength'), 'senza scudo con un elemento: tre pozioni a cariche: ' + JSON.stringify(r.elem));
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
        if (performance.now() - t0 > secs * 1000) return res(out);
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
  async 'magnete: attira cuori e scudi'(pg) {
    await play(pg);
    await pg.T(() => { __T.P.stats.setBase('magnet', __T.UPGRADES[0].value(5)); __T.hp = 1; __T.P.shieldHp = 0;
      const p = __T.P.pos; __T.dropHeart(p.x + 6, p.z, p.x + 7, p.z); __T.dropShield(p.x - 6, p.z, p.x - 7, p.z); });
    await pg.until(() => __T.hp === 2 && __T.P.shieldHp > 0, null, 30000);
  },
  async 'caduta nemico: fumetto'(pg) {
    await play(pg);
    await pg.T(() => { __T.spawnEnemyAt('fighter', -6, 0); });
    await sleep(500);
    await pg.T(() => { const e = __T.enemies.find(e => e.active); e.pos.x = -__T.EDGE - 0.1; e.vel.set(-4, 0, 0); });
    await pg.until(() => [...document.querySelectorAll('.yell')].some(n => n.style.display !== 'none'));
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
  async 'power-up: acquisto'(pg) {
    await pg.mouse.click(450, 225);
    await pg.until(() => document.getElementById('menu').classList.contains('show'));
    assert(await pg.T(() => __T.coins) === 0 && await pg.T(() => localStorage.getItem('ritual.coins')) === null, 'coin salvati non azzerati');
    await pg.T(() => { __T.game.coins = 100; __T.game.upgradesPanel.open(); });   // pannello nascosto: i power-up passano nei favor
    await pg.click('.urow[data-id="magnet"] .ubuy');
    const r = await pg.T(() => ({c: __T.coins, lv: __T.game.upgrades.level('magnet')}));
    assert(r.c === 90 && r.lv === 1, JSON.stringify(r));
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
    const m = await pg.T(() => ({start: document.getElementById('start').textContent, upg: document.getElementById('upgbtn').offsetParent === null,
      coins: document.querySelector('.menu .mcoins').offsetParent === null}));
    assert(m.start === 'Start Ritual' && m.upg && m.coins, 'menu: ' + JSON.stringify(m));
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
  async 'favor Heart: cuore in più a livelli, poi Full Heal; coin e cuori azzerati a ogni partita'(pg) {
    await play(pg);
    assert(await pg.T(() => __T.maxHp) === 3, 'non parte da 3 cuori');
    for (let lv = 1; lv <= 3; lv++) {
      await pg.T(() => { __T.game.favors.support = [__T.game.favors.get('heart')]; __T.openFavor(); });
      const c = await pg.T(() => ({n: document.querySelectorAll('#favcards .fcard:not(.empty)').length,
        third: document.querySelectorAll('#favcards .fcard')[2].dataset.id, name: document.querySelector('.fcard[data-id="heart"] .fname').textContent,
        on: document.querySelectorAll('.fcard[data-id="heart"] .pip.on').length, next: !!document.querySelector('.fcard[data-id="heart"] .pip.next')}));
      assert(c.n === 3 && c.third === 'heart' && c.name === 'Heart' && c.on === lv - 1 && c.next, 'scheda Heart lv' + lv + ': ' + JSON.stringify(c));
      await pg.click('.fcard[data-id="heart"]');
      const h = await pg.T(() => ({max: __T.maxHp, hp: __T.hp, shown: document.querySelectorAll('#hearts .heart').length}));
      assert(h.max === 3 + lv && h.hp === 3 + lv && h.shown === 3 + lv, 'cuori lv' + lv + ': ' + JSON.stringify(h));
    }
    await pg.T(() => { __T.hp = 1; __T.game.hpShown = 1; __T.openFavor(); });
    const m = await pg.T(() => ({name: document.querySelector('.fcard[data-id="heart"] .fname').textContent, lv: document.querySelector('.fcard[data-id="heart"] .flv').textContent}));
    assert(m.name === 'Full Heal' && m.lv === 'MAX', 'scheda al massimo: ' + JSON.stringify(m));
    await pg.click('.fcard[data-id="heart"]');
    assert(await pg.T(() => __T.hp === 6 && __T.maxHp === 6), 'Full Heal non cura tutto');
    await pg.T(() => { __T.game.coins = 7; __T.startGame(); });
    await pg.until(() => __T.state === 'play');
    const r = await pg.T(() => ({max: __T.maxHp, coins: __T.coins, lv: __T.game.favors.get('heart').level, hud: document.getElementById('coins').textContent}));
    assert(r.max === 3 && r.coins === 0 && r.lv === 0 && r.hud === '0', 'nuova partita: ' + JSON.stringify(r));
  },
  async 'favor Merchant: supporto solo con monete, presagio subito e rune che pulsano (fisse col mercante, spente al congedo), arriva a fine ondata (subito tra le ondate), una chiamata alla volta, azzerato a ogni partita'(pg) {
    await play(pg);
    const third = () => pg.T(() => { __T.openFavor(); const F = __T.game.favors, f = F.offer[2];
      const r = {id: f.id, desc: (document.querySelector('#favcards .fcard[data-id="' + f.id + '"] .fdesc') || {}).textContent};
      F.close(); F.resumeT = 0; return r; });
    const omen = () => pg.evaluate(async () => { const O = await import('/src/fx/omen.js'); const W = await import('/src/render/world.js');
      const c = W.cloudMats[0].color; return {k: O.omenLevel(), on: O.omenOn(), purple: c.b - c.g > 0.08}; });
    const rune = () => pg.evaluate(async () => (await import('/src/fx/runes.js')).runeLevel());
    assert(await rune() === 0, 'rune accese prima della chiamata');
    // senza monete non esce mai: Heart e Shield a turno
    await pg.T(() => { __T.game.coins = 0; __T.game.waves.phase = 'fighting'; __T.spawnEnemyAt('fighter', 16, 0); });
    const ids = []; for (let i = 0; i < 3; i++) ids.push((await third()).id);
    assert(ids.join() === 'heart,shield,heart', 'senza monete: ' + ids);
    // con le monete per la cosa più economica esce nello slot di supporto
    await pg.T(() => { __T.game.coins = __T.game.merchant.cheapest; });
    await pg.T(() => __T.openFavor());
    const c = await pg.T(() => ({id: __T.game.favors.offer[2].id, desc: document.querySelector('.fcard[data-id="merchant"] .fdesc').textContent}));
    assert(c.id === 'merchant' && /when this wave ends/.test(c.desc), 'scheda Merchant: ' + JSON.stringify(c));
    await pg.click('.fcard[data-id="merchant"]');
    await sleep(1500);
    let o = await omen(); for (let i = 0; i < 40 && !(o.k > 0.99); i++) { await sleep(150); o = await omen(); }   // il presagio sale in tempo di gioco: sotto carico ci mette di più
    const s1 = await pg.T(() => ({called: __T.game.merchant.called, ph: __T.game.merchant.phase, wph: __T.game.waves.phase}));
    assert(s1.called && s1.ph === 'off' && s1.wph === 'fighting' && o.on && o.k > 0.99 && o.purple, 'presagio subito, mercante dopo: ' + JSON.stringify({s1, o}));
    // rune sul bordo: durante la chiamata pulsano lente (salgono e scendono)
    const rs = []; for (let i = 0; i < 12; i++) { rs.push(await rune()); await sleep(220); }
    assert(Math.min(...rs) < 0.4 && Math.max(...rs) > 0.6 && Math.max(...rs) < 0.9, 'rune pulsanti durante la chiamata: ' + rs.map(r => r.toFixed(2)));
    assert((await third()).id !== 'merchant', 'già chiamato: la scheda non deve uscire');
    // finita l'ondata arriva al posto della pausa
    await pg.T(() => { for (const e of __T.enemies) { e.active = false; e.m.g.visible = false; } });
    await pg.until(() => __T.game.merchant.phase === 'arrive', null, 5000);
    await pg.until(() => __T.game.merchant.phase === 'open', null, 8000);
    const ro = []; for (let i = 0; i < 4; i++) { ro.push(await rune()); await sleep(300); }
    assert(Math.min(...ro) > 0.99, 'rune fisse col mercante in arena: ' + ro);
    await pg.T(() => __T.game.merchant.leave());
    await pg.until(() => __T.game.merchant.phase === 'off', null, 4000);
    await sleep(1800);
    o = await omen();
    assert(await rune() === 0, 'rune ancora accese dopo il congedo');
    assert(!o.on && o.k === 0 && !o.purple && await pg.T(() => !__T.game.merchant.called && __T.game.waves.phase === 'pause'), 'congedo: ' + JSON.stringify(o));
    // chiamato tra un'ondata e l'altra: arriva subito, l'ondata successiva aspetta
    await pg.T(() => { const F = __T.game.favors; F.support = [F.get('merchant')]; __T.game.coins = 99; __T.openFavor(); });
    assert(/right away/.test(await pg.T(() => document.querySelector('.fcard[data-id="merchant"] .fdesc').textContent)), 'tra le ondate: subito');
    const w = await pg.T(() => __T.game.waves.wave);
    await pg.click('.fcard[data-id="merchant"]');
    await pg.until(() => __T.game.merchant.phase === 'arrive', null, 5000);
    assert(await pg.T(() => __T.game.waves.wave) === w, 'è partita un\'ondata prima del mercante');
    // nuova partita: niente chiamata né presagio
    await pg.T(() => __T.startGame());
    await pg.until(() => __T.state === 'play');
    o = await omen();
    assert(!o.on && o.k === 0 && await pg.T(() => !__T.game.merchant.called && __T.game.merchant.phase === 'off'), 'nuova partita: ' + JSON.stringify(o));
    assert(await rune() === 0, 'rune accese a inizio partita');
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
  async 'scelta dei favor: sempre tre schede, arma ed elementi a turno, al massimo due elementi, supporto Heart/Shield, alla fine Storm, Storm, supporto'(pg) {
    await play(pg);
    await pg.T(() => __T.arm('sword'));
    // apre e chiude la scelta: le schede proposte (data-id), le vuote e i nomi
    const look = () => pg.T(() => { const F = __T.game.favors; F.open();
      const cs = [...document.querySelectorAll('#favcards .fcard')], r = {ids: cs.map(c => c.dataset.id).filter(Boolean), empty: cs.filter(c => !c.dataset.id).length, names: cs.map(c => c.querySelector('.fname')?.textContent).filter(Boolean)};
      F.close(); return r; });
    // le prime tre scelte: ogni scheda dell'arma e ogni elemento esce almeno una volta; il supporto si alterna
    const seen = new Set(), supp = [];
    for (let i = 0; i < 3; i++) {
      const r = await look();
      assert(r.ids.length === 3 && r.empty === 0, 'tre schede piene: ' + JSON.stringify(r));
      r.ids.slice(0, 2).forEach(id => seen.add(id)); supp.push(r.ids[2]);
    }
    assert(['sword', 'pommel', 'ice', 'thunder', 'flame'].every(id => seen.has(id)), 'tutte a turno: ' + [...seen]);
    assert(supp.join() === 'heart,shield,heart', 'supporto a turno: ' + supp);
    // presi due elementi (fuoco e ghiaccio, anche solo al livello 1) il tuono non esce più
    await pg.T(() => { const F = __T.game.favors; F.get('flame').level = 1; F.get('ice').level = 1; });
    for (let i = 0; i < 6; i++) {
      const r = await look();
      assert(r.ids.length === 3 && r.empty === 0 && !r.ids.includes('thunder'), 'il terzo elemento esce ancora: ' + JSON.stringify(r));
    }
    // tutto al massimo: Storm, Storm, supporto (cuore al massimo: Full Heal)
    await pg.T(() => { const F = __T.game.favors; F.get('sword').level = 5; F.get('pommel').level = 3; F.get('flame').level = 5; F.get('ice').level = 5; F.get('heart').level = 3; F.get('shield').level = 3; });
    const names = new Set();
    for (let i = 0; i < 2; i++) {
      const r = await look();
      assert(r.ids.slice(0, 2).join() === 'ice,flame' && r.names[0] === 'Ice Storm' && r.names[1] === 'Flame Storm' && r.empty === 0, 'tutto al massimo: ' + JSON.stringify(r));
      names.add(r.names[2]);
    }
    assert([...names].sort().join() === 'Full Heal,Full Shield', 'supporto al massimo: ' + [...names]);
  },
  async 'favor Shield: scudo massimo in più a livelli e scudo pieno, poi Full Shield'(pg) {
    await play(pg);
    const open = () => pg.T(() => { const F = __T.game.favors; F.pool = []; F.support = [F.get('shield')]; __T.openFavor();
      const c = document.querySelector('.fcard[data-id="shield"]'); return {name: c.querySelector('.fname').textContent, desc: c.querySelector('.fdesc')?.textContent}; });
    for (let lv = 1; lv <= 3; lv++) {
      const c = await open();
      assert(c.name === 'Shield' && /\+1 max shield/.test(c.desc), 'scheda Shield lv' + lv + ': ' + JSON.stringify(c));
      await pg.click('.fcard[data-id="shield"]');
      const s = await pg.T(() => ({max: __T.P.shieldMax, hp: __T.P.shieldHp, shown: document.querySelectorAll('#shields .pshield.full').length, vis: __T.P.shieldG.visible}));
      assert(s.max === 3 + lv && s.hp === 3 + lv && s.shown === 3 + lv && s.vis, 'scudo lv' + lv + ': ' + JSON.stringify(s));
    }
    await pg.T(() => { __T.P.shieldHp = 1; __T.game.hud.renderShields(); });
    const c = await open();
    assert(c.name === 'Full Shield', 'scheda al massimo: ' + JSON.stringify(c));
    await pg.click('.fcard[data-id="shield"]');
    assert(await pg.T(() => __T.P.shieldHp === 6 && __T.P.shieldMax === 6), 'Full Shield non riempie lo scudo');
    // nuova partita: scudo massimo di nuovo 3
    await pg.T(() => __T.startGame());
    await pg.until(() => __T.state === 'play');
    assert(await pg.T(() => __T.P.shieldMax === 3 && __T.game.favors.get('shield').level === 0), 'nuova partita: scudo massimo non azzerato');
  },
  async 'mercante: chiamato, a fine ondata, pilastri, teschio coperto, camera larga e stretta, acquisto tenuto, pieno, fumetto, spirito intoccabile, campana, prezzi in salita'(pg) {
    await play(pg);
    const st = () => pg.T(() => { const M = __T.game.merchant;
      return {ph: M.phase, wph: __T.game.waves.phase, wave: __T.game.waves.wave, cover: M.coversSkull, mx: M.mx, mz: M.mz, zoom: __T.game.camZoom,
        s: M.peds.map(p => p.s.join()), items: M.peds.map(p => p.item).sort().join(), px: __T.P.pos.x, pz: __T.P.pos.z,
        card: document.querySelector('.mcard:not([hidden])')?.textContent || '', btn: document.getElementById('atk').className}; });
    // in piedi sul cerchio del pilastro est, ondata 3 superata: arriva il mercante (sul lato opposto) e il player viene spostato
    await pg.T(() => { __T.game.coins = 60; __T.hp = 2; __T.P.shieldHp = 3; __T.P.pos.set(14, 0, 0); __T.game.waves.wave = 3; __T.game.waves.phase = 'fighting'; __T.game.charged = true; __T.game.merchant.call(); });
    await pg.until(() => __T.game.waves.phase === 'merchant');
    await pg.until(() => __T.game.merchant.phase === 'arrive');
    const a = await st();
    assert(a.wave === 4 && a.cover, 'arrivo: ' + JSON.stringify(a));
    await pg.until(() => __T.game.merchant.phase === 'open');
    let s = await st();
    assert(s.s.every(v => v === '1,1,1') && s.items === 'heart,magnet,shield,strength' && s.mx < 0 && Math.abs(Math.hypot(s.mx, s.mz) - 7.5) < 0.01 && Math.abs(Math.abs(s.mx) - Math.abs(s.mz)) < 0.01, 'negozio: ' + JSON.stringify(s));
    assert(await pg.T(() => document.querySelector('.mbubble').textContent === 'Take what you need.'), 'fumetto di benvenuto');
    assert(Math.hypot(s.px - 14, s.pz) >= 1.1 + 0.75 - 0.01, 'il player è rimasto sul pilastro: ' + JSON.stringify(s));
    // teschio carico ma coperto: al centro niente level up; camera larga lontano dai pilastri
    await pg.T(() => __T.P.pos.set(0.3, 0, 0.3));
    await pg.waitForTimeout(1200);
    s = await st();
    assert(await pg.T(() => __T.pLevel === 1 && !__T.favorOpen), 'level up col teschio coperto');
    // le sezioni chiuse affiorano appena: l'area del fendente (a 0.05 da terra) resta sopra
    const lidTop = await pg.T(() => { let top = -1; for (const l of __T.game.merchant.lids) { l.g.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(l.g); top = Math.max(top, b.max.y); } return top; });
    assert(lidTop > 0 && lidTop < 0.04, 'sezioni troppo alte o sotto terra: ' + lidTop);
    assert(s.zoom > 1.4 && !s.card, 'camera larga: ' + JSON.stringify(s));
    // vicino a un cuore: camera stretta, scheda, pulsante "compra"; tenuto → comprato
    const goTo = item => pg.T(it => { const p = __T.game.merchant.peds.find(q => q.item === it && !q.sold); const r = Math.hypot(p.x, p.z);
      __T.P.pos.set(p.x - p.x / r * 2.2, 0, p.z - p.z / r * 2.2); return __T.game.merchant.peds.indexOf(p); }, item);
    const hold = async ms => { await pg.T(() => __T.game.input.pressStart('key')); await pg.waitForTimeout(ms); await pg.T(() => __T.game.input.pressEnd('key')); };
    const hi = await goTo('heart');
    await pg.waitForTimeout(3000);
    s = await st();
    assert(s.zoom < 1.1 && /Health Potion/.test(s.card) && /Restore one heart/.test(s.card) && /15/.test(s.card) && /Hold to buy/.test(s.card) && /\bbuy\b/.test(s.btn), 'vicino al cuore: ' + JSON.stringify(s));
    assert(await pg.T(() => getComputedStyle(document.querySelector('.mbubble')).display === 'none'), 'il fumetto copre la scheda');
    await hold(150);   // tocco: niente acquisto, niente fendente
    assert(await pg.T(() => __T.coins === 60 && __T.hp === 2 && __T.P.atkT < 0), 'il tocco compra o attacca');
    // la carica si vede anche sul pilastro: un anello sospeso intorno alla cima si riempie; a piena carica lampeggia e si allarga
    const chg = i => pg.evaluate(async i => (await import('/src/progression/Merchant.js')).pedCharge(i), hi);
    await pg.T(() => __T.game.input.pressStart('key'));
    await pg.waitForTimeout(60);
    const mid = await pg.evaluate(async i => { __T.game.input.held.t = 0.05; await new Promise(r => requestAnimationFrame(r));
      return (await import('/src/progression/Merchant.js')).pedCharge(i); }, hi);
    assert(mid.chg > 0.1 && mid.chg < 0.75 && mid.shown && mid.arc > 4 && mid.arc < 30 && !mid.red, 'carica a metà sul pilastro: ' + JSON.stringify(mid));
    await pg.T(() => __T.game.input.pressEnd('key'));
    await pg.waitForTimeout(400);
    const off = await chg();
    assert(off.chg === 0 && off.arc === 0 && !off.shown, 'lasciato: la carica non si svuota: ' + JSON.stringify(off));
    await pg.T(() => __T.game.input.pressStart('key'));
    await pg.waitForTimeout(600);
    const done = await chg();
    await pg.T(() => __T.game.input.pressEnd('key'));
    assert(done.burst > 0 && done.shown, 'acquisto: niente onda sul pilastro: ' + JSON.stringify(done));
    let b = await pg.T(i => ({c: __T.coins, hp: __T.hp, sold: __T.game.merchant.peds[i].sold}), hi);
    assert(b.c === 45 && b.hp === 3 && b.sold, 'cuore comprato: ' + JSON.stringify(b));
    // scudo già pieno: Full, non si compra
    const si = await goTo('shield');
    await pg.waitForTimeout(500);
    s = await st();
    assert(/Shield Oil/.test(s.card) && /Repairs one notch/.test(s.card) && /Full/.test(s.card) && /nobuy/.test(s.btn), 'scudo pieno: ' + JSON.stringify(s));
    await pg.T(() => __T.game.input.pressStart('key')); await pg.waitForTimeout(300);
    const dn = await pg.evaluate(async i => (await import('/src/progression/Merchant.js')).pedCharge(i), si);
    await pg.T(() => __T.game.input.pressEnd('key'));
    assert(dn.deny > 0.5 && dn.chg === 0 && dn.red && dn.arc === 40, 'tenuto su uno scudo pieno: niente rosso: ' + JSON.stringify(dn));
    await hold(1000);
    assert(await pg.T(i => __T.coins === 45 && !__T.game.merchant.peds[i].sold, si), 'comprato con lo scudo pieno');
    // Shield Oil: 10 monete, ripara una tacca dello scudo
    await pg.T(() => { __T.P.shieldHp = 1; __T.game.hud.renderShields(); });
    await pg.waitForTimeout(300);
    await hold(1000);
    b = await pg.T(() => ({c: __T.coins, sh: __T.P.shieldHp}));
    assert(b.c === 35 && b.sh === 2, 'Shield Oil comprato: ' + JSON.stringify(b));
    // pochi soldi: prezzo non pagabile
    await pg.T(() => { __T.game.coins = 5; });
    await goTo('strength');
    await pg.waitForTimeout(500);
    s = await st();
    assert(/Strength Potion/.test(s.card) && /Not enough coins/.test(s.card), 'senza monete: ' + JSON.stringify(s));
    await hold(1000);
    assert(await pg.T(() => __T.coins === 5 && !__T.game.potions.has('strength')), 'comprato senza monete');
    await pg.until(() => ['Ready?', 'Ring the bell.'].includes(document.querySelector('.mbubble').textContent), null, 6000);
    // colpire lo spirito: il colpo passa attraverso e lui indica la campana
    await pg.T(() => { const M = __T.game.merchant; const r = Math.hypot(M.mx, M.mz); __T.P.pos.set(M.mx * (1 - 1.8 / r), 0, M.mz * (1 - 1.8 / r)); __T.P.yaw = Math.atan2(M.mx, M.mz); });
    await pg.waitForTimeout(300);
    await hold(60);
    await pg.until(() => document.querySelector('.mbubble').textContent === 'Not me.', null, 3000);
    await pg.until(() => document.querySelector('.mbubble').textContent === 'The bell.', null, 4000);
    assert(await pg.T(() => __T.game.merchant.phase === 'open'), 'colpito lo spirito: se ne è andato');
    // la campana è più grande (×1.2) e la gemma in cima pulsa: alone e dimensione salgono e scendono
    const gem = () => pg.evaluate(async () => (await import('/src/progression/Merchant.js')).bellGem());
    let gl = [];
    for (let i = 0; i < 16; i++) { gl.push(await gem()); await pg.waitForTimeout(100); }
    const gLv = gl.map(g => g.level), gSc = gl.map(g => g.scale);
    assert(Math.min(...gLv) < 0.2 && Math.max(...gLv) > 0.4 && Math.max(...gSc) - Math.min(...gSc) > 0.1, 'gemma che pulsa: ' + JSON.stringify(gl.slice(0, 6)));
    assert(await pg.T(() => { const M = __T.game.merchant; return Math.abs(Math.hypot(M.bx - M.mx, M.bz - M.mz) - 3.0) < 0.01; }), 'campana a BELL_OFF');
    // un colpo alla campana la suona: lo spirito se ne va, pilastri giù, centro riaperto, si riparte con la pausa e l'ondata 4
    await pg.T(() => { const M = __T.game.merchant; const dx = M.bx - M.mx, dz = M.bz - M.mz, d = Math.hypot(dx, dz); __T.P.pos.set(M.bx + dx / d * 1.6, 0, M.bz + dz / d * 1.6); __T.P.yaw = Math.atan2(-dx, -dz); });
    await pg.waitForTimeout(300);
    assert(await pg.T(() => document.getElementById('atk').classList.contains('bell')), 'pulsante campana');
    await hold(60);
    await pg.until(() => __T.game.merchant.ringT >= 0, null, 3000);
    await pg.until(() => __T.game.merchant.phase === 'leave', null, 3000);
    await pg.until(() => __T.game.merchant.phase === 'off', null, 4000);
    s = await st();
    assert(!s.cover && s.s.every(v => v === '0,0,0') && s.wph === 'pause', 'congedo: ' + JSON.stringify(s));
    assert(await pg.T(() => !__T.game.merchant.called), 'congedato ma ancora chiamato');
    await pg.until(() => __T.game.waves.phase === 'spawning' || __T.game.waves.phase === 'fighting', null, 6000);
    // seconda visita: +5
    assert(await pg.T(() => __T.game.merchant.price('heart') === 20 && __T.game.merchant.price('shield') === 15), 'prezzi della seconda visita');
    // nuova partita: si riparte dai prezzi base
    await pg.T(() => __T.startGame());
    await pg.until(() => __T.state === 'play');
    assert(await pg.T(() => __T.game.merchant.visit === 0 && __T.game.merchant.phase === 'off'), 'nuova partita: mercante non azzerato');
  },
  async 'pozioni: rotazione (Elemental solo con un elemento), comprate al pilastro, pillole nell\'HUD, Strength doppio danno e Elemental sicura (una carica per attacco), Magnet raggio e richiamo a fine ondata, azzerate a ogni partita'(pg) {
    await play(pg);
    // rotazione (con uno scudo addosso): sempre Health Potion, Shield Oil e due pozioni diverse; Elemental solo se si ha un elemento
    const r = await pg.T(() => { __T.P.shieldHp = 1; const M = __T.game.merchant, set = () => [...new Set(Array.from({length: 60}, () => M.stock().sort().join()))].sort();
      const a = set(); __T.elv.flame = 1; const b = set(); __T.elv.flame = 0; return {a, b}; });
    assert(r.a.join('|') === 'heart,magnet,shield,strength', 'senza elementi: ' + JSON.stringify(r.a));
    assert(r.b.join('|') === 'elemental,heart,magnet,shield|elemental,heart,shield,strength|heart,magnet,shield,strength', 'con un elemento: ' + JSON.stringify(r.b));
    // al pilastro: boccetta sopra, scheda, 20 monete; comprata vola nell'HUD (pillola con 20 hits)
    await pg.T(() => { __T.game.coins = 60; __T.game.waves.phase = 'pause'; __T.game.merchant.call(); });
    await pg.until(() => __T.game.merchant.phase === 'open', null, 15000);
    const pi = await pg.T(() => { const p = __T.game.merchant.peds.find(q => q.item === 'strength'); const r = Math.hypot(p.x, p.z);
      __T.P.pos.set(p.x - p.x / r * 2.2, 0, p.z - p.z / r * 2.2); return __T.game.merchant.peds.indexOf(p); });
    await pg.waitForTimeout(800);
    let s = await pg.T(i => ({vis: __T.game.merchant.peds[i].items.strength.visible, card: document.querySelector('.mcard:not([hidden])')?.textContent || '',
      icon: !!document.querySelector('.mcard .mpot svg'), hud: document.getElementById('potions').hidden}), pi);
    assert(s.vis && /Strength Potion/.test(s.card) && /double damage/.test(s.card) && /20/.test(s.card) && s.icon && s.hud, 'pilastro della pozione: ' + JSON.stringify(s));
    await pg.T(() => __T.game.input.pressStart('key'));
    await pg.until(() => !!document.querySelector('.flypot'), null, 2500);   // comprata: la boccetta vola verso l'HUD
    await pg.T(() => __T.game.input.pressEnd('key'));
    await pg.waitForTimeout(700);
    s = await pg.T(() => ({c: __T.coins, n: __T.game.potions.count.strength, hud: document.getElementById('potions').hidden,
      pills: [...document.querySelectorAll('#potions .pot')].map(p => p.dataset.id + ':' + p.textContent + (p.classList.contains('low') ? ':low' : '')), fly: !!document.querySelector('.flypot')}));
    assert(s.c === 40 && s.n === 20 && !s.hud && s.pills.join() === 'strength:20hits' && !s.fly, 'Strength comprata: ' + JSON.stringify(s));
    // nuova partita: pozioni azzerate
    await play(pg);
    assert(await pg.T(() => __T.game.potions.count.strength === 0 && document.getElementById('potions').hidden), 'pozioni non azzerate');
    // Strength: danno doppio a tutti quelli colpiti dall'attacco, una carica sola per attacco
    const hit = () => pg.T(() => { const P = __T.P, a = P.weapon.attacks.primary; a.swing = (a.swing || 0) + 1; __T.game.atkId++;
      const es = __T.enemies.filter(e => e.active); for (const e of es) { e.pos.set(es.indexOf(e) ? 0.9 : -0.3, 0, 2); e.vel.set(0, 0, 0); e.hitId = -9; e.stun = 9; }
      P.pos.set(0, 0, 0); P.yaw = 0; __T.playerHits(); return {hp: es.map(e => e.hp), burn: es.map(e => e.has('burn')), st: __T.game.potions.count.strength, el: __T.game.potions.count.elemental}; });
    await pg.T(() => { for (const d of __T.enemies) if (d.active) d.active = false, d.m.g.visible = false; __T.spawnEnemyAt('fighter', -0.3, 2); __T.spawnEnemyAt('fighter', 0.9, 2);
      for (const e of __T.enemies) if (e.active) e.hp = 9; __T.game.potions.add('strength'); });
    let h = await hit();
    assert(h.hp.join() === '7,7' && h.st === 19, 'Strength, primo attacco: ' + JSON.stringify(h));
    h = await hit();
    assert(h.hp.join() === '5,5' && h.st === 18, 'Strength, secondo attacco: ' + JSON.stringify(h));
    assert(await pg.T(() => document.querySelector('#potions .pot b').textContent === '18'), 'pillola non aggiornata');
    await pg.T(() => { __T.game.potions.count.strength = 3; __T.game.potions.changed('strength'); });
    assert(await pg.T(() => document.querySelector('#potions .pot').classList.contains('low')), 'ultime cariche: pillola non accesa');
    await pg.T(() => { __T.game.potions.count.strength = 1; });
    h = await hit();
    assert(h.hp.join() === '3,3' && h.st === 0, 'ultima carica: ' + JSON.stringify(h));
    h = await hit();
    assert(h.hp.join() === '2,2', 'Strength finita, danno ancora doppio: ' + JSON.stringify(h));
    await pg.waitForTimeout(500);
    assert(await pg.T(() => document.getElementById('potions').hidden), 'pillola finita ancora a schermo');
    // Elemental: con Infuse Flame al livello 1 (15%) ogni attacco a segno brucia di sicuro
    await pg.T(() => { __T.elv.flame = 1; __T._rnd = Math.random; Math.random = () => 0.99; for (const e of __T.enemies) if (e.active) e.hp = 9; });
    h = await hit();
    assert(h.burn.join() === 'false,false', 'senza pozione con tiro sfavorevole: ' + JSON.stringify(h));
    await pg.T(() => { for (const e of __T.enemies) if (e.active) e.statuses.clear(); __T.game.potions.add('elemental'); });
    h = await hit();
    await pg.T(() => { Math.random = __T._rnd; });
    assert(h.burn.join() === 'true,true' && h.el === 19 && h.hp.join() === '7,7', 'Elemental: ' + JSON.stringify(h));
    // Magnet: raggio x6 (senza cerchio a terra); a fine ondata tutto il loot vola al player; 3 ondate
    s = await pg.T(() => { const P = __T.P, r0 = P.stats.get('magnet'); for (const d of __T.enemies) if (d.active) d.active = false, d.m.g.visible = false;
      P.pos.set(0, 0, 0); __T.game.potions.add('magnet'); return {r0, r1: P.stats.get('magnet')}; });
    assert(Math.abs(s.r1 - s.r0 * 6) < 1e-6, 'raggio della Magnet: ' + JSON.stringify(s));
    await pg.T(() => { __T.game.coins = 0; });
    await pg.evaluate(() => import('./src/progression/pickups.js').then(m => m.dropCoin(12, 0, 12, 0)));
    await pg.waitForTimeout(1500);
    s = await pg.T(() => ({c: __T.coins}));
    assert(s.c === 0, 'moneta lontana raccolta senza richiamo: ' + JSON.stringify(s));
    await pg.T(() => __T.game.events.emit('waveCleared'));
    await pg.waitForTimeout(1500);
    s = await pg.T(() => ({c: __T.coins, n: __T.game.potions.count.magnet}));
    assert(s.c === 1 && s.n === 2, 'richiamo a fine ondata: ' + JSON.stringify(s));
    s = await pg.T(() => { __T.game.events.emit('waveCleared'); __T.game.events.emit('waveCleared'); return {n: __T.game.potions.count.magnet, r: __T.P.stats.get('magnet')}; });
    assert(s.n === 0 && Math.abs(s.r - 1.8) < 1e-6, 'Magnet finita: ' + JSON.stringify(s));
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
    // anche l'esplosione della bruciatura scarica lo stato
    r = await run([[0, 9, 1], [2, 9, 0]], 0.99, 'burn');
    assert(r.hp.join() === '1,1' && r.bolts === 1, 'bruciatura: ' + JSON.stringify(r));
    // durata 6 s; dal livello 3 il Bolt arriva a 18 m invece di 12
    const t = await pg.evaluate(async () => { const T = await import('/src/combat/status/Thunder.js'); const e = __T.enemies.find(o => o.active); T.charge(e); return e.statuses.time('thunder'); });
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
      const B = await import('/src/data/tuning.js'); return {v, max: B.F_SPEED};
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
  async 'spada potenziata: 5 livelli dal favor, combo a tre colpi, tenuto a metà combo, onda d\'urto'(pg) {
    await play(pg, true);
    const b = await pg.locator('#atk').boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2;
    await pg.mouse.move(x, y);
    const tap = async () => { await pg.mouse.down(); await sleep(30); await pg.mouse.up(); };
    const reset = () => pg.T(() => { __T.P.pos.set(0, 0, 0); __T.P.vel.set(0, 0, 0); __T.P.yaw = 0; for (const e of __T.enemies) { e.active = false; e.m.g.visible = false; } });
    // livello 0: niente combo, il secondo tocco aspetta il cooldown
    await tap(); await pg.until(() => __T.P.attack?.kind === 'slash' && __T.P.atkT > 0.22);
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
const OPTS = {'power-up: acquisto': {coins: 100}, 'gamepad: menu, liste, favor, movimento, rumble': {pad: true}};

(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  base = 'http://localhost:' + server.address().port;
  browser = await chromium.launch({args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']});
  const filter = process.argv[2] || '';
  const [part, parts] = (process.env.SHARD || '1/1').split('/').map(Number);
  let fail = 0, n = 0;
  for (const [name, fn] of Object.entries(tests)) {
    if (!name.includes(filter) || n++ % parts !== part - 1) continue;
    const t0 = Date.now(); let pg;
    try {
      pg = await open(OPTS[name]);
      await fn(pg);
      assert(pg.errors.length === 0, 'errori in pagina: ' + pg.errors.join(' | '));
      console.log(`  ok    ${name}  (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
    } catch (e) {
      fail++;
      console.log(`  FAIL  ${name}\n        ${e.message.split('\n')[0]}`);
      if (pg && pg.errors.length) console.log('        errori: ' + pg.errors.join(' | '));
    }
    if (pg) await pg.context().close();
  }
  await browser.close(); server.close();
  console.log(fail ? `\n${fail} test falliti` : '\ntutti i test passati');
  process.exit(fail ? 1 : 0);
})();
