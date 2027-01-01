// Ritual — base di tutti i personaggi (player e nemici): posizione, velocità, modello, caduta, camminata
import {GRAV} from '../core.js';
import {StatusSet} from '../combat/status/StatusEffect.js';
import {BODIES} from '../data/bodies.js';
import {BODY_R} from '../data/tuning/combat.js';
export class Entity {
  constructor(model) {
    this.m = model;
    this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3(); this.yaw = 0; this.walk = 0;
    this.st = 'ground'; this.tFall = 0; this.spin = new THREE.Vector3(); this.flash = 0; this.hitId = -1; this.pop = 1;
    this.atkT = -1; this.stun = 0;
    this.statuses = new StatusSet(this);   // stati temporanei (congelato, furia, ...)
  }
  has(id) { return this.statuses.has(id); }
  hasFlag(f) { return this.statuses.hasFlag(f); }
  // colpo in arrivo (vedi resolveHit): parato? subito? ignorato da immune?
  blockHit(hit) { return false; }
  // taglia: size moltiplica la scala del modello (1.35); radius è il raggio del corpo (collisioni); reach quanto è più largo
  // di un corpo normale: i controlli dei colpi (aree, archi, frecce...) lo aggiungono alla loro portata. Di base: 1, BODY_R, 0
  get size() { return 1; }
  get radius() { return BODY_R; }
  get reach() { return this.radius - BODY_R; }
  get body() { return BODIES.human; }   // forma per gli effetti attaccati al corpo (data/bodies.js)
  rejects(status) { return false; }      // non accetta questo stato (oggetto o id; anche 'stun'): es. Sorcerer appena rotta la bolla
  get magicWard() { return false; }   // scudo magico (bolla del Sorcerer): i colpi parati lì non portano infusioni
  credit(by, pushed) {}   // chi lo ha colpito o spinto per ultimo (lo tengono i nemici)
  hurt(hit) {}
  shrugOff(hit) {}
  // occhi a puntino ↔ occhi a X
  setDeadEyes(dead) {
    const e = this;
    if (!e.m.eyesX) return;
    e.m.eyes.forEach(o => { o.visible = !dead; }); e.m.eyesX.forEach(o => { o.visible = dead; });
  }
  // oltre il bordo: spinta verso l'esterno, rotazione, poi caduta nel vuoto
  startFall() {
    const e = this;
    e.st = 'fall'; e.tFall = 0;
    const out = new THREE.Vector3(e.pos.x, 0, e.pos.z).normalize();
    const vOut = e.vel.dot(out);
    if (vOut < 2.5) e.vel.addScaledVector(out, 2.5 - vOut);
    e.vel.y = 1.5;
    e.spin.set(out.z * 5, 0, -out.x * 5);
    e.onFall();
  }
  onFall() {}
  fallStep(dt) {
    const e = this;
    e.tFall += dt;
    e.vel.y -= GRAV * dt;
    e.pos.addScaledVector(e.vel, dt);
    e.vel.x *= 0.995; e.vel.z *= 0.995;
    const m = e.m;
    m.body.rotation.x += e.spin.x * dt * 0.6;
    m.body.rotation.z += e.spin.z * dt * 0.6;
    m.armR.rotation.y = 0;
    m.armL.rotation.x = m.armR.rotation.x = -2.6 + Math.sin(e.tFall * 20) * 0.4;
    m.legL.rotation.x = Math.sin(e.tFall * 16) * 0.6; m.legR.rotation.x = -m.legL.rotation.x;
    if (e.pos.y < -200) m.g.visible = false;
  }
  // a fine fotogramma: posizione, taglia, lampo bianco e tinte degli stati passano al modello
  syncModel(dt) {
    const {m, pop, squash: q} = this;   // pop: comparsa (0..1) · squash: [larghezza, altezza] (ricomparsa del Sorcerer)
    m.g.position.copy(this.pos);
    m.g.rotation.y = this.yaw;
    const s = Math.max(0.01, 1.35 * this.size * (pop < 1 ? (this.st === 'ground' ? 1 - Math.pow(1 - pop, 3) : pop) : 1));
    if (q) m.g.scale.set(s * q[0], s * q[1], s * q[0]); else m.g.scale.setScalar(s);
    this.flash = Math.max(0, this.flash - dt);
    const fl = this.flash > 0 ? 0.9 : 0;
    for (const mt of m.mats) mt.emissive.setScalar(fl);
    if (!fl) this.statuses.tint(m.mats);   // congelato, furia
    this.statuses.render();
  }
  // camminata: oscillazione di gambe e braccia proporzionale alla velocità; restituisce l'intensità 0..1
  animateWalk(sp, t, max) {
    const e = this;
    const m = e.m;
    e.walk += t * sp * 1.7;
    const amt = Math.min(1, sp / max), sw = Math.sin(e.walk) * 0.75 * amt;
    m.legL.rotation.x = sw; m.legR.rotation.x = -sw;
    m.armL.rotation.x = -sw * 0.9; m.armR.rotation.x = sw * 0.9;
    m.body.position.y = Math.abs(Math.cos(e.walk)) * 0.08 * amt;
    m.body.rotation.x = amt * 0.12;
    return amt;
  }
  idleSwordPose(amt) {
    const e = this;
    e.m.armR.rotation.x = -0.35 + Math.sin(e.walk) * 0.25 * amt; e.m.armR.rotation.y = 0;
    e.m.sword.rotation.x = -1.3; e.m.body.rotation.y = 0;
  }
}
