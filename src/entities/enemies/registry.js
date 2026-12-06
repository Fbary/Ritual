// Ritual — classi degli archetipi e pool dei nemici
const ENEMY_CLASSES = {fighter: Fighter, archer: Archer, knight: Knight, slime: Slime};
const enemies = [];
// riusa un nemico inattivo dello stesso tipo, altrimenti ne crea uno nuovo
function getEnemy(type) {
  let e = enemies.find(x => !x.active && x.type === type);
  if (!e) { e = new ENEMY_CLASSES[type](); enemies.push(e); }
  return e;
}
function spawnEnemyAt(type, x, z) { getEnemy(type).spawn(x, z); }
