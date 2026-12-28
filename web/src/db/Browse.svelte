<script>
  // Tables d'une connexion : colonnes, premières lignes, et de quoi en partir.
  import { tr, trn } from '../i18n.js';
  import * as splunk from '../splunk.js';
  import { fmt } from '../format.js';
  import Enrich from './Enrich.svelte';
  import ResultTable from '../ResultTable.svelte';
  import { MOST_TABLES, draftRead, firstRows, listColumns, listTables, tableSearch } from './catalog.js';

  let { connection, creator, last, onexpired, onsearch, onread, onclose } = $props();

  let tables = $state.raw(null);
  let filter = $state('');
  let table = $state.raw(null);
  let columns = $state.raw(null);
  let sample = $state.raw(null);
  let error = $state('');
  let sampleError = $state('');
  let enriching = $state(false);

  let schemas = $derived(Object.entries(Object.groupBy(
    (tables ?? []).filter((t) => `${t.schema}.${t.name}`.toLowerCase().includes(filter.trim().toLowerCase())),
    (t) => t.schema,
  )));

  /** Rend le message d'une erreur, sauf si la lecture a été abandonnée. */
  const explain = (e, signal) => {
    if (signal.aborted) return '';
    if (e instanceof splunk.Unauthorized) onexpired(e.message);
    return e.message;
  };

  const listing = new AbortController();
  // svelte-ignore state_referenced_locally
  listTables(connection, listing.signal).then((l) => (tables = l), (e) => (error = explain(e, listing.signal)));

  let reading;
  function pick(t) {
    reading?.abort();
    reading = new AbortController();
    const { signal } = reading;
    table = t;
    enriching = false;
    columns = sample = null;
    error = sampleError = '';
    listColumns(connection, t, signal).then((l) => !signal.aborted && (columns = l), (e) => !signal.aborted && (error = explain(e, signal)));
    firstRows(connection, t, signal).then((r) => !signal.aborted && (sample = r), (e) => !signal.aborted && (sampleError = explain(e, signal)));
  }
  $effect(() => () => {
    listing.abort();
    reading?.abort();
  });
</script>

<div class="db-browse">
  <div class="db-tables">
    {#if tables}
      <input type="search" bind:value={filter} placeholder={tr('Filter the tables')} aria-label={tr('Filter the tables')} />
      <div class="db-names">
        {#each schemas as [schema, list] (schema)}
          <h4>{schema}</h4>
          <ul>
            {#each list as t (t.full)}
              <li><button aria-pressed={table?.full === t.full} onclick={() => pick(t)}>
                <span>{t.name}</span>
                <small>{t.view ? tr('view') : t.count === null ? '' : fmt(t.count)}</small>
              </button></li>
            {/each}
          </ul>
        {:else}
          <p class="muted">{tables.length ? tr('No table matches.') : tr('This account can read no table here.')}</p>
        {/each}
        {#if tables.length === MOST_TABLES}<p class="muted">{tr('Only the first {n} tables are listed.', { n: fmt(MOST_TABLES) })}</p>{/if}
      </div>
    {:else if !error}<progress aria-label={tr('Loading')}></progress>{/if}
  </div>
  <div class="db-table">
    {#if error}<p class="error" role="alert">{error}</p>{/if}
    {#if table}
      <div class="panel-head">
        <h4>{table.schema}.{table.name}</h4>
        {#if columns}<span class="muted">{trn(columns.length, '{n} column', '{n} columns')}</span>{/if}
        <span class="spacer"></span>
        <button onclick={() => onsearch(tableSearch(connection, table))}>{tr('Search')}</button>
        <button aria-expanded={enriching} disabled={!columns} onclick={() => (enriching = !enriching)}>{tr('Add to events')}</button>
        {#if creator}<button disabled={!columns} onclick={() => onread(draftRead(connection, table, columns))}>{tr('Schedule a read')}</button>{/if}
      </div>
      {#if columns}
        <ul class="db-columns">
          {#each columns as c (c.name)}<li><strong>{c.name}</strong> <span class="muted">{c.type}{c.key ? ` · ${tr('key')}` : c.nullable ? '' : ` · ${tr('required')}`}</span></li>{/each}
        </ul>
      {/if}
      {#if enriching && columns}
        <Enrich {connection} {table} {columns} {last} {onexpired} {onsearch} onclose={() => (enriching = false)} />
      {:else if sampleError}<p class="error">{sampleError}</p>
      {:else if !sample}<progress aria-label={tr('Loading')}></progress>
      {:else if sample.rows.length}<ResultTable fields={sample.fields} rows={sample.rows} />
      {:else}<p class="muted">{tr('No rows.')}</p>{/if}
    {:else if tables?.length}<p class="muted">{tr('Choose a table to see its columns and its first rows.')}</p>{/if}
  </div>
  <button class="db-close" onclick={onclose}>{tr('Close')}</button>
</div>
