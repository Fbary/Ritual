// Ritual — Ice Storm: folata istantanea, tutti i nemici a terra congelati nello stesso momento
import {game} from '../core/game.js';
import {Frozen} from '../combat/status/Frozen.js';
import {enemies} from '../entities/enemies/registry.js';
import {Favor} from './Favor.js';
export class IceStormFavor extends Favor {
  apply() {
    for (const e of enemies) if (e.active && e.st === 'ground') e.statuses.add(new Frozen());
    game.screenFx.flash('radial-gradient(ellipse at center,rgba(160,225,255,.35) 20%,rgba(90,190,255,.75) 100%)');
    game.screenFx.windPass();
    game.shake = Math.max(game.shake, 0.25);
  }
}
