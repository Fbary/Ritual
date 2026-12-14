// Ritual — stato Bruciato (favor Infuse Flame, Flame Storm): una fiammella resta attaccata al nemico;
// dopo BURN_T secondi la fiamma esplode in un colpo (un danno, splash di fuoco) e lo stato finisce.
// Già in fiamme: una nuova bruciatura non fa ripartire il conto (vedi burn()).
import {game} from '../../core/game.js';
import {BURN_T} from '../../data/tuning.js';
import {emitFlame, fireSplash} from '../../fx/fire.js';
import {StatusEffect} from './StatusEffect.js';
export class Burning extends StatusEffect {
  constructor() { super('burn', BURN_T); }
  update(e, dt) {
    if (!e.active || e.st !== 'ground') { e.statuses.remove(this); return; }   // morto o caduto: si spegne
    this.t -= dt;
    // la fiammella: poche particelle che salgono dal corpo
    const h = e.blob ? 0.9 : 1.9;
    if (Math.random() < dt * 30) emitFlame(e.pos.x + (Math.random() - 0.5) * 0.6, h * (0.6 + Math.random() * 0.4), e.pos.z + (Math.random() - 0.5) * 0.6, 0, 1.4 + Math.random(), 0, 0.4, 0.36);
    if (this.t <= 0) {
      e.statuses.remove(this);
      fireSplash(e.pos.x, e.pos.z, h);
      game.hitstop = Math.max(game.hitstop, 0.04); game.shake = Math.max(game.shake, 0.15);
      if (e.hp <= 1) e.charDeath();      // la bruciatura uccide: carbone, niente sangue
      else e.hurt({kx: 0, kz: 0, kb: 0});   // il colpo della bruciatura: un danno, nessuna spinta
      game.events.emit('burnHit', {enemy: e});
    }
  }
  tint(mats) { const k = 0.12 + 0.08 * Math.sin(game.tAlive * 18); for (const mt of mats) mt.emissive.setRGB(k * 2.2, k * 0.7, 0); }
}
// brucia il nemico, se non sta già bruciando
export function burn(e) {
  if (!e.active || e.st !== 'ground' || e.has('burn')) return false;
  e.statuses.add(new Burning());
  for (let i = 0; i < 8; i++) emitFlame(e.pos.x + (Math.random() - 0.5), 0.4 + Math.random(), e.pos.z + (Math.random() - 0.5), 0, 2.5, 0, 0.4, 0.3);
  return true;
}
