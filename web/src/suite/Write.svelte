<script>
  // Écrit dans une table, jamais seul : un bouton, puis une confirmation qui montre la recherche exacte.
  import { tr } from '../i18n.js';
  import * as splunk from '../splunk.js';
  import { fillSearch } from './page.js';

  let { block, range, get, defaults, onexpired, onwritten } = $props();

  const id = $props.id();
  let typed = $state({});
  // Ce que la confirmation montre, et rien d'autre, sera lancé.
  let asked = $state.raw(null);
  let running = $state(false);
  let error = $state('');
  let done = $state('');
  let dialog = $state();

  function ask(event) {
    event.preventDefault();
    if (running) return;
    [error, done] = ['', ''];
    try {
      const value = (name) => (block.fields.includes(name) ? typed[name]?.trim() || undefined : get(name));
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
    const { table } = block;
    try {
      // Sans annulation : une écriture commencée va à son terme.
      const { job } = await splunk.runSearch(splunk.normalize(asked.query), asked.range);
      done = tr('Written to {table}, rows: {count}.', { table, count: job.resultCount });
      typed = {};
      onwritten();
    } catch (e) {
      if (e instanceof splunk.Unauthorized) onexpired(e.message);
      else error = tr('{message} Check {table} before trying again.', { message: e.message, table });
    } finally {
      running = false;
    }
  }
</script>

<form class="up-write" onsubmit={ask}>
  {#each block.fields as name}<label>{name}<input bind:value={typed[name]} required autocomplete="off" disabled={running} /></label>{/each}
  <button class="primary" disabled={running}>{block.button || tr('Save')}</button>
</form>
{#if running}<progress aria-label={tr('Loading')}></progress>{/if}
<div role="status">{#if done}<p class="muted">{done}</p>{/if}</div>
{#if error}<p class="error" role="alert">{error}</p>{/if}

<dialog class="up-confirm" bind:this={dialog} aria-labelledby={id}>
  <h3 {id}>{block.append ? tr('Add rows to {table}?', { table: block.table }) : tr('Replace the whole content of {table}?', { table: block.table })}</h3>
  <p>{tr('This search will run from {earliest} to {latest}:', asked?.range ?? { earliest: '', latest: '' })}</p>
  <pre>{asked?.query}</pre>
  <div class="up-actions">
    <!-- Premier bouton, donc celui qui reçoit le focus : une seconde touche Entrée n'écrit rien. -->
    <button onclick={() => dialog.close()}>{tr('Cancel')}</button>
    <button class="primary" onclick={write}>{block.append ? tr('Add') : tr('Replace')}</button>
  </div>
</dialog>
