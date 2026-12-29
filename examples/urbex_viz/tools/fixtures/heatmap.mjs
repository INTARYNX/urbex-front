// Donnees d'essai de l'extension heatmap.
const hosts = ['web-01', 'web-02', 'web-03', 'app-01'];
const hours = Array.from({ length: 12 }, (_, h) => `${String(h).padStart(2, '0')}h`);
const rows = [];
hosts.forEach((host, i) => hours.forEach((hour, j) => rows.push({ host, hour, count: String(Math.round(10 + 40 * Math.abs(Math.sin(i + j / 2)) + i * j)) })));

export default [
  {
    label: 'matrice hote par heure',
    fields: ['host', 'hour', 'count'],
    rows,
    options: { unit: 'evenements', values: '1' },
    clicks: true,
    expect: /web-01/,
  },
  {
    label: 'matrice sombre, sans valeurs',
    fields: ['host', 'hour', 'count'],
    rows,
    options: { color: '3', values: '0', scale: 'log' },
    dark: true,
  },
  {
    label: 'libelles tres longs',
    fields: ['serveur', 'code', 'total'],
    rows: [{ serveur: 'un nom de serveur vraiment tres long qui depasse la place disponible', code: '500', total: '12' }],
  },
];