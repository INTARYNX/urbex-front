// Recherche d'une page : paramètres posés, commandes dangereuses refusées, résultats lus.
import { tr } from '../i18n.js';
import * as splunk from '../splunk.js';
import { RISKY } from '../simplexml/board.svelte.js';
import { fillSearch } from './page.js';

/** Recherche prête à partir, ou une erreur qui dit pourquoi elle ne part pas. */
export function prepare(query, get, defaults) {
  const risky = query.match(RISKY)?.[1];
  if (risky) throw new Error(tr('Search held back: it contains the command “{name}”.', { name: risky }));
  return fillSearch(query, get, defaults);
}

export async function results(query, { earliest, latest }, { signal, onProgress } = {}) {
  const { sid, job } = await splunk.runSearch(splunk.normalize(query), { earliest, latest }, { signal, onProgress });
  return { ...(await splunk.getResults(sid, 1000, signal)), total: job.resultCount };
}
