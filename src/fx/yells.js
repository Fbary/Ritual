// Ritual — fumetto dei nemici che cadono
// (script classico: condivide lo scope globale con gli altri file di src/, caricati in ordine da index.html)

const yells = [];
const YELL_T = 1.6;
function yell(e) {
  let y = yells.find(k => !k.e);
  if (!y) { y = {el: document.createElement('div')}; y.el.className = 'yell'; document.body.appendChild(y.el); yells.push(y); }
  y.e = e; y.el.textContent = 'Aaaahhhh!!'; y.el.style.display = '';
  y.tilt = (Math.random() - 0.5) * 14;
}
const _yv = new THREE.Vector3();
function updateYells() {
  for (const y of yells) {
    if (!y.e) continue;
    const e = y.e, t = e.tFall;
    if (!e.active || e.st !== 'fall' || t > YELL_T || state === 'menu') { y.e = null; y.el.style.display = 'none'; continue; }
    _yv.set(e.pos.x, e.pos.y + 3.3, e.pos.z).project(camera);
    const x = (_yv.x + 1) / 2 * innerWidth, h = (1 - _yv.y) / 2 * innerHeight;
    const w = y.w || (y.w = y.el.offsetWidth), right = x > innerWidth * 0.6;   // a destra: punta sul lato destro
    y.el.classList.toggle('r', right);
    let bx = right ? x - w + 18 : x - 18;
    bx = Math.max(8, Math.min(innerWidth - w - 8, bx));                        // resta sempre dentro lo schermo
    const by = Math.max(8, Math.min(innerHeight - 56, h - 44));
    const pop = Math.min(1, t / 0.12), s = pop * (1 + 0.25 * (1 - pop)) * Math.max(0, 1 - t / YELL_T);   // entra con un pop, poi si rimpicciolisce
    y.el.style.transform = `translate(${bx.toFixed(1)}px,${by.toFixed(1)}px) rotate(${y.tilt.toFixed(1)}deg) scale(${s.toFixed(3)})`;
  }
}
game.events.on('enemyFell', ({enemy}) => yell(enemy));
