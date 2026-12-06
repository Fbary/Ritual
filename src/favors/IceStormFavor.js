// Ritual — Ice Storm: folata istantanea, tutti i nemici a terra congelati nello stesso momento
class IceStormFavor extends Favor {
  apply() {
    for (const e of enemies) if (e.active && e.st === 'ground') e.statuses.add(new Frozen());
    game.screenFx.flash('radial-gradient(ellipse at center,rgba(160,225,255,.35) 20%,rgba(90,190,255,.75) 100%)');
    game.screenFx.windPass();
    shake = Math.max(shake, 0.25);
  }
}
