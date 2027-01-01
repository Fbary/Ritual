// Ritual — bus degli eventi: chi fa qualcosa lo annuncia (emit), chi deve reagire si iscrive (on)
// Così un sistema nuovo (audio, statistiche, achievement...) si aggancia agli eventi senza toccare il codice che li genera.
// Un evento nuovo si aggiunge qui con ciò che porta: iscriversi a un nome che non c'è dà subito errore (un refuso in una
// tabella, es. data/codex.js, altrimenti non scatterebbe mai in silenzio).
import {game} from './game.js';
export const EVENTS = {
  // partita
  runStart: '(partita iniziata)', runEnd: '{cause: killed | fell, by, cut, level, wave, kills, time, coins, weapon} (game.js runStats)',
  waveStart: '{wave, id} (id: ondata speciale, data/waves.js)', waveCleared: '{wave, id}', levelUp: '{level}',
  weaponCall: '', weaponChosen: '{weapon}', weaponCaught: '{weapon}', favorUsed: '{favor}',
  merchantBell: '', merchantBuy: '{item}', potionAdded: '{id}',
  // player
  attackStarted: '{attack}', hitLanded: '(una mossa ha fatto danno)', shoveLanded: '{attack} (una mossa ha spinto; null: onda)',
  parry: '', clash: '', arrowDeflected: '',
  playerBlocked: '', playerDamaged: 'hit (toglie il cuore, player-health.js)', playerHurt: '', playerKilled: '{by, cut}', playerFell: '{player}',
  playerTeeter: '{player}', playerSteadied: '',
  // nemici (by: chi ha colpito o spinto per ultimo, combat/Hit.js byOf)
  enemyKilled: '{enemy, fell, by} (anche i caduti)', enemyFell: '{enemy, by}',
  enemyDamage: '{enemy, hit} (prima del danno)', enemyBlocked: 'hit (parato da scudo o spada, non dalla bolla del Sorcerer)', enemyHit: 'hit (a segno, di una mossa del player)', enemyStrike: 'hit (a segno o parato)',
  bossStart: '{enemy}', bossDefeated: '{enemy, fell, by}', enemyPhase: '{enemy, phase} (arch.phases)',
  shieldHit: '', knightSplit: '', sorcererShield: '{enemy}',
  // elementi
  burnHit: '{enemy}', iceBlock: '{enemy}', thunderBolt: '{from, to, n}',
  // progressi salvati (progression/Progress.js)
  requestDone: '{request}', championDefeated: '{champion, first}',
};
class EventBus {
  constructor() { this.handlers = {}; }
  on(name, fn) {
    if (!(name in EVENTS)) throw new Error('evento sconosciuto: ' + name);
    (this.handlers[name] = this.handlers[name] || []).push(fn); return () => this.off(name, fn);
  }
  off(name, fn) { const h = this.handlers[name]; if (h) h.splice(h.indexOf(fn) >>> 0, 1); }
  emit(name, data) { for (const fn of (this.handlers[name] || []).slice()) fn(data); }
}
game.events = new EventBus();
