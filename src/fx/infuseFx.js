// Ritual — progressione visiva delle infuse: l'effetto sui colpi (scia, particelle, cristalli, saette) cresce col livello del favor.
// Il livello sceglie un gradino (INFUSE_FX_STEP: appena preso, livello 3, livello 5) e il gradino una riga di moltiplicatori
// (INFUSE_FX in data/tuning.js); gli effetti li leggono con infuseFx(elemento) quando partono. Per ritoccare la progressione
// basta la tabella: un gradino in più è una riga in più, una chiave nuova si legge con infuseFx(pal).chiave ?? 1.
import {INFUSE_FX, INFUSE_FX_STEP} from '../data/tuning.js';
import {elementLevel} from '../combat/elements.js';

const LV = {fire: () => elementLevel('fire'), frost: () => elementLevel('frost'), spark: () => elementLevel('spark')};
const MID = Math.floor(INFUSE_FX_STEP[INFUSE_FX_STEP.length - 1] / 2);   // gradino di riferimento (senza livello: es. effetti dei test)
// gradino attuale dell'elemento (0, 1, 2)
export function fxStep(pal) {
  const lv = LV[pal] ? LV[pal]() : 0;
  return lv > 0 ? INFUSE_FX_STEP[Math.min(lv, INFUSE_FX_STEP.length - 1)] : MID;
}
// i moltiplicatori dell'elemento al gradino attuale
export const infuseFx = pal => INFUSE_FX[pal][fxStep(pal)];
// quante particelle su n con il moltiplicatore k (la parte frazionaria a caso: in media n · k)
export const scaled = (n, k) => { const v = n * k, f = Math.floor(v); return f + (Math.random() < v - f ? 1 : 0); };
