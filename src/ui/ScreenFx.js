// Ritual — effetti a tutto schermo: lampo colorato dei favor, passata di vento, vignetta della morte
import {$, restartAnim} from '../core.js';
export class ScreenFx {
  constructor() { this.flashEl = $('favfx'); this.windEl = $('windfx'); this.deathEl = $('deathfx'); this.windT = 0; }
  flash(bg) { this.flashEl.style.background = bg; restartAnim(this.flashEl, 'on'); }
  // passata di vento davanti allo schermo: strisce lineari che attraversano da sinistra a destra
  windPass() {
    const box = this.windEl; box.innerHTML = '';
    for (let i = 0; i < 34; i++) {
      const n = document.createElement('i');
      const w = 120 + Math.random() * 260, h = 2.5 + Math.random() * 4;
      n.style.cssText = `top:${(Math.random() * 100).toFixed(1)}%;width:${w.toFixed(0)}px;height:${h.toFixed(1)}px;` +
        `animation-duration:${(0.28 + Math.random() * 0.22).toFixed(2)}s;animation-delay:${(Math.random() * 0.18).toFixed(2)}s;opacity:${(0.5 + Math.random() * 0.5).toFixed(2)}`;
      box.appendChild(n);
    }
    clearTimeout(this.windT); this.windT = setTimeout(() => { box.innerHTML = ''; }, 800);
  }
  clearWind() { this.windEl.innerHTML = ''; }
  death() { restartAnim(this.deathEl, 'on'); }
  clearDeath() { this.deathEl.classList.remove('on'); }
}
