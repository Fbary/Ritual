// Ritual — corsa del player. La velocità decide l'animazione: fino a RUN_FROM della velocità massima è la camminata di sempre,
// tra RUN_FROM e RUN_TO sfuma nella corsa (P.run da 0 a 1), oltre è corsa piena. Velocità, accelerazione e comandi non cambiano.
// Stesso ritmo dei passi della camminata (la fase P.walk), quindi nel passaggio i piedi non saltano; il bacino si ricalcola
// sulle gambe miste, così il piede d'appoggio resta a terra.
// Corsa piena: cosce ampie, ginocchio che si chiude nel ritorno della gamba, busto inclinato in avanti e un po' ruotato, un attimo
// di volo tra due appoggi, braccia che pompano opposte alle gambe con i gomiti piegati (snodo del gomito: hero.js).
// In corsa la guardia si scioglie (guard.js) e ogni arma passa al suo porto da corsa (idlePose di Sword, Spear e Hammer).
import {HERO_HIP} from './hero.js';

export const RUN_FROM = 0.6, RUN_TO = 0.9;
export const RUN = {
  thighF: 1.0, thighB: 0.55,     // coscia: quanto va avanti / indietro
  kneeSwing: 1.9, kneeStance: 0.35,   // ginocchio: piega massima nel ritorno / in appoggio
  lean: 0.34, twist: 0.12,       // busto: inclinazione in avanti, rotazione col passo
  fly: 0.09,                     // volo tra due appoggi (quanto sale il bacino)
  armF: 0.75, armB: 0.5, armOff: -0.15,   // braccia: avanti / indietro / scarto
  elbow: 1.0, elbowF: 0.3,       // gomiti: piega di base, in più quando il braccio è avanti
};
const THIGH = 0.4, SHIN = HERO_HIP - THIGH;
// piega del ginocchio lungo il ciclo della gamba (in unità di π: 0 appoggio a metà, 0.5 stacco dietro, 1.5 coscia tutta avanti)
const KN = [[0, RUN.kneeStance], [0.5, 0.25], [0.85, RUN.kneeSwing], [1.25, RUN.kneeSwing * 0.8], [1.5, RUN.kneeSwing * 0.45], [1.78, 0.15], [2, RUN.kneeStance]];
const smooth = t => t * t * (3 - 2 * t);
export function runKnee(ph) {
  const u = ((ph / Math.PI) % 2 + 2) % 2; let i = 0;
  while (u > KN[i + 1][0]) i++;
  const A = KN[i], B = KN[i + 1];
  return A[1] + (B[1] - A[1]) * smooth((u - A[0]) / (B[0] - A[0]));
}
// s = sin della fase della gamba dello stesso lato (> 0 gamba dietro): coscia, braccio, gomito
export const runThigh = s => s > 0 ? RUN.thighB * s : RUN.thighF * s;
export const runArm = s => (s > 0 ? -RUN.armF * s : -RUN.armB * s) + RUN.armOff;
export const runElbow = s => -(RUN.elbow + RUN.elbowF * Math.max(0, s));
// quanta corsa alla velocità sp (0..1)
export const runAmount = (sp, max) => smooth(Math.max(0, Math.min(1, (sp / max - RUN_FROM) / (RUN_TO - RUN_FROM))));
// altezza del bacino col piede più basso a terra (cosce a, ginocchia k, busto inclinato di bx)
const hipY = (aL, kL, aR, kR, bx) => Math.max(THIGH * Math.cos(aL + bx) + SHIN * Math.cos(aL + bx + kL),
  THIGH * Math.cos(aR + bx) + SHIN * Math.cos(aR + bx + kR)) - HERO_HIP * Math.cos(bx);

// sopra la posa della camminata (appena messa da animateWalk, gomiti tesi) mette la corsa con peso r, alla fase w
export function applyRun(m, w, r) {
  if (r <= 0) return;
  const sL = Math.sin(w), sR = -sL, L = (a, b) => a + (b - a) * r;
  const wy = m.body.position.y - hipY(m.legL.rotation.x, m.shinL.rotation.x, m.legR.rotation.x, m.shinR.rotation.x, m.body.rotation.x);
  const aL = runThigh(sL), aR = runThigh(sR), kL = runKnee(w), kR = runKnee(w + Math.PI);
  const ry = Math.max(0, -0.1 + RUN.fly * Math.abs(sL) ** 1.5 - hipY(aL, kL, aR, kR, RUN.lean));   // in volo il bacino sale
  m.legL.rotation.x = L(m.legL.rotation.x, aL); m.legR.rotation.x = L(m.legR.rotation.x, aR);
  m.shinL.rotation.x = L(m.shinL.rotation.x, kL); m.shinR.rotation.x = L(m.shinR.rotation.x, kR);
  m.body.rotation.x = L(m.body.rotation.x, RUN.lean); m.body.rotation.y = L(m.body.rotation.y, RUN.twist * sL);
  m.armL.rotation.x = L(m.armL.rotation.x, runArm(sL)); m.armR.rotation.x = L(m.armR.rotation.x, runArm(sR));
  m.foreL.rotation.x = L(m.foreL.rotation.x, runElbow(sL)); m.foreR.rotation.x = L(m.foreR.rotation.x, runElbow(sR));
  m.body.position.y = hipY(m.legL.rotation.x, m.shinL.rotation.x, m.legR.rotation.x, m.shinR.rotation.x, m.body.rotation.x) + L(wy, ry);
}
