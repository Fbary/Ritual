import {game} from '../core/game.js';
// Ritual — un colpo: chi colpisce, chi lo subisce, direzione della spinta (kx, kz)
// opt.ranged: freccia (niente parry di spada); opt.from: punto da cui arriva (per lo scudo); opt.kb: moltiplicatore della spinta;
// opt.unblockable: non si para (es. colpo a terra del martello) · opt.src: la mossa che colpisce (infusioni dei favor)
// opt.dmg: danno (di base la statistica 'dmg' di chi colpisce, 1; la Strength Potion lo raddoppia) · opt.stun: stordimento
// (di base quello dell'archetipo colpito) · opt.element: 'fire' (letale: carbone) / 'lightning' · opt.zap: catena dei Bolt (stato Thunder)
// sure: gli elementi infusi si applicano di sicuro (Elemental Potion)
export class Hit {
  constructor(attacker, target, kx, kz, opt = {}) {
    this.attacker = attacker; this.target = target; this.kx = kx; this.kz = kz;
    this.ranged = !!opt.ranged; this.kb = opt.kb ?? 1; this.src = opt.src || null; this.sure = false;
    this.dmg = opt.dmg ?? (attacker && attacker.stats ? attacker.stats.get('dmg') : 1);
    this.stun = opt.stun ?? null; this.element = opt.element || null; this.zap = opt.zap || null;
    this.from = opt.from || (attacker ? [attacker.pos.x, attacker.pos.z] : [target.pos.x - kx, target.pos.z - kz]);
    // furia di chi colpisce o bersaglio congelato: il colpo va sempre sul corpo
    this.unblockable = !!opt.unblockable || !!(attacker && attacker.hasFlag('unblockable')) || target.hasFlag('defenseless');
  }
  // un attacco vero (mossa, freccia rimandata, Bolt), non il danno nel tempo di uno stato (bruciatura): solo questi scaricano il Thunder
  get direct() { return this.element !== 'fire'; }
}
// chi ha dato un colpo o una spinta, per le regole che lo chiedono (achievement: "20 nemici giù dall'arena con il giro del martello"):
// {weapon: 'hammer' | null, move: 'primary' | 'secondary' | null, kind: 'spin' | ... | 'reflect' (freccia rimandata) | null, element: 'fire' | 'lightning' | null}
// Il nemico se lo segna (Enemy.credit) ed esce negli eventi enemyKilled, enemyFell, bossDefeated come "by"
export function byOf(src, element = null, ranged = false) {
  if (!src) return {weapon: null, move: null, kind: ranged ? 'reflect' : null, element};
  return {weapon: src.weapon.id, move: src.weapon.attacks.secondary === src ? 'secondary' : 'primary', kind: src.kind, element};
}
// modificatori dei colpi a segno (pozioni, e in futuro passive): fn(hit) prima del danno, può cambiare hit.dmg, hit.sure...
const hitMods = [];
export function addHitMod(fn) { hitMods.push(fn); return () => hitMods.splice(hitMods.indexOf(fn) >>> 0, 1); }
// risolve un colpo: 'immune' (nessun effetto), 'blocked' (scudo, parry, scontro di lame) oppure 'hit'
export function resolveHit(hit) {
  const t = hit.target;
  // già raggiunto da un Bolt della stessa mossa (stato Thunder): niente secondo danno
  const z = hit.src && hit.src._zap; if (z && z.id === hit.src.swing && z.bolted.has(t)) return 'skip';
  if (t.hasFlag('immune')) { t.shrugOff(hit); return 'immune'; }
  t.credit(byOf(hit.src, hit.element, hit.ranged), hit.kb > 0);
  const ward = t.magicWard;   // bolla del Sorcerer: un colpo che ci finisce contro non porta infusioni
  if (!hit.unblockable && t.blockHit(hit)) {
    if (!ward) { game.events.emit('enemyBlocked', hit); if (hit.src) game.events.emit('enemyStrike', hit); }   // blocked prima: scarica il Thunder, poi il tiro delle infusioni
    return 'blocked';
  }
  for (const m of hitMods) m(hit);                   // es. pozioni attive: danno doppio, elementi sicuri (consumano una carica per attacco)
  t.hurt(hit);
  if (hit.src) { game.events.emit('enemyHit', hit); game.events.emit('enemyStrike', hit); }   // colpo del player a segno (anche letale) · strike: a segno o parato (infusioni)
  return 'hit';
}
