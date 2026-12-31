// Ritual — luce dei lampi (fulmini, scintille, fiamme: una sola luce puntiforme che si sposta dove serve) e materiale additivo
import {scene} from '../render/world.js';
export const add = (mat) => Object.assign(mat, {transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false});
export const strikeLight = new THREE.PointLight(0xbfe6ff, 0, 16, 2);
scene.add(strikeLight);
