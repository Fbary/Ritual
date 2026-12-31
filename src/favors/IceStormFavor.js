// Ritual — Infuse Ice (5 livelli): tutti i colpi del primario gelano chi colpiscono (vedi combat/infusion.js, stato Freeze in Chilled.js).
// 1 15% · 2 25% · 3 il Freeze rallenta di più (35% della velocità invece del 50%) · 4 35% · 5 chi muore in Freeze lo passa ai vicini, chi muore nel blocco ci chiude i vicini.
// Al massimo la scheda diventa Ice Storm: folata istantanea, tutti i nemici a terra chiusi nel ghiaccio nello stesso momento.
import {game} from '../core/game.js';
import {Frozen} from '../combat/status/Frozen.js';
import {enemies} from '../entities/enemies/registry.js';
import {Favor} from './Favor.js';
import {shake} from '../core/juice.js';
const STEPS = [['Infuse Ice', 'Your strikes chill foes: 15% chance. Chill twice to freeze.'], ['Infuse Ice', 'Chill chance rises to 25%.'],
  ['Infuse Ice', 'Chilled foes are slowed even more.'], ['Infuse Ice', 'Chill chance rises to 35%.'],
  ['Infuse Ice', 'Chilled foes pass the chill on when they die. Shattered ice freezes nearby foes.']];
export function iceStorm() {
  for (const e of enemies) if (e.active && e.st === 'ground') { e.statuses.remove('chill'); e.statuses.add(new Frozen()); }
  game.screenFx.flash('radial-gradient(ellipse at center,rgba(160,225,255,.35) 20%,rgba(90,190,255,.75) 100%)');
  game.screenFx.windPass();
  shake(0.25);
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
