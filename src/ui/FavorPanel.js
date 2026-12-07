// Ritual — schermata di scelta (arma al primo tocco del teschio, favor ai level up): sempre CHOICE_SLOTS schede.
// Gli slot senza contenuto restano vuoti e non si possono scegliere. onChoose(id) al tocco, senza conferma.
import {$, restartAnim} from '../core.js';
export const CHOICE_SLOTS = 3;
export class FavorPanel {
  constructor() {
    this.onChoose = () => {};
    this.el = $('favor'); this.cards = $('favcards'); this.title = $('favtitle'); this.sub = this.el.querySelector('.favsub');
    this.cards.addEventListener('click', ev => {
      const c = ev.target.closest('.fcard'); if (!c || c.disabled || this.el.hidden) return;
      this.onChoose(c.dataset.id);
    });
  }
  // cards: [{id, name, icon}]; kind: 'favor' | 'weapon' (stile della schermata)
  show({title, sub, cards, kind = 'favor'}) {
    this.title.textContent = title; this.sub.textContent = sub;
    const slots = cards.slice(0, CHOICE_SLOTS);
    while (slots.length < CHOICE_SLOTS) slots.push(null);
    this.cards.innerHTML = slots.map(c => c
      ? `<button class="fcard" type="button" data-id="${c.id}">${c.icon}<span class="fname">${c.name}</span></button>`
      : '<button class="fcard empty" type="button" disabled aria-hidden="true"></button>').join('');
    this.el.dataset.kind = kind;
    this.el.hidden = false; restartAnim(this.el, 'show');
  }
  hide() { this.el.hidden = true; }
}
