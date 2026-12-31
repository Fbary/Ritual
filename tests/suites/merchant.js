// Test — mercante e pozioni
const {assert, play, sleep} = require('../lib');

exports.tests = {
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
    const chg = i => pg.evaluate(async i => (await import('/src/progression/merchant/stand.js')).pedCharge(i), hi);
    await pg.T(() => __T.game.input.pressStart('key'));
    await pg.waitForTimeout(60);
    const mid = await pg.evaluate(async i => { __T.game.input.held.t = 0.05; await new Promise(r => requestAnimationFrame(r));
      return (await import('/src/progression/merchant/stand.js')).pedCharge(i); }, hi);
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
    const dn = await pg.evaluate(async i => (await import('/src/progression/merchant/stand.js')).pedCharge(i), si);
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
    const gem = () => pg.evaluate(async () => (await import('/src/progression/merchant/spirit.js')).bellGem());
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
};
