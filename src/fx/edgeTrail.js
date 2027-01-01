// Ritual — fendente a terra: il segno dei colpi che fanno danno. Un bordo chiaro e netto, esattamente sul limite del danno (raggio massimo,
// apertura, lunghezza), con una sfumatura viola che si perde verso l'interno: il bordo fa leggere fin dove si colpisce (e quanto lo allargano
// i favor), la sfumatura lo lega alla scia della lama (fx/bladeTrail.js). Si disegna quasi subito nel verso dello swing, resta un attimo intero, svanisce.
// Il viola pieno a terra resta alle spinte senza danno (colpo d'elsa, onda d'urto).
//   arc(p, r, half, dir)  fendente, rovescio: arco di raggio r, semiapertura half; dir -1 / +1: verso in cui corre (angolo che scende o sale)
//   lance(p, len, w)      affondo: rettangolo lungo len, mezza larghezza w, con la punta arrotondata
import {scene} from '../render/world.js';
const RUN_T = 0.06, HOLD_T = 0.07, FADE_T = 0.16;   // s: corsa, tempo in cui resta intero, dissolvenza
const Y = 0.06;                                     // appena sopra il pavimento
// misure in frazioni della portata: LINE spessore del bordo chiaro, BODY quanto entra la sfumatura · RIM, GLOW: opacità di bordo e sfumatura
const VERT = 'varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const FRAG = `uniform vec3 color; uniform float lance, lead, dir, halfA, w, opacity;
varying vec2 vP;   // x: di lato, y: in avanti (frazioni della portata)
const float LINE = 0.04, BODY = 0.5, RIM = 0.95, GLOW = 0.62;
void main() {
  float d, back, side, body;   // d: quanto si è dentro il limite del danno · back: quanto si è dietro al fronte che corre
  if (lance < 0.5) {
    float a = atan(vP.x, vP.y);
    d = 1.0 - length(vP); back = (lead - a) * dir / (2.0 * halfA); body = BODY;
    side = 1.0 - smoothstep(0.86, 1.0, abs(a) / halfA);      // ammorbidisce solo i due capi
  } else {
    float nose = w * 1.3, y = vP.y - (1.0 - nose);           // la punta arrotondata tocca la lunghezza esatta
    d = y > 0.0 ? w * (1.0 - length(vec2(vP.x / w, y / nose))) : w - abs(vP.x);
    back = lead - vP.y; body = w;
    side = smoothstep(0.12, 0.5, vP.y);                      // nasce davanti al player, non sotto i piedi
  }
  if (d < 0.0 || back < 0.0) discard;
  float rim = 1.0 - smoothstep(LINE, LINE + 0.012, d), glow = pow(max(0.0, 1.0 - d / body), 1.5);
  float al = max(rim * RIM, glow * GLOW) * mix(1.0, 0.6, clamp(back, 0.0, 1.0)) * side;
  gl_FragColor = vec4(mix(color, vec3(1.0), rim * 0.75), al * opacity);
}`;
export function makeEdge(color) {
  const f = value => ({value}), u = {color: f(new THREE.Color(color)), lance: f(0), lead: f(0), dir: f(1), halfA: f(1), w: f(1), opacity: f(0)};
  const mat = new THREE.ShaderMaterial({uniforms: u, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide});
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); mesh.rotation.x = Math.PI / 2; mesh.position.y = Y;   // y della forma → davanti
  const g = new THREE.Group(); g.add(mesh); g.visible = false; scene.add(g);
  let t = -1;
  const start = (p, r, lance) => {
    g.position.set(p.pos.x, 0, p.pos.z); g.rotation.y = p.yaw; g.scale.setScalar(r); g.visible = true;
    u.lance.value = lance; u.opacity.value = 1; t = 0;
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
      u.lead.value = u.lance.value ? e * 1.05 : u.dir.value * u.halfA.value * (2.1 * e - 1);
      const fade = (t - RUN_T - HOLD_T) / FADE_T;
      u.opacity.value = 1 - Math.min(1, Math.max(0, fade));
      if (fade >= 1) this.reset();
    },
    reset() { t = -1; g.visible = false; u.opacity.value = 0; },
  };
}
