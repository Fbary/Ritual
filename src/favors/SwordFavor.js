// Ritual — Sword: potenziamento della spada in 5 livelli, ognuno visibile in partita (vedi weapons/Sword.js).
// La scheda esce nello slot dell'arma solo se si impugna la spada; mostra il nome del prossimo livello.
import {getWeapon, weaponDef} from '../data/weapons.js';
import {P} from '../entities/Player.js';
import {Favor} from './Favor.js';
const NAMES = ['Wide Slash', 'Backhand', 'Wide Backhand', 'Finisher', 'Gale Finisher'];
export class SwordFavor extends Favor {
  card() { return {...super.card(), name: NAMES[Math.min(this.level, NAMES.length - 1)], icon: weaponDef('sword').icon}; }
  apply() { getWeapon('sword', P).lv = this.level; }
  reset() { super.reset(); getWeapon('sword', P).lv = 0; }
}
