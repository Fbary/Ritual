// Ritual — potenziamenti delle armi, ognuno visibile in partita (vedi weapons/).
// Sword: fendente e combo (5 livelli) · Pommel: colpo d'elsa (3 livelli) · Spear: affondo e combo della lancia (5 livelli).
// Le schede escono finché sono potenziabili, se si impugna l'arma (def.weapon); mostrano nome e descrizione del prossimo livello.
import {getWeapon, weaponDef} from '../data/weapons.js';
import {P} from '../entities/Player.js';
import {Favor} from './Favor.js';
class WeaponLevelFavor extends Favor {
  card() { const s = this.steps[Math.min(this.level, this.steps.length - 1)]; return {...super.card(), name: s[0], desc: s[1], icon: weaponDef(this.weapon).icon}; }
  apply() { getWeapon(this.weapon, P)[this.field] = this.level; }
  reset() { super.reset(); getWeapon(this.weapon, P)[this.field] = 0; }
}
export class SwordFavor extends WeaponLevelFavor {
  get field() { return 'lv'; }
  get steps() {
    return [['Wide Slash', 'Your slash reaches farther and wider.'], ['Backhand', 'Tap again: a return slash.'],
            ['Wide Backhand', 'The return slash grows wider.'], ['Finisher', 'Third tap: an overhead blow that sends foes flying.'],
            ['Gale Finisher', 'The finisher unleashes a forward shockwave.']];
  }
}
export class PommelFavor extends WeaponLevelFavor {
  get field() { return 'bashLv'; }
  get steps() {
    return [['Long Dash', 'Hold: the pommel dash travels farther.'], ['Heavy Impact', 'Hold: foes hit by the dash fly farther.'],
            ['Guard Arc', 'Hold: a wide front arc that reflects arrows.']];
  }
  card() { const c = super.card(); c.icon = POMMEL_ICON; return c; }
}
export class SpearFavor extends WeaponLevelFavor {
  get field() { return 'lv'; }
  get steps() {
    return [['Long Thrust', 'Your thrust reaches farther.'], ['Flurry', 'Tap again: a burst of rapid jabs.'],
            ['Long Flurry', 'The flurry lasts longer.'], ['Javelin', 'Third tap: hurl a spear of energy.'],
            ['Piercing Javelin', 'The javelin pierces through enemies.']];
  }
}
// icona del colpo d'elsa: spada rovesciata con il pomolo in avanti e linee di spinta
const POMMEL_ICON = '<svg viewBox="0 0 64 64" aria-hidden="true"><g transform="rotate(-140 32 32) translate(32 32) scale(.8) translate(-32 -32)">' +
  '<path d="M27 46V9l5-7 5 7v37z" fill="#3db5ff"/><path d="M31 9h2v35h-2z" fill="#1f86d1"/>' +
  '<rect x="18" y="45" width="28" height="6" rx="2" fill="#d9a441"/><rect x="29" y="51" width="6" height="10" fill="#3a2a1e"/>' +
  '<circle cx="32" cy="62" r="5" fill="#d9a441"/></g><g stroke="#bfe9ff" stroke-width="3.5" stroke-linecap="round"><path d="M6 14l9 4M4 26h9M8 37l8-3"/></g></svg>';
