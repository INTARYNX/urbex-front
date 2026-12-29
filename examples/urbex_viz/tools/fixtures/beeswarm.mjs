// Données d'essai de l'extension beeswarm.
const hosts = ['web-01', 'web-02', 'app-01', 'db-01'];
const simple = [];
for (let i = 0; i < 36; i++) {
  const v = Math.round(18 + 70 * Math.abs(Math.sin((i + 1) * 0.7)) + 12 * Math.cos(i * 1.3));
  simple.push({ valeur: String(v), categorie: '', libelle: hosts[i % hosts.length] + '/' + String(i + 1).padStart(2, '0') });
}

const cats = ['api', 'web', 'batch'];
const grouped = [];
cats.forEach((cat, ci) => {
  for (let i = 0; i < 22; i++) {
    const v = Math.round(30 + ci * 45 + 40 * Math.abs(Math.sin((i + 1) * (ci + 1.3))) + (i % 5) * 6);
    grouped.push({ valeur: String(v), categorie: cat, libelle: cat + '-' + String(i + 1).padStart(2, '0') });
  }
});

const dense = [];
for (let i = 0; i < 520; i++) {
  const v = Math.round(200 + 120 * Math.sin(i * 0.37) + 60 * Math.sin(i * 0.11) + (i % 17) * 3);
  dense.push({ valeur: String(v), categorie: 'densité-api', libelle: 'req-' + i });
}

export default [
  {
    label: 'essaim simple, quelques dizaines de points',
    fields: ['valeur', 'categorie', 'libelle'],
    rows: simple,
    options: { unit: 'ms', color: '1' },
    clicks: true,
    expect: /web-01/,
  },
  {
    label: 'un essaim par catégorie',
    fields: ['valeur', 'categorie', 'libelle'],
    rows: grouped,
    options: { unit: 'ms', color: '2' },
    clicks: true,
    expect: /batch/,
  },
  {
    label: 'thème sombre, hauteur fixée, largeur étroite',
    fields: ['valeur', 'categorie', 'libelle'],
    rows: grouped,
    options: { unit: 'ms', color: '5', fill: '1' },
    dark: true,
    width: 380,
    expect: /api/,
  },
  {
    label: 'plus de 400 points dans un essaim : densité',
    fields: ['valeur', 'categorie', 'libelle'],
    rows: dense,
    options: { unit: 'ms', color: '3' },
    expect: /densité-api/,
  },
  {
    label: 'bornes, valeurs négatives, non numériques ignorées, nom très long',
    fields: ['valeur', 'categorie', 'libelle'],
    rows: [
      { valeur: '-12', categorie: 'une catégorie au nom vraiment très long qui dépasse la place disponible sur la ligne', libelle: 'mesure négative' },
      { valeur: '0', categorie: 'api', libelle: 'zéro' },
      { valeur: '4500', categorie: 'api', libelle: 'très grand' },
      { valeur: 'abc', categorie: 'api', libelle: 'ignorée' },
      { valeur: '', categorie: 'api', libelle: 'vide' },
    ],
    options: { min: '-20', max: '5000', unit: 'ms', color: '8' },
  },
  {
    label: 'sans champ numérique : message clair',
    fields: ['categorie', 'libelle'],
    rows: [{ categorie: 'api', libelle: 'pas de valeur' }],
    expect: /champ de valeur numérique/,
  },
];
