// Ritual — cooldown interno delle infusioni, per nemico e per elemento: dopo che uno stato scatta (esplosione del fuoco,
// Bolt del tuono, fine del blocco di ghiaccio) quell'elemento non si riapplica al nemico per INFUSE_CD secondi.
// Solo i colpi infusi lo rispettano (combat/infusion.js); gli Storm dei favor no.
import {game} from '../../core/game.js';
import {INFUSE_CD} from '../../data/tuning.js';
export function infuseCooldown(e, key) { (e.infCd || (e.infCd = {}))[key] = game.tAlive + INFUSE_CD; }
export function infuseReady(e, key) { return !e.infCd || !(game.tAlive < e.infCd[key]); }
