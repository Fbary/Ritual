// Ritual — stato Congelato (Ice Storm): bloccato in un blocco di ghiaccio per ICE_T secondi
// non attacca e non para (lo scudo del Knight non regge); ucciso o spinto oltre il bordo, il ghiaccio esplode in schegge
// (dal livello 5 di Infuse Ice le schegge chiudono nel blocco i nemici entro ICE_SPREAD_R)
import {EDGE} from '../../core.js';
import {game} from '../../core/game.js';
import {StatusEffect} from './StatusEffect.js';
import {scene} from '../../render/world.js';
import {addPool, ghost} from '../../fx/instanced.js';
import {ICE_SPREAD_R} from '../../data/tuning/elements.js';
import {infuseCooldown} from './infuseCd.js';
import {hitstop, shake} from '../../core/juice.js';
import {system} from '../../core/systems.js';
import {enemies} from '../../entities/enemies/pool.js';
import {elementLevel} from '../elements.js';
import {add, strikeLight} from '../../fx/glow.js';
import {emitSparks} from '../../fx/sparks.js';
const ICE_T = 8, ICE_BLINK = 3, ICE_FRICTION = 4;   // ultimi 3 s: il ghiaccio lampeggia
const iceMat = add(new THREE.MeshBasicMaterial({color: 0x7fd0ff, opacity: 0.42}));
const iceShardMat = add(new THREE.MeshBasicMaterial({color: 0x5fbcff}));
const iceGeo = new THREE.BoxGeometry(1, 1, 1);
const iceBits = [];   // schegge e raffiche (cubetti additivi)
export function iceBit(x, y, z, vx, vy, vz, life, s, grav) {
  let k = iceBits.find(b => b.life <= 0);
  if (!k) { k = {m: ghost(addPool, 'box', [1, 1, 1], iceShardMat), v: new THREE.Vector3(), life: 0}; iceBits.push(k); }   // additive, istanziate (fx/instanced.js)
  k.m.position.set(x, y, z); k.v.set(vx, vy, vz); k.life = k.max = life; k.s = s; k.grav = grav; k.m.visible = true;
  k.m.rotation.set(Math.random() * 3, Math.random() * 3, 0);
  k.m.scale.setScalar(s);   // già della sua misura nel primo frame (anche se nasce dopo updateIceBits)
}
function makeIce(e) {   // blocchi di ghiaccio attorno al corpo (in coordinate del mondo, non scalati col modello)
  const g = new THREE.Group(), slime = e.body.ice === 'low';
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
export class Frozen extends StatusEffect {
  constructor() { super('frozen', ICE_T); this.flags = ['defenseless']; this.controls = true; }
  onApply(e) {
    if (!e.ice) e.ice = makeIce(e);
    e.atkT = -1; e.stun = 0;
    e.ice.rotation.y = Math.random() * Math.PI * 2;
    e.onFreeze();
    const H = e.ice.userData.H;
    for (let i = 0; i < 10; i++) iceBit(e.pos.x + (Math.random() - 0.5) * 1.4, Math.random() * H, e.pos.z + (Math.random() - 0.5) * 1.4,
      (Math.random() - 0.5) * 3, 1 + Math.random() * 2, (Math.random() - 0.5) * 3, 0.35 + Math.random() * 0.2, 0.12 + Math.random() * 0.1, true);
  }
  onRemove(e) { if (e.ice) e.ice.visible = false; }
  // bloccato nel ghiaccio: scivola solo per le spinte (al posto dell'IA)
  control(e, dt) {
    this.t -= dt;
    const f = Math.exp(-ICE_FRICTION * dt); e.vel.x *= f; e.vel.z *= f;
    e.pos.x += e.vel.x * dt; e.pos.z += e.vel.z * dt;
    if (Math.hypot(e.pos.x, e.pos.z) > EDGE) { this.shatter(e, e.vel.x, e.vel.z); e.startFall(); return; }
    if (this.t <= 0) this.thaw(e);
  }
  // il ghiaccio si scioglie: tornano i comportamenti
  thaw(e) {
    e.statuses.remove(this); infuseCooldown(e, 'frost');   // finito per il tempo (non per morte): cooldown dell'infusione
    e.atkT = -1; e.cd = Math.max(e.cd, 0.6);
    e.go(e.roamAi);
    const H = e.ice.userData.H;
    for (let i = 0; i < 8; i++) iceBit(e.pos.x + (Math.random() - 0.5) * 1.2, Math.random() * H, e.pos.z + (Math.random() - 0.5) * 1.2,
      (Math.random() - 0.5) * 1.5, -0.5, (Math.random() - 0.5) * 1.5, 0.4, 0.14, true);
  }
  // morte da congelato: il blocco esplode in schegge
  shatter(e, kx, kz) {
    e.statuses.remove(this);
    const H = e.ice.userData.H;
    for (let i = 0; i < 34; i++) {
      const a = Math.atan2(kx, kz) + (Math.random() - 0.5) * 2.6, sp = 3 + Math.random() * 7;
      iceBit(e.pos.x + (Math.random() - 0.5) * 0.8, 0.2 + Math.random() * H, e.pos.z + (Math.random() - 0.5) * 0.8,
        Math.sin(a) * sp, 2 + Math.random() * 6, Math.cos(a) * sp, 0.6 + Math.random() * 0.5, 0.14 + Math.random() * 0.2, true);
    }
    emitSparks(e.pos.x, 1.2, e.pos.z, 10);
    // livello 5: le schegge chiudono nel blocco chi è vicino (gelato o no)
    if (elementLevel('frost') >= 5) for (const o of enemies) if (o !== e && o.active && o.st === 'ground' && !o.has('frozen') && Math.hypot(o.pos.x - e.pos.x, o.pos.z - e.pos.z) < ICE_SPREAD_R + o.reach) {
      o.statuses.remove('chill'); o.statuses.add(new Frozen()); game.events.emit('iceBlock', {enemy: o});
    }
    strikeLight.color.setHex(0x9fdcff);
    shake(0.28); hitstop(0.08);
  }
  tint(mats) { for (const mt of mats) mt.emissive.setRGB(0.06, 0.22, 0.34); }
  render(e) {   // ultimi ICE_BLINK secondi: il ghiaccio lampeggia
    e.ice.visible = e.st === 'ground' && !(this.t < ICE_BLINK && Math.floor(this.t * 8) % 2 === 0);
    if (e.ice.visible) e.ice.position.set(e.pos.x, 0, e.pos.z);
  }
}
// schegge e raffiche di ghiaccio
export function updateIceBits(dt) {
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
}
export function clearIceBits() { for (const k of iceBits) { k.life = 0; k.m.visible = false; } }
// registro dei sistemi (core/systems.js): aggiornamento e pulizia a ogni nuova partita
system({name: 'iceBits', phase: 'fx', order: 160, update: updateIceBits, reset: clearIceBits});
