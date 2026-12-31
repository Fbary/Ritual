// Ritual — Wrath: furia sul player (immortale, fendente più ampio, colpi che non si parano)
import {game} from '../core/game.js';
import {P} from '../entities/Player.js';
import {emitEnergy} from '../progression/skull-charge.js';
import {Wrath} from '../combat/status/Wrath.js';
import {Favor} from './Favor.js';
import {shake} from '../core/juice.js';
import {emitSparks} from '../fx/sparks.js';
export class WrathFavor extends Favor {
  apply() {
    P.statuses.add(new Wrath());
    emitEnergy(P.pos.x, P.pos.z, 40, 1, 8, 'red');
    emitSparks(P.pos.x, 1.4, P.pos.z, 16);
    game.screenFx.flash('radial-gradient(ellipse at center,rgba(255,60,30,.15) 30%,rgba(200,10,10,.7) 100%)');
    shake(0.3);
  }
}
