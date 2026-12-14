// Ritual — infusioni dei favor sui colpi della combo: fuoco (Infuse Flame, game.flameLv) e gelo (Infuse Ice, game.iceLv).
// Il livello (0..5) dice quanti colpi della combo sono infusi e con che probabilità applicano il loro stato a chi colpiscono.
// Vale per ogni arma: il primo, secondo e terzo colpo sono quelli di weapon.combo. Le due infusioni si sommano (tiri separati).
import {game} from '../core/game.js';
import '../core/events.js';
import {BURN_CHANCE, FLAME_STEPS, FREEZE_CHANCE, ICE_STEPS} from '../data/tuning.js';
import {burn} from './status/Burning.js';
import {chill} from './status/Chilled.js';
// key: tavolozza delle particelle (fx/fire.js) · lv: livello del favor · apply: lo stato
const ELEMENTS = [
  {key: 'fire', lv: () => game.flameLv || 0, steps: FLAME_STEPS, chance: BURN_CHANCE, apply: burn},
  {key: 'frost', lv: () => game.iceLv || 0, steps: ICE_STEPS, chance: FREEZE_CHANCE, apply: chill},
];
const comboIdx = a => { const w = a && a.weapon; return w && w.combo ? w.combo.indexOf(a) : -1; };
const on = (el, a) => { const lv = el.lv(), i = comboIdx(a); return lv > 0 && i >= 0 && i < el.steps[lv]; };
// la mossa è un colpo della combo infuso? (di base: fuoco)
export function infused(attack, key = 'fire') { return on(ELEMENTS.find(e => e.key === key), attack); }
// le infusioni attive sulla mossa: ['fire'], ['frost'], ['fire', 'frost'] o []
export function infusions(attack) { return ELEMENTS.filter(el => on(el, attack)).map(el => el.key); }
// ogni colpo andato a segno di una mossa infusa: un tiro per elemento (resolveHit emette enemyHit)
game.events.on('enemyHit', hit => {
  for (const el of ELEMENTS) if (on(el, hit.src) && Math.random() < el.chance[el.lv()]) el.apply(hit.target);
});
