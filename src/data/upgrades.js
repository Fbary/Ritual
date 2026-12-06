// Ritual — power-up permanenti: livelli massimi, costi, descrizione e effetto per livello
// value / stat: valore e testo mostrato nella scheda · apply: applica il livello al gioco
// raggio per livello: base senza upgrade, poi valori raddoppiati (livello 5 = 8.1 m)
import {game} from '../core/game.js';
import {heartSvg} from '../ui/icons.js';
import {MAGNET_R} from './tuning.js';
import {P} from '../entities/Player.js';
import {MAX_HP} from '../player-health.js';
const magnetR = lv => lv ? MAGNET_R * (1 + 0.25 * lv) * 2 : MAGNET_R;
export const UPGRADES = [
  {id: 'magnet', name: 'Magnet', max: 5, costs: [10, 20, 35, 55, 80],
   // magnete a U: corpo grigio, estremità rossa e blu
   icon: '<svg class="uicon" viewBox="0 0 32 32" aria-hidden="true"><path d="M5 3H13V16A3 3 0 0 0 19 16V3H27V16A11 11 0 0 1 5 16Z" fill="#6b7680"/><path d="M5 16A11 11 0 0 0 27 16H25A9 9 0 0 1 7 16Z" fill="#525c65"/><rect x="5" y="3" width="8" height="6" fill="#e0453b"/><rect x="19" y="3" width="8" height="6" fill="#2f8fe0"/><rect x="5" y="3" width="8" height="1.6" fill="#f07a70"/><rect x="19" y="3" width="8" height="1.6" fill="#6cb8f5"/></svg>',
   desc: 'Increases the range within which coins, hearts and shields on the ground are pulled towards you.',
   value: lv => magnetR(lv),
   apply: lv => P.stats.setBase('magnet', magnetR(lv)),
   stat: lv => `Range: ${magnetR(lv).toFixed(1)} m`},
  {id: 'health', name: 'Max Health', max: 3, costs: [30, 60, 100],
   icon: `<span class="uicon uiheart">${heartSvg}</span>`,
   desc: 'Adds one extra heart to your maximum health.',
   value: lv => MAX_HP + lv,
   apply: lv => { game.maxHp = MAX_HP + lv; },
   stat: lv => `Hearts: ${MAX_HP + lv}`},
];
