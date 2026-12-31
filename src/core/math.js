// Ritual — utilità matematiche condivise
export const lerpAngle = (a, b, t) => {
  let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
};
export const angDiff = (a, b) => Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a)));
export const ease = t => t * t * (3 - 2 * t);
// uscita e entrata-uscita cubiche (u fuori da 0..1 si ferma agli estremi)
export const easeOut = u => 1 - Math.pow(1 - Math.min(1, Math.max(0, u)), 3);
export const easeInOut = u => { u = Math.min(1, Math.max(0, u)); return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2; };
