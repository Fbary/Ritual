// Ritual — onda d'urto: una folata azzurra che corre in avanti dal player e spinge via chi incontra (niente danno).
// La usano la chiusura della spada al massimo, la spazzata della lancia al massimo e (circolare) l'esplosione del giavellotto.
// arc: semiapertura (Math.PI: cerchio intero) · len: fin dove arriva · t: durata della corsa · force: spinta (come shove) · r0: raggio da cui parte
// src: la mossa che la manda (chi spinge: combat/Hit.js byOf)
// radial: spinge via dal centro (onda circolare) invece che in avanti · fire(o): parte da o.pos verso o.yaw (il player, o un punto qualsiasi)
import {game} from '../core/game.js';
import {angDiff} from '../core/math.js';
import {scene} from '../render/world.js';
import {enemies} from '../entities/enemies/pool.js';
const DEG = Math.PI / 180;
export function makeGale({arc, len, t: dur, force, r0: start = 1.2, radial = false, src = null}) {
  const mat = new THREE.MeshBasicMaterial({color: 0xb79cff, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide});
  const half = arc / DEG;
  const mesh = new THREE.Mesh(new THREE.RingGeometry(0.78, 1, 24, 1, (-90 - half) * DEG, 2 * half * DEG), mat);
  mesh.rotation.x = -Math.PI / 2; mesh.position.y = 0.07;
  const g = new THREE.Group(); g.add(mesh); g.visible = false; scene.add(g);
  return {
    g, mat, t: -1, x: 0, z: 0, yaw: 0, hits: new Set(),
    fire(p) { this.t = 0; this.x = p.pos.x; this.z = p.pos.z; this.yaw = p.yaw; this.hits.clear(); g.position.set(this.x, 0, this.z); g.rotation.y = this.yaw; g.visible = true; this.r = start; },
    update(dt) {
      if (this.t < 0) return;
      this.t += dt;
      const u = Math.min(1, this.t / dur), r0 = this.r, r = this.r = start + (len - start) * (1 - (1 - u) * (1 - u));
      g.scale.setScalar(r); mat.opacity = 0.9 * (1 - u * u);
      const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
      for (const d of enemies) {
        if (!d.active || d.st !== 'ground' || this.hits.has(d)) continue;
        const dx = d.pos.x - this.x, dz = d.pos.z - this.z, dist = Math.hypot(dx, dz);
        if (dist > r + 0.6 + d.reach || dist < r0 - 1.2 - d.reach || angDiff(this.yaw, Math.atan2(dx, dz)) > arc + 0.15) continue;
        this.hits.add(d);
        const w = radial ? 0 : 1;   // circolare: solo via dal centro
        let kx = fx * w + dx / (dist || 1) * 0.4, kz = fz * w + dz / (dist || 1) * 0.4; const l = Math.hypot(kx, kz) || 1; kx /= l; kz /= l;
        d.shove(kx, kz, force, src);
        game.events.emit('shoveLanded', {attack: null});
      }
      if (u >= 1) { this.t = -1; g.visible = false; mat.opacity = 0; }
    },
    reset() { this.t = -1; g.visible = false; mat.opacity = 0; },
  };
}
