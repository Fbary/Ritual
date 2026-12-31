// Ritual — effetti del martello mentre gira: la testa alza polvere dal pavimento, lanciata in avanti nel verso del giro
// (il colpo a terra ha i suoi sbuffi all'impatto: dust.slamDust da Hammer.burst; il nastro sulla testa è in fx/bladeTrail.js).
import {P} from '../entities/Player.js';
import {puff} from './dust.js';
import {system} from '../core/systems.js';

const RATE = 45;   // sbuffi al secondo sotto la testa
const HEAD = -1.55;
const V = new THREE.Vector3();
let acc = 0;
// dopo che il player ha preso posa e posizione (update.js, con la scia della lama)
export function updateHammerFx(dt) {
  const w = P.weapon, spin = w.id === 'hammer' && w.attacks.secondary;
  if (!spin || !P.attacking || P.attack !== spin || !spin.spinning || P.st !== 'ground') { acc = 0; return; }
  P.m.g.updateMatrixWorld(true);
  const h = w.mesh.localToWorld(V.set(0, HEAD, 0));
  const dx = h.x - P.pos.x, dz = h.z - P.pos.z, d = Math.hypot(dx, dz) || 1, tx = dz / d, tz = -dx / d;   // tangente (giro orario)
  for (acc += dt * RATE; acc >= 1; acc--)
    puff(h.x + (Math.random() - 0.5) * 0.3, h.z + (Math.random() - 0.5) * 0.3, tx * 2.2 + dx / d * 1.2, tz * 2.2 + dz / d * 1.2, 0.45);
}
export function resetHammerFx() { acc = 0; }
// registro dei sistemi (core/systems.js): aggiornamento e pulizia a ogni nuova partita
system({name: 'hammerFx', phase: 'post', order: 30, update: updateHammerFx, reset: resetHammerFx});
