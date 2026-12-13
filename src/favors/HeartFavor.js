// Ritual — Heart: un cuore massimo in più (pieno) per livello. Al massimo la scheda diventa Full Heal: cura tutti i cuori.
import {restartAnim} from '../core.js';
import {game} from '../core/game.js';
import {Favor} from './Favor.js';
export class HeartFavor extends Favor {
  card() { return this.maxed ? {...super.card(), name: 'Full Heal', desc: 'Restore all your hearts.'} : super.card(); }
  choose() {
    if (this.maxed) { game.hp = game.hpShown = game.maxHp; }                 // Full Heal
    else { this.level++; game.maxHp++; game.hp = Math.min(game.maxHp, game.hp + 1); game.hpShown = Math.min(game.hpShown + 1, game.hp); }
    game.hud.renderHearts();
    for (const h of game.hud.heartsEl.children) if (h.classList.contains('full')) restartAnim(h, 'gain');
    game.screenFx.flash('radial-gradient(ellipse at center,rgba(255,120,130,.12) 30%,rgba(232,48,58,.45) 100%)');
  }
}
