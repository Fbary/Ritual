// Ritual — stato Freeze (favor Infuse Ice): rallentato al 50% della velocità (35% dal livello 3) per CHILL_T secondi, nuvolette azzurre attorno.
// Una seconda applicazione mentre è già in Freeze lo chiude nel blocco di ghiaccio (Frozen, lo stesso dell'Ice Storm).
// Dal livello 5 di Infuse Ice chi muore in Freeze lo passa ai vicini entro ICE_SPREAD_R (solo Freeze, riparte da capo: niente blocco).
import {game} from '../../core/game.js';
import '../../core/events.js';
import {CHILL_SPEED, CHILL_T, ICE_SPREAD_R} from '../../data/tuning/elements.js';
import {emitFrost} from '../../fx/fire.js';
import {Frozen} from './Frozen.js';
import {StatusEffect} from './StatusEffect.js';
import {enemies} from '../../entities/enemies/pool.js';
import {elementLevel} from '../elements.js';
export class Chilled extends StatusEffect {
  constructor() { super('chill', CHILL_T); this.speed = CHILL_SPEED[elementLevel('frost')]; }
  update(e, dt) {
    if (!e.active || e.st !== 'ground') { e.statuses.remove(this); return; }
    this.t -= dt;
    // nuvolette leggere che girano attorno al corpo
    const h = e.body.frost;
    if (Math.random() < dt * 18) {
      const a = Math.random() * Math.PI * 2, r = e.body.frostR;
      emitFrost(e.pos.x + Math.sin(a) * r, h * Math.random(), e.pos.z + Math.cos(a) * r, Math.cos(a) * 0.8, 0.3 + Math.random() * 0.4, -Math.sin(a) * 0.8, 0.7, 0.3);
    }
    if (this.t <= 0) e.statuses.remove(this);
  }
  tint(mats) { for (const mt of mats) mt.emissive.setRGB(0.03, 0.1, 0.18); }
}
// applica il gelo: la prima volta Freeze (rallentato), la seconda (già in Freeze) blocco di ghiaccio. Già nel ghiaccio: niente
export function chill(e) {
  if (!e.active || e.st !== 'ground' || e.has('frozen') || e.rejects('chill')) return null;   // (es. Sorcerer che ha appena perso la bolla)
  if (e.has('chill')) { e.statuses.remove('chill'); e.statuses.add(new Frozen()); game.events.emit('iceBlock', {enemy: e}); return 'frozen'; }
  e.statuses.add(new Chilled());
  for (let i = 0; i < 6; i++) emitFrost(e.pos.x + (Math.random() - 0.5), 0.4 + Math.random(), e.pos.z + (Math.random() - 0.5), 0, 0.5, 0, 0.6, 0.34);
  return 'chill';
}
// livello 5: chi muore in Freeze lo passa ai vicini (anche caduto dall'arena)
game.events.on('enemyKilled', ({enemy: e}) => {
  if (elementLevel('frost') < 5 || !e.has('chill')) return;
  for (let i = 0; i < 10; i++) emitFrost(e.pos.x + (Math.random() - 0.5), 0.4 + Math.random(), e.pos.z + (Math.random() - 0.5), (Math.random() - 0.5) * 5, 0.6, (Math.random() - 0.5) * 5, 0.6, 0.4);
  for (const o of enemies) if (o !== e && o.active && o.st === 'ground' && !o.has('frozen') && Math.hypot(o.pos.x - e.pos.x, o.pos.z - e.pos.z) < ICE_SPREAD_R + o.reach) {
    o.statuses.add(new Chilled());
    for (let i = 0; i < 6; i++) emitFrost(o.pos.x + (Math.random() - 0.5), 0.4 + Math.random(), o.pos.z + (Math.random() - 0.5), 0, 0.5, 0, 0.6, 0.34);
  }
});
