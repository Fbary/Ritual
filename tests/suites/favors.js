// Test — scelte e favor di supporto
const {assert, play} = require('../lib');

exports.tests = {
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
  async 'favor Wrath: immortale e fendente ampio'(pg) {
    await play(pg);
    await pg.T(() => { __T.game.favors.get('sword').level = 5; __T.game.favors.get('pommel').level = 3; __T.game.favors.pool = ['ice', 'wrath'].map(id => __T.game.favors.get(id)); __T.game.favors.get('ice').level = 5; __T.openFavor(); }); await pg.click('.fcard[data-id="wrath"]');
    const r = await pg.T(() => { const h = __T.hp; __T.P.shieldHp = 0; __T.P.inv = 0; __T.hurtPlayer(1, 0); return {w: __T.P.statuses.time('wrath'), dh: h - __T.hp, rng: __T.atkRange()}; });
    assert(r.w > 0 && r.dh === 0 && Math.abs(r.rng - 3.2 * 1.4) < 1e-6, JSON.stringify(r));
  },
  async 'magnete: attira cuori e scudi'(pg) {
    await play(pg);
    await pg.T(() => { __T.P.stats.setBase('magnet', 8.1); __T.hp = 1; __T.P.shieldHp = 0;
      const p = __T.P.pos; __T.dropHeart(p.x + 6, p.z, p.x + 7, p.z); __T.dropShield(p.x - 6, p.z, p.x - 7, p.z); });
    await pg.until(() => __T.hp === 2 && __T.P.shieldHp > 0, null, 30000);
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
};
