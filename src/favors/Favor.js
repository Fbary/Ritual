// Ritual — base dei favor: ogni favor ha i dati della sua scheda (data/favors.js) e un effetto (apply)
export class Favor {
  constructor(def) { Object.assign(this, def); }
  apply() {}
}
