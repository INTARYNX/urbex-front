<script>
  // Verser des fichiers de ce poste : on les choisit, ou on les lâche n'importe où sur la page.
  import { tr, trn } from './i18n.js';
  import { fmtSize } from './admin/values.js';
  import * as splunk from './splunk.js';
  import { canUpload, guessSourcetype, queryOf, sendFile } from './upload.js';

  // ondone(query) : la recherche de ce qui vient d'être versé. `inviting` : le serveur est vide.
  let { ondone, onexpired, inviting = false } = $props();

  let allowed = $state(false);
  let over = $state(false);
  let files = $state.raw([]);
  let kinds = $state([]);
  let indexes = $state.raw([]);
  let index = $state('main');
  let busy = $state(0);
  /** Déjà versés : après une erreur, on ne renvoie que le reste. */
  let sent = [];
  let error = $state('');

  const failed = (e) => (e instanceof splunk.Unauthorized ? onexpired(e.message) : (error = e.message));
  canUpload().then((yes) => (allowed = yes), () => {});

  async function choose(list) {
    const chosen = [...list];
    if (!chosen.length || busy) return;
    error = '';
    files = chosen;
    sent = [];
    kinds = chosen.map((f) => guessSourcetype(f.name));
    try {
      indexes = (await splunk.listIndexes()).filter((n) => !n.startsWith('_') && n !== 'summary');
    } catch (e) {
      failed(e);
    }
  }

  async function send(event) {
    event.preventDefault();
    error = '';
    try {
      while (files.length) {
        busy = sent.length + 1;
        await sendFile(files[0], { index, sourcetype: kinds[0].trim() });
        sent.push(files[0]);
        files = files.slice(1);
        kinds = kinds.slice(1);
      }
      ondone(queryOf(sent, index));
    } catch (e) {
      failed(e);
    }
    busy = 0;
  }

  const carries = (e) => allowed && e.dataTransfer?.types.includes('Files');
  function dragover(e) {
    if (!carries(e)) return;
    e.preventDefault();
    over = true;
  }
  function drop(e) {
    if (!carries(e)) return;
    e.preventDefault();
    over = false;
    choose(e.dataTransfer.files);
  }
</script>

<svelte:window ondragover={dragover} ondragleave={(e) => { if (!e.relatedTarget) over = false; }} ondrop={drop} />

{#if allowed}
  {#if files.length}
    <form class="card inline-form" onsubmit={send} aria-label={tr('Add files')}>
      {#each files as file, i}
        <label class="grow">{file.name} <span class="muted">{fmtSize(file.size / 1048576)}</span>
          <input bind:value={kinds[i]} required aria-label={tr('Sourcetype of {file}', { file: file.name })} placeholder="sourcetype" /></label>
      {/each}
      <label>{tr('Index')} <select bind:value={index}>{#each indexes as n}<option>{n}</option>{/each}</select></label>
      <button class="primary" disabled={!!busy}>{busy ? tr('Adding {n} of {total}…', { n: busy, total: sent.length + files.length }) : trn(files.length, 'Add {n} file', 'Add {n} files')}</button>
      <button type="button" disabled={!!busy} onclick={() => (files = [])}>{tr('Cancel')}</button>
    </form>
  {:else}
    <div class={inviting || over ? 'admin-drop' : 'add-files'} class:over>
      {#if inviting || over}<p>{tr('Drop log, CSV or JSON files here to explore them.')}</p>{/if}
      <label class="button">{tr('Add files')}<input type="file" multiple onchange={(e) => { choose(e.target.files); e.target.value = ''; }} /></label>
    </div>
  {/if}
  {#if error}<p class="error" role="alert">{error}</p>{/if}
{/if}
