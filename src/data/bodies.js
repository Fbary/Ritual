// Ritual — forma del corpo dei nemici, per gli effetti attaccati al corpo (stati, saette, carbone, blocco di ghiaccio)
// top: sopra la testa (stelline dello stordimento) · flame: altezza della fiammella · frost/frostR: brina (altezza, raggio)
// spark/sparkR: scosse del tuono · chest: dove parte e arriva la saetta · ash: mucchietto di carbone [altezza, raggio] · ice: forma del ghiaccio
// Un archetipo nuovo (es. un boss grande) dichiara la sua forma qui e la indica in data/archetypes.js (body).
export const BODIES = {
  human: {top: 2.75, flame: 1.9, frost: 2.1, frostR: 0.6, spark: 2.1, sparkR: 0.65, chest: 1.3, ash: [2.6, 0.55], ice: 'tall'},
  blob:  {top: 1.35, flame: 0.9, frost: 0.9, frostR: 0.8, spark: 1,   sparkR: 0.85, chest: 0.6, ash: [1.0, 0.8],  ice: 'low'},
};
