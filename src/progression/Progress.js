// Ritual — progressi tra una partita e l'altra: God's Requests (achievement), God's Champions (boss sconfitti), statistiche.
// Le regole sono righe di data/codex.js: qui si ascoltano gli eventi che chiedono, si contano e si salva (core/save.js).
// Annuncia requestDone {request} e championDefeated {champion, first}: premi, scritte e suoni si agganciano a quelli.
import {game} from '../core/game.js';
import {flush, profile, touch} from '../core/save.js';
import {runStats} from '../game.js';
export class Progress {
  // save: profilo da aggiornare (di base quello salvato)
  constructor(requests, champions, save = profile) {
    this.requests = requests; this.champions = champions; this.save = save;
    this.run = {};   // conti delle richieste "in una sola partita" (perRun): non si salvano
    this.off = [];   // iscrizioni agli eventi
    const ids = new Set();
    for (const x of [...requests, ...champions]) { if (ids.has(x.id)) throw new Error('codex: id ripetuto ' + x.id); ids.add(x.id); }
    this.listen('runStart', () => { this.run = {}; });
    this.listen('runEnd', r => this.endRun(r));
    this.listen('bossDefeated', d => this.beaten(d.enemy.type));
    for (const q of requests) {
      if (!q.on) continue;   // segnaposto: nessuna regola ancora
      if (!(q.goal > 0)) throw new Error('codex: goal mancante in ' + q.id);
      if (q.reset) for (const ev of [q.reset].flat()) this.listen(ev, () => this.set(q, 0));
      for (const ev of [q.on].flat()) this.listen(ev, d => this.count(q, d));
    }
    this.listen('runEnd', flush);   // per ultimo: dopo i conti di fine partita
  }
  listen(ev, fn) { this.off.push(game.events.on(ev, d => { if (!game.debugRun) fn(d); })); }   // una partita di prova (Debug) non conta
  dispose() { for (const f of this.off) f(); this.off.length = 0; }
  // richieste
  done(id) { const r = this.save.requests[id]; return !!r && !!r.done; }
  n(q) { return this.done(q.id) ? q.goal : (q.perRun ? this.run[q.id] : (this.save.requests[q.id] || {}).n) || 0; }   // fatti finora
  set(q, n) {
    if (this.done(q.id) || n === this.n(q)) return;
    if (q.perRun) this.run[q.id] = n; else { this.save.requests[q.id] = {n}; touch(); }
  }
  count(q, d) {
    if (this.done(q.id)) return;
    const run = runStats();
    if (q.when && !q.when(d, run)) return;
    const v = q.value ? q.value(d, run) : 1, n = q.best ? Math.max(this.n(q), v) : this.n(q) + v;
    if (n < q.goal) { this.set(q, n); return; }
    this.save.requests[q.id] = {n: q.goal, done: true}; touch(); flush();
    game.events.emit('requestDone', {request: q});
  }
  // campioni
  defeated(id) { return this.save.champions[id] || 0; }
  beaten(type) {
    const c = this.champions.find(c => c.boss === type); if (!c) return;
    const n = this.save.champions[c.id] = this.defeated(c.id) + 1; touch(); flush();
    game.events.emit('championDefeated', {champion: c, first: n === 1});
  }
  // statistiche di sempre
  endRun(r) {
    const s = this.save.stats;
    s.runs++; s.kills += r.kills; s.time += r.time;
    s.bestWave = Math.max(s.bestWave, r.wave); s.bestLevel = Math.max(s.bestLevel, r.level); touch();
  }
}
