// Ritual — base dei favor: ogni favor ha i dati della sua scheda (data/favors.js) e un effetto (apply).
// max: livelli del favor (assente = evento singolo, senza livelli). level: livelli presi in questa partita.
// card(): come appare la scheda adesso (nome, icona, livello); un favor al massimo può diventare un'altra scheda.
export class Favor {
  constructor(def) { Object.assign(this, def); this.level = 0; }
  get maxed() { return !!this.max && this.level >= this.max; }
  get maxedCard() { return false; }                      // al massimo diventa un'altra scheda (es. Flame Storm)
  get available() { return true; }                     // può uscire adesso (es. Merchant: servono monete)
  get spent() { return this.maxed && !this.maxedCard; }   // al massimo e senza altra scheda: non esce più
  card() { return {id: this.id, name: this.name, desc: this.desc, icon: this.icon, level: this.level, max: this.max, move: this.move}; }
  choose() { if (this.max && !this.maxed) this.level++; this.apply(); }
  grant(n) { this.level = n; this.apply(); }   // direttamente al livello n, senza gli effetti della scelta
  apply() {}
  reset() { this.level = 0; }
}
