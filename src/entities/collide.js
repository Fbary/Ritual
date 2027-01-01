// Ritual — urti tra i corpi a terra (player e nemici): si separano a metà e si scambiano la velocità con cui si vengono addosso
import {P} from './Player.js';
import {enemies} from './enemies/pool.js';
function collide(a, b) {
  const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, dist = Math.hypot(dx, dz), min = a.radius + b.radius;
  if (dist >= min || dist < 1e-5) return;
  const nx = dx / dist, nz = dz / dist, push = (min - dist) / 2;
  a.pos.x -= nx * push; a.pos.z -= nz * push; b.pos.x += nx * push; b.pos.z += nz * push;
  const vr = (b.vel.x - a.vel.x) * nx + (b.vel.z - a.vel.z) * nz;
  if (vr < 0) {
    const j = -vr * 0.65;
    a.vel.x -= nx * j; a.vel.z -= nz * j; b.vel.x += nx * j; b.vel.z += nz * j;
  }
}
export function collideBodies() {
  const all = [P, ...enemies].filter(e => e.st === 'ground' && e.active !== false);
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) collide(all[i], all[j]);
  P.holdEdge();   // in bilico: una spinta di un corpo oltre il ciglio lo butta giù
}
