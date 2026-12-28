// Ritual — schermata di scelta (arma al primo tocco del teschio, favor ai level up): sempre CHOICE_SLOTS schede.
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
// fascia in cima alle schede arma: mossa primaria (tocco) o secondaria (tenuto)
const TAP_SVG = '<svg class="gi" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="11" r="4" fill="currentColor"/><path d="M10 2v3M3.5 5.5l2 2M16.5 5.5l-2 2" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
const HOLD_SVG = '<svg class="gi" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="3.6" fill="currentColor"/><circle cx="10" cy="10" r="7.5" fill="none" stroke="currentColor" stroke-opacity=".35" stroke-width="2"/><path d="M10 2.5A7.5 7.5 0 1 1 3 12.6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>';
// stellina della secondaria: lo stesso lampo a quattro punte che compare all'impugnatura quando la mossa parte (fx/secondaryFlare.js),
// la grammatica della mossa tenuta su ogni arma. Raggi più spessi del lampo in gioco: si legge anche a 16 px
const FLARE_SVG = '<svg class="gi flare" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="7" fill="#8a5cf0" fill-opacity=".45"/><circle cx="10" cy="10" r="4" fill="#dccbff" fill-opacity=".8"/><path d="M10 .8 11.7 8.3 19.2 10 11.7 11.7 10 19.2 8.3 11.7 .8 10 8.3 8.3Z" fill="#fff"/></svg>';
const BAND = {primary: `${TAP_SVG}Primary · Tap`, secondary: `${HOLD_SVG}Secondary · Hold${FLARE_SVG}`};
const band = c => c.move ? `<span class="fband">${BAND[c.move]}</span>` : '';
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
    const slots = cards.slice(0, CHOICE_SLOTS);
    while (slots.length < CHOICE_SLOTS) slots.push(null);
    this.cards.innerHTML = slots.map(c => c
      ? `<button class="fcard${c.move ? ' ' + c.move : ''}" type="button" data-id="${c.id}">${band(c)}${c.icon}<span class="fname">${c.name}</span>${c.desc ? `<span class="fdesc">${c.desc}</span>` : ''}${pips(c)}</button>`
      : '<button class="fcard empty" type="button" disabled aria-hidden="true"></button>').join('');
    this.el.dataset.kind = kind;
    this.el.hidden = false; restartAnim(this.el, 'show');
  }
  hide() { this.el.hidden = true; }
}
