// Ritual — infusioni dei favor sui colpi della combo: fuoco (Infuse Flame, game.flameLv), gelo (Infuse Ice, game.iceLv) e tuono (Infuse Thunder, game.thunderLv).
// Dal livello 1 ogni colpo del primario sbloccato è infuso (tutta weapon.combo; martello: l'area e le scosse); il livello dice
// la probabilità di applicare lo stato a chi colpiscono (INFUSE_CHANCE) e, ai livelli 3 e 5, l'intensità dello stato (vedi i singoli stati).
// Il secondario non è infuso. Le infusioni si sommano (tiri separati).
// Il tiro avviene dopo il danno (enemyHit): un colpo prima scarica il Thunder che trova, poi può darne uno nuovo.
import {game} from '../core/game.js';
import '../core/events.js';
import {INFUSE_CHANCE} from '../data/tuning.js';
import {burn} from './status/Burning.js';
import {chill} from './status/Chilled.js';
import {charge} from './status/Thunder.js';
// key: tavolozza delle particelle (fx/fire.js) · lv: livello del favor · apply: lo stato
const ELEMENTS = [
  {key: 'fire', lv: () => game.flameLv || 0, apply: burn},
  {key: 'frost', lv: () => game.iceLv || 0, apply: chill},
  {key: 'spark', lv: () => game.thunderLv || 0, apply: charge},
];
// indice del colpo: quello della combo, o quello che la mossa dichiara (hitIdx: le scosse del colpo a terra del martello)
const comboIdx = a => { if (a && a.hitIdx != null) return a.hitIdx; const w = a && a.weapon; return w && w.combo ? w.combo.indexOf(a) : -1; };
const on = (el, a) => el.lv() > 0 && comboIdx(a) >= 0;
// la mossa è un colpo della combo infuso? (di base: fuoco)
export function infused(attack, key = 'fire') { return on(ELEMENTS.find(e => e.key === key), attack); }
// le infusioni attive sulla mossa, come tavolozze di fx/fire.js: es. ['fire'], ['frost', 'spark'] o []
export function infusions(attack) { return ELEMENTS.filter(el => on(el, attack)).map(el => el.key); }
// ogni colpo andato a segno di una mossa infusa: un tiro per elemento (resolveHit emette enemyHit)
game.events.on('enemyHit', hit => {
  for (const el of ELEMENTS) if (on(el, hit.src) && (hit.sure || Math.random() < INFUSE_CHANCE[el.lv()])) el.apply(hit.target);
});
