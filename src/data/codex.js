// Ritual — contenuti (per ora segnaposto) delle schermate del menu. Quanto si è fatto sta nel profilo salvato (core/save.js),
// lo tiene progression/Progress.js; qui solo le regole. Gli id finiscono nel salvataggio: una volta pubblicati non si cambiano.
//
// God's Champions (i vecchi campioni del dio): {id, name, hint, boss}
//   boss: archetipo da sconfiggere (data/archetypes.js, con boss: true)
//
// God's Requests (achievement): {id, name, desc, on, goal, when, value, best, perRun, reset}
//   on: evento che si conta, o più d'uno (core/events.js) · goal: quanto serve
//   when(dati, run): conta solo se è vero · dati: quelli dell'evento, run: la partita fin qui (game.js runStats)
//   value(dati, run): quanto vale (1) · best: conta il valore migliore invece della somma
//   perRun: tutto in una partita · reset: evento (o eventi) che azzera il conto
//   senza on è un segnaposto. Esempi:
//   20 nemici giù dall'arena con il giro del martello
//     {on: 'enemyFell', goal: 20, when: ({by}) => by && by.weapon === 'hammer' && by.move === 'secondary'}
//   ondata 15 con la lancia
//     {on: 'waveStart', goal: 15, best: true, value: d => d.wave, when: (d, run) => run.weapon === 'spear'}
//   10 uccisioni di fila senza farsi colpire, in una partita
//     {on: 'enemyKilled', goal: 10, perRun: true, reset: 'playerDamaged'}
// silhouette anonima a mezzo busto e lucchetto chiuso, in stile icone piatte
export const BUST_SVG = '<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="11" r="6" fill="#5d6a74"/><path d="M4 31C4 23 9.5 19 16 19S28 23 28 31Z" fill="#5d6a74"/></svg>';
export const LOCK_SVG = '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M10 14V10A6 6 0 0 1 22 10V14" fill="none" stroke="#5d6a74" stroke-width="3.5"/><rect x="6" y="14" width="20" height="15" rx="3" fill="#5d6a74"/><rect x="14.5" y="19" width="3" height="5" rx="1.5" fill="#f6f1e9"/></svg>';

export const CHAMPIONS = Array.from({length: 8}, (_, i) => ({id: 'boss' + (i + 1), name: 'Boss ' + (i + 1), hint: '???'}));
export const REQUESTS = Array.from({length: 20}, (_, i) => ({id: 'ach' + (i + 1), name: 'Achievement ' + (i + 1), desc: '???'}));
