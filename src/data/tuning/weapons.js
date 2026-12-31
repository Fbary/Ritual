// Ritual — parametri delle armi e dei loro potenziamenti: spada, lancia, martello (i livelli in data/weaponLevels.js)
import {DEG} from '../../core.js';

// ---------- spada ----------
// Attacco secondario della spada: colpo d'elsa (tasto tenuto premuto). Passo in avanti, nessun danno, spinta forte.
export const BASH_T = 0.5;                    // durata complessiva (carica, scatto, posa d'impatto tenuta, rientro)
export const BASH_DASH_AT = 0.08;             // lo scatto parte dopo la carica
export const BASH_DASH_T = 0.16, BASH_DASH_V = 17;   // scatto: velocità tenuta per questo tempo (~2.7 m). Il player è il proiettile
export const BASH_RANGE = 1.95, BASH_ARC = 70 * DEG;  // contatto: chi entra davanti al corpo durante lo scatto viene travolto
export const BASH_KB = 26, BASH_STUN = 0.6;   // spinta e perdita di controllo del nemico spinto (anche giavellotto della lancia) (il fendente: KB 16, 0.45 s)
// spada potenziata (favor Sword): combo fino a tre colpi. I colpi concatenati saltano il cooldown, che vale solo alla fine della catena
export const COMBO_AT = 0.55;                 // frazione del colpo da cui si può concatenare il successivo (dopo l'impatto)
export const COMBO_GRACE = 0.16;              // s dopo la fine del colpo in cui un tocco concatena ancora
export const COMBO_KB = 0.55;                 // spinta dei colpi che hanno ancora un seguito (il nemico resta a portata)
export const WIDE_RANGE = 1.2, WIDE_ARC = 1.3; // colpo potenziato: portata e apertura dell'arco
export const BACK_T = 0.32, BACK_HIT_AT = 0.1; // rovescio (secondo colpo)
export const FIN_T = 0.36, FIN_HIT_AT = 0.11, FIN_CD = 0.85;   // chiusura (terzo colpo): affondo rapido e frontale, cooldown più lungo
export const FIN_RANGE = 1.4, FIN_W = 0.85, FIN_KB = 0.8, FIN_LUNGE = 8;   // area: rettangolo davanti lungo atkRange · FIN_RANGE (~4.5 m), mezza larghezza FIN_W (come l'affondo della lancia); spinta contenuta
export const FIN_BIG_RANGE = 1.15, FIN_BIG_KB = 0.9; // chiusura potenziata (livello 5): affondo più lungo
export const GALE_LEN = 7.5, GALE_T = 0.3, GALE_ARC = 20 * DEG, GALE_FORCE = 0.8;   // onda d'urto della chiusura al massimo: stretta, davanti all'affondo
// colpo d'elsa potenziato (favor Pommel, 3 livelli)
export const LONG_DASH = 1.5;                 // livello 1: scatto più lungo (durata × questo)
export const HEAVY_IMPACT = 1.6;              // livello 2: spinta all'impatto
export const GUARD_RANGE = 3.0, GUARD_ARC = 75 * DEG;   // livello 3: arco davanti durante lo scatto (travolge e respinge le frecce)
// Furia (favor Wrath): moltiplicatori di portata e ampiezza del fendente (e di larghezza dell'affondo)
export const WRATH_RANGE = 1.4, WRATH_ARC = 1.3;

// ---------- lancia ----------
// Lancia. Affondo: stessi tempi, danno e regole del fendente, ma colpisce un rettangolo lungo e stretto davanti
// (oltre la portata della spada, ma bisogna mirare). Spazzata (tenuto): arco largo che spinge, e il player rincula.
export const SPEAR_RANGE = 5.0;               // lunghezza dell'affondo (spada: 3.2)
export const SPEAR_WIDTH = 0.9;               // mezza larghezza del rettangolo
export const SPEAR_AIM = 5.8;                 // mira assistita
export const SWEEP_T = 0.5;                   // durata della spazzata
export const SWEEP_HIT_AT = 0.07, SWEEP_HIT_END = 0.2;   // finestra in cui la spazzata travolge
export const SWEEP_RANGE = 3.6, SWEEP_ARC = 80 * DEG;
// lancia potenziata (favor Spear, 5 livelli): affondo lungo, raffica, raffica lunga, giavellotto d'energia, giavellotto che trapassa
export const SPEAR_LONG = 1.3;                // livello 1: affondo più lungo
export const FLURRY_T = 0.46, FLURRY_LONG_T = 0.66;   // raffica (livello 3: più lunga)
export const FLURRY_JABS = 4, FLURRY_LONG_JABS = 6;   // colpi della raffica
export const FLURRY_RANGE = 5.4, FLURRY_ARC = 16 * DEG, FLURRY_KB = 0.2;   // arco molto stretto (più largo dell'affondo); spinge pochissimo
export const SPEAR_COMBO_KB = 0.3, FLURRY_STEP = 4;   // affondo con un seguito: spinta ridotta · la raffica avanza un poco
export const SWEEP_STRIKE_KB = 0.4, SWEEP_STRIKE_CD = 0.9;   // spazzata della combo (terzo colpo): spinta leggera (metà della chiusura della spada) · cooldown a fine combo
// giavellotto (secondario della lancia): solo spinta (Enemy.shove)
export const THROW_T = 0.55, THROW_AT = 0.21, THROW_CD = 0.9;   // giavellotto: durata, istante del lancio (dopo la carica sopra la spalla, che si deve leggere), cooldown
export const JAV_RECOIL_T = 0.22, JAV_RECOIL_V = 17.5;   // al lancio il player rincula all'indietro (scatto ~2.8 m che parte forte e si smorza, poi scivola: ~3.7 m in tutto), a ogni livello
export const JAV_SPEED = 46, JAV_R = 1.8, JAV_RANGE = 20;   // velocità (frecce: 11.7), raggio di contatto (mezzo spessore della linea che spinge), gittata (anche sopra il vuoto)
export const JAV_FORCE = 1, JAV_PIERCE_FORCE = 0.8;   // spinta del primo colpito (come il colpo d'elsa) e di quelli attraversati (livello 2)
export const JAV_STUN = 2;                    // livello 1: il primo colpito resta stordito (s)
export const JAV_BURST_R = 5, JAV_BURST_T = 0.3, JAV_BURST_FORCE = 1;   // livello 3: onda circolare a fine volo
export const JAV_ARROW_R = 2;                 // raggio entro cui respinge le frecce
export const JAV_HOME_ARC = 15 * DEG;         // mira assistita leggera: al lancio il player si gira verso il nemico entro questo angolo
export const FLURRY_TICK_EVERY = 2;           // la raffica fa danno un affondo sì e uno no: 4 affondi = 2 colpi, 6 = 3
// spazzata della combo al livello 5 del favor Spear: rinculo, ariete sulla schiena, onda
export const SWEEP_GALE_LEN = 6.5, SWEEP_GALE_T = 0.32, SWEEP_GALE_FORCE = 0.6;   // l'onda corre in avanti (spinta dimezzata come quella del colpo)
export const SWEEP_GALE_ARC = 35 * DEG;   // semiapertura dell'onda: frontale, più stretta dell'arco della spazzata

// ---------- martello ----------
// Martello (a due mani). Primario (tocco): colpo a terra. Carica sopra la testa e schianto davanti: area circolare
// decentrata in avanti, danno e regole come gli altri primari (si para), ma la spinta fortissima arriva anche se parato.
// Lento: va fatto al momento giusto. Niente frecce respinte, niente scontro di lame.
export const STOMP_T = 0.9;                   // durata (fendente: 0.34)
export const STOMP_HIT_AT = 0.38;             // impatto a terra
export const STOMP_CD = 1.05;                 // cooldown (fendente: 0.6)
export const STOMP_REACH = 3.1;               // centro dell'area, davanti al player
export const STOMP_R = 3.6;                   // raggio
export const STOMP_TURN = 3.2;                // rad/s: durante la carica lo stick può ancora girare il player (~70° in tutto)
export const STOMP_FORCE = 1.4;               // spinta se parato o sullo scudo: × quella del colpo d'elsa (26 → ~36)
export const STOMP_HIT_KB = 0.5;              // colpo a segno (danno): la spinta scende a questa frazione (~18)
export const HAMMER_AIM = 4.2;                // mira assistita
// Secondario (tenuto): giro a 360°, nessun danno (come colpo d'elsa e spazzata). Spinge via tutto attorno a ogni passaggio,
// respinge le frecce, ci si muove girando. Cooldown: quello dell'arma.
export const HAMMER_CD = 0.86;                // cooldown dopo il giro
export const HAMMER_R = 3.6;                  // raggio del giro (atkRange)
export const HSPIN_REV = 0.3;                 // s per giro (parte senza carica)
export const HSPIN_END = 0.22;                // recupero dopo l'ultimo giro
export const HSPIN_MOVE = 0.8;                // velocità di camminata concessa mentre gira
export const HSPIN_FORCE = 1;                 // spinta: × quella del colpo d'elsa
// favor Hammer (Hammer.lv, 0..5): area più grande · + scossa più avanti · scossa più grande · + seconda scossa · seconda scossa più grande
export const STOMP_WIDE = 1.25;               // livello 1: raggio della prima area (solo quella)
export const STOMP_WAVE_DELAY = 0.2, STOMP_WAVE_STEP = 3.8;   // ogni scossa arriva dopo 0.2 s, 3.8 m più avanti della precedente
export const STOMP_WAVE_R = 2.4, STOMP_WAVE_BIG_R = 3.2;      // raggio di una scossa; più grande ai livelli 3 (la prima) e 5 (la seconda), sempre sotto la prima area
// favor Spin (Hammer.spinLv, 0..3): giro più ampio · due giri di fila · tre giri di fila
export const HSPIN_WIDE = 1.2;                // livello 1: raggio del giro
export const STOMP_CRACK = 0.8;               // crepa a terra: raggio rispetto all'area (resta un attimo, poi sfuma)
