// Ritual — feedback aptico: vibrazione del telefono e, con il gamepad attivo, rumble del controller
// pat: durata in ms oppure schema on/off [on, off, on, ...] come navigator.vibrate
class Haptics {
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
