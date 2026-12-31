// Ritual — potenziamenti delle armi, ognuno visibile in partita (vedi weapons/).
// Sword: fendente e combo (5 livelli) · Pommel: colpo d'elsa (3 livelli) · Spear: affondo e combo della lancia (5 livelli) · Javelin: giavellotto della lancia (3 livelli) · Hammer: colpo a terra e scosse del martello (5 livelli) · Spin: giro del martello (3 livelli).
// Le schede escono finché sono potenziabili, se si impugna l'arma (def.weapon); mostrano nome e descrizione del prossimo livello.
import {WEAPON_LEVELS} from '../data/weaponLevels.js';
import {getWeapon, weaponDef} from '../data/weapons.js';
import {P} from '../entities/Player.js';
import {Favor} from './Favor.js';
class WeaponLevelFavor extends Favor {
  // la scheda mostra il prossimo livello (l'ultimo, se è al massimo): testi e valori stanno nella stessa riga di data/weaponLevels.js
  card() {
    const L = WEAPON_LEVELS[this.weapon][this.move].levels, {name, desc} = L[Math.min(this.level, L.length - 1)];
    return {...super.card(), name, desc, icon: weaponDef(this.weapon).icon};
  }
  apply() { getWeapon(this.weapon, P).setLevel(this.move, this.level); }   // move: la mossa che potenzia (data/favors.js)
  reset() { super.reset(); getWeapon(this.weapon, P).setLevel(this.move, 0); }
}
export class SwordFavor extends WeaponLevelFavor {}
export class PommelFavor extends WeaponLevelFavor {
  card() { const c = super.card(); c.icon = POMMEL_ICON; return c; }
}
export class SpearFavor extends WeaponLevelFavor {}
export class JavelinFavor extends WeaponLevelFavor {
  card() { const c = super.card(); c.icon = JAVELIN_ICON; return c; }
}
export class HammerFavor extends WeaponLevelFavor {
  card() { const c = super.card(); c.icon = STOMP_ICON; return c; }
}
export class SpinFavor extends WeaponLevelFavor {
  card() { const c = super.card(); c.icon = SPIN_ICON; return c; }
}
// icona del giro: martello visto dall'alto al centro, con un cerchio a freccia in senso orario
const SPIN_ICON = '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M32 8A24 24 0 1 1 10.5 21.5" fill="none" stroke="#dccbff" stroke-width="5" stroke-linecap="round"/>' +
  '<path d="M3 14l8 12 7-12z" fill="#dccbff"/>' +
  '<g transform="rotate(-30 32 32)"><rect x="30" y="22" width="4" height="26" rx="1" fill="#7a5230"/>' +
  '<rect x="21" y="14" width="22" height="11" rx="2" fill="#c9d3da"/><rect x="24" y="14" width="3.5" height="11" fill="#8a5cf0"/><rect x="36.5" y="14" width="3.5" height="11" fill="#8a5cf0"/></g></svg>';
// icona del colpo a terra: testa del martello che batte, con tre anelli d'urto in avanti
const STOMP_ICON = '<svg viewBox="0 0 64 64" aria-hidden="true"><g fill="none" stroke="#dccbff" stroke-width="3.5" stroke-linecap="round">' +
  '<ellipse cx="20" cy="54" rx="13" ry="4"/><ellipse cx="40" cy="54" rx="7" ry="2.5"/><ellipse cx="54" cy="54" rx="5" ry="2"/></g>' +
  '<rect x="18" y="8" width="5" height="28" rx="1" fill="#7a5230" transform="rotate(-25 20 36)"/>' +
  '<rect x="8" y="34" width="24" height="14" rx="2" fill="#c9d3da"/><rect x="11" y="34" width="4" height="14" fill="#8a5cf0"/><rect x="25" y="34" width="4" height="14" fill="#8a5cf0"/></svg>';
// icona del giavellotto: lancia d'energia che vola in diagonale con le linee di velocità
const JAVELIN_ICON = '<svg viewBox="0 0 64 64" aria-hidden="true"><g transform="rotate(-35 32 32)">' +
  '<path d="M4 25h14M2 32h18M4 39h14" stroke="#dccbff" stroke-width="4" stroke-linecap="round"/>' +
  '<rect x="22" y="29.5" width="30" height="5" rx="1.5" fill="#8a5cf0"/><rect x="24" y="31" width="27" height="2" fill="#dccbff"/>' +
  '<path d="M51 23l12 9-12 9z" fill="#8a5cf0"/></g></svg>';
// icona del colpo d'elsa: spada rovesciata con il pomolo in avanti e linee di spinta
const POMMEL_ICON = '<svg viewBox="0 0 64 64" aria-hidden="true"><g transform="rotate(-140 32 32) translate(32 32) scale(.8) translate(-32 -32)">' +
  '<path d="M27 46V9l5-7 5 7v37z" fill="#8a5cf0"/><path d="M31 9h2v35h-2z" fill="#6a3ed0"/>' +
  '<rect x="18" y="45" width="28" height="6" rx="2" fill="#d9a441"/><rect x="29" y="51" width="6" height="10" fill="#3a2a1e"/>' +
  '<circle cx="32" cy="62" r="5" fill="#d9a441"/></g><g stroke="#dccbff" stroke-width="3.5" stroke-linecap="round"><path d="M6 14l9 4M4 26h9M8 37l8-3"/></g></svg>';
