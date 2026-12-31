// Ritual — stato Bruciato (favor Infuse Flame, Flame Storm): una fiammella resta attaccata al nemico;
// dopo BURN_T secondi (2 invece di 3 dal livello 3 di Infuse Flame) la fiamma esplode in un colpo (un danno, splash di fuoco)
// e lo stato finisce. Dal livello 5 l'esplosione fa un danno anche ai nemici entro BURN_SPLASH_R (senza bruciarli).
// Già in fiamme: una nuova bruciatura non fa ripartire il conto (vedi burn()).
import {game} from '../../core/game.js';
import {BURN_SPLASH_R, BURN_T} from '../../data/tuning/elements.js';
import {emitFlame, fireNova, fireSplash} from '../../fx/fire.js';
import {StatusEffect} from './StatusEffect.js';
import {infuseCooldown} from './infuseCd.js';
import {hitstop, shake} from '../../core/juice.js';
import {enemies} from '../../entities/enemies/pool.js';
import {Hit, resolveHit} from '../Hit.js';
import {elementLevel} from '../elements.js';
export class Burning extends StatusEffect {
  constructor() { super('burn', BURN_T[elementLevel('fire')]); }
  update(e, dt) {
    if (!e.active || e.st !== 'ground') { e.statuses.remove(this); return; }   // morto o caduto: si spegne
    this.t -= dt;
    // la fiammella: poche particelle che salgono dal corpo
    const h = e.body.flame;
    if (Math.random() < dt * 30) emitFlame(e.pos.x + (Math.random() - 0.5) * 0.6, h * (0.6 + Math.random() * 0.4), e.pos.z + (Math.random() - 0.5) * 0.6, 0, 1.4 + Math.random(), 0, 0.4, 0.36);
    if (this.t <= 0) {
      e.statuses.remove(this); infuseCooldown(e, 'fire');
      fireSplash(e.pos.x, e.pos.z, h);
      hitstop(0.04); shake(0.15);
      const x = e.pos.x, z = e.pos.z;
      scorch(e);
      game.events.emit('burnHit', {enemy: e});
      // livello 5: l'esplosione colpisce anche chi è vicino
      const lv = elementLevel('fire');
      if (lv >= 5) { fireNova(x, z, BURN_SPLASH_R); shake(0.22); }   // l'area si vede: anello di fuoco fino al raggio
      if (lv >= 5) for (const o of enemies) if (o !== e && o.active && o.st === 'ground' && Math.hypot(o.pos.x - x, o.pos.z - z) < BURN_SPLASH_R + o.reach) {
        scorch(o); fireSplash(o.pos.x, o.pos.z, o.body.flame);
      }
    }
  }
  tint(mats) { const k = 0.12 + 0.08 * Math.sin(game.tAlive * 18); for (const mt of mats) mt.emissive.setRGB(k * 2.2, k * 0.7, 0); }
}
// un danno di fuoco senza spinta, che non si para; se è letale il nemico finisce in carbone (Enemy.hurt)
function scorch(e) { resolveHit(new Hit(null, e, 0, 0, {kb: 0, element: 'fire', unblockable: true})); }
// brucia il nemico, se non sta già bruciando
export function burn(e) {
  if (!e.active || e.st !== 'ground' || e.has('burn') || e.rejects('burn')) return false;
  e.statuses.add(new Burning());
  for (let i = 0; i < 8; i++) emitFlame(e.pos.x + (Math.random() - 0.5), 0.4 + Math.random(), e.pos.z + (Math.random() - 0.5), 0, 2.5, 0, 0.4, 0.3);
  return true;
}
