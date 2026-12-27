// Ritual — effetto retrò in post (look da prima console 3D), dosato da un float 0..1.
// 0 = scena normale. Verso 1: la scena viene disegnata in un'immagine più piccola e ingrandita senza sfumare
// (pixel grossi), con meno colori per canale e la retinatura a griglia (Bayer 4×4) che nasconde le bande.
// Valore fisso per ora (RETRO); lo slider in alto nell'HUD è nascosto ma resta pronto per tararlo in tempo reale.
import {camera} from './camera.js';
import {cullClouds, renderer, scene} from './world.js';
import {syncInstanced} from '../fx/instanced.js';

export const RETRO = 0.3;    // dose dell'effetto
const MAX_PX = 8;          // a 1: un pixel della scena = 8 pixel dello schermo
const MIN_BITS = 4;        // a 1: 16 livelli per canale (a 0: 256)

const rt = new THREE.WebGLRenderTarget(1, 1, {minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: true});
const mat = new THREE.ShaderMaterial({
  uniforms: {tScene: {value: rt.texture}, size: {value: new THREE.Vector2(1, 1)}, levels: {value: 255}, dither: {value: 0}},
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: `
    uniform sampler2D tScene; uniform vec2 size; uniform float levels, dither; varying vec2 vUv;
    float bayer(vec2 p) {   // soglia 0..1 della griglia 4×4, in pixel della scena
      vec2 q = mod(floor(p), 4.0);
      float a = mod(q.x, 2.0), b = mod(q.y, 2.0), c = floor(q.x / 2.0), d = floor(q.y / 2.0);
      float v = 8.0 * (a * (1.0 - b) + b * (1.0 - a)) + 4.0 * b + 2.0 * (c * (1.0 - d) + d * (1.0 - c)) + d;
      return (v + 0.5) / 16.0;
    }
    void main() {
      vec4 c = texture2D(tScene, vUv);
      float t = (bayer(vUv * size) - 0.5) * dither;
      vec3 q = floor(c.rgb * levels + 0.5 + t) / levels;
      gl_FragColor = vec4(clamp(q, 0.0, c.a), c.a);   // colori premoltiplicati: non oltre l'alfa
    }`,
  depthTest: false, depthWrite: false,
});
const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
quad.frustumCulled = false;
const postScene = new THREE.Scene(); postScene.add(quad);
const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

let amount = 0, px = 1;
const buf = new THREE.Vector2();
function fit() {
  renderer.getDrawingBufferSize(buf);
  const w = Math.max(1, Math.round(buf.x / px)), h = Math.max(1, Math.round(buf.y / px));
  if (rt.width !== w || rt.height !== h) rt.setSize(w, h);
  mat.uniforms.size.value.set(w, h);
}
export const retro = {
  get amount() { return amount; },
  set(t) {
    amount = Math.min(1, Math.max(0, +t || 0));
    px = 1 + (MAX_PX - 1) * amount;
    mat.uniforms.levels.value = Math.pow(2, 8 - (8 - MIN_BITS) * amount) - 1;
    mat.uniforms.dither.value = Math.min(1, amount * 3);   // la retinatura entra presto, poi resta piena
  },
  get size() { return {w: rt.width, h: rt.height}; },
};
export function renderFrame() {
  syncInstanced(camera);   // particelle istanziate (fx/instanced.js); aggiorna già le matrici della scena, il render non le rifà
  cullClouds(camera);      // nuvole: solo i cumuli in campo
  scene.autoUpdate = false;
  if (amount <= 0) renderer.render(scene, camera);
  else {
    fit();
    renderer.setRenderTarget(rt);
    renderer.clear();
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    renderer.render(postScene, postCam);
  }
  scene.autoUpdate = true;
}

// ---------- slider nell'HUD (nascosto: togliere hidden da index.html per mostrarlo) ----------
const input = document.getElementById('retro');
retro.set(RETRO);
if (input) {
  input.value = String(amount);
  input.addEventListener('input', () => retro.set(input.value));
  for (const ev of ['pointerdown', 'touchstart']) input.addEventListener(ev, e => e.stopPropagation(), {passive: true});
}
