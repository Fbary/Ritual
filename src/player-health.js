// Ritual — vita del player (cuori del HUD) e morte
import {game} from './core/game.js';
import {P} from './entities/Player.js';
import {emitBlood, emitFountain} from './fx/blood.js';
import {launchPiece, launchTop} from './fx/gore.js';
import {legRig} from './entities/death.js';
import {startDeathBlood} from './fx/deathBlood.js';
import {HERO_HIP} from './entities/hero.js';
import {guardClear} from './entities/guard.js';
import {setImpact, slowmo} from './core/juice.js';

// ---------- vita del player (cuori) ----------
export const MAX_HP = 3;                 // parametro espandibile
game.maxHp = MAX_HP;                // MAX_HP + livello dell'upgrade Max Health
game.hp = MAX_HP; game.hpShown = MAX_HP;   // hpShown: cuori pieni disegnati (quelli in volo non contano ancora)
game.events.on('playerDamaged', hit => damagePlayer(hit));   // colpo subito (Player.hurt)
export function damagePlayer(hit) {
  game.hp -= hit.dmg; game.hpShown = Math.min(game.hp, game.hpShown);
  game.hud.renderHearts(game.hp);
  if (game.hp <= 0) killPlayer(hit);
}
// ucciso da un colpo d'arma da taglio (spada di Fighter o Knight; non frecce, non slime): tagliato a metà all'anca
export const cutByWeapon = hit => !!(hit && !hit.ranged && hit.attacker && hit.attacker.m && hit.attacker.m.bladeMat);
// morte: hitstop lungo, rallentatore dedicato, zoom sul corpo che vola via e sbatte a terra, spada che schizza lontano.
// Da un'arma da taglio (cutByWeapon) il player è diviso all'anca come un Fighter: le gambe restano lì e cadono,
// il busto vola via (la camera lo segue) perdendo sangue dal taglio
const DEATH_SLOW_T = 1.1, DEATH_SLOW_SCALE = 0.18, DEATH_ZOOM = 0.42, DEATH_KB = 8;
function killPlayer(hit) {
  P.st = 'dead'; P.deadT = 0; game.state = 'fall';
  P.setDeadEyes(true);   // occhi a X, come i nemici
  guardClear(P);
  P.stopAttackMotion(); P.atkT = -1; P.inv = 0; P.landed = 0; P.deadLand = -1; P.flash = 0.05;
  startDeathBlood();   // schizzi all'impatto, strisciata e pozza dove si ferma (fx/deathBlood.js)
  const vl = Math.hypot(P.vel.x, P.vel.z);
  const kx = vl > 0.01 ? P.vel.x / vl : -Math.sin(P.yaw), kz = vl > 0.01 ? P.vel.z / vl : -Math.cos(P.yaw);
  P.yaw = Math.atan2(-kx, -kz);                     // guarda da dove è arrivato il colpo: cade all'indietro
  P.vel.set(kx * DEATH_KB, 7, kz * DEATH_KB); P.pos.y = 0.01;
  emitBlood(P.pos.x, 1.6, P.pos.z, kx, kz, 34);
  emitFountain(P.pos.x, 1.7, P.pos.z, 14);
  launchPiece(P.m.sword, -kx * 0.4 + kz * 0.8, -kz * 0.4 - kx * 0.8, 0.06, false, 0.8);
  P.cut = cutByWeapon(hit);
  if (P.cut) {
    launchTop(P, kx, kz, 'legs', 0.12).crumple = legRig(P.m);   // le gambe: un passo indietro, poi crollano sulle ginocchia
    P.m.legL.visible = P.m.legR.visible = false;          // sul player resta il busto
    emitFountain(P.pos.x, HERO_HIP * 1.35, P.pos.z, 18);
    emitBlood(P.pos.x, HERO_HIP * 1.35, P.pos.z, kx, kz, 20);
    P.bleedT = 0;
  }
  setImpact(0.24, 0.6);
  slowmo(DEATH_SLOW_T, DEATH_SLOW_SCALE); game.camZoomTo = DEATH_ZOOM;
  game.screenFx.death();
  game.killedBy = hit && hit.attacker && hit.attacker.type || null;   // archetipo che ha dato il colpo di morte (riepilogo, achievement)
  game.events.emit('playerKilled', {by: game.killedBy, cut: P.cut});
}
