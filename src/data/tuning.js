// Ritual — parametri di gioco e degli archetipi
// (script classico: condivide lo scope globale con gli altri file di src/, caricati in ordine da index.html)

// ---------- stato di gioco ----------
const BODY_R = 0.75;                 // raggio di collisione dei corpi
const ATK_T = 0.34, ATK_CD = 0.6;    // player: durata fendente / tempo minimo tra due colpi
const HIT_AT = 0.1;                  // istante del colpo (a metà fendente)
const ATK_RANGE = 3.2, ATK_ARC = 60 * DEG, AIM_RANGE = 4.2, AIM_ARC = 80 * DEG;
const KB = 16, LUNGE = 5, FRICTION = 3.6;
const KB_PLAYER = 9, STUN_PLAYER = 0.18;   // impatto subito dal player (lieve)
// magnete: raggio attorno al player entro cui coin, cuori e scudi a terra vengono attirati
const MAGNET_R = 1.8;                 // valore base (ridotto): in futuro potrà crescere
// Fighter
const F_HP = 2, F_SPEED = 9.5, F_ACC = 9;
const F_TRIGGER = 2.7;               // distanza a cui inizia il preavviso
const F_WINDUP = 1.0;                // anticipation: spada dritta davanti (colpirlo ora = parry)
const F_WINDUP_FAST = 0.3;           // ultimi istanti dell'anticipation: lampeggio rapido
const PARRY_KB = 13;                 // spinta subita dal Fighter quando para (il colpo pesa anche se parato)
const PARRY_STAGGER = 0.28;          // durata della scivolata all'indietro dopo la parata
const PARRY_WINDOW = 2, PARRY_TO_DAZE = 2;   // 2 parate entro 2 secondi = stordito
const F_DAZE = 2;                    // durata dello stordimento (completamente vulnerabile)
const F_RECOVER = 0.45;              // recovery: spada ferma a terra dopo il fendente (scoperto)
const ACTIVE_T = ATK_T * 0.6;        // finestra in cui la lama è "attiva": due lame attive si scontrano
const KB_PARRY = 10, KB_CLASH = 11;
const F_CD = 3.0;                    // ricarica tra due attacchi
const F_RETREAT = 1.2;               // quanto si allontana dopo l'attacco
const F_ORBIT = 5;                   // distanza a cui gira attorno mentre ricarica
const F_GONE = 2;
// Knight
const K_HP = 3;                        // colpi sul corpo per ucciderlo
const K_SHIELD_HP = 5;                 // colpi che lo scudo regge prima di rompersi
const K_SPEED = 5.2, K_SPEED_BROKEN = 7;   // lento; senza scudo un po' più rapido
const K_TURN_STEP = 0.5;               // con lo scudo si gira verso il player a scatti, ogni 0.5 s
const K_TURN_SNAP = 0.22, K_TURN_FAST = 16, K_TURN_BROKEN = 9;   // durata e rapidità dello scatto; senza scudo gira come il Fighter
const K_TRIGGER = 2.8, K_HOLD = 2.3;   // distanza d'attacco / distanza a cui si ferma mentre ricarica
const K_WINDUP = 0.9, K_ATK_T = 0.42, K_RECOVER = 0.7, K_CD = 2.2;
const K_GUARD_ARC = 90 * DEG;          // lo scudo copre tutto il davanti
const SHIELD_COLOR = 0x6cbcf0, SHIELD_WORN = new THREE.Color(0x52697a);
const SHIELD_GUARD_ARC = 160 * DEG;    // scudo del player: para quasi tutto, scoperto solo un cono di 40° alle spalle
// Archer
const A_HP = 2, A_SPEED = 6.2;
const A_NEAR = 8, A_FAR = 13;          // fascia di distanza che vuole mantenere dal player
const A_RANGE = 19;                    // oltre questa distanza non tira
const A_CD = [2.4, 4.5];               // attesa tra due tiri (min, max)
const A_AIM = 1.2;                     // anticipation: arco alzato in mira
const A_LOCK = 0.3;                    // negli ultimi istanti la mira si blocca (si può schivare)
const A_LOOSE = 0.45;                  // dopo il tiro: abbassa l'arco
const AIM_LEN = 12;                    // lunghezza della linea di mira a terra
const ARROW_SPEED = 11.7;                 // volutamente lenta: si può colpire in volo
const ARROW_DEFLECT = 3;               // moltiplicatore di velocità della freccia deviata
const ARROW_HIT_R = 0.8;
const DEFLECT_ARC = 75 * DEG;
const DEFLECT_SWING = 0.4;             // quanto il verso dello swing piega il rimbalzo (0 = specchio puro)
// Slime: si avvicina lento, in range si ferma e carica, poi salta addosso al player
const S_TURN = 0.5;   // rotazione massima (rad) verso destra/sinistra rispetto alla camera
const S_HP = 1, S_SPEED = 2.6, S_RANGE = 4.2, S_WINDUP = 1.5, S_JUMP_T = 0.32, S_JUMP_H = 1.6, S_JUMP_OVER = 1.2,
      S_JUMP_MAX = 6.5, S_HIT_R = 1.25, S_RECOVER = 0.7, S_CD = 1.2;
