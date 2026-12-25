// Ritual — motore degli effetti sonori: sintesi in tempo reale con la Web Audio API, nessun file audio.
// Le ricette dei suoni stanno in src/data/sounds.js; qui solo come si suonano.
// Uso nel gioco:  play('sword.slash1')  ·  playSeq(seq) per una sequenza  ·  unlock() al primo tocco (richiesto dai browser).
// Ogni colpo varia un poco il tono (def.vary), così lo stesso suono ripetuto non stanca.
import {SOUNDS} from '../data/sounds.js';

let ctx = null, master = null, volume = 0.8;

// contesto audio unico, creato al primo uso: volume generale e un compressore che evita la saturazione quando i suoni si sommano
export function audioCtx() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -10; comp.knee.value = 6; comp.ratio.value = 4; comp.attack.value = 0.003; comp.release.value = 0.15;
    master = ctx.createGain(); master.gain.value = volume;
    master.connect(comp); comp.connect(ctx.destination);
  }
  return ctx;
}
// i browser fanno partire l'audio solo dopo un gesto: va chiamato in un tocco o in un clic
export function unlock() { const c = audioCtx(); if (c && c.state !== 'running') c.resume(); }
export function setVolume(v) { volume = v; if (master) master.gain.value = v; }
export const getVolume = () => volume;

// rumore bianco (sempre lo stesso: le anteprime disegnate restano uguali), uno per contesto
const noiseBufs = new WeakMap();
function noiseBuf(c) {
  let b = noiseBufs.get(c);
  if (!b) {
    b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = b.getChannelData(0); let s = 12345;
    for (let i = 0; i < d.length; i++) { s = (s * 16807) % 2147483647; d[i] = s / 1073741823.5 - 1; }
    noiseBufs.set(c, b);
  }
  return b;
}

const arr = f => (Array.isArray(f) ? f : [f]);
// valori nel tempo: uno solo (fisso), più valori che scorrono (esponenziale, segmenti uguali) o a gradini (arpeggio)
function ramp(param, values, t0, dur, k, steps) {
  const vs = arr(values).map(x => Math.max(1, x * k));
  param.setValueAtTime(vs[0], t0);
  if (vs.length < 2) return;
  const seg = dur / (steps ? vs.length : vs.length - 1);
  for (let i = 1; i < vs.length; i++) {
    if (steps) param.setValueAtTime(vs[i], t0 + seg * i);
    else param.exponentialRampToValueAtTime(vs[i], t0 + seg * i);
  }
}

// uno strato: sorgente (oscillatore o rumore) → filtro → tremolo → inviluppo
function layer(c, L, out, when, k) {
  const t = L.t ?? 0.2, t0 = when + (L.at || 0), v = L.v ?? 0.5, a = Math.max(0.001, Math.min(L.a ?? 0.005, t * 0.9));
  const noise = L.w === 'noise';
  let src;
  if (noise) { src = c.createBufferSource(); src.buffer = noiseBuf(c); src.loop = true; src.playbackRate.value = k; }
  else { src = c.createOscillator(); src.type = L.w || 'square'; ramp(src.frequency, L.f ?? 440, t0, t, k, L.arp); }
  let node = src;
  if (L.filt) {
    const fl = c.createBiquadFilter(); fl.type = L.filt.type || 'lowpass'; fl.Q.value = L.filt.q ?? 0.8;
    ramp(fl.frequency, L.filt.f, t0, t, k); node.connect(fl); node = fl;
  }
  let lfo = null;
  if (L.vib) {                         // vibrato sul tono; sul rumore diventa tremolo del volume
    lfo = c.createOscillator(); lfo.frequency.value = L.vib.rate;
    const depth = c.createGain(); lfo.connect(depth);
    if (noise) {
      const trem = c.createGain(); trem.gain.value = 1 - L.vib.depth / 2; depth.gain.value = L.vib.depth / 2;
      depth.connect(trem.gain); node.connect(trem); node = trem;
    } else { depth.gain.value = L.vib.depth * k; depth.connect(src.frequency); }
  }
  const env = c.createGain(), g = env.gain; node.connect(env); env.connect(out);
  if (L.arp) {                         // ogni nota riparte, le intermedie calano a un terzo, l'ultima si spegne
    const n = arr(L.f).length, seg = t / n;
    for (let i = 0; i < n; i++) {
      const s = t0 + seg * i, last = i === n - 1;
      g.setValueAtTime(0.0001, s); g.linearRampToValueAtTime(v, s + Math.min(a, seg * 0.5));
      g.exponentialRampToValueAtTime(last ? 0.0001 : v * 0.35, s + seg * (last ? 1 : 0.98));
    }
  } else {
    g.setValueAtTime(0, t0); g.linearRampToValueAtTime(v, t0 + a);
    if (L.h) g.setValueAtTime(v, t0 + a + L.h);
    g.exponentialRampToValueAtTime(0.0001, t0 + t);
  }
  g.setValueAtTime(0, t0 + t + 0.005);
  src.start(t0); src.stop(t0 + t + 0.02);
  if (lfo) { lfo.start(t0); lfo.stop(t0 + t + 0.02); }
}

const defOf = s => (typeof s === 'string' ? SOUNDS[s] : s);
// durata di un suono (s): fino alla fine dello strato che finisce per ultimo
export function duration(sound) {
  const def = defOf(sound);
  return def ? Math.max(...def.layers.map(L => (L.at || 0) + (L.t ?? 0.2))) : 0;
}
// suona un suono (id come 'sword.slash1' o la ricetta stessa); restituisce la durata
export function play(sound, {gain = 1, vary = true, when = 0, c = audioCtx(), out} = {}) {
  const def = defOf(sound);
  if (!def || !c) return 0;
  const k = vary ? 1 + (Math.random() * 2 - 1) * (def.vary ?? 0.04) : 1;
  const t = Math.max(c.currentTime + 0.005, when);
  const g = c.createGain(); g.gain.value = (def.gain ?? 1) * gain; g.connect(out || master);
  for (const L of def.layers) layer(c, L, g, t, k);
  return duration(def);
}
// sequenza: [[id, ritardo in s, guadagno?], ...]; restituisce la durata totale
export function playSeq(seq, opts = {}) {
  const c = opts.c || audioCtx();
  if (!c) return 0;
  const now = c.currentTime + 0.01;
  let end = 0;
  for (const [id, at, gain = 1] of seq) end = Math.max(end, at + play(id, {...opts, c, gain: gain * (opts.gain ?? 1), when: now + at}));
  return end;
}
// rende un suono senza suonarlo (per disegnarne la forma d'onda o misurarlo): campioni mono, senza variazione di tono
export async function renderOffline(sound, sr = 22050) {
  const def = defOf(sound), OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const c = new OAC(1, Math.ceil((duration(def) + 0.05) * sr), sr);
  play(def, {c, out: c.destination, vary: false, when: 0});
  return (await c.startRendering()).getChannelData(0);
}
