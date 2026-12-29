// Données d'essai de l'extension network.
const small = [
  { source: 'web-01', cible: 'db-01', poids: '420' },
  { source: 'web-02', cible: 'db-01', poids: '260' },
  { source: 'web-02', cible: 'db-01', poids: '140' },
  { source: 'web-01', cible: 'api-01', poids: '180' },
  { source: 'api-01', cible: 'db-01', poids: '150' },
  { source: 'api-01', cible: 'cache-01', poids: '90' },
  { source: 'web-02', cible: 'api-01', poids: '120' },
  { source: 'worker-01', cible: 'db-01', poids: '60' },
  { source: 'worker-01', cible: 'cache-01', poids: '40' },
];

// Graphe plus dense : quatorze hôtes reliés par quatre liens sortants chacun.
const hosts = ['web-01', 'web-02', 'web-03', 'api-01', 'api-02', 'auth-01', 'db-01', 'db-02', 'cache-01', 'queue-01', 'mail-01', 'search-01', 'log-01', 'worker-01'];
const dense = [];
for (let i = 0; i < hosts.length; i++) {
  for (let j = 1; j <= 4; j++) {
    const k = (i + j * j + 1) % hosts.length;
    if (k === i) continue;
    const poids = 5 + ((i * 13 + j * 7) % 40);
    dense.push({ source: hosts[i], cible: hosts[k], poids: String(poids) });
  }
}

export default [
  {
    label: 'petit graphe de relations entre hôtes',
    fields: ['source', 'cible', 'poids'],
    rows: small,
    options: { unit: 'connexions', color: '2', set: 'hote' },
    clicks: true,
    expect: /web-01/,
  },
  {
    label: 'graphe plus dense, quatorze hôtes',
    fields: ['source', 'cible', 'poids'],
    rows: dense,
    options: { unit: 'appels', color: '5' },
    expect: /db-02/,
  },
  {
    label: 'sans poids (chaque lien vaut 1), thème sombre, hauteur fixée',
    fields: ['source', 'cible'],
    rows: small.slice(0, 5).map(({ source, cible }) => ({ source, cible })),
    options: { color: '6', fill: '1' },
    dark: true,
    expect: /api-01/,
  },
];
