// Ritual — input di gioco: stick virtuale (touch), tastiera, mouse, gamepad, pulsante di attacco
// Raccoglie i comandi grezzi; cosa fare con l'attacco lo decide chi assegna onAttack (vedi main.js).
import {$, restartAnim} from '../core.js';
import {flareSvg} from '../ui/icons.js';
import {game} from '../core/game.js';
import {HOLD_T} from '../data/tuning/player.js';
import {BUY_T} from '../data/tuning/merchant.js';
const STICK_R = 54;        // raggio dello stick virtuale in px
const PAD_DEAD = 0.2;      // zona morta della levetta del gamepad

export class Input {
  constructor() {
    this.onAttack = slot => {};        // attacco: 'primary' (tocco breve) o 'secondary' (tenuto premuto, o tasto dedicato)
    this.held = null;                  // pressione in corso del tasto di attacco: {src, t, fired}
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
      if (e.code === 'Space' || e.code === 'KeyJ' || e.code === 'Enter') this.pressStart('key');
      if (e.code === 'KeyK') this.onAttack('secondary');
    });
    addEventListener('keyup', e => {
      this.keys[e.code] = false;
      if (e.code === 'Space' || e.code === 'KeyJ' || e.code === 'Enter') this.pressEnd('key');
    });
    addEventListener('pointerup', e => { if (e.pointerType === 'mouse' && e.button === 0) this.pressEnd('mouse'); });
    addEventListener('contextmenu', e => { if (game.state === 'play') e.preventDefault(); });
    // un tocco o un click fanno uscire dalla modalità gamepad
    addEventListener('pointerdown', () => this.setPadMode(false), true);
    // pulsante di attacco a schermo
    const atk = $('atk');
    this.atkEl = atk;
    // parte la mossa secondaria (tenuto, click destro, tasto): la stellina del lampo si accende sul tasto d'attacco
    game.events.on('attackStarted', ({attack: a}) => { if (a.weapon && a.weapon.attacks.secondary === a) this.flareButton(); });
    atk.addEventListener('pointerdown', e => { e.preventDefault(); atk.setPointerCapture?.(e.pointerId); this.pressStart('btn'); atk.classList.add('down'); });
    for (const ev of ['pointerup', 'pointercancel']) atk.addEventListener(ev, () => { atk.classList.remove('down'); this.pressEnd('btn'); });
  }

  // ---------- stick virtuale ----------
  restPos() {
    const l = Math.max(90, innerWidth * 0.14), b = innerHeight - Math.max(100, innerHeight * 0.26);
    this.stickEl.style.transform = `translate(${l}px,${b}px)`;
    this.knobEl.style.transform = '';
  }
  pointerDown(e) {
    if (e.target.closest('button') || game.favors.isOpen || game.pause.isOpen) return;
    if (game.state === 'over') return;                    // dal recap si esce solo con Back
    if (game.state === 'menu') { game.menu.skipIntro(); return; }   // tocco durante la salita: salta l'intro
    if (e.pointerType === 'mouse') {   // mouse: click sinistro = attacco (tap/hold), destro = secondario (movimento da tastiera)
      if (e.button === 0) this.pressStart('mouse'); else if (e.button === 2) this.onAttack('secondary');
      return;
    }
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

  // ---------- tasto di attacco: tocco breve = fendente, tenuto oltre HOLD_T = attacco secondario ----------
  // Il fendente parte al rilascio; il secondario parte appena si supera HOLD_T, senza aspettare il rilascio.
  // Fuori dal gioco (menu, intro) la pressione agisce subito.
  pressStart(src) {
    if (game.pause.isOpen) return;
    if (game.state !== 'play') { this.onAttack('primary'); return; }
    if (this.held) return;
    this.held = {src, t: 0, fired: false, buy: !!game.merchant.buyTarget()};   // vicino a un pilastro del mercante: si compra
  }
  pressEnd(src) {
    const h = this.held;
    if (!h || h.src !== src) return;
    this.held = null;
    if (!h.fired && !h.buy) this.onAttack('primary');
  }
  // stellina sul tasto: creata al bisogno (showWeaponUI riscrive il contenuto del tasto quando cambia l'arma)
  flareButton() {
    let f = this.atkEl.querySelector('.atkflare');
    if (!f) { f = document.createElement('span'); f.className = 'atkflare'; f.innerHTML = flareSvg(''); this.atkEl.appendChild(f); }
    restartAnim(f, 'lit');
  }
  cancelPress() { this.held = null; this.atkEl.classList.remove('down', 'charged'); }
  updateHold(dt) {
    const h = this.held;
    if (!h || h.fired) return;
    if (game.state !== 'play') { this.held = null; return; }
    h.t += dt;
    if (h.buy) {   // acquisto: tenuto per BUY_T (lasciato prima o allontanandosi non succede nulla)
      if (!game.merchant.buyTarget()) { this.held = null; return; }
      if (h.t >= BUY_T - 1e-6) { h.fired = true; game.merchant.buy(); }
      return;
    }
    if (h.t >= HOLD_T) { h.fired = true; this.onAttack('secondary'); this.atkEl.classList.add('charged'); setTimeout(() => this.atkEl.classList.remove('charged'), 160); }
  }

  // ---------- gamepad: stick sinistro / croce per muoversi, A attacca (tenuto: secondario), X / LB secondario; Start pausa; nei menu A conferma, B indietro ----------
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
    this.updateHold(dt);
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
      if (game.state === 'menu' && (down(0) || down(9))) this.onAttack('primary');   // durante la salita: salta l'intro
      else {
        for (const i of [0, 5, 7]) {                                          // A, RB, RT: tap = fendente, tenuto = secondario
          if (down(i)) this.pressStart('pad' + i);
          else if (!btn(i) && this.padPrev[i]) this.pressEnd('pad' + i);
        }
        if (down(2) || down(4)) this.onAttack('secondary');                        // X, LB: secondario diretto
        if (down(9)) game.pause.open();                                            // Start: pausa
      }
      if (game.state === 'menu' && (down(0) || down(9))) game.menu.skipIntro();
    }
    this.padPrev = gp.buttons.map(b => b.pressed || b.value > 0.5);
  }
}
