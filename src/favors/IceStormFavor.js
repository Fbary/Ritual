// Ritual — Infuse Ice (5 livelli): i colpi della combo gelano chi colpiscono (vedi combat/infusion.js, stato Freeze in Chilled.js).
// 1 primo colpo, 25% · 2 30% · 3 anche il secondo colpo, 40% · 4 50% · 5 anche il terzo colpo, 60%.
// Al massimo la scheda diventa Ice Storm: folata istantanea, tutti i nemici a terra chiusi nel ghiaccio nello stesso momento.
import {game} from '../core/game.js';
import {Frozen} from '../combat/status/Frozen.js';
import {enemies} from '../entities/enemies/registry.js';
import {Favor} from './Favor.js';
const STEPS = [['Infuse Ice', 'Your first strike chills: 25% chance to slow, twice to freeze.'], ['Infuse Ice', 'Chill chance rises to 30%.'],
  ['Infuse Ice', 'Your second strike chills too. 40% chill chance.'], ['Infuse Ice', 'Chill chance rises to 50%.'],
  ['Infuse Ice', 'Your third strike chills too. 60% chill chance.']];
export function iceStorm() {
  for (const e of enemies) if (e.active && e.st === 'ground') { e.statuses.remove('chill'); e.statuses.add(new Frozen()); }
  game.screenFx.flash('radial-gradient(ellipse at center,rgba(160,225,255,.35) 20%,rgba(90,190,255,.75) 100%)');
  game.screenFx.windPass();
  game.shake = Math.max(game.shake, 0.25);
}
export class IceFavor extends Favor {
  get maxedCard() { return true; }
  card() {
    if (this.maxed) return {...super.card(), name: 'Ice Storm', desc: 'Freeze every enemy in the arena.'};
    const s = STEPS[this.level]; return {...super.card(), name: s[0], desc: s[1]};
  }
  choose() {
    if (this.maxed) { iceStorm(); return; }   // Ice Storm
    this.level++; game.iceLv = this.level;
    game.screenFx.flash('radial-gradient(ellipse at center,rgba(160,225,255,.12) 30%,rgba(90,190,255,.4) 100%)');
  }
  reset() { super.reset(); game.iceLv = 0; }
}
