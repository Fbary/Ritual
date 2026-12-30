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
// pozioni del mercante: boccetta viola scura con l'icona dentro (cuore, scudo, spada, calamita, cerchio a tre spicchi degli elementi)
const POTION_ICON = {
  oil: '<path d="M0 -5.8L5 -3.9V0.3C5 3.3 2.7 5.2 0 6.2C-2.7 5.2 -5 3.3 -5 0.3V-3.9z" fill="#d6c6ff" stroke="#fff" stroke-width=".9" stroke-linejoin="round"/><path d="M0 -3.7V4.4M-3.4 -0.8H3.4" stroke="#7a55d8" stroke-width="1.3"/>',
  health: '<path d="M0 5.8L-5.3 0.5A3.05 3.05 0 0 1 0 -3.7A3.05 3.05 0 0 1 5.3 0.5z" fill="#ff3b4a" stroke="#fff" stroke-width=".9" stroke-linejoin="round"/><path d="M-3.4 -1.2a1.2 1.2 0 0 1 1.6 -1.3" stroke="#ffc2c7" stroke-width=".8" fill="none" stroke-linecap="round"/>',
  strength: '<g transform="rotate(45)"><path d="M-0.95 -6.6h1.9v8.4h-1.9z" fill="#fff"/><path d="M0 -8l1 1.4h-2z" fill="#fff"/><rect x="-3.4" y="1.7" width="6.8" height="1.6" rx=".6" fill="#d9a441"/><rect x="-0.7" y="3.3" width="1.4" height="2.6" fill="#b98a4a"/><circle cy="6.5" r="1" fill="#d9a441"/></g>',
  magnet: '<path d="M-3.6 -0.6v1.4a3.6 3.6 0 0 0 7.2 0v-1.4" stroke="#fff" stroke-width="2.6" fill="none"/><path d="M-3.6 -5.4v4.9" stroke="#ff3b3b" stroke-width="2.6"/><path d="M3.6 -5.4v4.9" stroke="#3f86ff" stroke-width="2.6"/>',
  elemental: (() => {
    const r = 5.6, p = a => `${(Math.sin(a) * r).toFixed(2)} ${(-Math.cos(a) * r).toFixed(2)}`, T = Math.PI * 2 / 3;
    const w = (i, c) => `<path d="M0 0L${p(i * T)}A${r} ${r} 0 0 1 ${p((i + 1) * T)}z" fill="${c}"/>`;
    return w(0, '#f2d43c') + w(1, '#3ea6e0') + w(2, '#ff8a2a') + `<circle r="${r}" fill="none" stroke="#fff" stroke-width=".9"/>`;
  })(),
};
export const potionSvg = kind => '<svg viewBox="0 0 24 28" aria-hidden="true"><path d="M9 2h6v3l-1 1v3c4.2 1 7.4 4.2 7.4 9a9.4 9.4 0 0 1-18.8 0c0-4.8 3.2-8 7.4-9V6L9 5z" fill="#2a1458" stroke="#dccbff" stroke-width="1.5"/>' +
  `<rect x="8.5" y="0.4" width="7" height="3" rx="1" fill="#b98a4a"/><g transform="translate(12 18.2)">${POTION_ICON[kind]}</g></svg>`;
// solo l'icona (per la boccetta 3D sul pilastro del mercante)
export const potionIconSvg = kind => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-8 -8 16 16" width="128" height="128">${POTION_ICON[kind]}</svg>`;

// stellina della secondaria: lo stesso lampo a quattro punte che compare all'impugnatura quando la mossa tenuta parte
// (fx/secondaryFlare.js), la grammatica della secondaria su ogni arma: sulla fascia delle schede dei favor e sul tasto d'attacco.
// Raggi più spessi del lampo in gioco: si legge anche a 15 px
export const flareSvg = cls => `<svg class="${cls}" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="7" fill="#8a5cf0" fill-opacity=".45"/><circle cx="10" cy="10" r="4" fill="#dccbff" fill-opacity=".8"/><path d="M10 .8 11.7 8.3 19.2 10 11.7 11.7 10 19.2 8.3 11.7 .8 10 8.3 8.3Z" fill="#fff"/></svg>`;
