// Ritual — bagliore della mossa secondaria (tenuto premuto): la grammatica che la distingue dal tocco, per ogni arma.
// Durante la carica una luce viola cresce nella mano (se la mossa ha una carica: attack.releaseAt > 0), nell'istante in cui
// la mossa parte (releaseAt: lancio del giavellotto, scatto del colpo d'elsa, inizio del giro del martello) un lampo a stella
// all'impugnatura. Sprite sempre rivolti alla camera e disegnati sopra a tutto: si vede anche col player addosso a un nemico.
// Una istanza per arma (Weapon.flare), aggiornata da Weapon.update dopo la posa del frame.
import {scene} from '../render/world.js';

export const FLARE_CHARGE = 1.4, FLARE_FLASH = 2.6, FLARE_FLASH_T = 0.2;   // dimensioni (m) della luce e del lampo, durata del lampo (s)

let textures = null;
function flareTexture(star) {
  const n = 64, c = document.createElement('canvas'); c.width = c.height = n;
  const x = c.getContext('2d'), h = n / 2;
  const g = x.createRadialGradient(h, h, 0, h, h, h);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(236,224,255,0.9)'); g.addColorStop(0.6, 'rgba(160,110,255,0.35)'); g.addColorStop(1, 'rgba(138,92,240,0)');
  x.fillStyle = g; x.fillRect(0, 0, n, n);
  if (star) { const w = 4; x.fillStyle = 'rgba(255,255,255,0.95)'; x.fillRect(h - w / 2, 0, w, n); x.fillRect(0, h - w / 2, n, w); }   // quattro raggi sottili
  const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; return t;
}
function sprite(star) {
  textures = textures || {glow: flareTexture(false), star: flareTexture(true)};
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({map: star ? textures.star : textures.glow, transparent: true, depthTest: false, depthWrite: false, opacity: 0}));
  sp.renderOrder = 20; sp.visible = false; scene.add(sp); return sp;
}

export class SecondaryFlare {
  constructor() {
    this.glow = sprite(false); this.star = sprite(true);
    this.flashT = -1; this.pos = new THREE.Vector3();
    this.swing = -1; this.last = -1;   // esecuzione della mossa seguita (attack.swing) e il suo tempo al frame prima
  }
  get flashing() { return this.flashT >= 0; }
  // a: la mossa secondaria dell'arma
  update(p, a, dt) {
    const on = !!a && p.attack === a && p.atkT >= 0, rel = a ? a.releaseAt : 0;
    if (on && a.swing !== this.swing) { this.swing = a.swing; this.last = -1; }   // nuova esecuzione
    const charging = on && rel > 0 && p.atkT < rel;
    if (on && this.last < rel && p.atkT >= rel) this.flashT = 0;               // parte: lampo
    this.last = on ? p.atkT : 1e9;
    if (charging || this.flashT >= 0) p.m.sword.getWorldPosition(this.pos);     // segue la mano (l'impugnatura)
    // carica: cresce con la posa, pulsa appena
    this.glow.visible = charging;
    if (charging) {
      const k = Math.min(1, p.atkT / rel);
      this.glow.position.copy(this.pos);
      this.glow.scale.setScalar(FLARE_CHARGE * (0.35 + 0.65 * k) * (1 + Math.sin(p.atkT * 60) * 0.08));
      this.glow.material.opacity = 0.65 + 0.35 * k;
    }
    // lampo: si apre di colpo e si spegne
    if (this.flashT >= 0) {
      this.flashT += dt;
      const u = this.flashT / FLARE_FLASH_T;
      if (u >= 1) { this.flashT = -1; this.star.visible = false; }
      else {
        this.star.visible = true; this.star.position.copy(this.pos);
        this.star.scale.setScalar(FLARE_FLASH * (0.55 + 0.45 * Math.sqrt(u)) * (u < 0.15 ? u / 0.15 * 0.4 + 0.6 : 1));
        this.star.material.opacity = 1 - u * u; this.star.material.rotation = u * 0.6;
      }
    }
  }
  reset() { this.flashT = -1; this.swing = -1; this.last = -1; this.glow.visible = this.star.visible = false; }
}
