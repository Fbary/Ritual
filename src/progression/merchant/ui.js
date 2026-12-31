// Ritual — interfaccia del negozio (elementi HTML sopra la scena): prezzi sui pilastri, scheda dell'oggetto vicino, fumetto dello
// spirito, pulsante d'attacco che diventa "compra" o "campana", monete che volano. Che cosa mostrare lo dice Merchant.js
import {game} from '../../core/game.js';
import {SHOP} from '../../data/shop.js';
import {BUY_T} from '../../data/tuning/merchant.js';
import {camera} from '../../render/camera.js';
import {potionSvg} from '../../ui/icons.js';
import {peds} from './stand.js';

const div = (cls, parent) => { const e = document.createElement('div'); e.className = cls; e.hidden = true; parent.appendChild(e); return e; };
const layer = div('mtags', document.body); layer.hidden = false;
const card = div('mcard', layer);                       // scheda dell'oggetto vicino (in alto al centro)
const tags = new Map(peds.map(p => [p, div('mtag', layer)]));   // prezzo sopra ogni pilastro
const bubble = div('mbubble', document.body);           // fumetto sopra lo spirito
// punto del mondo → pixel sullo schermo
function toScreen(x, y, z) {
  const v = new THREE.Vector3(x, y, z).project(camera);
  return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight];
}
function pin(el, x, y, z) {   // l'elemento sta sopra quel punto, centrato
  const [px, py] = toScreen(x, y, z);
  el.style.transform = `translate(${px.toFixed(1)}px,${py.toFixed(1)}px) translate(-50%,-100%)`;
}
export function hideShop() { card.hidden = true; for (const t of tags.values()) t.hidden = true; }

// ---------- fumetto ----------
export function say(line) {   // null: niente fumetto
  bubble.hidden = line == null; if (bubble.hidden) return;
  bubble.textContent = line;
  bubble.classList.remove('pop'); void bubble.offsetWidth; bubble.classList.add('pop');
}
export function placeBubble(x, z) { if (!bubble.hidden) pin(bubble, x, 4.1, z); }   // ben staccato sopra la testa

// ---------- prezzi e scheda ----------
const HINT = {ok: 'Hold to buy', poor: 'Not enough coins', sold: 'Sold out'};
// show: il negozio si vede · near: pilastro vicino al player (il suo prezzo passa nella scheda) · m: Merchant (status, price)
export function renderShop(show, near, m) {
  const priceOf = (p, st) => st === 'sold' ? 'Sold' : st === 'full' ? 'Full' : `<span class="ci"></span>${m.price(p.item)}`;
  for (const [p, tag] of tags) {
    tag.hidden = !show || !p.item || p === near; if (tag.hidden) continue;
    const st = m.status(p), key = st + m.price(p.item);
    if (tag.dataset.key !== key) { tag.dataset.key = key; tag.className = 'mtag ' + st; tag.innerHTML = `<div class="mprice">${priceOf(p, st)}</div>`; }
    pin(tag, p.x, p.hold.position.y + 0.9, p.z);
  }
  const p = show && near;
  card.hidden = !p;
  bubble.classList.toggle('muted', !!p);   // con la scheda aperta il fumetto si nasconde (non le si sovrappone)
  if (!p) return;
  const st = m.status(p), it = SHOP[p.item], key = p.item + st + m.price(p.item);
  if (card.dataset.key === key) return;
  card.dataset.key = key; card.className = 'mcard ' + st;
  card.innerHTML = `<div class="mname"><span class="mic mpot">${potionSvg(it.icon)}</span>${it.name}</div><div class="mdesc">${it.desc}</div><div class="mprice">${priceOf(p, st)}</div><div class="mhint">${st === 'full' ? it.fullHint : HINT[st]}</div>`;
}

// ---------- pulsante d'attacco ----------
// buy: 'ok' (si può comprare), 'no' (non si può) o null · bell: vicino alla campana (il tocco la suona). L'anello è la pressione tenuta
export function renderButton(buy, bell) {
  const btn = game.hud.atkBtn, h = game.input.held;
  btn.classList.toggle('bell', !buy && bell);
  btn.classList.toggle('buy', !!buy);
  btn.classList.toggle('nobuy', buy === 'no');
  if (!buy) return;
  btn.style.setProperty('--cd', (h && h.buy ? Math.min(1, h.t / BUY_T) : 0).toFixed(3));
  btn.classList.remove('cool');
}

// ---------- monete che volano dal contatore allo spirito in (x, z) ----------
export function payFx(x, z) {
  const from = game.hud.coinBox.getBoundingClientRect(), [tx, ty] = toScreen(x, 1.6, z);
  for (let i = 0; i < 4; i++) {
    const f = document.createElement('div'); f.className = 'ci flycoin';
    f.style.transform = `translate(${from.left + 10}px,${from.top + 10}px)`; f.style.transitionDelay = (i * 0.07) + 's';
    document.body.appendChild(f);
    requestAnimationFrame(() => requestAnimationFrame(() => { f.style.transform = `translate(${tx - 8 + (i - 1.5) * 6}px,${ty - 8}px) scale(.8)`; }));
    setTimeout(() => f.remove(), 800 + i * 70);
  }
}
