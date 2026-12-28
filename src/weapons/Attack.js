// Ritual — una mossa d'arma (fendente, colpo d'elsa, ...).
// La esegue il player (Player.startAttack / attackStep): la mossa non sa quale tasto l'ha fatta partire,
// e il resto del gioco non sa quale arma sia: chiede solo alla mossa in corso.
// t = secondi dall'inizio della mossa, u = t / duration (0..1, per le pose).
export class Attack {
  constructor(weapon, kind) {
    this.weapon = weapon;   // arma a cui appartiene
    this.kind = kind;       // nome della mossa ('slash', 'bash', ...): per eventi, test e favor
  }
  get duration() { return 0.3; }
  get moveScale() { return 0.35; }   // velocità di camminata concessa durante la mossa
  get spentAt() { return 0.5; }
  get releaseAt() { return 0; }      // s: istante in cui la mossa secondaria parte (lampo all'impugnatura, fx/secondaryFlare.js); prima, la carica
  get cooldown() { return null; }    // s prima della mossa successiva; null = quello dell'arma      // u oltre cui l'arma passa "in ricarica" (lama bianca)
  begin(p) {}                        // appena partita: p.yaw è già orientato (mira assistita)
  step(p, prev, t) {}                // eventi a tempo: si confronta prev < X <= t
  pose(m, u) {}
  drive(p, dt) { return false; }     // true = la mossa comanda la velocità del player in questo frame (scatti)
  get driving() { return false; }    // sta comandando il movimento adesso
  stop(p) {}                         // interrotta (colpito, bordo, morte): ferma il proprio movimento
  steer(p, dt, ix, iz) {}            // stick durante la mossa (di base: nessun effetto, la direzione resta quella d'inizio)
  clashes(t) { return false; }       // lama attiva: può incrociare quella di un nemico
  update(p, dt) {}                   // ogni frame, anche a mossa finita (dissolvenze degli effetti)
  reset(p) {}                        // nuova partita
}
