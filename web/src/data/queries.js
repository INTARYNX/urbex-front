// Recherches des jeux de données : contenu, champs, comptes et mesures de l'explorateur.
import { term } from '../requete.js';

const quote = (s) => `"${String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
const bare = (s) => (/^[\w.]+$/.test(s) ? s : quote(s));

/** Événements d'un ensemble, sous leurs noms simples ; `all` : aussi les champs qu'il ne déclare pas. */
export const events = (model, set, all = false) => `| datamodel ${bare(model)} ${bare(set.name)} flat${all ? ' strict_fields=false' : ''}`;

/** Nombre d'événements de chaque ensemble d'une racine, par lignée. */
export const counts = (model, root) => `| tstats count from datamodel=${bare(`${model}.${root}`)} by nodename`;

export const SAMPLE = 10000;
// Splunk cesse de compter les valeurs distinctes à cinq fois `maxvals`.
const MAXVALS = 100;
export const summary = (model, set) => `${events(model, set, true)} | head ${SAMPLE} | eval urbex_total=1 | fieldsummary maxvals=${MAXVALS} | where count>0 | table field count distinct_count is_exact numeric_count values`;

/** Lignes de `fieldsummary`, par champ : part remplie, valeurs distinctes, exemples. */
export function readSummary(rows) {
  const total = Number(rows.find((r) => r.field === 'urbex_total')?.count ?? 0);
  const list = rows.filter((r) => r.field !== 'urbex_total').map((r) => {
    let values = [];
    try { values = JSON.parse(r.values); } catch { /* liste coupée par le serveur */ }
    return [r.field, { name: r.field, filled: total ? Math.min(1, Number(r.count) / total) : 0, distinct: Number(r.distinct_count), more: r.is_exact === '0' && Number(r.distinct_count) >= 5 * MAXVALS, number: Number(r.numeric_count) === Number(r.count), values: values.slice(0, 5).map((v) => String(v.value)) }];
  });
  return { total, fields: Object.fromEntries(list) };
}

const UNITS = { s: 1, m: 60, h: 3600, d: 86400, w: 604800, mon: 2592000 };
const STEPS = [[1, '1s'], [10, '10s'], [60, '1m'], [300, '5m'], [900, '15m'], [1800, '30m'], [3600, '1h'], [10800, '3h'], [43200, '12h'], [86400, '1d'], [604800, '1w']];
/** Pas de temps qui donne une centaine de points au plus. */
export function step({ earliest, latest }, now = Date.now() / 1000) {
  const time = (t) => {
    const [, n, unit] = t.match(/^-(\d+)(s|mon|m|h|d|w)/) ?? [];
    return n ? now - n * UNITS[unit] : /^\d+(\.\d+)?$/.test(t) && Number(t) ? Number(t) : /^(now)?$/.test(t) ? now : NaN;
  };
  const length = time(latest) - time(earliest === '' ? '0' : earliest);
  return earliest === '0' || !(length > 0) ? '1d' : (STEPS.find(([s]) => length / s <= 100) ?? STEPS.at(-1))[1];
}

export const MEASURES = ['count', 'dc', 'sum', 'avg', 'median', 'min', 'max'];

/**
 * Recherche de l'explorateur.
 * `ask` : `{ measure, field, by, time, limit, filters: [{ field, value, not }] }`, avec des noms simples ; `label` nomme la mesure.
 */
export function explore(model, set, { measure, field, by, time, limit = 10, filters = [] }, { label, range }) {
  const find = (name) => set.fields.find((f) => f.name === name);
  const cell = (name) => (set.kind === 'events' ? find(name).path : name);
  const calc = measure === 'count' ? 'count' : `${measure}(${bare(cell(field))})`;
  const split = by ? bare(cell(by)) : '';
  const title = by && find(by).title;
  const named = by && title !== cell(by) ? ` | rename ${quote(cell(by))} AS ${quote(title)}` : '';
  const where = filters.map((f) => `${f.not ? 'NOT ' : ''}${term(bare(cell(f.field)), f.value)}`);
  const span = time ? step(range) : '';
  const chart = `timechart span=${span} ${by ? `limit=${limit} ` : ''}${calc}${by ? ` BY ${split}` : ` AS ${quote(label)}`}`;
  const top = by ? `${named} | sort ${limit} -${quote(label)}` : '';
  if (set.kind === 'events') {
    if (set.path !== set.root) where.unshift(`nodename=${set.path}`);
    const from = `from datamodel=${bare(`${model}.${set.root}`)}${where.length ? ` where ${where.join(' ')}` : ''}`;
    if (time) return `| tstats prestats=t ${calc} ${from} by _time${by ? ` ${split}` : ''} span=${span} | ${chart}`;
    return `| tstats ${calc} AS ${quote(label)} ${from}${by ? ` by ${split}` : ''}${top}`;
  }
  const from = `${events(model, set)}${where.length ? ` | search ${where.join(' ')}` : ''}`;
  if (time) return `${from} | ${chart}`;
  return `${from} | stats ${calc} AS ${quote(label)}${by ? ` BY ${split}` : ''}${top}`;
}
