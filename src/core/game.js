// Ritual — registro centrale del gioco
// - i sistemi, creati all'avvio in main.js: game.input, game.hud, game.menu, game.favors, game.waves, game.upgrades, ...
// - lo stato condiviso che più moduli modificano: game.state ('menu' | 'play' | 'fall' | 'over'), game.hp, game.coins,
//   game.shake, game.hitstop, game.slowmo, ... (ogni valore è inizializzato nel modulo che lo possiede)
export const game = {};
