// Ritual — frecce dell'Archer: volo, colpo sul player, respinte dal fendente del player (tornano indietro sue)
import {PAL} from '../../data/palette.js';
import {GRAV, R} from '../../core.js';
import {game} from '../../core/game.js';
import {angDiff} from '../../core/math.js';
import {ARROW_DEFLECT, DEFLECT_ARC, DEFLECT_SWING, ARROW_REFLECT_BACK} from '../../data/tuning/combat.js';
import {ARROW_HIT_R, ARROW_SPEED} from '../../data/tuning/enemies.js';
import {Hit, resolveHit} from '../../combat/Hit.js';
import {lam, scene} from '../../render/world.js';
import {P} from '../Player.js';
import {emitSparks} from '../../fx/sparks.js';
import {enemies} from './pool.js';
import {hitstop, setImpact, shake} from '../../core/juice.js';
import {system} from '../../core/systems.js';
export const arrows = [];
const ARROW_SHAFT = 0x7a4a26, TRAIL_OP = 0.6, TRAIL_GAP = 0.78;   // TRAIL_GAP: la scia inizia dietro le penne
// sfumatura della scia: piena vicino alla freccia, sparisce in coda (alphaMap legge il canale verde)
let fadeTex = null;
function trailFade() {
  if (fadeTex) return fadeTex;
  const c = document.createElement('canvas'); c.width = 1; c.height = 64;
  const x = c.getContext('2d'), gr = x.createLinearGradient(0, 0, 0, 64);
  gr.addColorStop(0, '#000'); gr.addColorStop(0.5, '#555'); gr.addColorStop(1, '#fff');   // in alto nel canvas (v=1, +y locale) = coda trasparente
  x.fillStyle = gr; x.fillRect(0, 0, 1, 64);
  return (fadeTex = new THREE.CanvasTexture(c));
}
function setTrail(a, len) { a.trail.scale.y = len; a.trail.position.z = -TRAIL_GAP - len / 2; }
function makeArrow() {
  const g = new THREE.Group(), shaftMat = lam(ARROW_SHAFT), fletchMat = lam(0xffffff);
  g.rotation.order = 'YXZ'; g.scale.setScalar(1.3);
  const pc = (w, h, d, mat, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.z = z; m.castShadow = true; g.add(m); return m; };
  pc(0.07, 0.07, 1.2, shaftMat, 0);
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.32, 8), lam(0xb7c2cb));   // punta conica
  tip.rotation.x = Math.PI / 2; tip.position.z = 0.76; tip.castShadow = true; g.add(tip);
  pc(0.03, 0.22, 0.26, fletchMat, -0.5); pc(0.22, 0.03, 0.26, fletchMat, -0.5);
  // scia: separata dalla freccia (parte dietro le penne), sfumata fino a sparire e assottigliata in coda
  const trailMat = new THREE.MeshBasicMaterial({color: PAL.danger, transparent: true, opacity: TRAIL_OP, depthWrite: false, side: THREE.DoubleSide, alphaMap: trailFade()});
  const tg = new THREE.PlaneGeometry(0.16, 1, 1, 6), tp = tg.attributes.position;
  for (let i = 0; i < tp.count; i++) tp.setX(i, tp.getX(i) * (1 - 0.7 * (tp.getY(i) + 0.5)));   // assottigliata in coda (+y locale = indietro)
  const trail = new THREE.Mesh(tg, trailMat);
  trail.rotation.x = -Math.PI / 2; g.add(trail);
  scene.add(g);
  return {g, shaftMat, fletchMat, trail, trailMat, v: new THREE.Vector3(), on: false};
}
export function shootArrow(e) {
  let a = arrows.find(k => !k.on);
  if (!a) { a = makeArrow(); arrows.push(a); }
  // parte dalla mano con l'arco (a sinistra dell'arciere), verso il punto mirato
  const c = Math.cos(e.yaw), s = Math.sin(e.yaw), lx = -0.57, lz = 1.1;
  const x = e.pos.x + lx * c + lz * s, z = e.pos.z - lx * s + lz * c;
  let dx = (e.tx ?? P.pos.x) - x, dz = (e.tz ?? P.pos.z) - z;
  const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
  Object.assign(a, {on: true, t: 0, fall: false, deflected: false, owner: e, x0: x, z0: z});   // x0, z0: da dove è partita
  a.v.set(dx * ARROW_SPEED, 0, dz * ARROW_SPEED);
  a.g.position.set(x, 1.9, z); a.g.rotation.set(0, Math.atan2(dx, dz), 0); a.g.visible = true;
  a.shaftMat.color.setHex(ARROW_SHAFT); a.fletchMat.color.setHex(0xffffff);
  a.shaftMat.emissive.setScalar(0); a.trailMat.color.setHex(PAL.danger); a.trailMat.opacity = TRAIL_OP;
  setTrail(a, 2.8);
}
// il fendente del player intercetta le frecce in volo e le rilancia, molto più veloci
// (range / arc: dove intercetta; di base la portata dell'arma)
export function deflectArrows(range = P.stats.get('atkRange') + 0.6, arc = DEFLECT_ARC) {
  for (const a of arrows) {
    if (!a.on || a.fall || a.deflected) continue;
    const dx = a.g.position.x - P.pos.x, dz = a.g.position.z - P.pos.z, d = Math.hypot(dx, dz);
    if (d > range || angDiff(P.yaw, Math.atan2(dx, dz)) > arc) continue;
    if (ARROW_REFLECT_BACK) { turnArrow(a, backDir(a)); continue; }
    // rimbalzo a specchio sull'arco del fendente: la superficie è la curva attorno al player,
    // quindi la normale nel punto d'impatto è radiale (dal player verso la freccia)
    const nx = dx / (d || 1), nz = dz / (d || 1), vn = a.v.x * nx + a.v.z * nz;
    let rx = a.v.x, rz = a.v.z;
    if (vn < 0) { rx -= 2 * vn * nx; rz -= 2 * vn * nz; }   // in arrivo: riflessa
    else { rx += nx * vn; rz += nz * vn; }                 // già in uscita (di striscio): prosegue allontanandosi
    // effetto dello swing: la lama spazza da destra a sinistra e "taglia" la freccia in quel verso
    // (tangente all'arco nel punto d'impatto)
    const rl = Math.hypot(rx, rz) || 1;
    rx = rx / rl - nz * DEFLECT_SWING; rz = rz / rl + nx * DEFLECT_SWING;
    turnArrow(a, Math.atan2(rx, rz));
  }
}
// direzione di ritorno: esattamente all'indietro sulla sua traiettoria, verso il punto da cui è partita
export const backDir = a => Math.atan2(-a.v.x, -a.v.z);
// freccia respinta: diventa del player (azzurra), riparte molto più veloce nella direzione dir
export function turnArrow(a, dir) {
  a.deflected = true; a.t = 0;
  a.v.set(Math.sin(dir) * ARROW_SPEED * ARROW_DEFLECT, 0, Math.cos(dir) * ARROW_SPEED * ARROW_DEFLECT);
  a.g.rotation.y = dir;
  a.shaftMat.color.setHex(PAL.player); a.fletchMat.color.setHex(PAL.playerDark);
  a.shaftMat.emissive.setRGB(0.05, 0.25, 0.45);
  a.trailMat.color.setHex(PAL.player); a.trailMat.opacity = 0.75;
  setTrail(a, 4.2);
  emitSparks(a.g.position.x, a.g.position.y, a.g.position.z, 14);
  hitstop(0.06); shake(0.16);
  game.events.emit('arrowDeflected');
}
export function updateArrows(dt) {
  for (const a of arrows) {
    if (!a.on) continue;
    a.t += dt;
    const p = a.g.position;
    if (a.fall) {                                  // uscita dall'arena: precipita nel vuoto
      a.v.y -= GRAV * 0.6 * dt; p.addScaledVector(a.v, dt);
      a.g.rotation.x = Math.min(1.2, a.g.rotation.x + dt * 1.5);
      if (p.y < -40) { a.on = false; a.g.visible = false; }
      continue;
    }
    p.addScaledVector(a.v, dt);
    if (Math.hypot(p.x, p.z) > R + 1 || a.t > 10) { a.fall = true; a.trail.visible = false; continue; }
    a.trail.visible = true;
    const vx = a.v.x, vz = a.v.z, sp = Math.hypot(vx, vz) || 1;
    if (!a.deflected) {
      if (P.st === 'ground' && P.inv <= 0 && Math.hypot(P.pos.x - p.x, P.pos.z - p.z) < ARROW_HIT_R) {
        resolveHit(new Hit(a.owner, P, vx / sp, vz / sp, {ranged: true}));
        a.on = false; a.g.visible = false;
      }
    } else {
      for (const n of enemies) {
        if (!n.active || n.st !== 'ground' || Math.hypot(n.pos.x - p.x, n.pos.z - p.z) > ARROW_HIT_R + 0.2 + n.reach) continue;
        resolveHit(new Hit(null, n, vx / sp, vz / sp, {ranged: true, from: [p.x - vx / sp * 3, p.z - vz / sp * 3]}));   // come una spadata del player
        setImpact(0.07, 0.22);
        a.on = false; a.g.visible = false;
        break;
      }
    }
  }
}
// registro dei sistemi (core/systems.js): aggiornamento e pulizia a ogni nuova partita
system({name: 'arrows', phase: 'projectiles', order: 10, update: updateArrows, reset() { for (const a of arrows) { a.on = false; a.g.visible = false; } }});
