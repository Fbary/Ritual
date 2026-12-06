// Ritual — stick virtuale, tastiera, mouse, gamepad, pulsanti
// (script classico: condivide lo scope globale con gli altri file di src/, caricati in ordine da index.html)

// ---------- input: stick virtuale ----------
const stickEl = $('stick'), knobEl = $('knob');
const STICK_R = 54;
const input = {x: 0, y: 0};
let sid = null, sx = 0, sy = 0;
function restPos() {
  const l = Math.max(90, innerWidth * 0.14), b = innerHeight - Math.max(100, innerHeight * 0.26);
  stickEl.style.transform = `translate(${l}px,${b}px)`;
  knobEl.style.transform = '';
}
restPos(); addEventListener('resize', () => { if (sid === null) restPos(); });

addEventListener('pointerdown', e => {
  if (e.target.closest('button') || favorOpen) return;
  if (state === 'over') return;                    // dal recap si esce solo con Back
  if (state === 'menu') {                    // tocco durante la salita: salta l'intro
    if (introT < INTRO_T) { introT = INTRO_T; $('menu').classList.add('show'); }
    return;
  }
  if (e.pointerType === 'mouse') { if (e.button === 0) pressAttack(); return; }   // mouse: click sinistro = attacco (movimento da tastiera)
  if (sid !== null || e.clientX > innerWidth * 0.5) return;
  sid = e.pointerId; sx = e.clientX; sy = e.clientY;
  stickEl.style.transform = `translate(${sx}px,${sy}px)`;
  stickEl.classList.add('on');
  $('hint').style.opacity = 0;
});
addEventListener('pointermove', e => {
  if (e.pointerId !== sid) return;
  let dx = e.clientX - sx, dy = e.clientY - sy;
  const d = Math.hypot(dx, dy);
  if (d > STICK_R) { dx *= STICK_R / d; dy *= STICK_R / d; }
  knobEl.style.transform = `translate(${dx}px,${dy}px)`;
  let m = Math.min(d, STICK_R) / STICK_R;
  m = m < 0.12 ? 0 : (m - 0.12) / 0.88;
  const a = Math.atan2(dy, dx);
  input.x = Math.cos(a) * m; input.y = Math.sin(a) * m;
});
function endStick(e) {
  if (e.pointerId !== sid) return;
  sid = null; input.x = input.y = 0;
  stickEl.classList.remove('on'); restPos();
}
addEventListener('pointerup', endStick);
addEventListener('pointercancel', endStick);

// tastiera per test da desktop
const keys = {};
addEventListener('keydown', e => {
  keys[e.code] = true;
  if (e.repeat) return;
  if (e.code === 'Space' || e.code === 'KeyJ' || e.code === 'Enter') pressAttack();
});
addEventListener('keyup', e => { keys[e.code] = false; });

// ---------- gamepad: stick sinistro / croce per muoversi, A attacca; nei menu A conferma, B indietro, X (tenuto) info ----------
const pad = {x: 0, y: 0};
const PAD_DEAD = 0.2;
let padPrev = [], padActive = false, padFocus = null, navT = 0, navDir = '';
function padList() {   // pulsanti navigabili nel contesto attuale
  if (favorOpen) return [...document.querySelectorAll('#favcards .fcard')];
  if (!$('upg').hidden) return [...document.querySelectorAll('#upglist .ubuy, #upgback')];
  if (state === 'menu' && $('menu').classList.contains('show')) return [$('start'), $('upgbtn'), $('exit')].filter(b => b.offsetParent);
  if (state === 'over' && $('over').classList.contains('show')) return [$('again')];
  return [];
}
function setPadFocus(el) {
  if (padFocus === el) return;
  if (padFocus) padFocus.classList.remove('padfocus');
  if (heldInfo) hideUpgInfo();
  padFocus = el;
  if (el) { el.classList.add('padfocus'); try { el.focus({preventScroll: false}); } catch (_) {} }
}
function navMove(list, cur, dx, dy) {   // navigazione spaziale: il pulsante più vicino nella direzione
  const r = cur.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  let best = null, bs = Infinity;
  for (const el of list) {
    if (el === cur) continue;
    const q = el.getBoundingClientRect(), vx = q.left + q.width / 2 - cx, vy = q.top + q.height / 2 - cy;
    const along = vx * dx + vy * dy; if (along <= 4) continue;
    const sc = along + Math.abs(vx * dy - vy * dx) * 2;
    if (sc < bs) { bs = sc; best = el; }
  }
  if (best) return best;
  const i = list.indexOf(cur) + (dx + dy > 0 ? 1 : -1);   // nessuno in quella direzione: segue l'ordine
  return list[Math.max(0, Math.min(list.length - 1, i))];
}
addEventListener('pointerdown', () => { padActive = false; setPadFocus(null); document.body.classList.remove('padmode'); }, true);
// feedback aptico: vibrazione del telefono e, con il gamepad attivo, rumble del controller (stesso schema on/off in ms)
function buzz(pat) {
  if (navigator.vibrate) try { navigator.vibrate(pat); } catch (_) {}
  if (!padActive || !navigator.getGamepads) return;
  const gp = [...navigator.getGamepads()].find(g => g && g.connected), act = gp && gp.vibrationActuator;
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
function pollPad(dt) {
  const gp = navigator.getGamepads ? [...navigator.getGamepads()].find(g => g && g.connected) : null;
  if (!gp) { pad.x = pad.y = 0; padPrev = []; return; }
  const btn = i => !!(gp.buttons[i] && (gp.buttons[i].pressed || gp.buttons[i].value > 0.5));
  const down = i => btn(i) && !padPrev[i];
  let ax = gp.axes[0] || 0, ay = gp.axes[1] || 0;
  const dpx = (btn(15) ? 1 : 0) - (btn(14) ? 1 : 0), dpy = (btn(13) ? 1 : 0) - (btn(12) ? 1 : 0);
  if (dpx || dpy) { const l = Math.hypot(dpx, dpy); ax = dpx / l; ay = dpy / l; }
  let m = Math.hypot(ax, ay);
  if (m < PAD_DEAD) { ax = ay = 0; m = 0; }
  else { const k = Math.min(1, (m - PAD_DEAD) / (1 - PAD_DEAD)) / m; ax *= k; ay *= k; }
  const any = m > 0 || gp.buttons.some(b => b.pressed);
  if (any && !padActive) { padActive = true; document.body.classList.add('padmode'); if (sid !== null) { sid = null; input.x = input.y = 0; stickEl.classList.remove('on'); } }
  const list = padList();
  if (list.length) {   // menu / schede: niente movimento, si naviga
    pad.x = pad.y = 0;
    if (!list.includes(padFocus)) {   // nuovo contesto: riparte dal pulsante già a fuoco (es. Power-up al ritorno), altrimenti dal primo
      const ae = document.activeElement;
      setPadFocus(padActive ? (list.includes(ae) && ae.id !== 'upgback' ? ae : list[0]) : null);
    }
    if (padActive && !padFocus) setPadFocus(list[0]);
    const dir = m > 0.5 ? (Math.abs(ax) > Math.abs(ay) ? (ax > 0 ? 'r' : 'l') : (ay > 0 ? 'd' : 'u')) : '';
    navT -= dt;
    if (dir && (dir !== navDir || navT <= 0)) {
      navT = dir !== navDir ? 0.35 : 0.15;
      const [dx, dy] = {r: [1, 0], l: [-1, 0], d: [0, 1], u: [0, -1]}[dir];
      setPadFocus(navMove(list, padFocus, dx, dy));
    }
    navDir = dir;
    if ((down(0) || down(9)) && padFocus) padFocus.click();
    if (down(1) && !$('upg').hidden) closeUpgrades();
    const row = padFocus && padFocus.closest('.urow');
    if (btn(2) && row && !heldInfo) showUpgInfo(row.querySelector('.uinfo'));
    else if (!btn(2) && heldInfo) hideUpgInfo();
  } else {
    if (padFocus) setPadFocus(null);
    navDir = '';
    pad.x = ax; pad.y = ay;
    if (state === 'menu' && (down(0) || down(9))) pressAttack();          // durante la salita: salta l'intro
    else if (down(0) || down(5) || down(7)) pressAttack();               // A (o grilletto destro) attacca
    if (state === 'menu' && introT < INTRO_T && (down(0) || down(9))) { introT = INTRO_T; $('menu').classList.add('show'); }
  }
  padPrev = gp.buttons.map(b => b.pressed || b.value > 0.5);
}

// ---------- pulsanti ----------
// installata come app è già a schermo intero: il pulsante non serve
const installed = matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches || navigator.standalone;
if (!document.fullscreenEnabled || installed) $('fs').style.display = 'none';
$('fs').addEventListener('click', async () => {
  try {
    if (!document.fullscreenElement) {
      await document.documentElement.requestFullscreen();
      try { await screen.orientation.lock('landscape'); } catch (_) {}
    } else await document.exitFullscreen();
  } catch (_) { $('fs').textContent = 'Not available'; }
});
document.addEventListener('fullscreenchange', () => {
  $('fs').textContent = document.fullscreenElement ? 'Exit fullscreen' : 'Fullscreen';
});
$('again').addEventListener('click', () => backToMenu());   // backToMenu è definita in game.js (caricato dopo)
$('start').addEventListener('click', startGame);
// finestra potenziamenti (per ora vuota): si apre dal menu, Back torna al menu
