// Ritual — macchina a stati: un comportamento è una tabella di stati, ognuno con ciò che fa e dove porta.
//   stato: {t, then, enter(o, from), update(o, dt, ctx), exit(o, to), ...}
//   t: durata (s): entrando, il timer del proprietario riparte da t (go(nome, t) la sostituisce per quel passaggio)
//   then: stato in cui si passa quando il timer arriva a 0 (dopo update)
//   until: al posto di t, l'istante in cui lo stato finisce su un orologio del proprietario (un numero o una funzione del
//     proprietario): lo controlla advance(orologio), che può attraversare più stati in un fotogramma (mosse d'arma, weapons/Attack.js)
//   enter / exit: all'ingresso / all'uscita, da qualunque parte si arrivi o si vada
//   update: ogni fotogramma; restituisce il nome dello stato successivo (o niente), oppure chiama go() da sé
//   Altri campi (es. pose) li legge il proprietario.
// Lo stato corrente e il timer restano campi del proprietario (key / timer, es. e.ai / e.aiT): chiunque li legge,
// ma si cambiano solo con go(), che controlla che lo stato esista.
export class StateMachine {
  constructor(owner, states, {key = 'state', timer = 't', name = 'stati'} = {}) {
    this.o = owner; this.states = states; this.key = key; this.timer = timer; this.name = name;
  }
  get current() { return this.o[this.key]; }
  get def() { return this.states[this.o[this.key]]; }
  go(name, t) {
    const st = this.states[name];
    if (!st) throw new Error(this.name + ': stato sconosciuto "' + name + '"');
    const o = this.o, from = o[this.key], old = this.states[from];
    if (old && old.exit) old.exit(o, name);
    o[this.key] = name;
    if (t != null || st.t != null) o[this.timer] = t ?? st.t;
    if (st.enter) st.enter(o, from);
  }
  update(dt, ctx) {
    const o = this.o, s0 = o[this.key], st = this.states[s0];
    if (!st) throw new Error(this.name + ': stato sconosciuto "' + s0 + '"');
    const next = st.update ? st.update(o, dt, ctx) : null;
    if (o[this.key] !== s0) return;                 // update (o un colpo durante update) ha già cambiato stato
    if (next) this.go(next);
    else if (st.then && st.until == null && o[this.timer] <= 0) this.go(st.then);
  }
  advance(clock) {
    const o = this.o;
    for (let st = this.def; st.until != null && clock >= (typeof st.until === 'function' ? st.until(o) : st.until); st = this.def) this.go(st.then);
  }
}
