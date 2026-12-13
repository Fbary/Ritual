// Ritual — scia del giro del martello: un disco a terra che si disegna dietro la testa del martello mentre gira.
// Davanti (dove passa la testa adesso) è pieno, poi sfuma lungo il percorso già fatto: si legge il giro e il suo verso (orario).
// head: angolo della testa (stessa convenzione di yaw: atan2(x, z)) · swept: quanto ha già girato (la scia non va oltre)
// La testa gira ad angoli decrescenti (orario visto dall'alto): la parte già spazzata sta ad angoli maggiori della testa.
import {scene} from '../render/world.js';
const TAU = Math.PI * 2;
const VERT = `varying vec2 vW;
void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const FRAG = `uniform vec3 color; uniform vec2 center; uniform float head, swept, len, opacity, radius;
varying vec2 vW;
void main() {
  vec2 d = vW - center; float r = length(d) / radius;
  if (r > 1.0) discard;
  float a = atan(d.x, d.y);
  float back = mod(a - head, ${TAU.toFixed(6)});          // quanto è indietro rispetto alla testa
  if (back > swept) discard;
  float k = 1.0 - back / len; if (k <= 0.0) discard;
  float alpha = opacity * k * k * mix(0.45, 1.0, smoothstep(0.55, 0.98, r));   // più piena verso il bordo, dove passa la testa
  gl_FragColor = vec4(mix(color, vec3(1.0), 0.35 * k * k * k), alpha);         // la punta schiarisce
}`;
export function makeSpinTrail(color) {
  const mat = new THREE.ShaderMaterial({
    uniforms: {color: {value: new THREE.Color(color)}, center: {value: new THREE.Vector2()}, head: {value: 0}, swept: {value: 0},
      len: {value: TAU * 0.85}, opacity: {value: 0}, radius: {value: 1}},
    vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(new THREE.CircleGeometry(1, 64), mat);
  mesh.rotation.x = -Math.PI / 2; mesh.position.y = 0.06;
  const g = new THREE.Group(); g.add(mesh); g.visible = false; scene.add(g);
  const u = mat.uniforms;
  return {
    g, mat,
    // segue il player (nel secondo giro ci si muove) e la testa del martello
    set(x, z, r, head, swept) {
      g.visible = true; g.position.set(x, 0, z); g.scale.setScalar(r);
      u.center.value.set(x, z); u.radius.value = r; u.head.value = head; u.swept.value = Math.min(swept, TAU); u.opacity.value = 0.85;
    },
    fade(dt) { if (!g.visible) return; u.opacity.value -= dt * 2.4; if (u.opacity.value <= 0) g.visible = false; },
    reset() { g.visible = false; u.opacity.value = 0; },
  };
}
