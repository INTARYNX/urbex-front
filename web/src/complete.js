import { splitPipe, term } from './requete.js';

const COMMANDS = ['addtotals', 'append', 'appendcols', 'bin', 'chart', 'collect', 'convert', 'dbxquery', 'dedup', 'eval', 'eventstats', 'fields', 'fillnull', 'geostats',
  'head', 'inputlookup', 'iplocation', 'join', 'lookup', 'makemv', 'makeresults', 'mvexpand', 'outputlookup', 'rare', 'regex', 'rename', 'replace', 'reverse', 'rex', 'search',
  'sort', 'spath', 'stats', 'streamstats', 'table', 'tail', 'timechart', 'top', 'transaction', 'transpose', 'trendline', 'tstats', 'where', 'xyseries'];
const FUNCTIONS = ['count', 'sum(', 'avg(', 'min(', 'max(', 'dc(', 'values(', 'perc95(', 'by'];
const BASE_FIELDS = ['index', 'sourcetype', 'host', 'source', 'severity'];

/**
 * Propositions pour le mot qui précède le curseur.
 * known : { index, host, sourcetype } ; summary : champs de la dernière recherche ;
 * asked : proposer même sans mot commencé.
 */
export function complete(text, cursor, known, summary = {}, asked = false) {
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
    if (!word && !asked) return null;
    const [, pipes] = splitPipe(before);
    const seen = Object.keys(summary).filter((f) => !f.startsWith('date_'));
    // Dans une commande, les champs vus passent avant les champs généraux.
    const fields = [...new Set(pipes ? [...seen, ...BASE_FIELDS] : [...BASE_FIELDS, ...seen])];
    items = fields.map((f) => ({ label: f, insert: pipes ? f : `${f}=` }));
    if (/\b(stats|timechart|chart)\b[^|]*$/.test(head)) items.push(...FUNCTIONS.map((f) => ({ label: f, insert: f })));
  }

  const needle = typed.toLowerCase();
  items = items.filter((i) => String(i.label).toLowerCase().startsWith(needle) && i.insert !== word).slice(0, 8);
  return items.length ? { start: cursor - word.length, items } : null;
}
