// Ritual — finestra a lista scorrevole del menu (God's Champions, God's Requests): titolo, contatore, righe icona + nome + riga
// sotto, Back. Le righe sono pulsanti così il gamepad le scorre col fuoco; per ora non fanno nulla al tocco.
import {$} from '../core.js';
export class ListPanel {
  // id: prefisso degli elementi in index.html (<id>, <id>list, <id>count, <id>back) · opener: pulsante del menu che la apre
  constructor(id, opener, rows) {
    this.el = $(id); this.list = $(id + 'list'); this.count = $(id + 'count'); this.back = $(id + 'back');
    this.opener = $(opener); this.rows = rows;
    this.opener.addEventListener('click', () => this.open());
    this.back.addEventListener('click', () => this.close());
  }
  render() {
    const items = this.rows();
    this.count.textContent = `${items.filter(r => r.on).length}/${items.length}`;
    this.list.innerHTML = items.map(r => `<button class="lrow${r.on ? ' on' : ''}" type="button">
      <span class="licon">${r.icon}</span><span class="ltext"><b>${r.name}</b><span>${r.sub}</span></span></button>`).join('');
  }
  open() {
    this.render(); this.list.scrollTop = 0;
    this.el.hidden = false; document.body.classList.add('listopen');
    this.back.focus();
  }
  close() {
    this.el.hidden = true; document.body.classList.remove('listopen');
    this.opener.focus();
  }
  isOpen() { return !this.el.hidden; }
  items() { return [...this.list.querySelectorAll('.lrow'), this.back]; }
}
