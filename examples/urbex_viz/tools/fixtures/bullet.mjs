// Donnees d'essai de l'extension bullet.
const longLabel = "une region au libelle vraiment tres long qui ne tient pas dans la largeur disponible du cadre";

export default [
  {
    label: 'bullet avec cible et bornes par ligne',
    fields: ['region', 'ventes', 'objectif', 'seuil_bas', 'seuil_haut'],
    rows: [
      { region: 'Nord', ventes: '820', objectif: '900', seuil_bas: '500', seuil_haut: '750' },
      { region: 'Sud', ventes: '1040', objectif: '900', seuil_bas: '500', seuil_haut: '750' },
      { region: 'Est', ventes: '730', objectif: '700', seuil_bas: '500', seuil_haut: '750' },
      { region: 'Ouest', ventes: '420', objectif: '600', seuil_bas: '400', seuil_haut: '700' },
    ],
    options: { unit: 'kEUR' },
    clicks: true,
    expect: /Nord/,
  },
  {
    label: 'sombre, ranges fixes, inverse avec cible',
    fields: ['service', 'delai', 'cible'],
    rows: [
      { service: 'Support', delai: '18', cible: '20' },
      { service: 'Facturation', delai: '35', cible: '30' },
      { service: 'Livraison', delai: '52', cible: '45' },
      { service: 'Retours', delai: '71', cible: '60' },
    ],
    options: { inverse: '1', ranges: '20,40', max: '80', unit: 'min', color: '3' },
    dark: true,
    expect: /au-dessus de la cible/,
  },
  {
    label: 'une seule ligne, libelle tres long, cible fixe',
    fields: ['libelle', 'valeur'],
    rows: [{ libelle: longLabel, valeur: '37' }],
    options: { unit: 'événements', target: '50' },
    expect: /sous la cible/,
  },
];