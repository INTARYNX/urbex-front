// Donnees d'essai de l'extension calendar.
const year = [];
for (let i = 0; i < 366; i++) {
  const d = new Date(Date.UTC(2024, 0, 1 + i));
  year.push({ _time: d.toISOString(), count: String(Math.round(20 + 180 * Math.abs(Math.sin(i / 9)) * (1 - i / 500))) });
}
const sparse = [];
for (let i = 0; i < 26; i++) {
  const d = new Date(Date.UTC(2024, 10, 1 + i * 13, 9, 30));
  sparse.push({ _time: d.toISOString(), erreurs: String(3 + ((i * 17) % 40)) });
}

export default [
  {
    label: 'annee complete, valeurs',
    fields: ['_time', 'count'],
    rows: year,
    options: { unit: 'visites', color: '1', values: '1' },
    clicks: true,
    expect: /2024/,
  },
  {
    label: 'sombre, dimanche en premier, creneaux epars',
    fields: ['_time', 'erreurs'],
    rows: sparse,
    options: { unit: 'erreurs', color: '4', firstDay: '0', values: '0' },
    dark: true,
    expect: /erreurs/,
  },
  {
    label: 'une seule ligne, libelles tres longs',
    fields: ['hote', 'quand', 'total'],
    rows: [{ hote: 'serveur-au-nom-vraiment-tres-long-qui-depasse', quand: '2025-06-15T10:30:00Z', total: '42' }],
    options: { values: '1', color: '2' },
    expect: /42/,
  },
];