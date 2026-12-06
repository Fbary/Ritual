// Ritual — helper DOM e costanti di base

export const $ = id => document.getElementById(id);
// riavvia un'animazione CSS legata a una classe (toglie la classe, forza il reflow, la rimette)
export function restartAnim(el, cls) { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }
$('load').remove();

// ---------- costanti ----------
export const R = 20;             // raggio arena (più grande dello schermo, la camera segue)
export const EDGE = R + 0.15;    // oltre questo si cade
export const MAX_SPEED = 8.5;    // +30% rispetto a 6.5
export const ACC_K = 7.5;        // reattività in accelerazione (esponenziale): ~95% velocità in 0.4s
export const DEC_K = 10;         // frenata un filo più rapida dell'accelerazione
export const GRAV = 32;
export const VIEW_H = 21;        // altezza del mondo inquadrata (unità) ≈ 9 volte il personaggio
export const DEG = Math.PI / 180;
