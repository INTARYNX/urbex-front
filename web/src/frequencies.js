export const FREQUENCIES = [
  ['* * * * *', 'Chaque minute'], ['*/5 * * * *', 'Toutes les 5 minutes'],
  ['*/15 * * * *', 'Toutes les 15 minutes'], ['0 * * * *', 'Chaque heure'],
];
export const WINDOWS = [['-5m', '5 minutes'], ['-15m', '15 minutes'], ['-60m', 'heure'], ['-24h', '24 heures']];
export const windowSeconds = { '-5m': 300, '-15m': 900, '-60m': 3600, '-24h': 86400 };
