// Ritual — scelta del favor al level up: una carta per favor, onChoose(id) alla scelta
import {$, restartAnim} from '../core.js';
export class FavorPanel {
  constructor() {
    this.onChoose = () => {};
    this.el = $('favor'); this.cards = $('favcards');
    this.cards.addEventListener('click', ev => {
      const c = ev.target.closest('.fcard'); if (!c || this.el.hidden) return;
      this.onChoose(c.dataset.id);
    });
  }
  show(favors) {
    this.cards.innerHTML = favors.map(f => `<button class="fcard" type="button" data-id="${f.id}">${f.icon}<span class="fname">${f.name}</span></button>`).join('');
    this.el.hidden = false; restartAnim(this.el, 'show');
  }
  hide() { this.el.hidden = true; }
}
