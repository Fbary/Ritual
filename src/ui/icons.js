// Ritual — icone pixel-art condivise (HUD, power-up, cuore 3D a terra)
export const HEART_ROWS = ['.XX.XX.', 'XXXXXXX', 'XXXXXXX', '.XXXXX.', '..XXX..', '...X...'];
export const heartSvg = (() => {
  let r = '';
  HEART_ROWS.forEach((row, y) => [...row].forEach((c, x) => { if (c === 'X') r += `<rect x="${x}" y="${y}" width="1.02" height="1.02"/>`; }));
  return `<svg viewBox="-0.5 -0.5 8 7"><g class="hf">${r}</g></svg>`;
})();
// scudo: contorno chiaro (R), tavola azzurra (B), un solo elemento centrale
const SHIELD_ROWS = [
  'RRRRRRRRR',
  'RBBBBBBBR',
  'RBBBRBBBR',
  'RBBRRRBBR',
  'RBBBRBBBR',
  '.RBBBBBR.',
  '..RBBBR..',
  '...RBR...',
  '....R....'];
export const shieldSvg = (() => {
  let r = '', b = '';
  SHIELD_ROWS.forEach((row, y) => [...row].forEach((c, x) => {
    const q = `<rect x="${x}" y="${y}" width="1.02" height="1.02"/>`;
    if (c === 'R') r += q; else if (c === 'B') b += q;
  }));
  return `<svg viewBox="-0.5 -0.5 10 10"><g class="sf">${b}</g><g class="sr">${r}</g></svg>`;
})();
