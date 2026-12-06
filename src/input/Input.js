// Ritual — input di gioco: stick virtuale (touch), tastiera, mouse, gamepad, pulsante di attacco
// Raccoglie i comandi grezzi; cosa fare con l'attacco lo decide chi assegna onAttack (vedi main.js).
import {$} from '../core.js';
import {game} from '../core/game.js';
const STICK_R = 54;        // raggio dello stick virtuale in px
const PAD_DEAD = 0.2;      // zona morta della levetta del gamepad

export class Input {
  constructor() {
    this.onAttack = () => {};          // attacco premuto (tocco, click, tasto, A)
    this.stickEl = $('stick'); this.knobEl = $('knob');
    this.touch = {x: 0, y: 0};         // stick virtuale
    this.pad = {x: 0, y: 0};           // levetta / croce del gamepad (zero nei menu)
    this.keys = {};
    this.sid = null; this.sx = 0; this.sy = 0;   // dito che guida lo stick e punto in cui è stato appoggiato
    this.padActive = false; this.padPrev = [];
    this._mv = {x: 0, z: 0};

    this.restPos();
    addEventListener('resize', () => { if (this.sid === null) this.restPos(); });
    addEventListener('pointerdown', e => this.pointerDown(e));
    addEventListener('pointermove', e => this.pointerMove(e));
    const end = e => { if (e.pointerId === this.sid) this.releaseStick(); };
    addEventListener('pointerup', end);
    addEventListener('pointercancel', end);
    addEventListener('keydown', e => {
      this.keys[e.code] = true;
      if (e.repeat) return;
      if (e.code === 'Space' || e.code === 'KeyJ' || e.code === 'Enter') this.onAttack();
    });
    addEventListener('keyup', e => { this.keys[e.code] = false; });
    // un tocco o un click fanno uscire dalla modalità gamepad
    addEventListener('pointerdown', () => this.setPadMode(false), true);
    // pulsante di attacco a schermo
    const atk = $('atk');
    atk.addEventListener('pointerdown', e => { e.preventDefault(); this.onAttack(); atk.classList.add('down'); });
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) atk.addEventListener(ev, () => atk.classList.remove('down'));
  }

  // ---------- stick virtuale ----------
  restPos() {
    const l = Math.max(90, innerWidth * 0.14), b = innerHeight - Math.max(100, innerHeight * 0.26);
    this.stickEl.style.transform = `translate(${l}px,${b}px)`;
    this.knobEl.style.transform = '';
  }
  pointerDown(e) {
    if (e.target.closest('button') || game.favors.isOpen) return;
    if (game.state === 'over') return;                    // dal recap si esce solo con Back
    if (game.state === 'menu') { game.menu.skipIntro(); return; }   // tocco durante la salita: salta l'intro
    if (e.pointerType === 'mouse') { if (e.button === 0) this.onAttack(); return; }   // mouse: click sinistro = attacco (movimento da tastiera)
    if (this.sid !== null || e.clientX > innerWidth * 0.5) return;
    this.sid = e.pointerId; this.sx = e.clientX; this.sy = e.clientY;
    this.stickEl.style.transform = `translate(${this.sx}px,${this.sy}px)`;
    this.stickEl.classList.add('on');
    $('hint').style.opacity = 0;
  }
  pointerMove(e) {
    if (e.pointerId !== this.sid) return;
    let dx = e.clientX - this.sx, dy = e.clientY - this.sy;
    const d = Math.hypot(dx, dy);
    if (d > STICK_R) { dx *= STICK_R / d; dy *= STICK_R / d; }
    this.knobEl.style.transform = `translate(${dx}px,${dy}px)`;
    let m = Math.min(d, STICK_R) / STICK_R;
    m = m < 0.12 ? 0 : (m - 0.12) / 0.88;
    const a = Math.atan2(dy, dx);
    this.touch.x = Math.cos(a) * m; this.touch.y = Math.sin(a) * m;
  }
  // lascia lo stick (dito sollevato, scheda aperta, passaggio al gamepad)
  releaseStick(rest = true) {
    this.sid = null; this.touch.x = this.touch.y = 0;
    this.stickEl.classList.remove('on');
    if (rest) this.restPos();
  }

  // direzione di movimento: stick o gamepad (il più deflesso), la tastiera ha la precedenza
  move() {
    const t = this.touch, p = this.pad, k = this.keys, mv = this._mv;
    mv.x = t.x; mv.z = t.y;
    if (Math.hypot(p.x, p.y) > Math.hypot(mv.x, mv.z)) { mv.x = p.x; mv.z = p.y; }
    const kx = (k.KeyD || k.ArrowRight ? 1 : 0) - (k.KeyA || k.ArrowLeft ? 1 : 0);
    const kz = (k.KeyS || k.ArrowDown ? 1 : 0) - (k.KeyW || k.ArrowUp ? 1 : 0);
    if (kx || kz) { const l = Math.hypot(kx, kz); mv.x = kx / l; mv.z = kz / l; }
    return mv;
  }

  // ---------- gamepad: stick sinistro / croce per muoversi, A attacca; nei menu A conferma, B indietro, X (tenuto) info ----------
  setPadMode(on) {
    if (on) {
      this.padActive = true; document.body.classList.add('padmode');   // il virtual stick si nasconde
      if (this.sid !== null) this.releaseStick(false);
    } else {
      this.padActive = false; game.nav.setFocus(null); document.body.classList.remove('padmode');
    }
  }
  gamepad() { return navigator.getGamepads ? [...navigator.getGamepads()].find(g => g && g.connected) : null; }
  poll(dt) {
    const gp = this.gamepad();
    if (!gp) { this.pad.x = this.pad.y = 0; this.padPrev = []; return; }
    const btn = i => !!(gp.buttons[i] && (gp.buttons[i].pressed || gp.buttons[i].value > 0.5));
    const down = i => btn(i) && !this.padPrev[i];
    let ax = gp.axes[0] || 0, ay = gp.axes[1] || 0;
    const dpx = (btn(15) ? 1 : 0) - (btn(14) ? 1 : 0), dpy = (btn(13) ? 1 : 0) - (btn(12) ? 1 : 0);
    if (dpx || dpy) { const l = Math.hypot(dpx, dpy); ax = dpx / l; ay = dpy / l; }
    let m = Math.hypot(ax, ay);
    if (m < PAD_DEAD) { ax = ay = 0; m = 0; }
    else { const k = Math.min(1, (m - PAD_DEAD) / (1 - PAD_DEAD)) / m; ax *= k; ay *= k; }
    const any = m > 0 || gp.buttons.some(b => b.pressed);
    if (any && !this.padActive) this.setPadMode(true);
    const list = game.nav.list();
    if (list.length) {   // menu / schede: niente movimento, si naviga
      this.pad.x = this.pad.y = 0;
      game.nav.update(list, {btn, down, ax, ay, m, active: this.padActive}, dt);
    } else {
      game.nav.idle();
      this.pad.x = ax; this.pad.y = ay;
      if (game.state === 'menu' && (down(0) || down(9))) this.onAttack();          // durante la salita: salta l'intro
      else if (down(0) || down(5) || down(7)) this.onAttack();               // A (o grilletto destro) attacca
      if (game.state === 'menu' && (down(0) || down(9))) game.menu.skipIntro();
    }
    this.padPrev = gp.buttons.map(b => b.pressed || b.value > 0.5);
  }
}
