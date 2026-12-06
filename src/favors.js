// Ritual — God's Favor: Ice Storm, Wrath
// (script classico: condivide lo scope globale con gli altri file di src/, caricati in ordine da index.html)

// ---------- God's Favor: al level up il gioco si ferma e si sceglie una di due schede ----------
const FAVORS = [
  {id: 'ice', name: 'Ice Storm', icon: '<svg viewBox="0 0 64 64" aria-hidden="true"><g stroke="#3ea6e0" stroke-width="5" stroke-linecap="round" fill="none"><path d="M32 6v52M9.5 19l45 26M9.5 45l45-26"/><path d="M25 10l7 6 7-6M25 54l7-6 7 6M8 28l9-2-3-9M56 36l-9 2 3 9M8 36l9 2-3 9M56 28l-9-2 3-9" stroke-width="4"/></g><circle cx="32" cy="32" r="5" fill="#bfeaff"/></svg>'},
  {id: 'wrath', name: 'Wrath', icon: '<svg viewBox="0 0 64 64" aria-hidden="true"><defs><radialGradient id="wg"><stop offset=".35" stop-color="#ff3a24" stop-opacity=".75"/><stop offset="1" stop-color="#ff3a24" stop-opacity="0"/></radialGradient></defs><circle cx="32" cy="32" r="31" fill="url(#wg)"/><g fill="#e8262c"><path d="M14 22l-6-4 3 8zM50 22l6-4-3 8zM20 10l-2-7 5 6zM44 10l2-7-5 6zM32 5l-2-5h4z"/><path d="M9 40l-6 3 7 1zM55 40l6 3-7 1z"/></g><path d="M32 11c-11 0-18 7-18 17 0 6 3 10 6 12v6h24v-6c3-2 6-6 6-12 0-10-7-17-18-17z" fill="#f3ead9"/><path d="M23 46v6h18v-6z" fill="#f3ead9"/><path d="M28 46v6M32 46v6M36 46v6" stroke="#8a2a20" stroke-width="2"/><path d="M20 28l9 1-1 7h-6zM44 28l-9 1 1 7h6z" fill="#3a0a0a"/><circle cx="25.5" cy="31.5" r="2.8" fill="#ff3a24"/><circle cx="38.5" cy="31.5" r="2.8" fill="#ff3a24"/><circle cx="25.5" cy="31.5" r="1.2" fill="#ffd27a"/><circle cx="38.5" cy="31.5" r="1.2" fill="#ffd27a"/><path d="M32 37l-2.5 4h5z" fill="#3a0a0a"/></svg>'},
];
function iceStorm() {   // folata istantanea: tutti i nemici a terra congelati nello stesso momento
  for (const e of enemies) if (e.active && e.st === 'ground') e.statuses.add(new Frozen());
  game.screenFx.flash('radial-gradient(ellipse at center,rgba(160,225,255,.35) 20%,rgba(90,190,255,.75) 100%)');
  game.screenFx.windPass();
  shake = Math.max(shake, 0.25);
  game.haptics.buzz([20, 30, 40]);
}
function wrath() {
  P.statuses.add(new Wrath());
  emitEnergy(P.pos.x, P.pos.z, 40, 1, 8);
  emitSparks(P.pos.x, 1.4, P.pos.z, 16);
  game.screenFx.flash('radial-gradient(ellipse at center,rgba(255,60,30,.15) 30%,rgba(200,10,10,.7) 100%)');
  shake = Math.max(shake, 0.3);
  game.haptics.buzz([30, 30, 60]);
}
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
  P.statuses.update(dt);   // furia
  P.sweepW.mat.opacity = Math.max(0, P.sweepW.mat.opacity - dt * 2.2);
}
function resetFavors() {
  game.screenFx.clearWind();
  for (const k of iceBits) { k.life = 0; k.m.visible = false; }
  P.statuses.clear(); P.sweepW.mat.opacity = 0;
}
const FAVOR_DELAY = 0.35;          // secondi reali tra il level up e l'apertura (si vede l'esplosione)
const FAVOR_RESUME = 0.6;          // ritorno al gioco: il tempo riparte da fermo e risale a 1 in modo morbido
let favorOpen = false, favorT = 0, resumeT = 0;
function openFavor() {
  favorOpen = true;
  game.input.releaseStick(); atkBuf = 0;   // nessun input "appeso"
  game.favorPanel.show(FAVORS);
}
function closeFavor() {
  favorOpen = false; favorT = 0; resumeT = 0; game.favorPanel.hide();
}
function chooseFavor(id) {
  if (!favorOpen) return;
  closeFavor(); resumeT = FAVOR_RESUME;
  if (id === 'ice') iceStorm(); else if (id === 'wrath') wrath();
}
function levelUp() {
  pLevel++; game.hud.setLevel(pLevel);
  resetCharge();
  skullGlow = 1.6;
  emitEnergy(P.pos.x, P.pos.z, 46, 0.8, 9, true);
  emitSparks(P.pos.x, 1.4, P.pos.z, 20);
  lvlT = 0; lvlRing.position.set(P.pos.x, 0.05, P.pos.z); lvlRing.visible = true;
  P.flash = 0.18; shake = 0.3; hitstop = 0.08;
  game.hud.banner('Level ' + pLevel + '!');
  game.haptics.buzz([30, 40, 60]);
  favorT = FAVOR_DELAY;
}
function updateFx(dt) { updateDrops(dt); updateHeads(dt); updateTops(dt); updateShock(dt); updateAbsorbs(dt); updateEnergy(dt); updateCharge(dt); }
