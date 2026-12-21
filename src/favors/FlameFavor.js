// Ritual — Infuse Flame (5 livelli): i colpi della combo prendono fuoco e possono bruciare chi colpiscono (vedi combat/infusion.js).
// 1 primo colpo, 25% · 2 30% · 3 anche il secondo colpo, 40% · 4 50% · 5 anche il terzo colpo, 60%.
// Al massimo la scheda diventa Flame Storm: un cilindro di fuoco si allarga dal centro dell'arena e brucia tutti i nemici che tocca.
import {game} from '../core/game.js';
import {burn} from '../combat/status/Burning.js';
import {flameStorm} from '../fx/fire.js';
import {Favor} from './Favor.js';
const STEPS = [['Infuse Flame', 'Your first strike burns: 25% chance to ignite.'], ['Infuse Flame', 'Ignite chance rises to 30%.'],
  ['Infuse Flame', 'Your second strike burns too. 40% ignite chance.'], ['Infuse Flame', 'Ignite chance rises to 50%.'],
  ['Infuse Flame', 'Your third strike burns too. 60% ignite chance.']];
export class FlameFavor extends Favor {
  get maxedCard() { return true; }
  card() {
    if (this.maxed) return {...super.card(), name: 'Flame Storm', desc: 'A ring of fire sweeps the arena, burning every foe.'};
    const s = STEPS[this.level]; return {...super.card(), name: s[0], desc: s[1]};
  }
  choose() {
    if (this.maxed) { flameStorm(e => burn(e)); return; }   // Flame Storm
    this.level++; game.flameLv = this.level;
    game.screenFx.flash('radial-gradient(ellipse at center,rgba(255,170,60,.1) 30%,rgba(230,90,20,.4) 100%)');
  }
  reset() { super.reset(); game.flameLv = 0; }
}
