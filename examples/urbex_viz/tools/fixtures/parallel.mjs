// Donnees d'essai de l'extension parallel.
const hosts = ['web-01', 'web-02', 'web-03', 'app-01', 'db-01', 'cache-01'];
const mainRows = hosts.map((h, i) => ({
  hote: h,
  cpu: String(15 + i * 12 + (i % 2) * 8),
  memoire: String(30 + i * 9 + (i % 3) * 5),
  disque: String(20 + ((i * 17) % 70)),
}));
const manyRows = Array.from({ length: 600 }, (_, i) => ({
  cpu: String(10 + (i % 80)),
  memoire: String(20 + ((i * 7) % 70)),
  disque: String(5 + ((i * 13) % 90)),
}));
export default [
  {
    label: 'coordonnees paralleles par hote',
    fields: ['hote', 'cpu', 'memoire', 'disque'],
    rows: mainRows,
    options: { unit: '%', color: '1' },
    clicks: true,
    expect: /web-01/,
  },
  {
    label: 'theme sombre, 600 lignes limitees a 500',
    fields: ['cpu', 'memoire', 'disque'],
    rows: manyRows,
    options: { unit: '%', color: '5', fill: '1' },
    dark: true,
    expect: /500/,
  },
  {
    label: 'une seule ligne, noms d axes tres longs',
    fields: ['nom_de_la_serie_tres_long_pour_tester_la_troncature', 'premier_indicateur_tres_long_nom', 'deuxieme_indicateur_tres_long_nom'],
    rows: [{
      nom_de_la_serie_tres_long_pour_tester_la_troncature: 'serie-unique',
      premier_indicateur_tres_long_nom: '42.5',
      deuxieme_indicateur_tres_long_nom: '88',
    }],
    options: { unit: '%', color: '2' },
    expect: /42.5/,
  },
];
