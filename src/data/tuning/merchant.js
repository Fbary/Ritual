// Ritual — parametri del mercante e delle sue pozioni (cosa vende e a quanto: data/shop.js)

export const MERCHANT_DELAY = 1.5;            // s tra "Wave cleared" e l'arrivo
export const PED_DIST = 14, PED_RAD = 1.1;    // pilastri del negozio: distanza dal centro, raggio
export const PED_NEAR = 3.6;                  // entro questa distanza da un pilastro: camera stretta, scheda, si compra
export const MERCHANT_R = 7.5;                // lo spirito compare sul cerchio interno (anello inciso a 7.5), sulla diagonale più lontana dal player
export const BELL_OFF = 3.0;                  // la campana (si suona con un attacco per congedarlo) accanto allo spirito
export const BELL_GLOW_T = 20;                // s dopo i quali la campana brilla piano
export const MERCHANT_ZOOM = 1.55;            // camera larga sull'arena durante il negozio
export const MERCHANT_CAM_K = 1.3;            // rapidità (1/s) con cui la camera del negozio stringe e si allarga: bassa = morbida e lenta
export const BUY_T = 0.5;                     // s di pressione tenuta per comprare
export const MERCHANT_PRICE_STEP = 5;         // prezzi (data/shop.js): in più a ogni visita successiva

// Pozioni del mercante (progression/Potions.js): effetti a cariche, non a tempo (non si consumano in pausa, nelle scelte o nel negozio)
// Un attacco che colpisce almeno un nemico consuma una carica (tutti i nemici di quell'attacco ne godono); le scosse del martello,
// i colpi della raffica e il giavellotto contano come attacchi a parte. Comprando la stessa pozione le cariche si sommano.
export const STRENGTH_HITS = 20, STRENGTH_MULT = 2;     // Strength: i prossimi 20 attacchi a segno fanno il doppio del danno
export const ELEMENTAL_HITS = 20;                       // Elemental: i prossimi 20 attacchi a segno applicano gli elementi presi al 100%
export const MAGNET_WAVES = 3, MAGNET_POTION_MULT = 6;  // Magnet: per 3 ondate il loot si attira da 6 volte più lontano
export const LOOT_VACUUM_T = 2.5;                       // Magnet: a fine ondata per questi secondi tutto il loot a terra vola al player
export const POTION_LOW = {hits: 3, waves: 1};          // ultime cariche: la pillola nell'HUD si accende
