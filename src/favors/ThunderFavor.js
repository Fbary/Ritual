// Ritual — Infuse Thunder (5 livelli): i colpi della combo caricano chi colpiscono con lo stato Thunder (vedi combat/infusion.js,
// combat/status/Thunder.js): il danno successivo lo scarica in un Bolt verso il nemico più vicino.
// 1 primo colpo, 25% · 2 30% · 3 anche il secondo colpo, 40% · 4 50%, raggio del Bolt +50% e catene fino a 4 Bolt invece di 2 · 5 anche il terzo colpo, 60%.
// Al massimo la scheda diventa Thunder Storm: fulmini su tutta l'arena, ogni nemico diventa carico (thunderStorm in Thunder.js).
import {game} from '../core/game.js';
import {Favor} from './Favor.js';
import {thunderStorm} from '../combat/status/Thunder.js';
const STEPS = [['Infuse Thunder', 'Your first strike charges: 25% chance. Hit a charged foe to arc a bolt.'], ['Infuse Thunder', 'Charge chance rises to 30%.'],
  ['Infuse Thunder', 'Your second strike charges too. 40% charge chance.'], ['Infuse Thunder', 'Charge chance rises to 50%. Bolt range +50%, chains reach twice as many foes.'],
  ['Infuse Thunder', 'Your third strike charges too. 60% charge chance.']];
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
