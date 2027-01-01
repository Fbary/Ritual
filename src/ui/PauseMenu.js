// Ritual — pausa: l'icona in alto a sinistra ferma la partita, al centro un solo pulsante (Resume) la fa ripartire.
// In pausa main.js disegna soltanto: niente aggiornamenti, niente comandi (Input.js, pressAttack), animazioni dell'HUD ferme (body.paused).
// Anche da tastiera (Esc, P) e gamepad (Start; A, B o Start per riprendere), e da sola quando si esce dall'app (altra app, chiamata, schermo spento).
import {$} from '../core.js';
import {game} from '../core/game.js';
export class PauseMenu {
  constructor() {
    this.isOpen = false;
    this.el = $('pause');
    const btn = $('pausebtn');
    // al tocco, non al click: con un altro dito sullo stick il browser può non mandare il click
    btn.addEventListener('pointerdown', e => { e.preventDefault(); this.open(); });
    btn.addEventListener('click', () => this.open());   // tastiera e lettori di schermo
    $('resume').addEventListener('click', () => this.close());
    addEventListener('keydown', e => { if (!e.repeat && (e.code === 'Escape' || e.code === 'KeyP')) this.toggle(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.open(); });
  }
  // solo a partita in corso, non sopra la scelta dei favor (il gioco è già fermo)
  get available() { return game.state === 'play' && !game.favors.isOpen; }
  open() {
    if (this.isOpen || !this.available) return;
    this.isOpen = true;
    game.input.releaseStick(); game.input.cancelPress(); game.atkBuf = 0;   // nessun input "appeso"
    document.activeElement?.blur();   // l'icona non resta a fuoco: Spazio è l'attacco
    this.el.hidden = false; document.body.classList.add('paused');
  }
  close() {
    this.isOpen = false;
    this.el.hidden = true; document.body.classList.remove('paused');
  }
  toggle() { this.isOpen ? this.close() : this.open(); }
}
