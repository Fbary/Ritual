// Ritual — finestra dei power-up permanenti: livelli, costi, acquisto, info tenendo premuto "i"
import {$, restartAnim} from '../core.js';
import {game} from '../core/game.js';
export class UpgradesPanel {
  constructor() {
    this.el = $('upg'); this.list = $('upglist'); this.bubble = $('ububble');
    this.held = null;        // tasto "i" tenuto premuto (la bubble resta visibile solo intanto)
    const L = this.list;
    L.addEventListener('click', ev => {
      const row = ev.target.closest('.urow'), b = ev.target.closest('.ubuy');
      if (row && b) this.buy(row.dataset.id, b);
    });
    L.addEventListener('pointerdown', ev => {
      const b = ev.target.closest('.uinfo'); if (!b) return;
      ev.preventDefault();
      try { b.setPointerCapture(ev.pointerId); } catch (_) {}
      this.showInfo(b);
    });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) L.addEventListener(t, () => { if (this.held) this.hideInfo(); });
    L.addEventListener('contextmenu', ev => { if (ev.target.closest('.uinfo')) ev.preventDefault(); });
    L.addEventListener('keydown', ev => { const b = ev.target.closest('.uinfo'); if (b && (ev.key === ' ' || ev.key === 'Enter') && !ev.repeat) { ev.preventDefault(); this.showInfo(b); } });
    L.addEventListener('keyup', ev => { if (this.held && (ev.key === ' ' || ev.key === 'Enter')) this.hideInfo(); });
    $('upgback').addEventListener('click', () => this.close());
  }
  render(fresh) {
    $('upgcoinsN').textContent = game.coins;
    const ups = game.upgrades;
    this.list.innerHTML = ups.list.map(u => {
      const lv = ups.level(u.id), maxed = lv >= u.max, cost = maxed ? 0 : u.costs[lv];
      const pips = Array.from({length: u.max}, (_, i) => `<span class="pip${i < lv ? ' on' : ''}${fresh === u.id && i === lv - 1 ? ' new' : ''}"></span>`).join('');
      return `<div class="urow" data-id="${u.id}">
      <div class="uname">${u.icon || ''}<span>${u.name}</span><button class="uinfo" type="button" aria-label="Info ${u.name} (hold)">i</button></div>
      <div class="upips" aria-label="Level ${lv} of ${u.max}">${pips}<span class="ulv">${lv}/${u.max}</span></div>
      <div class="ucost${maxed ? ' max' : game.coins < cost ? ' poor' : ''}">${maxed ? 'MAX' : `<span class="ci"></span>${cost}`}</div>
      <button class="ubuy" type="button" aria-label="Upgrade ${u.name}"${maxed ? ' disabled' : ''}>+</button>
    </div>`;
    }).join('');
  }
  buy(id, btn) {
    const r = game.upgrades.buy(id);
    if (r === 'poor') restartAnim(btn, 'nope');
    else if (r === 'ok') this.render(id);
  }
  showInfo(btn) {
    const u = game.upgrades.get(btn.closest('.urow').dataset.id), lv = game.upgrades.level(u.id), bb = this.bubble;
    $('ubtitle').textContent = u.name; $('ubdesc').textContent = u.desc;
    $('ubstat').textContent = u.stat(lv) + (lv < u.max ? ` → ${u.stat(lv + 1).split(': ')[1]} at next level` : ' (max)');
    bb.hidden = false; btn.classList.add('held'); this.held = btn;
    // sopra il tasto se c'è spazio, altrimenti sotto; freccia puntata sul tasto
    const r = btn.getBoundingClientRect(), w = bb.offsetWidth, h = bb.offsetHeight;
    const left = Math.max(12, Math.min(innerWidth - w - 12, r.left + r.width / 2 - 24));
    const below = r.top - h - 12 < 8;
    bb.classList.toggle('below', below);
    bb.style.left = left + 'px'; bb.style.top = (below ? r.bottom + 12 : r.top - h - 12) + 'px';
    bb.style.setProperty('--ax', (r.left + r.width / 2 - left - 6) + 'px');
  }
  hideInfo() {
    this.bubble.hidden = true;
    if (this.held) this.held.classList.remove('held');
    this.held = null;
  }
  open() {
    this.render();
    this.el.hidden = false; document.body.classList.add('upgopen');
    $('upgback').focus();
  }
  close() {
    this.hideInfo();
    this.el.hidden = true; document.body.classList.remove('upgopen');
    $('upgbtn').focus();
  }
  isOpen() { return !this.el.hidden; }
}
