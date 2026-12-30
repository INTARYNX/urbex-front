// The list of a field: its values, or those of its search, relaunched when it changes.
import * as splunk from '../splunk.js';
import { choices } from './page.js';
import { prepare, results } from './run.js';

/** `read` returns { input, range, get, defaults, written }. To be called during the creation of the component. */
export function createList(read, onexpired) {
  let found = $state.raw(null);
  let error = $state('');

  const input = $derived(read().input);
  // A list that depends on another field waits for it to be filled.
  const ready = $derived(input.uses.every((n) => read().get(n)));
  const query = $derived.by(() => {
    const { range, get, defaults } = read();
    if (!input.query || !ready || range.error) return {};
    try { return { text: prepare(input.query, get, defaults) }; } catch (e) { return { failure: e.message }; }
  });
  // Texts, to relaunch the list only if one of them changes.
  const text = $derived(query.text);
  const earliest = $derived(read().range.earliest);
  const latest = $derived(read().range.latest);
  const written = $derived(read().written);

  $effect(() => {
    // A write may have changed the list.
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
