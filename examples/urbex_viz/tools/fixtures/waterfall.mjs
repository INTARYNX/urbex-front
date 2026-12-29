// Donnees d'essai de l'extension waterfall.
const mainRows = [
  { etape: 'Budget initial', variation: '120', est_total: '' },
  { etape: 'Ventes directes', variation: '45', est_total: '' },
  { etape: 'Retours clients', variation: '-20', est_total: '' },
  { etape: 'Charges fixes', variation: '-30', est_total: '' },
  { etape: 'Ajustements', variation: '-5', est_total: '' },
  { etape: 'Total', variation: '110', est_total: '1' },
];
const darkRows = [
  { etape: 'Solde de depart', delta: '200' },
  { etape: 'Entrees', delta: '80' },
  { etape: 'Sorties', delta: '-55' },
  { etape: 'Frais', delta: '-15' },
  { etape: 'Solde final', delta: '210' },
];
export default [
  {
    label: 'cascade avec champ de total',
    fields: ['etape', 'variation', 'est_total'],
    rows: mainRows,
    options: { unit: 'kEUR', total: 'est_total' },
    clicks: true,
    expect: /Total/,
  },
  {
    label: 'theme sombre, derniere ligne en total',
    fields: ['etape', 'delta'],
    rows: darkRows,
    options: { unit: 'kEUR', total: 'last', fill: '1' },
    dark: true,
    expect: /Solde final/,
  },
  {
    label: 'une seule ligne, libelle tres long',
    fields: ['operation', 'montant'],
    rows: [{
      operation: 'une operation comptable avec un libelle vraiment tres long qui doit etre tronque sur l\'axe',
      montant: '-480',
    }],
    options: { unit: 'EUR' },
    expect: /operation comptable/,
  },
];
