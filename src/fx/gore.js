// Ritual — teste mozzate, busti tagliati, knight diviso
import {R} from '../core.js';
import {game} from '../core/game.js';
import {FRICTION, KB} from '../data/tuning/combat.js';
import {scene} from '../render/world.js';
import {emitBlood, emitFountain} from './blood.js';

// ---------- teste mozzate: rimbalzano, rotolano, possono cadere dal bordo ----------
import {crumpleLegs} from '../entities/death.js';
import {hitstop, shake} from '../core/juice.js';
import {system} from '../core/systems.js';
import {add} from './glow.js';
import {emitSparks} from './sparks.js';
export const heads = [];
const HEAD_R = 0.31, HEAD_LIFE = 4;
export const _q = new THREE.Quaternion(), _ax = new THREE.Vector3();
export function launchHead(e, kx, kz) { launchPiece(e.m.head, kx, kz, HEAD_R, true); }
// stacca un pezzo del modello (copia in scena) e lo lancia come oggetto fisico. r: raggio d'appoggio a terra
// flat: a terra non rotola ma si adagia dritto e scivola (es. il cappello del Sorcerer). Restituisce il pezzo (per ritoccarne la spinta)
export function launchPiece(src, kx, kz, r, bleed, speed = 1, flat = false) {
  let h = heads.find(o => !o.on);
  if (!h) { h = {on: false, v: new THREE.Vector3(), w: new THREE.Vector3(), g: null}; heads.push(h); }
  if (h.g) scene.remove(h.g);
  h.g = src.clone(); h.g.visible = true; scene.add(h.g);
  src.updateMatrixWorld(true);
  src.matrixWorld.decompose(h.g.position, h.g.quaternion, _ws);
  h.g.scale.copy(_ws); h.s = _ws.x; h.r = r; h.bleed = bleed;
  const sp = (4.5 + Math.random() * 1.5) * speed;
  h.v.set(kx * sp + (Math.random() - 0.5) * 1.5, 7 + Math.random() * 2, kz * sp + (Math.random() - 0.5) * 1.5);
  h.w.set((Math.random() - 0.5) * 18, (Math.random() - 0.5) * 10, (Math.random() - 0.5) * 18);
  h.on = true; h.t = 0; h.trail = 0; h.flat = flat;
  if (flat) h.rest = new THREE.Quaternion().setFromAxisAngle(_ax.set(0, 1, 0), Math.random() * Math.PI * 2);
  src.visible = false;
  return h;
}
const _ws = new THREE.Vector3();
export function updateHeads(dt) {
  for (const h of heads) {
    if (!h.on) continue;
    h.t += dt;
    const p = h.g.position, over = Math.hypot(p.x, p.z) > R;
    h.v.y -= 25 * dt;
    p.addScaledVector(h.v, dt);
    const grounded = !over && p.y <= h.r;
    if (grounded) {
      p.y = h.r;
      if (h.v.y < -2) {   // rimbalzo: perde energia, schizzo di sangue
        h.v.y *= -0.38; h.w.multiplyScalar(0.5);
        if (h.bleed) emitBlood(p.x, 0.3, p.z, h.v.x, h.v.z, 3);
      } else h.v.y = 0;
      const f = Math.exp(-2.2 * dt); h.v.x *= f; h.v.z *= f;
      // rotolamento: ruota attorno all'asse orizzontale perpendicolare al moto
      const sp = Math.hypot(h.v.x, h.v.z);
      if (h.flat) h.g.quaternion.slerp(h.rest, 1 - Math.exp(-14 * dt));   // si adagia dritto sulla tesa
      else if (sp > 0.05) { _ax.set(h.v.z / sp, 0, -h.v.x / sp); _q.setFromAxisAngle(_ax, sp * dt / h.r); h.g.quaternion.premultiply(_q); }
    } else {
      const wl = h.w.length();
      if (wl > 0.01) { _ax.copy(h.w).divideScalar(wl); _q.setFromAxisAngle(_ax, wl * dt); h.g.quaternion.premultiply(_q); }
      h.trail -= dt;
      if (h.bleed && h.t < 0.7 && h.trail <= 0) { h.trail = 0.04; emitBlood(p.x, p.y, p.z, -h.v.x, -h.v.z, 1); }
    }
    const k = h.t > HEAD_LIFE ? Math.max(0, 1 - (h.t - HEAD_LIFE) / 0.4) : 1;
    h.g.scale.setScalar(h.s * k);
    if (k <= 0 || p.y < -40) { h.on = false; scene.remove(h.g); }
  }
}
// ---------- Fighter tagliato a metà: il busto vola via con la spinta, le gambe restano ----------
export const tops = [];
export const CUT_Y = 0.84, CUT_GONE = 2.3;   // CUT_GONE: gambe e busto restano in scena insieme          // altezza del taglio (anca), in coordinate del modello
// part: 'top' = busto (senza gambe), 'legs' = solo gambe. speed: moltiplicatore della spinta
// Le gambe (e i pezzi del corpo con userData.lower, es. la gonna del Sorcerer) restano; il resto vola via
export function launchTop(e, kx, kz, part = 'top', speed = 1) {
  let t = tops.find(o => !o.on);
  if (!t) {
    t = {on: false, v: new THREE.Vector3(), w: new THREE.Group(), tip: new THREE.Group(), g: null};
    t.w.add(t.tip); scene.add(t.w); tops.push(t);
  }
  if (t.g) t.tip.remove(t.g);
  t.crumple = null;   // gambe del player: crollano sulle ginocchia (entities/death.js crumpleLegs)
  const body = e.m.body, legs = body.children.map((c, i) => (c === e.m.legL || c === e.m.legR || c.userData.lower) ? i : -1).filter(i => i >= 0);
  t.g = e.m.g.clone(); t.tip.add(t.g);
  const cb = t.g.children[0].children;
  if (part === 'legs') cb.forEach((c, i) => { if (!legs.includes(i)) c.visible = false; });
  else legs.forEach(i => { cb[i].visible = false; });
  // braccia aperte, in modo asimmetrico (un braccio largo e alto, l'altro più basso)
  const side = Math.random() < 0.5 ? 1 : -1;
  const aL = cb[body.children.indexOf(e.m.armL)], aR = cb[body.children.indexOf(e.m.armR)];
  aL.rotation.set(-0.5 - Math.random() * 0.4, 0, -(side > 0 ? 1.5 : 0.6) - Math.random() * 0.2);
  aR.rotation.set(0.3 + Math.random() * 0.4, 0, (side > 0 ? 0.6 : 1.5) + Math.random() * 0.2);
  const py = Math.atan2(kx, kz);
  const S = t.s = 1.35 * e.size;   // scala del modello (taglia dell'archetipo)
  t.w.position.set(e.pos.x, CUT_Y * S, e.pos.z); t.w.rotation.y = py; t.w.visible = true;
  t.tip.rotation.set(0, 0, 0);
  t.g.position.set(0, -CUT_Y * S, 0); t.g.rotation.set(0, e.yaw - py, 0); t.g.scale.setScalar(S);
  t.v.set(kx * KB * 0.6 * speed, 3.5, kz * KB * 0.6 * speed);
  t.on = true; t.t = 0; t.trail = 0;
  if (part === 'legs' || e.shattered) return t;
  // Fighter: sul posto restano solo le gambe
  e.cutHidden = body.children.filter((c, i) => c.visible && !legs.includes(i));
  e.cutHidden.forEach(c => { c.visible = false; });
  return t;
}
const _cut = new THREE.Vector3();
export function updateTops(dt) {
  for (const t of tops) {
    if (!t.on) continue;
    t.t += dt;
    const p = t.w.position, over = Math.hypot(p.x, p.z) > R;
    t.v.y -= 25 * dt;
    p.addScaledVector(t.v, dt);
    // cade all'indietro nel verso della spinta; oltre il bordo continua a ruotare mentre precipita
    t.tip.rotation.x = over ? t.tip.rotation.x + dt * 4 : Math.min(1.5, t.tip.rotation.x + dt * 5);
    if (t.crumple) crumpleLegs(t, over);
    if (!over && p.y <= 0.3) {
      p.y = 0.3;
      if (t.v.y < -3) { t.v.y *= -0.25; emitBlood(p.x, 0.4, p.z, t.v.x, t.v.z, 4); } else t.v.y = 0;
      const f = Math.exp(-FRICTION * 1.6 * dt); t.v.x *= f; t.v.z *= f;
    }
    t.trail -= dt;
    if (t.t < 0.8 && t.trail <= 0) {   // il busto perde sangue dal taglio
      t.trail = 0.035;
      t.g.localToWorld(_cut.set(0, CUT_Y, 0));
      emitBlood(_cut.x, _cut.y, _cut.z, -t.v.x, -t.v.z, 2);
    }
    const k = t.t > CUT_GONE - 0.3 ? Math.max(0, (CUT_GONE - t.t) / 0.3) : 1;
    t.g.scale.setScalar(t.s * k);
    if (k <= 0 || p.y < -40) { t.on = false; t.w.visible = false; }
  }
}
// ---------- Knight: tagliato a metà, le due metà volano via su angoli diversi ----------
const SLOWMO_T = 0.45, SLOWMO_SCALE = 0.3, K_SPLIT = 0.6;   // K_SPLIT: apertura (rad) tra le traiettorie delle metà
const waveMat = add(new THREE.MeshBasicMaterial({color: 0xdccbff, opacity: 0, side: THREE.DoubleSide}));
export const shockRing = new THREE.Mesh(new THREE.RingGeometry(0.8, 1, 48), waveMat);
shockRing.rotation.x = -Math.PI / 2; shockRing.visible = false; scene.add(shockRing);
game.shockT = -1;
export function splitKnight(e, kx, kz) {
  const py = Math.atan2(kx, kz), side = Math.random() < 0.5 ? 1 : -1;
  const a1 = py + K_SPLIT * side, a2 = py - K_SPLIT * side;
  launchTop(e, Math.sin(a1), Math.cos(a1), 'top', 1.05);
  launchTop(e, Math.sin(a2), Math.cos(a2), 'legs', 0.8);
  e.m.g.visible = false;
  const cx = e.pos.x, cz = e.pos.z;
  shockRing.position.set(cx, 0.06, cz); shockRing.visible = true; game.shockT = 0;
  emitSparks(cx, 1.3, cz, 30);
  emitBlood(cx, 1.2, cz, kx, kz, 22);
  emitFountain(cx, 1.1, cz, 14);
  game.slowmo = SLOWMO_T; game.slowScale = SLOWMO_SCALE; hitstop(0.16); shake(0.45);
  game.events.emit('knightSplit');
}
export function updateShock(dt) {
  if (game.shockT < 0) return;
  game.shockT += dt; const u = game.shockT / 0.45;
  shockRing.scale.setScalar(1 + u * 7); waveMat.opacity = Math.max(0, 0.9 * (1 - u));
  if (u >= 1) { game.shockT = -1; shockRing.visible = false; }
}
// registro dei sistemi (core/systems.js): aggiornamento e pulizia a ogni nuova partita
system({name: 'heads', phase: 'fx', order: 50, update: updateHeads, reset() { for (const h of heads) if (h.on) { h.on = false; scene.remove(h.g); } }});
system({name: 'tops', phase: 'fx', order: 60, update: updateTops, reset() { for (const t of tops) { t.on = false; t.w.visible = false; } }});
system({name: 'shock', phase: 'fx', order: 70, update: updateShock, reset() { game.shockT = -1; shockRing.visible = false; }});
