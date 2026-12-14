// Ritual — infusioni dei favor sui colpi della combo (per ora: Infuse Flame).
// game.flameLv (0..5, dal favor) dice quanti colpi della combo sono infusi e con che probabilità bruciano chi colpiscono.
// Vale per ogni arma: il primo, secondo e terzo colpo sono quelli di weapon.combo.
import {game} from '../core/game.js';
import '../core/events.js';
import {BURN_CHANCE, FLAME_STEPS} from '../data/tuning.js';
import {burn} from './status/Burning.js';
// la mossa è un colpo della combo infuso di fuoco?
export function infused(attack) {
  const lv = game.flameLv || 0, w = attack && attack.weapon, i = w && w.combo ? w.combo.indexOf(attack) : -1;
  return lv > 0 && i >= 0 && i < FLAME_STEPS[lv];
}
// ogni colpo andato a segno di una mossa infusa: probabilità di bruciare (resolveHit emette enemyHit)
game.events.on('enemyHit', hit => {
  if (infused(hit.src) && Math.random() < BURN_CHANCE[game.flameLv]) burn(hit.target);
});
