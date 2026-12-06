// Ritual — utilità matematiche condivise
const lerpAngle = (a, b, t) => {
  let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
};
const angDiff = (a, b) => Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a)));
const ease = t => t * t * (3 - 2 * t);
