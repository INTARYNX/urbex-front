// Croiser des événements et une table : la recherche `dbxlookup` qui ajoute ses colonnes.
import { dbxquery, quote } from './input.js';

/** Champs que Splunk ajoute à tout événement : aucun ne désigne une ligne d'une table. */
const TECHNICAL = /^(_|date_|punct$|linecount$|timestartpos$|timeendpos$|splunk_server|eventtype$|tag(::|$))/;
export const usable = (field) => !TECHNICAL.test(field);

const plain = (name) => name.normalize('NFD').toLowerCase().replace(/[^a-z0-9]/g, '');
const singular = (name) => name.replace(/(s|x)$/, '');

/** Le champ et la colonne qui ont le plus de chances de se correspondre, d'après leurs noms. */
export function guess(table, columns, fields) {
  const known = new Map(fields.map((f) => [plain(f), f]));
  const name = plain(table.name);
  const sorted = [...columns].sort((a, b) => b.key - a.key);
  for (const c of sorted) {
    const column = plain(c.name);
    // La clé « id » de « clients » s'appelle plutôt client_id, ou client, dans un événement.
    const generic = ['id', 'code', 'key', 'uuid', 'no', 'num', 'name', 'nom'].includes(column);
    const names = [name, singular(name)].flatMap((t) => [t + column, column + t, ...(c.key ? [t] : [])]);
    const found = (generic ? [...names, ...(c.key ? [column] : [])] : [column, ...names]).find((n) => known.has(n));
    if (found) return { column: c.name, field: known.get(found) };
  }
  return { column: sorted[0]?.name ?? '', field: '' };
}

/** Nom du champ ajouté : une colonne n'écrase pas un champ de l'événement. */
export const addedField = (table, column, fields) => (fields.includes(column) ? `${table.name}_${column}`.replace(/\s+/g, '_') : column);

const base = (search) => search.trim().replace(/[|\s]+$/, '');

function lookup(connection, table, columns, { column, field }, outputs) {
  const quoted = (name) => columns.find((c) => c.name === name).quoted;
  const names = [...new Set([column, ...outputs.map(([c]) => c)])];
  const pair = ([from, to]) => (from === to ? quote(from) : `${quote(from)} AS ${quote(to)}`);
  const query = `SELECT ${names.map(quoted).join(', ')} FROM ${table.full}`;
  return `${dbxquery(connection.name, query).replace('dbxquery', 'dbxlookup')} ${pair([column, field])} OUTPUT ${outputs.map(pair).join(', ')}`;
}

/** La recherche complète. `added` : colonnes à ajouter. */
export function enrichSearch(connection, table, columns, form, fields) {
  const outputs = form.added.map((c) => [c, addedField(table, c, fields)]);
  return `${base(form.search)} ${lookup(connection, table, columns, form, outputs)}`;
}

export const TRIED = 1000;
export const fieldsSearch = (search) => `${base(search)} | head ${TRIED} | fieldsummary maxvals=1`;

/** Compte les événements, ceux qui portent le champ, et ceux qui trouvent leur ligne. */
export const matchSearch = (connection, table, columns, form) =>
  `${base(form.search)} | head ${TRIED} ${lookup(connection, table, columns, form, [[form.column, 'found_row']])}`
  + ` | stats count AS total, count(${quote(form.field)}) AS filled, count(found_row) AS matched`;
