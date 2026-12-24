// Ritual — grammatica visiva: i colori che hanno un significato nel gioco
// viola   = il player e ciò che è suo, il dio, il teschio, l'energia, il mercante alleato (fuori dai colori degli elementi) (spada pronta, fendente, energia raccolta, teschio, frecce deviate)
// rosso   = preavviso di un attacco nemico (linea di mira, lama in anticipation, occhi dello slime)
export const PAL = {
  player: 0x8a5cf0, playerDark: 0x6a3ed0, playerLight: 0xdccbff, playerDeep: 0x2a1458,
  danger: 0xff2a2a,
  gold: 0xffc23a,
};
export const PLAYER_GLOW = new THREE.Color(0.17, 0.07, 0.34);    // emissivo viola (teschio acceso, barra)
export const DANGER_GLOW = new THREE.Color(0.85, 0.05, 0.05);    // emissivo rosso (lampeggio di preavviso)
