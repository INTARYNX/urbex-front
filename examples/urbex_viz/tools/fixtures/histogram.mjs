// Donnees d'essai de l'extension histogram.
const vals = [];
for (let i = 0; i < 80; i += 1) {
  const v = 40 + 18 * Math.sin(i * 1.7) + 12 * Math.cos(i * 0.6) + (i % 7) * 3;
  vals.push(Math.round(v * 10) / 10);
}
const rows = vals.map((v, i) => ({ service: i % 2 ? 'api' : 'web', duree: String(v) }));

export default [
  {
    label: 'histogramme des durees',
    fields: ['service', 'duree'],
    rows,
    options: { unit: 'ms', bins: '10' },
    clicks: true,
    expect: /mediane/,
  },
  {
    label: 'sombre, sans statistiques, occuper la hauteur',
    fields: ['service', 'duree'],
    rows,
    options: { unit: 'ms', stats: '0', fill: '1' },
    dark: true,
  },
  {
    label: 'une seule valeur et champ au nom tres long',
    fields: ['la temperature moyenne mesuree sur le site'],
    rows: [{ 'la temperature moyenne mesuree sur le site': '42.5' }],
    options: { unit: 'degres' },
  },
];
