// Ritual — salvataggio locale
// Memoria del browser per questo sito; le chiavi hanno il prefisso "ritual.".
export const SAVE = {
  get(k, def) { try { const v = localStorage.getItem('ritual.' + k); return v === null ? def : JSON.parse(v); } catch (_) { return def; } },
  set(k, v) { try { localStorage.setItem('ritual.' + k, JSON.stringify(v)); } catch (_) {} },
};
// chiede al browser di non cancellare i dati quando libera spazio (dove supportato)
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
