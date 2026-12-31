// Ritual — il mercante: lo si chiama con la sua scheda tra i favor (slot di supporto, solo se le monete bastano per la cosa più economica).
// Scelta la scheda il mondo entra subito nel suo presagio (fx/omen.js); lui arriva alla fine dell'ondata in corso, al posto della pausa
// (subito, se l'ondata è già finita). Il presagio svanisce quando suona la campana.
// Durante la partita i quattro pilastri del negozio sono cerchi incisi a terra (nord, sud, est, ovest, a PED_DIST dal centro).
// Arrivo: comandi fermi, due sezioni a scorrimento chiudono il centro (il teschio resta carico ma spento), la camera si allarga
// sull'arena, il mercante compare sul cerchio interno, nel punto diagonale più lontano dal player, i pilastri emergono a scatti (chi è sopra
// un cerchio viene spinto piano verso il centro prima che salgano) e sopra ciascuno galleggia l'oggetto in vendita.
// Negozio: vicino a un pilastro la camera stringe e si apre la scheda; tenendo premuto l'attacco si compra (BUY_T).
// Un colpo alla campana lo congeda: si dissolve, i pilastri rientrano, il centro si riapre e riparte la regia delle ondate.
//
// Qui ci sono la visita (stati in fondo) e le regole del negozio. Il resto: data/shop.js (cosa vende), stand.js (pilastri e sezioni sul
// teschio), spirit.js (spirito e campana), ui.js (prezzi, scheda, fumetto, pulsante).
import {game} from '../../core/game.js';
import {StateMachine} from '../../core/StateMachine.js';
import {angDiff, easeOut} from '../../core/math.js';
import {shake} from '../../core/juice.js';
import {BODY_R} from '../../data/tuning/combat.js';
import {BUY_T, MERCHANT_PRICE_STEP, MERCHANT_R, MERCHANT_ZOOM, BELL_OFF, BELL_GLOW_T, PED_NEAR, PED_RAD} from '../../data/tuning/merchant.js';
import {FILLER, SHOP} from '../../data/shop.js';
import {P} from '../../entities/Player.js';
import {resetOmen, setOmen} from '../../fx/omen.js';
import {emitSparks} from '../../fx/sparks.js';
import {showCoins} from '../pickups.js';
import {emitEnergy} from '../skull-charge.js';
import {animatePed, hideItems, lids, peds, poseLids, resetPed, risePeds, sinkPeds, stockPed} from './stand.js';
import {animateSpirit, BELL, glowBell, grow, hide, M, place, puff, pulseGem, show, swingBell} from './spirit.js';
import * as ui from './ui.js';

const LINE_T = 1.9;   // s per battuta
const SAY = {         // frasi brevissime, anche spezzate in due battute
  hello: ['Take what you need.', 'Or ring the bell.'],
  done: ['Ready?', 'Ring the bell.'],
  notMe: ['Not me.', 'The bell.'],
};
const shuffle = () => Math.random() - 0.5;
// La visita è una tabella di stati (STATES in fondo, core/StateMachine.js): off → arrive → open → leave → off.
// Stato in phase; t: secondi dall'arrivo (riparte al congedo). Posti a terra: lo spirito in mx/mz, la campana in bx/bz (pende in hx/hz)
export class Merchant {
  constructor() {
    this.peds = peds; this.lids = lids;
    this.sm = new StateMachine(this, STATES, {key: 'phase', timer: 't', name: 'mercante'});
    this.reset();
  }
  go(phase, t) { this.sm.go(phase, t); }
  reset() {
    this.go('off', 0); this.visit = 0; this.called = false; this.onDone = null; this.locked = false; this.mx = 0; this.mz = 0;
    this.newVisit(); resetOmen();
    this.cover(0); peds.forEach(resetPed); hide(); ui.hideShop();
  }
  // strikeT: il colpo sta arrivando · ringT: la campana suona (-1 no) · passT: lo spirito è attraversato · near: pilastro vicino
  newVisit() {
    this.strikeT = -1; this.ringT = -1; this.passT = 0; this.openT = 0; this.saidDone = false; this.near = null;
    this.say([]);
  }
  get active() { return this.phase !== 'off'; }
  get coversSkull() { return this.lidU > 0.05; }
  get shopping() { return this.phase === 'open'; }   // negozio aperto
  cover(u) { this.lidU = u; poseLids(u); }           // sezioni sul teschio: 0 aperte, 1 chiuse

  // ---------- chiamata e visita ----------
  // la sua scheda può uscire: non è già chiamato né qui, e le monete bastano almeno per la cosa più economica
  get canCall() { return !this.called && !this.active && game.coins >= this.cheapest; }
  // scelta la scheda: presagio subito, lui arriva a fine ondata (vedi WaveDirector)
  call() { this.called = true; setOmen(true); }
  // arriva: done viene chiamato quando se ne va
  arrive(done) { this.onDone = done; this.go('arrive'); }
  // congedo: la campana è stata suonata
  leave() { if (this.shopping) this.go('leave'); }

  // ---------- negozio ----------
  price(item) { return SHOP[item].price + MERCHANT_PRICE_STEP * this.visit; }
  get cheapest() { return Math.min(...Object.keys(SHOP).map(i => this.price(i))); }
  // merce della visita, una per pilastro in posizioni a caso: le cose fisse (Health Potion, e Shield Oil se si ha uno scudo addosso),
  // poi altre diverse fra quelle in vendita adesso
  stock() {
    const ids = Object.keys(SHOP).filter(id => SHOP[id].ok());
    const items = [...ids.filter(id => SHOP[id].fixed), ...ids.filter(id => !SHOP[id].fixed).sort(shuffle)].slice(0, peds.length);
    while (items.length < peds.length) items.push(FILLER);
    return items.sort(shuffle);
  }
  // pilastro vicino al player (null: nessuno, o negozio chiuso)
  nearPed() {
    if (!this.shopping) return null;
    let best = null, bd = PED_NEAR;
    for (const p of peds) { const d = Math.hypot(P.pos.x - p.x, P.pos.z - p.z); if (d < bd) { bd = d; best = p; } }
    return best;
  }
  status(p) { return p.sold ? 'sold' : SHOP[p.item].full() ? 'full' : game.coins >= this.price(p.item) ? 'ok' : 'poor'; }
  // l'attacco va al negozio? (vicino a un pilastro: tenere premuto compra, niente fendente)
  buyTarget() { const p = this.nearPed(); return p && !p.sold ? p : null; }
  buy(p = this.buyTarget()) {
    if (!p || this.status(p) !== 'ok') return false;
    game.coins -= this.price(p.item); showCoins(); game.hud.coinPop(); ui.payFx(this.mx, this.mz);
    SHOP[p.item].give(p);
    p.sold = true; p.pop = 1; p.burst = 1; p.chg = 0;
    emitSparks(p.x, p.hold.position.y, p.z, 12); emitEnergy(p.x, p.z, 16, 0.6, 5, 'gold');
    game.events.emit('merchantBuy', {item: p.item});
    return true;
  }

  // ---------- campana e battute ----------
  // il player attacca: se la campana è a portata ci si gira e la si suona; sullo spirito il colpo passa attraverso.
  // Restituisce l'angolo verso cui girarsi (o null)
  strike(face) {
    if (!this.shopping || this.strikeT >= 0) return null;
    const reach = P.stats.get('atkRange') + 1;
    // fra campana e spirito a portata, quello più in linea con la direzione del colpo
    let best = null, bd = Math.PI * 0.75;
    for (const [on, x, z] of [['bell', this.bx, this.bz], ['spirit', this.mx, this.mz]]) {
      const dx = x - P.pos.x, dz = z - P.pos.z, a = Math.atan2(dx, dz), d = angDiff(face, a);
      if (Math.hypot(dx, dz) < reach && d < bd) { bd = d; best = [on, a]; }
    }
    if (!best) return null;
    this.strikeT = 0.14; this.strikeOn = best[0];   // il colpo arriva a metà fendente
    return best[1];
  }
  ring() {
    this.ringT = 0; this.locked = true; this.say([]);
    emitSparks(this.hx, 2.3, this.hz, 14); emitEnergy(this.hx, this.hz, 22, 0.6, 5, 'gold');
    shake(0.18);
    game.events.emit('merchantBell');
  }
  passThrough() {   // colpito lo spirito: tremola, il colpo passa, e indica la campana
    this.passT = 0.5; puff(this.mx, this.mz, 6);
    this.say(SAY.notMe);
  }
  say(lines) { this.lines = lines.slice(); this.lineT = 0; ui.say(this.lines[0]); }

  // ---------- ogni frame ----------
  update(dt) {
    if (this.phase === 'off') return;
    this.t += dt;
    const t = this.t;
    this.sm.update(dt);
    // pilastri alzati: corpi solidi; il paletto pure (lo spirito si attraversa)
    if (this.sm.def.solid) for (const p of peds) if (p.s[0] > 0.5) this.solid(p.x, p.z, PED_RAD + BODY_R);
    if (M.g.visible) { if (this.passT > 0) this.passT -= dt; animateSpirit(dt, t, P.pos, this.passT); }
    if (BELL.g.visible) { this.solid(this.bx, this.bz, 0.35 + BODY_R); pulseGem(dt); }
    if (this.lines.length && (this.lineT += dt) > LINE_T) this.say(this.lines.slice(1));   // una battuta per volta
    ui.placeBubble(this.mx, this.mz);
    this.near = this.nearPed();
    const h = game.input.held;
    for (const p of peds) {
      const on = this.near === p && !!h && h.buy && !h.fired && !p.sold;
      animatePed(p, dt, t, {on, ok: on && this.status(p) === 'ok', u: on ? h.t / BUY_T : 0});
    }
    ui.renderShop(this.shopping || (this.phase === 'arrive' && peds[0].pop > 0.5), this.near, this);
  }
  solid(x, z, r) {
    if (P.st !== 'ground') return;
    const dx = P.pos.x - x, dz = P.pos.z - z, d = Math.hypot(dx, dz);
    if (d >= r || d < 1e-4) return;
    P.pos.x = x + dx / d * r; P.pos.z = z + dz / d * r;
    const vn = (P.vel.x * dx + P.vel.z * dz) / d; if (vn < 0) { P.vel.x -= dx / d * vn; P.vel.z -= dz / d * vn; }
  }
  // camera: larga sull'arena; vicino a un pilastro stringe su player e pilastro
  camera(target) {
    if (this.near && this.shopping) {
      target.set((P.pos.x + this.near.x) / 2, 0.6, (P.pos.z + this.near.z) / 2 - 1.2);   // un po' più su: la scheda in alto non copre il pilastro
      game.camZoomTo = 1;
    } else { target.set(0, 0.6, 0.6); game.camZoomTo = MERCHANT_ZOOM; }
  }
  nearBell() { return this.shopping && this.ringT < 0 && Math.hypot(P.pos.x - this.bx, P.pos.z - this.bz) < P.stats.get('atkRange') + 1; }
  // pulsante d'attacco: vicino a un oggetto in vendita diventa "compra", vicino alla campana "campana". true se lo comanda il negozio
  driveButton() {
    const p = this.buyTarget();
    ui.renderButton(p && (this.status(p) === 'ok' ? 'ok' : 'no'), this.nearBell());
    return !!p;
  }
}
// chi sta sopra (o accanto) a un cerchio scivola piano verso il centro, prima che il pilastro salga. true se non c'è nessuno
function clearCircles(dt) {
  let clear = true;
  for (const p of peds) {
    const d = Math.hypot(P.pos.x - p.x, P.pos.z - p.z), need = PED_RAD + BODY_R + 0.4;
    if (d >= need) continue;
    clear = false;
    const r = Math.hypot(P.pos.x, P.pos.z) || 1, step = Math.min(need - d + 0.05, 7 * dt);
    P.pos.x -= P.pos.x / r * step; P.pos.z -= P.pos.z / r * step;
  }
  return clear;
}
function clunk(p) { shake(0.1); emitEnergy(p.x, p.z, 4, 1.0, 1.2, 'gold'); }   // scatto di un pilastro
// Stati della visita. m: il Merchant; solid: i pilastri alzati fermano il player
const STATES = {
  off: {},   // non c'è
  arrive: {   // comandi fermi: il centro si chiude, lui compare, i pilastri salgono a scatti
    t: 0,
    enter(m) {
      m.locked = true; m.riseT = null; m.newVisit();
      const items = m.stock(); peds.forEach((p, i) => stockPed(p, items[i]));
      // sulla diagonale opposta al player (vicino al centro: una diagonale a caso)
      const away = Math.hypot(P.pos.x, P.pos.z) > 2 ? Math.atan2(-P.pos.x, -P.pos.z) : Math.random() * Math.PI * 2;
      const diag = Math.PI / 4 + Math.round((away - Math.PI / 4) / (Math.PI / 2)) * Math.PI / 2, dx = Math.sin(diag), dz = Math.cos(diag);
      m.mx = dx * MERCHANT_R; m.mz = dz * MERCHANT_R;
      m.bx = m.mx + dz * BELL_OFF; m.bz = m.mz - dx * BELL_OFF;   // la campana accanto, di lato rispetto al centro
      [m.hx, m.hz] = place(m.mx, m.mz, m.bx, m.bz);
      game.hud.banner('The Merchant has come');
      game.atkBuf = 0; game.input.cancelPress();
    },
    update(m, dt) {
      const t = m.t;
      m.cover(Math.min(1, t / 0.7));
      const clear = clearCircles(dt);
      P.vel.set(0, 0, 0);
      if (t > 0.45) {   // il mercante compare
        if (!M.g.visible) { show(); puff(m.mx, m.mz, 22); puff(m.bx, m.bz, 12); }
        grow(easeOut((t - 0.45) / 0.35));
      }
      if (clear || t > 1.2) m.riseT = m.riseT ?? Math.max(0.8, t);
      if (m.riseT != null && t >= m.riseT && risePeds(t - m.riseT, clunk)) return 'open';
    },
  },
  open: {   // negozio aperto: si compra ai pilastri, si congeda con la campana
    solid: true,
    enter(m) { m.locked = false; m.openT = 0; m.say(SAY.hello); },
    update(m, dt) {
      m.openT += dt;
      if (m.strikeT >= 0 && (m.strikeT -= dt) < 0) { if (m.strikeOn === 'bell') m.ring(); else m.passThrough(); }
      if (m.ringT >= 0) {   // la campana oscilla, poi lo spirito se ne va
        swingBell(m.ringT += dt);
        if (m.ringT > 0.7) m.leave();
      } else if (!m.saidDone && !m.lines.length && !peds.some(p => m.status(p) === 'ok')) {   // niente più da comprare
        m.saidDone = true; m.say(SAY.done);
      }
      glowBell(m.ringT < 0 && m.openT > BELL_GLOW_T ? 0.5 + 0.5 * Math.sin(m.openT * 4) : 0);   // dopo un po' senza suonarla
    },
  },
  leave: {   // si dissolve, i pilastri rientrano, il centro si riapre
    t: 0, solid: true,
    enter(m) {
      setOmen(false);   // la campana scaccia il presagio
      m.locked = false; m.near = null; m.say([]); ui.hideShop();
      puff(m.mx, m.mz, 26); puff(m.bx, m.bz, 14);
    },
    update(m) {
      const t = m.t;
      grow(Math.max(0.01, 1 - t / 0.3)); if (t > 0.3) hide();
      sinkPeds(t);
      m.cover(Math.max(0, 1 - (t - 0.8) / 0.6));
      if (t > 1.45) {
        m.go('off'); m.called = false; m.visit++; m.cover(0); game.camZoomTo = 1;
        peds.forEach(hideItems);
        const cb = m.onDone; m.onDone = null; if (cb) cb();
      }
    },
  },
};
