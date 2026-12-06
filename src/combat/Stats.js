// Ritual — statistiche con modificatori
// Ogni statistica ha un valore base (impostato da dati e power-up) e modificatori temporanei (favor, stati):
// valore = base × mult + add, per ogni modificatore. Un modificatore appartiene a una sorgente (es. 'wrath')
// e si toglie insieme a lei.
export class Stats {
  constructor(base) { this.base = Object.assign({}, base); this.mods = []; }
  setBase(stat, v) { this.base[stat] = v; }
  get(stat) {
    let v = this.base[stat];
    for (const m of this.mods) if (m.stat === stat) v = v * (m.mult ?? 1) + (m.add ?? 0);
    return v;
  }
  // mods: [{stat, mult?, add?}]; sostituisce quelli già presenti della stessa sorgente
  add(source, mods) { this.remove(source); for (const m of mods) this.mods.push(Object.assign({source}, m)); }
  remove(source) { this.mods = this.mods.filter(m => m.source !== source); }
}
