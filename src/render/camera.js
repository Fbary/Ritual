// Ritual — camera
// (script classico: condivide lo scope globale con gli altri file di src/, caricati in ordine da index.html)

// ---------- camere ----------
const CAM_PITCH = 62, CAM_FOV = 38;          // vista 3/4 fissa
let camera, camDist = 30, shake = 0;
let state = 'menu', introT = 0;
const camOff = new THREE.Vector3();          // offset camera rispetto al punto seguito
const camTarget = new THREE.Vector3(0, 0.6, 0);
let camZoom = 1, camZoomTo = 1;      // <1 = camera più vicina (morte del player)
const persp = new THREE.PerspectiveCamera(40, 1, 0.5, 700);
function setupCamera() {
  const pitch = CAM_PITCH * DEG;
  camera = persp;
  camera.fov = CAM_FOV; camera.aspect = innerWidth / innerHeight;
  camDist = (VIEW_H / 2) / Math.tan(CAM_FOV * DEG / 2);
  camOff.set(0, Math.sin(pitch) * camDist, Math.cos(pitch) * camDist);
  camera.up.set(0, 1, 0);
  camera.updateProjectionMatrix();
  fogNear = scene.fog.near = camDist + 15; fogFar = scene.fog.far = camDist + 190;
  if (state === 'menu') introCamera(); else placeCamera();
}
function placeCamera() {
  camera.position.copy(camTarget).addScaledVector(camOff, camZoom);
  if (shake > 0) {
    const a = shake * 1.2;
    camera.position.x += (Math.random() - 0.5) * a; camera.position.z += (Math.random() - 0.5) * a;
  }
  camera.lookAt(camTarget);
  // l'ombra segue la camera
  sun.target.position.set(camTarget.x, 0, camTarget.z);
  sun.position.set(camTarget.x + 10, 30, camTarget.z + 12);
}
const INTRO_T = 5.5;                         // durata della salita
const easeIO = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const _from = new THREE.Vector3(), _to = new THREE.Vector3(), _look = new THREE.Vector3();
function introCamera() {
  const u = easeIO(Math.min(1, introT / INTRO_T));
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
function showMenu(skipIntro) {
  reset();
  state = 'menu'; introT = skipIntro ? INTRO_T : 0;
  P.m.g.visible = false;
  document.body.classList.add('inmenu'); showCoins();
  $('menu').classList.toggle('show', !!skipIntro);
  introCamera();
}
function updateMenu(dt) {
  if (introT < INTRO_T) {
    introT += dt;
    if (introT >= INTRO_T) $('menu').classList.add('show');
  }
  introCamera();
  updateStrikes(dt);
  clouds.rotation.y += dt * 0.006;
}
function startGame() {
  reset();
  $('menu').classList.remove('show');
  document.body.classList.remove('inmenu');
  // il player arriva come i nemici: fulmine al centro esatto e comparsa
  strike(0, 0);
  P.pop = 0; P.flash = 0.2; P.m.g.visible = true;
  state = 'play';
}
function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  setupCamera();
}
addEventListener('resize', resize);
resize();
