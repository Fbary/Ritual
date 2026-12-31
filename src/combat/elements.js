// Ritual — livello di ogni elemento infuso nei colpi: è il livello del suo favor (Infuse Flame / Ice / Thunder, 0..5)
// Una sola fonte: chi deve sapere quanto è forte il fuoco, il gelo o il tuono chiede qui, nessuno tiene una copia.
import {game} from '../core/game.js';
const FAVOR = {fire: 'flame', frost: 'ice', spark: 'thunder'};
export function elementLevel(el) {
  const f = game.favors && game.favors.get(FAVOR[el]);
  return f ? f.level : 0;
}
