// Ritual — registro centrale del gioco
// Ogni sistema si registra qui al momento dell'avvio (vedi main.js): game.input, game.ui, game.wallet, ...
// Gli altri sistemi lo raggiungono da qui, senza dipendere dall'ordine di caricamento dei file.
const game = {};
