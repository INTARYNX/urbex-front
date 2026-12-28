// La liste d'un champ : ses valeurs, ou celles de sa recherche, relancée quand elle change.
import * as splunk from '../splunk.js';
import { choices } from './page.js';
import { prepare, results } from './run.js';

/** `read` rend { input, range, get, defaults, written }. À appeler pendant la création du composant. */
export function createList(read, onexpired) {
  let found = $state.raw(null);
  let error = $state('');

  const input = $derived(read().input);
  // Une liste qui dépend d'un autre champ attend qu'il soit rempli.
  const ready = $derived(input.uses.every((n) => read().get(n)));
  const query = $derived.by(() => {
    const { range, get, defaults } = read();
    if (!input.query || !ready || range.error) return {};
    try { return { text: prepare(input.query, get, defaults) }; } catch (e) { return { failure: e.message }; }
  });
  // Des textes, pour ne relancer la liste que si l'un d'eux change.
  const text = $derived(query.text);
  const earliest = $derived(read().range.earliest);
  const latest = $derived(read().range.latest);
  const written = $derived(read().written);

  $effect(() => {
    // Une écriture a pu changer la liste.
    void written;
    found = null;
    error = '';
    if (!text) return;
    const controller = new AbortController();
    const { signal } = controller;
    results(text, { earliest, latest }, { signal }).then((data) => { if (!signal.aborted) found = data; }, (e) => {
      if (signal.aborted) return;
      if (e instanceof splunk.Unauthorized) onexpired(e.message);
      else error = e.message;
    });
    return () => controller.abort();
  });

  const list = $derived(choices(input, found));
  return {
    get ready() { return ready; },
    get list() { return list; },
    get waiting() { return !!text && !found && !error; },
    get failure() { return query.failure || error; },
  };
}
