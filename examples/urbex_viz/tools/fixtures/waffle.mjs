// Donnees d'essai de l'extension waffle.
const longA = "une categorie au libelle vraiment tres long qui depasse la place disponible dans la legende";
const longB = "une deuxieme categorie avec un libelle tout aussi interminable pour verifier le retour a la ligne";

export default [
  {
    label: 'grille de 100 cases, total 100',
    fields: ['statut', 'reponses'],
    rows: [
      { statut: 'ok', reponses: '62' },
      { statut: 'avertissement', reponses: '21' },
      { statut: 'erreur', reponses: '12' },
      { statut: 'inconnu', reponses: '5' },
    ],
    options: { unit: 'reponses', columns: '10', total: '100', color: '2' },
    clicks: true,
    expect: /avertissement/,
  },
  {
    label: 'sombre, grille partielle et libelles tres longs',
    fields: ['motif', 'duree'],
    rows: [
      { motif: longA, duree: '18' },
      { motif: longB, duree: '7' },
    ],
    options: { total: '50', columns: '8', unit: 'h', color: '6' },
    dark: true,
    expect: /cases vides/,
  },
  {
    label: 'une seule categorie',
    fields: ['gagnant', 'voix'],
    rows: [{ gagnant: 'liste unique', voix: '37' }],
    options: { total: '100', columns: '10', unit: 'voix' },
    expect: /liste unique/,
  },
];