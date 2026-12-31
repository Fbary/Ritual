// Ritual — ondate
// Le prime ondate sono fisse (WAVES, in ordine); poi ogni ondata pesca a caso dal pool degli archetipi (data/archetypes.js),
// rispettando il tetto waveMax di ciascuno, e a ogni ondata ha un nemico in più (fino a RANDOM_WAVE.sizeCap).
// Un'ondata può avere molti nemici, ma in campo ce ne sono al massimo `max` insieme: gli altri arrivano come rinforzi
// (fulmine + spawn) quando ne muore qualcuno, sempre dentro la stessa ondata. L'ondata è superata quando sono morti tutti.
// spawns: archetipi in ordine di comparsa (il totale dell'ondata) · max: nemici in campo insieme
// delay: attesa tra due comparse della prima ondata d'urto (min, max, secondi) · reinforce: attesa prima di un rinforzo, da quando si libera un posto
export const WAVES = [
  {spawns: ['fighter', 'fighter', 'slime', 'fighter', 'slime'], max: 3, delay: [0.2, 0.6], reinforce: [0.8, 1.4]},
  {spawns: ['fighter', 'archer', 'archer', 'slime', 'fighter', 'archer'], max: 4, delay: [0.2, 0.6], reinforce: [0.8, 1.4]},
  {spawns: ['archer', 'sorcerer', 'fighter', 'fighter', 'knight', 'slime', 'archer'], max: 4, delay: [0.2, 0.6], reinforce: [0.8, 1.4]},
  {spawns: ['fighter', 'sorcerer', 'archer', 'fighter', 'knight', 'slime', 'sorcerer', 'archer'], max: 5, delay: [0.2, 0.6], reinforce: [0.7, 1.3]},
];
// ondate casuali (dalla WAVES.length + 1): size nemici alla prima, +grow a ogni ondata fino a sizeCap;
// in campo insieme: max, +1 ogni maxEvery ondate fino a maxCap
export const RANDOM_WAVE = {size: 9, grow: 1, sizeCap: 16, max: 5, maxEvery: 3, maxCap: 7, delay: [0.2, 0.6], reinforce: [0.7, 1.3]};
// ondate speciali (es. un boss): prendono il posto dell'ondata normale al numero at (o a ogni every ondate, dalla every-esima).
// Come le altre (spawns, max, delay, reinforce) più: id (nome, negli eventi waveStart / waveCleared) · banner (scritta d'inizio,
// di base 'Wave N') · intro (secondi prima della prima comparsa: spazio per un'entrata). Vuoto: il gioco va come sempre.
// es. {at: 10, id: 'warden', banner: 'The Warden', spawns: ['warden'], max: 1, delay: [0, 0], reinforce: [0, 0], intro: 2}
export const SPECIAL_WAVES = [];
export const WAVE_PAUSE = 3;          // pausa tra un'ondata e la successiva
export const FIRST_WAVE_DELAY = 3;    // dopo la comparsa del player, qualche secondo prima della prima ondata
