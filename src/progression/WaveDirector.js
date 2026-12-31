// Ritual — regia delle ondate: pausa → comparsa dei nemici (fulmine + spawn) → combattimento → ondata superata
// Le fasi sono stati (STATES in fondo, core/StateMachine.js): idle → pause → spawning → fighting → pause, oppure → merchant → pause.
// 'spawning': in campo al massimo cur.max nemici; quando ne muore uno, dopo cur.reinforce arriva il prossimo della coda (rinforzi).
// 'fighting': coda vuota, restano quelli in campo.
// Se il mercante è stato chiamato (sua scheda tra i favor) la pausa dopo l'ondata è sua ('merchant'): si riparte quando se ne va.
// Chiamato tra un'ondata e l'altra, arriva subito.
// Cosa compare e quando lo dicono i dati (data/waves.js); qui solo il ritmo.
// A inizio partita resta ferma ('idle') finché il player non ha la sua arma: begin() fa partire il conto alla rovescia.
import {R} from '../core.js';
import {game} from '../core/game.js';
import {StateMachine} from '../core/StateMachine.js';
import {ARCHETYPES} from '../data/archetypes.js';
import {FIRST_WAVE_DELAY, RANDOM_WAVE, SPECIAL_WAVES, WAVES, WAVE_PAUSE} from '../data/waves.js';
import {MERCHANT_DELAY} from '../data/tuning/merchant.js';
import {P} from '../entities/Player.js';
import {strike} from '../fx/lightning.js';
import {spawnEnemyAt} from '../entities/enemies/registry.js';
import {enemies} from '../entities/enemies/pool.js';
export class WaveDirector {
  constructor(waves = WAVES, random = RANDOM_WAVE, special = SPECIAL_WAVES) {
    this.waves = waves; this.random = random; this.special = special;
    this.sm = new StateMachine(this, STATES, {key: 'phase', timer: 't', name: 'ondate'});   // fase in phase, timer in t
    this.wave = 1; this.go('pause', 0);
    this.cur = null; this.queue = []; this.spawnT = 0; this.full = false;
  }
  go(phase, t) { this.sm.go(phase, t); }
  reset() { this.wave = 1; this.go('idle', 0); this.queue = []; }
  begin(delay = FIRST_WAVE_DELAY) { this.go('pause', delay); }
  // definizione dell'ondata n (da 1): speciale se ce n'è una per n, altrimenti fissa finché ce ne sono, poi casuale
  def(n) {
    const sp = this.special.find(s => s.at === n || (s.every && n % s.every === 0));
    if (sp) return sp;
    if (n <= this.waves.length) return this.waves[n - 1];
    const r = this.random, k = n - this.waves.length - 1;   // 0 alla prima ondata casuale
    return {spawns: this.randomSpawns(Math.min(r.sizeCap, r.size + k * r.grow)), max: Math.min(r.maxCap, r.max + Math.floor(k / r.maxEvery)),
      delay: r.delay, reinforce: r.reinforce};
  }
  randomSpawns(size) {
    const out = [], count = {};
    while (out.length < size) {
      const pool = Object.keys(ARCHETYPES).filter(t => ARCHETYPES[t].wave !== false && (count[t] || 0) < (ARCHETYPES[t].waveMax ?? Infinity));   // tetto per archetipo; wave: false = mai a caso
      const t = pool[Math.floor(Math.random() * pool.length)];
      count[t] = (count[t] || 0) + 1; out.push(t);
    }
    return out;
  }
  // nemici vivi in campo (non quelli che stanno morendo o cadendo)
  alive() { return enemies.filter(e => e.active && e.st === 'ground').length; }
  // punto a caso sull'arena, non addosso al player né ai nemici in campo
  spawnPoint() {
    let x, z, tries = 0;
    do {
      const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * (R - 5);
      x = Math.sin(a) * r; z = Math.cos(a) * r; tries++;
    } while (tries < 60 && (Math.hypot(x - P.pos.x, z - P.pos.z) < 6 ||
             enemies.some(e => e.active && e.st === 'ground' && Math.hypot(x - e.pos.x, z - e.pos.z) < 4)));
    return [x, z];
  }
  start() { this.go('spawning'); }
  update(dt) {
    if (game.state !== 'play') return;
    if (this.phase === 'pause' && game.merchant.called) this.go('merchant');   // chiamato a ondata finita
    this.sm.update(dt);
  }
}
const between = ([a, b]) => a + Math.random() * (b - a);   // attesa a caso fra due estremi
const STATES = {
  idle: {},   // il player non ha ancora la sua arma: si aspetta begin()
  pause: { t: WAVE_PAUSE, then: 'spawning', update(w, dt) { w.t -= dt; } },   // conto alla rovescia
  spawning: {   // l'ondata compare: fulmine e nemico, uno alla volta
    enter(w) {
      const d = w.cur = w.def(w.wave);
      w.queue = d.spawns.slice(); w.spawnT = d.intro || 0; w.full = false;
      game.hud.banner(d.banner || 'Wave ' + w.wave);
      game.events.emit('waveStart', {wave: w.wave, id: d.id || null});
    },
    update(w, dt) {
      const {max = Infinity, delay, reinforce = delay} = w.cur;
      if (w.alive() >= max) { w.full = true; w.spawnT = Math.max(w.spawnT, 0); }   // campo pieno: si aspetta
      else {
        if (w.full) { w.full = false; w.spawnT = between(reinforce); }   // si è liberato un posto: parte l'attesa del rinforzo
        w.spawnT -= dt;
        if (w.spawnT <= 0 && w.queue.length) {
          const type = w.queue.shift(), [x, z] = w.spawnPoint();
          strike(x, z);
          spawnEnemyAt(type, x, z);
          w.spawnT = between(delay);
        }
      }
      if (!w.queue.length) return 'fighting';
    },
  },
  fighting: {   // coda vuota: finché resta qualcuno in campo; poi la pausa, o il mercante se è stato chiamato
    update(w) {
      if (w.alive()) return;
      const done = {wave: w.wave, id: (w.cur && w.cur.id) || null};
      w.wave++; game.hud.setWave(w.wave);
      w.go(game.merchant.called ? 'merchant' : 'pause');
      game.hud.banner('Wave cleared');
      game.events.emit('waveCleared', done);
    },
  },
  merchant: {   // la pausa è sua: arriva dopo MERCHANT_DELAY, si riparte quando se ne va
    t: MERCHANT_DELAY,
    update(w, dt) { if (w.t > 0 && (w.t -= dt) <= 0) game.merchant.arrive(() => w.go('pause')); },
  },
};
