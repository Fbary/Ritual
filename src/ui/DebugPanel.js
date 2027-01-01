// Ritual — "Debug" nel menu: si sceglie l'arma e il livello di ogni favor, poi parte una partita normale già con quelli.
// Le righe nascono da data/favors.js (mosse dell'arma scelta e infuse): un favor nuovo compare da solo.
// La scelta resta per la prova dopo, anche riaprendo il gioco.
import {$} from '../core.js';
import {game} from '../core/game.js';
import {WEAPON_CHOICES} from '../data/weapons.js';
import {WEAPON_LEVELS} from '../data/weaponLevels.js';
import {MAX_ELEMENTS} from '../favors/FavorManager.js';
const KEY = 'ritual.debug';
const MOVE = {primary: 'Tap', secondary: 'Hold'};
export class DebugPanel {
  constructor() {
    this.onStart = () => {};
    this.el = $('debug'); this.body = $('debugbody'); this.back = $('debugback'); this.go = $('debugstart'); this.opener = $('debugbtn');
    let saved = null; try { saved = JSON.parse(localStorage.getItem(KEY)); } catch (_) { /* niente di salvato */ }
    this.weapon = WEAPON_CHOICES.some(w => w.id === saved?.weapon) ? saved.weapon : WEAPON_CHOICES[0].id;
    this.levels = {...(saved && saved.levels)};   // id del favor → livello (0 = niente)
    this.opener.addEventListener('click', () => this.open());
    this.back.addEventListener('click', () => this.close());
    this.go.addEventListener('click', () => { this.close(); this.onStart(this.setup()); });
    $('debugreset').addEventListener('click', () => { this.levels = {}; this.changed(); });
    this.body.addEventListener('click', ev => {
      const b = ev.target.closest('button'); if (!b) return;
      if (b.dataset.weapon) this.weapon = b.dataset.weapon; else this.levels[b.dataset.id] = +b.dataset.lv;
      this.changed(b);
    });
  }
  get moves() { return game.favors.all.filter(f => f.weapon === this.weapon); }
  get elements() { return game.favors.all.filter(f => f.element); }
  lv(f) { return Math.min(this.levels[f.id] || 0, f.max); }
  // cosa parte: arma e solo i favor che valgono per lei (i livelli delle altre armi restano segnati nel pannello)
  setup() { return {weapon: this.weapon, levels: Object.fromEntries([...this.moves, ...this.elements].map(f => [f.id, this.lv(f)]))}; }
  changed(b) {
    try { localStorage.setItem(KEY, JSON.stringify({weapon: this.weapon, levels: this.levels})); } catch (_) { /* si gioca lo stesso */ }
    const sel = b && (b.dataset.weapon ? `[data-weapon="${b.dataset.weapon}"]` : `[data-id="${b.dataset.id}"][data-lv="${b.dataset.lv}"]`);
    this.render(); if (sel) this.body.querySelector(sel).focus();
  }
  row(f, name, sub, off) {
    const n = this.lv(f);
    return `<div class="drow${off ? ' off' : ''}"><span class="dname"><b>${name}</b><span>${sub}</span></span><span class="dlv">${
      Array.from({length: f.max + 1}, (_, i) => `<button type="button" data-id="${f.id}" data-lv="${i}" class="${i === n ? 'on' : i && i < n ? 'in' : ''}" aria-label="${f.name} level ${i}"${off ? ' disabled' : ''}>${i}</button>`).join('')}</span></div>`;
  }
  render() {
    const taken = this.elements.filter(f => this.lv(f)).length;
    const weapons = WEAPON_CHOICES.map(w => `<button type="button" class="dweap${w.id === this.weapon ? ' on' : ''}" data-weapon="${w.id}">${w.icon}<b>${w.name}</b></button>`).join('');
    const moves = this.moves.map(f => this.row(f, f.name + ` <i>${MOVE[f.move]}</i>`, this.lv(f) ? WEAPON_LEVELS[f.weapon][f.move].levels[this.lv(f) - 1].name : 'Base')).join('');
    const infuse = this.elements.map(f => {
      const off = !this.lv(f) && taken >= MAX_ELEMENTS;   // come in partita: due elementi al massimo
      return this.row(f, `<span class="dicon">${f.icon}</span>${f.name.replace('Infuse ', '')}`, off ? `Max ${MAX_ELEMENTS} elements` : '', off);
    }).join('');
    this.body.innerHTML = `<section><h3>Weapon</h3><div class="dweaps">${weapons}</div>${moves}</section><section><h3>Infuse</h3>${infuse}</section>`;
  }
  open() { this.render(); this.el.hidden = false; document.body.classList.add('listopen'); this.go.focus(); }
  close() { this.el.hidden = true; document.body.classList.remove('listopen'); this.opener.focus(); }
  isOpen() { return !this.el.hidden; }
  items() { return [...this.body.querySelectorAll('button:not([disabled])'), $('debugreset'), this.back, this.go]; }
}
