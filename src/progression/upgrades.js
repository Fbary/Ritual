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
  P.stats.setBase('magnet', upg('magnet').value(lvOf('magnet')));
  maxHp = upg('health').value(lvOf('health'));
}
applyUpgrades();
// acquisto di un livello: 'max' (già al massimo), 'poor' (coin insufficienti) oppure 'ok'
function buyUpgrade(id) {
  const u = upg(id), lv = lvOf(id);
  if (lv >= u.max) return 'max';
  if (coins < u.costs[lv]) return 'poor';
  coins -= u.costs[lv]; upgLv[id] = lv + 1;
  SAVE.set('coins', coins); SAVE.set('upgrades', upgLv);
  applyUpgrades(); showCoins();
  return 'ok';
}
