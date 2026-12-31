// Ritual — infusioni dei favor sui colpi della combo: fuoco (Infuse Flame), gelo (Infuse Ice) e tuono (Infuse Thunder):
// il livello di ognuno è quello del suo favor (combat/elements.js).
// Dal livello 1 ogni colpo del primario sbloccato è infuso (tutta weapon.combo; martello: l'area e le scosse); il livello dice
// la probabilità di applicare lo stato a chi colpiscono (INFUSE_CHANCE) e, ai livelli 3 e 5, l'intensità dello stato (vedi i singoli stati).
// Il secondario non è infuso. Le infusioni si sommano (tiri separati).
// Il tiro si fa per colpo, non per colpo a segno (enemyStrike): anche se lo parano scudo o spada (non la bolla del Sorcerer).
// A segno, il tiro avviene dopo il danno: il colpo scarica prima il Thunder che trova. Dopo che uno stato scatta (esplosione,
// Bolt, blocco di ghiaccio sciolto per il tempo) l'elemento non si riapplica a quel nemico per INFUSE_CD secondi (status/infuseCd.js).
import {game} from '../core/game.js';
import '../core/events.js';
import {INFUSE_CHANCE} from '../data/tuning/elements.js';
import {burn} from './status/Burning.js';
import {chill} from './status/Chilled.js';
import {charge} from './status/Thunder.js';
import {infuseReady} from './status/infuseCd.js';
import {elementLevel} from './elements.js';
// key: tavolozza delle particelle (fx/fire.js) · lv: livello del favor · apply: lo stato
const ELEMENTS = [
  {key: 'fire', lv: () => elementLevel('fire'), apply: burn},
  {key: 'frost', lv: () => elementLevel('frost'), apply: chill},
  {key: 'spark', lv: () => elementLevel('spark'), apply: charge},
];
// indice del colpo: quello della combo, o quello che la mossa dichiara (hitIdx: le scosse del colpo a terra del martello)
const comboIdx = a => { if (a && a.hitIdx != null) return a.hitIdx; const w = a && a.weapon; return w && w.combo ? w.combo.indexOf(a) : -1; };
const on = (el, a) => el.lv() > 0 && comboIdx(a) >= 0;
// la mossa è un colpo della combo infuso? (di base: fuoco)
export function infused(attack, key = 'fire') { return on(ELEMENTS.find(e => e.key === key), attack); }
// le infusioni attive sulla mossa, come tavolozze di fx/fire.js: es. ['fire'], ['frost', 'spark'] o []
export function infusions(attack) { return ELEMENTS.filter(el => on(el, attack)).map(el => el.key); }
// ogni colpo di una mossa infusa, a segno o parato: un tiro per elemento (resolveHit emette enemyStrike)
game.events.on('enemyStrike', hit => {
  for (const el of ELEMENTS) if (on(el, hit.src) && infuseReady(hit.target, el.key) && (hit.sure || Math.random() < INFUSE_CHANCE[el.lv()])) el.apply(hit.target);
});
