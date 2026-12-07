// Ritual — gestione dei favor: al level up, dopo una breve pausa, il gioco si ferma e si sceglie una scheda
import {game} from '../core/game.js';
import {FAVORS} from '../data/favors.js';
import {IceStormFavor} from './IceStormFavor.js';
import {WrathFavor} from './WrathFavor.js';
const FAVOR_DELAY = 0.35;          // secondi reali tra il level up e l'apertura (si vede l'esplosione)
const FAVOR_RESUME = 0.6;          // ritorno al gioco: il tempo riparte da fermo e risale a 1 in modo morbido
const FAVOR_CHOICES = 2;           // schede proposte a ogni level up
const FAVOR_CLASSES = {ice: IceStormFavor, wrath: WrathFavor};
export class FavorManager {
  constructor() {
    this.pool = FAVORS.map(d => new FAVOR_CLASSES[d.id](d));
    this.offer = [];
    this.isOpen = false; this.delayT = 0; this.resumeT = 0;
  }
  schedule() { this.delayT = FAVOR_DELAY; }
  // true nel frame in cui scade l'attesa dopo il level up
  countdown(dt) { return this.delayT > 0 && (this.delayT -= dt) <= 0; }
  // FAVOR_CHOICES schede dal pool (a caso se ce ne sono di più), nell'ordine del pool
  pick(n) {
    if (this.pool.length <= n) return this.pool.slice();
    const idx = this.pool.map((_, i) => i).sort(() => Math.random() - 0.5).slice(0, n).sort((a, b) => a - b);
    return idx.map(i => this.pool[i]);
  }
  open() {
    this.isOpen = true;
    game.input.releaseStick(); game.input.cancelPress(); game.atkBuf = 0;   // nessun input "appeso"
    this.offer = this.pick(FAVOR_CHOICES);
    game.favorPanel.show(this.offer);
  }
  close() {
    this.isOpen = false; this.delayT = 0; this.resumeT = 0; game.favorPanel.hide();
  }
  choose(id) {
    if (!this.isOpen) return;
    const f = this.offer.find(x => x.id === id);
    this.close(); this.resumeT = FAVOR_RESUME;
    if (!f) return;
    f.apply();
    game.events.emit('favorUsed', {favor: f});
  }
  // ripresa dopo la scelta: scala del tempo 0 → 1 (ease-in-out)
  resumeScale(dt) {
    this.resumeT = Math.max(0, this.resumeT - dt);
    const u = 1 - this.resumeT / FAVOR_RESUME;
    return Math.max(0.03, u * u * (3 - 2 * u));
  }
}
