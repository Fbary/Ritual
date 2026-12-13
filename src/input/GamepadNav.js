// Ritual — navigazione dei menu con il gamepad: pulsante a fuoco, spostamento spaziale, conferma / indietro / info
import {$} from '../core.js';
import {game} from '../core/game.js';
export class GamepadNav {
  constructor() { this.focus = null; this.t = 0; this.dir = ''; }
  // pulsanti navigabili nel contesto attuale
  list() {
    if (game.favors.isOpen) return [...document.querySelectorAll('#favcards .fcard:not([disabled])')];
    if (game.upgradesPanel.isOpen()) return [...document.querySelectorAll('#upglist .ubuy, #upgback')];
    for (const lp of [game.champions, game.requests]) if (lp.isOpen()) return lp.items();
    if (game.state === 'menu' && game.menu.isShown()) return [$('start'), $('champbtn'), $('reqbtn'), $('upgbtn'), $('exit')].filter(b => b.offsetParent);
    if (game.state === 'over' && game.gameOver.isShown()) return [$('again')];
    return [];
  }
  setFocus(el) {
    if (this.focus === el) return;
    if (this.focus) this.focus.classList.remove('padfocus');
    if (game.upgradesPanel.held) game.upgradesPanel.hideInfo();
    this.focus = el;
    if (el) { el.classList.add('padfocus'); try { el.focus({preventScroll: false}); } catch (_) {} }
  }
  // navigazione spaziale: il pulsante più vicino nella direzione
  move(list, cur, dx, dy) {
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
  // un frame con un menu aperto; c: stato del gamepad (btn, down, ax, ay, m, active)
  update(list, c, dt) {
    if (!list.includes(this.focus)) {   // nuovo contesto: riparte dal pulsante già a fuoco (es. Power-up al ritorno), altrimenti dal primo
      const ae = document.activeElement;
      this.setFocus(c.active ? (list.includes(ae) && ae.id !== 'upgback' && !ae.classList.contains('lback') ? ae : list[0]) : null);
    }
    if (c.active && !this.focus) this.setFocus(list[0]);
    const {ax, ay} = c;
    const dir = c.m > 0.5 ? (Math.abs(ax) > Math.abs(ay) ? (ax > 0 ? 'r' : 'l') : (ay > 0 ? 'd' : 'u')) : '';
    this.t -= dt;
    if (dir && (dir !== this.dir || this.t <= 0)) {
      this.t = dir !== this.dir ? 0.35 : 0.15;
      const [dx, dy] = {r: [1, 0], l: [-1, 0], d: [0, 1], u: [0, -1]}[dir];
      this.setFocus(this.move(list, this.focus, dx, dy));
    }
    this.dir = dir;
    if ((c.down(0) || c.down(9)) && this.focus) this.focus.click();
    const up = game.upgradesPanel;
    if (c.down(1) && up.isOpen()) up.close();
    for (const lp of [game.champions, game.requests]) if (c.down(1) && lp.isOpen()) lp.close();
    const row = this.focus && this.focus.closest('.urow');
    if (c.btn(2) && row && !up.held) up.showInfo(row.querySelector('.uinfo'));
    else if (!c.btn(2) && up.held) up.hideInfo();
  }
  // nessun menu aperto: si gioca
  idle() {
    if (this.focus) this.setFocus(null);
    this.dir = '';
  }
}
