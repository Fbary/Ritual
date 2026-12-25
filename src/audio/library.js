// Ritual — pagina sfx.html: la libreria degli effetti sonori, per categoria, con anteprima della forma d'onda.
// Ogni scheda mostra nome, id da usare nel gioco, dove suona e durata. Le combo suonano più effetti in sequenza.
import {SOUND_LIBRARY, SOUNDS} from '../data/sounds.js';
import {duration, play, playSeq, renderOffline, setVolume, unlock} from './sfx.js';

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
  const d = duration(id), gap = Math.max(d + 0.12, 0.35);
  for (let i = 0; i < times; i++) setTimeout(() => { play(id, {vary}); flash(card, d, card.querySelector('.ph')); }, i * gap * 1000);
}

const sections = [], waves = [];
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
      `<div class="foot"><span>${duration(id).toFixed(2)} s · ${s.layers.length} ${s.layers.length > 1 ? 'strati' : 'strato'}</span><button class="x3" title="Tre volte di fila">×3</button></div>`;
    card.addEventListener('click', e => playCard(id, card, e.target.closest('.x3') ? 3 : 1));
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
const stats = {};
window.__SFX = {stats, ready: (async () => {
  for (const [id, canvas] of waves) {
    const data = await renderOffline(id);
    let peak = 0, sq = 0; for (const v of data) { peak = Math.max(peak, Math.abs(v)); sq += v * v; }
    stats[id] = {peak, rms: Math.sqrt(sq / data.length)};
    rendered.set(canvas, data); if (canvas.clientWidth) draw(canvas, data);
  }
  return true;
})()};
filter(SOUND_LIBRARY.some(c => c.id === location.hash.slice(1)) ? location.hash.slice(1) : 'all');
