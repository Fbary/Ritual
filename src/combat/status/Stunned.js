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
  gone(e) { return !e.active || e.st !== 'ground' || e.hp <= 0 || e.has('frozen'); }
  // (update gira solo per chi è a terra)
  update(e, dt) {
    if (this.gone(e)) { e.statuses.remove(this); return; }
    this.t -= dt;
    e.stun = Math.max(e.stun, this.t); e.atkT = -1;   // tutte le IA: con stun > 0 nessun controllo, solo attrito
    if (this.t <= 0) { e.stun = 0; e.statuses.remove(this); }
  }
  // render gira per ogni nemico attivo, anche morto o in caduta: lì le stelline si tolgono (update non lo vede più)
  render(e) {
    if (this.gone(e)) { e.statuses.remove(this); return; }
    e.stunStars.position.set(e.pos.x, (e.blob ? 1.35 : 2.75) + Math.sin(this.t * 7) * 0.05, e.pos.z);
    e.stunStars.rotation.y = this.t * 6;
  }
}
// stordisce per t secondi (non nel ghiaccio, non a terra)
export function stun(e, t) {
  if (!e.active || e.st !== 'ground' || e.has('frozen')) return null;
  return e.statuses.add(new Stunned(t));
}
