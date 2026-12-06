// Ritual — power-up permanenti
// (script classico: condivide lo scope globale con gli altri file di src/, caricati in ordine da index.html)

// ---------- potenziamenti: livelli salvati, costo crescente per livello ----------
// raggio per livello: base senza upgrade, poi valori raddoppiati (livello 5 = 8.1 m)
const magnetR = lv => lv ? MAGNET_R * (1 + 0.25 * lv) * 2 : MAGNET_R;
const UPGRADES = [
  {id: 'magnet', name: 'Magnet', max: 5, costs: [10, 20, 35, 55, 80],
   // magnete a U: corpo grigio, estremità rossa e blu
   icon: '<svg class="uicon" viewBox="0 0 32 32" aria-hidden="true"><path d="M5 3H13V16A3 3 0 0 0 19 16V3H27V16A11 11 0 0 1 5 16Z" fill="#6b7680"/><path d="M5 16A11 11 0 0 0 27 16H25A9 9 0 0 1 7 16Z" fill="#525c65"/><rect x="5" y="3" width="8" height="6" fill="#e0453b"/><rect x="19" y="3" width="8" height="6" fill="#2f8fe0"/><rect x="5" y="3" width="8" height="1.6" fill="#f07a70"/><rect x="19" y="3" width="8" height="1.6" fill="#6cb8f5"/></svg>',
   desc: 'Increases the range within which coins, hearts and shields on the ground are pulled towards you.',
   value: lv => magnetR(lv),
   stat: lv => `Range: ${magnetR(lv).toFixed(1)} m`},
  {id: 'health', name: 'Max Health', max: 3, costs: [30, 60, 100],
   icon: `<span class="uicon uiheart">${heartSvg}</span>`,
   desc: 'Adds one extra heart to your maximum health.',
   value: lv => MAX_HP + lv,
   stat: lv => `Hearts: ${MAX_HP + lv}`},
];
const upgLv = Object.assign({}, SAVE.get('upgrades', {}));
const lvOf = id => Math.max(0, Math.min(UPGRADES.find(u => u.id === id).max, upgLv[id] | 0));
const upg = id => UPGRADES.find(u => u.id === id);
function applyUpgrades() {
  P.magnet = upg('magnet').value(lvOf('magnet'));
  maxHp = upg('health').value(lvOf('health'));
}
applyUpgrades();
function renderUpgrades(fresh) {
  $('upgcoinsN').textContent = coins;
  $('upglist').innerHTML = UPGRADES.map(u => {
    const lv = lvOf(u.id), maxed = lv >= u.max, cost = maxed ? 0 : u.costs[lv];
    const pips = Array.from({length: u.max}, (_, i) => `<span class="pip${i < lv ? ' on' : ''}${fresh === u.id && i === lv - 1 ? ' new' : ''}"></span>`).join('');
    return `<div class="urow" data-id="${u.id}">
      <div class="uname">${u.icon || ''}<span>${u.name}</span><button class="uinfo" type="button" aria-label="Info ${u.name} (hold)">i</button></div>
      <div class="upips" aria-label="Level ${lv} of ${u.max}">${pips}<span class="ulv">${lv}/${u.max}</span></div>
      <div class="ucost${maxed ? ' max' : coins < cost ? ' poor' : ''}">${maxed ? 'MAX' : `<span class="ci"></span>${cost}`}</div>
      <button class="ubuy" type="button" aria-label="Upgrade ${u.name}"${maxed ? ' disabled' : ''}>+</button>
    </div>`;
  }).join('');
}
function buyUpgrade(id, btn) {
  const u = UPGRADES.find(x => x.id === id), lv = lvOf(id);
  if (lv >= u.max) return;
  if (coins < u.costs[lv]) { btn.classList.remove('nope'); void btn.offsetWidth; btn.classList.add('nope'); return; }
  coins -= u.costs[lv]; upgLv[id] = lv + 1;
  SAVE.set('coins', coins); SAVE.set('upgrades', upgLv);
  applyUpgrades(); showCoins(); renderUpgrades(id);
}
// info: la bubble resta visibile solo mentre il tasto i è tenuto premuto
let heldInfo = null;
function showUpgInfo(btn) {
  const u = UPGRADES.find(x => x.id === btn.closest('.urow').dataset.id), lv = lvOf(u.id), bb = $('ububble');
  $('ubtitle').textContent = u.name; $('ubdesc').textContent = u.desc;
  $('ubstat').textContent = u.stat(lv) + (lv < u.max ? ` → ${u.stat(lv + 1).split(': ')[1]} at next level` : ' (max)');
  bb.hidden = false; btn.classList.add('held'); heldInfo = btn;
  // sopra il tasto se c'è spazio, altrimenti sotto; freccia puntata sul tasto
  const r = btn.getBoundingClientRect(), w = bb.offsetWidth, h = bb.offsetHeight;
  const left = Math.max(12, Math.min(innerWidth - w - 12, r.left + r.width / 2 - 24));
  const below = r.top - h - 12 < 8;
  bb.classList.toggle('below', below);
  bb.style.left = left + 'px'; bb.style.top = (below ? r.bottom + 12 : r.top - h - 12) + 'px';
  bb.style.setProperty('--ax', (r.left + r.width / 2 - left - 6) + 'px');
}
function hideUpgInfo() {
  $('ububble').hidden = true;
  if (heldInfo) heldInfo.classList.remove('held');
  heldInfo = null;
}
$('upglist').addEventListener('click', ev => {
  const row = ev.target.closest('.urow'), b = ev.target.closest('.ubuy');
  if (row && b) buyUpgrade(row.dataset.id, b);
});
$('upglist').addEventListener('pointerdown', ev => {
  const b = ev.target.closest('.uinfo'); if (!b) return;
  ev.preventDefault();
  try { b.setPointerCapture(ev.pointerId); } catch (_) {}
  showUpgInfo(b);
});
for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) $('upglist').addEventListener(t, () => { if (heldInfo) hideUpgInfo(); });
$('upglist').addEventListener('contextmenu', ev => { if (ev.target.closest('.uinfo')) ev.preventDefault(); });
$('upglist').addEventListener('keydown', ev => { const b = ev.target.closest('.uinfo'); if (b && (ev.key === ' ' || ev.key === 'Enter') && !ev.repeat) { ev.preventDefault(); showUpgInfo(b); } });
$('upglist').addEventListener('keyup', ev => { if (heldInfo && (ev.key === ' ' || ev.key === 'Enter')) hideUpgInfo(); });
function openUpgrades() {
  renderUpgrades();
  $('upg').hidden = false; document.body.classList.add('upgopen');
  $('upgback').focus();
}
function closeUpgrades() {
  hideUpgInfo();
  $('upg').hidden = true; document.body.classList.remove('upgopen');
  $('upgbtn').focus();
}
$('upgbtn').addEventListener('click', openUpgrades);
$('upgback').addEventListener('click', closeUpgrades);
$('exit').addEventListener('click', () => {
  window.close();                            // funziona nell'app installata; nel browser può essere bloccato
  setTimeout(() => { const n = $('mnote'); n.style.opacity = 1; setTimeout(() => n.style.opacity = 0, 2200); }, 300);
});
$('atk').addEventListener('pointerdown', e => {
  e.preventDefault(); pressAttack();
  $('atk').classList.add('down');
});
for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) $('atk').addEventListener(ev, () => $('atk').classList.remove('down'));
