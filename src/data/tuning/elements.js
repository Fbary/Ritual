// Ritual — parametri degli elementi: infuse, stati (Bruciato, Freeze, Thunder), progressione visiva

// Infuse (fuoco, ghiaccio, tuono): ogni colpo del primario sbloccato è infuso; la probabilità sale ai livelli 2 e 4,
// l'intensità dell'elemento ai livelli 3 (più forte sul bersaglio) e 5 (arriva anche ai vicini)
export const INFUSE_CHANCE = [0, 0.15, 0.25, 0.25, 0.35, 0.35];   // probabilità di applicare lo stato a ogni colpo (anche parato), per livello
export const INFUSE_CD = 2.5;   // cooldown interno per nemico ed elemento dopo che lo stato scatta (s)

// favor Infuse Flame (livello del fuoco, combat/elements.js, 0..5) e stato Bruciato
export const BURN_T = [3, 3, 3, 2, 2, 2];                   // s prima che la bruciatura esploda in un danno, per livello (dal 3: prima)
export const BURN_SPLASH_R = 3.5;                           // livello 5: l'esplosione fa un danno anche a chi è entro questo raggio

// favor Infuse Ice (livello del gelo, combat/elements.js, 0..5) e stato Freeze
export const CHILL_T = 6;                                   // Freeze: durata
export const CHILL_SPEED = [0.5, 0.5, 0.5, 0.35, 0.35, 0.35]; // Freeze: moltiplicatore del movimento, per livello (dal 3: più lento)
export const ICE_SPREAD_R = 3;                              // livello 5: chi muore in Freeze lo passa ai vicini entro questo raggio; chi muore nel blocco ci chiude i vicini

// Infuse Thunder: colpi infusi e probabilità come le altre infuse; stato Thunder e catena di Bolt
export const THUNDER_T = 6;                                    // durata dello stato
export const THUNDER_R = [12, 12, 12, 18, 18, 18];              // raggio di salto del Bolt (m), per livello (dal 3: +50%)
export const THUNDER_BOLTS = [2, 2, 2, 2, 2, 4];               // Bolt massimi per catena, per livello (al 5: il doppio)
export const THUNDER_STUN = 0.8;                               // durata della saetta: il bersaglio resta paralizzato (stun) per tutto il tempo

// progressione visiva delle infuse (fx/infuseFx.js): il livello del favor sceglie un gradino dell'effetto sui colpi
export const INFUSE_FX_STEP = [0, 0, 0, 1, 1, 2];   // livello 0..5 → gradino: 0 appena preso (livelli 1-2), 1 dal livello 3, 2 al livello 5
// per gradino, moltiplicatori dell'effetto (1 = gradino centrale, quello di riferimento). Chiavi comuni:
//   alpha: opacità della scia e delle particelle · tail: lunghezza della scia dietro il fronte · fade: durata della dissolvenza
//   count: quantità di particelle · size: dimensione delle particelle · life: durata delle particelle
// fuoco: rise (quanto salgono le fiamme) · gelo: crystals (numero di cristalli), crystalSize, shards (schegge quando si frantumano)
// tuono: arcs (archi che crepitano nella scia, oltre alle saette sul fronte), arcW (spessore delle saette), flicker (probabilità
//   che in un fotogramma le saette si affievoliscano: più alta all'inizio, più stabili e piene al massimo)
export const INFUSE_FX = {
  fire: [
    {alpha: 0.7, tail: 0.7, fade: 0.7, count: 0.45, size: 0.8, life: 0.8, rise: 0.75},
    {alpha: 1, tail: 1, fade: 1, count: 1, size: 1, life: 1, rise: 1},
    {alpha: 1.2, tail: 1.3, fade: 1.4, count: 1.7, size: 1.2, life: 1.2, rise: 1.25},
  ],
  frost: [
    {alpha: 0.7, tail: 0.7, fade: 0.7, count: 0.45, size: 0.8, life: 0.85, crystals: 0.5, crystalSize: 0.75, shards: 2},
    {alpha: 1, tail: 1, fade: 1, count: 1, size: 1, life: 1, crystals: 1, crystalSize: 1, shards: 4},
    {alpha: 1.2, tail: 1.3, fade: 1.4, count: 1.7, size: 1.2, life: 1.2, crystals: 1.5, crystalSize: 1.25, shards: 6},
  ],
  spark: [
    {alpha: 0.7, tail: 0.7, fade: 0.7, count: 0.45, size: 0.8, life: 0.85, arcs: 1, arcW: 0.7, flicker: 0.35},
    {alpha: 1, tail: 1, fade: 1, count: 1, size: 1, life: 1, arcs: 3, arcW: 1, flicker: 0.25},
    {alpha: 1.2, tail: 1.3, fade: 1.4, count: 1.7, size: 1.2, life: 1.2, arcs: 6, arcW: 1.3, flicker: 0.12},
  ],
};
