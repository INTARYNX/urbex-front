// Donnees d'essai de l'extension violin.
// Distributions deterministes : une bosse par region, quelques valeurs extremes.
const rows = [];
const profiles = [
  ['nord', 42, 9, 14],
  ['sud', 30, 6, 13],
  ['est', 64, 12, 16],
  ['ouest', 36, 5, 12],
  ['centre', 50, 8, 15],
];
profiles.forEach(([region, center, spread, count], gi) => {
  for (let i = 0; i < count; i++) {
    const wave = Math.sin((i + 1) * 1.9 + gi * 0.7) + 0.6 * Math.cos(i * 1.3 + gi);
    const v = center + spread * wave + (i % 4) * 1.5;
    rows.push({ region, latence: String(Math.round(v * 10) / 10) });
  }
});
rows.push({ region: 'nord', latence: '118' });
rows.push({ region: 'est', latence: '5' }, { region: 'est', latence: '132' });
rows.push({ region: 'sud', latence: '72' });

export default [
  {
    label: 'densites par region, extremes en points, filtre sur la categorie',
    fields: ['region', 'latence'],
    rows,
    options: { unit: 'ms', points: 'outliers', set: 'region' },
    tokens: { region: 'nord' },
    clicks: true,
    expect: /nord/,
  },
  {
    label: 'sombre, tous les points, largeur de noyau imposee, occuper la hauteur',
    fields: ['region', 'latence'],
    rows,
    options: { unit: 'ms', points: 'all', bandwidth: '6', color: '3', fill: '1' },
    dark: true,
  },
  {
    label: 'une observation et libelle tres long',
    fields: ['service', 'duree'],
    rows: [{ service: 'un service au nom vraiment tres long pour verifier la rotation des etiquettes de categorie', duree: '42' }],
    options: { unit: 's', points: 'none' },
  },
];
