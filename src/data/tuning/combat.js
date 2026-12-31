// Ritual — parametri dei colpi condivisi: corpi, fendente base (lo usano anche Fighter e Knight), parata, frecce respinte
import {DEG} from '../../core.js';

export const BODY_R = 0.75;                 // raggio di collisione dei corpi
export const ATK_T = 0.34, ATK_CD = 0.6;    // player: durata fendente / tempo minimo tra due colpi
export const HIT_AT = 0.1;                  // istante del colpo (a metà fendente)
export const ATK_RANGE = 3.2, ATK_ARC = 60 * DEG, AIM_RANGE = 4.2, AIM_ARC = 80 * DEG;
export const KB = 16, LUNGE = 5, FRICTION = 3.6;
export const HURT_STUN = 0.45;   // stordimento di un nemico colpito (di base: l'archetipo può avere il suo, arch.stun)
export const PARRY_KB = 13;                 // spinta subita dal Fighter quando para (il colpo pesa anche se parato)
export const PARRY_STAGGER = 0.28;          // durata della scivolata all'indietro dopo la parata
export const PARRY_WINDOW = 2, PARRY_TO_DAZE = 2;   // 2 parate entro 2 secondi = stordito
export const ACTIVE_T = ATK_T * 0.6;        // finestra in cui la lama è "attiva": due lame attive si scontrano
export const KB_CLASH = 11;
export const ARROW_DEFLECT = 3;               // moltiplicatore di velocità della freccia deviata
export const DEFLECT_ARC = 75 * DEG;
export const DEFLECT_SWING = 0.4;             // quanto il verso dello swing piega il rimbalzo (0 = specchio puro)
export const ARROW_REFLECT_BACK = true;         // (prova) respinta: la freccia torna indietro al mittente, invertita di 180° qualunque sia l'angolo d'impatto
