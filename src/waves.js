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
const RANDOM_WAVE_SIZE = 5;
function randomSpawns() {
  const out = [], count = {};
  while (out.length < RANDOM_WAVE_SIZE) {
    const pool = Object.keys(ARCHETYPES).filter(t => (count[t] || 0) < (ARCHETYPES[t].waveMax ?? Infinity));   // tetto per archetipo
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
function spawnEnemyAt(type, x, z) { getEnemy(type).spawn(x, z); }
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
