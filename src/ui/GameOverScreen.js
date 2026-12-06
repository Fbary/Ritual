// Ritual — recap di fine partita; Back riporta al menu
import {$} from '../core.js';
export class GameOverScreen {
  constructor() {
    this.onBack = () => {};
    this.el = $('over');
    $('again').addEventListener('click', () => this.onBack());
  }
  show(title, r) {
    $('otitle').textContent = title;
    $('rLevel').textContent = r.level; $('rWave').textContent = r.wave; $('rKills').textContent = r.kills;
    this.el.classList.add('show'); document.body.classList.add('isover');
  }
  hide() { this.el.classList.remove('show'); document.body.classList.remove('isover'); }
  isShown() { return this.el.classList.contains('show'); }
}
