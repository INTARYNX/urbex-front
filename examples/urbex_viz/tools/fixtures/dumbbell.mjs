// Donnees d'essai de l'extension dumbbell.
const rows = [
  ['api-gateway', 182, 149],
  ['auth', 96, 121],
  ['billing', 240, 88],
  ['recherche', 310, 265],
  ['notifications', 76, 92],
  ['stockage', 54, 41],
].map(([service, avant, apres]) => ({ service, avant: String(avant), apres: String(apres) }));

export default [
  {
    label: 'comparaison avant apres',
    fields: ['service', 'avant', 'apres'],
    rows,
    options: { unit: 'ms', sort: 'gap' },
    clicks: true,
    expect: /api-gateway/,
  },
  {
    label: 'sombre, tri par valeur A',
    fields: ['service', 'avant', 'apres'],
    rows,
    options: { unit: 'ms', sort: 'a', fill: '1' },
    dark: true,
  },
  {
    label: 'libelle tres long et une seule ligne',
    fields: ['service', 'avant', 'apres'],
    rows: [{ service: 'un service au nom vraiment tres long qui depasse largement la place disponible dans la colonne', avant: '1234567', apres: '987654' }],
    options: { unit: 'evenements', sort: 'none' },
  },
];
