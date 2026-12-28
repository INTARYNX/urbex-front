import { locale } from './i18n.js';
import { timeZone } from './zone.js';

const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
const compact = new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 1 });
export const fmt = (n) => number.format(n);
const percent = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 1 });
export const fmtPercent = (n) => percent.format(n);
export const fmtAxis = (n) => (Math.abs(n) >= 10000 ? compact : number).format(n);

export const fmtTime = (t) => new Date(t).toLocaleString(locale, { dateStyle: 'short', timeStyle: 'medium', timeZone });

export function fmtTick(t, span) {
  const options = span > 2 * 86400e3 ? { day: '2-digit', month: '2-digit' } : { hour: '2-digit', minute: '2-digit' };
  return new Intl.DateTimeFormat(locale, { ...options, timeZone }).format(new Date(t));
}

/** Graduations « rondes » de 0 à au moins max. */
export function ticks(max, count = 4) {
  if (!(max > 0)) return [0, 1];
  const raw = max / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].find((m) => m * mag >= raw) * mag;
  return Array.from({ length: Math.ceil(max / step) + 1 }, (_, i) => +(i * step).toPrecision(12));
}
