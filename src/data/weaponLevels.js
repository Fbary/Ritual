// Ritual — livelli delle mosse delle armi: una riga per livello del favor, con la scheda (name, desc) e i valori che cambiano (set).
// base: la mossa senza favor · levels[n - 1]: cosa porta il livello n (si somma a quelli prima).
// Le armi leggono i valori con weapon.tier(move) (weapons/Weapon.js), i favor le schede (favors/SwordFavor.js).
// Per ritoccare o aggiungere un livello si cambia solo la sua riga; max del favor (data/favors.js) = numero di righe.
// steps: colpi della combo sbloccati · una chiave col nome della mossa (slash, thrust, ...) vale solo per quella mossa.
import {BASH_ARC, BASH_DASH_T, BASH_RANGE, FIN_BIG_KB, FIN_BIG_RANGE, FIN_KB, FIN_RANGE, FLURRY_JABS, FLURRY_LONG_JABS, FLURRY_LONG_T, FLURRY_T,
        GUARD_ARC, GUARD_RANGE, HEAVY_IMPACT, HSPIN_WIDE, JAV_STUN, LONG_DASH, SPEAR_LONG, STOMP_R, STOMP_WAVE_BIG_R, STOMP_WAVE_R, STOMP_WIDE,
        WIDE_ARC, WIDE_RANGE} from './tuning.js';
export const WEAPON_LEVELS = {
  sword: {
    // range, arc: × portata e apertura del player · kb: spinta del colpo se chiude la combo · gale: onda d'urto davanti
    primary: {
      base: {steps: 1, slash: {range: 1, arc: 1, kb: 1}, backslash: {range: 1, arc: 1, kb: 1}, finisher: {range: FIN_RANGE, kb: FIN_KB, gale: false}},
      levels: [
        {name: 'Wide Slash', desc: 'Your slash reaches farther and wider.', set: {slash: {range: WIDE_RANGE, arc: WIDE_ARC}}},
        {name: 'Backhand', desc: 'Tap again: a return slash.', set: {steps: 2}},
        {name: 'Wide Backhand', desc: 'The return slash grows wider.', set: {backslash: {range: WIDE_RANGE, arc: WIDE_ARC}}},
        {name: 'Finisher', desc: 'Third tap: a swift forward thrust.', set: {steps: 3}},
        {name: 'Gale Finisher', desc: 'The thrust unleashes a narrow forward shockwave.', set: {finisher: {range: FIN_RANGE * FIN_BIG_RANGE, kb: FIN_BIG_KB, gale: true}}},
      ],
    },
    // dash: durata dello scatto (s) · force: spinta · range, arc: chi viene travolto · guard: l'arco si vede e respinge le frecce
    secondary: {
      base: {dash: BASH_DASH_T, force: 1, range: BASH_RANGE, arc: BASH_ARC, guard: false},
      levels: [
        {name: 'Long Dash', desc: 'The pommel dash travels farther.', set: {dash: BASH_DASH_T * LONG_DASH}},
        {name: 'Heavy Impact', desc: 'Foes hit by the dash fly farther.', set: {force: HEAVY_IMPACT}},
        {name: 'Guard Arc', desc: 'A wide front arc that reflects arrows.', set: {range: GUARD_RANGE, arc: GUARD_ARC, guard: true}},
      ],
    },
  },
  spear: {
    // thrust: range × portata, long: la mano scorre verso il fondo dell'asta · flurry: durata e affondi · sweepStrike: onda in avanti
    primary: {
      base: {steps: 1, thrust: {range: 1, long: false}, flurry: {t: FLURRY_T, jabs: FLURRY_JABS}, sweepStrike: {gale: false}},
      levels: [
        {name: 'Long Thrust', desc: 'Your thrust reaches farther.', set: {thrust: {range: SPEAR_LONG, long: true}}},
        {name: 'Flurry', desc: 'Tap again: a burst of rapid jabs.', set: {steps: 2}},
        {name: 'Long Flurry', desc: 'The flurry lasts longer.', set: {flurry: {t: FLURRY_LONG_T, jabs: FLURRY_LONG_JABS}}},
        {name: 'Sweeping Strike', desc: 'Third tap: a wide sweep that hits all around.', set: {steps: 3}},
        {name: 'Surging Strike', desc: 'The sweep sends a shockwave surging forward.', set: {sweepStrike: {gale: true}}},
      ],
    },
    // stun: s di stordimento del primo colpito · pierce: trapassa · burst: onda circolare a fine volo
    secondary: {
      base: {stun: 0, pierce: false, burst: false},
      levels: [
        {name: 'Stunning Javelin', desc: 'The first foe hit is stunned for 2s.', set: {stun: JAV_STUN}},
        {name: 'Piercing Javelin', desc: 'The javelin flies on, pushing every foe in its path.', set: {pierce: true}},
        {name: 'Bursting Javelin', desc: 'At the end of its flight the javelin bursts, pushing foes around.', set: {burst: true}},
      ],
    },
  },
  hammer: {
    // radius: raggio della prima area · waves: raggio di ogni scossa, dalla più vicina (sempre più piccole dell'area)
    primary: {
      base: {radius: STOMP_R, waves: []},
      levels: [
        {name: 'Wide Slam', desc: 'Your ground slam covers a wider area.', set: {radius: STOMP_R * STOMP_WIDE}},
        {name: 'Aftershock', desc: 'A shockwave strikes again farther ahead.', set: {waves: [STOMP_WAVE_R]}},
        {name: 'Heavy Aftershock', desc: 'The shockwave covers a wider area.', set: {waves: [STOMP_WAVE_BIG_R]}},
        {name: 'Triple Quake', desc: 'A second shockwave strikes even farther.', set: {waves: [STOMP_WAVE_BIG_R, STOMP_WAVE_R]}},
        {name: 'Heavy Quake', desc: 'The second shockwave covers a wider area.', set: {waves: [STOMP_WAVE_BIG_R, STOMP_WAVE_BIG_R]}},
      ],
    },
    // range: × raggio · spins: giri di fila con la stessa pressione
    secondary: {
      base: {range: 1, spins: 1},
      levels: [
        {name: 'Wide Spin', desc: 'Your spin reaches farther.', set: {range: HSPIN_WIDE}},
        {name: 'Double Spin', desc: 'You spin twice in a row.', set: {spins: 2}},
        {name: 'Triple Spin', desc: 'You spin three times in a row.', set: {spins: 3}},
      ],
    },
  },
};
// valori della mossa a ogni livello (0 = senza favor): le righe si sommano; dentro una mossa cambiano solo le chiavi indicate
const plain = v => v && typeof v === 'object' && !Array.isArray(v);
function add(from, set) {
  const out = {...from};
  for (const [k, v] of Object.entries(set)) {
    if (!(k in from)) throw new Error('livello: valore assente nella base: ' + k);   // un refuso nella tabella si vede subito
    out[k] = plain(v) ? add(from[k], v) : v;
  }
  return out;
}
export function tiersOf(weapon, move) {
  const {base, levels} = WEAPON_LEVELS[weapon][move], out = [base];
  for (const l of levels) out.push(add(out[out.length - 1], l.set));
  return out;
}
