// Ritual — fumetti: nemici che cadono, player in bilico sul bordo
import {game} from '../core/game.js';
import {camera} from '../render/camera.js';

const yells = [];
const YELL_T = 1.6;
// clock(): da quanto è aperto il fumetto (s), oppure -1 quando deve sparire. dur: dopo quanto si spegne (Infinity = finché dura il clock)
function yell(e, text, clock, dur = YELL_T) {
  let y = yells.find(k => !k.e);
  if (!y) { y = {el: document.createElement('div')}; y.el.className = 'yell'; document.body.appendChild(y.el); yells.push(y); }
  y.e = e; y.el.textContent = text; y.el.style.display = ''; y.w = 0;
  y.clock = clock; y.dur = dur;
  y.tilt = (Math.random() - 0.5) * 14;
}
const _yv = new THREE.Vector3();
export function updateYells() {
  for (const y of yells) {
    if (!y.e) continue;
    const e = y.e, t = y.clock();
    if (t < 0 || t > y.dur || game.state === 'menu' || game.state === 'over') { y.e = null; y.el.style.display = 'none'; continue; }
    _yv.set(e.pos.x, e.pos.y + 3.3, e.pos.z).project(camera);
    const x = (_yv.x + 1) / 2 * innerWidth, h = (1 - _yv.y) / 2 * innerHeight;
    const w = y.w || (y.w = y.el.offsetWidth), right = x > innerWidth * 0.6;   // a destra: punta sul lato destro
    y.el.classList.toggle('r', right);
    let bx = right ? x - w + 18 : x - 18;
    bx = Math.max(8, Math.min(innerWidth - w - 8, bx));                        // resta sempre dentro lo schermo
    const by = Math.max(8, Math.min(innerHeight - 56, h - 44));
    const pop = Math.min(1, t / 0.12), s = pop * (1 + 0.25 * (1 - pop)) * (y.dur < Infinity ? Math.max(0, 1 - t / y.dur) : 1);   // entra con un pop, poi si rimpicciolisce
    y.el.style.transform = `translate(${bx.toFixed(1)}px,${by.toFixed(1)}px) rotate(${y.tilt.toFixed(1)}deg) scale(${s.toFixed(3)})`;
  }
}
const fallClock = e => () => (e.active !== false && e.st === 'fall' ? e.tFall : -1);
game.events.on('enemyFell', ({enemy}) => yell(enemy, 'Aaaahhhh!!', fallClock(enemy)));
// player sul ciglio: "Whoa!" finché barcolla; se poi cade, lo stesso fumetto diventa l'urlo della caduta
game.events.on('playerTeeter', ({player}) => yell(player, 'Whoa!', () => (player.teetering ? player.teeterT : -1), Infinity));
game.events.on('playerFell', ({player}) => {
  const y = yells.find(k => k.e === player);
  if (y) { y.e = null; y.el.style.display = 'none'; }
  yell(player, 'Aaaahhhh!!', fallClock(player));
});
