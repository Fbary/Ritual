// Ritual — la camera durante la partita: segue il player (o l'inquadratura del mercante), zoom e tremito.
// Da ucciso la trascina il suo stato (entities/playerStates.js), con chase()
import {game} from '../core/game.js';
import {decayShake} from '../core/juice.js';
import {MERCHANT_CAM_K} from '../data/tuning/merchant.js';
import {P} from '../entities/Player.js';
import {chase, placeCamera} from './camera.js';
const FOLLOW_K = 6, ZOOM_IN_K = 9, ZOOM_OUT_K = 4;
const _mt = new THREE.Vector3();
export function followCamera(dt) {
  const shop = game.merchant.active;
  if (game.state === 'play') {
    if (shop) { game.merchant.camera(_mt); chase(_mt, MERCHANT_CAM_K, dt); }   // negozio: larga sull'arena, stretta vicino a un pilastro; lenta e morbida
    else chase(P.pos, FOLLOW_K, dt);
  }
  decayShake(dt);
  const k = shop ? MERCHANT_CAM_K : game.camZoomTo < game.camZoom ? ZOOM_IN_K : ZOOM_OUT_K;   // col mercante lo zoom è lento in entrambi i versi
  game.camZoom += (game.camZoomTo - game.camZoom) * (1 - Math.exp(-k * dt / Math.max(0.15, game.slowmo > 0 ? game.slowScale : 1)));
  placeCamera();
}
