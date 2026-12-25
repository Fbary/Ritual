// Ritual — Merchant: scheda di supporto (ruota con Heart e Shield). Chiama il mercante: il mondo entra subito nel suo presagio
// e lui arriva alla fine dell'ondata in corso (subito, se è già finita). Esce solo se le monete bastano per la cosa più economica
// in vendita, e mai mentre è già chiamato o presente.
import {game} from '../core/game.js';
import {Favor} from './Favor.js';
export class MerchantFavor extends Favor {
  get available() { return game.merchant.canCall; }
  card() {
    const now = !['spawning', 'fighting'].includes(game.waves.phase);
    return {...super.card(), desc: now ? 'He comes right away.' : 'He comes when this wave ends.'};
  }
  choose() {
    game.merchant.call();
    game.screenFx.flash('radial-gradient(ellipse at center,rgba(190,160,255,.1) 30%,rgba(110,60,200,.42) 100%)');
  }
}
