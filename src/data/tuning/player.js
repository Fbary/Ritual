// Ritual — parametri del player: colpi subiti, scudo, barcollamento sul bordo, camminata (le armi in weapons.js)
import {DEG} from '../../core.js';

export const KB_PLAYER = 9, STUN_PLAYER = 0.18;   // impatto subito dal player (lieve)
// magnete: raggio attorno al player entro cui coin, cuori e scudi a terra vengono attirati
export const MAGNET_R = 1.8;                 // valore base (ridotto): in futuro potrà crescere
export const SHIELD_COLOR = 0xa889f5, SHIELD_WORN = new THREE.Color(0x625a78);
export const SHIELD_GUARD_ARC = 160 * DEG;    // scudo del player: para quasi tutto, scoperto solo un cono di 40° alle spalle

// Barcollamento sul bordo (player): invece di cadere subito, ondeggia sul ciglio per un attimo.
// Basta spingere lo stick verso l'interno per salvarsi; spingere verso il vuoto accelera la caduta;
// un colpo (anche parato) o una spinta mentre barcolla lo butta giù.
export const TEETER_T = 0.6;                  // finestra per salvarsi (s di gioco)
export const TEETER_OUT_RATE = 2.2;           // con lo stick verso il vuoto la finestra si consuma più in fretta
export const TEETER_MAX_V = 11;               // oltre questa velocità verso l'esterno si cade dritti (spinte forti)
export const TEETER_SAVE = 0.35;              // quanto lo stick deve puntare verso l'interno per salvarsi (prodotto scalare)
export const TEETER_BACK = 6;                 // spinta verso l'interno quando si recupera
export const TEETER_SHOVE = 0.2;              // un corpo che lo spinge oltre il punto di bilico di tanto lo butta giù

export const HOLD_T = 0.18;                   // s reali: pressione più lunga di così = attacco secondario
export const SHIELD_BACK_ARC = 70 * DEG;      // armi a due mani: lo scudo sta sulla schiena e para solo i colpi da dietro

// piega del ginocchio del player camminando (Player.animateWalk): la gamba che torna avanti piega il ginocchio fino a WALK_KNEE
// (rad, a metà del volo, ~72°); quella d'appoggio resta appena piegata (WALK_KNEE_BASE); WALK_KNEE_POW stringe la piega attorno al picco
export const WALK_KNEE = 1.25, WALK_KNEE_BASE = 0.08, WALK_KNEE_POW = 1.4;
export const INVULN = 0.8;               // invulnerabilità del player dopo un colpo subito (evita colpi doppi simultanei)
