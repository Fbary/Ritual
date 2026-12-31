// Ritual — cosa vende il mercante (progression/merchant/). Un oggetto nuovo è una riga: modello, scheda e acquisto la leggono da qui.
// name, desc: la scheda · icon: disegno nella boccetta (ui/icons.js) · price: prezzo alla prima visita (poi MERCHANT_PRICE_STEP in più a visita)
// fixed: c'è sempre (se ok); gli altri riempiono a caso i pilastri rimasti · ok(): può essere in vendita, deciso all'arrivo
// full(), fullHint: non serve adesso, non si compra, e perché · give(p): comprato al pilastro p
import {game} from '../core/game.js';
import {P} from '../entities/Player.js';
import {POTIONS} from './potions.js';
export const SHOP = {
  heart: {name: 'Health Potion', desc: 'Restore one heart.', icon: 'health', price: 15, fixed: true, ok: () => true,   // si beve subito (non a cariche)
    full: () => game.hp >= game.maxHp, fullHint: 'Your hearts are full',
    give: p => { game.hp = Math.min(game.maxHp, game.hp + 1); game.hud.flyHeart({x: p.x, z: p.z}); }},
  shield: {name: 'Shield Oil', desc: 'Repairs one notch of your shield.', icon: 'oil', price: 10, fixed: true, ok: () => P.shieldHp > 0,   // solo con uno scudo addosso
    full: () => P.shieldHp >= P.shieldMax, fullHint: 'Your shield is full',
    give: () => P.gainShield(1)},
};
for (const [id, d] of Object.entries(POTIONS)) {   // pozioni a cariche (data/potions.js)
  SHOP[id] = {name: d.name, desc: d.desc, icon: id, price: d.price, ok: d.ok, full: () => false,
    give: p => { game.potions.add(id); game.potions.fly(id, p.x, p.hold.position.y, p.z); }};
}
export const FILLER = 'heart';   // riempie i pilastri quando le cose in vendita non bastano
