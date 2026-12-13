// Ritual — menu principale (Start Ritual, God's Champions, God's Requests, Exit; Power-up nascosto), pulsante schermo intero
import {$} from '../core.js';
import {game} from '../core/game.js';
import {INTRO_T} from '../render/camera.js';
export class MenuScreen {
  constructor() {
    this.onStart = () => {};
    this.el = $('menu'); this.coinsEl = $('mcoinsN');
    $('start').addEventListener('click', () => this.onStart());
    $('upgbtn').addEventListener('click', () => game.upgradesPanel.open());
    $('exit').addEventListener('click', () => {
      window.close();                            // funziona nell'app installata; nel browser può essere bloccato
      setTimeout(() => { const n = $('mnote'); n.style.opacity = 1; setTimeout(() => n.style.opacity = 0, 2200); }, 300);
    });
    // installata come app è già a schermo intero: il pulsante non serve
    const fs = $('fs');
    const installed = matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches || navigator.standalone;
    if (!document.fullscreenEnabled || installed) fs.style.display = 'none';
    fs.addEventListener('click', async () => {
      try {
        if (!document.fullscreenElement) {
          await document.documentElement.requestFullscreen();
          try { await screen.orientation.lock('landscape'); } catch (_) {}
        } else await document.exitFullscreen();
      } catch (_) { fs.textContent = 'Not available'; }
    });
    document.addEventListener('fullscreenchange', () => {
      fs.textContent = document.fullscreenElement ? 'Exit fullscreen' : 'Fullscreen';
    });
  }
  // entra nel menu; i pulsanti compaiono subito solo saltando l'intro
  enter(showNow) { document.body.classList.add('inmenu'); this.el.classList.toggle('show', !!showNow); }
  leave() { this.el.classList.remove('show'); document.body.classList.remove('inmenu'); }
  reveal() { this.el.classList.add('show'); }
  isShown() { return this.el.classList.contains('show'); }
  // tocco / A durante la salita della camera: salta l'intro
  skipIntro() { if (game.introT < INTRO_T) { game.introT = INTRO_T; this.reveal(); } }
  setCoins(n) { this.coinsEl.textContent = n; }
}
