// Ritual — stato Thunder (favor Infuse Thunder): scintille giallo pallido sul corpo e attorno per THUNDER_T secondi.
// Non aumenta il danno: il primo attacco diretto che raggiunge il nemico, a segno o parato da scudo o spada (Hit.direct: non la
// bruciatura; non la bolla del Sorcerer né le spinte senza danno), scarica lo stato in un Bolt da 1 danno verso il nemico
// più vicino entro THUNDER_R, con priorità a quelli carichi (lo stato fa da magnete); se nessuno è carico, il più vicino. Il Bolt non dà lo stato, ma se il bersaglio ce l'ha già lo scarica a sua
// volta: catena di al massimo THUNDER_BOLTS Bolt (2, al livello 5: 4). Il bersaglio di un Bolt resta paralizzato (stun)
// per THUNDER_STUN secondi, quanto dura la saetta. Un solo elenco di "già colpiti" per mossa del player (anche i colpiti
// direttamente): nessuno prende due volte danno dalla stessa mossa e i Bolt non tornano indietro.
// La scarica passa dagli eventi enemyDamage (Enemy.hurt, prima del danno) ed enemyBlocked (resolveHit): niente import circolari con i nemici.
import {game} from '../../core/game.js';
import {THUNDER_BOLTS, THUNDER_R, THUNDER_STUN, THUNDER_T} from '../../data/tuning/elements.js';
import {emitSpark} from '../../fx/fire.js';
import {bolt} from '../../fx/bolt.js';
import {infuseCooldown} from './infuseCd.js';
import {strike} from '../../fx/lightning.js';
import {R} from '../../core.js';
import {StatusEffect} from './StatusEffect.js';
import {hitstop} from '../../core/juice.js';
import {system} from '../../core/systems.js';
import {enemies} from '../../entities/enemies/pool.js';
import {Hit, resolveHit} from '../Hit.js';
import {elementLevel} from '../elements.js';
export class Charged extends StatusEffect {
  constructor() { super('thunder', THUNDER_T); }
  update(e, dt) {
    if (!e.active || e.st !== 'ground') { e.statuses.remove(this); return; }
    this.t -= dt;
    const h = e.body.spark, r = e.body.sparkR;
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
  if (!e.active || e.st !== 'ground' || e.hp <= 0 || e.rejects('thunder')) return false;
  e.statuses.add(new Charged());
  for (let i = 0; i < 6; i++) emitSpark(e.pos.x + (Math.random() - 0.5), 0.5 + Math.random() * 1.2, e.pos.z + (Math.random() - 0.5), (Math.random() - 0.5) * 4, 0, (Math.random() - 0.5) * 4, 0.16, 0.14);
  return true;
}
// elenco dei già colpiti: per l'esecuzione della mossa del player (attack.swing, contato da Player.startAttack), altrimenti uno nuovo (frecce deviate)
function ctxFor(hit) {
  if (hit.zap) return hit.zap.ctx;
  const s = hit.src;
  if (s) { if (!s._zap || s._zap.id !== s.swing) s._zap = {id: s.swing, hit: new Set(), bolted: new Set()}; return s._zap; }
  return {hit: new Set(), bolted: new Set()};
}
game.events.on('enemyDamage', ({enemy, hit}) => {
  if (!hit || !hit.direct) return;   // bruciatura (hit null: morte per fuoco): la carica resta
  ctxFor(hit).hit.add(enemy);
  discharge(enemy, hit);
});
// chi para resta illeso: il danno va solo ai bersagli dei Bolt
game.events.on('enemyBlocked', hit => { if (hit.direct) discharge(hit.target, hit); });
function discharge(e, hit) {
  if (!e.has('thunder')) return;
  const ctx = ctxFor(hit); ctx.hit.add(e);   // (anche chi ha parato: i Bolt non tornano indietro)
  e.statuses.remove('thunder'); infuseCooldown(e, 'spark');
  const n = hit.zap ? hit.zap.n : 0;
  const lv = elementLevel('spark');
  if (n >= THUNDER_BOLTS[lv]) return;
  // il più vicino entro il raggio, prima tra i carichi (magnete), poi tra tutti
  const R0 = THUNDER_R[lv];
  let best = null, bd = R0, mag = false;
  for (const o of enemies) {
    if (o === e || !o.active || o.st !== 'ground' || ctx.hit.has(o)) continue;
    const d = Math.hypot(o.pos.x - e.pos.x, o.pos.z - e.pos.z), c = o.has('thunder');
    if (d > R0 + o.reach || (mag && !c)) continue;
    if ((c && !mag) || d <= bd) { bd = d; best = o; mag = c; }
  }
  if (!best) return;
  ctx.hit.add(best); ctx.bolted.add(best);
  bolt(e, best);
  hitstop(0.03);
  game.events.emit('thunderBolt', {from: e, to: best, n: n + 1});
  const d = bd || 1;
  resolveHit(new Hit(null, best, (best.pos.x - e.pos.x) / d, (best.pos.z - e.pos.z) / d, {kb: 0, element: 'lightning', unblockable: true, zap: {ctx, n: n + 1}}));
  if (best.hp > 0 && !best.rejects('stun')) { best.stun = Math.max(best.stun, THUNDER_STUN); best.vel.set(0, 0, 0); }   // paralizzato finché dura la saetta (non il Sorcerer che ha appena perso la bolla)
}
// Storm del tuono (Infuse Thunder al massimo): fulmini su tutta l'arena in STORM_T secondi; ogni nemico a terra ne prende uno
// e diventa carico. Il primo colpo che arriva fa partire le catene di Bolt.
const STORM_T = 0.8, STORM_EXTRA = 12;   // durata della pioggia di fulmini (s), fulmini in più a caso nell'arena
const storm = [];                        // fulmini in arrivo: {t, e} su un nemico o {t, x, z} a terra
let stormT = -1;
export function thunderStorm() {
  storm.length = 0; stormT = 0;
  for (const e of enemies) if (e.active && e.st === 'ground') storm.push({t: Math.random() * STORM_T, e});
  for (let i = 0; i < STORM_EXTRA; i++) {
    const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * R * 0.9;
    storm.push({t: Math.random() * STORM_T, x: Math.sin(a) * r, z: Math.cos(a) * r});
  }
  game.screenFx.flash('radial-gradient(ellipse at center,rgba(255,250,210,.25) 20%,rgba(240,220,90,.6) 100%)');
}
export function updateThunderStorm(dt) {
  if (stormT < 0) return;
  stormT += dt;
  for (let i = storm.length - 1; i >= 0; i--) {
    const s = storm[i]; if (s.t > stormT) continue;
    storm.splice(i, 1);
    if (s.e) { if (s.e.active && s.e.st === 'ground') { strike(s.e.pos.x, s.e.pos.z, true); charge(s.e); } }
    else strike(s.x, s.z, true);
  }
  if (!storm.length) stormT = -1;
}
export function resetThunderStorm() { storm.length = 0; stormT = -1; }
// registro dei sistemi (core/systems.js): aggiornamento e pulizia a ogni nuova partita
system({name: 'thunderStorm', phase: 'fx', order: 230, update: updateThunderStorm, reset: resetThunderStorm});
