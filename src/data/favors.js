// Ritual — God's Favor: le schede che si scelgono al level up
// id: collega la scheda alla sua classe (src/favors/) · rumble: vibrazione alla scelta · max: livelli (assente = evento)
// off: momentaneamente fuori dal pool (Wrath, da rifare con la nuova struttura) · fixed: scheda sempre presente (terzo slot) · weapon: potenziamento dell'arma, esce finché è potenziabile se la si impugna · desc: riga sotto il nome · le altre a caso
import {heartSvg} from '../ui/icons.js';
export const FAVORS = [
  {id: 'ice', name: 'Infuse Ice', max: 5, rumble: [20, 30, 40], icon: '<svg viewBox="0 0 64 64" aria-hidden="true"><g stroke="#3ea6e0" stroke-width="5" stroke-linecap="round" fill="none"><path d="M32 6v52M9.5 19l45 26M9.5 45l45-26"/><path d="M25 10l7 6 7-6M25 54l7-6 7 6M8 28l9-2-3-9M56 36l-9 2 3 9M8 36l9 2-3 9M56 28l-9-2 3-9" stroke-width="4"/></g><circle cx="32" cy="32" r="5" fill="#bfeaff"/></svg>'},
  {id: 'wrath', off: true, name: 'Wrath', desc: 'Fury: immortal, wider unblockable slashes.', rumble: [30, 30, 60], icon: '<svg viewBox="0 0 64 64" aria-hidden="true"><defs><radialGradient id="wg"><stop offset=".35" stop-color="#ff3a24" stop-opacity=".75"/><stop offset="1" stop-color="#ff3a24" stop-opacity="0"/></radialGradient></defs><circle cx="32" cy="32" r="31" fill="url(#wg)"/><g fill="#e8262c"><path d="M14 22l-6-4 3 8zM50 22l6-4-3 8zM20 10l-2-7 5 6zM44 10l2-7-5 6zM32 5l-2-5h4z"/><path d="M9 40l-6 3 7 1zM55 40l6 3-7 1z"/></g><path d="M32 11c-11 0-18 7-18 17 0 6 3 10 6 12v6h24v-6c3-2 6-6 6-12 0-10-7-17-18-17z" fill="#f3ead9"/><path d="M23 46v6h18v-6z" fill="#f3ead9"/><path d="M28 46v6M32 46v6M36 46v6" stroke="#8a2a20" stroke-width="2"/><path d="M20 28l9 1-1 7h-6zM44 28l-9 1 1 7h6z" fill="#3a0a0a"/><circle cx="25.5" cy="31.5" r="2.8" fill="#ff3a24"/><circle cx="38.5" cy="31.5" r="2.8" fill="#ff3a24"/><circle cx="25.5" cy="31.5" r="1.2" fill="#ffd27a"/><circle cx="38.5" cy="31.5" r="1.2" fill="#ffd27a"/><path d="M32 37l-2.5 4h5z" fill="#3a0a0a"/></svg>'},
  {id: 'flame', name: 'Infuse Flame', max: 5, rumble: [20, 30, 40], icon: '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M32 4c4 10 16 16 16 32a16 16 0 0 1-32 0c0-8 4-12 7-16 0 6 3 9 6 10-2-10 1-19 3-26z" fill="#e8401c"/><path d="M32 26c3 6 9 9 9 17a9 9 0 0 1-18 0c0-4 2-7 4-9 0 3 2 5 3 5-1-5 0-9 2-13z" fill="#ff9a2a"/><path d="M32 42c2 2 4 4 4 7a4 4 0 0 1-8 0c0-3 2-5 4-7z" fill="#ffe27a"/></svg>'},
  {id: 'sword', name: 'Sword', max: 5, weapon: 'sword', rumble: [25, 25, 40], icon: ''},   // icona dell'arma: la mette SwordFavor (data/weapons.js qui creerebbe un import circolare)
  {id: 'pommel', name: 'Pommel', max: 3, weapon: 'sword', rumble: [25, 25, 40], icon: ''},
  {id: 'spear', name: 'Spear', max: 5, weapon: 'spear', rumble: [25, 25, 40], icon: ''},
  {id: 'sweep', name: 'Sweep', max: 3, weapon: 'spear', rumble: [25, 25, 40], icon: ''},
  {id: 'hammer', name: 'Hammer', max: 5, weapon: 'hammer', rumble: [25, 25, 40], icon: ''},
  {id: 'stomp', name: 'Stomp', max: 3, weapon: 'hammer', rumble: [25, 25, 40], icon: ''},
  {id: 'heart', name: 'Heart', desc: '+1 max heart, already full.', max: 3, fixed: true, rumble: [20, 20, 30], icon: `<span class="ficon fheart">${heartSvg}</span>`},
];
