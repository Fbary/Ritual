// Ritual — "impatto": tremolio della camera (shake), fermo immagine (hitstop) e rallentatore (slowmo)
// Lo stato resta in game (game.shake, game.hitstop, game.slowmo, game.slowScale: li leggono camera e loop);
// chi vuole dare impatto a un colpo passa da qui invece di scrivere i valori a mano.
import {game} from './game.js';
game.shake = 0; game.hitstop = 0; game.slowmo = 0; game.slowScale = 0.3;   // slowmo: secondi reali di rallentatore, a velocità slowScale
// almeno questo tremolio / fermo immagine (un valore più forte già in corso resta)
export function shake(v) { game.shake = Math.max(game.shake, v); }
export function hitstop(v) { game.hitstop = Math.max(game.hitstop, v); }
// colpo forte: fermo immagine e tremolio fissati a questi valori (sostituiscono quelli in corso)
export function setImpact(stop, sh) { game.hitstop = stop; game.shake = sh; }
export function slowmo(t, scale) { game.slowmo = t; game.slowScale = scale; }
export function decayShake(dt) { game.shake = Math.max(0, game.shake - dt); }
export function clearJuice() { game.shake = 0; game.hitstop = 0; game.slowmo = 0; }
