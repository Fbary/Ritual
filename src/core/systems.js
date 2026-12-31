// Ritual — registro dei sistemi: ogni effetto o sistema si registra da solo con il suo aggiornamento e la sua pulizia,
// così update.js, il reset della partita (game.js) e il loop in tempo reale (main.js) non li elencano a mano.
//   system({name, phase, order, update(dt), reset()})
// phase: quando gira l'aggiornamento
//   'fx'          ogni fotogramma di gioco, prima di stati e arma del player (particelle, pickup, scie, tempeste...)
//   'projectiles' dopo l'arma del player e prima dei nemici (frecce, sfere)
//   'post'        dopo pose e posizioni dei modelli (scie che seguono la lama di questo fotogramma)
//   'ui'          in tempo reale, fuori dai menu e dalla scelta dei favor (presagio del mercante, rune)
//   'realtime'    in tempo reale, sempre, anche durante fermo immagine e rallentatore (sangue della morte)
// order: ordine dentro la fase (più basso prima; senza order: 100). reset: a ogni nuova partita (game.js reset).
const list = [];
export function system(def) {
  if (list.some(s => s.name === def.name)) throw new Error('sistema già registrato: ' + def.name);
  list.push({order: 100, ...def});
  list.sort((a, b) => a.order - b.order);   // stabile: a parità di order resta l'ordine di registrazione
}
export function updateSystems(phase, dt) { for (const s of list) if (s.phase === phase && s.update) s.update(dt); }
export function resetSystems() { for (const s of list) if (s.reset) s.reset(); }
export const systemNames = () => list.map(s => s.phase + ':' + s.name);   // per i test
