// Ritual — Infuse Flame (5 livelli): tutti i colpi del primario prendono fuoco e possono bruciare chi colpiscono (vedi combat/infusion.js).
// 1 20% · 2 30% · 3 la bruciatura esplode prima (2 s invece di 3) · 4 40% · 5 l'esplosione fa un danno anche ai vicini.
// Al massimo la scheda diventa Flame Storm: un cilindro di fuoco si allarga dal centro dell'arena e brucia tutti i nemici che tocca.
import {game} from '../core/game.js';
import {burn} from '../combat/status/Burning.js';
import {flameStorm} from '../fx/fire.js';
import {Favor} from './Favor.js';
const STEPS = [['Infuse Flame', 'Your strikes burn foes: 20% chance.'], ['Infuse Flame', 'Burn chance rises to 30%.'],
  ['Infuse Flame', 'Burns explode sooner.'], ['Infuse Flame', 'Burn chance rises to 40%.'],
  ['Infuse Flame', 'Burn explosions hit nearby foes.']];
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
