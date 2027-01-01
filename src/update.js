// Ritual — un fotogramma di gioco: l'ordine dei passi. Cosa succede in ogni passo sta nel suo modulo.
import {game} from './core/game.js';
import {updateSystems} from './core/systems.js';
import {collideBodies} from './entities/collide.js';
import {enemies} from './entities/enemies/pool.js';
import {P} from './entities/Player.js';
import {updatePlayer} from './entities/playerStates.js';
import {strikeLight} from './fx/glow.js';
import {followCamera} from './render/followCamera.js';
import {clouds} from './render/world.js';
export function update(dt) {
  updatePlayer(dt);

  game.waves.update(dt);
  game.merchant.update(dt);
  game.potions.update(dt);
  updateSystems('fx', dt);            // particelle, pickup, scie, tempeste... (core/systems.js)
  if (strikeLight.intensity < 0.05) strikeLight.color.setHex(0xbfe6ff);
  P.statuses.update(dt);              // furia
  P.weapon.update(P, dt);             // effetti dell'arma (scie, fronte d'urto, lama che brilla)
  game.arming.updateFx(dt);
  updateSystems('projectiles', dt);   // frecce, sfere
  for (const e of enemies) if (e.active) e.update(dt);

  collideBodies();
  P.syncModel(dt);
  for (const e of enemies) e.syncModel(dt);
  updateSystems('post', dt);          // scie e polvere dell'arma: dopo posa e posizione del player, la scia segue la lama di questo fotogramma

  followCamera(dt);
  const ready = P.recharge();
  if (!game.merchant.driveButton()) game.hud.setCooldown(ready);   // vicino a un pilastro il pulsante compra
  clouds.rotation.y += dt * 0.006;    // la coltre deriva lentamente attorno al pilastro
}
