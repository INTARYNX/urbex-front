// Donnees d'essai de l'extension swimlane.
const t0 = Date.parse('2024-03-01T08:00:00Z');
const iso = (minutes) => new Date(t0 + minutes * 60000).toISOString();
const mainRows = [
  { host: 'web-01', _time: iso(0), duration: '900', state: 'actif' },
  { host: 'web-01', _time: iso(12), duration: '600', state: 'attente' },
  { host: 'web-01', _time: iso(24), duration: '780', state: 'actif' },
  { host: 'web-02', _time: iso(3), duration: '1200', state: 'actif' },
  { host: 'web-02', _time: iso(24), duration: '540', state: 'erreur' },
  { host: 'db-01', _time: iso(6), duration: '1500', state: 'actif' },
  { host: 'db-01', _time: iso(32), duration: '480' },
  { host: 'cache-01', _time: iso(0), duration: '300', state: 'attente' },
  { host: 'cache-01', _time: iso(8), duration: '1320', state: 'actif' },
];
const darkRows = [
  { service: 'api-paiement', _time: iso(0), fin: iso(14), etat: 'nominal' },
  { service: 'api-paiement', _time: iso(18), fin: iso(40), etat: 'degrade' },
  { service: 'recherche-produits', _time: iso(5), fin: iso(30), etat: 'nominal' },
  { service: 'recherche-produits', _time: iso(34), fin: iso(45), etat: 'incident' },
  { service: 'notification', _time: iso(10), fin: iso(42), etat: 'nominal' },
];
export default [
  {
    label: 'couloirs par hote et etat',
    fields: ['host', '_time', 'duration', 'state'],
    rows: mainRows,
    options: { unit: 's' },
    clicks: true,
    expect: /web-01/,
  },
  {
    label: 'theme sombre, fin en date et hauteur fixee',
    fields: ['service', '_time', 'fin', 'etat'],
    rows: darkRows,
    options: { state: 'etat', fill: '1' },
    dark: true,
    expect: /api-paiement/,
  },
  {
    label: 'une seule ligne, entite tres longue',
    fields: ['entite', 'debut', 'duree_s', 'statut'],
    rows: [{
      entite: 'serveur-de-calcul-numerique-tres-long-nom-interne',
      debut: '2024-03-01T09:30:00Z',
      duree_s: '5400',
      statut: 'maintenance planifiee',
    }],
    options: { state: 'statut', unit: 'secondes' },
    expect: /serveur-de-calcul/,
  },
];
