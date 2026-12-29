// Données d'essai de l'extension sunburst.
const regions = {
  'Île-de-France': ['Paris', 'Seine-et-Marne', 'Yvelines'],
  'Auvergne-Rhône-Alpes': ['Lyon', 'Grenoble', 'Clermont-Ferrand'],
  Occitanie: ['Toulouse', 'Montpellier', 'Nîmes'],
  Bretagne: ['Rennes', 'Brest', 'Quimper'],
};
const rows = [];
Object.entries(regions).forEach(([region, deps], i) => deps.forEach((dep, j) => rows.push({
  region,
  departement: dep,
  ville: dep + ' centre',
  visites: String(Math.round(5000 * Math.abs(Math.sin(i + j * 1.7)) + 800)),
})));

export default [
  {
    label: 'sunburst trois niveaux',
    fields: ['region', 'departement', 'ville', 'visites'],
    rows,
    options: { unit: 'visites' },
    clicks: true,
    expect: /Paris/,
  },
  {
    label: 'sunburst sombre, trou nul, deux niveaux',
    fields: ['region', 'departement', 'visites'],
    rows,
    options: { color: '4', inner: '0', fill: '1' },
    dark: true,
  },
  {
    label: 'libellés très longs et petites parts regroupées dans Autres',
    fields: ['region', 'departement', 'visites'],
    rows: [
      { region: 'une région au nom interminable qui ne doit jamais déborder du graphique', departement: 'un département au nom tout aussi long que le précédent', visites: '9000' },
      { region: 'une région au nom interminable qui ne doit jamais déborder du graphique', departement: 'petite part A', visites: '30' },
      { region: 'une région au nom interminable qui ne doit jamais déborder du graphique', departement: 'petite part B', visites: '25' },
      { region: 'une région au nom interminable qui ne doit jamais déborder du graphique', departement: 'petite part C', visites: '10' },
      { region: 'Bretagne', departement: 'Rennes', visites: '2400' },
      { region: 'Bretagne', departement: 'Brest', visites: '1800' },
      { region: 'Bretagne', departement: 'Morlaix', visites: '12' },
    ],
    options: { inner: '0.5', unit: 'visites' },
    expect: /Autres/,
  },
];
