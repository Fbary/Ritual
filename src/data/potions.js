// Ritual — pozioni del mercante: effetti a cariche (vedi progression/Potions.js e le costanti in data/tuning/merchant.js)
// unit: cosa consuma le cariche ('hits': attacchi andati a segno · 'waves': ondate superate)
// price: prezzo dal mercante alla prima visita (data/shop.js)
// ok(): può essere in vendita adesso (Elemental solo se si ha almeno un elemento)
import {elementLevel} from '../combat/elements.js';
import {ELEMENTAL_HITS, MAGNET_POTION_MULT, MAGNET_WAVES, STRENGTH_HITS} from './tuning/merchant.js';
export const POTIONS = {
  strength: {name: 'Strength Potion', desc: `Your next ${STRENGTH_HITS} hits deal double damage.`, unit: 'hits', charges: STRENGTH_HITS, price: 20, ok: () => true},
  magnet: {name: 'Magnet Potion', desc: `For ${MAGNET_WAVES} waves, loot flies to you from ${MAGNET_POTION_MULT}× farther.`, unit: 'waves', charges: MAGNET_WAVES, price: 20, ok: () => true},
  elemental: {name: 'Elemental Potion', desc: `Your next ${ELEMENTAL_HITS} hits always apply your elements.`, unit: 'hits', charges: ELEMENTAL_HITS, price: 20,
    ok: () => elementLevel('fire') + elementLevel('frost') + elementLevel('spark') > 0},
};
