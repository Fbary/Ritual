// Ritual — HUD di gioco: cuori, scudi, coin, livello, ondata, banner, ricarica dell'attacco
import {$, restartAnim} from '../core.js';
import {game} from '../core/game.js';
import {heartSvg, shieldSvg} from './icons.js';
import {P, P_SHIELD_MAX} from '../entities/Player.js';
import {camera} from '../render/camera.js';
export class Hud {
  constructor() {
    this.heartsEl = $('hearts'); this.shieldsEl = $('shields');
    this.coinsEl = $('coins'); this.coinBox = $('coinbox');
    this.levelEl = $('plv'); this.waveEl = $('downs'); this.bannerEl = $('banner');
    this.atkBtn = $('atk');
  }
  // cuori: pieni fino a hpShown (quelli in volo verso l'HUD non contano ancora); lost: indice dello slot appena perso
  renderHearts(lost) {
    this.heartsEl.innerHTML = Array.from({length: game.maxHp}, (_, i) =>
      `<span class="heart${i < game.hpShown ? ' full' : ''}${i === lost ? ' lost' : ''}">${heartSvg}</span>`).join('');
  }
  // con lo scudo in mano: pieni + vuoti; perso l'ultimo, la riga sparisce del tutto
  renderShields(lost) {
    this.shieldsEl.hidden = P.shieldHp <= 0;
    this.shieldsEl.innerHTML = Array.from({length: P_SHIELD_MAX}, (_, i) =>
      `<span class="pshield${i < P.shieldHp ? ' full' : ''}${i === lost ? ' lost' : ''}">${shieldSvg}</span>`).join('');
  }
  shieldGain() { restartAnim(this.shieldsEl, 'gain'); }
  setCoins(n) { this.coinsEl.textContent = n; }
  coinPop() { restartAnim(this.coinBox, 'pop'); }
  setLevel(n) { this.levelEl.textContent = 'Level ' + n; }
  setWave(n) { this.waveEl.textContent = 'Wave ' + n; }
  banner(text) { this.bannerEl.textContent = text; restartAnim(this.bannerEl, 'show'); }
  // anello di ricarica sul pulsante di attacco (1 = pronto)
  setCooldown(v) {
    this.atkBtn.style.setProperty('--cd', v.toFixed(3));
    this.atkBtn.classList.toggle('cool', v < 1);
  }
  // cuore raccolto: proiezione a schermo del cuore 3D, poi volo DOM fino allo slot vuoto
  flyHeart(k) {
    const v = new THREE.Vector3(k.x, 1.1, k.z).project(camera);
    const sx = (v.x + 1) / 2 * innerWidth, sy = (1 - v.y) / 2 * innerHeight;
    const slot = this.heartsEl.children[game.hp - 1];
    const tr = slot.getBoundingClientRect();
    const f = document.createElement('div');
    f.className = 'flyheart'; f.innerHTML = heartSvg;
    f.style.transform = `translate(${sx - 14}px,${sy - 12}px) scale(1.6)`;
    document.body.appendChild(f);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      f.style.transform = `translate(${tr.left + tr.width / 2 - 14}px,${tr.top + tr.height / 2 - 12}px) scale(${tr.width / 28})`;
    }));
    const done = () => {
      if (!f.isConnected) return;
      f.remove(); game.hpShown = Math.min(game.hp, game.hpShown + 1); this.renderHearts();
      const s = this.heartsEl.children[game.hpShown - 1]; if (s) s.classList.add('gain');
    };
    f.addEventListener('transitionend', done); setTimeout(done, 700);
  }
  clearFlying() { document.querySelectorAll('.flyheart').forEach(n => n.remove()); }
}
