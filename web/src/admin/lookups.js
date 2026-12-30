// Lookup tables: reading of a CSV, then sending through a search.
// Splunk's API only takes a file already placed on the server; `outputlookup` writes the same, on Splunk as on urbex.
import { tr } from '../i18n.js';

/** Text of a file: UTF-8, otherwise the encoding of Excel on Windows. */
export function decode(bytes) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

/** Rows of a CSV; quotes protect separators and line breaks. */
function records(text, separator) {
  const out = [];
  let row = [], cell = '', quoted = false;
  const next = () => { row.push(cell); cell = ''; };
  const end = () => { next(); if (row.length > 1 || row[0] !== '') out.push(row); row = []; };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false;
    } else if (c === '"' && cell === '') quoted = true;
    else if (c === separator) next();
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; end(); }
    else cell += c;
  }
  if (cell !== '' || row.length) end();
  return out;
}

/** Columns and rows of a file; an error says what prevents sending it. */
export function readCsv(text) {
  const clean = text.replace(/^\uFEFF/, '');
  // The separator is the one that best cuts the header: Excel writes `;` in French.
  const [separator] = [',', ';', '\t'].map((s) => [s, records(clean.slice(0, 20000), s)[0]?.length ?? 0]).sort((a, b) => b[1] - a[1])[0];
  const [header, ...rows] = records(clean, separator);
  if (!header || !rows.length) throw new Error(tr('This file has no line after its header.'));
  const fields = header.map((h) => h.trim());
  if (fields.includes('')) throw new Error(tr('Column {n} has no name.', { n: fields.indexOf('') + 1 }));
  const twice = fields.find((f, i) => fields.indexOf(f) !== i);
  if (twice) throw new Error(tr('Two columns are named “{name}”.', { name: twice }));
  const odd = fields.find((f) => /["*\\`\n\r]/.test(f));
  if (odd) throw new Error(tr('The column name “{name}” contains a forbidden character.', { name: odd }));
  const long = rows.findIndex((r) => r.length > fields.length);
  if (long >= 0) throw new Error(tr('Row {n} has more values than the header has columns.', { n: long + 1 }));
  for (const row of rows) while (row.length < fields.length) row.push('');
  return { fields, rows };
}

/** Name of a table, drawn from that of the file. */
export const tableName = (file) => `${file.replace(/\.\w+$/, '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w.-]+/g, '_')}.csv`;

// Separators, quotes, backticks…: nothing the language would read remains in the value.
const safe = (v) => encodeURIComponent(v.toWellFormed?.() ?? v).replaceAll('!', '%21').replaceAll('%20', ' ');
const SIZE = 4_000_000;

/** Searches that write the table, with the number of rows of each. A big table goes through `draft`, so as not to leave a half-written table. */
export function writes(name, { fields, rows }, draft, size = SIZE) {
  const parts = [];
  let part = [], length = 0;
  for (const row of rows) {
    const line = row.map(safe).join(';');
    if (part.length && length + line.length > size) { parts.push(part); part = []; length = 0; }
    part.push(line);
    length += line.length + 1;
  }
  parts.push(part);
  const many = parts.length > 1;
  const cells = fields.map((_, i) => `c${i}=urldecode(mvindex(c,${i}))`).join(', ');
  const table = `table ${fields.map((_, i) => `c${i}`).join(' ')} | rename ${fields.map((f, i) => `c${i} AS "${f}"`).join(', ')}`;
  const out = parts.map((lines, i) => ({
    count: lines.length,
    query: `| makeresults | eval r=split("${lines.join('!')}", "!") | mvexpand r | eval c=split(r, ";") | eval ${cells} | ${table} | outputlookup ${i ? 'append=t ' : ''}"${many ? draft : name}" | stats count`,
  }));
  if (many) out.push({ count: rows.length, query: `| inputlookup "${draft}" | table ${fields.map((f) => `"${f}"`).join(' ')} | outputlookup "${name}" | stats count` });
  return out;
}

/** Table the sending will replace: that of the application, otherwise a table shared everywhere, wherever it is. */
export const replaced = (files, name, app) => {
  const same = files.filter((f) => f.name === name);
  return same.find((f) => f.acl.app === app) ?? same.find((f) => ['global', 'system'].includes(f.acl.sharing));
};

/** CSV text of a table, readable by Excel. */
export function toCsv({ fields, rows }) {
  const cell = (v) => (/[",;\r\n]|^\s|\s$/.test(v) ? `"${v.replaceAll('"', '""')}"` : v);
  return `\uFEFF${[fields, ...rows.map((r) => fields.map((f) => String(r[f] ?? '')))].map((r) => r.map(cell).join(',')).join('\r\n')}\r\n`;
}
