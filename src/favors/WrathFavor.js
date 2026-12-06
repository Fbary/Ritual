// Ritual — Wrath: furia sul player (immortale, fendente più ampio, colpi che non si parano)
class WrathFavor extends Favor {
  apply() {
    P.statuses.add(new Wrath());
    emitEnergy(P.pos.x, P.pos.z, 40, 1, 8);
    emitSparks(P.pos.x, 1.4, P.pos.z, 16);
    game.screenFx.flash('radial-gradient(ellipse at center,rgba(255,60,30,.15) 30%,rgba(200,10,10,.7) 100%)');
    shake = Math.max(shake, 0.3);
  }
}
