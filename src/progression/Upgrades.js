// Ritual — power-up comprati con i coin (pannello nascosto, non più salvati: cuore e magnete passano nei favor)
import {game} from '../core/game.js';
import {showCoins} from './pickups.js';
export class Upgrades {
  constructor(list) {
    this.list = list;
    this.levels = {};
    this.applyAll();
  }
  get(id) { return this.list.find(u => u.id === id); }
  level(id) { return Math.max(0, Math.min(this.get(id).max, this.levels[id] | 0)); }
  applyAll() { for (const u of this.list) u.apply(this.level(u.id)); }
  // acquisto di un livello: 'max' (già al massimo), 'poor' (coin insufficienti) oppure 'ok'
  buy(id) {
    const u = this.get(id), lv = this.level(id);
    if (lv >= u.max) return 'max';
    if (game.coins < u.costs[lv]) return 'poor';
    game.coins -= u.costs[lv]; this.levels[id] = lv + 1;
    this.applyAll(); showCoins();
    return 'ok';
  }
}
