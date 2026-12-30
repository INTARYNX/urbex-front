// Commands that write or act: a dashboard received from outside does not launch them without consent.
export const RISKY = /\|\s*(delete|outputlookup|outputcsv|outputtext|collect|mcollect|meventcollect|tscollect|sendemail|sendalert|script|run|runshellscript|dump|dbxoutput|crawl|createrss)\b/i;

/** Separates the base search from the rest, at the first "|" outside quotes and subsearches. */
export function splitPipe(query) {
  let quoted = false;
  let depth = 0;
  for (let i = 0; i < query.length; i++) {
    const c = query[i];
    if (c === '\\') i++;
    else if (c === '"') quoted = !quoted;
    else if (quoted) continue;
    else if (c === '[') depth++;
    else if (c === ']') depth--;
    else if (c === '|' && depth === 0) return [query.slice(0, i).trim(), query.slice(i).trim()];
  }
  return [query.trim(), ''];
}

export const term = (field, value) => `${field}="${String(value).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;

/** Adds conditions to the base search. No effect on a command starting with "|". */
export function addTerms(query, terms) {
  const [base, rest] = splitPipe(query);
  if (!terms || !base) return query;
  return [`${base} ${terms}`, rest].filter(Boolean).join(' ');
}
