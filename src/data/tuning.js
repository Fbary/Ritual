// Ritual — parametri di gioco e degli archetipi
import {DEG} from '../core.js';

// ---------- stato di gioco ----------
export const BODY_R = 0.75;                 // raggio di collisione dei corpi
export const ATK_T = 0.34, ATK_CD = 0.6;    // player: durata fendente / tempo minimo tra due colpi
export const HIT_AT = 0.1;                  // istante del colpo (a metà fendente)
export const ATK_RANGE = 3.2, ATK_ARC = 60 * DEG, AIM_RANGE = 4.2, AIM_ARC = 80 * DEG;
export const KB = 16, LUNGE = 5, FRICTION = 3.6;
export const KB_PLAYER = 9, STUN_PLAYER = 0.18;   // impatto subito dal player (lieve)
// magnete: raggio attorno al player entro cui coin, cuori e scudi a terra vengono attirati
export const MAGNET_R = 1.8;                 // valore base (ridotto): in futuro potrà crescere
// Fighter
export const F_HP = 2, F_SPEED = 9.5, F_ACC = 9;
export const F_TRIGGER = 2.7;               // distanza a cui inizia il preavviso
export const F_WINDUP = 1.0;                // anticipation: spada dritta davanti (colpirlo ora = parry)
export const F_WINDUP_FAST = 0.3;           // ultimi istanti dell'anticipation: lampeggio rapido
export const PARRY_KB = 13;                 // spinta subita dal Fighter quando para (il colpo pesa anche se parato)
export const PARRY_STAGGER = 0.28;          // durata della scivolata all'indietro dopo la parata
export const PARRY_WINDOW = 2, PARRY_TO_DAZE = 2;   // 2 parate entro 2 secondi = stordito
export const F_DAZE = 2;                    // durata dello stordimento (completamente vulnerabile)
export const F_RECOVER = 0.45;              // recovery: spada ferma a terra dopo il fendente (scoperto)
export const ACTIVE_T = ATK_T * 0.6;        // finestra in cui la lama è "attiva": due lame attive si scontrano
export const KB_PARRY = 10, KB_CLASH = 11;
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
export const SHIELD_COLOR = 0xa889f5, SHIELD_WORN = new THREE.Color(0x625a78);
export const SHIELD_GUARD_ARC = 160 * DEG;    // scudo del player: para quasi tutto, scoperto solo un cono di 40° alle spalle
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
export const ARROW_DEFLECT = 3;               // moltiplicatore di velocità della freccia deviata
export const ARROW_HIT_R = 0.8;
export const DEFLECT_ARC = 75 * DEG;
export const DEFLECT_SWING = 0.4;             // quanto il verso dello swing piega il rimbalzo (0 = specchio puro)
export const ARROW_REFLECT_BACK = true;         // (prova) respinta: la freccia torna indietro al mittente, invertita di 180° qualunque sia l'angolo d'impatto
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
// Barcollamento sul bordo (player): invece di cadere subito, ondeggia sul ciglio per un attimo.
// Basta spingere lo stick verso l'interno per salvarsi; spingere verso il vuoto accelera la caduta;
// un colpo (anche parato) o una spinta mentre barcolla lo butta giù.
export const TEETER_T = 0.6;                  // finestra per salvarsi (s di gioco)
export const TEETER_OUT_RATE = 2.2;           // con lo stick verso il vuoto la finestra si consuma più in fretta
export const TEETER_MAX_V = 11;               // oltre questa velocità verso l'esterno si cade dritti (spinte forti)
export const TEETER_SAVE = 0.35;              // quanto lo stick deve puntare verso l'interno per salvarsi (prodotto scalare)
export const TEETER_BACK = 6;                 // spinta verso l'interno quando si recupera
export const TEETER_SHOVE = 0.2;              // un corpo che lo spinge oltre il punto di bilico di tanto lo butta giù
// Attacco secondario della spada: colpo d'elsa (tasto tenuto premuto). Passo in avanti, nessun danno, spinta forte.
export const HOLD_T = 0.18;                   // s reali: pressione più lunga di così = attacco secondario
export const BASH_T = 0.5;                    // durata complessiva (carica, scatto, posa d'impatto tenuta, rientro)
export const BASH_DASH_AT = 0.08;             // lo scatto parte dopo la carica
export const BASH_DASH_T = 0.16, BASH_DASH_V = 17;   // scatto: velocità tenuta per questo tempo (~2.7 m). Il player è il proiettile
export const BASH_RANGE = 1.95, BASH_ARC = 70 * DEG;  // contatto: chi entra davanti al corpo durante lo scatto viene travolto
export const BASH_KB = 26, BASH_STUN = 0.6;   // spinta e perdita di controllo del nemico spinto (anche giavellotto della lancia) (il fendente: KB 16, 0.45 s)
// Lancia. Affondo: stessi tempi, danno e regole del fendente, ma colpisce un rettangolo lungo e stretto davanti
// (oltre la portata della spada, ma bisogna mirare). Spazzata (tenuto): arco largo che spinge, e il player rincula.
export const SPEAR_RANGE = 5.0;               // lunghezza dell'affondo (spada: 3.2)
export const SPEAR_WIDTH = 0.9;               // mezza larghezza del rettangolo
export const SPEAR_AIM = 5.8;                 // mira assistita
export const SWEEP_T = 0.5;                   // durata della spazzata
export const SWEEP_HIT_AT = 0.07, SWEEP_HIT_END = 0.2;   // finestra in cui la spazzata travolge
export const SWEEP_RANGE = 3.6, SWEEP_ARC = 80 * DEG;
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
export const SHIELD_BACK_ARC = 70 * DEG;      // armi a due mani: lo scudo sta sulla schiena e para solo i colpi da dietro
// Furia (favor Wrath): moltiplicatori di portata e ampiezza del fendente (e di larghezza dell'affondo)
export const WRATH_RANGE = 1.4, WRATH_ARC = 1.3;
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
// favor Hammer (Hammer.lv, 0..5): area più grande · + scossa più avanti · scossa più grande · + seconda scossa · seconda scossa più grande
export const STOMP_WIDE = 1.25;               // livello 1: raggio della prima area (solo quella)
export const STOMP_WAVE_DELAY = 0.2, STOMP_WAVE_STEP = 3.8;   // ogni scossa arriva dopo 0.2 s, 3.8 m più avanti della precedente
export const STOMP_WAVE_R = 2.4, STOMP_WAVE_BIG_R = 3.2;      // raggio di una scossa; più grande ai livelli 3 (la prima) e 5 (la seconda), sempre sotto la prima area
// favor Spin (Hammer.spinLv, 0..3): giro più ampio · due giri di fila · tre giri di fila
export const HSPIN_WIDE = 1.2;                // livello 1: raggio del giro
export const STOMP_CRACK = 0.8;               // crepa a terra: raggio rispetto all'area (resta un attimo, poi sfuma)
// favor Infuse Flame (game.flameLv, 0..5) e stato Bruciato
// Infuse (fuoco, ghiaccio, tuono): ogni colpo del primario sbloccato è infuso; la probabilità sale ai livelli 2 e 4,
// l'intensità dell'elemento ai livelli 3 (più forte sul bersaglio) e 5 (arriva anche ai vicini)
export const INFUSE_CHANCE = [0, 0.15, 0.25, 0.25, 0.35, 0.35];   // probabilità di applicare lo stato a ogni colpo (anche parato), per livello
export const INFUSE_CD = 2.5;   // cooldown interno per nemico ed elemento dopo che lo stato scatta (s)
export const BURN_T = [3, 3, 3, 2, 2, 2];                   // s prima che la bruciatura esploda in un danno, per livello (dal 3: prima)
export const BURN_SPLASH_R = 3.5;                           // livello 5: l'esplosione fa un danno anche a chi è entro questo raggio
// favor Infuse Ice (game.iceLv, 0..5) e stato Freeze
export const CHILL_T = 6;                                   // Freeze: durata
export const CHILL_SPEED = [0.5, 0.5, 0.5, 0.35, 0.35, 0.35]; // Freeze: moltiplicatore del movimento, per livello (dal 3: più lento)
export const ICE_SPREAD_R = 3;                              // livello 5: chi muore in Freeze lo passa ai vicini entro questo raggio; chi muore nel blocco ci chiude i vicini
// Infuse Thunder: colpi infusi e probabilità come le altre infuse; stato Thunder e catena di Bolt
export const THUNDER_T = 6;                                    // durata dello stato
export const THUNDER_R = [12, 12, 12, 18, 18, 18];              // raggio di salto del Bolt (m), per livello (dal 3: +50%)
export const THUNDER_BOLTS = [2, 2, 2, 2, 2, 4];               // Bolt massimi per catena, per livello (al 5: il doppio)
export const THUNDER_STUN = 0.8;                               // durata della saetta: il bersaglio resta paralizzato (stun) per tutto il tempo

// progressione visiva delle infuse (fx/infuseFx.js): il livello del favor sceglie un gradino dell'effetto sui colpi
export const INFUSE_FX_STEP = [0, 0, 0, 1, 1, 2];   // livello 0..5 → gradino: 0 appena preso (livelli 1-2), 1 dal livello 3, 2 al livello 5
// per gradino, moltiplicatori dell'effetto (1 = gradino centrale, quello di riferimento). Chiavi comuni:
//   alpha: opacità della scia e delle particelle · tail: lunghezza della scia dietro il fronte · fade: durata della dissolvenza
//   count: quantità di particelle · size: dimensione delle particelle · life: durata delle particelle
// fuoco: rise (quanto salgono le fiamme) · gelo: crystals (numero di cristalli), crystalSize, shards (schegge quando si frantumano)
// tuono: arcs (archi che crepitano nella scia, oltre alle saette sul fronte), arcW (spessore delle saette), flicker (probabilità
//   che in un fotogramma le saette si affievoliscano: più alta all'inizio, più stabili e piene al massimo)
export const INFUSE_FX = {
  fire: [
    {alpha: 0.7, tail: 0.7, fade: 0.7, count: 0.45, size: 0.8, life: 0.8, rise: 0.75},
    {alpha: 1, tail: 1, fade: 1, count: 1, size: 1, life: 1, rise: 1},
    {alpha: 1.2, tail: 1.3, fade: 1.4, count: 1.7, size: 1.2, life: 1.2, rise: 1.25},
  ],
  frost: [
    {alpha: 0.7, tail: 0.7, fade: 0.7, count: 0.45, size: 0.8, life: 0.85, crystals: 0.5, crystalSize: 0.75, shards: 2},
    {alpha: 1, tail: 1, fade: 1, count: 1, size: 1, life: 1, crystals: 1, crystalSize: 1, shards: 4},
    {alpha: 1.2, tail: 1.3, fade: 1.4, count: 1.7, size: 1.2, life: 1.2, crystals: 1.5, crystalSize: 1.25, shards: 6},
  ],
  spark: [
    {alpha: 0.7, tail: 0.7, fade: 0.7, count: 0.45, size: 0.8, life: 0.85, arcs: 1, arcW: 0.7, flicker: 0.35},
    {alpha: 1, tail: 1, fade: 1, count: 1, size: 1, life: 1, arcs: 3, arcW: 1, flicker: 0.25},
    {alpha: 1.2, tail: 1.3, fade: 1.4, count: 1.7, size: 1.2, life: 1.2, arcs: 6, arcW: 1.3, flicker: 0.12},
  ],
};

// Mercante (progression/Merchant.js)
export const MERCHANT_DELAY = 1.5;            // s tra "Wave cleared" e l'arrivo
export const PED_DIST = 14, PED_RAD = 1.1;    // pilastri del negozio: distanza dal centro, raggio
export const PED_NEAR = 3.6;                  // entro questa distanza da un pilastro: camera stretta, scheda, si compra
export const MERCHANT_R = 7.5;                // lo spirito compare sul cerchio interno (anello inciso a 7.5), sulla diagonale più lontana dal player
export const BELL_OFF = 3.0;                  // la campana (si suona con un attacco per congedarlo) accanto allo spirito
export const BELL_GLOW_T = 20;                // s dopo i quali la campana brilla piano
export const MERCHANT_ZOOM = 1.55;            // camera larga sull'arena durante il negozio
export const MERCHANT_CAM_K = 1.3;            // rapidità (1/s) con cui la camera del negozio stringe e si allarga: bassa = morbida e lenta
export const BUY_T = 0.5;                     // s di pressione tenuta per comprare
export const MERCHANT_PRICE = {heart: 15, shield: 10, strength: 20, magnet: 20, elemental: 20};   // prezzi alla prima visita
export const MERCHANT_PRICE_STEP = 5;         // in più a ogni visita successiva

// Pozioni del mercante (progression/Potions.js): effetti a cariche, non a tempo (non si consumano in pausa, nelle scelte o nel negozio)
// Un attacco che colpisce almeno un nemico consuma una carica (tutti i nemici di quell'attacco ne godono); le scosse del martello,
// i colpi della raffica e il giavellotto contano come attacchi a parte. Comprando la stessa pozione le cariche si sommano.
export const STRENGTH_HITS = 20, STRENGTH_MULT = 2;     // Strength: i prossimi 20 attacchi a segno fanno il doppio del danno
export const ELEMENTAL_HITS = 20;                       // Elemental: i prossimi 20 attacchi a segno applicano gli elementi presi al 100%
export const MAGNET_WAVES = 3, MAGNET_POTION_MULT = 6;  // Magnet: per 3 ondate il loot si attira da 6 volte più lontano
export const LOOT_VACUUM_T = 2.5;                       // Magnet: a fine ondata per questi secondi tutto il loot a terra vola al player
export const POTION_LOW = {hits: 3, waves: 1};          // ultime cariche: la pillola nell'HUD si accende

// corsa del player (Player.animateWalk): pose da corsa a scatti, come uno sprite. Il cambio di posa segue la distanza percorsa
// (i piedi non pattinano; velocità e controllo non cambiano). La gamba avanti sale alta (ginocchio su), quella dietro spinge corta.
export const RUN_STRIDE = 4.25;               // m per ciclo (due passi): a velocità piena ~0.5 s
export const RUN_POSES = 6;                   // pose per ciclo: a velocità piena ~12 pose al secondo
export const RUN_FW = 1.05, RUN_BK = 0.6;     // rad: gamba avanti · gamba dietro
export const RUN_ARM = 1, RUN_LEAN = 0.34, RUN_BOB = 0.07;   // braccia che pompano · busto in avanti · rimbalzo
