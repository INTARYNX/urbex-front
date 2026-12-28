// Commandes qui écrivent ou agissent : un tableau reçu de l'extérieur ne les lance pas sans accord.
export const RISKY = /\|\s*(delete|outputlookup|outputcsv|outputtext|collect|mcollect|meventcollect|tscollect|sendemail|sendalert|script|run|runshellscript|dump|dbxoutput|crawl|createrss)\b/i;

/** Sépare la recherche de base de la suite, au premier « | » hors guillemets et sous-recherches. */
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

/** Ajoute des conditions à la recherche de base. Sans effet sur une commande commençant par « | ». */
export function addTerms(query, terms) {
  const [base, rest] = splitPipe(query);
  if (!terms || !base) return query;
  return [`${base} ${terms}`, rest].filter(Boolean).join(' ');
}
