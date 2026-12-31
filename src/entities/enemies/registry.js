// Ritual — classi degli archetipi e pool dei nemici
import {Fighter} from './Fighter.js';
import {Slime} from './Slime.js';
import {Knight} from './Knight.js';
import {Archer} from './Archer.js';
import {Sorcerer} from './Sorcerer.js';
import {enemies} from './pool.js';
const ENEMY_CLASSES = () => ({fighter: Fighter, archer: Archer, knight: Knight, slime: Slime, sorcerer: Sorcerer});   // pigro: niente riferimenti durante i cicli di import
// riusa un nemico inattivo dello stesso tipo, altrimenti ne crea uno nuovo
function getEnemy(type) {
  let e = enemies.find(x => !x.active && x.type === type);
  if (!e) { e = new (ENEMY_CLASSES()[type])(); enemies.push(e); }
  return e;
}
export function spawnEnemyAt(type, x, z) { getEnemy(type).spawn(x, z); }
