// Ritual — regia delle ondate: pausa → comparsa dei nemici (fulmine + spawn) → combattimento → ondata superata
// 'spawning': in campo al massimo cur.max nemici; quando ne muore uno, dopo cur.reinforce arriva il prossimo della coda (rinforzi).
// 'fighting': coda vuota, restano quelli in campo.
// Se il mercante è stato chiamato (sua scheda tra i favor) la pausa dopo l'ondata è sua ('merchant'): si riparte quando se ne va.
// Chiamato tra un'ondata e l'altra, arriva subito.
// Cosa compare e quando lo dicono i dati (data/waves.js); qui solo il ritmo.
// A inizio partita resta ferma ('idle') finché il player non ha la sua arma: begin() fa partire il conto alla rovescia.
import {R} from '../core.js';
import {game} from '../core/game.js';
import {ARCHETYPES} from '../data/archetypes.js';
import {FIRST_WAVE_DELAY, RANDOM_WAVE, SPECIAL_WAVES, WAVES, WAVE_PAUSE} from '../data/waves.js';
import {MERCHANT_DELAY} from '../data/tuning.js';
import {P} from '../entities/Player.js';
import {strike} from '../fx/lightning.js';
import {spawnEnemyAt} from '../entities/enemies/registry.js';
import {enemies} from '../entities/enemies/pool.js';
export class WaveDirector {
  constructor(waves = WAVES, random = RANDOM_WAVE, special = SPECIAL_WAVES) {
    this.waves = waves; this.random = random; this.special = special;
    this.wave = 1; this.phase = 'pause'; this.t = 0;
    this.cur = null; this.queue = []; this.spawnT = 0; this.full = false;
  }
  reset() { this.wave = 1; this.phase = 'idle'; this.t = 0; this.queue = []; }
  begin(delay = FIRST_WAVE_DELAY) { this.phase = 'pause'; this.t = delay; }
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
  start() {
    const w = this.cur = this.def(this.wave);
    this.queue = w.spawns.slice(); this.spawnT = w.intro || 0; this.full = false;
    this.phase = 'spawning';
    game.hud.banner(w.banner || 'Wave ' + this.wave);
    game.events.emit('waveStart', {wave: this.wave, id: w.id || null});
  }
  update(dt) {
    if (game.state !== 'play') return;
    if (this.phase === 'pause' && game.merchant.called) { this.phase = 'merchant'; this.t = MERCHANT_DELAY; }   // chiamato a ondata finita
    if (this.phase === 'pause') {
      this.t -= dt;
      if (this.t <= 0) this.start();
    } else if (this.phase === 'spawning') {
      const max = this.cur.max ?? Infinity, n = this.alive();
      // campo pieno: si aspetta; appena si libera un posto parte l'attesa del rinforzo
      if (n >= max) { this.full = true; this.spawnT = Math.max(this.spawnT, 0); }
      else {
        if (this.full) { this.full = false; const [r0, r1] = this.cur.reinforce || this.cur.delay; this.spawnT = r0 + Math.random() * (r1 - r0); }
        this.spawnT -= dt;
        if (this.spawnT <= 0 && this.queue.length) {
          const type = this.queue.shift(), [x, z] = this.spawnPoint();
          strike(x, z);
          spawnEnemyAt(type, x, z);
          const [d0, d1] = this.cur.delay;
          this.spawnT = d0 + Math.random() * (d1 - d0);
        }
      }
      if (!this.queue.length) this.phase = 'fighting';
    } else if (this.phase === 'fighting') {
      if (!enemies.some(e => e.active && e.st === 'ground')) {
        const done = {wave: this.wave, id: (this.cur && this.cur.id) || null};
        this.wave++; game.hud.setWave(this.wave);
        if (game.merchant.called) { this.phase = 'merchant'; this.t = MERCHANT_DELAY; }
        else { this.phase = 'pause'; this.t = WAVE_PAUSE; }
        game.hud.banner('Wave cleared');
        game.events.emit('waveCleared', done);
      }
    } else if (this.phase === 'merchant') {
      if (this.t > 0 && (this.t -= dt) <= 0) game.merchant.arrive(() => { this.phase = 'pause'; this.t = WAVE_PAUSE; });
    }
  }
}
