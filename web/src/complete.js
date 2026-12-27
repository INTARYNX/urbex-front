import { splitPipe, term } from './requete.js';

const COMMANDS = ['bin', 'chart', 'dedup', 'eval', 'eventstats', 'fields', 'head', 'rare', 'regex', 'rename', 'rex', 'search', 'sort', 'spath',
  'stats', 'streamstats', 'table', 'tail', 'timechart', 'top', 'transaction', 'where'];
const FUNCTIONS = ['count', 'sum(', 'avg(', 'min(', 'max(', 'dc(', 'values(', 'perc95(', 'by'];
const BASE_FIELDS = ['index', 'sourcetype', 'host', 'source', 'severity'];

/**
 * Propositions pour le mot qui précède le curseur.
 * known : { index, host, sourcetype } ; summary : champs de la dernière recherche.
 */
export function complete(text, cursor, known, summary = {}) {
  const before = text.slice(0, cursor);
  const word = before.match(/[^\s|()[\]]*$/)[0];
  const head = before.slice(0, cursor - word.length);
  const pair = word.match(/^(\w+)(!?=)"?([^"]*)$/);
  let items;
  let typed = word;

  if (pair) {
    const [, field, operator, value] = pair;
    const values = known[field] ?? summary[field]?.modes?.map((m) => m.value) ?? [];
    typed = value;
    items = values.map((v) => ({ label: v, insert: term(field, v).replace('=', () => operator) + ' ' }));
  } else if (/\|\s*$/.test(head)) {
    items = COMMANDS.map((c) => ({ label: c, insert: `${c} ` }));
  } else {
    if (!word) return null;
    const fields = [...new Set([...BASE_FIELDS, ...Object.keys(summary).filter((f) => !f.startsWith('date_'))])];
    const [, pipes] = splitPipe(before);
    items = fields.map((f) => ({ label: f, insert: pipes ? f : `${f}=` }));
    if (/\b(stats|timechart|chart)\b[^|]*$/.test(head)) items.push(...FUNCTIONS.map((f) => ({ label: f, insert: f })));
  }

  const needle = typed.toLowerCase();
  items = items.filter((i) => String(i.label).toLowerCase().startsWith(needle) && i.insert !== word).slice(0, 8);
  return items.length ? { start: cursor - word.length, items } : null;
}
