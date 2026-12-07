// Ritual — feedback aptico: vibrazione del telefono e, con il gamepad attivo, rumble del controller
// pat: durata in ms oppure schema on/off [on, off, on, ...] come navigator.vibrate
// schema di vibrazione per evento (ms on/off)
import {game} from '../core/game.js';
const HAPTICS = {
  hitLanded: 25, shoveLanded: [30, 20, 15], groundSlam: 35, parry: [15, 30, 15], clash: [20, 30, 20], shieldHit: [15, 30, 15], arrowDeflected: 20, knightSplit: [40, 30, 80],
  playerBlocked: [15, 30, 15], playerHurt: 40, playerKilled: [90, 40, 180], levelUp: [30, 40, 60], weaponCaught: [40, 30, 90], weaponCall: [25, 30, 40],
  playerTeeter: [12, 45, 12, 45, 12], playerSteadied: 18,
  favorUsed: e => e.favor.rumble,
};
export class Haptics {
  constructor() {
    for (const [ev, pat] of Object.entries(HAPTICS)) game.events.on(ev, d => this.buzz(typeof pat === 'function' ? pat(d) : pat));
  }
  buzz(pat) {
    if (navigator.vibrate) try { navigator.vibrate(pat); } catch (_) {}
    if (!game.input.padActive) return;
    const gp = game.input.gamepad(), act = gp && gp.vibrationActuator;
    if (!act || !act.playEffect) return;
    const seq = Array.isArray(pat) ? pat : [pat];
    let t = 0;
    seq.forEach((ms, i) => {
      if (i % 2 === 0) {
        const k = Math.min(1, ms / 120);
        const play = () => { try { act.playEffect('dual-rumble', {duration: ms * 1.6, strongMagnitude: 0.25 + 0.75 * k, weakMagnitude: 0.5 + 0.5 * k}).catch(() => {}); } catch (_) {} };
        if (t) setTimeout(play, t); else play();   // un nuovo effetto interrompe il precedente: gli impulsi partono in sequenza
      }
      t += ms;
    });
  }
}
