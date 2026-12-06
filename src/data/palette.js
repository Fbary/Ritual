// Ritual — grammatica visiva: i colori che hanno un significato nel gioco
// azzurro = il player e ciò che è suo (spada pronta, fendente, energia raccolta, teschio, frecce deviate)
// rosso   = preavviso di un attacco nemico (linea di mira, lama in anticipation, occhi dello slime)
export const PAL = {
  player: 0x3db5ff, playerDark: 0x1f86d1, playerLight: 0xbfe9ff, playerDeep: 0x0b3a5c,
  danger: 0xff2a2a,
  gold: 0xffc23a,
};
export const PLAYER_GLOW = new THREE.Color(0.03, 0.17, 0.34);    // emissivo azzurro (teschio acceso, barra)
export const DANGER_GLOW = new THREE.Color(0.85, 0.05, 0.05);    // emissivo rosso (lampeggio di preavviso)
