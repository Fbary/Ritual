// Ritual — God's Favor: Ice Storm, Wrath
// (script classico: condivide lo scope globale con gli altri file di src/, caricati in ordine da index.html)

// ---------- God's Favor: al level up il gioco si ferma e si sceglie una di due schede ----------
const FAVORS = [
  {id: 'ice', name: 'Ice Storm', icon: '<svg viewBox="0 0 64 64" aria-hidden="true"><g stroke="#3ea6e0" stroke-width="5" stroke-linecap="round" fill="none"><path d="M32 6v52M9.5 19l45 26M9.5 45l45-26"/><path d="M25 10l7 6 7-6M25 54l7-6 7 6M8 28l9-2-3-9M56 36l-9 2 3 9M8 36l9 2-3 9M56 28l-9-2 3-9" stroke-width="4"/></g><circle cx="32" cy="32" r="5" fill="#bfeaff"/></svg>'},
  {id: 'wrath', name: 'Wrath', icon: '<svg viewBox="0 0 64 64" aria-hidden="true"><defs><radialGradient id="wg"><stop offset=".35" stop-color="#ff3a24" stop-opacity=".75"/><stop offset="1" stop-color="#ff3a24" stop-opacity="0"/></radialGradient></defs><circle cx="32" cy="32" r="31" fill="url(#wg)"/><g fill="#e8262c"><path d="M14 22l-6-4 3 8zM50 22l6-4-3 8zM20 10l-2-7 5 6zM44 10l2-7-5 6zM32 5l-2-5h4z"/><path d="M9 40l-6 3 7 1zM55 40l6 3-7 1z"/></g><path d="M32 11c-11 0-18 7-18 17 0 6 3 10 6 12v6h24v-6c3-2 6-6 6-12 0-10-7-17-18-17z" fill="#f3ead9"/><path d="M23 46v6h18v-6z" fill="#f3ead9"/><path d="M28 46v6M32 46v6M36 46v6" stroke="#8a2a20" stroke-width="2"/><path d="M20 28l9 1-1 7h-6zM44 28l-9 1 1 7h6z" fill="#3a0a0a"/><circle cx="25.5" cy="31.5" r="2.8" fill="#ff3a24"/><circle cx="38.5" cy="31.5" r="2.8" fill="#ff3a24"/><circle cx="25.5" cy="31.5" r="1.2" fill="#ffd27a"/><circle cx="38.5" cy="31.5" r="1.2" fill="#ffd27a"/><path d="M32 37l-2.5 4h5z" fill="#3a0a0a"/></svg>'},
];
// --- Ice Storm: folata gelida dal player verso il bordo, congela chi tocca ---
const ICE_T = 8, ICE_BLINK = 3, ICE_FRICTION = 4;   // ultimi 3 s: il ghiaccio lampeggia
const iceMat = add(new THREE.MeshBasicMaterial({color: 0x7fd0ff, opacity: 0.42}));
const iceShardMat = add(new THREE.MeshBasicMaterial({color: 0x5fbcff}));
const iceGeo = new THREE.BoxGeometry(1, 1, 1);
const iceBits = [];   // schegge e raffiche (cubetti additivi)
function iceBit(x, y, z, vx, vy, vz, life, s, grav) {
  let k = iceBits.find(b => b.life <= 0);
  if (!k) { k = {m: new THREE.Mesh(iceGeo, iceShardMat), v: new THREE.Vector3(), life: 0}; scene.add(k.m); iceBits.push(k); }
  k.m.position.set(x, y, z); k.v.set(vx, vy, vz); k.life = k.max = life; k.s = s; k.grav = grav; k.m.visible = true;
  k.m.rotation.set(Math.random() * 3, Math.random() * 3, 0);
}
function makeIce(e) {   // blocchi di ghiaccio attorno al corpo (in coordinate del mondo, non scalati col modello)
  const g = new THREE.Group(), slime = e.type === 'slime';
  const H = slime ? 1.1 : 2.6, R = slime ? 0.8 : 0.75;
  const blocks = slime ? [[0, 0.45, 0, 1.5, 0.95, 1.4], [0.35, 0.8, 0.2, 0.8, 0.7, 0.8], [-0.4, 0.3, -0.2, 0.7, 0.6, 0.9]]
    : [[0, 0.5, 0, 1.3, 1.0, 1.2], [0.1, 1.35, 0, 1.15, 1.0, 1.05], [-0.15, 2.15, 0.05, 0.95, 0.9, 0.95], [0.5, 0.9, 0.3, 0.6, 0.9, 0.6], [-0.55, 1.6, -0.25, 0.6, 0.8, 0.6], [0.35, 2.4, -0.3, 0.45, 0.6, 0.5]];
  for (const [x, y, z, w, h, d] of blocks) {
    const b = new THREE.Mesh(iceGeo, iceMat);
    b.position.set(x, y, z); b.scale.set(w, h, d);
    b.rotation.set((Math.random() - 0.5) * 0.4, Math.random() * Math.PI, (Math.random() - 0.5) * 0.4);
    g.add(b);
  }
  g.userData = {H, R};
  scene.add(g); return g;
}
function freeze(e) {
  if (!e.ice) e.ice = makeIce(e);
  e.frozen = ICE_T; e.atkT = -1; e.stun = 0;
  e.ice.rotation.y = Math.random() * Math.PI * 2;
  if (e.aim) { e.aim.visible = false; e.m.nock.visible = false; }
  if (e.stars) e.stars.visible = false;
  if (e.m.bladeMat) e.m.bladeMat.emissive.setScalar(0);
  if (e.type === 'slime') { if (e.ai === 'jump') e.vel.set(0, 0, 0); e.m.jel.position.set(0, 0, 0); e.m.jel.scale.set(1, 1, 1); e.ai = 'recover'; }
  const H = e.ice.userData.H;
  for (let i = 0; i < 10; i++) iceBit(e.pos.x + (Math.random() - 0.5) * 1.4, Math.random() * H, e.pos.z + (Math.random() - 0.5) * 1.4,
    (Math.random() - 0.5) * 3, 1 + Math.random() * 2, (Math.random() - 0.5) * 3, 0.35 + Math.random() * 0.2, 0.12 + Math.random() * 0.1, true);
}
function thaw(e) {   // il ghiaccio si scioglie: tornano i comportamenti
  e.frozen = 0; e.ice.visible = false; e.atkT = -1; e.cd = Math.max(e.cd, 0.6);
  e.ai = e.type === 'archer' ? 'move' : 'approach';
  const H = e.ice.userData.H;
  for (let i = 0; i < 8; i++) iceBit(e.pos.x + (Math.random() - 0.5) * 1.2, Math.random() * H, e.pos.z + (Math.random() - 0.5) * 1.2,
    (Math.random() - 0.5) * 1.5, -0.5, (Math.random() - 0.5) * 1.5, 0.4, 0.14, true);
}
function shatterIce(e, kx, kz) {   // morte da congelato: il blocco esplode in schegge
  if (!e.ice) return;
  e.frozen = 0; e.ice.visible = false;
  const H = e.ice.userData.H;
  for (let i = 0; i < 34; i++) {
    const a = Math.atan2(kx, kz) + (Math.random() - 0.5) * 2.6, sp = 3 + Math.random() * 7;
    iceBit(e.pos.x + (Math.random() - 0.5) * 0.8, 0.2 + Math.random() * H, e.pos.z + (Math.random() - 0.5) * 0.8,
      Math.sin(a) * sp, 2 + Math.random() * 6, Math.cos(a) * sp, 0.6 + Math.random() * 0.5, 0.14 + Math.random() * 0.2, true);
  }
  emitSparks(e.pos.x, 1.2, e.pos.z, 10);
  strikeLight.color.setHex(0x9fdcff);
  shake = Math.max(shake, 0.28); hitstop = Math.max(hitstop, 0.08);
}
function frozenStep(e, dt) {   // bloccato nel ghiaccio: scivola solo per le spinte
  e.frozen -= dt;
  const f = Math.exp(-ICE_FRICTION * dt); e.vel.x *= f; e.vel.z *= f;
  e.pos.x += e.vel.x * dt; e.pos.z += e.vel.z * dt;
  if (Math.hypot(e.pos.x, e.pos.z) > EDGE) { shatterIce(e, e.vel.x, e.vel.z); startFall(e); return; }
  if (e.frozen <= 0) thaw(e);
}
function iceStorm() {   // folata istantanea: tutti i nemici a terra congelati nello stesso momento
  for (const e of enemies) if (e.active && e.st === 'ground') freeze(e);
  screenFlash('radial-gradient(ellipse at center,rgba(160,225,255,.35) 20%,rgba(90,190,255,.75) 100%)');
  windPass();
  shake = Math.max(shake, 0.25);
  buzz([20, 30, 40]);
}
// passata di vento davanti allo schermo: strisce lineari che attraversano da sinistra a destra
function windPass() {
  const box = $('windfx'); box.innerHTML = '';
  for (let i = 0; i < 34; i++) {
    const n = document.createElement('i');
    const w = 120 + Math.random() * 260, h = 2.5 + Math.random() * 4;
    n.style.cssText = `top:${(Math.random() * 100).toFixed(1)}%;width:${w.toFixed(0)}px;height:${h.toFixed(1)}px;` +
      `animation-duration:${(0.28 + Math.random() * 0.22).toFixed(2)}s;animation-delay:${(Math.random() * 0.18).toFixed(2)}s;opacity:${(0.5 + Math.random() * 0.5).toFixed(2)}`;
    box.appendChild(n);
  }
  clearTimeout(windPass.t); windPass.t = setTimeout(() => { box.innerHTML = ''; }, 800);
}
// --- Wrath: furia, immortale e fendente più ampio ---
const WRATH_T = 8, WRATH_BLINK = 2;
const wrathAura = new THREE.Group();
const wrathCol = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.25, 2.9, 20, 1, true), add(new THREE.MeshBasicMaterial({color: 0xff3a24, opacity: 0.2, side: THREE.DoubleSide})));
wrathCol.position.y = 1.45; wrathAura.add(wrathCol);
const wrathRing = new THREE.Mesh(new THREE.RingGeometry(1.05, 1.45, 40), add(new THREE.MeshBasicMaterial({color: 0xff4a2e, opacity: 0.6, side: THREE.DoubleSide})));
wrathRing.rotation.x = -Math.PI / 2; wrathRing.position.y = 0.06; wrathAura.add(wrathRing);
wrathAura.visible = false; scene.add(wrathAura);
P.wrath = 0;
function wrath() {
  P.wrath = WRATH_T;
  emitEnergy(P.pos.x, P.pos.z, 40, 1, 8);
  emitSparks(P.pos.x, 1.4, P.pos.z, 16);
  screenFlash('radial-gradient(ellipse at center,rgba(255,60,30,.15) 30%,rgba(200,10,10,.7) 100%)');
  shake = Math.max(shake, 0.3);
  buzz([30, 30, 60]);
}
function screenFlash(bg) { const el = $('favfx'); el.style.background = bg; el.classList.remove('on'); void el.offsetWidth; el.classList.add('on'); }
function updateFavors(dt) {
  for (const k of iceBits) {
    if (k.life <= 0) continue;
    k.life -= dt;
    if (k.grav) { k.v.y -= 22 * dt; k.m.rotation.x += dt * 9; }
    k.m.position.addScaledVector(k.v, dt);
    if (k.m.position.y < 0.05 && k.grav) { k.m.position.y = 0.05; k.v.set(k.v.x * 0.4, -k.v.y * 0.3, k.v.z * 0.4); }
    const sc = k.s * Math.min(1, k.life / k.max * 2);
    if (k.grav) k.m.scale.setScalar(Math.max(0.01, sc));
    else { k.m.lookAt(k.m.position.x + k.v.x, k.m.position.y, k.m.position.z + k.v.z); k.m.scale.set(sc, sc, sc * 12); }
    if (k.life <= 0) k.m.visible = false;
  }
  if (strikeLight.intensity < 0.05) strikeLight.color.setHex(0xbfe6ff);
  // furia
  if (P.wrath > 0 && P.st !== 'ground') P.wrath = 0;
  if (P.wrath > 0) {
    P.wrath = Math.max(0, P.wrath - dt);
    const pu = 0.5 + 0.5 * Math.sin(tAlive * 10);
    const blink = P.wrath < WRATH_BLINK && Math.floor(P.wrath * 8) % 2 === 0;   // ultimi 2 s: lampeggia
    wrathAura.visible = !blink && P.wrath > 0;
    wrathAura.position.set(P.pos.x, 0, P.pos.z);
    wrathCol.material.opacity = 0.14 + 0.14 * pu; wrathRing.material.opacity = 0.45 + 0.35 * pu;
    wrathRing.scale.setScalar(1 + 0.08 * pu); wrathAura.rotation.y += dt * 2;
    if (!blink && Math.random() < dt * 30) emitEnergy(P.pos.x, P.pos.z, 1, 0.9, 4.5);
  } else wrathAura.visible = false;
  P.sweepW.mat.opacity = Math.max(0, P.sweepW.mat.opacity - dt * 2.2);
}
function resetFavors() {
  $('windfx').innerHTML = '';
  for (const k of iceBits) { k.life = 0; k.m.visible = false; }
  P.wrath = 0; wrathAura.visible = false; P.sweepW.mat.opacity = 0;
}
const FAVOR_DELAY = 0.35;          // secondi reali tra il level up e l'apertura (si vede l'esplosione)
const FAVOR_RESUME = 0.6;          // ritorno al gioco: il tempo riparte da fermo e risale a 1 in modo morbido
let favorOpen = false, favorT = 0, resumeT = 0;
function openFavor() {
  favorOpen = true;
  sid = null; input.x = input.y = 0; stickEl.classList.remove('on'); restPos(); atkBuf = 0;   // nessun input "appeso"
  $('favcards').innerHTML = FAVORS.map(f => `<button class="fcard" type="button" data-id="${f.id}">${f.icon}<span class="fname">${f.name}</span></button>`).join('');
  const el = $('favor'); el.hidden = false; el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
}
function closeFavor() {
  favorOpen = false; favorT = 0; resumeT = 0; $('favor').hidden = true;
}
$('favcards').addEventListener('click', ev => {
  const c = ev.target.closest('.fcard'); if (!c || !favorOpen) return;
  closeFavor(); resumeT = FAVOR_RESUME;
  if (c.dataset.id === 'ice') iceStorm(); else if (c.dataset.id === 'wrath') wrath();
});
function levelUp() {
  pLevel++; $('plv').textContent = 'Level ' + pLevel;
  resetCharge();
  skullGlow = 1.6;
  emitEnergy(P.pos.x, P.pos.z, 46, 0.8, 9, true);
  emitSparks(P.pos.x, 1.4, P.pos.z, 20);
  lvlT = 0; lvlRing.position.set(P.pos.x, 0.05, P.pos.z); lvlRing.visible = true;
  P.flash = 0.18; shake = 0.3; hitstop = 0.08;
  banner('Level ' + pLevel + '!');
  buzz([30, 40, 60]);
  favorT = FAVOR_DELAY;
}
function updateFx(dt) { updateDrops(dt); updateHeads(dt); updateTops(dt); updateShock(dt); updateAbsorbs(dt); updateEnergy(dt); updateCharge(dt); }
