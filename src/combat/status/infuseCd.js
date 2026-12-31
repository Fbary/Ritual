// Ritual — cooldown interno delle infusioni, per nemico e per elemento: dopo che uno stato scatta (esplosione del fuoco,
// Bolt del tuono, blocco di ghiaccio sciolto per il tempo) quell'elemento non si riapplica al nemico per INFUSE_CD secondi.
// L'applicazione si può ripetere a ogni colpo (senza effetto se lo stato è già attivo); il cooldown blocca solo la nuova
// applicazione dopo lo scatto. Solo i colpi infusi lo rispettano (combat/infusion.js); gli Storm dei favor no.
import {game} from '../../core/game.js';
import {INFUSE_CD} from '../../data/tuning/elements.js';
export function infuseCooldown(e, key) { (e.infCd || (e.infCd = {}))[key] = game.tAlive + INFUSE_CD; }
export function infuseReady(e, key) { return !e.infCd || !(game.tAlive < e.infCd[key]); }
