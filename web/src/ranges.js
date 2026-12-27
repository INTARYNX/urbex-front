import { fmtTime } from './format.js';

export const RANGES = [
  ['-15m', '15 dernières minutes'], ['-60m', 'Dernière heure'], ['-24h', '24 dernières heures'],
  ['-7d', '7 derniers jours'], ['-30d', '30 derniers jours'], ['0', 'Depuis toujours'],
];

const bound = (v) => (v === 'now' ? 'maintenant' : /^\d+(\.\d+)?$/.test(v) && v !== '0' ? fmtTime(v * 1000) : v);

export function rangeLabel(earliest, latest) {
  const preset = latest === 'now' && RANGES.find(([v]) => v === earliest);
  if (preset) return preset[1];
  return `${earliest === '0' ? 'début' : bound(earliest)} → ${bound(latest)}`;
}
