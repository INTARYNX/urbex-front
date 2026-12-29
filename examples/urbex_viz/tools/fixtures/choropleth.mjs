// Donnees d'essai de l'extension choropleth.
const base = [
  ['France', 'FR', '1200'], ['Germany', 'DE', '900'], ['United States', 'US', '4200'], ['Canada', 'CA', '640'],
  ['Brazil', 'BR', '1500'], ['China', 'CN', '3100'], ['India', 'IN', '2600'], ['Japan', 'JP', '880'],
  ['Australia', 'AU', '410'], ['South Africa', 'ZA', '520'], ['Nigeria', 'NG', '730'], ['Egypt', 'EG', '380'],
  ['Argentina', 'AR', '460'], ['Sweden', 'SE', '210'], ['Norway', 'NO', '180'], ['Mexico', 'MX', '690'],
  ['United Kingdom', 'GB', '980'], ['Italy', 'IT', '760'], ['Spain', 'ES', '640'], ['Russia', 'RU', '1900'],
];
const rows = base.map(([name, code, value]) => ({ country: name, iso: code, events: value }));

export default [
  {
    label: 'pays par nom anglais',
    fields: ['country', 'iso', 'events'],
    rows,
    options: { unit: 'evenements' },
    scripts: ['world.js'],
    clicks: true,
    expect: /France/,
  },
  {
    label: 'codes ISO, theme sombre, valeurs affichees',
    fields: ['iso', 'events'],
    rows: rows.map((r) => ({ iso: r.iso, events: r.events })),
    options: { color: '3', values: '1', projection: 'equirect' },
    scripts: ['world.js'],
    dark: true,
  },
  {
    label: 'noms francais et valeurs inconnues',
    fields: ['pays', 'total'],
    rows: [
      { pays: 'France', total: '12' }, { pays: 'Allemagne', total: '8' }, { pays: 'Royaume-Uni', total: '5' },
      { pays: 'Narnia', total: '3' }, { pays: 'Atlantide', total: '1' },
    ],
    options: {},
    scripts: ['world.js'],
    expect: /Narnia/,
  },
];