// Donnees d'essai de l'extension slope.
const rows = [
  ['nord', 42, 51],
  ['sud', 38, 29],
  ['est', 27, 27],
  ['ouest', 61, 74],
  ['centre', 19, 33],
].map(([site, t1, t2]) => ({ site, t1: String(t1), t2: String(t2) }));

export default [
  {
    label: 'pente avant apres',
    fields: ['site', 't1', 't2'],
    rows,
    options: { unit: '%', sort: 'none' },
    clicks: true,
    expect: /centre/,
  },
  {
    label: 'sombre, tri par valeur A et hauteur fixee',
    fields: ['site', 't1', 't2'],
    rows,
    options: { unit: '%', sort: 'a', fill: '1' },
    dark: true,
  },
  {
    label: 'une seule ligne, libelle tres long',
    fields: ['site', 't1', 't2'],
    rows: [{ site: 'un site au libelle vraiment tres long pour verifier la troncature des etiquettes', t1: '10', t2: '90' }],
    options: { unit: '%' },
  },
];
