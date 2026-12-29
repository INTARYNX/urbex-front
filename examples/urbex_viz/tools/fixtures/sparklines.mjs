// Donnees d'essai de l'extension sparklines.
const series = (base, n, amp) => Array.from({ length: n }, (_, i) =>
  String(Number((base + amp * Math.sin(i / 1.7 + base) + i * amp * 0.08).toFixed(1))));
const mainRows = [
  { hote: 'web-01', latence: [...series(120, 18, 28), 'n/a'], requetes: '4820', erreurs: '12' },
  { hote: 'web-02', latence: series(90, 18, 18), requetes: '3100', erreurs: '4' },
  { hote: 'app-01', latence: series(210, 14, 55), requetes: '940', erreurs: '31' },
  { hote: 'db-01', latence: series(45, 20, 12), requetes: '7800', erreurs: '0' },
  { hote: 'cache-01', latence: ['12', 'x', '14', '13', '15'], requetes: '12000', erreurs: '1' },
];
export default [
  {
    label: 'tableau de courbes principal',
    fields: ['hote', 'latence', 'requetes', 'erreurs'],
    rows: mainRows,
    options: { unit: 'ms', color: '1', stats: '1', height: '24' },
    clicks: true,
    expect: /web-01/,
  },
  {
    label: 'theme sombre, sans statistiques',
    fields: ['hote', 'latence', 'requetes'],
    rows: mainRows.slice(0, 3),
    options: { unit: 'ms', color: '4', stats: '0', height: '18' },
    dark: true,
  },
  {
    label: 'une seule ligne, libelle tres long',
    fields: ['nom_du_service_avec_un_libelle_vraiment_tres_long', 'mesures', 'total'],
    rows: [{
      nom_du_service_avec_un_libelle_vraiment_tres_long: 'service-de-facturation-internationale-nord-amerique',
      mesures: ['12', '18', '15', '22', '19', '27', '24'],
      total: '137',
    }],
    options: { unit: 'ms', color: '6', height: '26' },
    expect: /service-de-facturation/,
  },
];
