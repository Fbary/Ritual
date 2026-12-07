// Ritual — armi che si scelgono al primo tocco del teschio
// id: chiave della scheda · name / icon: cosa mostra la scheda · make(owner): crea l'arma (una volta sola, poi si riusa)
// Per ora le schede selezionabili sono due spade: la seconda è il posto della lancia, che arriverà con la sua classe.
import {Sword} from '../weapons/Sword.js';
const swordIcon = '<svg viewBox="0 0 64 64" aria-hidden="true"><g transform="rotate(40 32 32) translate(32 32) scale(.86) translate(-32 -32)">' +
  '<path d="M27 46V9l5-7 5 7v37z" fill="#3db5ff"/><path d="M31 9h2v35h-2z" fill="#1f86d1"/><path d="M32 2l5 7h-2l-3-4z" fill="#bfe9ff"/>' +
  '<rect x="18" y="45" width="28" height="6" rx="2" fill="#d9a441"/><rect x="29" y="51" width="6" height="10" fill="#3a2a1e"/>' +
  '<circle cx="32" cy="62" r="3.6" fill="#d9a441"/></g></svg>';
export const WEAPON_CHOICES = [
  {id: 'sword', name: 'Sword', icon: swordIcon, make: owner => new Sword(owner)},
  {id: 'sword-b', name: 'Sword', icon: swordIcon, make: owner => new Sword(owner)},   // segnaposto: qui andrà la lancia
];
const made = {};
export function getWeapon(id, owner) {
  const def = WEAPON_CHOICES.find(w => w.id === id) || WEAPON_CHOICES[0];
  return made[def.id] || (made[def.id] = def.make(owner));
}
