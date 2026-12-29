// Donnees d'essai de l'extension candlestick.
const start = Date.parse('2024-03-01T08:00:00Z');
const rows = [];
let prev = 100;
for (let i = 0; i < 36; i++) {
  const open = prev;
  const close = Number((open + Math.sin(i / 2.2) * 3.4 + Math.cos(i / 5) * 1.6).toFixed(2));
  const high = Number((Math.max(open, close) + 1.1 + Math.abs(Math.sin(i)) * 0.9).toFixed(2));
  const low = Number((Math.min(open, close) - 0.8 - Math.abs(Math.cos(i)) * 0.7).toFixed(2));
  rows.push({
    _time: new Date(start + i * 3600e3).toISOString(),
    open: String(open),
    high: String(high),
    low: String(low),
    close: String(close),
  });
  prev = close;
}

const darkRows = rows.slice(0, 18).map((r, i) => ({
  jour: r._time,
  o: r.open,
  h: r.high,
  l: r.low,
  c: r.close,
}));

export default [
  {
    label: 'bougies horaires',
    fields: ['_time', 'open', 'high', 'low', 'close'],
    rows,
    options: { unit: 'EUR', up: '3', down: '8' },
    clicks: true,
    expect: /Hausse/,
  },
  {
    label: 'theme sombre, champs abreges',
    fields: ['jour', 'o', 'h', 'l', 'c'],
    rows: darkRows,
    options: { unit: 'EUR', fill: '1' },
    dark: true,
  },
  {
    label: 'une seule bougie, noms francais',
    fields: ['_time', 'ouverture', 'haut', 'bas', 'cloture'],
    rows: [{ _time: '2024-03-02T10:15:00Z', ouverture: '42.5', haut: '45', bas: '41', cloture: '44.2' }],
    options: { unit: 'points' },
  },
];
