// Ritual — stato Thunder (favor Infuse Thunder): scintille giallo pallido sul corpo e attorno per THUNDER_T secondi.
// Non aumenta il danno: il primo danno alla vita che il nemico riceve scarica lo stato in un Bolt da 1 danno verso il nemico
// più vicino entro THUNDER_R (che abbia lo stato o no). Il Bolt non dà lo stato, ma se il bersaglio ce l'ha già lo scarica a sua
// volta: catena di al massimo THUNDER_BOLTS Bolt. Un solo elenco di "già colpiti" per mossa del player (anche i colpiti
// direttamente): nessuno prende due volte danno dalla stessa mossa e i Bolt non tornano indietro.
// La scarica passa dall'evento enemyDamage (Enemy.hurt / charDeath, prima del danno): niente import circolari con i nemici.
import {game} from '../../core/game.js';
import {THUNDER_BOLTS, THUNDER_R, THUNDER_T} from '../../data/tuning.js';
import {emitSpark} from '../../fx/fire.js';
import {bolt} from '../../fx/bolt.js';
import {enemies} from '../../entities/enemies/registry.js';
import {StatusEffect} from './StatusEffect.js';
export class Charged extends StatusEffect {
  constructor() { super('thunder', THUNDER_T); }
  update(e, dt) {
    if (!e.active || e.st !== 'ground') { e.statuses.remove(this); return; }
    this.t -= dt;
    const h = e.blob ? 1 : 2.1, r = e.blob ? 0.85 : 0.65;
    // scossette che girano attorno
    if (Math.random() < dt * 34) {
      const a = Math.random() * Math.PI * 2;
      emitSpark(e.pos.x + Math.sin(a) * r, h * (0.15 + Math.random() * 0.8), e.pos.z + Math.cos(a) * r, Math.cos(a) * 3, 0, -Math.sin(a) * 3, 0.2, 0.32);
    }
    // e sul corpo
    if (Math.random() < dt * 26) emitSpark(e.pos.x + (Math.random() - 0.5) * r, h * (0.2 + Math.random() * 0.75), e.pos.z + (Math.random() - 0.5) * r, 0, 0, 0, 0.14, 0.28);
    if (this.t <= 0) e.statuses.remove(this);
  }
  tint(mats) { const k = Math.random() < 0.15 ? 0.4 : 0.1; for (const mt of mats) mt.emissive.setRGB(k, k * 0.9, k * 0.25); }
}
// dà lo stato Thunder (riapplicato: la durata riparte)
export function charge(e) {
  if (!e.active || e.st !== 'ground' || e.hp <= 0) return false;
  e.statuses.add(new Charged());
  for (let i = 0; i < 6; i++) emitSpark(e.pos.x + (Math.random() - 0.5), 0.5 + Math.random() * 1.2, e.pos.z + (Math.random() - 0.5), (Math.random() - 0.5) * 4, 0, (Math.random() - 0.5) * 4, 0.16, 0.14);
  return true;
}
// elenco dei già colpiti: per l'esecuzione della mossa del player (attack.swing, contato da Player.startAttack), altrimenti uno nuovo (bruciatura, frecce deviate)
function ctxFor(hit) {
  if (hit && hit.zap) return hit.zap.ctx;
  const s = hit && hit.src;
  if (s) { if (!s._zap || s._zap.id !== s.swing) s._zap = {id: s.swing, hit: new Set(), bolted: new Set()}; return s._zap; }
  return {hit: new Set(), bolted: new Set()};
}
game.events.on('enemyDamage', ({enemy: e, hit}) => {
  const ctx = ctxFor(hit); ctx.hit.add(e);
  if (!e.has('thunder')) return;
  e.statuses.remove('thunder');
  const n = hit && hit.zap ? hit.zap.n : 0;
  if (n >= THUNDER_BOLTS) return;
  let best = null, bd = THUNDER_R[game.thunderLv || 0];
  for (const o of enemies) {
    if (o === e || !o.active || o.st !== 'ground' || ctx.hit.has(o)) continue;
    const d = Math.hypot(o.pos.x - e.pos.x, o.pos.z - e.pos.z);
    if (d <= bd) { bd = d; best = o; }
  }
  if (!best) return;
  ctx.hit.add(best); ctx.bolted.add(best);
  bolt(e, best);
  game.hitstop = Math.max(game.hitstop, 0.03);
  game.events.emit('thunderBolt', {from: e, to: best, n: n + 1});
  const d = bd || 1;
  best.hurt({kx: (best.pos.x - e.pos.x) / d, kz: (best.pos.z - e.pos.z) / d, kb: 0, zap: {ctx, n: n + 1}});
});
