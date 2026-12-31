// Ritual — fulmine di spawn
import {game} from '../core/game.js';
import {ease} from '../core/math.js';
import {scene} from '../render/world.js';
import {P} from '../entities/Player.js';
import {shake} from '../core/juice.js';
import {system} from '../core/systems.js';

// ---------- fulmine di spawn ----------
export const add = (mat) => Object.assign(mat, {transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false});
const strikes = [];
export const strikeLight = new THREE.PointLight(0xbfe6ff, 0, 16, 2);
scene.add(strikeLight);
function makeStrike() {
  const g = new THREE.Group();
  const H = 70;
  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, H, 6, 1, true), add(new THREE.MeshBasicMaterial({color: 0xffffff})));
  const glow = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, H, 10, 1, true), add(new THREE.MeshBasicMaterial({color: 0x7cc8ff, opacity: 0.35})));
  core.position.y = glow.position.y = H / 2;
  const disc = new THREE.Mesh(new THREE.CircleGeometry(2.4, 24), add(new THREE.MeshBasicMaterial({color: 0xbfe6ff, opacity: 0.6})));
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 32), add(new THREE.MeshBasicMaterial({color: 0xffffff, opacity: 0.9, side: THREE.DoubleSide})));
  disc.rotation.x = ring.rotation.x = -Math.PI / 2; disc.position.y = 0.04; ring.position.y = 0.05;
  g.add(core, glow, disc, ring); scene.add(g);
  return {g, core, glow, disc, ring, t: 9};
}
const STRIKE_T = 0.45;
// warm: fulmine giallo del Thunder Storm (quello azzurro annuncia l'arrivo dei nemici: non vanno confusi)
export function strike(x, z, warm = false) {
  let s = strikes.find(k => k.t >= STRIKE_T);
  if (!s) { s = makeStrike(); strikes.push(s); }
  s.glow.material.color.setHex(warm ? 0xffd84a : 0x7cc8ff); s.disc.material.color.setHex(warm ? 0xfff0a0 : 0xbfe6ff);
  strikeLight.color.setHex(warm ? 0xfff0b0 : 0xbfe6ff);
  s.t = 0; s.g.position.set(x, 0, z); s.g.visible = true;
  strikeLight.position.set(x, 3, z); strikeLight.intensity = 4;
  const d = Math.hypot(x - P.pos.x, z - P.pos.z);
  shake(d < 10 ? 0.16 : 0.08);
}
export function updateStrikes(dt) {
  for (const s of strikes) {
    if (s.t >= STRIKE_T) { s.g.visible = false; continue; }
    s.t += dt;
    const u = Math.min(1, s.t / STRIKE_T), fade = 1 - u;
    const flick = u < 0.35 ? (Math.random() < 0.5 ? 1 : 0.55) : 1;  // tremolio iniziale
    s.core.material.opacity = fade * flick;
    s.glow.material.opacity = 0.4 * fade * flick;
    const w = u < 0.15 ? 1 + u * 6 : Math.max(0.05, 1.9 * fade);
    s.core.scale.set(w, 1, w); s.glow.scale.set(w, 1, w);
    s.disc.material.opacity = 0.6 * fade;
    s.ring.scale.setScalar(1 + ease(u) * 3.2); s.ring.material.opacity = 0.9 * fade;
  }
  strikeLight.intensity = Math.max(0, strikeLight.intensity - dt * 12);
}
// registro dei sistemi (core/systems.js): aggiornamento e pulizia a ogni nuova partita
system({name: 'strikes', phase: 'fx', order: 10, update: updateStrikes});
