// Ritual — stati temporanei sui personaggi (congelato, furia, ...)
// Uno stato ha una durata (t: secondi rimasti) e può:
// - dare dei flag letti dal combattimento: 'defenseless' (non para), 'unblockable' (i suoi colpi non si parano), 'immune' (non subisce colpi)
// - prendere il controllo del personaggio al posto della sua IA (controls = true, vedi control())
// - colorare il modello (tint) e aggiornare i propri effetti visivi (render)
export class StatusEffect {
  constructor(id, duration) { this.id = id; this.t = duration; this.flags = []; this.controls = false; this.speed = 1; }   // speed: moltiplicatore del movimento
  onApply(owner) {}
  onRemove(owner) {}
  update(owner, dt) {}          // ogni frame
  control(owner, dt) {}         // al posto di step() se controls è true
  tint(mats) {}                 // colore del modello (se non sta lampeggiando per un colpo)
  render(owner) {}
}
// gli stati attivi di un personaggio; uno stato con lo stesso id sostituisce il precedente
export class StatusSet {
  constructor(owner) { this.owner = owner; this.list = []; }
  get(id) { return this.list.find(s => s.id === id) || null; }
  has(id) { return this.list.some(s => s.id === id); }
  time(id) { const s = this.get(id); return s ? s.t : 0; }
  hasFlag(f) { return this.list.some(s => s.flags.includes(f)); }
  get speed() { return this.list.reduce((k, s) => k * s.speed, 1); }   // es. Freeze: 0.5
  controller() { return this.list.find(s => s.controls) || null; }
  add(s) {
    if (this.owner.rejects && this.owner.rejects(s)) return null;   // es. Sorcerer appena rotta la bolla: nessuno stato
    const old = this.get(s.id);
    if (old) this.list.splice(this.list.indexOf(old), 1);   // riapplicato: riparte da capo
    this.list.push(s); s.onApply(this.owner);
    return s;
  }
  remove(s) {
    if (typeof s === 'string') s = this.get(s);
    const i = this.list.indexOf(s); if (i < 0) return;
    this.list.splice(i, 1); s.onRemove(this.owner);
  }
  clear() { for (const s of [...this.list]) this.remove(s); }
  update(dt) { for (const s of [...this.list]) s.update(this.owner, dt); }
  tint(mats) { for (const s of this.list) s.tint(mats); }
  render() { for (const s of [...this.list]) s.render(this.owner); }   // (uno stato può togliersi mentre disegna)
}
