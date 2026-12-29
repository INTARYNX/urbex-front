// Donnees d'essai de l'extension radar.
const rows = [
  { produit: 'alpha', prix: '72', qualite: '88', delai: '64', service: '90' },
  { produit: 'beta', prix: '55', qualite: '70', delai: '82', service: '48' },
  { produit: 'gamma', prix: '91', qualite: '52', delai: '45', service: '66' },
];

export default [
  {
    label: 'radar de trois produits',
    fields: ['produit', 'prix', 'qualite', 'delai', 'service'],
    rows,
    options: { fill: '1' },
    clicks: true,
    expect: /alpha/,
  },
  {
    label: 'sombre, contour seul avec maximum impose et hauteur fixee',
    fields: ['produit', 'prix', 'qualite', 'delai', 'service'],
    rows,
    options: { fill: '0', max: '100', unit: 'pts', fillHeight: '1' },
    dark: true,
  },
  {
    label: 'champs tous numeriques, une seule ligne et axes aux noms tres longs',
    fields: ['temps de reponse median', 'taux de disponibilite', 'nombre de requetes par seconde', 'profondeur de la file d attente'],
    rows: [{ 'temps de reponse median': '240', 'taux de disponibilite': '99.9', 'nombre de requetes par seconde': '1500', 'profondeur de la file d attente': '12' }],
    options: { unit: 'u' },
  },
];
