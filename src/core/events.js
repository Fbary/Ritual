// Ritual — bus degli eventi: chi fa qualcosa lo annuncia (emit), chi deve reagire si iscrive (on)
// Così un sistema nuovo (audio, statistiche, achievement...) si aggancia agli eventi senza toccare il codice che li genera.
// Eventi: enemyKilled {enemy, fell}, enemyFell {enemy}, hitLanded, parry, clash, shieldHit, arrowDeflected, knightSplit,
//         playerBlocked, playerHurt, playerKilled, levelUp {level}, favorUsed {favor}
import {game} from './game.js';
class EventBus {
  constructor() { this.handlers = {}; }
  on(name, fn) { (this.handlers[name] = this.handlers[name] || []).push(fn); return () => this.off(name, fn); }
  off(name, fn) { const h = this.handlers[name]; if (h) h.splice(h.indexOf(fn) >>> 0, 1); }
  emit(name, data) { for (const fn of (this.handlers[name] || []).slice()) fn(data); }
}
game.events = new EventBus();
