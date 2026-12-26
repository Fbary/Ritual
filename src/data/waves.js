// Ritual — ondate
// Le prime ondate sono fisse (WAVES, in ordine); poi ogni ondata pesca RANDOM_WAVE.size nemici a caso dal pool
// degli archetipi (data/archetypes.js), rispettando il tetto waveMax di ciascuno.
// spawns: archetipi in ordine di comparsa · delay: attesa tra due comparse (min, max, secondi)
export const WAVES = [
  {spawns: ['fighter', 'fighter', 'slime', 'sorcerer'], delay: [0.2, 0.6]},   // (prova) sorcerer subito
  {spawns: ['fighter', 'archer', 'archer', 'archer'], delay: [0.2, 0.6]},
  {spawns: ['archer', 'archer', 'knight'], delay: [0.2, 0.6]},
];
export const RANDOM_WAVE = {size: 5, delay: [0.2, 0.6]};
export const WAVE_PAUSE = 3;          // pausa tra un'ondata e la successiva
export const FIRST_WAVE_DELAY = 3;    // dopo la comparsa del player, qualche secondo prima della prima ondata
