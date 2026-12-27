<script>
  import * as splunk from './splunk.js';
  import { choicesQuery } from './dashboards.js';
  import { term } from './requete.js';

  let { dashboard, editing, saving, onchange, onedit, onexpired } = $props();

  const SUGGESTED = ['host', 'sourcetype', 'source', 'severity', 'service', 'level', 'status'];

  let selected = $state({});
  let choices = $state({});
  let added = $state('');
  let error = $state('');

  // Dérivé en texte : renommer un panneau ne relance pas les listes.
  let queries = $derived(JSON.stringify(dashboard.filters.map((f) => [f, choicesQuery(f, dashboard.panels)])));

  $effect(() => {
    const controller = new AbortController();
    for (const [field, query] of JSON.parse(queries)) load(field, query, controller.signal);
    return () => controller.abort();
  });

  $effect(() => {
    onchange(dashboard.filters.filter((f) => selected[f]).map((f) => term(f, selected[f])).join(' '));
  });

  async function load(field, query, signal) {
    try {
      const { sid } = await splunk.runSearch(splunk.normalize(query), { earliest: '-7d', latest: 'now' }, { signal });
      const { rows } = await splunk.getResults(sid, 100, signal);
      choices[field] = rows.map((r) => r[field]);
    } catch (e) {
      if (signal.aborted) return;
      if (e instanceof splunk.Unauthorized) onexpired(e.message);
      else error = e.message;
    }
  }

  function add(event) {
    event.preventDefault();
    const field = added.trim();
    if (!/^\w+$/.test(field) || dashboard.filters.includes(field)) return;
    added = '';
    onedit([...dashboard.filters, field]);
  }

  function remove(field) {
    delete selected[field];
    onedit(dashboard.filters.filter((f) => f !== field));
  }
</script>

{#if dashboard.filters.length || editing}
  <div class="toolbar">
    {#each dashboard.filters as field (field)}
      <span class="filter">
        <label>{field}
          <select value={selected[field] ?? ''} onchange={(e) => (selected[field] = e.currentTarget.value)}>
            <option value="">Tous</option>
            {#each choices[field] ?? [] as value}<option>{value}</option>{/each}
          </select>
        </label>
        {#if editing}<button disabled={saving} aria-label="Retirer le filtre {field}" onclick={() => remove(field)}>×</button>{/if}
      </span>
    {/each}
    {#if editing}
      <form onsubmit={add}>
        <input bind:value={added} list="filter-fields" placeholder="champ" aria-label="Champ à filtrer" />
        <datalist id="filter-fields">{#each SUGGESTED as f}<option value={f}></option>{/each}</datalist>
        <button disabled={saving}>Ajouter un filtre</button>
      </form>
    {/if}
  </div>
{/if}
{#if error}<p class="error" role="alert">{error}</p>{/if}
