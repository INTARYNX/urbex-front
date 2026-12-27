// Options, couleurs et nombres des éléments Simple XML.
import { locale } from '../i18n.js';
import { compile } from './evaluate.js';

export const on = (v, fallback = false) => (v === undefined || v === '' ? fallback : /^(1|true|t|yes|all)$/i.test(v));
export const isNumber = (v) => v !== undefined && v !== null && v !== '' && !Array.isArray(v) && Number.isFinite(Number(v));
export const SERIES = 8;
export const seriesColor = (i) => `var(--series-${(i % SERIES) + 1})`;

/** « 0xFF0000 », « #f00 », « red » ; undefined si ce n'est pas une couleur. */
export function color(text) {
  const t = String(text ?? '').trim().replace(/^["']|["']$/g, '');
  if (/^0x[0-9a-f]{1,6}$/i.test(t)) return `#${t.slice(2).padStart(6, '0')}`;
  return /^(#[0-9a-f]{3,8}|[a-z]+|rgba?\([\d\s.,%]+\))$/i.test(t) ? t : undefined;
}

export const listOf = (text) => (text ?? '').trim().replace(/^\[|\]$/g, '').split(/,(?![^(]*\))/).map((s) => s.trim().replace(/^["']|["']$/g, '')).filter(Boolean);
export const colors = (text) => listOf(text).map(color).filter(Boolean);
export const numbers = (text) => listOf(text).map(Number).filter(Number.isFinite);

/** « {"a": #fff, b: 0xFF0000} » */
export function colorMap(text) {
  const map = {};
  for (const m of (text ?? '').matchAll(/(?:"([^"]*)"|'([^']*)'|([^\s{,:"']+))\s*:\s*["']?(#[0-9a-f]+|0x[0-9a-f]+|[a-z]+)/gi)) map[m[1] ?? m[2] ?? m[3]] = color(m[4]);
  return map;
}

let probe;
function rgb(c) {
  probe ??= document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  probe.clearRect(0, 0, 1, 1);
  probe.fillStyle = c;
  probe.fillRect(0, 0, 1, 1);
  return [...probe.getImageData(0, 0, 1, 1).data].slice(0, 3);
}

/** Encre lisible sur un fond. */
export function inkOn(background) {
  const [r, g, b] = rgb(background).map((v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.3 ? '#111111' : '#ffffff';
}

const mix = (a, b, t) => {
  const [x, y] = [rgb(a), rgb(b)];
  return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * Math.min(1, Math.max(0, t)))).join(',')})`;
};

/** Fonction valeur → couleur d'un <format type="color">. */
export function painter({ palette, scale }, values) {
  if (!palette) return () => undefined;
  if (palette.type === 'map') {
    const map = colorMap(palette.text);
    return (v) => map[v];
  }
  if (palette.type === 'expression') {
    const f = compile(palette.text);
    return (v) => color(f((n) => (n === 'value' ? v : undefined)));
  }
  if (palette.type === 'minMidMax') {
    const nums = values.filter(isNumber).map(Number).sort((a, b) => a - b);
    const bound = (type, given, fallback) => {
      if (type === 'number') return Number(given);
      if (type === 'percent') return nums[0] + ((nums.at(-1) - nums[0]) * Number(given)) / 100;
      if (type === 'percentile') return nums[Math.round(((nums.length - 1) * Number(given)) / 100)];
      return fallback;
    };
    const low = bound(scale?.minType, scale?.minValue, nums[0]);
    const high = bound(scale?.maxType, scale?.maxValue, nums.at(-1));
    const middle = bound(scale?.midType, scale?.midValue, (low + high) / 2);
    const [min, mid, max] = [color(palette.minColor) ?? '#ffffff', color(palette.midColor), color(palette.maxColor) ?? '#ffffff'];
    return (v) => {
      if (!isNumber(v)) return undefined;
      const n = Number(v);
      if (high === low) return max;
      if (!mid) return mix(min, max, (n - low) / (high - low));
      return n < middle ? mix(min, mid, (n - low) / (middle - low || 1)) : mix(mid, max, (n - middle) / (high - middle || 1));
    };
  }
  const list = palette.type === 'sharedList' ? Array.from({ length: SERIES }, (_, i) => getComputedStyle(document.documentElement).getPropertyValue(`--series-${i + 1}`).trim()) : colors(palette.text);
  if (!list.length) return () => undefined;
  if (scale?.type === 'threshold') {
    const steps = numbers(scale.text);
    return (v) => (isNumber(v) ? list[Math.min(steps.filter((s) => Number(v) >= s).length, list.length - 1)] : undefined);
  }
  const known = [...new Set([...(scale?.type === 'category' ? listOf(scale.text) : []), ...values.map(String)])];
  return (v) => (v === undefined || v === '' ? undefined : list[known.indexOf(String(v)) % list.length]);
}

/** Options `precision`, `useThousandSeparators`, `unit`, `unitPosition` d'un <format type="number">. */
export function numberText(v, options) {
  if (!isNumber(v)) return v;
  const digits = Number(options.precision ?? 2);
  const n = Number(v).toLocaleString(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits, useGrouping: on(options.useThousandSeparators, true) });
  if (!options.unit) return n;
  return options.unitPosition === 'before' ? `${options.unit} ${n}` : `${n} ${options.unit}`;
}

/**
 * Contexte d'un clic, comme Splunk : `click.*`, `row.*`, et la tranche de temps dans `span`.
 * Un tableau garde la date ISO dans `row._time` ; ailleurs elle est en secondes.
 */
export function clickContext(row, fields, name, name2, { iso = false } = {}) {
  const at = Date.parse(row._time) / 1000;
  const time = Number.isFinite(at) ? at.toFixed(3) : undefined;
  const text = (f) => (f === '_time' && time ? time : [row[f] ?? ''].flat().join(','));
  const context = { 'click.name': name, 'click.value': text(name), 'click.name2': name2, 'click.value2': text(name2) };
  for (const f of fields) if (row[f] !== undefined) context[`row.${f}`] = f === '_time' && iso ? row._time : text(f);
  return { context, name, name2, row, span: time ? [time, String(at + (Number(row._span) || 0))] : null };
}

/** Les plages de saisie d'avant 6.x se donnaient par leur nom. */
export function namedRange(name) {
  const n = (name ?? '').trim().toLowerCase();
  const m = n.match(/^last (\d*) ?(minute|hour|day|week|month|year)s?$/);
  if (m) return { earliest: `-${m[1] || 1}${{ minute: 'm', hour: 'h', day: 'd', week: 'w', month: 'mon', year: 'y' }[m[2]]}`, latest: 'now' };
  const fixed = { today: ['@d', 'now'], yesterday: ['-1d@d', '@d'], 'week to date': ['@w0', 'now'], 'month to date': ['@mon', 'now'], 'year to date': ['@y', 'now'], 'previous week': ['-7d@w0', '@w0'], 'previous month': ['-1mon@mon', '@mon'] };
  const [earliest, latest] = fixed[n] ?? ['0', 'now'];
  return { earliest, latest };
}
