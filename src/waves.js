// Ritual — ondate
// (script classico: condivide lo scope globale con gli altri file di src/, caricati in ordine da index.html)

// ---------- ondate ----------
// lista di preset: per ora uno solo, ripetuto all'infinito
// prime wave fisse, poi RANDOM_WAVE_SIZE nemici pescati a caso dal pool degli archetipi
const WAVES = [
  {spawns: ['fighter', 'fighter', 'slime'], delay: [0.2, 0.6]},
  {spawns: ['fighter', 'archer', 'archer', 'archer'], delay: [0.2, 0.6]},
  {spawns: ['archer', 'archer', 'knight'], delay: [0.2, 0.6]},
];
const RANDOM_WAVE_SIZE = 5, ARCHETYPES = ['fighter', 'archer', 'knight', 'slime'];
const WAVE_MAX = {knight: 2};   // tetto per archetipo nelle wave casuali
function randomSpawns() {
  const out = [], count = {};
  while (out.length < RANDOM_WAVE_SIZE) {
    const pool = ARCHETYPES.filter(t => (count[t] || 0) < (WAVE_MAX[t] ?? Infinity));
    const t = pool[Math.floor(Math.random() * pool.length)];
    count[t] = (count[t] || 0) + 1; out.push(t);
  }
  return out;
}
const waveDef = () => level <= WAVES.length ? WAVES[level - 1] : {spawns: randomSpawns(), delay: [0.2, 0.6]};
const WAVE_PAUSE = 3, FIRST_WAVE_DELAY = 3;   // dopo lo spawn del player, qualche secondo prima della prima wave
const KB_PLAYER = 9, STUN_PLAYER = 0.18;   // impatto subito dal player (lieve)

let tAlive = 0, overAt = 0, kills = 0;
let curWave = null, level = 1, wavePhase = 'pause', waveT = 0, spawnQueue = [], spawnT = 0, spawnedPts = [];
let atkCd = 0, atkBuf = 0, atkId = 0, hitstop = 0, slowmo = 0, slowScale = 0.3;   // slowmo: secondi reali di rallentatore

function randomSpawnPoint() {
  // punto a caso sull'arena, non addosso al player né agli altri spawn della stessa ondata
  let x, z, tries = 0;
  do {
    const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * (R - 5);
    x = Math.sin(a) * r; z = Math.cos(a) * r; tries++;
  } while (tries < 60 && (Math.hypot(x - P.pos.x, z - P.pos.z) < 6 ||
           spawnedPts.some(p => Math.hypot(x - p[0], z - p[1]) < 4)));
  spawnedPts.push([x, z]);
  return [x, z];
}
function spawnEnemyAt(type, x, z) {
  const F = getEnemy(type), archer = type === 'archer';
  Object.assign(F, {active: true, st: 'ground', hp: {fighter: F_HP, archer: A_HP, knight: K_HP, slime: S_HP}[type], ai: 'spawn', aiT: 0.55,
                    cd: archer ? A_CD[0] * 0.5 + Math.random() * A_CD[0] : 0.6 + Math.random() * 1.4,
                    atkT: -1, stun: 0, flash: 0.2, pop: 0, deadT: 0, hitId: -1, splat: false, parries: [], frozen: 0, side: Math.random() < 0.5 ? 1 : -1});
  F.pos.set(x, 0, z); F.vel.set(0, 0, 0); deadEyes(F, false);
  F.yaw = type === 'slime' ? Math.atan2(camOff.x, camOff.z) : Math.atan2(P.pos.x - x, P.pos.z - z);
  F.m.body.rotation.set(0, 0, 0); F.m.body.position.set(0, 0, 0); F.m.armR.rotation.set(0, 0, 0); F.m.armL.rotation.set(0, 0, 0);
  if (F.m.bow) F.m.bow.rotation.set(0, 0, 0);
  if (F.shieldG) {                                   // scudo nuovo
    F.shield = true; F.shieldHp = K_SHIELD_HP; F.shFlash = 0; F.shieldT = 0; F.turnT = K_TURN_STEP * Math.random(); F.snap = 0;
    F.shieldG.visible = true; F.shieldMat.color.setHex(SHIELD_COLOR);
  }
  if (F.m.jel) { F.m.jel.position.set(0, 0, 0); F.m.jel.scale.set(1, 1, 1); F.land = 0; F.m.eyes.forEach(o => { o.visible = true; }); }
  F.m.g.visible = true; F.m.head.visible = true; F.fount = 0; F.fountY = 0; F.splatAt = null; F.cut = false; F.shattered = false;
  if (F.cutHidden) { F.cutHidden.forEach(c => { c.visible = true; }); F.cutHidden = null; }
}
function startWave() {
  const w = curWave = waveDef();
  spawnQueue = w.spawns.slice(); spawnT = 0; spawnedPts = [];
  wavePhase = 'spawning';
  game.hud.banner('Wave ' + level);
}
function updateWaves(dt) {
  if (state !== 'play') return;
  if (wavePhase === 'pause') {
    waveT -= dt;
    if (waveT <= 0) startWave();
  } else if (wavePhase === 'spawning') {
    spawnT -= dt;
    if (spawnT <= 0 && spawnQueue.length) {
      const type = spawnQueue.shift(), [x, z] = randomSpawnPoint();
      strike(x, z);
      spawnEnemyAt(type, x, z);
      const [d0, d1] = curWave.delay;
      spawnT = d0 + Math.random() * (d1 - d0);
    }
    if (!spawnQueue.length) wavePhase = 'fighting';
  } else if (wavePhase === 'fighting') {
    if (!enemies.some(e => e.active && e.st === 'ground')) {
      level++; game.hud.setWave(level);
      wavePhase = 'pause'; waveT = WAVE_PAUSE;
      game.hud.banner('Wave cleared');
    }
  }
}
