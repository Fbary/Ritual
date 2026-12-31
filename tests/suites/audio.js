// Test — suoni e libreria sfx.html
const {assert, sleep} = require('../lib');

exports.tests = {
  async 'libreria suoni: ogni suono si sente e non satura, combo valide, si suona senza errori'(pg) {
    await pg.goto(pg.base + '/sfx.html');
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
    await pg.goto(pg.base + '/sfx.html');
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
};
