// Donnees d'essai de l'extension sankey.
const rows = [
  ['Accueil', 'Recherche', '4200'], ['Accueil', 'Panier', '900'], ['Accueil', 'Compte', '600'],
  ['Recherche', 'Panier', '1800'], ['Recherche', 'Compte', '700'], ['Panier', 'Commande', '640'],
  ['Compte', 'Commande', '220'], ['Commande', 'Paiement', '410'], ['Paiement', 'Livraison', '380'],
];

export default [
  {
    label: 'parcours de navigation',
    fields: ['source', 'cible', 'count'],
    rows: rows.map(([source, cible, count]) => ({ source, cible, count })),
    options: { unit: 'visites' },
    clicks: true,
    expect: /Recherche/,
  },
  {
    label: 'theme sombre, valeurs negatives et boucles ignorees',
    fields: ['source', 'cible', 'count'],
    rows: [...rows.map(([source, cible, count]) => ({ source, cible, count })), { source: 'A', cible: 'A', count: '10' }, { source: 'X', cible: 'Y', count: '-5' }],
    options: { color: '4' },
    dark: true,
  },
  {
    label: 'libelles tres longs',
    fields: ['source', 'cible', 'count'],
    rows: [{ source: 'un nom de source vraiment tres long qui depasse la place', cible: 'une cible tout aussi longue', count: '12' }],
  },
];