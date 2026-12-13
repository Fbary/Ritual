// Ritual — contenuti (per ora segnaposto) delle schermate del menu:
// God's Champions (i vecchi campioni del dio da sconfiggere: nome, indizio per evocarlo, sconfitto sì/no)
// God's Requests (achievement: nome, descrizione, sbloccato sì/no)
// silhouette anonima a mezzo busto e lucchetto chiuso, in stile icone piatte
export const BUST_SVG = '<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="11" r="6" fill="#5d6a74"/><path d="M4 31C4 23 9.5 19 16 19S28 23 28 31Z" fill="#5d6a74"/></svg>';
export const LOCK_SVG = '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M10 14V10A6 6 0 0 1 22 10V14" fill="none" stroke="#5d6a74" stroke-width="3.5"/><rect x="6" y="14" width="20" height="15" rx="3" fill="#5d6a74"/><rect x="14.5" y="19" width="3" height="5" rx="1.5" fill="#f6f1e9"/></svg>';

export const CHAMPIONS = Array.from({length: 8}, (_, i) => ({id: 'boss' + (i + 1), name: 'Boss ' + (i + 1), hint: '???', defeated: false}));
export const REQUESTS = Array.from({length: 20}, (_, i) => ({id: 'ach' + (i + 1), name: 'Achievement ' + (i + 1), desc: '???', done: false}));
