// Ritual — helper DOM e costanti di base
// (script classico: condivide lo scope globale con gli altri file di src/, caricati in ordine da index.html)

const $ = id => document.getElementById(id);
// riavvia un'animazione CSS legata a una classe (toglie la classe, forza il reflow, la rimette)
function restartAnim(el, cls) { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }
$('load').remove();

// ---------- costanti ----------
const R = 20;             // raggio arena (più grande dello schermo, la camera segue)
const EDGE = R + 0.15;    // oltre questo si cade
const MAX_SPEED = 8.5;    // +30% rispetto a 6.5
const ACC_K = 7.5;        // reattività in accelerazione (esponenziale): ~95% velocità in 0.4s
const DEC_K = 10;         // frenata un filo più rapida dell'accelerazione
const GRAV = 32;
const VIEW_H = 21;        // altezza del mondo inquadrata (unità) ≈ 9 volte il personaggio
const DEG = Math.PI / 180;
