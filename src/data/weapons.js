// Ritual — armi che si scelgono al primo tocco del teschio
// id: chiave della scheda · name / icon: cosa mostra la scheda · button: icona del pulsante d'attacco
// make(owner): crea l'arma (una volta sola, poi si riusa)
import {Spear} from '../weapons/Spear.js';
import {Sword} from '../weapons/Sword.js';
const swordIcon = '<svg viewBox="0 0 64 64" aria-hidden="true"><g transform="rotate(40 32 32) translate(32 32) scale(.86) translate(-32 -32)">' +
  '<path d="M27 46V9l5-7 5 7v37z" fill="#3db5ff"/><path d="M31 9h2v35h-2z" fill="#1f86d1"/><path d="M32 2l5 7h-2l-3-4z" fill="#bfe9ff"/>' +
  '<rect x="18" y="45" width="28" height="6" rx="2" fill="#d9a441"/><rect x="29" y="51" width="6" height="10" fill="#3a2a1e"/>' +
  '<circle cx="32" cy="62" r="3.6" fill="#d9a441"/></g></svg>';
const spearIcon = '<svg viewBox="0 0 64 64" aria-hidden="true"><g transform="rotate(40 32 32)">' +
  '<rect x="30" y="16" width="4" height="46" rx="1" fill="#7a5230"/><rect x="28.5" y="58" width="7" height="5" rx="1" fill="#d9a441"/>' +
  '<rect x="28" y="15" width="8" height="4" rx="1" fill="#d9a441"/><rect x="29" y="34" width="6" height="7" fill="#d9a441"/>' +
  '<path d="M32 0l6 13-6 3-6-3z" fill="#3db5ff"/><path d="M32 0l2 14-2 2z" fill="#bfe9ff"/><rect x="24" y="12" width="16" height="3" rx="1" fill="#1f86d1"/></g></svg>';
const btn = paths => '<svg viewBox="0 0 48 48" fill="none" stroke="#fff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round">' + paths + '</svg>';
const swordBtn = btn('<path d="M38 6l4 0 0 4-20 20-4-4z"/><path d="M14 26l8 8"/><path d="M17 31l-7 7"/><path d="M8 36l4 4"/>');
const spearBtn = btn('<path d="M8 40L30 18"/><path d="M30 18l2-9 9-2-2 9z"/><path d="M25 15l8 8"/>');
export const WEAPON_CHOICES = [
  {id: 'sword', name: 'Sword', icon: swordIcon, button: swordBtn, make: owner => new Sword(owner)},
  {id: 'spear', name: 'Spear', icon: spearIcon, button: spearBtn, make: owner => new Spear(owner)},
];
const made = {};
export const weaponDef = id => WEAPON_CHOICES.find(w => w.id === id) || WEAPON_CHOICES[0];
// pulsante d'attacco e suggerimento con l'arma impugnata
export function showWeaponUI(id) {
  const def = weaponDef(id), atk = document.getElementById('atk'), hint = document.getElementById('hint');
  if (atk) { atk.innerHTML = def.button; atk.setAttribute('aria-label', def.name + ' attack'); }
  if (hint) hint.textContent = 'Left: drag to move · Right: ' + def.name.toLowerCase();
}
export function getWeapon(id, owner) {
  const def = weaponDef(id);
  return made[def.id] || (made[def.id] = def.make(owner));
}
