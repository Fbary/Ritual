// Test — attrezzi comuni: server locale, browser, apertura del gioco con ?test, partita già pronta
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');   // radice del gioco
const TYPES = {'.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
               '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml'};
const server = http.createServer((req, res) => {
  let f = decodeURIComponent(req.url.split('?')[0]); if (f.endsWith('/')) f += 'index.html';
  const p = path.join(ROOT, f);
  if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, {'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store'});
  fs.createReadStream(p).pipe(res);
});

const sleep = ms => new Promise(r => setTimeout(r, ms));
function assert(c, msg) { if (!c) throw new Error(msg); }

// gamepad finto, comandato dal test con press(i) / __gp.axes
const PAD_MOCK = () => {
  window.__gp = {connected: true, axes: [0, 0, 0, 0], buttons: Array.from({length: 17}, () => ({pressed: false, value: 0})),
    vibrationActuator: {playEffect: (t, o) => { (window.__fx = window.__fx || []).push(o); return Promise.resolve('complete'); }}};
  navigator.getGamepads = () => [window.__gp];
  window.press = async (i, ms = 120) => { __gp.buttons[i].pressed = true; await new Promise(r => setTimeout(r, ms)); __gp.buttons[i].pressed = false; await new Promise(r => setTimeout(r, ms)); };
};

let browser, base;
async function open({pad = false, coins} = {}) {
  const ctx = await browser.newContext({viewport: {width: 900, height: 450}});
  if (pad) await ctx.addInitScript(PAD_MOCK);
  if (coins !== undefined) await ctx.addInitScript(c => localStorage.setItem('ritual.coins', String(c)), coins);
  const pg = await ctx.newPage();
  pg.base = base; pg.errors = [];
  pg.on('pageerror', e => pg.errors.push(e.message));
  pg.on('console', m => { if (m.type() === 'error') pg.errors.push(m.text()); });
  await pg.goto(base + '/index.html?test');
  await pg.waitForFunction(() => window.__T, null, {timeout: 15000});
  pg.T = (fn, arg) => pg.evaluate(fn, arg);
  pg.until = async (fn, arg, timeout = 15000) => {   // in caso di timeout dice quale condizione aspettava
    try { await pg.waitForFunction(fn, arg, {timeout, polling: 50}); } catch (e) { e.message += ' — aspettava: ' + String(fn).slice(0, 160); throw e; }
  };
  return pg;
}
// partita già armata (salta la scelta e la cinematica dell'arma), prima ondata col suo ritardo solito
// calm: ondate in pausa (i test di meccanica spengono e creano nemici a mano: i rinforzi delle ondate non devono entrare in mezzo)
async function play(pg, calm = false) {
  await pg.T(() => __T.startGame()); await pg.until(() => __T.state === 'play');
  await pg.T(calm => { __T.arm('sword'); __T.P.pos.set(0, 0, 0); if (calm) { __T.game.waves.phase = 'pause'; __T.game.waves.t = 1e9; } }, calm);
}   // al centro: i test di meccanica non dipendono dal punto di comparsa
async function start() {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  base = 'http://localhost:' + server.address().port;
  browser = await chromium.launch({args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']});
}
async function stop() { await browser.close(); server.close(); }
module.exports = {ROOT, assert, open, play, sleep, start, stop};
