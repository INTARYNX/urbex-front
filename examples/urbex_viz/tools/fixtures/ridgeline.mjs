// Données d'essai de l'extension ridgeline.
const hosts = ['web-01', 'web-02', 'db-01', 'cache-01'];
const latency = [];
hosts.forEach((host, i) => {
  for (let k = 0; k < 50; k++) {
    const base = 80 + i * 60;
    const v = Math.round(base + 35 * Math.sin(k * 0.7 + i) + 20 * Math.cos(k * 1.9 + i * 2) + 10 * Math.sin(k * 3.1));
    latency.push({ host, ms: String(Math.max(5, v)) });
  }
});
const weighted = [];
['api', 'batch'].forEach((job, i) => {
  for (let k = 0; k < 40; k++) {
    const v = Math.round(400 + i * 180 + 220 * Math.sin(k * 0.5 + i) + 140 * Math.cos(k * 1.3));
    weighted.push({ job, duree: String(Math.max(20, v)), octets: String(500 + 300 * (k % 5)) });
  }
});
const times = [];
const start = Date.UTC(2026, 11, 28, 22, 0, 0);
const longNames = ['un service dont le nom est vraiment très long et dépasse largement sa place', 'un second service au nom tout aussi interminable pour la marge de gauche'];
longNames.forEach((name, i) => {
  const count = i === 0 ? 60 : 1;
  for (let k = 0; k < count; k++) {
    times.push({ service: name, _time: new Date(start + k * 4 * 60000 + i * 1800000).toISOString() });
  }
});

export default [
  {
    label: 'crêtes numériques, quatre hôtes',
    fields: ['host', 'ms'],
    rows: latency,
    options: { unit: 'ms' },
    clicks: true,
    expect: /web-01/,
  },
  {
    label: 'crêtes sombres, pondérées, noyau imposé',
    fields: ['job', 'duree', 'octets'],
    rows: weighted,
    options: { bandwidth: '250', overlap: '0.6', color: '2', unit: 'ms', fill: '1' },
    dark: true,
  },
  {
    label: 'échelle de temps, libellés très longs, groupe à une seule ligne',
    fields: ['service', '_time'],
    rows: times,
    options: { overlap: '1.5' },
    expect: /service/,
  },
];
