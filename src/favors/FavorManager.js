// Ritual — gestione delle scelte: al tocco del teschio carico, dopo una breve pausa, il gioco si ferma e si sceglie una scheda.
// Il primo tocco della partita sceglie l'arma (poi parte la cinematica, vedi progression/Arming.js); i successivi un favor.
import {game} from '../core/game.js';
import {FAVORS} from '../data/favors.js';
import {WEAPON_CHOICES} from '../data/weapons.js';
import {IceFavor} from './IceStormFavor.js';
import {WrathFavor} from './WrathFavor.js';
import {HeartFavor} from './HeartFavor.js';
import {FlameFavor} from './FlameFavor.js';
import {ThunderFavor} from './ThunderFavor.js';
import {HammerFavor, PommelFavor, SpearFavor, StompFavor, SweepFavor, SwordFavor} from './SwordFavor.js';
import {P} from '../entities/Player.js';
const FAVOR_DELAY = 0.35;          // secondi reali tra il level up e l'apertura (si vede l'esplosione)
const FAVOR_RESUME = 0.6;          // ritorno al gioco: il tempo riparte da fermo e risale a 1 in modo morbido
// DEBUG (momentaneo): schede fisse per provare i favor: il potenziamento dell'attacco base, Infuse Thunder, poi Infuse Flame e Infuse Ice a turno (niente Heart).
// false = scelta normale. I test automatici (?test) la spengono sempre (main.js).
export const DEBUG_FAVORS = true;
const FAVOR_CHOICES = 2;           // favor a caso proposti a ogni level up; poi le schede fisse (Heart)
const FAVOR_CLASSES = {ice: IceFavor, wrath: WrathFavor, heart: HeartFavor, flame: FlameFavor, thunder: ThunderFavor, sword: SwordFavor, pommel: PommelFavor, spear: SpearFavor, sweep: SweepFavor, hammer: HammerFavor, stomp: StompFavor};
export class FavorManager {
  constructor() {
    this.all = FAVORS.map(d => new FAVOR_CLASSES[d.id](d));
    this.pool = this.all.filter(f => !f.fixed && !f.weapon && !f.off); this.fixed = this.all.filter(f => f.fixed);
    this.offer = [];
    this.isOpen = false; this.delayT = 0; this.resumeT = 0;
    this.mode = 'favor';   // 'favor' | 'weapon'
    this.debugOffer = DEBUG_FAVORS;
  }
  resetLevels() { for (const f of this.all) f.reset(); }
  get(id) { return this.all.find(f => f.id === id); }
  schedule(mode = 'favor') { this.mode = mode; this.delayT = FAVOR_DELAY; }
  // true nel frame in cui scade l'attesa dopo il level up
  countdown(dt) { return this.delayT > 0 && (this.delayT -= dt) <= 0; }
  // FAVOR_CHOICES schede dal pool (a caso se ce ne sono di più), nell'ordine del pool
  pick(n) {
    if (n <= 0) return [];
    const pool = this.pool.filter(f => !f.spent);
    if (pool.length <= n) return pool;
    const idx = pool.map((_, i) => i).sort(() => Math.random() - 0.5).slice(0, n).sort((a, b) => a - b);
    return idx.map(i => pool[i]);
  }
  open() {
    this.isOpen = true;
    game.input.releaseStick(); game.input.cancelPress(); game.atkBuf = 0;   // nessun input "appeso"
    if (this.mode === 'weapon') {
      game.arming.prepare();   // coperto dalla scheda: il player si gira verso la camera per la scena di presa
      this.offer = WEAPON_CHOICES;
      game.favorPanel.show({kind: 'weapon', title: 'Choose your weapon', sub: 'The ritual is ready. Claim the weapon you will fight with.', cards: this.offer});
    } else if (this.debugOffer) {
      // il potenziamento dell'attacco base (id uguale all'arma), Infuse Thunder, poi Infuse Flame e Infuse Ice a turno: al massimo 3 schede
      const wf = game.armed ? this.all.filter(f => f.id === P.weapon.id && !f.maxed) : [];
      this.debugTurn = (this.debugTurn || 0) + 1;
      this.offer = [...wf, this.get('thunder'), this.get(this.debugTurn % 2 ? 'flame' : 'ice')].filter(f => !f.spent);
      game.favorPanel.show({kind: 'favor', title: "God's Favor", sub: 'Debug: weapon upgrade, Infuse Thunder, then Infuse Flame or Infuse Ice in turn.', cards: this.offer.map(f => f.card())});
    } else {
      // potenziamenti dell'arma impugnata finché non sono al massimo, poi favor a caso fino a riempire, Heart sempre per ultimo
      const wf = game.armed ? this.all.filter(f => f.weapon === P.weapon.id && !f.maxed).slice(0, FAVOR_CHOICES) : [];
      this.offer = [...wf, ...this.pick(FAVOR_CHOICES - wf.length), ...this.fixed];
      game.favorPanel.show({kind: 'favor', title: "God's Favor", sub: 'The god rewards you for filling the ritual with the energy of the fallen. Choose one.', cards: this.offer.map(f => f.card())});
    }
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
    f.choose();
    game.events.emit('favorUsed', {favor: f});
  }
  // ripresa dopo la scelta: scala del tempo 0 → 1 (ease-in-out)
  resumeScale(dt) {
    this.resumeT = Math.max(0, this.resumeT - dt);
    const u = 1 - this.resumeT / FAVOR_RESUME;
    return Math.max(0.03, u * u * (3 - 2 * u));
  }
}
