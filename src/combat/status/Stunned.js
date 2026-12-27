// Ritual — stato Stordito (giavellotto della lancia, favor Javelin dal livello 1): per t secondi nessun controllo (e.stun: l'IA è ferma,
// scivola solo per le spinte) e non para; stelline gialle che girano sopra la testa. Riapplicato riparte da capo.
import {StatusEffect} from './StatusEffect.js';
import {scene} from '../../render/world.js';
const starGeo = new THREE.OctahedronGeometry(0.16, 0), starMat = new THREE.MeshBasicMaterial({color: 0xffd23a});
function makeStars() {
  const g = new THREE.Group();
  for (let k = 0; k < 5; k++) {
    const st = new THREE.Mesh(starGeo, starMat), a = k / 5 * Math.PI * 2;
    st.position.set(Math.cos(a) * 0.55, (k % 2) * 0.12, Math.sin(a) * 0.55); g.add(st);
  }
  g.visible = false; scene.add(g);
  return g;
}
export class Stunned extends StatusEffect {
  constructor(t) { super('stunned', t); this.flags = ['defenseless']; }
  onApply(e) { if (!e.stunStars) e.stunStars = makeStars(); e.stunStars.visible = true; e.atkT = -1; e.stun = Math.max(e.stun, this.t); }
  onRemove(e) { if (e.stunStars) e.stunStars.visible = false; }
  update(e, dt) {
    if (!e.active || e.st !== 'ground' || e.hp <= 0 || e.has('frozen')) { e.statuses.remove(this); return; }
    this.t -= dt;
    e.stun = Math.max(e.stun, this.t); e.atkT = -1;   // tutte le IA: con stun > 0 nessun controllo, solo attrito
    const s = e.stunStars;
    s.position.set(e.pos.x, (e.blob ? 1.35 : 2.75) + Math.sin(this.t * 7) * 0.05, e.pos.z); s.rotation.y += dt * 6;
    if (this.t <= 0) { e.stun = 0; e.statuses.remove(this); }
  }
}
// stordisce per t secondi (non nel ghiaccio, non a terra)
export function stun(e, t) {
  if (!e.active || e.st !== 'ground' || e.has('frozen')) return null;
  return e.statuses.add(new Stunned(t));
}
