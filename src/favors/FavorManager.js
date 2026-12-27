// Ritual — gestione delle scelte: al tocco del teschio carico, dopo una breve pausa, il gioco si ferma e si sceglie una scheda.
// Il primo tocco della partita sceglie l'arma (poi parte la cinematica, vedi progression/Arming.js); i successivi un favor.
import {game} from '../core/game.js';
import {FAVORS, FORCED_OFFERS} from '../data/favors.js';
import {WEAPON_CHOICES} from '../data/weapons.js';
import {IceFavor} from './IceStormFavor.js';
import {WrathFavor} from './WrathFavor.js';
import {HeartFavor} from './HeartFavor.js';
import {FlameFavor} from './FlameFavor.js';
import {ThunderFavor} from './ThunderFavor.js';
import {ShieldFavor} from './ShieldFavor.js';
import {MerchantFavor} from './MerchantFavor.js';
import {HammerFavor, JavelinFavor, PommelFavor, SpearFavor, SpinFavor, SwordFavor} from './SwordFavor.js';
import {P} from '../entities/Player.js';
const FAVOR_DELAY = 0.35;          // secondi reali tra il level up e l'apertura (si vede l'esplosione)
const FAVOR_RESUME = 0.6;          // ritorno al gioco: il tempo riparte da fermo e risale a 1 in modo morbido
// Ogni scelta: due schede che ciclano (a turno quelle proposte da più tempo) fra i potenziamenti dell'arma impugnata
// (attacco principale e secondario, finché non sono al massimo) e gli elementi; preso il secondo elemento il terzo non esce più.
// Il terzo slot è il supporto, a turno Heart, Shield e Merchant (quest'ultimo solo se disponibile: vedi MerchantFavor). Al massimo di tutto restano Storm, Storm, supporto (Full Heal / Full Shield).
const FAVOR_CHOICES = 2;           // schede che ciclano; poi il supporto
const MAX_ELEMENTS = 2;            // elementi diversi per partita
const FAVOR_CLASSES = {ice: IceFavor, wrath: WrathFavor, heart: HeartFavor, shield: ShieldFavor, merchant: MerchantFavor, flame: FlameFavor, thunder: ThunderFavor, sword: SwordFavor, pommel: PommelFavor, spear: SpearFavor, javelin: JavelinFavor, hammer: HammerFavor, spin: SpinFavor};
export class FavorManager {
  constructor() {
    this.all = FAVORS.map(d => new FAVOR_CLASSES[d.id](d));
    this.pool = this.all.filter(f => !f.support && !f.weapon && !f.off); this.support = this.all.filter(f => f.support);
    this.offer = []; this.jump = new Map(); this.turn = 0; this.seen = new Map();   // seen: favor → ultima scelta in cui è stato proposto
    this.isOpen = false; this.delayT = 0; this.resumeT = 0;
    this.mode = 'favor';   // 'favor' | 'weapon'
    // PROVVISORIO (data/favors.js): scelte forzate a inizio partita; spente nei test automatici (?test), che le riaccendono a mano
    this.forced = /[?&]test\b/.test(location.search) ? [] : FORCED_OFFERS;
  }
  resetLevels() { for (const f of this.all) f.reset(); this.turn = 0; this.seen.clear(); }
  get(id) { return this.all.find(f => f.id === id); }
  schedule(mode = 'favor') { this.mode = mode; this.delayT = FAVOR_DELAY; }
  // true nel frame in cui scade l'attesa dopo il level up
  countdown(dt) { return this.delayT > 0 && (this.delayT -= dt) <= 0; }
  // le n proposte da più tempo (mai proposte prima di tutte; a pari merito nell'ordine della lista), rimesse nell'ordine della lista
  cycle(list, n) {
    const age = f => this.seen.has(f) ? this.seen.get(f) : -1;
    const take = [...list].sort((a, b) => age(a) - age(b) || list.indexOf(a) - list.indexOf(b)).slice(0, n);
    return list.filter(f => take.includes(f));
  }
  // le schede che possono ciclare: potenziamenti dell'arma impugnata non al massimo, poi gli elementi (solo quelli presi, se sono già due)
  candidates() {
    const weapon = game.armed ? this.all.filter(f => f.weapon === P.weapon.id && !f.maxed) : [];
    const taken = this.pool.filter(f => f.element && f.level > 0);
    const others = this.pool.filter(f => !f.spent && !(f.element && f.level === 0 && taken.length >= MAX_ELEMENTS));
    return [...weapon, ...others];
  }
  open() {
    this.isOpen = true;
    game.input.releaseStick(); game.input.cancelPress(); game.atkBuf = 0;   // nessun input "appeso"
    if (this.mode === 'weapon') {
      game.arming.prepare();   // coperto dalla scheda: il player si gira verso la camera per la scena di presa
      this.offer = WEAPON_CHOICES;
      game.favorPanel.show({kind: 'weapon', title: 'Choose your weapon', sub: 'The ritual is ready. Claim the weapon you will fight with.', cards: this.offer});
    } else {
      this.turn++;
      const forced = this.forcedOffer(this.forced[this.turn - 1] || []);   // PROVVISORIO: scelta forzata
      this.offer = forced.length ? forced : [...this.cycle(this.candidates(), FAVOR_CHOICES), ...this.cycle(this.support.filter(f => f.available), 1)];
      for (const f of this.offer) this.seen.set(f, this.turn);
      game.favorPanel.show({kind: 'favor', title: "God's Favor", sub: 'The god rewards you for filling the ritual with the energy of the fallen. Choose one.', cards: this.offer.map(f => this.cardOf(f))});
    }
  }
  // PROVVISORIO (data/favors.js): le schede di una scelta forzata. 'id' o 'primary' / 'secondary' (arma impugnata), ':N' = salto al livello N
  // (in this.jump). Fuori le schede di altre armi e quelle già al livello chiesto (o al massimo)
  forcedOffer(list) {
    this.jump.clear();
    const out = [];
    for (const e of list) {
      const [key, n] = e.split(':');
      const f = key === 'primary' || key === 'secondary'
        ? (game.armed ? this.all.find(f => f.weapon === P.weapon.id && f.move === key) : null)
        : this.get(key);
      if (!f || (f.weapon && (!game.armed || f.weapon !== P.weapon.id)) || out.includes(f)) continue;
      const to = n ? Math.min(+n, f.max || 1) : 0;
      if (to ? f.level >= to : f.maxed) continue;
      if (to > f.level + 1) this.jump.set(f, to);
      out.push(f);
    }
    return out;
  }
  // scheda come appare: con un salto di livello mostra il livello d'arrivo (nome, descrizione, pallini) e lo dice
  cardOf(f) {
    const to = this.jump.get(f);
    if (!to) return f.card();
    const lv = f.level; f.level = to - 1; const c = f.card(); f.level = lv;
    c.desc = `Debug: levels ${lv + 1}-${to} at once. ` + (c.desc || '');
    return c;
  }
  close() {
    this.isOpen = false; this.delayT = 0; this.resumeT = 0; game.favorPanel.hide();
  }
  choose(id) {
    if (!this.isOpen) return;
    const f = this.offer.find(x => x.id === id), mode = this.mode;
    this.close(); this.mode = 'favor';
    if (!f) return;
    if (mode === 'weapon') { this.resumeT = 0.15; game.arming.start(f); return; }   // si torna subito in gioco: parte la cinematica
    this.resumeT = FAVOR_RESUME;
    const to = this.jump.get(f) || 0; this.jump.clear();
    do f.choose(); while (f.level < to);   // salto di livello (scelta forzata): tutti i livelli fino a quello chiesto
    game.events.emit('favorUsed', {favor: f});
  }
  // ripresa dopo la scelta: scala del tempo 0 → 1 (ease-in-out)
  resumeScale(dt) {
    this.resumeT = Math.max(0, this.resumeT - dt);
    const u = 1 - this.resumeT / FAVOR_RESUME;
    return Math.max(0.03, u * u * (3 - 2 * u));
  }
}
