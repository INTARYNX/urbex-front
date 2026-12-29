// Donnees d'essai de l'extension chord.
const base = [
  ['Accueil', 'Recherche', '4200'],
  ['Accueil', 'Panier', '900'],
  ['Accueil', 'Compte', '600'],
  ['Recherche', 'Panier', '1800'],
  ['Recherche', 'Compte', '700'],
  ['Panier', 'Commande', '640'],
  ['Compte', 'Commande', '220'],
  ['Commande', 'Paiement', '410'],
  ['Paiement', 'Livraison', '380'],
  ['Livraison', 'Accueil', '120'],
];
const toRows = (list) => list.map(([source, cible, count]) => ({ source, cible, count }));

// Un reseau plus large pour eprouver la limite de 40 noeuds (theme sombre).
const many = [];
for (let i = 0; i < 45; i++) {
  many.push({ source: `n${String(i + 1).padStart(2, '0')}`, cible: `n${String(i + 2).padStart(2, '0')}`, count: '10' });
}

export default [
  {
    label: 'flux entre etapes, un couple additionne en deux lignes',
    fields: ['source', 'cible', 'count'],
    rows: [...toRows(base), { source: 'Accueil', cible: 'Recherche', count: '300' }],
    options: { unit: 'visites', set: 'source' },
    tokens: { source: 'Accueil' },
    clicks: true,
    expect: /Recherche/,
  },
  {
    label: 'sombre, boucles et valeurs invalides ignorees, 40 noeuds au plus',
    fields: ['source', 'cible', 'count'],
    rows: [
      ...toRows(base),
      { source: 'A', cible: 'A', count: '10' },
      { source: 'X', cible: 'Y', count: '-5' },
      { source: 'X', cible: 'Y', count: '0' },
      { source: 'X', cible: 'Y', count: '' },
      { source: 'X', cible: 'Y', count: 'abc' },
      ...many,
    ],
    options: { color: '4', pad: '0.05' },
    dark: true,
    expect: /plus grands nœuds/,
  },
  {
    label: 'libelles tres longs autour du cercle',
    fields: ['source', 'cible', 'count'],
    rows: [
      { source: 'un nom de source vraiment tres long qui depasse la place disponible', cible: 'une cible tout aussi longue que la precedente', count: '12' },
      { source: 'une cible tout aussi longue que la precedente', cible: 'court', count: '5' },
      { source: 'court', cible: 'un nom de source vraiment tres long qui depasse la place disponible', count: '3' },
    ],
    options: { unit: 'Go' },
  },
];
