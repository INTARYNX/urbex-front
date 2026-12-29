// Donnees d'essai de l'extension funnel.
const longStage = "une etape au nom vraiment tres long qui depasse largement la largeur disponible dans le cadre";

export default [
  {
    label: 'entonnoir complet',
    fields: ['etape', 'valeur'],
    rows: [
      { etape: 'Visites', valeur: '4200' },
      { etape: 'Pages vues', valeur: '3100' },
      { etape: 'Paniers', valeur: '980' },
      { etape: 'Commandes', valeur: '610' },
      { etape: 'Paiements', valeur: '540' },
    ],
    options: { unit: 'evenements', color: '1' },
    clicks: true,
    expect: /Paiements/,
  },
  {
    label: 'sombre, sans pourcentage, une hausse',
    fields: ['etape', 'actions'],
    rows: [
      { etape: 'Messages', actions: '1200' },
      { etape: 'Ouvertures', actions: '900' },
      { etape: 'Clics', actions: '640' },
      { etape: 'Reouvertures', actions: '700' },
      { etape: 'Reponses', actions: '410' },
    ],
    options: { percent: '0', color: '3', unit: 'actions' },
    dark: true,
    expect: /hausse/,
  },
  {
    label: 'une seule etape, libelle tres long',
    fields: ['etape', 'valeur'],
    rows: [{ etape: longStage, valeur: '1540' }],
    options: { unit: 'visites' },
    expect: /visites/,
  },
];