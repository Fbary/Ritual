// Ritual — camera
import {DEG, R, VIEW_H} from '../core.js';
import {game} from '../core/game.js';
import {cloudPassage, clouds, renderer, scene, sun} from './world.js';
import {P} from '../entities/Player.js';
import {strike, updateStrikes} from '../fx/lightning.js';
import {showCoins} from '../progression/pickups.js';
import {reset} from '../game.js';
import {fillCharge} from '../progression/skull-charge.js';
const START_R = (1.7 + R) / 2;   // punto di comparsa: a metà tra il bordo del teschio e il ciglio dell'arena

// ---------- camere ----------
export const CAM_PITCH = 62, CAM_FOV = 38;          // vista 3/4 fissa
export let camera, camDist = 30;
game.state = 'menu'; game.introT = 0;
export const camOff = new THREE.Vector3();          // offset camera rispetto al punto seguito
export const camTarget = new THREE.Vector3(0, 0.6, 0);
game.camZoom = 1; game.camZoomTo = 1;      // <1 = camera più vicina (morte del player)
const persp = new THREE.PerspectiveCamera(40, 1, 0.5, 700);
function setupCamera() {
  const pitch = CAM_PITCH * DEG;
  camera = persp;
  camera.fov = CAM_FOV; camera.aspect = innerWidth / innerHeight;
  camDist = (VIEW_H / 2) / Math.tan(CAM_FOV * DEG / 2);
  camOff.set(0, Math.sin(pitch) * camDist, Math.cos(pitch) * camDist);
  camera.up.set(0, 1, 0);
  camera.updateProjectionMatrix();
  game.fogNear = scene.fog.near = camDist + 15; game.fogFar = scene.fog.far = camDist + 190;
  if (game.state === 'menu') introCamera(); else placeCamera();
}
export function placeCamera() {
  camera.position.copy(camTarget).addScaledVector(camOff, game.camZoom);
  if (game.shake > 0) {
    const a = game.shake * 1.2;
    camera.position.x += (Math.random() - 0.5) * a; camera.position.z += (Math.random() - 0.5) * a;
  }
  camera.lookAt(camTarget);
  // camera allargata (mercante): la nebbia si allontana con lei
  const far = camDist * Math.max(0, game.camZoom - 1);
  scene.fog.near = game.fogNear + far; scene.fog.far = game.fogFar + far;
  // l'ombra segue la camera
  sun.target.position.set(camTarget.x, 0, camTarget.z);
  sun.position.set(camTarget.x + 10, 30, camTarget.z + 12);
}
export const INTRO_T = 5.5;                         // durata della salita
const easeIO = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const _from = new THREE.Vector3(), _to = new THREE.Vector3(), _look = new THREE.Vector3();
function introCamera() {
  const u = easeIO(Math.min(1, game.introT / INTRO_T));
  // da sotto, a lato del fusto, girando un poco attorno al pilastro mentre sale
  const end = _to.copy(camTarget).add(camOff);
  const a = -0.9 * (1 - u), y0 = -170, d0 = 64;
  const endD = Math.hypot(end.x, end.z);
  // resta larga mentre sale (mai dentro il fusto) e si avvicina solo dopo aver superato la cima
  const d = d0 + (endD - d0) * Math.pow(u, 4), y = y0 + (end.y - y0) * u;
  camera.position.set(Math.sin(a) * d, y, Math.cos(a) * d);
  _look.set(0, (y0 + 30) + (camTarget.y - (y0 + 30)) * u, 0);   // all'inizio guarda in su, verso la cima
  camera.lookAt(_look);
  sun.target.position.set(0, 0, 0); sun.position.set(10, 30, 12);
  cloudPassage(y);
}
export function showMenu(skipIntro) {
  reset();
  game.state = 'menu'; game.introT = skipIntro ? INTRO_T : 0;
  P.m.g.visible = false;
  game.menu.enter(skipIntro); showCoins();
  introCamera();
}
export function updateMenu(dt) {
  if (game.introT < INTRO_T) {
    game.introT += dt;
    if (game.introT >= INTRO_T) game.menu.reveal();
  }
  introCamera();
  updateStrikes(dt);
  clouds.rotation.y += dt * 0.006;
}
export function startGame() {
  reset();
  game.menu.leave();
  // il player arriva come i nemici, col suo fulmine: a nord (in alto sullo schermo), a metà strada tra il teschio
  // e il bordo, rivolto al teschio, senza arma. Il teschio è già carico: il primo tocco fa scegliere l'arma (vedi levelUp / Arming)
  P.pos.set(0, 0, -START_R); P.yaw = 0; camTarget.set(0, 0.6, -START_R);
  strike(0, -START_R);
  P.pop = 0; P.flash = 0.2; P.m.g.visible = true;
  fillCharge();
  game.state = 'play';
  game.events.emit('runStart');   // partita nuova: ogni sistema è già ripulito (reset)
}
function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  setupCamera();
}
addEventListener('resize', resize);
resize();
