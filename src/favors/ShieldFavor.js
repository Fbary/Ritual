// Ritual — Shield: uno scudo massimo in più per livello, e lo scudo torna pieno. Al massimo la scheda diventa Full Shield: scudo di nuovo pieno.
import {game} from '../core/game.js';
import {P, P_SHIELD_MAX} from '../entities/Player.js';
import {Favor} from './Favor.js';
export class ShieldFavor extends Favor {
  card() { return this.maxed ? {...super.card(), name: 'Full Shield', desc: 'Restore your whole shield.'} : super.card(); }
  choose() {
    if (!this.maxed) { this.level++; P.shieldMax++; }
    P.refillShield();
    game.screenFx.flash('radial-gradient(ellipse at center,rgba(190,160,255,.12) 30%,rgba(130,80,235,.45) 100%)');
  }
  reset() { super.reset(); P.shieldMax = P_SHIELD_MAX; }
}
