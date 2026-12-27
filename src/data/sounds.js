// Ritual — ricette degli effetti sonori, per categoria (si ascoltano tutte in sfx.html).
// Un suono è {name, use, layers, vary, gain}: id nel gioco = categoria.chiave (es. 'sword.slash1').
// Strato: {w, f, t, at, a, h, v, filt, vib, arp}
//   w     forma d'onda: 'square' | 'sawtooth' | 'triangle' | 'sine' | 'noise'
//   f     tono in Hz: un valore, oppure più valori che scorrono nella durata (es. [700, 3200] sale)
//   arp   con più valori in f: note a gradini (arpeggio) invece di scorrere
//   t     durata (s) · at ritardo d'inizio (s) · a attacco (s) · h tenuta al massimo (s) · v volume (0..1)
//   filt  {type: 'lowpass' | 'highpass' | 'bandpass', f: Hz o [da, a], q: risonanza}
//   vib   {rate, depth}: vibrato del tono (Hz, Hz); sul rumore tremolo del volume (depth 0..1)
// vary: variazione casuale del tono a ogni colpo (0.08 = ±8%) · gain: volume del suono intero
// Le combo di una categoria sono sequenze: [chiave, ritardo in s, guadagno?].

const rep = (n, gap, L) => Array.from({length: n}, (_, i) => ({...L, at: (L.at || 0) + i * gap}));
const ping = (at, f, v = 0.14, t = 0.12) => ({w: 'triangle', f, t, at, a: 0.001, v});

export const SOUND_LIBRARY = [
  {id: 'sword', name: 'Sword', sounds: {
    slash1: {name: 'Slash', use: 'Primo colpo della combo: fendente', vary: 0.08, gain: 1.7, layers: [
      {w: 'noise', t: 0.17, a: 0.03, v: 0.9, filt: {type: 'bandpass', f: [700, 3200], q: 1.6}},
      {w: 'sine', f: [420, 180], t: 0.12, a: 0.01, v: 0.12}]},
    slash2: {name: 'Backslash', use: 'Secondo colpo della combo: rovescio (favor Sword 2)', vary: 0.08, layers: [
      {w: 'noise', t: 0.17, a: 0.025, v: 0.9, filt: {type: 'bandpass', f: [3600, 900], q: 1.6}},
      {w: 'sine', f: [380, 160], t: 0.12, a: 0.01, v: 0.1}]},
    slash3: {name: 'Overhead', use: 'Terzo colpo della combo: chiusura dall\'alto (favor Sword 4)', vary: 0.06, layers: [
      {w: 'noise', t: 0.3, a: 0.08, v: 1, filt: {type: 'bandpass', f: [500, 2600], q: 1.2}},
      {w: 'sine', f: [160, 45], t: 0.3, at: 0.16, a: 0.005, v: 0.8},
      {w: 'noise', t: 0.18, at: 0.16, a: 0.003, v: 0.5, filt: {type: 'lowpass', f: [1800, 200]}}]},
    shockwave: {name: 'Shockwave', use: 'Onda d\'urto della chiusura (favor Sword 5)', vary: 0.05, layers: [
      {w: 'sine', f: [90, 30], t: 0.6, a: 0.01, v: 0.8},
      {w: 'noise', t: 0.5, a: 0.02, v: 0.5, filt: {type: 'lowpass', f: [900, 120]}},
      {w: 'noise', t: 0.4, a: 0.1, v: 0.25, filt: {type: 'bandpass', f: [300, 1200], q: 2}}]},
    bash: {name: 'Pommel bash', use: 'Colpo d\'elsa: scatto e spallata', vary: 0.07, layers: [
      {w: 'noise', t: 0.12, a: 0.02, v: 0.6, filt: {type: 'bandpass', f: [400, 1500], q: 1}},
      {w: 'sine', f: [200, 60], t: 0.16, at: 0.08, a: 0.004, v: 0.8},
      {w: 'square', f: [120, 60], t: 0.08, at: 0.08, v: 0.15, filt: {type: 'lowpass', f: 800}}]},
    hit: {name: 'Hit', use: 'Colpo andato a segno su un nemico', vary: 0.1, layers: [
      {w: 'noise', t: 0.1, a: 0.002, v: 0.8, filt: {type: 'lowpass', f: [3000, 500]}},
      {w: 'square', f: [240, 90], t: 0.08, a: 0.002, v: 0.25, filt: {type: 'lowpass', f: 1500}},
      {w: 'sine', f: [150, 60], t: 0.1, v: 0.5}]},
    clash: {name: 'Blade clash', use: 'Scontro di lame con un nemico', vary: 0.05, layers: [
      {w: 'triangle', f: 2350, t: 0.5, a: 0.001, v: 0.35},
      {w: 'triangle', f: 3520, t: 0.35, a: 0.001, v: 0.2},
      {w: 'sine', f: 5180, t: 0.2, a: 0.001, v: 0.1},
      {w: 'noise', t: 0.05, a: 0.001, v: 0.5, filt: {type: 'highpass', f: 2500}}]},
    deflect: {name: 'Arrow deflected', use: 'Freccia respinta dal fendente', vary: 0.1, layers: [
      {w: 'triangle', f: [1800, 2600], t: 0.12, a: 0.002, v: 0.3},
      {w: 'noise', t: 0.06, a: 0.001, v: 0.4, filt: {type: 'highpass', f: 3000}}]},
  }, combos: [{name: 'Combo completa', seq: [['slash1', 0], ['slash2', 0.26], ['slash3', 0.56]]},
              {name: 'Combo con onda d\'urto', seq: [['slash1', 0], ['slash2', 0.26], ['slash3', 0.56], ['shockwave', 0.74]]}]},

  {id: 'spear', name: 'Spear', sounds: {
    thrust: {name: 'Thrust', use: 'Primo colpo della combo: affondo', vary: 0.08, gain: 1.5, layers: [
      {w: 'noise', t: 0.11, a: 0.01, v: 0.8, filt: {type: 'bandpass', f: [2800, 1100], q: 2.2}},
      {w: 'sine', f: [700, 250], t: 0.08, a: 0.005, v: 0.15}]},
    flurry: {name: 'Flurry', use: 'Secondo colpo: raffica di affondi (favor Spear 2)', vary: 0.06, gain: 1.8, layers:
      rep(4, 0.065, {w: 'noise', t: 0.06, a: 0.004, v: 0.7, filt: {type: 'bandpass', f: [3000, 1500], q: 2.5}})},
    javelin: {name: 'Energy javelin', use: 'Giavellotto d\'energia (non in uso: era il terzo colpo, tenuto per dopo)', vary: 0.05, gain: 1.6, layers: [
      {w: 'sawtooth', f: [220, 1400], t: 0.28, a: 0.01, v: 0.25, filt: {type: 'lowpass', f: [1200, 4000], q: 4}},
      {w: 'sine', f: [440, 1760], t: 0.25, a: 0.01, v: 0.2, vib: {rate: 30, depth: 40}},
      {w: 'noise', t: 0.3, a: 0.02, v: 0.3, filt: {type: 'bandpass', f: [1000, 5000], q: 1}}]},
    sweep: {name: 'Sweep', use: 'Spazzata: spinge via e fa rinculare (anche terzo colpo della combo, favor Spear 4)', vary: 0.07, gain: 1.4, layers: [
      {w: 'noise', t: 0.32, a: 0.08, v: 0.9, filt: {type: 'bandpass', f: [350, 1400], q: 1}},
      {w: 'sine', f: [110, 70], t: 0.3, a: 0.05, v: 0.2}]},
  }, combos: [{name: 'Combo completa', seq: [['thrust', 0], ['flurry', 0.3], ['sweep', 0.72]]}]},

  {id: 'hammer', name: 'Hammer', sounds: {
    charge: {name: 'Wind-up', use: 'Carica del colpo a terra, martello sopra la testa', vary: 0.04, gain: 1.4, layers: [
      {w: 'sawtooth', f: [70, 160], t: 0.4, a: 0.25, v: 0.18, filt: {type: 'lowpass', f: [300, 900], q: 3}},
      {w: 'noise', t: 0.4, a: 0.3, v: 0.3, filt: {type: 'bandpass', f: [300, 900], q: 1.5}}]},
    slam: {name: 'Slam', use: 'Schianto a terra', vary: 0.05, gain: 0.65, layers: [
      {w: 'sine', f: [130, 32], t: 0.55, a: 0.003, v: 1},
      {w: 'noise', t: 0.4, a: 0.002, v: 0.8, filt: {type: 'lowpass', f: [2500, 150]}},
      {w: 'square', f: [80, 35], t: 0.22, a: 0.002, v: 0.18, filt: {type: 'lowpass', f: 600}},
      {w: 'noise', t: 0.12, a: 0.001, v: 0.35, filt: {type: 'highpass', f: 1500}}]},
    quake: {name: 'Aftershock', use: 'Scossa più avanti (favor Hammer 2 e 4)', vary: 0.06, layers: [
      {w: 'sine', f: [95, 30], t: 0.4, a: 0.005, v: 0.75},
      {w: 'noise', t: 0.32, a: 0.005, v: 0.55, filt: {type: 'lowpass', f: [1200, 120]}}]},
    spin: {name: 'Spin', use: 'Giro a 360° (tenuto)', vary: 0.05, gain: 2.5, layers: [
      {w: 'noise', t: 0.5, a: 0.05, v: 0.8, filt: {type: 'bandpass', f: [500, 1600, 500], q: 1.5}, vib: {rate: 12, depth: 0.6}}]},
  }, combos: [{name: 'Schianto con due scosse', seq: [['charge', 0], ['slam', 0.4], ['quake', 0.6, 0.8], ['quake', 0.8, 0.6]]},
              {name: 'Tre giri di fila', seq: [['spin', 0], ['spin', 0.45], ['spin', 0.9]]}]},

  {id: 'player', name: 'Player', sounds: {
    hurt: {name: 'Hurt', use: 'Il player perde un cuore', vary: 0.06, layers: [
      {w: 'square', f: [520, 160], t: 0.2, a: 0.003, v: 0.3, filt: {type: 'lowpass', f: 2500}},
      {w: 'noise', t: 0.12, a: 0.002, v: 0.5, filt: {type: 'lowpass', f: [2500, 400]}}]},
    shieldBlock: {name: 'Shield absorbs', use: 'Lo scudo assorbe un colpo', vary: 0.05, layers: [
      {w: 'triangle', f: [1100, 800], t: 0.22, a: 0.002, v: 0.35},
      {w: 'sine', f: 1650, t: 0.18, a: 0.002, v: 0.15},
      {w: 'noise', t: 0.05, a: 0.001, v: 0.4, filt: {type: 'highpass', f: 2000}}]},
    shieldBreak: {name: 'Shield breaks', use: 'L\'ultimo pezzo di scudo si rompe', vary: 0.05, layers: [
      {w: 'noise', t: 0.35, a: 0.002, v: 0.6, filt: {type: 'highpass', f: [2000, 5000]}},
      {w: 'triangle', f: [1600, 500], t: 0.25, a: 0.002, v: 0.3},
      ping(0.05, 2400), ping(0.1, 3100), ping(0.16, 2000)]},
    death: {name: 'Death', use: 'Il player muore', vary: 0, layers: [
      {w: 'square', f: [440, 55], t: 1.1, a: 0.01, v: 0.25, filt: {type: 'lowpass', f: [2500, 250]}},
      {w: 'sine', f: [220, 40], t: 1.1, a: 0.01, v: 0.3, vib: {rate: 7, depth: 6}}]},
    fall: {name: 'Fall', use: 'Caduta dal bordo del pilastro', vary: 0.03, gain: 1.6, layers: [
      {w: 'sine', f: [1400, 180], t: 1.3, a: 0.02, v: 0.22},
      {w: 'noise', t: 1.3, a: 0.6, v: 0.25, filt: {type: 'bandpass', f: [600, 200], q: 1}}]},
  }},

  {id: 'enemy', name: 'Enemies', sounds: {
    spawn: {name: 'Spawn lightning', use: 'Fulmine azzurro che annuncia un nemico', vary: 0.08, layers: [
      {w: 'noise', t: 0.45, a: 0.002, v: 0.7, filt: {type: 'highpass', f: [3000, 800]}, vib: {rate: 35, depth: 0.8}},
      {w: 'sawtooth', f: [1800, 150], t: 0.18, a: 0.002, v: 0.25, filt: {type: 'lowpass', f: 5000}},
      {w: 'sine', f: [70, 40], t: 0.5, at: 0.02, a: 0.005, v: 0.5}]},
    telegraph: {name: 'Attack warning', use: 'Preavviso rosso prima dell\'attacco nemico', vary: 0.05, gain: 2, layers: [
      {w: 'square', f: [330, 520], t: 0.16, a: 0.01, v: 0.12, filt: {type: 'lowpass', f: 2000}}]},
    death: {name: 'Enemy defeated', use: 'Un nemico muore', vary: 0.1, layers: [
      {w: 'noise', t: 0.28, a: 0.005, v: 0.6, filt: {type: 'bandpass', f: [1600, 300], q: 1}},
      {w: 'square', f: [360, 90], t: 0.2, a: 0.003, v: 0.18, filt: {type: 'lowpass', f: 1800}}]},
    parry: {name: 'Enemy parry', use: 'Un Fighter o un Knight para il colpo', vary: 0.06, layers: [
      {w: 'square', f: [700, 650], t: 0.15, a: 0.001, v: 0.15, filt: {type: 'lowpass', f: 2500}},
      {w: 'noise', t: 0.06, a: 0.001, v: 0.5, filt: {type: 'bandpass', f: 2000, q: 1.5}},
      {w: 'sine', f: [180, 90], t: 0.1, a: 0.002, v: 0.4}]},
    slime: {name: 'Slime', use: 'Lo slime salta o viene colpito', vary: 0.12, layers: [
      {w: 'sine', f: [320, 110], t: 0.18, a: 0.005, v: 0.6, vib: {rate: 28, depth: 60}},
      {w: 'noise', t: 0.08, a: 0.002, v: 0.2, filt: {type: 'lowpass', f: 900}}]},
    arrow: {name: 'Arrow shot', use: 'L\'arciere scocca una freccia', vary: 0.08, layers: [
      {w: 'triangle', f: [950, 380], t: 0.1, a: 0.002, v: 0.35},
      {w: 'noise', t: 0.12, at: 0.02, a: 0.01, v: 0.4, filt: {type: 'bandpass', f: [2500, 4500], q: 3}}]},
    armorBreak: {name: 'Armor split', use: 'Il Knight viene spaccato in due', vary: 0.05, layers: [
      {w: 'triangle', f: 1870, t: 0.3, a: 0.001, v: 0.18},
      {w: 'square', f: 1250, t: 0.3, a: 0.001, v: 0.08, filt: {type: 'bandpass', f: 1250, q: 3}},
      {w: 'noise', t: 0.25, a: 0.001, v: 0.6, filt: {type: 'lowpass', f: [4000, 600]}},
      {w: 'sine', f: [110, 45], t: 0.3, a: 0.003, v: 0.5}]},
  }},

  {id: 'pickup', name: 'Pickups', sounds: {
    coin: {name: 'Coin', use: 'Moneta raccolta', vary: 0.03, gain: 1.8, layers: [
      {w: 'square', f: [988, 1319], arp: true, t: 0.16, a: 0.002, v: 0.16},
      {w: 'sine', f: 2637, t: 0.12, at: 0.06, a: 0.002, v: 0.06}]},
    heart: {name: 'Heart', use: 'Cuore raccolto', vary: 0, layers: [
      {w: 'triangle', f: [523, 659, 784, 1047], arp: true, t: 0.32, a: 0.003, v: 0.35},
      {w: 'sine', f: 1047, t: 0.3, at: 0.08, a: 0.01, v: 0.08}]},
    shield: {name: 'Shield', use: 'Scudo raccolto', vary: 0, gain: 1.3, layers: [
      {w: 'triangle', f: [587, 880, 1175], arp: true, t: 0.26, a: 0.003, v: 0.3},
      {w: 'sine', f: 2349, t: 0.3, at: 0.1, a: 0.01, v: 0.07, vib: {rate: 8, depth: 20}}]},
    energy: {name: 'Energy', use: 'Energia di un nemico che arriva al teschio', vary: 0.12, gain: 1.5, layers: [
      {w: 'sine', f: [700, 1400], t: 0.1, a: 0.005, v: 0.2},
      {w: 'triangle', f: [1400, 2100], t: 0.08, at: 0.03, a: 0.005, v: 0.08}]},
  }},

  {id: 'skull', name: 'Skull & favors', sounds: {
    charged: {name: 'Skull charged', use: 'Il teschio è pieno: pronto per il level up', vary: 0, layers: [
      {w: 'sine', f: [523, 659, 784, 1047], arp: true, t: 0.6, a: 0.004, v: 0.3},
      {w: 'triangle', f: 262, t: 0.9, a: 0.1, v: 0.15, vib: {rate: 5, depth: 4}},
      {w: 'noise', t: 0.6, a: 0.2, v: 0.08, filt: {type: 'bandpass', f: [2000, 6000], q: 4}}]},
    levelUp: {name: 'Level up', use: 'Level up toccando il teschio carico', vary: 0, layers: [
      {w: 'square', f: [392, 523, 659, 784, 1047], arp: true, t: 0.55, a: 0.003, v: 0.12, filt: {type: 'lowpass', f: 3500}},
      {w: 'triangle', f: [196, 262, 330, 392, 523], arp: true, t: 0.55, a: 0.003, v: 0.25},
      {w: 'sine', f: 1568, t: 0.5, at: 0.45, a: 0.01, v: 0.12, vib: {rate: 6, depth: 10}}]},
    favorOpen: {name: 'God\'s favor', use: 'Si apre la scelta dei favor', vary: 0, layers: [
      {w: 'sine', f: 330, t: 1.0, a: 0.3, v: 0.15},
      {w: 'sine', f: 494, t: 1.0, a: 0.35, v: 0.12},
      {w: 'sine', f: 659, t: 1.0, a: 0.4, v: 0.1},
      {w: 'noise', t: 0.8, a: 0.4, v: 0.12, filt: {type: 'bandpass', f: [400, 3000], q: 1.5}}]},
    favorPick: {name: 'Favor chosen', use: 'Si sceglie una scheda', vary: 0, layers: [
      {w: 'triangle', f: [784, 1175, 1568], arp: true, t: 0.3, a: 0.003, v: 0.3},
      {w: 'noise', t: 0.35, at: 0.05, a: 0.02, v: 0.15, filt: {type: 'highpass', f: [4000, 8000]}}]},
    arm: {name: 'Weapon taken', use: 'Cinematica: il player impugna l\'arma scelta', vary: 0, layers: [
      {w: 'sawtooth', f: [110, 440], t: 0.6, a: 0.4, v: 0.12, filt: {type: 'lowpass', f: [400, 3000], q: 6}},
      {w: 'sine', f: 880, t: 0.6, at: 0.55, a: 0.005, v: 0.2},
      {w: 'noise', t: 0.3, at: 0.55, a: 0.002, v: 0.3, filt: {type: 'highpass', f: 3000}}]},
  }},

  {id: 'element', name: 'Elements', sounds: {
    fireBurst: {name: 'Fire burst', use: 'Esplosione di fuoco (Infuse Flame, Flame)', vary: 0.06, gain: 0.62, layers: [
      {w: 'noise', t: 0.6, a: 0.005, v: 0.9, filt: {type: 'lowpass', f: [3500, 250]}},
      {w: 'sawtooth', f: [120, 40], t: 0.35, a: 0.003, v: 0.25, filt: {type: 'lowpass', f: 600}},
      {w: 'sine', f: [90, 35], t: 0.4, a: 0.003, v: 0.6}]},
    burn: {name: 'Burning', use: 'Un nemico brucia', vary: 0.1, gain: 2.6, layers: [
      {w: 'noise', t: 0.25, a: 0.02, v: 0.35, filt: {type: 'bandpass', f: [900, 2200], q: 1.2}, vib: {rate: 22, depth: 0.7}}]},
    chill: {name: 'Chill', use: 'Un nemico viene raffreddato (Infuse Ice)', vary: 0.08, layers: [
      {w: 'triangle', f: [2100, 1600], t: 0.22, a: 0.005, v: 0.2},
      {w: 'noise', t: 0.2, a: 0.005, v: 0.3, filt: {type: 'highpass', f: 5000}}]},
    freeze: {name: 'Freeze', use: 'Un nemico si congela', vary: 0.05, layers: [
      {w: 'noise', t: 0.35, a: 0.01, v: 0.4, filt: {type: 'highpass', f: [2500, 6000]}},
      {w: 'triangle', f: [1568, 2093], arp: true, t: 0.3, a: 0.003, v: 0.22},
      {w: 'sine', f: 3136, t: 0.35, at: 0.1, a: 0.01, v: 0.07}]},
    shatter: {name: 'Shatter', use: 'Un nemico congelato va in frantumi', vary: 0.06, layers: [
      {w: 'noise', t: 0.3, a: 0.001, v: 0.7, filt: {type: 'highpass', f: [2000, 6000]}},
      ping(0, 2637), ping(0.04, 3520), ping(0.09, 2349), ping(0.13, 3136), ping(0.18, 2794)]},
    iceStorm: {name: 'Ice storm', use: 'Ice Storm: tempesta di ghiaccio su tutta l\'arena', vary: 0, gain: 1.8, layers: [
      {w: 'noise', t: 1.4, a: 0.3, v: 0.5, filt: {type: 'bandpass', f: [800, 4000], q: 0.8}, vib: {rate: 6, depth: 0.4}},
      ping(0.2, 2637, 0.1), ping(0.35, 3136, 0.1), ping(0.55, 2349, 0.1), ping(0.7, 3520, 0.1), ping(0.9, 2794, 0.1), ping(1.05, 3136, 0.1)]},
    spark: {name: 'Charged', use: 'Un nemico passa in stato Thunder (Infuse Thunder)', vary: 0.08, gain: 2, layers: [
      {w: 'sawtooth', f: 120, t: 0.3, a: 0.01, v: 0.15, filt: {type: 'bandpass', f: 1500, q: 2}, vib: {rate: 50, depth: 30}},
      {w: 'noise', t: 0.12, a: 0.002, v: 0.25, filt: {type: 'highpass', f: 4000}}]},
    bolt: {name: 'Bolt', use: 'Fulmine che salta da un nemico all\'altro', vary: 0.08, layers: [
      {w: 'noise', t: 0.35, a: 0.001, v: 0.9, filt: {type: 'highpass', f: [1200, 300]}, vib: {rate: 40, depth: 0.9}},
      {w: 'sawtooth', f: [2500, 120], t: 0.14, a: 0.001, v: 0.3},
      {w: 'sine', f: [80, 35], t: 0.5, at: 0.03, a: 0.005, v: 0.6}]},
    thunderStorm: {name: 'Thunder storm', use: 'Thunder Storm: fulmini gialli su tutta l\'arena', vary: 0, layers: [
      {w: 'noise', t: 1.5, a: 0.05, v: 0.5, filt: {type: 'lowpass', f: [600, 120]}},
      ...[0, 0.18, 0.33, 0.52, 0.7].flatMap(at => [
        {w: 'noise', t: 0.25, at, a: 0.001, v: 0.55, filt: {type: 'highpass', f: [1500, 400]}, vib: {rate: 40, depth: 0.9}},
        {w: 'sawtooth', f: [2200, 150], t: 0.1, at, a: 0.001, v: 0.15}])]},
    wrath: {name: 'Wrath', use: 'Wrath: il player entra in furia', vary: 0, layers: [
      {w: 'sawtooth', f: [80, 160], t: 0.5, a: 0.1, v: 0.2, filt: {type: 'lowpass', f: [300, 1500], q: 5}},
      {w: 'noise', t: 0.5, a: 0.1, v: 0.3, filt: {type: 'lowpass', f: [500, 2000]}},
      {w: 'square', f: 55, t: 0.5, a: 0.05, v: 0.1, vib: {rate: 9, depth: 5}}]},
  }},

  {id: 'merchant', name: 'Merchant', sounds: {
    appear: {name: 'Appears', use: 'Lo spirito si materializza con la campana', vary: 0, layers: [
      {w: 'sine', f: [392, 494, 587, 740], arp: true, t: 1.0, a: 0.02, v: 0.22},
      {w: 'sine', f: [784, 988, 1175, 1480], arp: true, t: 1.0, a: 0.02, v: 0.07},
      {w: 'noise', t: 1.0, a: 0.4, v: 0.15, filt: {type: 'bandpass', f: [500, 3000], q: 2}}]},
    pillars: {name: 'Pillars rise', use: 'I quattro pilastri salgono dal pavimento', vary: 0, layers: [
      {w: 'noise', t: 1.0, a: 0.2, v: 0.6, filt: {type: 'lowpass', f: [150, 400]}},
      {w: 'sine', f: [45, 60], t: 1.0, a: 0.2, v: 0.4},
      {w: 'noise', t: 0.15, at: 0.9, a: 0.002, v: 0.4, filt: {type: 'lowpass', f: 1200}}]},
    lids: {name: 'Skull covered', use: 'Le sezioni scorrono sopra il teschio', vary: 0, layers: [
      {w: 'noise', t: 0.4, a: 0.05, v: 0.4, filt: {type: 'bandpass', f: [300, 700], q: 2}},
      {w: 'square', f: [90, 70], t: 0.12, at: 0.38, a: 0.002, v: 0.1, filt: {type: 'lowpass', f: 900}},
      {w: 'sine', f: [120, 50], t: 0.15, at: 0.38, a: 0.002, v: 0.5}]},
    talk: {name: 'Speaks', use: 'Compare una frase nel fumetto', vary: 0.12, gain: 1.8, layers: [
      {w: 'triangle', f: 520, t: 0.05, a: 0.004, v: 0.18},
      {w: 'triangle', f: 640, t: 0.05, at: 0.07, a: 0.004, v: 0.18},
      {w: 'triangle', f: 470, t: 0.06, at: 0.15, a: 0.004, v: 0.18}]},
    holdBuy: {name: 'Buying (hold)', use: 'Si tiene premuto per comprare', vary: 0, gain: 1.6, layers: [
      {w: 'triangle', f: [440, 880], t: 0.5, a: 0.02, v: 0.18},
      {w: 'sine', f: [880, 1760], t: 0.5, a: 0.05, v: 0.05}]},
    buy: {name: 'Bought', use: 'Acquisto riuscito: le monete volano via', vary: 0, gain: 1.8, layers: [
      {w: 'square', f: [1319, 1568, 2093], arp: true, t: 0.24, a: 0.002, v: 0.14},
      {w: 'sine', f: 2637, t: 0.3, at: 0.12, a: 0.005, v: 0.08}]},
    noMoney: {name: 'Not enough coins', use: 'Monete insufficienti', vary: 0, gain: 1.8, layers: [
      {w: 'square', f: [196, 185], t: 0.12, a: 0.003, v: 0.15, filt: {type: 'lowpass', f: 1200}},
      {w: 'square', f: [196, 185], t: 0.14, at: 0.15, a: 0.003, v: 0.15, filt: {type: 'lowpass', f: 1200}}]},
    notMe: {name: 'Passes through', use: 'Attacco sullo spirito: il colpo passa attraverso', vary: 0.05, gain: 2.2, layers: [
      {w: 'noise', t: 0.3, a: 0.02, v: 0.25, filt: {type: 'bandpass', f: [2000, 600], q: 3}},
      {w: 'sine', f: [600, 300], t: 0.3, a: 0.01, v: 0.1, vib: {rate: 9, depth: 30}}]},
    bell: {name: 'Bell', use: 'Si suona la campana: il mercante se ne va', vary: 0.02, layers: [
      {w: 'sine', f: 880, t: 2.2, a: 0.002, v: 0.35, vib: {rate: 5, depth: 2}},
      {w: 'sine', f: 2429, t: 1.2, a: 0.002, v: 0.15},
      {w: 'sine', f: 4752, t: 0.5, a: 0.002, v: 0.06},
      {w: 'sine', f: 440, t: 2.4, a: 0.01, v: 0.12},
      {w: 'noise', t: 0.02, a: 0.001, v: 0.3, filt: {type: 'highpass', f: 3000}}]},
    vanish: {name: 'Vanishes', use: 'Lo spirito svanisce', vary: 0, layers: [
      {w: 'sine', f: [740, 587, 494, 392], arp: true, t: 0.9, a: 0.02, v: 0.2},
      {w: 'noise', t: 0.9, a: 0.05, v: 0.15, filt: {type: 'bandpass', f: [3000, 400], q: 2}}]},
  }, combos: [{name: 'Arrivo', seq: [['pillars', 0], ['lids', 0.7], ['appear', 1.1], ['talk', 1.9]]},
              {name: 'Campana e uscita', seq: [['bell', 0], ['vanish', 0.7]]}]},

  {id: 'ui', name: 'UI & waves', sounds: {
    tap: {name: 'Tap', use: 'Tocco di un pulsante', vary: 0.03, gain: 1.8, layers: [
      {w: 'square', f: 700, t: 0.04, a: 0.001, v: 0.12, filt: {type: 'lowpass', f: 3000}}]},
    start: {name: 'Start', use: 'Inizio partita', vary: 0, layers: [
      {w: 'triangle', f: [523, 784], arp: true, t: 0.2, a: 0.003, v: 0.3}]},
    wave: {name: 'Wave starts', use: 'Inizia una nuova ondata', vary: 0, layers: [
      {w: 'sawtooth', f: 196, t: 0.6, a: 0.05, v: 0.12, filt: {type: 'lowpass', f: [600, 1500]}},
      {w: 'sawtooth', f: 294, t: 0.6, at: 0.05, a: 0.05, v: 0.08, filt: {type: 'lowpass', f: [600, 1500]}},
      {w: 'sine', f: [65, 50], t: 0.5, a: 0.005, v: 0.4}]},
    waveClear: {name: 'Wave cleared', use: 'Ondata superata', vary: 0, layers: [
      {w: 'triangle', f: [523, 659, 784], arp: true, t: 0.36, a: 0.003, v: 0.3}]},
    gameOver: {name: 'Game over', use: 'Fine partita', vary: 0, layers: [
      {w: 'square', f: [392, 330, 262, 196], arp: true, t: 1.0, a: 0.005, v: 0.14, filt: {type: 'lowpass', f: 2000}},
      {w: 'triangle', f: [196, 165, 131, 98], arp: true, t: 1.0, a: 0.005, v: 0.25}]},
  }},
];

// tutte le ricette per id ('sword.slash1' → ricetta)
export const SOUNDS = {};
for (const cat of SOUND_LIBRARY) for (const [k, s] of Object.entries(cat.sounds)) SOUNDS[cat.id + '.' + k] = s;
