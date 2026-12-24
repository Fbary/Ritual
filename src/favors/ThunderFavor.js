// Ritual — Infuse Thunder (5 livelli): tutti i colpi del primario caricano chi colpiscono con lo stato Thunder (vedi combat/infusion.js,
// combat/status/Thunder.js): il danno successivo lo scarica in un Bolt verso il nemico più vicino.
// 1 20% · 2 30% · 3 raggio del Bolt +50% · 4 40% · 5 catene fino a 4 Bolt invece di 2.
// Al massimo la scheda diventa Thunder Storm: fulmini su tutta l'arena, ogni nemico diventa carico (thunderStorm in Thunder.js).
import {game} from '../core/game.js';
import {Favor} from './Favor.js';
import {thunderStorm} from '../combat/status/Thunder.js';
const STEPS = [['Infuse Thunder', 'Your strikes charge foes: 20% chance. Hit a charged foe to arc a bolt.'], ['Infuse Thunder', 'Charge chance rises to 30%.'],
  ['Infuse Thunder', 'Bolt range +50%.'], ['Infuse Thunder', 'Charge chance rises to 40%.'],
  ['Infuse Thunder', 'Chains reach twice as many foes.']];
export class ThunderFavor extends Favor {
  get maxedCard() { return true; }
  card() {
    if (this.maxed) return {...super.card(), name: 'Thunder Storm', desc: 'Lightning rains on the arena, charging every foe.'};
    const s = STEPS[this.level]; return {...super.card(), name: s[0], desc: s[1]};
  }
  choose() {
    if (this.maxed) { thunderStorm(); return; }   // Thunder Storm
    this.level++; game.thunderLv = this.level;
    game.screenFx.flash('radial-gradient(ellipse at center,rgba(255,250,200,.12) 30%,rgba(240,220,90,.4) 100%)');
  }
  reset() { super.reset(); game.thunderLv = 0; }
}
