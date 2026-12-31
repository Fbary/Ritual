// Ritual — arma del player: due mosse (primaria = tocco, secondaria = tenuto premuto), cooldown condiviso,
// statistiche di base e aspetto (pronta / in ricarica). La secondaria si annuncia sempre con il bagliore all'impugnatura (Weapon.flare). Le sottoclassi (Sword, ...) riempiono attacks.
// Le statistiche vanno nelle Stats del player all'equip: favor e stati ci aggiungono i loro modificatori.
// Combo (potenziamenti dai favor): combo = [colpo 1, colpo 2, colpo 3] del primario, steps = quanti sono sbloccati.
// Un tocco dopo COMBO_AT del colpo in corso (o entro COMBO_GRACE dalla sua fine) fa partire il successivo senza aspettare
// il cooldown; vale anche per il tenuto, che chiude la combo con la secondaria. I colpi della combo chiamano chainStart
// all'inizio e chainBreak se interrotti (colpito, scontro di lame, bordo).
// La combo è una macchina a stati (CHAIN, stato in chain, si cambia con combo.go): off, strike (un colpo in corso), broken
// (interrotto: non si concatena più), grace (colpo finito: finestra breve per il successivo).
import {StateMachine} from '../core/StateMachine.js';
import {COMBO_AT, COMBO_GRACE} from '../data/tuning/weapons.js';
import {tiersOf} from '../data/weaponLevels.js';
import {SecondaryFlare} from '../fx/secondaryFlare.js';
// open: da qui si può concatenare il colpo seguente · ctx {p, on}: on = il player sta eseguendo un colpo della combo
const CHAIN = {
  off:    {enter: w => { w.chainIdx = -1; }},
  strike: {open: p => p.atkT >= p.attack.duration * COMBO_AT, update: (w, dt, {p, on}) => on ? null : p.attacking ? 'off' : 'grace'},
  broken: {update: (w, dt, {on}) => on ? null : 'off'},
  grace:  {t: COMBO_GRACE, then: 'off', open: p => !p.attacking, update: (w, dt, {p}) => { w.chainT -= dt; return p.attacking ? 'off' : null; }},
};
export class Weapon {
  constructor(owner, id, {cooldown, stats}) {
    this.owner = owner; this.id = id;
    this.cooldown = cooldown;     // s tra due mosse (qualsiasi)
    this.baseStats = stats;       // {atkRange, atkArc, aimRange, ...}
    this.attacks = {};            // {primary: Attack, secondary: Attack, ...}: tutte le mosse (update e reset)
    this.ready = true;
    this.twoHanded = false;       // a due mani: lo scudo va sulla schiena
    this.combo = null;
    this.levels = {primary: 0, secondary: 0};   // livelli dei favor dell'arma, per mossa (data/favors.js: weapon, move)
    this.tiers = {primary: tiersOf(id, 'primary'), secondary: tiersOf(id, 'secondary')};   // valori a ogni livello (data/weaponLevels.js)
    this.chainIdx = -1; this.chain = 'off'; this.chainT = 0;   // colpo della combo a cui si è arrivati, stato, tempo della finestra
    this.chains = new StateMachine(this, CHAIN, {key: 'chain', timer: 'chainT', name: 'combo'});
    this.flare = new SecondaryFlare();   // la mossa secondaria di ogni arma si annuncia con il bagliore all'impugnatura
  }
  // livello del favor di una mossa ('primary' / 'secondary'): lo scrivono i favor (favors/SwordFavor.js), le mosse lo leggono
  setLevel(move, n) {
    if (!(move in this.levels)) throw new Error('mossa senza livelli: ' + move);
    if (!this.tiers[move][n]) throw new Error('livello inesistente: ' + this.id + ' ' + move + ' ' + n);
    this.levels[move] = n;
  }
  level(move) { return this.levels[move]; }
  // i valori della mossa al livello di adesso
  tier(move) { return this.tiers[move][this.levels[move]]; }
  get steps() { return this.tier('primary').steps ?? 1; }   // colpi della combo sbloccati
  get grip() { return null; }
  get runGrip() { return null; }   // impugnatura in corsa (entities/guard.js, entities/run.js): null = resta grip
  trailTip(attack) { return null; }   // scia della lama (fx/bladeTrail.js) per questa mossa: {obj, tip, base, width, sparks?} o null   // impugnatura in guardia (entities/guard.js): null = la presa di sempre
  chainStart(a) { this.chainIdx = this.combo.indexOf(a); this.chains.go('strike'); }
  chainBreak() { if (this.chain !== 'off') this.chains.go('broken'); }
  // si può concatenare adesso il colpo successivo della combo?
  chainOpen(p) {
    const {open} = this.chains.def;
    return !!open && this.chainIdx < this.steps - 1 && p.stun <= 0 && open(p);
  }
  attack(slot) {
    if (slot === 'primary' && this.combo) return this.combo[this.chainOpen(this.owner) ? this.chainIdx + 1 : 0];
    return this.attacks[slot] || this.attacks.primary;
  }
  equip(p) { for (const [k, v] of Object.entries(this.baseStats)) p.stats.setBase(k, v); }
  show(on) {}   // mostra / nasconde la mesh dell'arma nella mano del player (P.m.sword)
  setReady(ready) { this.ready = ready; }
  idlePose(p, amt) { p.idleSwordPose(amt); }
  update(p, dt) {
    for (const a of Object.values(this.attacks)) a.update(p, dt);
    this.flare.update(p, this.attacks.secondary, dt);
    if (this.combo) this.chains.update(dt, {p, on: p.attacking && this.combo.includes(p.attack)});
  }
  reset(p) {
    for (const a of Object.values(this.attacks)) a.reset(p);
    this.flare.reset();
    this.setReady(true);
    this.chains.go('off');
  }
}
