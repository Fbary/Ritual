// Ritual — tabella degli archetipi nemici
// hp: colpi sul corpo per ucciderlo · charge: riempimento del teschio alla morte · coins: coin lasciati (min, max)
// waveMax: tetto per ondata casuale · facoltativi: dmg (danno dei suoi colpi, 1), stun (stordimento quando è colpito, HURT_STUN),
// kbTaken (moltiplicatore della spinta che subisce, 1), body (forma per gli effetti attaccati: data/bodies.js, 'human'),
// scale (taglia: moltiplica il modello e il raggio del corpo, 1) · radius (raggio del corpo, se diverso da BODY_R × scale) ·
// wave: false (non esce nelle ondate casuali: solo in quelle fisse o speciali, data/waves.js) · boss (eventi bossStart / bossDefeated) ·
// phases (soglie della vita rimasta che fanno cambiare fase: Enemy.onPhase) · immune (id degli stati che non accetta).
// Il comportamento è nella classe dell'archetipo (src/entities/enemies/).
// L'ordine conta: è il pool da cui pescano le ondate casuali.
import {A_HP, F_HP, K_HP, S_HP, SO_HP} from './tuning/enemies.js';
export const ARCHETYPES = {
  fighter: {hp: F_HP, charge: 0.20, coins: [1, 2]},
  archer:  {hp: A_HP, charge: 0.15, coins: [1, 2]},
  knight:  {hp: K_HP, charge: 0.30, coins: [3, 3], waveMax: 2},
  slime:   {hp: S_HP, charge: 0.10, coins: [1, 1], body: 'blob'},
  sorcerer: {hp: SO_HP, charge: 0.25, coins: [2, 3], waveMax: 2},
};
