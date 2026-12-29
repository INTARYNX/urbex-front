// Donnees d'essai de l'extension boxplot.
const base = {
  nord: [12, 15, 18, 21, 24, 27, 31, 35, 48],
  sud: [8, 11, 13, 16, 19, 22, 26, 29, 33],
  est: [40, 44, 47, 50, 52, 55, 58, 61, 64, 95],
  ouest: [20, 22, 24, 26, 28, 30, 32, 34],
};
const rows = [];
Object.entries(base).forEach(([region, vals]) => vals.forEach((v) => rows.push({ region, latence: String(v) })));

export default [
  {
    label: 'boites a moustaches par region',
    fields: ['region', 'latence'],
    rows,
    options: { unit: 'ms', points: 'outliers' },
    clicks: true,
    expect: /nord/,
  },
  {
    label: 'sombre, tous les points, occuper la hauteur',
    fields: ['region', 'latence'],
    rows,
    options: { unit: 'ms', points: 'all', color: '3', fill: '1' },
    dark: true,
  },
  {
    label: 'une observation et libelle tres long',
    fields: ['service', 'duree'],
    rows: [{ service: 'un service au nom vraiment tres long pour verifier la rotation des etiquettes de categorie', duree: '42' }],
    options: { unit: 's', points: 'none' },
  },
];
