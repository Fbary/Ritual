// Ritual — vita del player, cuori, drop
// (script classico: condivide lo scope globale con gli altri file di src/, caricati in ordine da index.html)

// ---------- vita del player (cuori) ----------
const MAX_HP = 3;                 // parametro espandibile
const INVULN = 0.8;               // invulnerabilità dopo un colpo subito (evita colpi doppi simultanei)
const HEART_DROP = 0.1;           // probabilità che un Fighter ucciso lasci un cuore
const HEART_LIFE = 10, HEART_BLINK = 3, HEART_PICK_R = 1.3;
let maxHp = MAX_HP;                // MAX_HP + livello dell'upgrade Max Health
let hp = MAX_HP, hpShown = MAX_HP;   // hpShown: cuori pieni disegnati (quelli in volo non contano ancora)
const HEART_ROWS = ['.XX.XX.', 'XXXXXXX', 'XXXXXXX', '.XXXXX.', '..XXX..', '...X...'];
const heartSvg = (() => {
  let r = '';
  HEART_ROWS.forEach((row, y) => [...row].forEach((c, x) => { if (c === 'X') r += `<rect x="${x}" y="${y}" width="1.02" height="1.02"/>`; }));
  return `<svg viewBox="-0.5 -0.5 8 7"><g class="hf">${r}</g></svg>`;
})();
// icona leggera: contorno chiaro (R), tavola azzurra (B), un solo elemento centrale
const SHIELD_ROWS = [
  'RRRRRRRRR',
  'RBBBBBBBR',
  'RBBBRBBBR',
  'RBBRRRBBR',
  'RBBBRBBBR',
  '.RBBBBBR.',
  '..RBBBR..',
  '...RBR...',
  '....R....'];
const shieldSvg = (() => {
  let r = '', b = '';
  SHIELD_ROWS.forEach((row, y) => [...row].forEach((c, x) => {
    const q = `<rect x="${x}" y="${y}" width="1.02" height="1.02"/>`;
    if (c === 'R') r += q; else if (c === 'B') b += q;
  }));
  return `<svg viewBox="-0.5 -0.5 10 10"><g class="sf">${b}</g><g class="sr">${r}</g></svg>`;
})();
const shieldsEl = $('shields');
function renderShields(lost) {
  // con lo scudo in mano: pieni + vuoti; perso l'ultimo, la riga sparisce del tutto
  shieldsEl.hidden = P.shieldHp <= 0;
  shieldsEl.innerHTML = Array.from({length: P_SHIELD_MAX}, (_, i) =>
    `<span class="pshield${i < P.shieldHp ? ' full' : ''}${i === lost ? ' lost' : ''}">${shieldSvg}</span>`).join('');
}
const heartsEl = $('hearts');
function renderHearts(lost) {
  heartsEl.innerHTML = Array.from({length: maxHp}, (_, i) =>
    `<span class="heart${i < hpShown ? ' full' : ''}${i === lost ? ' lost' : ''}">${heartSvg}</span>`).join('');
}
function damagePlayer() {
  hp--; hpShown = Math.min(hpShown, hp);
  renderHearts(hp);
  if (hp <= 0) killPlayer();
}
// morte: hitstop lungo, rallentatore dedicato, zoom sul corpo che vola via e sbatte a terra, spada che schizza lontano
const DEATH_SLOW_T = 1.1, DEATH_SLOW_SCALE = 0.18, DEATH_ZOOM = 0.42, DEATH_KB = 8;
function killPlayer() {
  P.st = 'dead'; P.deadT = 0; state = 'fall';
  P.atkT = -1; P.inv = 0; P.landed = 0; P.flash = 0.05;
  const vl = Math.hypot(P.vel.x, P.vel.z);
  const kx = vl > 0.01 ? P.vel.x / vl : -Math.sin(P.yaw), kz = vl > 0.01 ? P.vel.z / vl : -Math.cos(P.yaw);
  P.yaw = Math.atan2(-kx, -kz);                     // guarda da dove è arrivato il colpo: cade all'indietro
  P.vel.set(kx * DEATH_KB, 7, kz * DEATH_KB); P.pos.y = 0.01;
  emitBlood(P.pos.x, 1.6, P.pos.z, kx, kz, 34);
  emitFountain(P.pos.x, 1.7, P.pos.z, 14);
  launchPiece(P.m.sword, -kx * 0.4 + kz * 0.8, -kz * 0.4 - kx * 0.8, 0.06, false, 0.8);
  hitstop = 0.24; shake = 0.6;
  slowmo = DEATH_SLOW_T; slowScale = DEATH_SLOW_SCALE; camZoomTo = DEATH_ZOOM;
  const fx = $('deathfx'); fx.classList.remove('on'); void fx.offsetWidth; fx.classList.add('on');
  buzz([90, 40, 180]);
}

// cuori raccoglibili a terra (modello voxel fluttuante)
const pickMat = new THREE.MeshLambertMaterial({color: 0xe8303a, emissive: 0x4a0508, flatShading: true});
const pickGeo = new THREE.BoxGeometry(0.2, 0.2, 0.2);
const pickShadow = new THREE.MeshBasicMaterial({color: 0x000000, transparent: true, opacity: 0.22, depthWrite: false});
const pickups = [];
function makePickup() {
  const g = new THREE.Group(), h = new THREE.Group(), sway = new THREE.Group();
  h.add(sway);
  HEART_ROWS.forEach((row, y) => [...row].forEach((c, x) => {
    if (c !== 'X') return;
    const b = new THREE.Mesh(pickGeo, pickMat);
    b.position.set((x - 3) * 0.2, (2.5 - y) * 0.2, 0); b.castShadow = true; sway.add(b);
  }));
  const sh = new THREE.Mesh(new THREE.CircleGeometry(0.55, 12), pickShadow);
  sh.rotation.x = -Math.PI / 2; sh.position.y = 0.02;
  g.add(h, sh); scene.add(g);
  return {g, h, sway, sh, on: false};
}
// drop: partono DROP_DELAY dopo il colpo e atterrano su una corona attorno al punto d'impatto,
// lontano dal corpo (così il colpo e la raccolta non avvengono nello stesso istante)
const DROP_DELAY = 0.5, DROP_MIN = 2.4, DROP_MAX = 4.2, DROP_AWAY_P = 2;
function dropPoint(x, z, ang) {
  const lim = R - 2;
  let best = null, bestD = -1;
  for (let k = 0; k < 12; k++) {           // vicino al bordo: ruota l'angolo finché il punto non resta lontano dall'impatto
    const a = ang + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (Math.PI / 6);
    const rr = DROP_MIN + Math.random() * (DROP_MAX - DROP_MIN);
    let tx = x + Math.sin(a) * rr, tz = z + Math.cos(a) * rr;
    const r = Math.hypot(tx, tz);
    if (r > lim) { tx *= lim / r; tz *= lim / r; }
    // lontano dall'impatto e non addosso al player (niente raccolta istantanea)
    const d = Math.min(Math.hypot(tx - x, tz - z), Math.hypot(tx - P.pos.x, tz - P.pos.z) + DROP_MIN - DROP_AWAY_P);
    if (d >= DROP_MIN) return [tx, tz];
    if (d > bestD) { bestD = d; best = [tx, tz]; }
  }
  return best;
}
const pendingDrops = [];
function scheduleDrops(e) {
  const items = [];
  const [a, b] = COIN_DROP[e.type] || [1, 1];
  const n = a + Math.floor(Math.random() * (b - a + 1));
  for (let i = 0; i < n; i++) items.push('coin');
  if (e.type === 'knight' && e.shield) items.push('shield');   // morto con lo scudo intatto
  if (e.st === 'dead' && Math.random() < HEART_DROP) items.push('heart');
  pendingDrops.push({t: DROP_DELAY, x: e.pos.x, z: e.pos.z, items});
}
function updatePendingDrops(dt) {
  for (let i = pendingDrops.length - 1; i >= 0; i--) {
    const d = pendingDrops[i];
    if ((d.t -= dt) > 0) continue;
    pendingDrops.splice(i, 1);
    // oggetti distribuiti su direzioni equidistanti, così non si sovrappongono
    const base = Math.random() * Math.PI * 2, m = d.items.length;
    d.items.forEach((it, j) => {
      const [tx, tz] = dropPoint(d.x, d.z, base + j / m * Math.PI * 2 + (Math.random() - 0.5) * 0.4);
      if (it === 'coin') dropCoin(d.x, d.z, tx, tz);
      else if (it === 'shield') dropShield(d.x, d.z, tx, tz);
      else dropHeart(d.x, d.z, tx, tz);
    });
  }
}
function dropHeart(x0, z0, x, z) {
  let k = pickups.find(p => !p.on);
  if (!k) { k = makePickup(); pickups.push(k); }
  Object.assign(k, {on: true, t: 0, x, z, x0, z0, fly: 0, gone: 0, mag: false});
  k.g.position.set(x0, 0.4, z0); k.g.visible = true;
}
function flyHeartToHud(k) {
  // proiezione a schermo del cuore 3D, poi volo DOM fino allo slot vuoto
  const v = new THREE.Vector3(k.x, 1.1, k.z).project(camera);
  const sx = (v.x + 1) / 2 * innerWidth, sy = (1 - v.y) / 2 * innerHeight;
  const slot = heartsEl.children[hp - 1];
  const tr = slot.getBoundingClientRect();
  const f = document.createElement('div');
  f.className = 'flyheart'; f.innerHTML = heartSvg;
  f.style.transform = `translate(${sx - 14}px,${sy - 12}px) scale(1.6)`;
  document.body.appendChild(f);
  requestAnimationFrame(() => requestAnimationFrame(() => {
    f.style.transform = `translate(${tr.left + tr.width / 2 - 14}px,${tr.top + tr.height / 2 - 12}px) scale(${tr.width / 28})`;
  }));
  const done = () => {
    if (!f.isConnected) return;
    f.remove(); hpShown = Math.min(hp, hpShown + 1); renderHearts();
    const s = heartsEl.children[hpShown - 1]; if (s) s.classList.add('gain');
  };
  f.addEventListener('transitionend', done); setTimeout(done, 700);
}
