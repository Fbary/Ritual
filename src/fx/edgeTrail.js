// Ritual — filo del colpo: al posto dell'area piena, solo una falce sottile e leggera sul bordo esterno della portata, che corre nel
// verso dello swing e svanisce subito: aria mossa dalla lama, non un'area disegnata a terra. Dentro resta vuoto.
// È il segno dei colpi che fanno danno; il viola pieno a terra resta alle spinte senza danno (colpo d'elsa, onda d'urto).
//   arc(p, r, half, dir)  fendente, rovescio: falce sul raggio r, semiapertura half; dir -1 / +1: verso in cui corre (angolo che scende o sale)
//   lance(p, len, w)      affondo: due fili ai lati che si stringono verso la punta e corrono in avanti
import {scene} from '../render/world.js';
const RUN_T = 0.1, FADE_T = 0.2;        // s: corsa del filo lungo l'arco, dissolvenza
const ALPHA = 0.85, THICK = 0.26;        // quanto si vede al massimo, spessore della falce (frazione della portata) dove è più larga
const Y = 0.06;                         // appena sopra il pavimento
const VERT = 'varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const FRAG = `uniform vec3 color; uniform float mode, lead, dir, halfA, w, opacity, thick;
varying vec2 vP;   // x: di lato, y: in avanti (frazioni della portata)
void main() {
  float al, k;
  if (mode < 0.5) {
    float b = length(vP), a = atan(vP.x, vP.y);
    float ends = 1.0 - smoothstep(0.55, 1.0, abs(a) / halfA);          // si assottiglia verso i due capi
    float back = (lead - a) * dir / (2.0 * halfA);                     // corre: piena al fronte, sfuma dietro
    if (back < 0.0) discard;
    k = exp(-back * 2.0) * mix(0.35, 1.0, ends) * smoothstep(0.0, 0.05, back);
    float t = thick * (0.25 + 0.75 * ends);                            // falce: spessa al centro, a punta ai capi
    float d = (1.0 - b) / t;                                           // 0 sul bordo esterno, 1 sul bordo interno della falce
    if (d < 0.0 || d > 1.0) discard;
    al = smoothstep(0.0, 0.1, d) * pow(1.0 - d, 2.2);
  } else {
    float b = vP.y, prof = w * (1.0 - 0.92 * smoothstep(0.45, 1.0, b));   // profilo: dritto, poi si chiude a punta
    float d = (prof - abs(vP.x)) / (w * 0.6), back = lead - b;
    if (d < 0.0 || d > 1.0 || back < 0.0) discard;
    al = smoothstep(0.0, 0.15, d) * pow(1.0 - d, 2.0);
    k = 1.3 * exp(-back * 0.9) * smoothstep(0.08, 0.45, b) * smoothstep(0.0, 0.05, back);
  }
  gl_FragColor = vec4(mix(color, vec3(1.0), 0.55 * al * k), al * k * opacity);
}`;
export function makeEdge(color) {
  const f = value => ({value}), u = {color: f(new THREE.Color(color)), mode: f(0), lead: f(0), dir: f(1), halfA: f(1), w: f(1), opacity: f(0), thick: f(THICK)};
  const mat = new THREE.ShaderMaterial({uniforms: u, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide});
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); mesh.rotation.x = Math.PI / 2; mesh.position.y = Y;   // y della forma → davanti
  const g = new THREE.Group(); g.add(mesh); g.visible = false; scene.add(g);
  let t = -1;
  const start = (p, r, mode) => {
    g.position.set(p.pos.x, 0, p.pos.z); g.rotation.y = p.yaw; g.scale.setScalar(r); g.visible = true;
    u.mode.value = mode; u.opacity.value = ALPHA; t = 0;
  };
  return {
    g, mat,
    tint(hex) { u.color.value.setHex(hex); return this; },
    arc(p, r, half, dir) { u.dir.value = dir; u.halfA.value = half; u.lead.value = -dir * half; start(p, r, 0); },
    lance(p, len, w) { u.w.value = w / len; u.lead.value = 0; start(p, len, 1); },
    update(dt) {
      if (t < 0) return;
      t += dt;
      const run = Math.min(1, t / RUN_T), e = 1 - (1 - run) * (1 - run);
      u.lead.value = u.mode.value ? e * 1.05 : u.dir.value * u.halfA.value * (2.1 * e - 1);
      const fade = (t - RUN_T * 0.6) / FADE_T;
      u.opacity.value = ALPHA * (1 - Math.min(1, Math.max(0, fade)));
      if (fade >= 1) this.reset();
    },
    reset() { t = -1; g.visible = false; u.opacity.value = 0; },
  };
}
