// Données d'essai de l'extension treemap.
const sites = ['Paris', 'Lyon', 'Marseille', 'Lille'];
const services = ['web', 'api', 'batch', 'cache', 'mail', 'db', 'proxy'];
const rows = [];
sites.forEach((site, i) => services.forEach((service, j) => {
  const v = Math.round(20 + 90 * Math.abs(Math.sin((i + 1) * (j + 2))) + 25 * (services.length - j));
  rows.push({ service: service + '-' + String(i + 1).padStart(2, '0'), site, events: String(v) });
}));

export default [
  {
    label: 'treemap groupé par site',
    fields: ['service', 'events', 'site'],
    rows,
    options: { unit: 'événements', color: '1' },
    clicks: true,
    expect: /web-01/,
  },
  {
    label: 'treemap sombre, sans groupe',
    fields: ['service', 'events'],
    rows: rows.map((r) => ({ service: r.service, events: r.events })),
    options: { color: '3', fill: '1' },
    dark: true,
  },
  {
    label: 'libellés très longs, valeurs nulles ou négatives ignorées',
    fields: ['service', 'events', 'site'],
    rows: [
      { service: 'un service dont le nom est vraiment très long pour déborder de la case', events: '128', site: 'un groupe au nom interminable qui ne tient pas dans sa bande' },
      { service: 'ignoré-négatif', events: '-4', site: 'Paris' },
      { service: 'ignoré-nul', events: '0', site: 'Paris' },
      { service: 'ignoré-texte', events: 'abc', site: 'Paris' },
    ],
    options: { unit: 'ms', color: '8' },
  },
];
