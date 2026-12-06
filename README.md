# Ritual

Prototipo mobile: arena circolare in cima a un pilastro altissimo, ondate di nemici, si gioca in orizzontale.

- `index.html` — markup della pagina; carica `css/style.css` e gli script di `src/` in ordine
- `src/` — il gioco, diviso per sistema (Three.js r128 in `vendor/`). Per ora sono script classici che condividono
  lo scope globale: l'ordine dei `<script>` in `index.html` conta. Il refactoring in moduli e classi è in corso.
  - `src/core/game.js` — registro `game`: i sistemi creati in `main.js` (`game.input`, `game.hud`, `game.menu`, ...)
  - `src/input/` — `Input` (stick virtuale, tastiera, mouse, gamepad), `GamepadNav` (menu col pad), `Haptics` (vibrazione e rumble)
  - `src/ui/` — `Hud`, `MenuScreen`, `UpgradesPanel`, `FavorPanel`, `GameOverScreen`, `ScreenFx`, icone pixel-art
  - `src/entities/` — `Entity` (base di tutti i personaggi), `Player`, modelli a cubi; `enemies/`: `Enemy` e un file per
    archetipo (`Fighter`, `Archer`, `Knight`, `Slime`) che ridefinisce IA, stile di morte e parate
  - `src/data/` — `tuning.js` (parametri di combattimento) e `archetypes.js` (vita, carica del teschio, coin per archetipo)
  - `src/combat/` — `Hit` e `resolveHit` (ogni colpo passa da qui: immune → parato → subito), `Stats` (statistiche con
    modificatori), `status/`: stati temporanei (`Frozen`, `Wrath`) con durata, flag e effetti visivi
- `tests/run.js` — test di regressione automatici (`node tests/run.js`, oppure `node tests/run.js favor` per filtrare)
- `manifest.webmanifest`, `sw.js`, `icons/` — web app installabile, a schermo intero e giocabile offline

## Provarlo in locale

```
python3 -m http.server 8000
```
e apri http://localhost:8000 (aprire il file con doppio clic non basta: serve un server locale).
Aggiungendo `?test` all'indirizzo si attiva l'accesso di debug usato dai test (`window.__T`).

## Pubblicazione

GitHub Pages dal branch `main`, cartella root.
Sito: https://fbary.github.io/Ritual/

Ogni push su `main` aggiorna il sito;
il service worker carica sempre la pagina dalla rete, quindi l'app installata riceve la nuova versione al riavvio.
