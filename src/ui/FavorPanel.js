// Ritual — schermata di scelta (arma al primo tocco del teschio, favor ai level up): almeno CHOICE_SLOTS schede (di più solo nell offerta debug).
// Gli slot senza contenuto restano vuoti e non si possono scegliere. onChoose(id) al tocco, senza conferma.
import {$, restartAnim} from '../core.js';
export const CHOICE_SLOTS = 3;
// livelli: pieni quelli presi, pulsante il prossimo; al massimo tutti pieni e MAX. Senza max (evento) nessun pallino
function pips(c) {
  if (!c.max) return '';
  const done = c.level >= c.max;
  const dots = Array.from({length: c.max}, (_, i) => `<span class="pip${i < c.level ? ' on' : ''}${!done && i === c.level ? ' next' : ''}"></span>`).join('');
  return `<span class="fpips" aria-label="Level ${c.level} of ${c.max}">${dots}<span class="flv">${done ? 'MAX' : `Lv ${c.level + 1}`}</span></span>`;
}
export class FavorPanel {
  constructor() {
    this.onChoose = () => {};
    this.el = $('favor'); this.cards = $('favcards'); this.title = $('favtitle'); this.sub = this.el.querySelector('.favsub');
    this.cards.addEventListener('click', ev => {
      const c = ev.target.closest('.fcard'); if (!c || c.disabled || this.el.hidden) return;
      this.onChoose(c.dataset.id);
    });
  }
  // cards: [{id, name, icon, level?, max?}] (con max: pallini dei livelli, il prossimo evidenziato); kind: 'favor' | 'weapon' (stile della schermata)
  show({title, sub, cards, kind = 'favor'}) {
    this.title.textContent = title; this.sub.textContent = sub;
    const slots = cards.slice();   // offerta debug: può avere più di CHOICE_SLOTS schede
    while (slots.length < CHOICE_SLOTS) slots.push(null);
    this.cards.innerHTML = slots.map(c => c
      ? `<button class="fcard" type="button" data-id="${c.id}">${c.icon}<span class="fname">${c.name}</span>${c.desc ? `<span class="fdesc">${c.desc}</span>` : ''}${pips(c)}</button>`
      : '<button class="fcard empty" type="button" disabled aria-hidden="true"></button>').join('');
    this.el.dataset.kind = kind;
    this.el.hidden = false; restartAnim(this.el, 'show');
  }
  hide() { this.el.hidden = true; }
}
