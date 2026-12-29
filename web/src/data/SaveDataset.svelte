<script>
  // « Enregistrer comme jeu de données » : la dernière recherche, ses champs et ses calculs.
  import { tr, trn } from '../i18n.js';
  import { create, list, places } from './api.js';
  import { freeName, fromSearch, newModel, usual, usualFields } from './model.js';

  // search : la dernière recherche exécutée, avec `summary` (événements) ou `fields` et `rows` (tableau).
  let { search } = $props();

  let open = $state(false);
  let title = $state('');
  let app = $state('search');
  let apps = $state.raw([]);
  let busy = $state(false);
  let error = $state('');

  const isNumber = (v) => v !== undefined && v !== '' && Number.isFinite(Number(v));
  let fields = $derived(search.kind === 'events' ? usualFields(search.summary)
    : search.fields.filter(usual).map((name) => ({ name, type: search.rows.every((r) => r[name] === undefined || isNumber(r[name])) ? 'number' : 'string' })));
  let whole = $derived(!!fromSearch(search.query).search);

  async function attempt(action) {
    busy = true;
    error = '';
    try { await action(); } catch (e) { error = e.message; }
    busy = false;
  }
  const show = () => attempt(async () => {
    apps = await places();
    if (!apps.some((a) => a.name === app)) app = apps[0].name;
    open = true;
  });
  function submit(event) {
    event.preventDefault();
    attempt(async () => {
      const name = freeName(title, (await list()).map((e) => e.name));
      const made = await create(app, newModel(name, title.trim(), search.query, fields));
      location.hash = String(new URLSearchParams({ data: `${made.acl.app}/${made.name}` }));
    });
  }
</script>

{#if !open}<button disabled={busy} onclick={show}>{tr('Save as a dataset')}</button>
{:else}
  <form class="card inline-form" onsubmit={submit}>
    <label class="grow">{tr('Name')} <input bind:value={title} required /></label>
    <label>{tr('App')} <select bind:value={app}>{#each apps as a (a.name)}<option value={a.name}>{a.label}</option>{/each}</select></label>
    <button class="primary" disabled={busy}>{tr('Save')}</button>
    <button type="button" onclick={() => (open = false)}>{tr('Close')}</button>
    <span class="hint">{trn(fields.length, '{n} field found; you can change them afterwards.', '{n} fields found; you can change them afterwards.')}
      {#if whole}{tr('This search does more than select events: the dataset will keep it whole, without subsets or summary.')}{/if}</span>
  </form>
{/if}
{#if error}<p class="error" role="alert">{error}</p>{/if}
