// Ritual — pozioni attive (comprate dal mercante): cariche, effetti, pillole nell'HUD e segni sul personaggio.
// Strength: l'attacco che va a segno fa il doppio del danno a tutti quelli che colpisce. Elemental: l'attacco applica gli elementi presi
// al 100%. Ognuna consuma una carica per attacco a segno (non per nemico). Magnet: per qualche ondata il loot si attira da più lontano,
// e a fine ondata tutto quello che è a terra vola al player; consuma una carica a ogni ondata superata.
// Le cariche non scorrono col tempo: pause, scelte dei favor e negozio non le toccano. Si azzerano a ogni partita.
import {game} from '../core/game.js';
import '../core/events.js';
import {POTIONS} from '../data/potions.js';
import {LOOT_VACUUM_T, MAGNET_POTION_MULT, POTION_LOW, STRENGTH_MULT} from '../data/tuning.js';
import {potionSvg} from '../ui/icons.js';
import {P} from '../entities/Player.js';
import {emitSparks} from '../combat.js';
import {emitPuff} from '../fx/fire.js';
import {scene} from '../render/world.js';
import {camera} from '../render/camera.js';
import {vacuumLoot} from './pickups.js';

const ORDER = ['strength', 'elemental', 'magnet'];
const ELEMENT_FX = [['fire', () => game.flameLv], ['frost', () => game.iceLv], ['spark', () => game.thunderLv]];
// cerchio dorato a terra: il raggio di raccolta della Magnet
const ringMat = new THREE.MeshBasicMaterial({color: 0xf2c64a, transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide});
const ring = new THREE.Mesh(new THREE.RingGeometry(0.94, 1, 48), ringMat);
ring.rotation.x = -Math.PI / 2; ring.position.y = 0.04; ring.visible = false; scene.add(ring);

// stessa esecuzione dello stesso colpo (scosse del martello e colpi della raffica sono esecuzioni a sé)
const sameAttack = (a, src) => a && a.src === src && a.swing === src.swing && a.idx === src.hitIdx && a.n === src.n;

export class Potions {
  constructor() {
    this.el = document.getElementById('potions');
    this.count = {}; this.last = {}; this.fxT = 0;
    game.events.on('waveCleared', () => this.waveCleared());
    this.reset();
  }
  reset() {
    for (const id of ORDER) { this.count[id] = 0; this.last[id] = null; }
    P.stats.remove('potion-magnet'); ring.visible = false;
    this.render();
  }
  has(id) { return this.count[id] > 0; }
  // in vendita adesso
  ok(id) { return POTIONS[id].ok(); }
  add(id) {
    this.count[id] += POTIONS[id].charges;
    if (id === 'magnet') P.stats.add('potion-magnet', [{stat: 'magnet', mult: MAGNET_POTION_MULT}]);
    this.render(); this.bump(id);
    game.events.emit('potionAdded', {id});
  }
  // un colpo del player sta per andare a segno (resolveHit): Strength raddoppia il danno, Elemental rende certi gli elementi
  onPlayerHit(hit) {
    if (!hit.src || hit.attacker !== P) return;
    if (this.spend('strength', hit.src)) {
      hit.dmg = STRENGTH_MULT;
      const t = hit.target.pos; emitSparks(t.x, 1.3, t.z, 14);
    }
    if (this.spend('elemental', hit.src)) hit.sure = true;
  }
  // la carica la paga il primo nemico colpito dall'attacco; gli altri colpiti dallo stesso attacco ne godono gratis
  spend(id, src) {
    if (sameAttack(this.last[id], src)) return true;
    if (!(this.count[id] > 0)) return false;
    this.last[id] = {src, swing: src.swing, idx: src.hitIdx, n: src.n};
    this.count[id]--; this.changed(id);
    return true;
  }
  waveCleared() {
    if (!this.has('magnet')) return;
    vacuumLoot(LOOT_VACUUM_T);
    this.count.magnet--;
    if (!this.count.magnet) P.stats.remove('potion-magnet');
    this.changed('magnet');
  }

  // ---------- HUD: una pillola per pozione attiva, sotto cuori e scudi ----------
  render() {
    const on = ORDER.filter(id => this.count[id] > 0);
    this.el.hidden = !on.length;
    this.el.innerHTML = on.map(id => `<div class="pot${this.low(id) ? ' low' : ''}" data-id="${id}">${potionSvg(id)}<b>${this.count[id]}</b><small>${POTIONS[id].unit}</small></div>`).join('');
  }
  low(id) { return this.count[id] <= POTION_LOW[POTIONS[id].unit]; }
  pill(id) { return this.el.querySelector(`.pot[data-id="${id}"]`); }
  bump(id) { const p = this.pill(id); if (p) { p.classList.remove('bump'); void p.offsetWidth; p.classList.add('bump'); } }
  changed(id) {
    const p = this.pill(id);
    if (!p) return this.render();
    if (this.count[id] > 0) { p.querySelector('b').textContent = this.count[id]; p.classList.toggle('low', this.low(id)); this.bump(id); return; }
    p.classList.add('end');                                     // finita: la pillola si rimpicciolisce e svanisce
    setTimeout(() => { if (!(this.count[id] > 0)) this.render(); }, 320);
  }
  // comprata dal mercante: la boccetta vola dal pilastro alla sua pillola
  fly(id, x, y, z) {
    const p = this.pill(id); if (!p) return;
    const v = new THREE.Vector3(x, y, z).project(camera), r = p.querySelector('svg').getBoundingClientRect();
    const f = document.createElement('div'); f.className = 'flypot'; f.innerHTML = potionSvg(id);
    f.style.transform = `translate(${(v.x + 1) / 2 * innerWidth - 15}px,${(1 - v.y) / 2 * innerHeight - 17}px) scale(1.8)`;
    document.body.appendChild(f); p.style.visibility = 'hidden';
    requestAnimationFrame(() => requestAnimationFrame(() => { f.style.transform = `translate(${r.left}px,${r.top}px) scale(1)`; }));
    setTimeout(() => { f.remove(); p.style.visibility = ''; this.bump(id); }, 520);
  }

  // ---------- segni sul personaggio ----------
  update(dt) {
    const ground = P.st === 'ground' && game.state === 'play';
    ring.visible = ground && this.has('magnet');
    if (ring.visible) { const r = P.stats.get('magnet'); ring.scale.set(r, r, 1); ring.position.x = P.pos.x; ring.position.z = P.pos.z; }
    if (!ground || (this.fxT -= dt) > 0) return;
    this.fxT = 0.09;
    const a = Math.random() * Math.PI * 2, x = P.pos.x + Math.sin(a) * 0.55, z = P.pos.z + Math.cos(a) * 0.55, y = 0.6 + Math.random() * 1.3;
    if (this.has('strength') && Math.random() < 0.7) emitPuff('steel', x, y, z, 0, 0.6, 0, 0.35, 0.09);
    if (this.has('elemental')) {
      const els = ELEMENT_FX.filter(([, lv]) => lv() > 0);
      if (els.length && Math.random() < 0.7) { const pal = els[Math.floor(Math.random() * els.length)][0]; emitPuff(pal, P.pos.x - Math.sin(a) * 0.5, y, P.pos.z - Math.cos(a) * 0.5, 0, 0.8, 0, 0.35, 0.12); }
    }
  }
}
