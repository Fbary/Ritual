// Ritual — una mossa d'arma (fendente, colpo d'elsa, ...).
// La esegue il player (Player.startAttack / attackStep): la mossa non sa quale tasto l'ha fatta partire,
// e il resto del gioco non sa quale arma sia: chiede solo alla mossa in corso.
// t = secondi dall'inizio della mossa, u = t / duration (0..1, per le pose).
//
// Una mossa è una tabella di fasi (static PHASES, core/StateMachine.js): la prima è quella di partenza, until dice a che
// secondo della mossa finisce, then dove porta. enter(a) e update(a, dt, {p, prev, t}) fanno il lavoro. Altri campi della fase:
//   clash: la lama può incrociare quella di un nemico
//   drive(a, p): la fase comanda la velocità del player (scatti); dura a.phaseT secondi (lo mette enter), poi then
//   stop: fase in cui si passa se il player viene interrotto (colpito, bordo, morte); senza, la fase va avanti
//   trail: la lama lascia il nastro (Weapon.trailTip)
import {StateMachine} from '../core/StateMachine.js';
import {resolveHit, Hit} from '../combat/Hit.js';
import {knockDir} from '../combat.js';
import {game} from '../core/game.js';
import {enemies} from '../entities/enemies/pool.js';
export class Attack {
  constructor(weapon, kind) {
    this.weapon = weapon;   // arma a cui appartiene
    this.kind = kind;       // nome della mossa ('slash', 'bash', ...): per eventi, test e favor
    const P = this.constructor.PHASES;
    this.phase = this.first = Object.keys(P)[0]; this.phaseT = 0;
    this.phases = new StateMachine(this, P, {key: 'phase', timer: 'phaseT', name: 'mossa ' + kind});
  }
  get p() { return this.weapon.owner; }
  get duration() { return 0.3; }
  get moveScale() { return 0.35; }   // velocità di camminata concessa durante la mossa
  get spentAt() { return 0.5; }      // u oltre cui l'arma passa "in ricarica" (lama bianca)
  get releaseAt() { return 0; }      // s: istante in cui la mossa secondaria parte (lampo all'impugnatura, fx/secondaryFlare.js); prima, la carica
  get cooldown() { return null; }    // s prima della mossa successiva; null = quello dell'arma
  start(p) { this.phases.go(this.first); this.begin(p); }
  begin(p) {}                        // appena partita: p.yaw è già orientato (mira assistita)
  step(p, prev, t) { this.phases.advance(t); this.phases.update(t - prev, {p, prev, t}); }
  pose(m, u) {}
  get driving() { return !!this.phases.def.drive; }   // sta comandando il movimento adesso
  drive(p, dt) {                     // true = la mossa comanda la velocità del player in questo frame
    const st = this.phases.def;
    if (!st.drive) return false;
    st.drive(this, p);
    if ((this.phaseT -= dt) <= 0) this.phases.go(st.then);
    return true;
  }
  stop(p) { const {stop} = this.phases.def; if (stop) this.phases.go(stop); }
  steer(p, dt, ix, iz) {}            // stick durante la mossa (di base: nessun effetto, la direzione resta quella d'inizio)
  get clashes() { return !!this.phases.def.clash; }
  get trails() { return !!this.phases.def.trail; }
  update(p, dt) {}                   // ogni frame, anche a mossa finita (dissolvenze degli effetti)
  reset(p) { this.phases.go(this.first); }   // nuova partita
  // colpo con danno a chi è nell'area (inside(nemico)), una volta per colpo (game.atkId): true se almeno uno è andato a segno
  strike(p, inside, kb) {
    let hit = false;
    for (const d of enemies) {
      if (!d.active || d.st !== 'ground' || d.hitId === game.atkId || !inside(d)) continue;
      d.hitId = game.atkId;
      const [kx, kz] = knockDir(p, d);
      if (resolveHit(new Hit(p, d, kx, kz, {kb, src: this})) === 'hit') hit = true;   // altrimenti parato (scudo, guardia, scontro di lame)
    }
    return hit;
  }
}
Attack.PHASES = {move: {}};
// colpi di lama della combo (fendente, rovescio, chiusura, affondo): la lama incrocia quelle nemiche dalla partenza fino a
// activeEnd, colpisce a hitAt e da lì respinge le frecce, fino a poco dopo activeEnd. La mossa dà hitAt, activeEnd, hit(p), deflect()
export const BLADE_PHASES = {
  windup: {until: a => a.hitAt, then: 'cut', clash: true},
  cut:    {until: a => a.activeEnd, then: 'through', clash: true, enter: a => a.hit(a.p), update: a => a.deflect()},
  through: {until: a => a.activeEnd + 0.05, then: 'recover', update: a => a.deflect()},
  recover: {},
};
