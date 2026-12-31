// Ritual — stato Furia (favor Wrath): per WRATH_T secondi immortale, colpi che non si parano, fendente più ampio
import {game} from '../../core/game.js';
import {StatusEffect} from './StatusEffect.js';
import {scene} from '../../render/world.js';
import {WRATH_ARC, WRATH_RANGE} from '../../data/tuning/weapons.js';
import {emitEnergy} from '../../progression/skull-charge.js';
import {add} from '../../fx/glow.js';
const WRATH_T = 8, WRATH_BLINK = 2;
const wrathAura = new THREE.Group();
const wrathCol = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.25, 2.9, 20, 1, true), add(new THREE.MeshBasicMaterial({color: 0xff3a24, opacity: 0.2, side: THREE.DoubleSide})));
wrathCol.position.y = 1.45; wrathAura.add(wrathCol);
const wrathRing = new THREE.Mesh(new THREE.RingGeometry(1.05, 1.45, 40), add(new THREE.MeshBasicMaterial({color: 0xff4a2e, opacity: 0.6, side: THREE.DoubleSide})));
wrathRing.rotation.x = -Math.PI / 2; wrathRing.position.y = 0.06; wrathAura.add(wrathRing);
wrathAura.visible = false; scene.add(wrathAura);
export class Wrath extends StatusEffect {
  constructor() { super('wrath', WRATH_T); this.flags = ['unblockable', 'immune']; }
  onApply(p) {
    p.stats.add('wrath', [{stat: 'atkRange', mult: WRATH_RANGE}, {stat: 'atkArc', mult: WRATH_ARC}, {stat: 'atkWidth', mult: WRATH_ARC}, {stat: 'aimRange', mult: WRATH_RANGE}]);
  }
  onRemove(p) { p.stats.remove('wrath'); wrathAura.visible = false; }
  update(p, dt) {
    if (p.st !== 'ground') { p.statuses.remove(this); return; }   // morto o caduto: finisce
    this.t = Math.max(0, this.t - dt);
    const pu = 0.5 + 0.5 * Math.sin(game.tAlive * 10);
    const blink = this.t < WRATH_BLINK && Math.floor(this.t * 8) % 2 === 0;   // ultimi 2 s: lampeggia
    wrathAura.visible = !blink && this.t > 0;
    wrathAura.position.set(p.pos.x, 0, p.pos.z);
    wrathCol.material.opacity = 0.14 + 0.14 * pu; wrathRing.material.opacity = 0.45 + 0.35 * pu;
    wrathRing.scale.setScalar(1 + 0.08 * pu); wrathAura.rotation.y += dt * 2;
    if (!blink && Math.random() < dt * 30) emitEnergy(p.pos.x, p.pos.z, 1, 0.9, 4.5, 'red');
    if (this.t <= 0) p.statuses.remove(this);
  }
  tint(mats) { for (const mt of mats) mt.emissive.setRGB(0.3 + 0.15 * Math.sin(game.tAlive * 14), 0.02, 0.01); }
}
