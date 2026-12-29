<script>
  // Jeux de données : la liste, ou celui que nomme l'adresse « data=application/modèle/ensemble ».
  import { tr, trn } from '../i18n.js';
  import { Unauthorized } from '../splunk.js';
  import { get, list } from './api.js';
  import Dataset from './Dataset.svelte';
  import { dataset, tree } from './model.js';

  // `onhash` remplace l'adresse sans nouvelle entrée d'historique.
  let { hash, onhash, onexpired, onsearch, onopen } = $props();

  let params = $derived(new URLSearchParams(hash));
  let path = $derived((params.get('data') ?? '').split('/'));
  let opened = $derived(path.length > 1 ? `${path[0]}/${path[1]}` : '');

  let all = $state.raw(null);
  let entry = $state.raw(null);
  let error = $state('');

  async function guard(action) {
    error = '';
    try {
      await action();
      return true;
    } catch (e) {
      if (e instanceof Unauthorized) onexpired(e.message);
      else error = e.message;
      return false;
    }
  }

  $effect(() => {
    const [app, name] = opened.split('/');
    entry = null;
    guard(async () => {
      if (!app) all = await list();
      // Un modèle privé n'est visible que dans l'espace de son compte : la liste donne ses droits.
      else entry = (await list()).find((e) => e.name === name && e.acl.app === app) ?? (await get({ name, acl: { app, sharing: 'app' } }));
    });
  });
</script>

{#if error}<p class="error" role="alert">{error}</p>{/if}
{#if opened}
  {#if entry}
    {#key opened}<Dataset bind:entry {params} {guard} {onhash} {onsearch} {onopen} />{/key}
  {:else if !error}<progress aria-label={tr('Loading')}></progress>
  {:else}<p><a href="#data=">{tr('Datasets')}</a></p>{/if}
{:else}
  <div class="toolbar"><h2>{tr('Datasets')}</h2></div>
  <p class="muted">{tr('A dataset is a search with a name: its events, its fields and its subsets, ready to be explored without writing a query. To create one, run a search, then “Save as a dataset”.')}</p>
  {#if all}
    <ul class="dash-list">
      {#each all as e (`${e.acl.owner}/${e.acl.app}/${e.name}`)}
        {@const sets = tree(e.model)}
        {@const count = new Set(sets.flatMap((s) => dataset(e.model, s.name).fields.filter((f) => !f.base).map((f) => f.path))).size}
        <li>
          <a class="card" href="#{new URLSearchParams({ data: `${e.acl.app}/${e.name}` })}">
            <strong>{e.title}</strong>
            {#if e.model.description}<span>{e.model.description}</span>{/if}
            <span class="muted">{e.acl.app} · {trn(sets.length, '{n} set', '{n} sets')} · {trn(count, '{n} field', '{n} fields')}{e.acceleration.enabled ? ` · ${tr('accelerated')}` : ''}</span>
          </a>
        </li>
      {:else}
        <li class="muted">{tr('No datasets yet.')}</li>
      {/each}
    </ul>
  {:else if !error}<progress aria-label={tr('Loading')}></progress>{/if}
{/if}
