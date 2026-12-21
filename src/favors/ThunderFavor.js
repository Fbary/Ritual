// Ritual — Infuse Thunder (5 livelli): i colpi della combo caricano chi colpiscono con lo stato Thunder (vedi combat/infusion.js,
// combat/status/Thunder.js): il danno successivo lo scarica in un Bolt verso il nemico più vicino.
// 1 primo colpo, 25% · 2 30% · 3 anche il secondo colpo, 40% · 4 50%, il Bolt salta fino a 5 m · 5 anche il terzo colpo, 60%.
// Lo Storm del tuono (la scheda al massimo) è da definire: per ora al massimo il favor non esce più.
import {game} from '../core/game.js';
import {Favor} from './Favor.js';
const STEPS = [['Infuse Thunder', 'Your first strike charges: 25% chance. Hit a charged foe to arc a bolt.'], ['Infuse Thunder', 'Charge chance rises to 30%.'],
  ['Infuse Thunder', 'Your second strike charges too. 40% charge chance.'], ['Infuse Thunder', 'Charge chance rises to 50%. Bolts leap farther.'],
  ['Infuse Thunder', 'Your third strike charges too. 60% charge chance.']];
export class ThunderFavor extends Favor {
  card() { const s = STEPS[Math.min(this.level, STEPS.length - 1)]; return {...super.card(), name: s[0], desc: s[1]}; }
  choose() {
    if (this.maxed) return;
    this.level++; game.thunderLv = this.level;
    game.screenFx.flash('radial-gradient(ellipse at center,rgba(255,250,200,.12) 30%,rgba(240,220,90,.4) 100%)');
  }
  reset() { super.reset(); game.thunderLv = 0; }
}
