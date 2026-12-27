import { tr } from './i18n.js';

export const RANGES = [
  ['-15m', tr('Last 15 minutes')], ['-60m', tr('Last hour')], ['-24h', tr('Last 24 hours')],
  ['-7d', tr('Last 7 days')], ['-30d', tr('Last 30 days')], ['0', tr('All time')],
];
