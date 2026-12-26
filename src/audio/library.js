// Ritual — pagina sfx.html: la libreria degli effetti sonori, per categoria, con anteprima della forma d'onda.
// Ogni scheda mostra nome, id da usare nel gioco, dove suona e durata. Le combo suonano più effetti in sequenza.
// Revisione: su ogni scheda si può caricare un sample (mp3) al posto del suono sintetizzato e spuntare «Validato»
// (approvato così com'è: sample se caricato, altrimenti il sintetizzato). Spunte e sample restano nel browser (IndexedDB);
// «Esporta validati» scarica uno .zip con manifest.json e i sample delle sole schede validate: è il pacchetto dell'import nel gioco.
import {SOUND_LIBRARY, SOUNDS} from '../data/sounds.js';
import {audioCtx, duration, getVolume, play, playSeq, renderOffline, setVolume, unlock} from './sfx.js';
import {makeZip} from './zip.js';

const $ = id => document.getElementById(id);
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };
const PLAY = '<svg viewBox="0 0 16 16"><path d="M3 1.5v13L14 8z" fill="#fff"/></svg>';
const total = Object.keys(SOUNDS).length;
$('sub').textContent = `Ritual · ${total} suoni sintetizzati · ${SOUND_LIBRARY.length} categorie`;

let vary = true;
$('vary').addEventListener('change', e => { vary = e.target.checked; });
$('vol').addEventListener('input', e => setVolume(+e.target.value));
document.addEventListener('pointerdown', unlock, {capture: true});

// evidenzia un elemento per tutta la durata del suono (e fa scorrere la barra sulla forma d'onda)
function flash(node, dur, ph) {
  node.classList.add('playing'); clearTimeout(node._t);
  node._t = setTimeout(() => node.classList.remove('playing'), dur * 1000 + 60);
  if (!ph) return;
  ph.style.transition = 'none'; ph.style.left = '0'; ph.style.opacity = '1';
  void ph.offsetWidth;
  ph.style.transition = `left ${dur}s linear, opacity .2s ${dur}s`; ph.style.left = 'calc(100% - 2px)'; ph.style.opacity = '0';
}
function playCard(id, card, times = 1) {
  unlock();
  const d = cardDur(id), gap = Math.max(d + 0.12, 0.35);
  for (let i = 0; i < times; i++) setTimeout(() => { playOne(id); flash(card, d, card.querySelector('.ph')); }, i * gap * 1000);
}
// con un sample caricato suona quello (variazione di tono come nel gioco), altrimenti il sintetizzato
function playOne(id) {
  const smp = review.get(id)?.buf, c = audioCtx();
  if (!smp || !c) return play(id, {vary});
  const src = c.createBufferSource(), g = c.createGain();
  src.buffer = smp; src.playbackRate.value = vary ? 1 + (Math.random() * 2 - 1) * (SOUNDS[id].vary ?? 0.04) : 1;
  g.gain.value = getVolume(); src.connect(g); g.connect(c.destination); src.start();
  return smp.duration;
}
const cardDur = id => review.get(id)?.buf?.duration ?? duration(id);

const sections = [], waves = [], cards = new Map();
for (const cat of SOUND_LIBRARY) {
  const keys = Object.keys(cat.sounds);
  const sec = el('section'); sec.id = cat.id; sec.dataset.cat = cat.id;
  const sh = el('div', 'sh', `<h2>${cat.name}</h2><span class="n">${keys.length} suoni</span>`);
  for (const combo of cat.combos || []) {
    const b = el('button', 'combo', PLAY + combo.name);
    const seq = combo.seq.map(([k, at, g]) => [cat.id + '.' + k, at, g]);
    b.addEventListener('click', () => { unlock(); flash(b, playSeq(seq, {vary})); });
    sh.appendChild(b);
  }
  sec.appendChild(sh);
  const grid = el('div', 'grid');
  for (const k of keys) {
    const id = cat.id + '.' + k, s = cat.sounds[k];
    const card = el('article', 'card');
    card.dataset.id = id;
    card.innerHTML = `<div class="row"><button class="play" aria-label="Play ${s.name}">${PLAY}</button>` +
      `<div class="nm"><b>${s.name}</b><code>${id}</code></div></div><div class="use">${s.use}</div>` +
      `<div class="wave"><canvas></canvas><div class="ph"></div></div>` +
      `<div class="foot"><span class="info"></span><button class="x3" title="Tre volte di fila">×3</button></div>` +
      `<div class="rev"><label class="val"><input type="checkbox" aria-label="Validato ${s.name}"> Validato</label>` +
      `<span class="sp"></span><label class="up" title="Carica un sample (mp3)">Carica mp3<input type="file" accept="audio/mpeg,.mp3,audio/*" hidden></label>` +
      `<button class="rm" title="Togli il sample: torna il suono sintetizzato" hidden>×</button></div>`;
    card.addEventListener('click', e => { if (e.target.closest('.rev')) return; playCard(id, card, e.target.closest('.x3') ? 3 : 1); });
    card.querySelector('.val input').addEventListener('change', e => setValidated(id, e.target.checked));
    card.querySelector('.up input').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) loadSample(id, f); });
    card.querySelector('.rm').addEventListener('click', () => removeSample(id));
    cards.set(id, card);
    grid.appendChild(card);
    waves.push([id, card.querySelector('canvas')]);
  }
  sec.appendChild(grid);
  $('lib').appendChild(sec); sections.push(sec);
}

// filtri per categoria (anche dall'indirizzo: sfx.html#sword)
const chips = $('chips');
function filter(cat) {
  for (const s of sections) s.hidden = cat !== 'all' && s.dataset.cat !== cat;
  for (const c of chips.children) c.classList.toggle('on', c.dataset.cat === cat);
  redraw();
}
for (const [cat, name, n] of [['all', 'Tutti', total], ...SOUND_LIBRARY.map(c => [c.id, c.name, Object.keys(c.sounds).length])]) {
  const c = el('button', 'chip', `${name}<b>${n}</b>`); c.dataset.cat = cat;
  c.addEventListener('click', () => { history.replaceState(null, '', cat === 'all' ? location.pathname : '#' + cat); filter(cat); scrollTo({top: 0}); });
  chips.appendChild(c);
}

// forme d'onda: rese senza suonare, una per volta (picco e livello medio servono anche al test)
const rendered = new Map();
// disegna solo le schede visibili (una categoria nascosta ha larghezza zero): si ridisegna a ogni filtro e ridimensionamento
function redraw() { for (const [canvas, data] of rendered) if (canvas.clientWidth) draw(canvas, data); }
addEventListener('resize', redraw);
function draw(canvas, data) {
  const w = canvas.width = canvas.clientWidth * devicePixelRatio, h = canvas.height = canvas.clientHeight * devicePixelRatio;
  const g = canvas.getContext('2d'), step = data.length / w, mid = h / 2;
  let peak = 0; for (const v of data) peak = Math.max(peak, Math.abs(v));
  const k = (mid - 2) / Math.max(peak, 0.3);
  g.fillStyle = '#8a5cf0';
  for (let x = 0; x < w; x++) {
    let lo = 0, hi = 0;
    for (let i = Math.floor(x * step), e = Math.floor((x + 1) * step); i < e; i++) { const v = data[i]; if (v < lo) lo = v; if (v > hi) hi = v; }
    g.fillRect(x, mid - hi * k, 1, Math.max(1, (hi - lo) * k));
  }
}
// ---------- revisione: spunte «Validato» e sample caricati, salvati nel browser ----------
// review: id → {validated, sample: {name, type, data: ArrayBuffer}, buf: AudioBuffer decodificato (solo in memoria)}
const review = new Map(), synthWave = new Map();
const DB = 'ritual-sfx-review', STORE = 'cards';
const db = new Promise(res => {
  const rq = indexedDB.open(DB, 1);
  rq.onupgradeneeded = () => rq.result.createObjectStore(STORE, {keyPath: 'id'});
  rq.onsuccess = () => res(rq.result); rq.onerror = () => res(null);
});
async function tx(mode, fn) {
  const d = await db; if (!d) return null;
  return new Promise(res => { const t = d.transaction(STORE, mode), r = fn(t.objectStore(STORE)); t.oncomplete = () => res(r?.result); t.onerror = () => res(null); });
}
const save = id => { const r = review.get(id); return r && (r.validated || r.sample) ? tx('readwrite', s => s.put({id, validated: !!r.validated, sample: r.sample || null})) : tx('readwrite', s => s.delete(id)); };
const entry = id => { if (!review.has(id)) review.set(id, {validated: false, sample: null, buf: null}); return review.get(id); };
async function decode(data) {
  const c = audioCtx(); if (!c) return null;
  try { return await c.decodeAudioData(data.slice(0)); } catch { return null; }
}
async function setValidated(id, on) { entry(id).validated = on; await save(id); refresh(id); }
async function loadSample(id, file) {
  const data = await file.arrayBuffer(), buf = await decode(data);
  if (!buf) { alert(`Non riesco a leggere «${file.name}»: serve un file audio (mp3).`); return; }
  // un sample nuovo cambia il suono: la spunta va rimessa dopo averlo ascoltato
  Object.assign(entry(id), {sample: {name: file.name, type: file.type || 'audio/mpeg', data}, buf, validated: false});
  await save(id); refresh(id);
}
async function removeSample(id) { Object.assign(entry(id), {sample: null, buf: null, validated: false}); await save(id); refresh(id); }
// aggiorna una scheda: spunta, origine del suono, forma d'onda e durata
function refresh(id) {
  const card = cards.get(id), r = review.get(id), s = SOUNDS[id], buf = r?.buf;
  card.classList.toggle('ok', !!r?.validated); card.classList.toggle('sampled', !!buf);
  card.querySelector('.val input').checked = !!r?.validated;
  card.querySelector('.up').firstChild.textContent = buf ? 'Cambia' : 'Carica mp3';
  card.querySelector('.rm').hidden = !buf;
  const info = card.querySelector('.info');
  info.innerHTML = buf ? `${buf.duration.toFixed(2)} s · <span class="src"></span>` : `${duration(id).toFixed(2)} s · ${s.layers.length} ${s.layers.length > 1 ? 'strati' : 'strato'} · <span class="src">sintetizzato</span>`;
  if (buf) { info.querySelector('.src').textContent = r.sample.name; info.title = 'Sample caricato: ' + r.sample.name; } else info.title = 'Suono creato nel codice';
  const canvas = card.querySelector('canvas'), data = buf ? mono(buf) : synthWave.get(id);
  if (data) { rendered.set(canvas, data); if (canvas.clientWidth) draw(canvas, data); }
  counts();
}
const mono = b => { const d = b.getChannelData(0); if (b.numberOfChannels < 2) return d; const r = b.getChannelData(1), m = new Float32Array(d.length); for (let i = 0; i < d.length; i++) m[i] = (d[i] + r[i]) / 2; return m; };
function counts() {
  const v = [...review.values()].filter(r => r.validated).length, smp = [...review.values()].filter(r => r.buf).length;
  $('revcount').textContent = `${v}/${total} validati · ${smp} sample`;
  $('export').disabled = !v;
}
// pacchetto per l'import: solo le schede validate. manifest.json + samples/<id>.<estensione>
function manifest() {
  const sounds = [];
  for (const [id, r] of review) {
    if (!r.validated) continue;
    const ext = r.sample ? (r.sample.name.match(/\.(\w+)$/)?.[1] || 'mp3').toLowerCase() : null;
    sounds.push(r.sample ? {id, source: 'sample', file: `samples/${id}.${ext}`, original: r.sample.name} : {id, source: 'synth'});
  }
  sounds.sort((a, b) => a.id.localeCompare(b.id));
  return {game: 'Ritual', kind: 'sfx-review', version: 1, exported: new Date().toISOString(), validated: sounds.length, sounds};
}
function exportZip() {
  const m = manifest(), files = [{name: 'manifest.json', data: new TextEncoder().encode(JSON.stringify(m, null, 2))}];
  for (const s of m.sounds) if (s.file) files.push({name: s.file, data: new Uint8Array(review.get(s.id).sample.data)});
  return makeZip(files);
}
$('export').addEventListener('click', () => {
  const a = document.createElement('a'), url = URL.createObjectURL(new Blob([exportZip()], {type: 'application/zip'}));
  a.href = url; a.download = `ritual-sfx-validati-${new Date().toISOString().slice(0, 10)}.zip`; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
});

const stats = {};
window.__SFX = {stats, review, manifest, exportZip,
  async clearReview() { await tx('readwrite', s => s.clear()); review.clear(); for (const id of cards.keys()) refresh(id); },
  ready: (async () => {
    for (const [id, canvas] of waves) {
      const data = await renderOffline(id);
      let peak = 0, sq = 0; for (const v of data) { peak = Math.max(peak, Math.abs(v)); sq += v * v; }
      stats[id] = {peak, rms: Math.sqrt(sq / data.length)};
      synthWave.set(id, data); rendered.set(canvas, data); if (canvas.clientWidth) draw(canvas, data);
    }
    // stato salvato della revisione (spunte e sample)
    const saved = await tx('readonly', s => s.getAll()) || [];
    for (const r of saved) if (cards.has(r.id)) review.set(r.id, {validated: r.validated, sample: r.sample, buf: r.sample ? await decode(r.sample.data) : null});
    for (const id of cards.keys()) refresh(id);
    return true;
  })()};
for (const id of cards.keys()) refresh(id);
filter(SOUND_LIBRARY.some(c => c.id === location.hash.slice(1)) ? location.hash.slice(1) : 'all');
