import { tr } from './i18n.js';

export const FREQUENCIES = [
  ['* * * * *', tr('Every minute')], ['*/5 * * * *', tr('Every 5 minutes')],
  ['*/15 * * * *', tr('Every 15 minutes')], ['0 * * * *', tr('Every hour')],
];
export const SILENCES = [['', tr('Never')], ['15m', tr('15 minutes')], ['1h', tr('1 hour')], ['4h', tr('4 hours')], ['24h', tr('24 hours')]];
export const WINDOWS = [['-5m', tr('Last 5 minutes')], ['-15m', tr('Last 15 minutes')], ['-60m', tr('Last hour')], ['-24h', tr('Last 24 hours')]];
export const windowSeconds = { '-5m': 300, '-15m': 900, '-60m': 3600, '-24h': 86400 };
