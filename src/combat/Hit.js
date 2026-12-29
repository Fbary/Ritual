import {game} from '../core/game.js';
// Ritual — un colpo: chi colpisce, chi lo subisce, direzione della spinta (kx, kz)
// opt.ranged: freccia (niente parry di spada); opt.from: punto da cui arriva (per lo scudo); opt.kb: moltiplicatore della spinta;
// opt.unblockable: non si para (es. colpo a terra del martello) · opt.src: la mossa che colpisce (infusioni dei favor)
// dmg: danno (Strength Potion lo raddoppia) · sure: gli elementi infusi si applicano di sicuro (Elemental Potion)
export class Hit {
  constructor(attacker, target, kx, kz, opt = {}) {
    this.attacker = attacker; this.target = target; this.kx = kx; this.kz = kz;
    this.ranged = !!opt.ranged; this.kb = opt.kb ?? 1; this.src = opt.src || null; this.dmg = 1; this.sure = false;
    this.from = opt.from || (attacker ? [attacker.pos.x, attacker.pos.z] : [target.pos.x - kx, target.pos.z - kz]);
    // furia di chi colpisce o bersaglio congelato: il colpo va sempre sul corpo
    this.unblockable = !!opt.unblockable || !!(attacker && attacker.hasFlag('unblockable')) || target.hasFlag('defenseless');
  }
}
// risolve un colpo: 'immune' (nessun effetto), 'blocked' (scudo, parry, scontro di lame) oppure 'hit'
export function resolveHit(hit) {
  const t = hit.target;
  // già raggiunto da un Bolt della stessa mossa (stato Thunder): niente secondo danno
  const z = hit.src && hit.src._zap; if (z && z.id === hit.src.swing && z.bolted.has(t)) return 'skip';
  if (t.hasFlag('immune')) { t.shrugOff(hit); return 'immune'; }
  const ward = t.magicWard;   // bolla del Sorcerer: un colpo che ci finisce contro non porta infusioni
  if (!hit.unblockable && t.blockHit(hit)) { if (hit.src && !ward) game.events.emit('enemyStrike', hit); return 'blocked'; }
  if (hit.src) game.potions.onPlayerHit(hit);       // pozioni attive: danno doppio, elementi sicuri (consumano una carica per attacco)
  t.hurt(hit);
  if (hit.src) { game.events.emit('enemyHit', hit); game.events.emit('enemyStrike', hit); }   // colpo del player a segno (anche letale) · strike: a segno o parato (infusioni)
  return 'hit';
}
