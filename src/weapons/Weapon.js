// Ritual — arma del player: due mosse (primaria = tocco, secondaria = tenuto premuto), cooldown condiviso,
// statistiche di base e aspetto (pronta / in ricarica). Le sottoclassi (Sword, ...) riempiono attacks.
// Le statistiche vanno nelle Stats del player all'equip: favor e stati ci aggiungono i loro modificatori.
export class Weapon {
  constructor(owner, id, {cooldown, stats}) {
    this.owner = owner; this.id = id;
    this.cooldown = cooldown;     // s tra due mosse (qualsiasi)
    this.baseStats = stats;       // {atkRange, atkArc, aimRange, ...}
    this.attacks = {};            // {primary: Attack, secondary: Attack}
    this.ready = true;
    this.twoHanded = false;       // a due mani: lo scudo va sulla schiena
  }
  attack(slot) { return this.attacks[slot] || this.attacks.primary; }
  equip(p) { for (const [k, v] of Object.entries(this.baseStats)) p.stats.setBase(k, v); }
  show(on) {}   // mostra / nasconde la mesh dell'arma nella mano del player (P.m.sword)
  setReady(ready) { this.ready = ready; }
  idlePose(p, amt) { p.idleSwordPose(amt); }
  update(p, dt) { for (const a of Object.values(this.attacks)) a.update(p, dt); }
  reset(p) { for (const a of Object.values(this.attacks)) a.reset(p); this.setReady(true); }
}
