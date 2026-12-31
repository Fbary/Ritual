// Ritual — parametri dei nemici, un gruppo per archetipo (vita, carica del teschio e coin in data/archetypes.js)
import {DEG} from '../../core.js';

// Fighter
export const F_HP = 2, F_SPEED = 9.5, F_ACC = 9;
export const F_TRIGGER = 2.7;               // distanza a cui inizia il preavviso
export const F_WINDUP = 1.0;                // anticipation: spada dritta davanti (colpirlo ora = parry)
export const F_WINDUP_FAST = 0.3;           // ultimi istanti dell'anticipation: lampeggio rapido
export const F_DAZE = 2;                    // durata dello stordimento (completamente vulnerabile)
export const F_RECOVER = 0.45;              // recovery: spada ferma a terra dopo il fendente (scoperto)
export const F_CD = 3.0;                    // ricarica tra due attacchi
export const F_RETREAT = 1.2;               // quanto si allontana dopo l'attacco
export const F_ORBIT = 5;                   // distanza a cui gira attorno mentre ricarica
export const F_GONE = 2;

// Knight
export const K_HP = 3;                        // colpi sul corpo per ucciderlo
export const K_SHIELD_HP = 5;                 // colpi che lo scudo regge prima di rompersi
export const K_SPEED = 5.2, K_SPEED_BROKEN = 7;   // lento; senza scudo un po' più rapido
export const K_TURN_STEP = 0.5;               // con lo scudo si gira verso il player a scatti, ogni 0.5 s
export const K_TURN_SNAP = 0.22, K_TURN_FAST = 16, K_TURN_BROKEN = 9;   // durata e rapidità dello scatto; senza scudo gira come il Fighter
export const K_TRIGGER = 2.8, K_HOLD = 2.3;   // distanza d'attacco / distanza a cui si ferma mentre ricarica
export const K_WINDUP = 0.9, K_ATK_T = 0.42, K_RECOVER = 0.7, K_CD = 2.2;
export const K_GUARD_ARC = 90 * DEG;          // lo scudo copre tutto il davanti

// Archer
export const A_HP = 2, A_SPEED = 6.2;
export const A_NEAR = 8, A_FAR = 13;          // fascia di distanza che vuole mantenere dal player
export const A_RANGE = 19;                    // oltre questa distanza non tira
export const A_CD = [2.4, 4.5];               // attesa tra due tiri (min, max)
export const A_AIM = 1.2;                     // anticipation: arco alzato in mira
export const A_LOCK = 0.3;                    // negli ultimi istanti la mira si blocca (si può schivare)
export const A_LOOSE = 0.45;                  // dopo il tiro: abbassa l'arco
export const AIM_LEN = 12;                    // lunghezza della linea di mira a terra
export const ARROW_SPEED = 11.7;                 // volutamente lenta: si può colpire in volo
export const ARROW_HIT_R = 0.8;

// Sorcerer: ranged magico. Sempre in cast: prepara la sfera (SO_CAST), la scaglia, fa qualche passo per allontanarsi (SO_STEP_T), ricomincia.
// Lo scudo a bolla para il primo colpo: si dissolve e lui si teletrasporta lontano dal player; torna dopo SO_SHIELD_T
export const SO_HP = 1, SO_SPEED = 3.4;
export const SO_NEAR = 7, SO_FAR = 14;        // nei passi tra un lancio e l'altro: si allontana se più vicino di SO_NEAR, si avvicina oltre SO_FAR
export const SO_RANGE = 20;                   // oltre questa distanza non lancia (si avvicina)
export const SO_CAST = 1.6;                   // preparazione della sfera
export const SO_LOCK = 0.3;                   // negli ultimi istanti la mira si blocca
export const SO_LOOSE = 0.35;                 // dopo il lancio
export const SO_STEP_T = [0.7, 1.1];          // passi per riposizionarsi (min, max)
export const SO_SHIELD_T = 6;                 // s prima che lo scudo si riformi
export const SO_WARD = 0.3;                   // dopo la rottura della bolla: per 0.3 s niente lo tocca (né danno, né spinta, né stati)
export const SO_SHIELD_R = 1.7;               // raggio della bolla
export const SO_TP_DIST = [11, 16];           // distanza dal player del punto in cui si teletrasporta (min, max)
export const SO_TP_RECOVER = 0.6;             // dopo il teletrasporto, prima di tornare a lanciare
export const ORB_SPEED = 8.5, ORB_HIT_R = 1.05, ORB_DEFLECT = 2.4;   // sfera: velocità, raggio d'impatto, moltiplicatore se respinta

// Slime: si avvicina lento, in range si ferma e carica, poi salta addosso al player
export const S_TURN = 0.5;   // rotazione massima (rad) verso destra/sinistra rispetto alla camera
export const S_HP = 1, S_SPEED = 2.6, S_RANGE = 4.2, S_WINDUP = 1.5, S_JUMP_T = 0.32, S_JUMP_H = 1.6, S_JUMP_OVER = 1.2,
      S_JUMP_MAX = 6.5, S_HIT_R = 1.25, S_RECOVER = 0.7, S_CD = 1.2;
