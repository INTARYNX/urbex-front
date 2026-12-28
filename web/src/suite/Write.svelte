<script>
  // Écrit dans une table ou un index, jamais seul : un bouton, puis une confirmation qui montre la recherche exacte.
  import { untrack } from 'svelte';
  import { tr } from '../i18n.js';
  import * as splunk from '../splunk.js';
  import Field from './Field.svelte';
  import { fillSearch } from './page.js';

  let { block, range, get, defaults, written, onexpired, onwritten } = $props();

  const LATER = 5000;
  const id = $props.id();
  const start = () => Object.fromEntries(block.fields.map((f) => [f.name, f.default ?? '']));
  let typed = $state(untrack(start));
  // Ce que la confirmation montre, et rien d'autre, sera lancé.
  let asked = $state.raw(null);
  let running = $state(false);
  let error = $state('');
  let done = $state('');
  let dialog = $state();
  let unknown = $state(false);

  // Splunk ne signale pas toujours un index absent : les événements seraient perdus.
  if (untrack(() => block.mode === 'index')) splunk.hasIndex(untrack(() => block.target)).then((known) => (unknown = !known), () => {});

  const { target, mode } = untrack(() => block);
  const question = {
    add: tr('Add rows to {target}?', { target }), replace: tr('Replace the whole content of {target}?', { target }), index: tr('Add events to the index {target}?', { target }),
  }[mode];

  function ask(event) {
    event.preventDefault();
    if (running) return;
    [error, done] = ['', ''];
    try {
      const value = (name) => (name in typed ? typed[name].trim() || undefined : get(name));
      asked = { query: fillSearch(block.query, value, defaults), range };
      dialog.showModal();
    } catch (e) {
      error = e.message;
    }
  }

  async function write() {
    if (running) return;
    running = true;
    dialog.close();
    try {
      // Sans annulation : une écriture commencée va à son terme.
      const { job } = await splunk.runSearch(splunk.normalize(asked.query), asked.range);
      done = tr('Written to {target}, rows: {count}.', { target, count: job.resultCount });
      typed = start();
      onwritten();
      // Un événement n'est pas trouvable aussitôt écrit.
      if (mode === 'index') setTimeout(onwritten, LATER);
    } catch (e) {
      if (e instanceof splunk.Unauthorized) onexpired(e.message);
      else error = tr('{message} Check {target} before trying again.', { message: e.message, target });
    } finally {
      running = false;
    }
  }
</script>

<form class="up-write" onsubmit={ask}>
  {#each block.fields as field}<Field {field} bind:value={typed[field.name]} {range} {get} {defaults} {written} disabled={running} {onexpired} />{/each}
  <button class="primary" disabled={running}>{block.button || tr('Save')}</button>
</form>
{#if running}<progress aria-label={tr('Loading')}></progress>{/if}
<div role="status">{#if done}<p class="muted">{done}</p>{/if}</div>
{#if error}<p class="error" role="alert">{error}</p>{/if}

<dialog class="up-confirm" bind:this={dialog} aria-labelledby={id}>
  <h3 {id}>{question}</h3>
  {#if mode === 'index'}<p>{tr('An event written to an index stays there.')}</p>{/if}
  {#if unknown}<p class="error">{tr('This server does not know the index {target}: the events could be lost.', { target })}</p>{/if}
  <p>{tr('This search will run from {earliest} to {latest}:', asked?.range ?? { earliest: '', latest: '' })}</p>
  <pre>{asked?.query}</pre>
  <div class="up-actions">
    <!-- Premier bouton, donc celui qui reçoit le focus : une seconde touche Entrée n'écrit rien. -->
    <button onclick={() => dialog.close()}>{tr('Cancel')}</button>
    <button class="primary" onclick={write}>{mode === 'replace' ? tr('Replace') : tr('Add')}</button>
  </div>
</dialog>
