// Ritual — Slime: si avvicina lento, in range si ferma e carica (occhi che lampeggiano), poi salta addosso al player
import {DANGER_GLOW, PAL} from '../../data/palette.js';
import {EDGE} from '../../core.js';
import {game} from '../../core/game.js';
import {lerpAngle} from '../../core/math.js';
import {FRICTION, S_CD, S_HIT_R, S_JUMP_H, S_JUMP_MAX, S_JUMP_OVER, S_JUMP_T, S_RANGE, S_RECOVER, S_SPEED, S_TURN, S_WINDUP} from '../../data/tuning.js';
import {Hit, resolveHit} from '../../combat/Hit.js';
import {SLIME_EYE, makeSlime} from '../models.js';
import {P} from '../Player.js';
import {gooBurst, gooGlob, gooSplat} from '../../fx/goo.js';
import {camOff} from '../../render/camera.js';
import {Enemy} from './Enemy.js';
import {shake} from '../../core/juice.js';
const _v = new THREE.Vector3();
export class Slime extends Enemy {
  constructor() {
    super('slime', makeSlime());
    this.blob = true;   // basso e largo (forma del ghiaccio)
    this.splatColor = 0x5f8a48;   // la macchia che resta (e che il teschio assorbe) è di gelatina, non di sangue
  }
  onSpawn() {
    const F = this;
    F.yaw = Math.atan2(camOff.x, camOff.z);     // guarda sempre verso la camera
    F.m.jel.position.set(0, 0, 0); F.m.jel.scale.set(1, 1, 1); F.land = 0; F.m.eyes.forEach(o => { o.visible = true; });
    for (const d of F.m.drips) { d.ext = 1; d.hang = 0; d.pv.visible = true; }
    F.trail = 0;
    F.animDrips(0, 1, 0, 0);
  }
  // si spappola: le tre colature si staccano e volano via come gocce che si spiaccicano intorno, separate (una verso il colpo,
  // le altre ai lati), sotto il corpo che si affloscia resta una pozza; un lampo di scintille verdi additive
  die(kx, kz) {
    const d = this;
    d.vel.set(0, 0, 0); d.flash = 0.12; d.splatAt = [d.pos.x, d.pos.z];
    d.m.eyes.forEach(o => { o.visible = false; });   // gli occhi sono la sua vita: spariscono subito
    const base = kx || kz ? Math.atan2(kx, kz) : Math.random() * Math.PI * 2;
    d.m.g.updateMatrixWorld(true);
    d.m.drips.forEach((q, i) => {
      q.pv.getWorldPosition(_v); q.pv.visible = false;
      const a = base + (i - 1) * 2.1 + (Math.random() - 0.5) * 0.6, L = 2.2 + Math.random() * 1.2;
      gooGlob(_v.x, 0.55, _v.z, d.pos.x + Math.sin(a) * L, d.pos.z + Math.cos(a) * L, 0.6 + Math.random() * 0.2, 0.36 + Math.random() * 0.14, 1.1 + Math.random() * 0.7);
    });
    gooBurst(d.pos.x, 0.6, d.pos.z, 22, 4.5);   // la pozza sotto il corpo è la macchia che il teschio assorbe (splatColor)
    d.kill(false);
  }
  onFreeze() {
    super.onFreeze();
    const e = this;
    if (e.ai === 'jump') e.vel.set(0, 0, 0);
    e.m.jel.position.set(0, 0, 0); e.m.jel.scale.set(1, 1, 1); e.ai = 'recover';
    e.animDrips(0, 1, 0, 0);   // nel ghiaccio: colature a riposo
  }
  // a terra: si affloscia
  deadPose() {
    const e = this;
    const u = Math.min(1, e.deadT / 0.15);
    e.m.jel.position.y = 0; e.m.jel.scale.set(1 + 0.45 * u, 1 - 0.8 * u, 1 + 0.45 * u);   // le colature sono volate via (die)
  }
  // colature alla base: si allungano e si ritirano piano, sfasate; in carica si spandono, in volo si ritirano e pendono,
  // all'atterraggio schizzano in fuori e tornano. ext: lunghezza (1 = a riposo), hang: inclinazione verso il basso (rad)
  animDrips(dt, ext, hang, wob) {
    const t = game.tAlive, f = rate => dt > 0 ? 1 - Math.exp(-rate * dt) : 1;
    for (const d of this.m.drips) {
      const goal = ext * (1 + wob * Math.sin(t * 2.6 + d.ph));
      d.ext += (goal - d.ext) * f(goal > d.ext ? 30 : 10); d.hang += (hang - d.hang) * f(14);   // si allungano di scatto, rientrano piano
      d.pv.scale.set(1, 1, Math.max(0.2, d.ext)); d.pv.rotation.x = d.hang;
      const r = d.r * (1 - 0.25 * Math.min(1, hang));   // in volo: attaccate più sotto il corpo
      d.pv.position.set(Math.sin(d.a) * r, 0.03, Math.cos(d.a) * r);
    }
  }
  step(dt) {
    const e = this;
    const m = e.m;
    e.cd -= dt; e.aiT -= dt; e.land = Math.max(0, (e.land || 0) - dt);
    const dx = P.pos.x - e.pos.x, dz = P.pos.z - e.pos.z, dist = Math.hypot(dx, dz) || 0.001, toP = Math.atan2(dx, dz);
    let blink = false, sy = 1, sxz = 1, hy = 0;
    if (game.state !== 'play' && e.ai !== 'idle' && e.ai !== 'jump') e.ai = 'idle';
    const brake = k => { const f = Math.exp(-k * dt); e.vel.x *= f; e.vel.z *= f; };
    if (e.ai === 'idle' && e.stun <= 0) brake(6);
    else if (e.stun > 0) { e.stun -= dt; brake(FRICTION); }
    else if (e.ai === 'spawn') {
      e.vel.multiplyScalar(0.8);
      if (e.aiT <= 0) e.ai = 'approach';
    } else if (e.ai === 'approach') {
      if (dist > S_RANGE * 0.85) e.steer(dx, dz, S_SPEED, dt); else brake(8);
      if (dist < S_RANGE && e.cd <= 0) { e.ai = 'charge'; e.aiT = S_WINDUP; }
    } else if (e.ai === 'charge') {
      // anticipation: fermo, si schiaccia sempre di più, occhi che lampeggiano sempre più veloci
      brake(10);
      const c = 1 - Math.max(0, e.aiT) / S_WINDUP;
      blink = Math.floor((S_WINDUP - e.aiT) / (e.aiT < 0.45 ? 0.06 : 0.18)) % 2 === 0;
      sy = 1 - 0.35 * c; sxz = 1 + 0.22 * c;
      m.jel.position.x = (Math.random() - 0.5) * 0.06 * c;
      if (e.aiT <= 0) {   // salto: direzione e punto d'arrivo bloccati al decollo
        const l = Math.min(dist + S_JUMP_OVER, S_JUMP_MAX);
        e.jx = dx / dist; e.jz = dz / dist;
        e.j0x = e.pos.x; e.j0z = e.pos.z; e.j1x = e.pos.x + e.jx * l; e.j1z = e.pos.z + e.jz * l;
        e.ai = 'jump'; e.jt = 0; e.didHit = false; e.vel.set(0, 0, 0); m.jel.position.x = 0;
      }
    } else if (e.ai === 'jump') {
      e.jt += dt; const u = Math.min(1, e.jt / S_JUMP_T);
      e.pos.x = e.j0x + (e.j1x - e.j0x) * u; e.pos.z = e.j0z + (e.j1z - e.j0z) * u;
      hy = 4 * u * (1 - u) * S_JUMP_H; sy = 1.3; sxz = 0.85;
      // impatto: il corpo dello slime travolge il player
      if (!e.didHit && game.state === 'play' && P.st === 'ground' && P.inv <= 0 && Math.hypot(P.pos.x - e.pos.x, P.pos.z - e.pos.z) < S_HIT_R) {
        e.didHit = true; resolveHit(new Hit(e, P, e.jx, e.jz));
      }
      if (u >= 1) {
        e.ai = 'recover'; e.aiT = S_RECOVER; e.cd = S_CD; e.land = 0.3;
        e.vel.x = e.jx * 2; e.vel.z = e.jz * 2; shake(0.08);
        gooSplat(e.pos.x + e.jx * 0.3, e.pos.z + e.jz * 0.3, 0.75, 0.4, 0.9);   // spiaccicato a terra
      }
    } else if (e.ai === 'recover') {
      brake(6);
      if (e.aiT <= 0) e.ai = 'approach';
    }
    if (e.ai !== 'jump') { e.pos.x += e.vel.x * dt; e.pos.z += e.vel.z * dt; }
    // animazione: saltelli in loop mentre si sposta, tremolio da fermo, schiacciamento all'atterraggio
    const sp = Math.hypot(e.vel.x, e.vel.z);
    if (e.ai === 'approach' || e.ai === 'spawn' || e.ai === 'recover' || e.ai === 'idle') {
      e.walk += dt * (5 + sp * 1.5);
      const hop = Math.abs(Math.sin(e.walk)), amt = Math.min(1, sp / S_SPEED);
      hy = hop * 0.35 * amt;
      sy = 1 + (hop - 0.45) * 0.3 * amt + Math.sin(game.tAlive * 4 + e.side) * 0.04;
      sxz = 1 / Math.sqrt(sy);
    }
    // scia: a ogni saltello che tocca terra (dopo un tratto) una macchiolina dietro, che svanisce presto
    if ((e.ai === 'approach' || e.ai === 'recover') && sp > 0.4 && e.stun <= 0) {
      e.trail = (e.trail || 0) + sp * dt;
      const hopN = Math.floor(e.walk / Math.PI), touch = hopN !== e.hopN; e.hopN = hopN;   // un saltello tocca terra
      if (e.trail > 0.8 && touch) {
        e.trail = 0;
        gooSplat(e.pos.x - e.vel.x / sp * 0.55, e.pos.z - e.vel.z / sp * 0.55, 0.3 + Math.random() * 0.08, 0.6, 1.0);
      }
    }
    if (e.land > 0) { const k = e.land / 0.3; sy *= 1 - 0.4 * k; sxz *= 1 + 0.3 * k; }
    if (e.stun > 0) { sy *= 0.8; sxz *= 1.12; }
    m.jel.position.y = hy; m.jel.scale.set(sxz, sy, sxz);
    let dExt = 1, dHang = 0;   // colature
    if (e.ai === 'charge') dExt = 1 + 0.7 * (1 - Math.max(0, e.aiT) / S_WINDUP);
    else if (e.ai === 'jump') { dExt = 0.45; dHang = 0.9; }
    if (e.land > 0) dExt = 1 + 1.3 * (e.land / 0.3);
    e.animDrips(dt, dExt, dHang, e.ai === 'jump' ? 0 : 0.2);
    // sempre rivolto alla camera; si gira solo un po' verso destra/sinistra (direzione di marcia o del player)
    const camYaw = Math.atan2(camOff.x, camOff.z), rx = Math.cos(camYaw), rz = -Math.sin(camYaw);
    let side;
    if (e.ai === 'charge' || e.ai === 'jump') side = (dx * rx + dz * rz) / dist;
    else side = sp > 0.3 ? (e.vel.x * rx + e.vel.z * rz) / sp : (e.side0 || 0);
    e.side0 = side;
    e.yaw = lerpAngle(e.yaw, camYaw + Math.max(-1, Math.min(1, side)) * S_TURN, 1 - Math.exp(-8 * dt));
    m.eyeMat.color.setHex(blink ? PAL.danger : SLIME_EYE);   // carica: occhi che lampeggiano di rosso
    if (blink) m.eyeMat.emissive.copy(DANGER_GLOW); else m.eyeMat.emissive.setScalar(0);
    if (e.ai !== 'jump' && Math.hypot(e.pos.x, e.pos.z) > EDGE) e.startFall();
  }
}
