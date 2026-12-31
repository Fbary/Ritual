// Ritual — Slime: si avvicina lento, in range si ferma e carica (occhi che lampeggiano), poi salta addosso al player
import {DANGER_GLOW, PAL} from '../../data/palette.js';
import {game} from '../../core/game.js';
import {S_CD, S_HIT_R, S_JUMP_H, S_JUMP_MAX, S_JUMP_OVER, S_JUMP_T, S_RANGE, S_RECOVER, S_SPEED, S_TURN, S_WINDUP} from '../../data/tuning/enemies.js';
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
    e.m.jel.position.set(0, 0, 0); e.m.jel.scale.set(1, 1, 1); e.go('recover');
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
  animateWalk() { return 0; }   // niente gambe: i saltelli sono in animate()
  // forma del corpo nel fotogramma: hy altezza, sy / sxz schiacciamento (gli stati la cambiano, animate la applica)
  step(dt) {
    this.land = Math.max(0, (this.land || 0) - dt);
    const c = this._c; c.hy = 0; c.sy = c.sxz = 1;
    super.step(dt);
  }
  // saltelli in loop mentre si sposta, tremolio da fermo, schiacciamento all'atterraggio
  animate(dt, c) {
    const e = this, m = e.m, st = STATES[e.ai];
    const sp = Math.hypot(e.vel.x, e.vel.z);
    if (st.hops) {
      e.walk += dt * (5 + sp * 1.5);
      const hop = Math.abs(Math.sin(e.walk)), amt = Math.min(1, sp / S_SPEED);
      c.hy = hop * 0.35 * amt;
      c.sy = 1 + (hop - 0.45) * 0.3 * amt + Math.sin(game.tAlive * 4 + e.side) * 0.04;
      c.sxz = 1 / Math.sqrt(c.sy);
    }
    // scia: a ogni saltello che tocca terra (dopo un tratto) una macchiolina dietro, che svanisce presto
    if (st.trail && sp > 0.4 && e.stun <= 0) {
      e.trail = (e.trail || 0) + sp * dt;
      const hopN = Math.floor(e.walk / Math.PI), touch = hopN !== e.hopN; e.hopN = hopN;   // un saltello tocca terra
      if (e.trail > 0.8 && touch) {
        e.trail = 0;
        gooSplat(e.pos.x - e.vel.x / sp * 0.55, e.pos.z - e.vel.z / sp * 0.55, 0.3 + Math.random() * 0.08, 0.6, 1.0);
      }
    }
    if (e.land > 0) { const k = e.land / 0.3; c.sy *= 1 - 0.4 * k; c.sxz *= 1 + 0.3 * k; }
    if (e.stun > 0) { c.sy *= 0.8; c.sxz *= 1.12; }
    m.jel.position.y = c.hy; m.jel.scale.set(c.sxz, c.sy, c.sxz);
    const [ext, hang, wob] = st.drips ? st.drips(e) : DRIPS_REST;   // colature
    e.animDrips(dt, e.land > 0 ? 1 + 1.3 * (e.land / 0.3) : ext, hang, wob);
    // sempre rivolto alla camera; si gira solo un po' verso destra/sinistra (direzione di marcia o del player)
    const camYaw = Math.atan2(camOff.x, camOff.z), rx = Math.cos(camYaw), rz = -Math.sin(camYaw);
    let side;
    if (st.looks) side = (c.dx * rx + c.dz * rz) / c.dist;
    else side = sp > 0.3 ? (e.vel.x * rx + e.vel.z * rz) / sp : (e.side0 || 0);
    e.side0 = side;
    e.turnTo(camYaw + Math.max(-1, Math.min(1, side)) * S_TURN, 8, dt);
    m.eyeMat.color.setHex(c.blink ? PAL.danger : SLIME_EYE);   // carica: occhi che lampeggiano di rosso
    if (c.blink) m.eyeMat.emissive.copy(DANGER_GLOW); else m.eyeMat.emissive.setScalar(0);
  }
}
const DRIPS_REST = [1, 0, 0.2];   // colature a riposo: lunghezza, inclinazione, ondeggio (animDrips)
// IA dello Slime (core/StateMachine.js): spawn → approach → charge → jump → recover → approach. Colpito o spinto: approach (Enemy)
// hops: saltella; trail: lascia la scia; looks: si gira verso il player invece che verso dove va; drips(e): colature
const STATES = {
  idle: { hops: true, update(e, dt) { e.brake(6, dt); } },   // player morto o caduto: fermo
  spawn: { then: 'approach', hops: true, update(e) { e.vel.multiplyScalar(0.8); } },
  approach: {   // si avvicina lento, in range si ferma e, finita la ricarica, carica
    hops: true, trail: true,
    update(e, dt, c) {
      if (c.dist > S_RANGE * 0.85) e.steer(c.dx, c.dz, S_SPEED, dt); else e.brake(8, dt);
      if (c.dist < S_RANGE && e.cd <= 0) return 'charge';
    },
  },
  charge: {   // anticipation: fermo, si schiaccia sempre di più, occhi che lampeggiano sempre più veloci
    t: S_WINDUP, then: 'jump', looks: true,
    update(e, dt, c) {
      e.brake(10, dt);
      const k = 1 - Math.max(0, e.aiT) / S_WINDUP;
      c.blink = Math.floor((S_WINDUP - e.aiT) / (e.aiT < 0.45 ? 0.06 : 0.18)) % 2 === 0 ? 1 : 0;
      c.sy = 1 - 0.35 * k; c.sxz = 1 + 0.22 * k;
      e.m.jel.position.x = (Math.random() - 0.5) * 0.06 * k;
    },
    drips: e => [1 + 0.7 * (1 - Math.max(0, e.aiT) / S_WINDUP), 0, 0.2],
  },
  jump: {   // salto: direzione e punto d'arrivo bloccati al decollo
    air: true, looks: true,
    enter(e) {
      const {dx, dz, dist} = e._c, l = Math.min(dist + S_JUMP_OVER, S_JUMP_MAX);
      e.jx = dx / dist; e.jz = dz / dist;
      e.j0x = e.pos.x; e.j0z = e.pos.z; e.j1x = e.pos.x + e.jx * l; e.j1z = e.pos.z + e.jz * l;
      e.jt = 0; e.didHit = false; e.vel.set(0, 0, 0); e.m.jel.position.x = 0;
    },
    update(e, dt, c) {
      e.jt += dt; const u = Math.min(1, e.jt / S_JUMP_T);
      e.pos.x = e.j0x + (e.j1x - e.j0x) * u; e.pos.z = e.j0z + (e.j1z - e.j0z) * u;
      c.hy = 4 * u * (1 - u) * S_JUMP_H; c.sy = 1.3; c.sxz = 0.85;
      // impatto: il corpo dello slime travolge il player
      if (!e.didHit && game.state === 'play' && P.st === 'ground' && P.inv <= 0 && Math.hypot(P.pos.x - e.pos.x, P.pos.z - e.pos.z) < S_HIT_R) {
        e.didHit = true; resolveHit(new Hit(e, P, e.jx, e.jz));
      }
      if (u < 1) return;
      e.cd = S_CD; e.land = 0.3;   // atterraggio: spiaccicato a terra
      e.vel.x = e.jx * 2; e.vel.z = e.jz * 2; shake(0.08);
      gooSplat(e.pos.x + e.jx * 0.3, e.pos.z + e.jz * 0.3, 0.75, 0.4, 0.9);
      return 'recover';
    },
    drips: () => [0.45, 0.9, 0],
  },
  recover: { t: S_RECOVER, then: 'approach', hops: true, trail: true, update(e, dt) { e.brake(6, dt); } },
};
Slime.STATES = STATES;
