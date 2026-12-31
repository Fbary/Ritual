// Ritual — profilo salvato tra una partita e l'altra (memoria del browser per questo sito, chiave "ritual.profile").
//   {v, requests: {id: {n, done}}, champions: {id: volte sconfitto}, stats: {runs, kills, time, bestWave, bestLevel}}
// Chi cambia profile chiama touch(); la scrittura avviene con flush(): a fine partita, quando si sblocca qualcosa e quando la
// pagina va in secondo piano o si chiude (sul telefono l'app può essere chiusa senza preavviso), mai a ogni uccisione.
// Se cambia la forma dei dati: si alza VERSION e si aggiunge a MIGRATIONS la funzione che porta dalla versione prima a quella dopo.
const KEY = 'ritual.profile';
export const VERSION = 1;
const MIGRATIONS = [];   // MIGRATIONS[v - 1](dati alla versione v) → dati alla versione v + 1
const EMPTY = () => ({v: VERSION, requests: {}, champions: {}, stats: {runs: 0, kills: 0, time: 0, bestWave: 0, bestLevel: 0}});
const isObj = o => !!o && typeof o === 'object' && !Array.isArray(o);
// testo salvato → {profile, state}: 'ok' · 'new' (niente di salvato) · 'broken' (illeggibile: si riparte da capo, il testo si mette da parte)
// · 'future' (scritto da una versione più nuova del gioco, es. pagina vecchia in cache: si legge ma non si riscrive)
export function readProfile(text, version = VERSION, migrations = MIGRATIONS) {
  if (text == null) return {profile: EMPTY(), state: 'new'};
  try {
    let p = JSON.parse(text);
    if (!isObj(p) || !(p.v >= 1)) throw new Error('profilo senza versione');
    for (; p.v < version; p.v++) { const v = p.v; p = migrations[v - 1](p); p.v = v; }
    const e = EMPTY(), part = k => ({...e[k], ...(isObj(p[k]) ? p[k] : {})});
    return {profile: {...p, requests: part('requests'), champions: part('champions'), stats: part('stats')}, state: p.v > version ? 'future' : 'ok'};
  } catch (_) { return {profile: EMPTY(), state: 'broken'}; }
}
const store = {   // senza memoria disponibile (navigazione privata, spazio finito) si gioca lo stesso, senza salvare
  get(k) { try { return localStorage.getItem(k); } catch (_) { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); return true; } catch (_) { return false; } },
  drop(k) { try { localStorage.removeItem(k); } catch (_) {} },
};
const text = store.get(KEY), loaded = readProfile(text);
if (loaded.state === 'broken') store.set(KEY + '.broken', text);
export const profile = loaded.profile;
let dirty = false;
export function touch() { dirty = true; }
export function flush() {
  if (!dirty || loaded.state === 'future') return;
  if (store.set(KEY, JSON.stringify(profile))) dirty = false;
}
addEventListener('pagehide', flush);
document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
for (const k of ['ritual.coins', 'ritual.upgrades']) store.drop(k);   // salvataggi di prima (coin e power-up valgono solo dentro la partita)
// chiede al browser di non cancellare i dati quando libera spazio (dove supportato)
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
