// Ritual — utilità matematiche condivise
export const lerpAngle = (a, b, t) => {
  let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
};
export const angDiff = (a, b) => Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a)));
export const ease = t => t * t * (3 - 2 * t);
