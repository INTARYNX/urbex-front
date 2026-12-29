// Donnees d'essai de l'extension pareto.
const incidents = [
  { cause: 'Disque plein', compte: '142' },
  { cause: 'Memoire saturee', compte: '96' },
  { cause: 'Certificat expire', compte: '71' },
  { cause: 'Timeout reseau', compte: '54' },
  { cause: 'Erreur de configuration', compte: '38' },
  { cause: 'Base indisponible', compte: '9' },
  { cause: 'Authentification', compte: '5' },
  { cause: 'Autre cause mineure', compte: '2' },
];
const longRows = [
  { libelle: 'Service de facturation international', duree: '312' },
  { libelle: 'Passerelle de paiement securisee', duree: '204' },
  { libelle: 'Synchronisation des comptes clients', duree: '138' },
  { libelle: 'Reporting hebdomadaire consolide', duree: '95' },
  { libelle: 'Notification par courrier electronique', duree: '61' },
  { libelle: 'Archivage des pieces justificatives', duree: '27' },
];

export default [
  {
    label: 'pareto avec regroupement, seuil 80',
    fields: ['cause', 'compte'],
    rows: incidents,
    options: { unit: 'incidents', limit: '6', threshold: '80' },
    clicks: true,
    expect: /Autres/,
  },
  {
    label: 'sombre, libelles tres longs, hauteur fixe',
    fields: ['libelle', 'duree'],
    rows: longRows,
    options: { unit: 'minutes', threshold: '75', fill: '1', color: '2' },
    dark: true,
    expect: /facturation/,
  },
  {
    label: 'une seule barre, libelle tres long',
    fields: ['cause', 'duree'],
    rows: [{ cause: 'une cause au nom vraiment tres long qui depasse la largeur disponible du cadre', duree: '42' }],
    options: { unit: 'min' },
    expect: /42/,
  },
];