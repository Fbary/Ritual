# Ritual

Prototipo mobile: arena circolare in cima a un pilastro altissimo, ondate di nemici, si gioca in orizzontale.

- `index.html` — tutto il gioco (Three.js r128, in `vendor/`)
- `manifest.webmanifest`, `sw.js`, `icons/` — web app installabile, a schermo intero e giocabile offline

## Provarlo in locale

```
python3 -m http.server 8000
```
e apri http://localhost:8000

## Pubblicazione

GitHub Pages dal branch `main`, cartella root.
Sito: https://fbary.github.io/Ritual/

Ogni push su `main` aggiorna il sito;
il service worker carica sempre la pagina dalla rete, quindi l'app installata riceve la nuova versione al riavvio.
